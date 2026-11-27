import { DAY_START_OFFSET_MS, MINUTE_MS } from './time-axis';

/** One OHLC bar; `ms` is the bar open as clock-as-UTC ms (ET clock, never converted). */
export interface Candle {
	readonly ms: number;
	readonly open: number;
	readonly high: number;
	readonly low: number;
	readonly close: number;
	readonly volume: number | null;
}

export const TIMEFRAMES = [
	{ value: 15, label: 'M15' },
	{ value: 60, label: 'H1' },
	{ value: 240, label: 'H4' },
] as const;
export type Timeframe = (typeof TIMEFRAMES)[number]['value'];

/** Start of the bar of size `tfMs` that holds `ms`; bars align to the 17:00 trading-day start. */
export function bucketStartMs(ms: number, tfMs: number): number {
	return DAY_START_OFFSET_MS + Math.floor((ms - DAY_START_OFFSET_MS) / tfMs) * tfMs;
}

/** Re-bins the candles into `tfMinutes` bars. Sorted ascending; no candle is dropped. */
export function aggregateCandles(candles: readonly Candle[], tfMinutes: number): Candle[] {
	const sorted = [...candles].sort((a, b) => a.ms - b.ms);
	if (tfMinutes === 15) return sorted;
	const tfMs = tfMinutes * MINUTE_MS;
	const out: Candle[] = [];
	for (const candle of sorted) {
		const start = bucketStartMs(candle.ms, tfMs);
		const last = out[out.length - 1];
		if (last && last.ms === start) {
			out[out.length - 1] = {
				ms: start,
				open: last.open,
				high: Math.max(last.high, candle.high),
				low: Math.min(last.low, candle.low),
				close: candle.close,
				volume:
					last.volume === null && candle.volume === null
						? null
						: (last.volume ?? 0) + (candle.volume ?? 0),
			};
		} else {
			out.push({ ...candle, ms: start });
		}
	}
	return out;
}

/** Simple moving average of the close; null until the window is full. */
export function sma(candles: readonly Candle[], period: number): (number | null)[] {
	return candles.map((_, index) => {
		if (index < period - 1) return null;
		let sum = 0;
		for (let i = index - period + 1; i <= index; i += 1) sum += candles[i].close;
		return sum / period;
	});
}

/** Exponential moving average of the close, seeded with the first close. */
export function ema(candles: readonly Candle[], period: number): number[] {
	const k = 2 / (period + 1);
	let previous = candles[0]?.close ?? 0;
	return candles.map((candle, index) => {
		previous = index === 0 ? candle.close : candle.close * k + previous * (1 - k);
		return previous;
	});
}
