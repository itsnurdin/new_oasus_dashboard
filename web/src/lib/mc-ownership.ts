import { adoptSameMinuteIds } from '@/lib/mc-adoption';
import { addTradingDays, type TradingDay, tradingDayOf } from '@/lib/trading-day';
import { calendarSpanOf, SPAN_DAYS_AFTER, SPAN_DAYS_BEFORE } from '@/lib/trading-range';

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
 *   Each physical row appears once per range. A page loads only `calendarSpanOf` of its range, so an MC that outlives the
 *   span of its start day can leave a row on no page; `fallbackDay` lists such a row on the last day that loads it.
 *   A RANGE of more than one day reads the MC start from its own first loaded row and cannot rely on `fallbackDay`
 *   (it models single-day pages): it hides a row as `carry` only when `mayHide` holds (D41 amendment 2), else the
 *   row is listed as `tail` on the view of its own window day.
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
	/**
	 * D41 amendment: the day that lists the row when NO page lists it as an own or tail row. A page loads only the
	 * calendar span of its range (`calendarSpanOf`), so an MC that outlives the span of its start day shows a later
	 * page a start that is not its own: that page may class a row `carry` (hidden) while the start day's page does not
	 * load it. For such a row `fallbackDay` is the last trading day whose page still loads it (its calendar date minus
	 * the days a page loads after its range); the row is listed there as `tail`, so it is never listed on no day.
	 * Null for a row some page already lists, and for a row without an MC or with an unparseable time.
	 */
	readonly fallbackDay: TradingDay | null;
	/**
	 * D41 amendment 2: an earlier row of the chart is loaded before the first row of the MC, so the loaded first row
	 * is a start and not a row cut off by the front of the loaded span. False without an MC.
	 */
	readonly startKnown: boolean;
	/**
	 * D41 amendment 2: the calendar date of the row is at most `SPAN_DAYS_AFTER` days after its owner day, so the
	 * single-day page of the owner day loads it (and so does every range that holds the owner day). False without an MC.
	 */
	readonly inOwnerSpan: boolean;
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
	/** The trading day the row is listed under in this range (its window day for a `carry` row). */
	readonly day: TradingDay | null;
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
	/** Every clock of the MC, ascending. */
	clocks: string[];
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
		const span = spans.get(mcId) ?? {
			clocks: [],
			start: clock,
			end: null,
			last: clock,
			lastNonEnd: null,
		};
		span.clocks.push(clock);
		if (clock < span.start) span.start = clock;
		if (clock > span.last) span.last = clock;
		const isEnd = input.mr.trim() === MCEND;
		if (isEnd && (span.end === null || clock < span.end)) span.end = clock;
		if (!isEnd && (span.lastNonEnd === null || clock > span.lastNonEnd))
			span.lastNonEnd = clock;
		spans.set(mcId, span);
	});
	for (const span of spans.values()) span.clocks.sort();
	return spans;
}

/**
 * The day that lists a row of an MC no page else lists (null when some page lists it). A page for trading day X loads
 * the rows dated X-2 .. X+1 and takes the MC start from the first of them, so it lists the row as own / tail when that
 * first row is in day X. Only the pages X of calendar date-1 .. date+2 load the row, and every one of their first rows
 * lies between the page front and the row itself, so the rows of THIS page decide all of them.
 */
function fallbackDayOf(clocks: readonly string[], clock: string): TradingDay | null {
	const date = clock.slice(0, 10);
	for (let shift = -SPAN_DAYS_AFTER; shift <= SPAN_DAYS_BEFORE; shift++) {
		const page = addTradingDays(date, shift);
		const front = `${addTradingDays(page, -SPAN_DAYS_BEFORE)} 00:00:00`;
		const first = clocks.find((value) => value >= front);
		if (first !== undefined && dayOfClock(first) === page) return null;
	}
	return addTradingDays(date, -SPAN_DAYS_AFTER);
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
	const firstClock = clocks.find((clock) => clock !== null) ?? null;
	/** Last calendar date (`YYYY-MM-DD`) that the single-day page of an MC's owner day loads, per MC id. */
	const ownerSpanEnd = new Map<string, string>();
	for (const [mcId, span] of spans) {
		const ownerDay = dayOfClock(span.start);
		if (ownerDay !== null) ownerSpanEnd.set(mcId, addTradingDays(ownerDay, SPAN_DAYS_AFTER));
	}
	return decorated.map((entry, index) => {
		const windowDay = dayOfClock(entry.clock);
		const mcId = mcIds[index] ?? '';
		const span = mcId ? spans.get(mcId) : undefined;
		const ownerDay =
			span !== undefined && entry.clock !== null ? dayOfClock(span.start) : windowDay;
		return {
			row: entry.row,
			index,
			mcId,
			adopted: mcId !== '' && entry.input.mcId === '',
			windowDay,
			ownerDay,
			fallbackDay:
				span !== undefined && entry.clock !== null
					? fallbackDayOf(span.clocks, entry.clock)
					: null,
			startKnown: span !== undefined && firstClock !== null && firstClock < span.start,
			inOwnerSpan:
				entry.clock !== null && entry.clock.slice(0, 10) <= (ownerSpanEnd.get(mcId) ?? ''),
			mcStart: span?.start ?? null,
			mcEnd: span?.end ?? null,
			mcLast: span?.last ?? null,
			mcLastNonEnd: span?.lastNonEnd ?? null,
		};
	});
}

const within = (day: TradingDay, range: DayRange) => day >= range.from && day <= range.to;

/**
 * May a `carry` row be hidden on this view (D41 amendment 2)? A single day: always, `fallbackDay` proves that some page
 * lists the row. A range reads the MC start from its first loaded row, so it hides the row only when the page of the
 * owner day surely lists it: (a) the start is KNOWN here (`startKnown`, and the loaded span begins at least one calendar
 * day before the start, so the MC has no row on that first day) and (b) the row lies in the span every range holding
 * the owner day loads (`inOwnerSpan`). Anything else is listed on the view of its own window day, so no row is lost
 * (a row may then be listed on two views of one partition, never twice on one).
 */
function mayHide<T>(owned: McOwnedRow<T>, range: DayRange): boolean {
	if (range.from === range.to) return true;
	if (!owned.startKnown || !owned.inOwnerSpan || owned.mcStart === null) return false;
	return owned.mcStart.slice(0, 10) > calendarSpanOf({ start: range.from, end: range.to }).from;
}

/** Kind and listing day of one row for a range, or null when the row is not listed in that range. */
function placeInRange<T>(
	owned: McOwnedRow<T>,
	range: DayRange,
): { kind: RowKind; day: TradingDay | null } | null {
	const { windowDay, ownerDay, fallbackDay } = owned;
	if (windowDay === null || ownerDay === null) return { kind: '', day: windowDay };
	if (within(ownerDay, range))
		return { kind: ownerDay === windowDay ? '' : 'tail', day: ownerDay };
	if (fallbackDay !== null && within(fallbackDay, range))
		return { kind: 'tail', day: fallbackDay };
	if (ownerDay < range.from && within(windowDay, range))
		return mayHide(owned, range)
			? { kind: 'carry', day: windowDay }
			: { kind: 'tail', day: windowDay };
	return null;
}

/** Kind of one row for a range, or null when the row is not listed in that range. */
export function kindInRange<T>(owned: McOwnedRow<T>, range: DayRange): RowKind | null {
	return placeInRange(owned, range)?.kind ?? null;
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
		const place = placeInRange(entry, range);
		if (place === null || (place.kind === 'carry' && hideCarry)) return [];
		return [{ owned: entry, kind: place.kind, day: place.day }];
	});
}
