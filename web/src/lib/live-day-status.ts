import { labelOf } from '@/lib/trading-day';
import type { SstLiveChart, SstLiveDay } from '@/types/sst';

/**
 * D54 (P3, D-43 page rules), pure display rules of a live trading day. No clock read: the age is the API's
 * `data_age_seconds` (API clock minus the finish of the last worker cycle). Instants are the API's ISO-8601 ET strings
 * with offset (D28); they are read as served, never converted and never labelled UTC.
 */
export const LIVE_DELAYED_AFTER_S = 180;
export const LIVE_STALLED_AFTER_S = 600;

export type LiveTone = 'neutral' | 'warning' | 'destructive' | 'muted' | 'success' | 'info';
export type LiveFreshnessState =
	| 'fresh'
	| 'delayed'
	| 'stalled'
	| 'no-cycle'
	| 'final'
	| 'final-partial'
	| 'final-incomplete';

export interface LiveFreshness {
	readonly state: LiveFreshnessState;
	readonly text: string;
	readonly tone: LiveTone;
	/** Per-chart coverage states of a final day with a chart not ok (`fxeth incomplete · abtc absent`), else ''. */
	readonly detail: string;
}

export interface EtParts {
	readonly date: string;
	readonly time: string;
	readonly offset: string;
}

const ET_ISO = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})(?::\d{2}(?:\.\d+)?)?([+-]\d{2}:\d{2}|Z)$/;
const ET_ISO_IN_TEXT = /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:[+-]\d{2}:\d{2}|Z)/;

/** Wall clock + offset of an ISO-8601 ET string as served, or null when it does not parse. */
export function etOfIso(iso: string): EtParts | null {
	const match = ET_ISO.exec(iso);
	if (!match) return null;
	return { date: match[1], time: match[2], offset: match[3] === 'Z' ? '+00:00' : match[3] };
}

/** `YYYY-MM-DD HH:MM ET (-05:00)`; `none` for null; the raw text when it does not parse (nothing hide). */
export function formatEtIso(iso: string | null): string {
	if (iso === null) return 'none';
	const parts = etOfIso(iso);
	return parts ? `${parts.date} ${parts.time} ET (${parts.offset})` : iso;
}

/** `YYYY-MM-DD HH:MM ET` (no offset); the raw text when it does not parse. */
export function formatEtIsoMinute(iso: string): string {
	const parts = etOfIso(iso);
	return parts ? `${parts.date} ${parts.time} ET` : iso;
}

/** `HH:MM ET`; the raw text when it does not parse. */
export function formatEtIsoTime(iso: string): string {
	const parts = etOfIso(iso);
	return parts ? `${parts.time} ET` : iso;
}

/** `29 s`, `10 min 5 s`, `1 h 2 min`. */
export function liveAgeText(seconds: number): string {
	if (seconds < 60) return `${seconds} s`;
	if (seconds < 3600) return `${Math.floor(seconds / 60)} min ${seconds % 60} s`;
	return `${Math.floor(seconds / 3600)} h ${Math.floor((seconds % 3600) / 60)} min`;
}

/** Coverage group of a final day: both held states read `held`, every other state as stored. */
function coverageGroupOf(state: string): string {
	return state.startsWith('held_') ? 'held' : state;
}

/** `incomplete: fxeth; held: peth, aeth; absent: fxbtc` in first-seen (gsheet) order of the non-ok charts. */
function coverageGroupsText(missing: readonly { chart: string; state: string }[]): string {
	const groups = new Map<string, string[]>();
	for (const entry of missing) {
		const group = coverageGroupOf(entry.state);
		groups.set(group, [...(groups.get(group) ?? []), entry.chart]);
	}
	return [...groups].map(([group, charts]) => `${group}: ${charts.join(', ')}`).join('; ');
}

/**
 * Final day: `final` (success) when every chart is ok; otherwise the warning tone with the non-ok charts by state, also
 * when `coverage_complete` is true (Ledger F5: a held or absent chart is complete coverage but not a clean day).
 */
function finalFreshnessOf(day: SstLiveDay): LiveFreshness {
	const missing = day.coverage.filter((entry) => entry.state !== 'ok');
	const incomplete = day.coverageComplete === false;
	if (missing.length === 0 && !incomplete) {
		return { state: 'final', text: 'final', tone: 'success', detail: '' };
	}
	return {
		state: incomplete ? 'final-incomplete' : 'final-partial',
		text: missing.length > 0 ? `final (${coverageGroupsText(missing)})` : 'final (incomplete)',
		tone: 'warning',
		detail: missing.map((entry) => `${entry.chart} ${entry.state}`).join(' · '),
	};
}

/** Freshness of a live day: final after close, else by `data_age_seconds` (neutral < 180 s, delayed <= 600 s, stalled). */
export function liveFreshnessOf(day: SstLiveDay): LiveFreshness {
	if (day.isFinal) return finalFreshnessOf(day);
	const age = day.dataAgeSeconds;
	if (age === null) return { state: 'no-cycle', text: 'no cycle yet', tone: 'muted', detail: '' };
	if (age < LIVE_DELAYED_AFTER_S)
		return { state: 'fresh', text: 'fresh', tone: 'neutral', detail: '' };
	if (age <= LIVE_STALLED_AFTER_S)
		return { state: 'delayed', text: 'delayed', tone: 'warning', detail: '' };
	return { state: 'stalled', text: 'stalled', tone: 'destructive', detail: '' };
}

export interface LiveChartPill {
	readonly chart: string;
	readonly state: string;
	readonly text: string;
	readonly tone: LiveTone;
	/** `chart · <label> · <state> · <reason> · last bar YYYY-MM-DD HH:MM ET (offset)` (rule 10). */
	readonly title: string;
}

/** D-44: one chart whose SR set the worker extended by its edge pattern (`peth SR extended +9 below`). */
export interface LiveSrPill {
	readonly chart: string;
	readonly text: string;
	readonly tone: 'info';
	/** `chart · <label> · SR set extended by its edge pattern (D-44) · +N below · +M above`. */
	readonly title: string;
}

/** Display text of the held chart states (`held: SR edge`); shared with the Single Story status header (D57). */
export const LIVE_HELD_TEXT: Readonly<Record<string, string>> = {
	held_sr_edge: 'held: SR edge',
	held_b_error: 'held: B error',
};

const TONE: Readonly<Record<string, LiveTone>> = {
	down: 'destructive',
	held_sr_edge: 'warning',
	held_b_error: 'warning',
	stale: 'warning',
};

/**
 * `fxeth down (circuit_open)`: the stored reason verbatim in brackets (LIVE-04). A held chart whose reason carries an ET
 * instant (the worker's first hit / first error minute, LIVE-05) shows where the hold starts:
 * `peth held: SR edge (from 2026-12-09 17:00 ET)`.
 */
function pillText(chart: SstLiveChart): string {
	const held = LIVE_HELD_TEXT[chart.state];
	const label = `${chart.chart} ${held ?? chart.state}`;
	if (!chart.reason) return label;
	const at = held ? ET_ISO_IN_TEXT.exec(chart.reason) : null;
	return at ? `${label} (from ${formatEtIsoMinute(at[0])})` : `${label} (${chart.reason})`;
}

/** One pill per chart whose last-cycle state is not `ok`, in the served (gsheet) order; tokens verbatim. */
export function liveChartPillsOf(day: SstLiveDay): LiveChartPill[] {
	const dayLabel = labelOf(day.tradingDay, day.zone);
	return day.charts
		.filter((chart) => chart.state !== 'ok')
		.map((chart) => ({
			chart: chart.chart,
			state: chart.state,
			text: pillText(chart),
			tone: TONE[chart.state] ?? 'muted',
			title: [
				chart.chart,
				dayLabel,
				chart.state,
				...(chart.reason ? [chart.reason] : []),
				`last bar ${formatEtIso(chart.lastBarEt)}`,
			].join(' · '),
		}));
}

function srSides(below: number, above: number): string {
	const sides = [
		...(below > 0 ? [`+${below} below`] : []),
		...(above > 0 ? [`+${above} above`] : []),
	];
	return sides.join(', ');
}

/** D-44: one info pill per chart whose SR set was extended (added > 0), in the served (gsheet) order. */
export function liveSrPillsOf(day: SstLiveDay): LiveSrPill[] {
	const dayLabel = labelOf(day.tradingDay, day.zone);
	return day.charts
		.filter((chart) => (chart.srAddedBelow ?? 0) + (chart.srAddedAbove ?? 0) > 0)
		.map((chart) => {
			const below = chart.srAddedBelow ?? 0;
			const above = chart.srAddedAbove ?? 0;
			return {
				chart: chart.chart,
				text: `${chart.chart} SR extended ${srSides(below, above)}`,
				tone: 'info' as const,
				title: [
					chart.chart,
					dayLabel,
					'SR set extended by its edge pattern (D-44)',
					`+${below} below`,
					`+${above} above`,
				].join(' · '),
			};
		});
}

export interface LiveCycleAlerts {
	/** The newest open live day; its last cycle is the newest cycle overall. */
	readonly day: SstLiveDay;
	readonly alerts: readonly string[];
}

/**
 * LIVE-03 / LIVE-07: the alerts are cycle-level (every served day carries the newest cycle's list), so the page shows
 * them once, from the newest open live day (`days` newest first). Final days add none; null when nothing to show.
 */
export function liveCycleAlertsOf(days: readonly SstLiveDay[]): LiveCycleAlerts | null {
	const open = days.find((day) => !day.isFinal);
	return open && open.alerts.length > 0 ? { day: open, alerts: open.alerts } : null;
}

/** LIVE-06: while more than one live day is open, the open days the current range does not show. */
export function openLiveDaysOutside(
	days: readonly SstLiveDay[],
	shown: readonly string[],
): SstLiveDay[] {
	const open = days.filter((day) => !day.isFinal);
	if (open.length < 2) return [];
	const inRange = new Set(shown);
	return open.filter((day) => !inRange.has(day.tradingDay));
}
