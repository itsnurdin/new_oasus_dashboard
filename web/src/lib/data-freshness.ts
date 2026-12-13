import { CHARTS, type ChartId } from '@/config/charts';
import { formatInTimezone, parseWallClock } from '@/lib/timezone';
import type { QuoteTimezone } from '@/routes';

/**
 * D52: how old is the newest row of a live table? Pure rules, no clock read: the caller passes `nowMs`
 * (null until the browser knows it, so the server render and the first paint carry no age).
 *
 * - Stale = the newest row is older than `STALE_AFTER_MS`, strictly (age == threshold is still fresh).
 * - A row ahead of the clock (negative age) counts as age 0, fresh.
 * - Nothing is hidden or dropped: a row whose time cannot be read is skipped for the "newest" pick only.
 * - Times are shown on the ET wall clock (D19). The variant zone of the row (`tz`) converts through the
 *   IANA rules of lib/timezone.ts, never a fixed offset (D28).
 */
const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

/**
 * No new row for this long = stale. The cadence of the live result rows is UNVERIFIED (rows are events, a
 * quiet market can be silent for a while), so the threshold is one hour; the paused engine is stale by days.
 */
export const STALE_AFTER_MS = HOUR_MS;

export type FreshnessState = 'empty' | 'unreadable' | 'unknown' | 'fresh' | 'stale';

export interface ChartFreshness {
	readonly state: FreshnessState;
	/** Newest row time as "YYYY-MM-DD HH:MM" on the ET wall clock; null without a readable row. */
	readonly newestEt: string | null;
	/** Milliseconds between the newest row and now (0 when ahead); null while the clock is unknown. */
	readonly ageMs: number | null;
	readonly ageLabel: string | null;
}

export interface ChartFreshnessEntry extends ChartFreshness {
	readonly chart: ChartId;
}

export interface TimedRow {
	readonly time: string | null;
}

export function isStale(ageMs: number, thresholdMs: number = STALE_AFTER_MS): boolean {
	return ageMs > thresholdMs;
}

/** "<1 min", "5 min", "2 h 5 min", "3 d 4 h". */
export function ageLabelOf(ageMs: number): string {
	if (ageMs < MINUTE_MS) return '<1 min';
	if (ageMs < HOUR_MS) return `${Math.floor(ageMs / MINUTE_MS)} min`;
	if (ageMs < DAY_MS) {
		const hours = Math.floor(ageMs / HOUR_MS);
		return `${hours} h ${Math.floor((ageMs % HOUR_MS) / MINUTE_MS)} min`;
	}
	const days = Math.floor(ageMs / DAY_MS);
	return `${days} d ${Math.floor((ageMs % DAY_MS) / HOUR_MS)} h`;
}

function newestInstant(rows: readonly TimedRow[], tz: QuoteTimezone): Date | null {
	let newest: Date | null = null;
	for (const row of rows) {
		const instant = parseWallClock(row.time, tz);
		if (instant && (newest === null || instant.getTime() > newest.getTime())) newest = instant;
	}
	return newest;
}

const NO_ROW = { newestEt: null, ageMs: null, ageLabel: null } as const;

export function freshnessOf(
	rows: readonly TimedRow[],
	tz: QuoteTimezone,
	nowMs: number | null,
	thresholdMs: number = STALE_AFTER_MS,
): ChartFreshness {
	if (rows.length === 0) return { state: 'empty', ...NO_ROW };
	const newest = newestInstant(rows, tz);
	if (!newest) return { state: 'unreadable', ...NO_ROW };
	const newestEt = formatInTimezone(newest, 'newyork').slice(0, 16);
	if (nowMs === null) return { state: 'unknown', newestEt, ageMs: null, ageLabel: null };
	const ageMs = Math.max(0, nowMs - newest.getTime());
	return {
		state: isStale(ageMs, thresholdMs) ? 'stale' : 'fresh',
		newestEt,
		ageMs,
		ageLabel: ageLabelOf(ageMs),
	};
}

/** One entry per chart, in the fixed chart order of config/charts.ts. */
export function freshnessOfCharts(
	byChart: Readonly<Record<ChartId, readonly TimedRow[]>>,
	tz: QuoteTimezone,
	nowMs: number | null,
	thresholdMs: number = STALE_AFTER_MS,
): readonly ChartFreshnessEntry[] {
	return CHARTS.map((chart) => ({
		chart: chart.id,
		...freshnessOf(byChart[chart.id], tz, nowMs, thresholdMs),
	}));
}

/** `chart · <label> · YYYY-MM-DD HH:MM ET` plus the state and age when known (rule 10). */
export function freshnessAriaLabel(chart: ChartId, freshness: ChartFreshness): string {
	const base = `chart · ${chart}`;
	if (freshness.newestEt === null) {
		return freshness.state === 'unreadable'
			? `${base} · newest row time unreadable`
			: `${base} · no live row`;
	}
	const stamp = `${base} · ${freshness.newestEt} ET`;
	if (freshness.state === 'unknown' || freshness.ageLabel === null) return stamp;
	return `${stamp} · ${freshness.state} · ${freshness.ageLabel} old`;
}
