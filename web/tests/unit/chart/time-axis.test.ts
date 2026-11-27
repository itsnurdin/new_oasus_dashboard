import { describe, expect, it } from 'vitest';
import {
	clockMs,
	DAY_MS,
	HOUR_MS,
	MINUTE_MS,
	timeTicks,
	tradingDayStartMs,
} from '@/lib/chart-view/time-axis';

const at = (clock: string) => clockMs(clock) as number;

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

describe('tradingDayStartMs', () => {
	it('starts a trading day at 17:00 of the clock', () => {
		expect(tradingDayStartMs(at('2026-09-07 17:00:00'))).toBe(at('2026-09-07 17:00:00'));
		expect(tradingDayStartMs(at('2026-09-07 16:59:00'))).toBe(at('2026-09-06 17:00:00'));
		expect(tradingDayStartMs(at('2026-09-08 02:55:00'))).toBe(at('2026-09-07 17:00:00'));
	});
});

describe('timeTicks', () => {
	const from = at('2026-09-07 17:00:00');
	const to = at('2026-09-08 17:00:00');

	it('keeps at least the minimum gap between ticks', () => {
		const pxPerMs = 1000 / (to - from);
		const ticks = timeTicks(from, to, pxPerMs, 80);
		for (let i = 1; i < ticks.length; i += 1) {
			expect((ticks[i].ms - ticks[i - 1].ms) * pxPerMs).toBeGreaterThanOrEqual(80);
		}
	});

	it('aligns to the 17:00 trading-day boundary, not to bar indexes', () => {
		const ticks = timeTicks(from + 20 * MINUTE_MS, to, 1000 / DAY_MS, 80);
		for (const tick of ticks) expect((tick.ms - 17 * HOUR_MS) % (3 * HOUR_MS)).toBe(0);
	});

	it('labels a trading-day start with the day label and the rest with HH:MM', () => {
		const ticks = timeTicks(from - HOUR_MS, to + HOUR_MS, 1000 / DAY_MS, 80);
		const start = ticks.find((tick) => tick.ms === from);
		const mid = ticks.find((tick) => tick.ms === at('2026-09-08 02:00:00'));
		expect(start).toMatchObject({ major: true, label: '7-8 Sep' });
		expect(mid).toMatchObject({ major: false, label: '02:00' });
	});

	it('runs left to right: ticks are strictly ascending', () => {
		const ticks = timeTicks(from, to + 5 * DAY_MS, 1000 / (6 * DAY_MS), 80);
		for (let i = 1; i < ticks.length; i += 1)
			expect(ticks[i].ms).toBeGreaterThan(ticks[i - 1].ms);
	});

	it('uses day steps with a day label when zoomed far out', () => {
		const ticks = timeTicks(from, from + 30 * DAY_MS, 1000 / (30 * DAY_MS), 80);
		expect(ticks.length).toBeGreaterThan(1);
		for (const tick of ticks) {
			expect(tick.major).toBe(true);
			expect((tick.ms - 17 * HOUR_MS) % DAY_MS).toBe(0);
		}
	});

	it('returns nothing for an empty or inverted window', () => {
		expect(timeTicks(to, from, 0.001, 80)).toEqual([]);
		expect(timeTicks(from, to, 0, 80)).toEqual([]);
	});
});
