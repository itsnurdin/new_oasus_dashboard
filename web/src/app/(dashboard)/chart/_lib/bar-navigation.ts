import type { ChartMarker, MarkerOrigin } from '@/lib/chart-view/markers';
import { bucketChartTime } from '@/lib/chart-view/time-axis';
import { KIND_RANK } from './chart-markers';

/**
 * Bar navigation of the Chart workbench: the bars that carry at least one record (Prev / Next
 * marker, `[` and `]`), the bar a record or an origin falls on, and the TpPdL origin a bar links
 * to. A bar is the bucket of the current candle size, in chart seconds (ET clock as stored).
 */
const MS_PER_SECOND = 1000;

/** The bar (chart seconds) of an instant on the bar grid of the zone (Zone 1 default), or null when the instant is unknown. */
export function barOf(ms: number | null, tfMinutes: number, zone?: string | null): number | null {
	return ms === null ? null : bucketChartTime(ms / MS_PER_SECOND, tfMinutes, zone);
}

/** Sorted bar times that hold at least one record. */
export function detectedBars(byBar: ReadonlyMap<number, readonly ChartMarker[]>): number[] {
	return [...byBar.keys()].sort((a, b) => a - b);
}

/**
 * The next (`dir` 1) or previous (`dir` -1) detected bar from `current`. Without a current bar,
 * Next starts at the first and Prev at the last. Null at the ends: no wrap, the buttons disable.
 */
export function stepBar(
	bars: readonly number[],
	current: number | null,
	dir: 1 | -1,
): number | null {
	if (bars.length === 0) return null;
	if (current === null) return dir === 1 ? bars[0] : (bars.at(-1) ?? null);
	if (dir === 1) return bars.find((bar) => bar > current) ?? null;
	return [...bars].reverse().find((bar) => bar < current) ?? null;
}

/** 1-based position of `current` among the detected bars, or null when it holds no record. */
export function positionOf(bars: readonly number[], current: number | null): number | null {
	if (current === null) return null;
	const index = bars.indexOf(current);
	return index === -1 ? null : index + 1;
}

export interface BarOrigin {
	readonly origin: MarkerOrigin;
	/** The origin bar (chart seconds), null when TpPdLtime does not parse. */
	readonly bar: number | null;
	/** Distinct origins on the bar besides this one. */
	readonly others: number;
}

/**
 * The TpPdL origin a bar links to: the first record with a parsed origin in the order Cycle, PIPE
 * (SST records carry none), skipping an origin on the bar itself (a TpPdL anchor). `others` counts
 * the further distinct origins, which the inspector lists per record.
 */
export function originOfBar(
	records: readonly ChartMarker[],
	bar: number,
	tfMinutes: number,
	zone?: string | null,
): BarOrigin | null {
	const ordered = [...records].sort((a, b) => KIND_RANK[a.kind] - KIND_RANK[b.kind]);
	const seen = new Map<string, MarkerOrigin>();
	for (const record of ordered) {
		const origin = record.origin;
		if (!origin || origin.ms === null) continue;
		if (barOf(origin.ms, tfMinutes, zone) === bar) continue;
		const key = `${origin.clock}|${origin.num}`;
		if (!seen.has(key)) seen.set(key, origin);
	}
	const first = [...seen.values()][0];
	if (!first) return null;
	return { origin: first, bar: barOf(first.ms, tfMinutes, zone), others: seen.size - 1 };
}
