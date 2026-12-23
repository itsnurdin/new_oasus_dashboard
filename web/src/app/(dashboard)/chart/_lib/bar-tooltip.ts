import type { ChartId } from '@/config/charts';
import type { ChartMarker, MarkerKind } from '@/lib/chart-view/markers';
import { bucketChartTime } from '@/lib/chart-view/time-axis';
import { dayNameOf } from '@/lib/trading-day';
import type { CandleTimeframe } from '@/schemas/pairs';
import { stampOf } from './chart-markers';
import { TF_LABEL } from './timeframe';

/**
 * Content of the pinned-bar inspector of the Chart page (user decision A, 2026-12-01; D28), as pure
 * data: the bar's context (chart · trading day · YYYY-MM-DD HH:MM ET), its OHLC, then EVERY record
 * of the bar, grouped SST, Cycle, PIPE. The bar is the bucket of the current candle size, the same
 * bucketing the markers use. Nothing is dropped; token text stays as stored.
 */
const MS_PER_SECOND = 1000;

export interface BarOhlc {
	readonly open: number;
	readonly high: number;
	readonly low: number;
	readonly close: number;
}

export interface TooltipGroup {
	readonly kind: MarkerKind;
	readonly title: string;
	readonly records: readonly ChartMarker[];
}

export interface BarTooltip {
	readonly heading: string;
	readonly ohlc: BarOhlc | null;
	/** Records on the bar, all groups together. */
	readonly total: number;
	readonly groups: readonly TooltipGroup[];
}

const GROUPS: readonly { readonly kind: MarkerKind; readonly title: string }[] = [
	{ kind: 'sst', title: 'SST · Set Story (System C)' },
	{ kind: 'cycle', title: 'Cycle events' },
	{ kind: 'pipe', title: 'PIPE · Single Story pipeline (System B)' },
];

/** The placed records per bar open (chart seconds), in the order given. */
export function markersByBar(
	markers: readonly ChartMarker[],
	tfMinutes: number,
	zone?: string | null,
): ReadonlyMap<number, readonly ChartMarker[]> {
	const byBar = new Map<number, ChartMarker[]>();
	for (const marker of markers) {
		if (marker.ms === null) continue;
		const time = bucketChartTime(marker.ms / MS_PER_SECOND, tfMinutes, zone);
		byBar.set(time, [...(byBar.get(time) ?? []), marker]);
	}
	return byBar;
}

/** `peth · 7-8 Sep · 2026-09-08 21:00 ET · 4h bar`: the bar open (chart seconds = the ET clock as stored) and its size; the day is named in `zone` (default Zone 1). */
export function barHeading(
	chart: ChartId,
	time: number,
	tf: CandleTimeframe,
	zone?: string | null,
): string {
	const ms = time * MS_PER_SECOND;
	const day = dayNameOf(ms, zone);
	return `${chart}${day === null ? '' : ` · ${day}`} · ${stampOf(ms)} ET · ${TF_LABEL[tf]} bar`;
}

export function barTooltipOf(
	chart: ChartId,
	time: number,
	tf: CandleTimeframe,
	ohlc: BarOhlc | null,
	records: readonly ChartMarker[],
	zone?: string | null,
): BarTooltip {
	const groups = GROUPS.flatMap(({ kind, title }) => {
		const members = records.filter((record) => record.kind === kind);
		return members.length === 0 ? [] : [{ kind, title, records: members }];
	});
	return { heading: barHeading(chart, time, tf, zone), ohlc, total: records.length, groups };
}
