import type {
	CandlestickData,
	HistogramData,
	UTCTimestamp,
	WhitespaceData,
} from 'lightweight-charts';
import type { ChartMarker } from '@/lib/chart-view/markers';
import type { ChartColors } from '@/lib/chart-view/theme-colors';
import { withAlpha } from '@/lib/chart-view/theme-colors';
import { bucketChartTime } from '@/lib/chart-view/time-axis';
import type { PairCandle } from '@/types/pairs';

/**
 * Pure builders of the lightweight-charts series data of the Chart page. Times are chart seconds
 * (ET clock digits, `lib/chart-view/time-axis`). Nothing is synthesised: a gap stays a gap. The
 * candles carry no series marker (D28): the records live in the detection lanes below them.
 */
const VOLUME_ALPHA = 0.4;
const MS_PER_SECOND = 1000;

export function toCandleData(candles: readonly PairCandle[]): CandlestickData<UTCTimestamp>[] {
	return candles.map(({ time, open, high, low, close }) => ({ time, open, high, low, close }));
}

/** Bucket times (chart seconds) of every marker that has a time. */
export function markerSlots(
	markers: readonly ChartMarker[],
	tfMinutes: number,
	zone?: string | null,
): UTCTimestamp[] {
	return markers.flatMap((marker) =>
		marker.ms === null ? [] : [bucketChartTime(marker.ms / MS_PER_SECOND, tfMinutes, zone)],
	);
}

/**
 * Bucket times of the parsed TpPdL origins that fall inside [first, last] of the given slots, so
 * the origin line and "jump to origin" find a slot even where no candle exists. An origin outside
 * the loaded span adds nothing (it would stretch the time axis); the inspector says so instead.
 */
export function originSlots(
	markers: readonly ChartMarker[],
	tfMinutes: number,
	span: readonly number[],
	zone?: string | null,
): UTCTimestamp[] {
	if (span.length === 0) return [];
	// reduce, not Math.min(...span): a month of 1-minute bars is too many spread arguments.
	const first = span.reduce((low, time) => Math.min(low, time), Number.POSITIVE_INFINITY);
	const last = span.reduce((high, time) => Math.max(high, time), Number.NEGATIVE_INFINITY);
	return markers.flatMap((marker) => {
		const ms = marker.origin?.ms;
		if (ms === null || ms === undefined) return [];
		const slot = bucketChartTime(ms / MS_PER_SECOND, tfMinutes, zone);
		return slot >= first && slot <= last ? [slot] : [];
	});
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

/** Labels a Cycle lane pill prints before it folds the rest into '+N'. */
const CYCLE_LABEL_LIMIT = 3;

/**
 * Text of a Cycle lane pill: repeats collapse ('MR1E ×2'), first-seen order, at most three labels
 * then '+N' (N = further distinct labels). The inspector and the marker table keep every event.
 */
export function cycleMarkerText(labels: readonly string[]): string {
	const counts = new Map<string, number>();
	for (const label of labels) counts.set(label, (counts.get(label) ?? 0) + 1);
	const parts = [...counts].map(([label, count]) => (count > 1 ? `${label} ×${count}` : label));
	const shown = parts.slice(0, CYCLE_LABEL_LIMIT);
	const rest = parts.length - shown.length;
	return rest > 0 ? `${shown.join(' ')} +${rest}` : shown.join(' ');
}
