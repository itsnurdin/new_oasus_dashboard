import { dayOfClock, normaliseClock } from '@/lib/mc-ownership';
import { dayLastMinuteOf, isTradingDay, labelOf, windowOf } from '@/lib/trading-day';

/**
 * D39, display only: the documented holes of the candle archive (Oct 2026). System A emits no row while its candle is
 * missing, so an MC that spans a hole has a length and an end that come from the archive, not from the market. The
 * pages mark such an MC (and a few Set Story rows) with one `data gap` pill; nothing stored, counted, filtered or
 * exported changes. Clock values are ET, as stored (D19); both ends of a hole are missing minutes (end inclusive).
 *
 * The table is generated from the hub archive file named in `DATA_GAP_SOURCE`: every run of >= `DATA_GAP_MIN_MINUTES`
 * consecutive missing minutes of the four MT5 charts (isolated 1-minute gaps and the 23-minute outage are not listed).
 * Sept 2026 and the Polygon charts (peth, pbtc) have no Oct hole.
 *
 * D50 adds one hole of ALL six charts: TD 11-01 (31 Oct 17:00 .. 1 Nov 16:59 ET, 25 h because the 1 Nov clock repeats
 * 01:00-01:59), which no archive holds. The Oct archive ends at TD 10-31 and the Nov archive starts cold at TD 11-02.
 */
export const DATA_GAP_MIN_MINUTES = 30;
export const DATA_GAP_SOURCE =
	'../new_main_crypto/data_source/oct_2026/GAPS.csv (README.md next to it)';

export const DATA_GAP_CAUSES = [
	'fx_server_history_weekend_closed',
	'fx_history_boundary_hole',
	'amarkets_eu_dst_repeated_hour',
	'us_dst_change_cold_start',
] as const;

export type DataGapCause = (typeof DATA_GAP_CAUSES)[number];

export interface DataGap {
	readonly chart: string;
	/** First missing minute, "YYYY-MM-DD HH:MM" ET as stored. */
	readonly start: string;
	/** Last missing minute (inclusive), same format. */
	readonly end: string;
	readonly minutes: number;
	readonly cause: DataGapCause;
}

const FX_WEEKEND = 'fx_server_history_weekend_closed';
const FX_BOUNDARY = 'fx_history_boundary_hole';
const AMARKETS_DST = 'amarkets_eu_dst_repeated_hour';
const US_DST_COLD_START = 'us_dst_change_cold_start';

/** D50: why TD 11-01 holds no data (the reason text of its pill). */
export const DATA_GAP_DST_REASON = 'no data: US DST change day, Nov data starts cold at TD 11-02';

const DST_DAY_CHARTS = ['peth', 'pbtc', 'fxeth', 'fxbtc', 'aeth', 'abtc'] as const;

const gap = (
	chart: string,
	start: string,
	end: string,
	minutes: number,
	cause: DataGapCause,
): DataGap => Object.freeze({ chart, start, end, minutes, cause });

/** In time order, fxeth before fxbtc, then the amarkets charts. */
export const DATA_GAPS: readonly DataGap[] = Object.freeze([
	gap('fxeth', '2026-10-02 17:00', '2026-10-04 16:59', 2880, FX_WEEKEND),
	gap('fxbtc', '2026-10-02 17:00', '2026-10-04 16:59', 2880, FX_WEEKEND),
	gap('fxeth', '2026-10-09 17:00', '2026-10-11 16:59', 2880, FX_WEEKEND),
	gap('fxbtc', '2026-10-09 17:00', '2026-10-11 16:59', 2880, FX_WEEKEND),
	gap('fxeth', '2026-10-16 17:00', '2026-10-17 06:33', 814, FX_BOUNDARY),
	gap('fxbtc', '2026-10-16 17:00', '2026-10-17 06:33', 814, FX_BOUNDARY),
	gap('aeth', '2026-10-24 21:00', '2026-10-24 21:59', 60, AMARKETS_DST),
	gap('abtc', '2026-10-24 21:00', '2026-10-24 21:59', 60, AMARKETS_DST),
	// D50: TD 11-01 is 1500 real minutes (the wall clock repeats 01:00-01:59), 1440 on the stored clock.
	...DST_DAY_CHARTS.map((chart) =>
		gap(chart, '2026-10-31 17:00', '2026-11-01 16:59', 1500, US_DST_COLD_START),
	),
]);

/** "YYYY-MM-DD HH:MM" of any clock text, or null when it does not parse. */
function minuteOf(clock: string): string | null {
	const normal = normaliseClock(clock);
	return normal === null ? null : normal.slice(0, 16);
}

/** The hole of `chart` that holds the clock minute (both ends inclusive); null when none. */
export function gapOfInstant(chart: string, clock: string): DataGap | null {
	const minute = minuteOf(clock);
	if (minute === null) return null;
	return (
		DATA_GAPS.find(
			(hole) => hole.chart === chart && minute >= hole.start && minute <= hole.end,
		) ?? null
	);
}

/** Every hole of `chart` that the closed interval [from, to] overlaps, in time order; [] for a bad or reversed interval. */
export function gapsOfInterval(chart: string, from: string, to: string): readonly DataGap[] {
	const first = minuteOf(from);
	const last = minuteOf(to);
	if (first === null || last === null || first > last) return [];
	return DATA_GAPS.filter(
		(hole) => hole.chart === chart && first <= hole.end && last >= hole.start,
	);
}

/** The holes an MC [first row, MCEND or last row] spans plus the pill note (one sentence per hole); null when none. */
export interface McGap {
	readonly gaps: readonly DataGap[];
	readonly note: string;
}

export function mcGapOf(
	chart: string,
	start: string,
	end: string,
	zone?: string | null,
): McGap | null {
	const gaps = gapsOfInterval(chart, start, end);
	if (gaps.length === 0) return null;
	return { gaps, note: gaps.map((hole) => dataGapNote(chart, hole, start, end, zone)).join(' ') };
}

/** The rule sentence of a pill: D50 reason for the DST day, else D39 with what the hole means for an MC or a day. */
function ruleOf(chart: string, hole: DataGap, subject: 'mc' | 'day'): string {
	const span = `candle data of ${chart} is missing from ${hole.start} to ${hole.end} ET (${hole.minutes} minutes, ${hole.cause})`;
	if (hole.cause === US_DST_COLD_START)
		return `display rule D50: ${DATA_GAP_DST_REASON}; ${span}.`;
	const effect =
		subject === 'mc'
			? 'this MC spans the gap, so its length and end are an artefact of the archive, not market behaviour.'
			: 'this trading day holds no stored minute inside the gap, so an empty list is an artefact of the archive, not market behaviour.';
	return `display rule D39: ${span}; ${effect}`;
}

function contextOf(chart: string, clock: string, until?: string, zone?: string | null): string {
	const from = minuteOf(clock) ?? clock;
	const day = dayOfClock(normaliseClock(clock), zone);
	const where = day === null ? chart : `${chart} · ${labelOf(day, zone)}`;
	const to = until === undefined ? '' : ` -> ${minuteOf(until) ?? until} ET`;
	return `${where} · ${from} ET${to}`;
}

/**
 * Title and screen-reader text of the `data gap` pill: the rule, then the context of the row or MC (chart, trading day,
 * date + time ET; `until` makes it an interval).
 */
export function dataGapNote(
	chart: string,
	hole: DataGap,
	clock: string,
	until?: string,
	zone?: string | null,
): string {
	return `${ruleOf(chart, hole, 'mc')} ${contextOf(chart, clock, until, zone)}`;
}

/**
 * The holes a range of whole trading days (inclusive ISO days) overlaps, for an EMPTY page state (no row, no candle):
 * the clock window of the range is [from-1 17:00, to 16:59] in Zone 1 (the default), `windowOf` of the zone else. Null for
 * no overlap, a reversed range, a bad day or a zone without a configured window (it claims no hole).
 */
export function rangeGapOf(
	chart: string,
	from: string,
	to: string,
	zone?: string | null,
): McGap | null {
	if (!isTradingDay(from) || !isTradingDay(to) || from > to) return null;
	const window = windowOf(from, zone);
	const end = dayLastMinuteOf(to, zone);
	if (window === null || end === null) return null;
	const start = window.start.toISOString().slice(0, 16).replace('T', ' ');
	const gaps = gapsOfInterval(chart, start, end);
	if (gaps.length === 0) return null;
	const context = contextOf(chart, start, end, zone);
	return { gaps, note: `${gaps.map((hole) => ruleOf(chart, hole, 'day')).join(' ')} ${context}` };
}

/**
 * Documented Set Story rows of an MC that spans a hole. The Set Story page holds no MC id, so these rows are named by
 * chart + ET minute + a token of their `story_action` (evidence: the operator report of 2026-12-09 and the MC spans
 * of the hub archive review, see D39). Only these rows are marked besides the rows that lie inside a hole.
 * - `isp-opened`: fxeth 16 Oct 09:43 `Inversion-nP-1SP`, the iSP of MC 9b6b902a that only the 17 Oct 06:55 row closes
 *   (its cMCE was 09:48 until the OA-INC-21 hardcode, sst migration 099, D40).
 * - `mc-closed`: the `cMCE` row of the minute an MC that spans a hole ends (9b6b902a, ca2d34dc, dc048ef6).
 */
export type DataGapRole = 'in-gap' | 'isp-opened' | 'mc-closed';

export interface DataGapAnchor {
	readonly chart: string;
	readonly minute: string;
	readonly role: Exclude<DataGapRole, 'in-gap'>;
	/** First missing minute of the hole the MC spans (key into `DATA_GAPS` with `chart`). */
	readonly gapStart: string;
	/** The row counts when its `story_action` contains this text. */
	readonly storyActionIncludes: string;
	readonly mcId: string;
}

const anchor = (value: DataGapAnchor): DataGapAnchor => Object.freeze(value);

export const DATA_GAP_ANCHORS: readonly DataGapAnchor[] = Object.freeze([
	anchor({
		chart: 'fxeth',
		minute: '2026-10-16 09:43',
		role: 'isp-opened',
		gapStart: '2026-10-16 17:00',
		storyActionIncludes: 'Inversion-nP-1SP',
		mcId: '9b6b902a',
	}),
	anchor({
		chart: 'fxeth',
		minute: '2026-10-17 06:55',
		role: 'mc-closed',
		gapStart: '2026-10-16 17:00',
		storyActionIncludes: 'cMCE',
		mcId: '9b6b902a',
	}),
	anchor({
		chart: 'fxeth',
		minute: '2026-10-04 21:14',
		role: 'mc-closed',
		gapStart: '2026-10-02 17:00',
		storyActionIncludes: 'cMCE',
		mcId: 'ca2d34dc',
	}),
	anchor({
		chart: 'fxbtc',
		minute: '2026-10-11 22:33',
		role: 'mc-closed',
		gapStart: '2026-10-09 17:00',
		storyActionIncludes: 'cMCE',
		mcId: 'dc048ef6',
	}),
]);

export interface DataGapMark {
	readonly gap: DataGap;
	readonly role: DataGapRole;
	/** Title and screen-reader text of the pill. */
	readonly note: string;
}

/**
 * The mark of one Set Story row (chart, ET clock, stored `story_action`), or null when the row is not affected. The MC spans
 * are the same in every zone; `zone` only names the trading day of the note.
 */
export function gapMarkOfRecord(
	chart: string,
	clock: string,
	storyAction: string | null,
	zone?: string | null,
): DataGapMark | null {
	const minute = minuteOf(clock);
	if (minute === null) return null;
	const inside = gapOfInstant(chart, minute);
	const noteOf = (hole: DataGap) => dataGapNote(chart, hole, minute, undefined, zone);
	if (inside) return { gap: inside, role: 'in-gap', note: noteOf(inside) };
	for (const entry of DATA_GAP_ANCHORS) {
		if (entry.chart !== chart || entry.minute !== minute) continue;
		if (!(storyAction ?? '').includes(entry.storyActionIncludes)) continue;
		const hole = DATA_GAPS.find(
			(item) => item.chart === chart && item.start === entry.gapStart,
		);
		if (hole) return { gap: hole, role: entry.role, note: noteOf(hole) };
	}
	return null;
}
