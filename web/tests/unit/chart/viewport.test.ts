import { describe, expect, it } from 'vitest';
import { DAY_MS } from '@/lib/chart-view/time-axis';
import { fitViewport, msAtX, panBy, xAtMs, zoomAt } from '@/lib/chart-view/viewport';

const limits = { minMsPerPx: 1000, maxMsPerPx: 600000, dataFromMs: 0, dataToMs: 30 * DAY_MS };

describe('viewport maths', () => {
	it('maps x and time both ways', () => {
		const vp = { rightMs: 1_000_000, msPerPx: 2000 };
		expect(xAtMs(vp, 800, vp.rightMs)).toBe(800);
		expect(msAtX(vp, 800, xAtMs(vp, 800, 123_456))).toBeCloseTo(123_456, 6);
	});
	it('fits a window inside the plot with a margin', () => {
		const vp = fitViewport(0, DAY_MS, 800, limits);
		expect(xAtMs(vp, 800, 0)).toBeGreaterThanOrEqual(0);
		expect(xAtMs(vp, 800, DAY_MS)).toBeLessThanOrEqual(800);
	});
	it('zooms around the pointer: the time under it stays put', () => {
		const vp = { rightMs: 10 * DAY_MS, msPerPx: 100000 };
		const before = msAtX(vp, 800, 300);
		const next = zoomAt(vp, 800, 300, 0.5, limits);
		expect(next.msPerPx).toBeCloseTo(50000, 6);
		expect(msAtX(next, 800, 300)).toBeCloseTo(before, 4);
	});
	it('clamps zoom to the limits', () => {
		const vp = { rightMs: 10 * DAY_MS, msPerPx: 1000 };
		expect(zoomAt(vp, 800, 400, 0.1, limits).msPerPx).toBe(1000);
		expect(zoomAt({ ...vp, msPerPx: 600000 }, 800, 400, 10, limits).msPerPx).toBe(600000);
	});
	it('pans by pixels and never leaves the data window', () => {
		const vp = { rightMs: 10 * DAY_MS, msPerPx: 100000 };
		expect(panBy(vp, 800, 100, limits).rightMs).toBe(10 * DAY_MS - 100 * 100000);
		const far = panBy(vp, 800, -1e9, limits);
		expect(far.rightMs).toBeLessThanOrEqual(limits.dataToMs + 800 * 100000 * 0.25 + 1);
		const back = panBy(vp, 800, 1e9, limits);
		expect(msAtX(back, 800, 800)).toBeGreaterThanOrEqual(limits.dataFromMs);
	});
});
