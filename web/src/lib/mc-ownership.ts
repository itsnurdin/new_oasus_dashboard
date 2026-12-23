import { adoptSameMinuteIds } from '@/lib/mc-adoption';
import { addTradingDays, dayEndClockOf, type TradingDay, tradingDayOf } from '@/lib/trading-day';
import { calendarSpanOf, spanDaysOf } from '@/lib/trading-range';

/**
 * Magnetic Cycle (MC) ownership of the pipeline rows of ONE chart. Clock values are ET, as-is (D19).
 *
 * D-56: the day cut is the one of the zone the rows are read for (`zone`, default Zone 1). "17:00" below is the Zone 1 cut;
 * it is 23:00 in Zone 2 and 05:00 of the next date in Zone 3. An unconfigured zone has no trading day: its rows get day null.
 *
 * - windowDay: the nominal 17:00 cut of the row's own time.
 * - ownerDay: every row that carries an MC id (stored or adopted) belongs to the day its MC started (D40;
 *   before D40 the MC ended at its first MCEND row, so later rows of the same id fell to the window day).
 *   D45: the MC starts at its TpPdL: `ownerStart` = the earlier of its first row and the earliest non-empty
 *   TpPdLtime of the id (constant per MC, C SPEC DRV-14) that a row dated like the MC's first loaded row carries
 *   (`tpOnDateOf`, council C1: a page reads the same value on every page that loads that first row). An MC whose TpPdL formed before 17:00 belongs to that
 *   trading day even when its first row lies after 17:00. D49 (F5): Set Story reads the same owner day (one rule).
 *   Only a row without an MC id takes the window day. The next MC of the chart starts its own day.
 *   D48 (F4): the tail rule is two explicit steps (`ownerDayOfMc`, `detectionPhaseOf`, `tailPlacementOf`): STEP 1 the
 *   owner trading day is the day of the MC's TpPdLtime; STEP 2 a row before the 17:00 that ends that day is a normal row,
 *   a row at or after it is a tail row. The kind `tail` and the grey `noPZ` read these two steps, nothing else.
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
	/** TpPdLtime cell (clock text); '' or absent when the row has none. Decides the owner day (D45, D49). */
	readonly tpPdLtime?: string;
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
	 * STEP 2 of the tail rule (D48): the detection time of the row against the 17:00 that ends `ownerDay`. `after` = a
	 * tail row of its MC (or a carry row), `before` = a normal row of the owner day. Null for an unparseable time.
	 */
	readonly phase: DetectionPhase | null;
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
	 * D41 amendment 2: the calendar date of the row is at most `spanDaysOf(zone).after` days after its owner day, so the
	 * single-day page of the owner day loads it (and so does every range that holds the owner day). False without an MC.
	 */
	readonly inOwnerSpan: boolean;
	/** Clock of the MC's first row, null without an MC. */
	readonly mcStart: string | null;
	/**
	 * Clock that decides the owner day (D45, STEP 1 of D48): the earlier of `mcStart` and the MC's TpPdLtime, or
	 * `mcStart` for an MC without TpPdLtime. Null without an MC.
	 */
	readonly ownerStart: string | null;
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

/** Trading day of a normalised clock in the zone (default Zone 1); null when it does not parse or the zone is unconfigured. */
export function dayOfClock(clock: string | null, zone?: string | null): TradingDay | null {
	if (clock === null) return null;
	try {
		return tradingDayOf(`${clock.slice(0, 10)}T${clock.slice(11)}Z`, zone);
	} catch {
		return null;
	}
}

interface McSpan {
	/** Every clock of the MC, ascending. */
	clocks: string[];
	/** Earliest normalised TpPdLtime per clock of the MC's loaded rows (only clocks whose row carries one). */
	tps: Map<string, string>;
	start: string;
	/** Earliest normalised TpPdLtime of the rows on the calendar date of `start`, null when none (or it is not read). */
	tp: string | null;
	end: string | null;
	last: string;
	lastNonEnd: string | null;
}

/**
 * The TpPdLtime a page reads for an MC (D45, council C1): the earliest one on a row dated like the MC's first loaded
 * row, null when none. A page loads whole calendar dates, so every page and every simulation that loads that first
 * row loads all rows of its date and reads the same value; a TpPdLtime that only a later row carries is ignored (it
 * would not be the same on pages that stop before that row), and the MC then starts at its first row.
 */
function tpOnDateOf(first: string, tps: Iterable<readonly [string, string]>): string | null {
	const date = first.slice(0, 10);
	let tp: string | null = null;
	for (const [clock, value] of tps)
		if (clock.slice(0, 10) === date && (tp === null || value < tp)) tp = value;
	return tp;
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
			tps: new Map<string, string>(),
			start: clock,
			tp: null,
			end: null,
			last: clock,
			lastNonEnd: null,
		};
		span.clocks.push(clock);
		if (clock < span.start) span.start = clock;
		const tp = input.tpPdLtime ? normaliseClock(input.tpPdLtime) : null;
		if (tp !== null) {
			const known = span.tps.get(clock);
			if (known === undefined || tp < known) span.tps.set(clock, tp);
		}
		if (clock > span.last) span.last = clock;
		const isEnd = input.mr.trim() === MCEND;
		if (isEnd && (span.end === null || clock < span.end)) span.end = clock;
		if (!isEnd && (span.lastNonEnd === null || clock > span.lastNonEnd))
			span.lastNonEnd = clock;
		spans.set(mcId, span);
	});
	for (const span of spans.values()) {
		span.clocks.sort();
		span.tp = tpOnDateOf(span.start, span.tps.entries());
	}
	return spans;
}

/** The clock an MC starts at: its TpPdLtime when that is before its first row, else the first row (both normalised). */
const earlierStart = (first: string, tp: string | null) => (tp !== null && tp < first ? tp : first);

/**
 * D45: the MC start = its TpPdL when that lies before the first row, else the first row. The TpPdL acts as a virtual
 * first row of the MC: a page sees it only when its calendar date is loaded, i.e. not before the date of the chart's
 * first loaded row (`frontDate`). So a page whose loaded span begins after the TpPdL date (the Monday page of an MC
 * that started on the Friday before a weekend) perceives the MC start exactly as before D45, and every D41 proof that
 * holds for rows holds for this virtual row too.
 */
const startOf = (first: string, tp: string | null, frontDate: string | null) =>
	tp !== null && frontDate !== null && tp.slice(0, 10) >= frontDate
		? earlierStart(first, tp)
		: first;

/**
 * STEP 1 of the tail rule (D48, operator 2026-12-11): the OWNER trading day of an MC is the trading day of its
 * TpPdLtime; an MC without one (or whose TpPdLtime is not before its first row) takes the day of its first row. This
 * is the ONE function that sets the owner day: `assignMcOwnership` calls it for every MC (council F1, COR-1), so
 * Single Story, TSP Log, Chart page and Set Story read the same STEP 1.
 *
 * `frontDate` (D45): the calendar date of the chart's first loaded row. A page sees the TpPdL only when its date is
 * loaded, so a TpPdL dated before `frontDate` is ignored (null = no rows are loaded: the first row decides). Leave it
 * out (undefined) to apply the TpPdL as is. `tpPdLtime` is the value the page read (`tpOnDateOf`, council C1).
 */
export function ownerDayOfMc(
	firstRow: string,
	tpPdLtime: string | null | undefined,
	frontDate?: string | null,
	zone?: string | null,
): TradingDay | null {
	const first = normaliseClock(firstRow);
	if (first === null) return null;
	const tp = tpPdLtime ? normaliseClock(tpPdLtime) : null;
	return dayOfClock(
		frontDate === undefined ? earlierStart(first, tp) : startOf(first, tp, frontDate),
		zone,
	);
}

/** The clock text that ends a trading day of the zone (Zone 1: D 17:00:00); null for an unconfigured zone. */
export const ownerDayEndOf = (day: TradingDay, zone?: string | null): string | null =>
	dayEndClockOf(day, zone);

/** Where a detection lies against the clock that ends its MC's owner day (17:00 in Zone 1). */
export type DetectionPhase = 'before' | 'after';

/**
 * STEP 2 of the tail rule (D48): a detection time before the 17:00 that ends the owner day is a normal row of that day
 * (`before`); at or after it (the next trading day's clock) it is a tail row (`after`). Null when the time or the owner
 * day is missing or does not parse: the row is then no tail row.
 */
export function detectionPhaseOf(
	time: string,
	ownerDay: TradingDay | null,
	zone?: string | null,
): DetectionPhase | null {
	const clock = normaliseClock(time);
	const end = ownerDay === null ? null : ownerDayEndOf(ownerDay, zone);
	if (clock === null || end === null) return null;
	return clock < end ? 'before' : 'after';
}

export interface TailPlacement {
	/** STEP 1: the owner trading day, null without an MC start. */
	readonly ownerDay: TradingDay | null;
	/** STEP 2: `after` = a tail row; null when it cannot be told. */
	readonly phase: DetectionPhase | null;
}

/**
 * Both steps for one row: its detection time against the start clock of its MC (`ownerStart`, null without an MC).
 * The label zone (`tail · noPZ` in the Prezone clock, `tail · Postzone` in the Postzone clock) is read from the row time by
 * `pipelineTag`; it is not part of the placement.
 */
export function tailPlacementOf(
	time: string,
	ownerStart: string | null,
	zone?: string | null,
): TailPlacement {
	const ownerDay = dayOfClock(ownerStart === null ? null : normaliseClock(ownerStart), zone);
	return { ownerDay, phase: detectionPhaseOf(time, ownerDay, zone) };
}

/** First clock >= `front` of the time-sorted clocks (unparseable clocks, null, sort last); null when none. */
function firstAtOrAfter(clocks: readonly (string | null)[], front: string): string | null {
	let low = 0;
	let high = clocks.length;
	while (low < high) {
		const middle = (low + high) >> 1;
		const value = clocks[middle];
		if (value !== null && value !== undefined && value < front) low = middle + 1;
		else high = middle;
	}
	return clocks[low] ?? null;
}

/**
 * The day that lists a row of an MC no page else lists (null when some page lists it). A page for trading day X loads
 * the rows dated X-2 .. X+1 (Zone 1; `spanDaysOf` of the zone) and takes the MC start from the first of them (D45: or from the earliest TpPdLtime those
 * rows carry, when earlier), so it lists the row as own / tail when that start is in day X. Only the pages X of
 * calendar date-1 .. date+2 (Zone 1) load the row, and the rows of THIS page decide all of them: every first row lies between
 * the page front and the row itself, and a page reads the TpPdLtime only from the rows dated like its first loaded row of the
 * MC (`tpOnDateOf`), so it is the same value on every page that loads that first row.
 */
function fallbackDayOf(
	span: McSpan,
	clock: string,
	chartClocks: readonly (string | null)[],
	zone: string | null | undefined,
): TradingDay | null {
	const { before, after } = spanDaysOf(zone);
	const date = clock.slice(0, 10);
	for (let shift = -after; shift <= before; shift++) {
		const page = addTradingDays(date, shift);
		const front = `${addTradingDays(page, -before)} 00:00:00`;
		const back = addTradingDays(page, after);
		const loaded = span.clocks.filter((value) => value >= front && value.slice(0, 10) <= back);
		const first = loaded[0];
		if (first === undefined) continue;
		const chartFirst = span.tps.size === 0 ? null : firstAtOrAfter(chartClocks, front);
		const tp = tpOnDateOf(
			first,
			loaded.flatMap((value) => {
				const known = span.tps.get(value);
				return known === undefined ? [] : [[value, known] as const];
			}),
		);
		if (ownerDayOfMc(first, tp, chartFirst?.slice(0, 10) ?? null, zone) === page) return null;
	}
	return addTradingDays(date, -after);
}

/** Ownership of every row of one chart in a zone (default Zone 1); rows come back sorted by time (stable), none dropped. */
export function assignMcOwnership<T>(
	rows: readonly T[],
	read: (row: T) => McRowInput,
	zone?: string | null,
): McOwnedRow<T>[] {
	const { after } = spanDaysOf(zone);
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
	const frontDate = firstClock?.slice(0, 10) ?? null;
	/** Last calendar date (`YYYY-MM-DD`) that the single-day page of an MC's owner day loads, per MC id. */
	const ownerSpanEnd = new Map<string, string>();
	for (const [mcId, span] of spans) {
		const ownerDay = ownerDayOfMc(span.start, span.tp, frontDate, zone);
		if (ownerDay !== null) ownerSpanEnd.set(mcId, addTradingDays(ownerDay, after));
	}
	return decorated.map((entry, index) => {
		const windowDay = dayOfClock(entry.clock, zone);
		const mcId = mcIds[index] ?? '';
		const span = mcId ? spans.get(mcId) : undefined;
		const ownerStart = span === undefined ? null : startOf(span.start, span.tp, frontDate);
		const ownerDay =
			span !== undefined && entry.clock !== null
				? ownerDayOfMc(span.start, span.tp, frontDate, zone)
				: windowDay;
		return {
			row: entry.row,
			index,
			mcId,
			adopted: mcId !== '' && entry.input.mcId === '',
			windowDay,
			ownerDay,
			phase: entry.clock === null ? null : detectionPhaseOf(entry.clock, ownerDay, zone),
			fallbackDay:
				span !== undefined && entry.clock !== null
					? fallbackDayOf(span, entry.clock, clocks, zone)
					: null,
			startKnown: ownerStart !== null && firstClock !== null && firstClock < ownerStart,
			inOwnerSpan:
				entry.clock !== null && entry.clock.slice(0, 10) <= (ownerSpanEnd.get(mcId) ?? ''),
			mcStart: span?.start ?? null,
			ownerStart,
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
function mayHide<T>(owned: McOwnedRow<T>, range: DayRange, zone?: string | null): boolean {
	if (range.from === range.to) return true;
	if (!owned.startKnown || !owned.inOwnerSpan || owned.ownerStart === null) return false;
	return (
		owned.ownerStart.slice(0, 10) >
		calendarSpanOf({ start: range.from, end: range.to }, zone).from
	);
}

/** Kind and listing day of one row for a range, or null when the row is not listed in that range. */
function placeInRange<T>(
	owned: McOwnedRow<T>,
	range: DayRange,
	zone?: string | null,
): { kind: RowKind; day: TradingDay | null } | null {
	const { windowDay, ownerDay, fallbackDay } = owned;
	if (windowDay === null || ownerDay === null) return { kind: '', day: windowDay };
	// D48 STEP 2: a row after the clock that ends its owner day is a tail row of it.
	if (within(ownerDay, range))
		return { kind: owned.phase === 'after' ? 'tail' : '', day: ownerDay };
	if (fallbackDay !== null && within(fallbackDay, range))
		return { kind: 'tail', day: fallbackDay };
	if (ownerDay < range.from && within(windowDay, range))
		return mayHide(owned, range, zone)
			? { kind: 'carry', day: windowDay }
			: { kind: 'tail', day: windowDay };
	return null;
}

/** Kind of one row for a range, or null when the row is not listed in that range. */
export function kindInRange<T>(
	owned: McOwnedRow<T>,
	range: DayRange,
	zone?: string | null,
): RowKind | null {
	return placeInRange(owned, range, zone)?.kind ?? null;
}

export interface RowsInRangeOptions {
	/**
	 * `hide` (default, D41): a row is listed only in the range that holds its owner day, so a row of an MC that
	 * started before the range (kind `carry`) is NOT listed again on the later day; it stays on its owner day
	 * (as own or tail). `list` keeps the pre-D41 behaviour and lists those rows as `carry` too (the Chart
	 * page plots rows by clock time and needs them next to their candles).
	 */
	readonly carry?: 'hide' | 'list';
	/** The zone the rows were owned for (default Zone 1): the calendar span its pages load. */
	readonly zone?: string | null;
}

/** The rows listed for a range, each physical row at most once, in time order. */
export function rowsInRange<T>(
	owned: readonly McOwnedRow<T>[],
	range: DayRange,
	options: RowsInRangeOptions = {},
): RangedRow<T>[] {
	const hideCarry = options.carry !== 'list';
	return owned.flatMap((entry) => {
		const place = placeInRange(entry, range, options.zone);
		if (place === null || (place.kind === 'carry' && hideCarry)) return [];
		return [{ owned: entry, kind: place.kind, day: place.day }];
	});
}
