import { labelOf } from '@/lib/trading-day';
import type { SstLiveChart, SstLiveDay } from '@/types/sst';

/**
 * D54 (P3, D-43 page rules), pure display rules of a live trading day. No clock read: the age is the API's
 * `data_age_seconds` (API clock minus the finish of the last worker cycle). Instants are the API's ISO-8601 ET strings
 * with offset (D28); they are read as served, never converted and never labelled UTC.
 */
export const LIVE_DELAYED_AFTER_S = 180;
export const LIVE_STALLED_AFTER_S = 600;

export type LiveTone = 'neutral' | 'warning' | 'destructive' | 'muted' | 'success';
export type LiveFreshnessState =
	| 'fresh'
	| 'delayed'
	| 'stalled'
	| 'no-cycle'
	| 'final'
	| 'final-incomplete';

export interface LiveFreshness {
	readonly state: LiveFreshnessState;
	readonly text: string;
	readonly tone: LiveTone;
	/** Per-chart coverage states of an incomplete final day (`fxeth incomplete · abtc absent`), else ''. */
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

/** Freshness of a live day: final after close, else by `data_age_seconds` (neutral < 180 s, delayed <= 600 s, stalled). */
export function liveFreshnessOf(day: SstLiveDay): LiveFreshness {
	if (day.isFinal) {
		if (day.coverageComplete === false) {
			const missing = day.coverage.filter((entry) => entry.state !== 'ok');
			return {
				state: 'final-incomplete',
				text: `final (incomplete: ${missing.map((entry) => entry.chart).join(', ')})`,
				tone: 'warning',
				detail: missing.map((entry) => `${entry.chart} ${entry.state}`).join(' · '),
			};
		}
		return { state: 'final', text: 'final', tone: 'success', detail: '' };
	}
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

const HELD: Readonly<Record<string, string>> = {
	held_sr_edge: 'held: SR edge',
	held_b_error: 'held: B error',
};

const TONE: Readonly<Record<string, LiveTone>> = {
	down: 'destructive',
	held_sr_edge: 'warning',
	held_b_error: 'warning',
	stale: 'warning',
};

function pillText(chart: SstLiveChart): string {
	const held = HELD[chart.state];
	if (!held) return `${chart.chart} ${chart.state}`;
	const at = chart.reason ? ET_ISO_IN_TEXT.exec(chart.reason) : null;
	return at ? `${chart.chart} ${held} ${formatEtIsoTime(at[0])}` : `${chart.chart} ${held}`;
}

/** One pill per chart whose last-cycle state is not `ok`, in the served (gsheet) order; tokens verbatim. */
export function liveChartPillsOf(day: SstLiveDay): LiveChartPill[] {
	const dayLabel = labelOf(day.tradingDay);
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
