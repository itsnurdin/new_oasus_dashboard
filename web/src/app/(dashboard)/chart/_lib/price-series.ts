import type {
	CandlestickData,
	HistogramData,
	SeriesMarker,
	SeriesMarkerBar,
	UTCTimestamp,
	WhitespaceData,
} from 'lightweight-charts';
import type { ChartMarker, MarkerKind } from '@/lib/chart-view/markers';
import type { ChartColors } from '@/lib/chart-view/theme-colors';
import { withAlpha } from '@/lib/chart-view/theme-colors';
import { bucketChartTime } from '@/lib/chart-view/time-axis';
import type { PairCandle } from '@/types/pairs';
import { KIND_RANK } from './chart-markers';

/**
 * Pure builders of the lightweight-charts series data of the Chart page. Times are chart seconds
 * (ET clock digits, `lib/chart-view/time-axis`). Nothing is synthesised: a gap stays a gap.
 */
const VOLUME_ALPHA = 0.4;
const MS_PER_SECOND = 1000;

export function toCandleData(candles: readonly PairCandle[]): CandlestickData<UTCTimestamp>[] {
	return candles.map(({ time, open, high, low, close }) => ({ time, open, high, low, close }));
}

/** Bucket times (chart seconds) of every marker that has a time. */
export function markerSlots(markers: readonly ChartMarker[], tfMinutes: number): UTCTimestamp[] {
	return markers.flatMap((marker) =>
		marker.ms === null ? [] : [bucketChartTime(marker.ms / MS_PER_SECOND, tfMinutes)],
	);
}

/**
 * Adds a whitespace point (time only, no bar) for each slot that has no candle, so a marker in a
 * candle gap keeps its own time instead of snapping to a neighbouring bar. No price is invented.
 */
export function withWhitespaceSlots(
	data: readonly CandlestickData<UTCTimestamp>[],
	slots: readonly UTCTimestamp[],
): (CandlestickData<UTCTimestamp> | WhitespaceData<UTCTimestamp>)[] {
	const taken = new Set<number>(data.map((point) => point.time));
	const blanks = [...new Set(slots)].filter((time) => !taken.has(time)).map((time) => ({ time }));
	return [...data, ...blanks].sort((a, b) => a.time - b.time);
}

/** Volume bars in the candle direction colour; a null volume is a whitespace point (no bar, no 0). */
export function toVolumeData(
	candles: readonly PairCandle[],
	colors: Pick<ChartColors, 'up' | 'down'>,
): (HistogramData<UTCTimestamp> | WhitespaceData<UTCTimestamp>)[] {
	return candles.map((candle) =>
		candle.volume === null
			? { time: candle.time }
			: {
					time: candle.time,
					value: candle.volume,
					color: withAlpha(
						candle.close >= candle.open ? colors.up : colors.down,
						VOLUME_ALPHA,
					),
				},
	);
}

export interface MarkerVisibility {
	readonly sst: boolean;
	readonly pipe: boolean;
	readonly cycle: boolean;
	/** Setting "grey not in Prezone": a bar whose PIPE records are all not in Prezone yet is grey. */
	readonly greyTint: boolean;
}

const PLACEMENT: Readonly<
	Record<MarkerKind, Pick<SeriesMarkerBar<UTCTimestamp>, 'position' | 'shape'>>
> = {
	sst: { position: 'aboveBar', shape: 'circle' },
	cycle: { position: 'aboveBar', shape: 'arrowDown' },
	pipe: { position: 'belowBar', shape: 'square' },
};

/** Labels a Cycle marker prints before it folds the rest into '+N'. */
const CYCLE_LABEL_LIMIT = 3;

/**
 * Text of a Cycle marker: repeats collapse ('MR1E ×2'), first-seen order, at most three labels then
 * '+N' (N = further distinct labels). The tooltip and the marker table keep every event.
 */
export function cycleMarkerText(labels: readonly string[]): string {
	const counts = new Map<string, number>();
	for (const label of labels) counts.set(label, (counts.get(label) ?? 0) + 1);
	const parts = [...counts].map(([label, count]) => (count > 1 ? `${label} ×${count}` : label));
	const shown = parts.slice(0, CYCLE_LABEL_LIMIT);
	const rest = parts.length - shown.length;
	return rest > 0 ? `${shown.join(' ')} +${rest}` : shown.join(' ');
}

/** Cycle markers name their events; SST / PIPE show the record count when > 1. */
function markerText(list: readonly ChartMarker[]): string {
	if (list[0].kind === 'cycle') return cycleMarkerText(list.map((marker) => marker.text));
	return list.length > 1 ? String(list.length) : '';
}

/**
 * One series marker per bar and kind, in the pair colour (identity only, D21): SST circle and
 * Cycle arrow above the bar, PIPE square below. Several records on one bar merge into one marker
 * that shows the count (SST / PIPE) or every event label (Cycle); every record stays listed in the
 * marker table and the bar tooltip. Order is deterministic: bar time, then kind sst < cycle < pipe,
 * then record time and id. Records without a time are table-only.
 */
export function toSeriesMarkers(
	markers: readonly ChartMarker[],
	tfMinutes: number,
	colors: Pick<ChartColors, 'pair' | 'notInPrezone'>,
	show: MarkerVisibility,
): SeriesMarker<UTCTimestamp>[] {
	const placed = markers.flatMap((marker) =>
		marker.ms === null || !show[marker.kind]
			? []
			: [{ marker, time: bucketChartTime(marker.ms / MS_PER_SECOND, tfMinutes) }],
	);
	placed.sort(
		(a, b) =>
			a.time - b.time ||
			KIND_RANK[a.marker.kind] - KIND_RANK[b.marker.kind] ||
			(a.marker.ms ?? 0) - (b.marker.ms ?? 0) ||
			a.marker.id.localeCompare(b.marker.id),
	);
	const groups = new Map<string, { time: UTCTimestamp; list: ChartMarker[] }>();
	for (const { marker, time } of placed) {
		const key = `${time}|${marker.kind}`;
		const group = groups.get(key) ?? { time, list: [] };
		groups.set(key, { time, list: [...group.list, marker] });
	}
	return [...groups.values()].map(({ time, list }) => {
		const first = list[0];
		const grey = first.kind === 'pipe' && show.greyTint && list.every((marker) => marker.grey);
		return {
			id: first.id,
			time,
			...PLACEMENT[first.kind],
			color: grey ? colors.notInPrezone : colors.pair[first.chart],
			text: markerText(list),
		};
	});
}
