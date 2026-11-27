import { type TradingDay, tradingDayOf } from '@/lib/trading-day';

/**
 * Magnetic Cycle (MC) ownership of the pipeline rows of ONE chart. Clock values are ET, as-is (D19).
 *
 * - windowDay: the nominal 17:00 cut of the row's own time.
 * - ownerDay: while an MC has not reached its first MCEND row, all its rows belong to the day the
 *   MC started; from then on (and for rows without an MC_id) the window day applies.
 * - kind, relative to a requested day range: '' (own day), 'tail' (an own-MC row past 17:00, shown
 *   in the owner's range) or 'carry' (a row whose owner day lies before the range, shown on the
 *   day it falls in). Each physical row appears once per range.
 *
 * Nothing is dropped: a row with an unparseable time gets day null and is listed in every range.
 */
export type RowKind = '' | 'tail' | 'carry';

export interface McRowInput {
	/** Clock text "YYYY-MM-DD HH:MM[:SS]" (T separator accepted). */
	readonly time: string;
	/** MC_id; '' when the row belongs to no MC. */
	readonly mcId: string;
	/** MR cell; the first row with `MCEND` ends its MC. */
	readonly mr: string;
}

export interface McOwnedRow<T> {
	readonly row: T;
	/** Position after the stable time sort (the identity of the physical row). */
	readonly index: number;
	readonly windowDay: TradingDay | null;
	readonly ownerDay: TradingDay | null;
	/** Clock of the MC's first row, null without an MC. */
	readonly mcStart: string | null;
	/** Clock of the MC's first MCEND row, null without an MC or while it still runs. */
	readonly mcEnd: string | null;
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

function normaliseClock(time: string): string | null {
	const match = CLOCK.exec(time.trim());
	if (!match) return null;
	return `${match[1]} ${match[2]}:${match[3]}:${match[4] ?? '00'}`;
}

function dayOfClock(clock: string | null): TradingDay | null {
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
}

function spansOf(clocks: readonly (string | null)[], inputs: readonly McRowInput[]) {
	const spans = new Map<string, McSpan>();
	inputs.forEach((input, index) => {
		const clock = clocks[index];
		if (!input.mcId || clock === null || clock === undefined) return;
		const span = spans.get(input.mcId) ?? { start: clock, end: null };
		if (clock < span.start) span.start = clock;
		if (input.mr.trim() === MCEND && (span.end === null || clock < span.end)) span.end = clock;
		spans.set(input.mcId, span);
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
	const spans = spansOf(clocks, inputs);
	return decorated.map((entry, index) => {
		const windowDay = dayOfClock(entry.clock);
		const span = entry.input.mcId ? spans.get(entry.input.mcId) : undefined;
		const running =
			span !== undefined &&
			entry.clock !== null &&
			(span.end === null || entry.clock <= span.end);
		return {
			row: entry.row,
			index,
			windowDay,
			ownerDay: running && span ? dayOfClock(span.start) : windowDay,
			mcStart: span?.start ?? null,
			mcEnd: span?.end ?? null,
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

/** The rows listed for a range, each physical row at most once, in time order. */
export function rowsInRange<T>(owned: readonly McOwnedRow<T>[], range: DayRange): RangedRow<T>[] {
	return owned.flatMap((entry) => {
		const kind = kindInRange(entry, range);
		return kind === null ? [] : [{ owned: entry, kind }];
	});
}
