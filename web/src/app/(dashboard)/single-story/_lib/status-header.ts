import type { ChartId } from '@/config/charts';
import { gapsOfInterval, rangeGapOf } from '@/lib/data-gaps';
import {
	etOfIso,
	formatEtIso,
	LIVE_HELD_TEXT,
	liveAgeText,
	liveFreshnessOf,
} from '@/lib/live-day-status';
import { dayOfClock, normaliseClock } from '@/lib/mc-ownership';
import {
	dayLastMinuteOf,
	labelOf,
	nonDefaultZone,
	type TradingDay,
	windowOf,
} from '@/lib/trading-day';
import { liveDayOf } from '@/services/sst/mappers';
import type { PipelineLiveStatus, PipelineRow } from '@/types/pipeline';
import type { SstLiveDay } from '@/types/sst';

/**
 * D57 (v0.1.31): status header of the Single Story page, one status per shown trading day. Pure, no clock read: the
 * age is the API's `data_age_seconds` and the freshness limits are the shared ones of `lib/live-day-status.ts` (D54).
 * Clock values are ET as stored or served (D19, D28); nothing is converted.
 *
 * State machine (first match wins):
 * - batch day (no live day while serving is on): `data gap` when a documented hole (D39, D50) covers the whole
 *   window of the day in the zone (17:00-16:59 in Zone 1), or touches it and the day lists no row; else `historical`, a partial hole named in the reason; a day above the release horizon and after every listed live day is `pending` (no cycle yet);
 * - final live day: `final` when the chart coverage is ok, else `final (<state>)` (held / absent / incomplete);
 * - open live day: `pending` (no worker cycle yet) > `stalled` (cycle older than 600 s) > the chart state of the cycle
 *   (`down`, `held: SR edge` / `held: B error`, `stale`, any other token verbatim) > `delayed` (180..600 s) > `pending`
 *   (the chart has no bar yet or the cycle does not list it) > `running`. A stalled cycle wins over a chart state,
 *   which is from that old cycle. A chart with bars but no row yet is `running`: B just has no cross yet.
 */
export type SingleStoryState =
	| 'running'
	| 'pending'
	| 'delayed'
	| 'stalled'
	| 'down'
	| 'held'
	| 'stale'
	| 'other'
	| 'final'
	| 'final-partial'
	| 'data gap'
	| 'historical';

/** Badge tones (`components/ui/badge`), contrast-tested in light and dark. */
export type StatusTone = 'success' | 'info' | 'warning' | 'destructive' | 'neutral' | 'muted';

export const STATUS_TONE: Readonly<Record<SingleStoryState, StatusTone>> = {
	running: 'success',
	pending: 'info',
	delayed: 'warning',
	stalled: 'destructive',
	down: 'destructive',
	held: 'warning',
	stale: 'warning',
	other: 'muted',
	final: 'neutral',
	'final-partial': 'warning',
	'data gap': 'warning',
	historical: 'muted',
};

/**
 * The cells B writes when it detects something on a bar: the cross (`crossnum`), the action (also the stored `nothing`
 * of a cross without an action), the entry / exit and the AQ GTA type. `MR`, `TpPdL*`, `MC_id`, `route`, `AQnum` are
 * context of such a row, never a detection alone.
 */
export const DETECTION_COLUMNS = [
	'crossnum',
	'action',
	'EntryType',
	'ExitType',
	'AQGTAtype',
] as const;

export function isDetectionRow(cells: Readonly<Record<string, string>>): boolean {
	return DETECTION_COLUMNS.some((column) => (cells[column] ?? '').trim() !== '');
}

export interface StatusClock {
	/** `HH:MM ET` inside the shown trading day, else `YYYY-MM-DD HH:MM ET`. */
	readonly text: string;
	/** `YYYY-MM-DD HH:MM ET`, with the served offset for a live bar. */
	readonly full: string;
}

export interface StatusHloc extends StatusClock {
	/** `live-bar`: the chart last bar of the live status; `rows`: the newest pipeline row of a batch day. */
	readonly source: 'live-bar' | 'rows';
}

/** Visible label of the HLOC time: a batch day reads no candle, so its time is the newest row, said so. */
export type HlocLabel = 'Latest HLOC' | 'Latest row';

export interface SingleStoryDayStatus {
	readonly day: TradingDay;
	readonly label: string;
	readonly state: SingleStoryState;
	/** Pill text (tokens verbatim, never re-cased). */
	readonly text: string;
	readonly tone: StatusTone;
	/** Short reason after the pill, verbatim when it is a stored reason; null when none. */
	readonly reason: string | null;
	readonly detection: StatusClock | null;
	readonly hloc: StatusHloc | null;
	/** `Latest HLOC` on a live day (live status last bar), `Latest row` on a batch day (newest pipeline row). */
	readonly hlocLabel: HlocLabel;
	/** `chart · <label> (<day>) · <state> · <reason> · latest detection <full> · latest HLOC <full> (<source>)`. */
	readonly title: string;
}

interface Verdict {
	readonly state: SingleStoryState;
	readonly text: string;
	readonly reason: string | null;
}

function clockOf(day: TradingDay, clock: string, zone: string | null | undefined): StatusClock {
	const full = `${clock.slice(0, 16)} ET`;
	return { text: dayOfClock(clock, zone) === day ? `${clock.slice(11, 16)} ET` : full, full };
}

function liveBarOf(
	day: TradingDay,
	iso: string | null,
	zone: string | null | undefined,
): StatusHloc | null {
	if (iso === null) return null;
	const parts = etOfIso(iso);
	if (!parts) return { text: iso, full: iso, source: 'live-bar' };
	const clock = clockOf(day, `${parts.date} ${parts.time}:00`, zone);
	return { text: clock.text, full: formatEtIso(iso), source: 'live-bar' };
}

/** Clock rows of the chart by trading day, newest row and newest detection per day (row order is not trusted). */
function newestByDay(rows: readonly PipelineRow[], zone: string | null | undefined) {
	const newest = new Map<TradingDay, { any: string; detection: string | null }>();
	for (const row of rows) {
		const clock = normaliseClock(row.cells.time ?? '');
		const day = dayOfClock(clock, zone);
		if (clock === null || day === null) continue;
		const seen = newest.get(day) ?? { any: clock, detection: null };
		const detection =
			isDetectionRow(row.cells) && (seen.detection === null || clock > seen.detection)
				? clock
				: seen.detection;
		newest.set(day, { any: clock > seen.any ? clock : seen.any, detection });
	}
	return newest;
}

function finalVerdict(chart: ChartId, live: SstLiveDay): Verdict {
	const coverage = live.coverage.find((entry) => entry.chart === chart);
	const state = coverage && coverage.state !== 'ok' ? coverage.state : null;
	// The chart's own coverage decides; the day-level `coverage_complete` only when the coverage does not list the chart.
	if (state === null && (coverage !== undefined || live.coverageComplete !== false)) {
		return { state: 'final', text: 'final', reason: null };
	}
	const group = state === null ? 'incomplete' : state.startsWith('held_') ? 'held' : state;
	return { state: 'final-partial', text: `final (${group})`, reason: state };
}

function openVerdict(chart: ChartId, live: SstLiveDay): Verdict {
	const freshness = liveFreshnessOf(live);
	const age =
		live.dataAgeSeconds === null ? null : `data age ${liveAgeText(live.dataAgeSeconds)}`;
	if (freshness.state === 'no-cycle') {
		return { state: 'pending', text: 'pending', reason: 'no worker cycle yet' };
	}
	if (freshness.state === 'stalled') return { state: 'stalled', text: 'stalled', reason: age };
	const entry = live.charts.find((item) => item.chart === chart);
	if (entry && entry.state !== 'ok') {
		const held = LIVE_HELD_TEXT[entry.state];
		const state: SingleStoryState = held
			? 'held'
			: entry.state === 'down' || entry.state === 'stale'
				? entry.state
				: 'other';
		return { state, text: held ?? entry.state, reason: entry.reason };
	}
	if (freshness.state === 'delayed') return { state: 'delayed', text: 'delayed', reason: age };
	if (!entry || entry.lastBarEt === null) {
		return { state: 'pending', text: 'pending', reason: 'no bar yet' };
	}
	return { state: 'running', text: 'running', reason: age };
}

function batchVerdict(
	chart: ChartId,
	day: TradingDay,
	live: PipelineLiveStatus | undefined,
	hasRows: boolean,
	zone?: string | null,
): Verdict {
	// Only a day after every listed live day waits for its first cycle; an older unlisted day stays a batch day.
	const listed = live?.servingEnabled ? live.days.map((entry) => entry.tradingDay) : [];
	if (
		live?.horizonTd != null &&
		listed.length > 0 &&
		day > live.horizonTd &&
		listed.every((entry) => day > entry)
	) {
		return {
			state: 'pending',
			text: 'pending',
			reason: 'waiting for the first live cycle of this trading day',
		};
	}
	// The clock window of the zone; a zone without a configured window claims no hole.
	const start = windowOf(day, zone)?.start.toISOString().slice(0, 16).replace('T', ' ');
	const end = dayLastMinuteOf(day, zone);
	const known = start !== undefined && end !== null;
	const holes = known ? gapsOfInterval(chart, start, end) : [];
	const whole = known && holes.some((hole) => hole.start <= start && hole.end >= end);
	// A day with rows after a partial hole is a normal batch day; only an empty or wholly missing day is the artefact.
	if (whole || (holes.length > 0 && !hasRows)) {
		const gap = rangeGapOf(chart, day, day, zone);
		if (gap) return { state: 'data gap', text: 'data gap', reason: gap.note };
	}
	const partial = holes.map(
		(hole) =>
			`partial data gap: candle data of ${chart} missing ${hole.start} to ${hole.end} ET (${hole.minutes} minutes, ${hole.cause})`,
	);
	return {
		state: 'historical',
		text: 'historical',
		reason: ['batch day (release rows)', ...partial].join('; '),
	};
}

const HLOC_SOURCE: Readonly<Record<StatusHloc['source'], string>> = {
	'live-bar': 'live status last bar',
	rows: 'batch day: newest pipeline row, no candle read',
};

/** One status per shown trading day, newest day first. `rows` = every served row of the chart (any order). */
export function dayStatusesOf({
	chart,
	days,
	rows,
	live,
	zone,
}: {
	chart: ChartId;
	days: readonly TradingDay[];
	rows: readonly PipelineRow[];
	live: PipelineLiveStatus | undefined;
	/** The zone of the page (default Zone 1): its window decides which candle holes count; a non-default zone is named in the title. */
	zone?: string | null;
}): SingleStoryDayStatus[] {
	const named = nonDefaultZone(zone);
	const newest = newestByDay(rows, zone);
	return [...days]
		.sort((a, b) => b.localeCompare(a))
		.map((day) => {
			const liveDay = liveDayOf(live, day);
			const verdict = liveDay
				? liveDay.isFinal
					? finalVerdict(chart, liveDay)
					: openVerdict(chart, liveDay)
				: batchVerdict(chart, day, live, newest.has(day), zone);
			const picked = newest.get(day);
			const hlocLabel: HlocLabel = liveDay ? 'Latest HLOC' : 'Latest row';
			const detection = picked?.detection ? clockOf(day, picked.detection, zone) : null;
			const hloc: StatusHloc | null = liveDay
				? liveBarOf(
						day,
						liveDay.charts.find((item) => item.chart === chart)?.lastBarEt ?? null,
						zone,
					)
				: picked
					? { ...clockOf(day, picked.any, zone), source: 'rows' }
					: null;
			const label = labelOf(day, zone);
			const title = [
				chart,
				`${label} (${day})`,
				verdict.text,
				...(verdict.reason ? [verdict.reason] : []),
				...(named === undefined ? [] : [named]),
				`latest detection ${detection?.full ?? 'none'}`,
				`${hlocLabel.toLowerCase()} ${hloc ? `${hloc.full} (${HLOC_SOURCE[hloc.source]})` : 'none'}`,
			].join(' · ');
			return {
				day,
				label,
				...verdict,
				tone: STATUS_TONE[verdict.state],
				detection,
				hloc,
				hlocLabel,
				title,
			};
		});
}
