import { describe, expect, it } from 'vitest';
import { bucketChartTime, chartTimeLabel, clockMs, toChartTime } from '@/lib/chart-view/time-axis';

/**
 * The Chart page plots the stored ET clock (D19) as "fake-UTC" seconds: the clock digits read as a
 * UTC instant. lightweight-charts formats a UTCTimestamp in UTC, so the axis shows the ET clock
 * exactly as stored, with no browser-zone and no DST shift.
 */
const secondsOf = (y: number, mo: number, d: number, h: number, mi: number) =>
	Date.UTC(y, mo - 1, d, h, mi) / 1000;

describe('clockMs', () => {
	it('reads the stored clock as-is (no zone conversion)', () => {
		expect(clockMs('2026-09-08 02:55:00')).toBe(Date.UTC(2026, 8, 8, 2, 55));
		expect(clockMs('2026-09-08T02:55:00+00:00')).toBe(Date.UTC(2026, 8, 8, 2, 55));
		expect(clockMs('2026-09-08 02:55')).toBe(Date.UTC(2026, 8, 8, 2, 55));
	});
	it('returns null for text it cannot parse', () => {
		expect(clockMs('not a time')).toBeNull();
		expect(clockMs('')).toBeNull();
	});
});

describe('toChartTime', () => {
	it('maps the ET clock to fake-UTC seconds (digits kept)', () => {
		expect(toChartTime('2026-09-01 12:37:00')).toBe(secondsOf(2026, 9, 1, 12, 37));
	});

	it('keeps 16:59 in the previous trading day and 17:00 one minute later', () => {
		const last = toChartTime('2026-09-08 16:59:00') as number;
		const first = toChartTime('2026-09-08 17:00:00') as number;
		expect(first - last).toBe(60);
		expect(bucketChartTime(last, 15)).toBe(secondsOf(2026, 9, 8, 16, 45));
		expect(bucketChartTime(first, 15)).toBe(first);
	});

	it('shifts nothing on the DST days (US spring 2026-03-08, fall 2026-11-01)', () => {
		// 02:30 does not exist on the real ET wall clock of 8 Mar; the stored clock is plotted as is.
		expect(toChartTime('2026-03-08 02:30:00')).toBe(secondsOf(2026, 3, 8, 2, 30));
		expect(toChartTime('2026-11-01 01:30:00')).toBe(secondsOf(2026, 11, 1, 1, 30));
		// A trading day stays 24 h on the plotted clock, also across the DST change.
		const springStart = toChartTime('2026-03-07 17:00:00') as number;
		const springEnd = toChartTime('2026-03-08 17:00:00') as number;
		expect(springEnd - springStart).toBe(86_400);
		const fallStart = toChartTime('2026-10-31 17:00:00') as number;
		const fallEnd = toChartTime('2026-11-01 17:00:00') as number;
		expect(fallEnd - fallStart).toBe(86_400);
	});

	it('returns null for text it cannot parse', () => {
		expect(toChartTime('')).toBeNull();
		expect(toChartTime('8 Sep')).toBeNull();
	});
});

describe('bucketChartTime', () => {
	const t = toChartTime('2026-09-08 12:37:00') as number;
	it.each([
		[1, secondsOf(2026, 9, 8, 12, 37)],
		[5, secondsOf(2026, 9, 8, 12, 35)],
		[15, secondsOf(2026, 9, 8, 12, 30)],
		[60, secondsOf(2026, 9, 8, 12, 0)],
		// 4 h buckets start at 17:00, 21:00, 01:00, 05:00, 09:00, 13:00 (17:00 ET alignment).
		[240, secondsOf(2026, 9, 8, 9, 0)],
	])('aligns tf %i to the 17:00 trading-day start', (tf, expected) => {
		expect(bucketChartTime(t, tf)).toBe(expected);
	});

	it('puts 16:59 into the last 4 h bucket of its trading day (13:00)', () => {
		expect(bucketChartTime(toChartTime('2026-09-08 16:59:00') as number, 240)).toBe(
			secondsOf(2026, 9, 8, 13, 0),
		);
	});
});

describe('chartTimeLabel', () => {
	it('prints the ET clock with the trading day label', () => {
		expect(chartTimeLabel(toChartTime('2026-09-08 02:55:00') as number)).toBe(
			'2026-09-08 02:55 ET · 7-8 Sep',
		);
		expect(chartTimeLabel(toChartTime('2026-09-08 17:00:00') as number)).toBe(
			'2026-09-08 17:00 ET · 8-9 Sep',
		);
	});
});
