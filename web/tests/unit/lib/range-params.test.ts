import { describe, expect, it } from 'vitest';
import { withRange } from '@/lib/nuqs/range-params';

const url = (query: string) => new URLSearchParams(query);

describe('withRange', () => {
	it('appends the range of the URL to the href', () => {
		expect(withRange('/set-story', url('start=2026-09-24&end=2026-09-25'))).toBe(
			'/set-story?start=2026-09-24&end=2026-09-25',
		);
	});

	it('treats the legacy day alias as a one-day range', () => {
		expect(withRange('/single-story/peth', url('day=2026-09-24'))).toBe(
			'/single-story/peth?start=2026-09-24&end=2026-09-24',
		);
	});

	it('swaps an inverted pair and keeps a half-open range as one day', () => {
		expect(withRange('/tsp-log', url('start=2026-09-25&end=2026-09-24'))).toBe(
			'/tsp-log?start=2026-09-24&end=2026-09-25',
		);
		expect(withRange('/tsp-log', url('start=2026-09-24'))).toBe(
			'/tsp-log?start=2026-09-24&end=2026-09-24',
		);
	});

	it('replaces a range already on the href and keeps other params', () => {
		expect(
			withRange('/chart?x=1&start=2026-01-01', url('start=2026-09-24&end=2026-09-25')),
		).toBe('/chart?x=1&start=2026-09-24&end=2026-09-25');
	});

	it('returns the href unchanged for no range, an invalid range or no search params', () => {
		expect(withRange('/set-story', url(''))).toBe('/set-story');
		expect(withRange('/set-story', url('start=2026-02-31&end=abc'))).toBe('/set-story');
		expect(withRange('/set-story', null)).toBe('/set-story');
	});
});
