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
	/** Setting "grey not in Prezone": a bar whose PIPE records are all not in Prezone yet is grey. */
	readonly greyTint: boolean;
}

const PLACEMENT: Readonly<
	Record<MarkerKind, Pick<SeriesMarkerBar<UTCTimestamp>, 'position' | 'shape'>>
> = {
	sst: { position: 'aboveBar', shape: 'circle' },
	pipe: { position: 'belowBar', shape: 'square' },
};

/**
 * One series marker per bar and kind, in the pair colour (identity only, D21): SST circle above the
 * bar, PIPE square below. Several records on one bar merge into one marker that shows the count;
 * every record stays listed in the marker table. Records without a time are table-only.
 */
export function toSeriesMarkers(
	markers: readonly ChartMarker[],
	tfMinutes: number,
	colors: Pick<ChartColors, 'pair' | 'notInPrezone'>,
	show: MarkerVisibility,
): SeriesMarker<UTCTimestamp>[] {
	const groups = new Map<string, { time: UTCTimestamp; list: ChartMarker[] }>();
	for (const marker of markers) {
		if (marker.ms === null || !show[marker.kind]) continue;
		const time = bucketChartTime(marker.ms / MS_PER_SECOND, tfMinutes);
		const key = `${time}|${marker.kind}`;
		const group = groups.get(key) ?? { time, list: [] };
		groups.set(key, { time, list: [...group.list, marker] });
	}
	return [...groups.values()]
		.sort((a, b) => (a.time === b.time ? (a.list[0].kind === 'sst' ? -1 : 1) : a.time - b.time))
		.map(({ time, list }) => {
			const first = list[0];
			const grey = show.greyTint && list.every((marker) => marker.grey);
			return {
				id: first.id,
				time,
				...PLACEMENT[first.kind],
				color: grey ? colors.notInPrezone : colors.pair[first.chart],
				text: list.length > 1 ? String(list.length) : '',
			};
		});
}
