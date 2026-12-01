import type { ChartId } from '@/config/charts';
import type { ChartMarker, MarkerKind } from '@/lib/chart-view/markers';
import { bucketChartTime } from '@/lib/chart-view/time-axis';
import { labelOf, tradingDayOf } from '@/lib/trading-day';
import type { CandleTimeframe } from '@/schemas/pairs';
import { stampOf } from './chart-markers';
import { TF_LABEL } from './timeframe';

/**
 * Content of the bar tooltip of the Chart page (user decision A, 2026-12-01), as pure data: the
 * hovered bar's context (chart · trading day · YYYY-MM-DD HH:MM ET), its OHLC, then EVERY record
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
): ReadonlyMap<number, readonly ChartMarker[]> {
	const byBar = new Map<number, ChartMarker[]>();
	for (const marker of markers) {
		if (marker.ms === null) continue;
		const time = bucketChartTime(marker.ms / MS_PER_SECOND, tfMinutes);
		byBar.set(time, [...(byBar.get(time) ?? []), marker]);
	}
	return byBar;
}

/** `peth · 7-8 Sep · 2026-09-08 21:00 ET · 4h bar`: the bar open (chart seconds = the ET clock as stored) and its size. */
export function barHeading(chart: ChartId, time: number, tf: CandleTimeframe): string {
	const ms = time * MS_PER_SECOND;
	return `${chart} · ${labelOf(tradingDayOf(new Date(ms)))} · ${stampOf(ms)} ET · ${TF_LABEL[tf]} bar`;
}

export function barTooltipOf(
	chart: ChartId,
	time: number,
	tf: CandleTimeframe,
	ohlc: BarOhlc | null,
	records: readonly ChartMarker[],
): BarTooltip {
	const groups = GROUPS.flatMap(({ kind, title }) => {
		const members = records.filter((record) => record.kind === kind);
		return members.length === 0 ? [] : [{ kind, title, records: members }];
	});
	return { heading: barHeading(chart, time, tf), ohlc, total: records.length, groups };
}

/** Widest tooltip and its margin to the figure edges / gap to the cursor, px. */
export const TOOLTIP_MAX_WIDTH = 320;
const TOOLTIP_MARGIN = 8;
const CURSOR_GAP = 16;

/**
 * Left offset and width of the tooltip inside a figure of `figureWidth` px: right of the cursor in
 * the left half, left of it in the right half, always clamped inside the figure (left anchor only).
 */
export function tooltipBox(x: number, figureWidth: number): { left: number; width: number } {
	const width = Math.min(TOOLTIP_MAX_WIDTH, figureWidth - 2 * TOOLTIP_MARGIN);
	const preferred = x <= figureWidth / 2 ? x + CURSOR_GAP : x - CURSOR_GAP - width;
	const max = Math.max(TOOLTIP_MARGIN, figureWidth - width - TOOLTIP_MARGIN);
	return { left: Math.min(Math.max(preferred, TOOLTIP_MARGIN), max), width };
}
