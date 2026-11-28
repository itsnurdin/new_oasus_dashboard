import { describe, expect, it } from 'vitest';
import { createLimiter } from '@/lib/auth/login-limiter';

describe('login limiter memory bound', () => {
	it('evicts expired windows so the map does not grow without limit', () => {
		const limiter = createLimiter(2, 1000, { sweepEvery: 10, maxKeys: 1_000_000 });
		for (let i = 0; i < 100; i++) limiter.hit(`k${i}`, 0);
		limiter.hit('later', 5000);
		for (let i = 0; i < 10; i++) limiter.hit(`n${i}`, 5000);
		expect(limiter.size()).toBeLessThanOrEqual(12);
	});

	it('never holds more than maxKeys entries', () => {
		const limiter = createLimiter(2, 60_000, { sweepEvery: 1000, maxKeys: 50 });
		for (let i = 0; i < 500; i++) limiter.hit(`k${i}`, i);
		expect(limiter.size()).toBeLessThanOrEqual(50);
	});

	it('still limits a key after the cap forced other keys out', () => {
		const limiter = createLimiter(2, 60_000, { sweepEvery: 1000, maxKeys: 5 });
		expect(limiter.hit('op', 0)).toBe(true);
		expect(limiter.hit('op', 1)).toBe(true);
		expect(limiter.hit('op', 2)).toBe(false);
	});

	it('keeps the limit within one window after a sweep', () => {
		const limiter = createLimiter(2, 1000, { sweepEvery: 1, maxKeys: 100 });
		limiter.hit('a', 0);
		limiter.hit('a', 1);
		limiter.hit('b', 2);
		expect(limiter.hit('a', 3)).toBe(false);
	});
});
