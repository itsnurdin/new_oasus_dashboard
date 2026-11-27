import { describe, expect, it } from 'vitest';
import { aggregateCandles, bucketStartMs, type Candle, ema, sma } from '@/lib/chart-view/candles';
import { clockMs, MINUTE_MS } from '@/lib/chart-view/time-axis';

const t = (clock: string) => clockMs(clock) as number;
const candle = (
	clock: string,
	o: number,
	h: number,
	l: number,
	c: number,
	v: number | null,
): Candle => ({
	ms: t(clock),
	open: o,
	high: h,
	low: l,
	close: c,
	volume: v,
});

describe('bucketStartMs', () => {
	it('aligns H4 buckets to 17:00, not to midnight', () => {
		expect(bucketStartMs(t('2026-09-08 02:55:00'), 240 * MINUTE_MS)).toBe(
			t('2026-09-08 01:00:00'),
		);
		expect(bucketStartMs(t('2026-09-07 17:00:00'), 240 * MINUTE_MS)).toBe(
			t('2026-09-07 17:00:00'),
		);
	});
});

describe('aggregateCandles', () => {
	const m15 = [
		candle('2026-09-07 17:00:00', 10, 12, 9, 11, 5),
		candle('2026-09-07 17:15:00', 11, 15, 10, 14, null),
		candle('2026-09-07 17:30:00', 14, 14, 8, 9, 7),
		candle('2026-09-07 18:00:00', 9, 10, 9, 10, 1),
	];
	it('returns the input for the base size', () => {
		expect(aggregateCandles(m15, 15)).toEqual(m15);
	});
	it('builds OHLC and sums volume per bucket, ascending', () => {
		const h1 = aggregateCandles(m15, 60);
		expect(h1).toHaveLength(2);
		expect(h1[0]).toEqual({
			ms: t('2026-09-07 17:00:00'),
			open: 10,
			high: 15,
			low: 8,
			close: 9,
			volume: 12,
		});
		expect(h1[1].open).toBe(9);
	});
	it('sorts unsorted input and never drops a candle', () => {
		const h1 = aggregateCandles([...m15].reverse(), 60);
		expect(h1[0].open).toBe(10);
		expect(h1).toHaveLength(2);
	});
	it('keeps volume null when no source candle has one', () => {
		const out = aggregateCandles([candle('2026-09-07 17:00:00', 1, 1, 1, 1, null)], 60);
		expect(out[0].volume).toBeNull();
	});
});

describe('moving averages', () => {
	const closes = [1, 2, 3, 4, 5].map((c, i) =>
		candle(`2026-09-07 17:${String(i * 15).padStart(2, '0')}:00`, c, c, c, c, 1),
	);
	it('sma is null until the window is full', () => {
		expect(sma(closes, 3)).toEqual([null, null, 2, 3, 4]);
	});
	it('ema starts at the first close', () => {
		const out = ema(closes, 3);
		expect(out[0]).toBe(1);
		expect(out[1]).toBeCloseTo(1.5, 10);
		expect(out).toHaveLength(5);
	});
});
