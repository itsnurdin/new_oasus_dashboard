import { describe, expect, it } from 'vitest';
import {
	formatPrice,
	niceStep,
	niceTicks,
	paddedRange,
	priceToY,
	yToPrice,
} from '@/lib/chart-view/scales';

describe('niceStep / niceTicks', () => {
	it('picks 1, 2, 5 times a power of ten', () => {
		expect(niceStep(0.9)).toBe(1);
		expect(niceStep(1.7)).toBe(2);
		expect(niceStep(4)).toBe(5);
		expect(niceStep(8)).toBe(10);
		expect(niceStep(0.023)).toBeCloseTo(0.02, 10);
	});
	it('returns ticks inside the range', () => {
		const ticks = niceTicks(1503, 1687, 6);
		expect(ticks.length).toBeGreaterThanOrEqual(3);
		for (const tick of ticks) {
			expect(tick).toBeGreaterThanOrEqual(1503);
			expect(tick).toBeLessThanOrEqual(1687);
		}
	});
	it('is empty for a flat or invalid range', () => {
		expect(niceTicks(5, 5, 6)).toEqual([]);
		expect(niceTicks(Number.NaN, 5, 6)).toEqual([]);
	});
});

describe('paddedRange', () => {
	it('pads both ends and survives a flat range', () => {
		const r = paddedRange(100, 110);
		expect(r.lo).toBeLessThan(100);
		expect(r.hi).toBeGreaterThan(110);
		const flat = paddedRange(100, 100);
		expect(flat.hi).toBeGreaterThan(flat.lo);
	});
});

describe('price scale', () => {
	it('maps price to y and back', () => {
		const range = { lo: 100, hi: 200 };
		expect(priceToY(200, range, 400)).toBe(0);
		expect(priceToY(100, range, 400)).toBe(400);
		expect(yToPrice(priceToY(137, range, 400), range, 400)).toBeCloseTo(137, 8);
	});
});

describe('formatPrice', () => {
	it('uses fewer decimals for large prices', () => {
		expect(formatPrice(12345.678)).toBe('12345.7');
		expect(formatPrice(1567.891)).toBe('1567.89');
	});
});
