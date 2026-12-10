import { adoptSameMinuteIds } from '@/lib/mc-adoption';
import { type TradingDay, tradingDayOf } from '@/lib/trading-day';

/**
 * Magnetic Cycle (MC) ownership of the pipeline rows of ONE chart. Clock values are ET, as-is (D19).
 *
 * - windowDay: the nominal 17:00 cut of the row's own time.
 * - ownerDay: every row that carries an MC id (stored or adopted) belongs to the day its MC started (D40;
 *   before D40 the MC ended at its first MCEND row, so later rows of the same id fell to the window day).
 *   Only a row without an MC id takes the window day. The next MC of the chart starts its own day.
 * - kind, relative to a requested day range: '' (own day), 'tail' (an own-MC row past 17:00, shown
 *   in the owner's range) or 'carry' (a row whose owner day lies before the range and whose clock falls
 *   in it). Since D41 `rowsInRange` does NOT list a `carry` row by default: a row is shown only in the
 *   range of its owner day (it moves, it never disappears); `{ carry: 'list' }` lists it as before.
 *   Each physical row appears once per range.
 *
 * - adopted: a row without an MC_id takes the MC of its same-minute MCEND row (`mc-adoption.ts`) for
 *   ownership; this needs `exitType` on the input and never copies a cell.
 *
 * Nothing is dropped: a row with an unparseable time gets day null and is listed in every range.
 */
export type RowKind = '' | 'tail' | 'carry';

export interface McRowInput {
	/** Clock text "YYYY-MM-DD HH:MM[:SS]" (T separator accepted). */
	readonly time: string;
	/** MC_id; '' when the row belongs to no MC. */
	readonly mcId: string;
	/** MR cell; the first row with `MCEND` gives the MC its `mcEnd` (the end shown; it no longer limits ownership, D40). */
	readonly mr: string;
	/** ExitType cell; without it (absent or '') no row is adopted from this one. */
	readonly exitType?: string;
}

export interface McOwnedRow<T> {
	readonly row: T;
	/** Position after the stable time sort (the identity of the physical row). */
	readonly index: number;
	/** Effective MC id: the stored one, or the adopted one for an id-less row; '' without an MC. */
	readonly mcId: string;
	/** True when `mcId` was adopted (the stored MC_id is empty). */
	readonly adopted: boolean;
	readonly windowDay: TradingDay | null;
	readonly ownerDay: TradingDay | null;
	/** Clock of the MC's first row, null without an MC. */
	readonly mcStart: string | null;
	/** Clock of the MC's first MCEND row, null without an MC or while it still runs. */
	readonly mcEnd: string | null;
	/** Clock of the last row carrying the MC id (an adopted row counts), null without an MC. */
	readonly mcLast: string | null;
	/** Clock of the last row of the MC whose MR is not MCEND; null without an MC or when every row is an MCEND row. */
	readonly mcLastNonEnd: string | null;
}

export interface DayRange {
	readonly from: TradingDay;
	readonly to: TradingDay;
}

export interface RangedRow<T> {
	readonly owned: McOwnedRow<T>;
	readonly kind: RowKind;
}

const MCEND = 'MCEND';
/** Clock text normalised to "YYYY-MM-DD HH:MM:SS" so string order equals time order. */
const CLOCK = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/;

export function normaliseClock(time: string): string | null {
	const match = CLOCK.exec(time.trim());
	if (!match) return null;
	return `${match[1]} ${match[2]}:${match[3]}:${match[4] ?? '00'}`;
}

export function dayOfClock(clock: string | null): TradingDay | null {
	if (clock === null) return null;
	try {
		return tradingDayOf(`${clock.slice(0, 10)}T${clock.slice(11)}Z`);
	} catch {
		return null;
	}
}

interface McSpan {
	start: string;
	end: string | null;
	last: string;
	lastNonEnd: string | null;
}

function spansOf(
	clocks: readonly (string | null)[],
	mcIds: readonly string[],
	inputs: readonly McRowInput[],
) {
	const spans = new Map<string, McSpan>();
	inputs.forEach((input, index) => {
		const clock = clocks[index];
		const mcId = mcIds[index];
		if (!mcId || clock === null || clock === undefined) return;
		const span = spans.get(mcId) ?? { start: clock, end: null, last: clock, lastNonEnd: null };
		if (clock < span.start) span.start = clock;
		if (clock > span.last) span.last = clock;
		const isEnd = input.mr.trim() === MCEND;
		if (isEnd && (span.end === null || clock < span.end)) span.end = clock;
		if (!isEnd && (span.lastNonEnd === null || clock > span.lastNonEnd))
			span.lastNonEnd = clock;
		spans.set(mcId, span);
	});
	return spans;
}

/** Ownership of every row of one chart; rows come back sorted by time (stable), none dropped. */
export function assignMcOwnership<T>(
	rows: readonly T[],
	read: (row: T) => McRowInput,
): McOwnedRow<T>[] {
	const decorated = rows.map((row, position) => {
		const input = read(row);
		return { row, input, clock: normaliseClock(input.time), position };
	});
	decorated.sort((a, b) => {
		if (a.clock === b.clock) return a.position - b.position;
		if (a.clock === null) return 1;
		if (b.clock === null) return -1;
		return a.clock < b.clock ? -1 : 1;
	});
	const inputs = decorated.map((entry) => entry.input);
	const clocks = decorated.map((entry) => entry.clock);
	const mcIds = adoptSameMinuteIds(
		decorated.map((entry) => ({
			minute: entry.clock === null ? null : entry.clock.slice(0, 16),
			mcId: entry.input.mcId,
			exitType: entry.input.exitType ?? '',
		})),
	);
	const spans = spansOf(clocks, mcIds, inputs);
	return decorated.map((entry, index) => {
		const windowDay = dayOfClock(entry.clock);
		const mcId = mcIds[index] ?? '';
		const span = mcId ? spans.get(mcId) : undefined;
		return {
			row: entry.row,
			index,
			mcId,
			adopted: mcId !== '' && entry.input.mcId === '',
			windowDay,
			ownerDay:
				span !== undefined && entry.clock !== null ? dayOfClock(span.start) : windowDay,
			mcStart: span?.start ?? null,
			mcEnd: span?.end ?? null,
			mcLast: span?.last ?? null,
			mcLastNonEnd: span?.lastNonEnd ?? null,
		};
	});
}

/** Kind of one row for a range, or null when the row is not listed in that range. */
export function kindInRange<T>(owned: McOwnedRow<T>, range: DayRange): RowKind | null {
	const { windowDay, ownerDay } = owned;
	if (windowDay === null || ownerDay === null) return '';
	if (ownerDay >= range.from && ownerDay <= range.to) return ownerDay === windowDay ? '' : 'tail';
	if (ownerDay < range.from && windowDay >= range.from && windowDay <= range.to) return 'carry';
	return null;
}

export interface RowsInRangeOptions {
	/**
	 * `hide` (default, D41): a row is listed only in the range that holds its owner day, so a row of an MC that
	 * started before the range (kind `carry`) is NOT listed again on the later day; it stays on its owner day
	 * (as own or tail). `list` keeps the pre-D41 behaviour and lists those rows as `carry` too (the Chart
	 * page plots rows by clock time and needs them next to their candles).
	 */
	readonly carry?: 'hide' | 'list';
}

/** The rows listed for a range, each physical row at most once, in time order. */
export function rowsInRange<T>(
	owned: readonly McOwnedRow<T>[],
	range: DayRange,
	options: RowsInRangeOptions = {},
): RangedRow<T>[] {
	const hideCarry = options.carry !== 'list';
	return owned.flatMap((entry) => {
		const kind = kindInRange(entry, range);
		if (kind === null || (kind === 'carry' && hideCarry)) return [];
		return [{ owned: entry, kind }];
	});
}
