import { describe, expect, it } from 'vitest';
import { addTradingDays } from '@/lib/trading-day';
import {
	canShift,
	daysInRange,
	fullRange,
	normalizeRange,
	rangeLabel,
	rangeLength,
	shiftRange,
	type TradingBounds,
} from '@/lib/trading-range';

const BOUNDS: TradingBounds = { min: '2026-09-01', max: '2026-09-30' };

describe('addTradingDays', () => {
	it('moves across month boundaries', () => {
		expect(addTradingDays('2026-09-30', 1)).toBe('2026-10-01');
		expect(addTradingDays('2026-09-01', -1)).toBe('2026-08-31');
		expect(addTradingDays('2026-09-08', 0)).toBe('2026-09-08');
	});
});

describe('trading range', () => {
	it('counts days inclusively and lists them', () => {
		expect(rangeLength({ start: '2026-09-07', end: '2026-09-08' })).toBe(2);
		expect(daysInRange({ start: '2026-09-07', end: '2026-09-09' })).toEqual([
			'2026-09-07',
			'2026-09-08',
			'2026-09-09',
		]);
	});

	it('labels a single day and a range', () => {
		expect(rangeLabel({ start: '2026-09-08', end: '2026-09-08' })).toBe('7-8 Sep');
		expect(rangeLabel({ start: '2026-09-08', end: '2026-09-15' })).toBe('7-8 Sep -> 14-15 Sep');
	});

	it('swaps an inverted range and clamps to the bounds', () => {
		expect(normalizeRange({ start: '2026-09-10', end: '2026-09-05' }, BOUNDS)).toEqual({
			start: '2026-09-05',
			end: '2026-09-10',
		});
		expect(normalizeRange({ start: '2026-08-20', end: '2026-10-05' }, BOUNDS)).toEqual({
			start: '2026-09-01',
			end: '2026-09-30',
		});
	});

	it('shifts by the range length', () => {
		const range = { start: '2026-09-08', end: '2026-09-09' };
		expect(shiftRange(range, 1, BOUNDS)).toEqual({ start: '2026-09-10', end: '2026-09-11' });
		expect(shiftRange(range, -1, BOUNDS)).toEqual({ start: '2026-09-06', end: '2026-09-07' });
	});

	it('slides back inside the bounds instead of shrinking', () => {
		expect(shiftRange({ start: '2026-09-02', end: '2026-09-04' }, -1, BOUNDS)).toEqual({
			start: '2026-09-01',
			end: '2026-09-03',
		});
		expect(shiftRange({ start: '2026-09-28', end: '2026-09-30' }, 1, BOUNDS)).toEqual({
			start: '2026-09-28',
			end: '2026-09-30',
		});
	});

	it('disables Prev and Next at the data bounds', () => {
		expect(canShift({ start: '2026-09-01', end: '2026-09-01' }, -1, BOUNDS)).toBe(false);
		expect(canShift({ start: '2026-09-01', end: '2026-09-01' }, 1, BOUNDS)).toBe(true);
		expect(canShift({ start: '2026-09-30', end: '2026-09-30' }, 1, BOUNDS)).toBe(false);
		expect(canShift({ start: '2026-09-30', end: '2026-09-30' }, -1, BOUNDS)).toBe(true);
	});

	it('Full Month covers the month of the end day within the bounds', () => {
		expect(fullRange({ start: '2026-09-08', end: '2026-09-08' }, BOUNDS)).toEqual({
			start: '2026-09-01',
			end: '2026-09-30',
		});
	});
});

describe('calendarSpanOf', () => {
	it('fetches an MC-complete window: one calendar day before and after the clock days', async () => {
		const { calendarSpanOf } = await import('@/lib/trading-range');
		expect(calendarSpanOf({ start: '2026-09-08', end: '2026-09-09' })).toEqual({
			from: '2026-09-06',
			to: '2026-09-10',
		});
	});
	it('reaches the MCEND row after midnight of an MC started on the last day', async () => {
		const { calendarSpanOf } = await import('@/lib/trading-range');
		// aeth MC 2c7bcbf9: starts 2026-09-22 14:37, MCEND 2026-09-23 01:15 (owner day 2026-09-22).
		const span = calendarSpanOf({ start: '2026-09-22', end: '2026-09-22' });
		expect('2026-09-23' <= span.to).toBe(true);
	});
});
