import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) }));

const { hasTraversal, upstreamUrl } = await import('@/lib/api/proxy');

const BASE = 'http://localhost:8000/api/v1';

describe('BFF upstream url', () => {
	it('restores the FastAPI trailing slash on the sst list route only', () => {
		expect(upstreamUrl(BASE, ['sst'], '?date_filter=2026-09-08')).toBe(
			'http://localhost:8000/api/v1/sst/?date_filter=2026-09-08',
		);
		expect(upstreamUrl(BASE, ['sst', 'grouped'], '')).toBe(
			'http://localhost:8000/api/v1/sst/grouped',
		);
	});

	it('tolerates a trailing slash on the base', () => {
		expect(upstreamUrl(`${BASE}/`, ['pairs', 'list'], '')).toBe(
			'http://localhost:8000/api/v1/pairs/list',
		);
	});

	it('maps a v2 path to the sibling /api/v2 of the v1 base (candles, D23)', () => {
		expect(
			upstreamUrl(BASE, ['v2', 'pairs', 'peth', 'candles'], '?from=2026-09-08&tf=15'),
		).toBe('http://localhost:8000/api/v2/pairs/peth/candles?from=2026-09-08&tf=15');
		expect(upstreamUrl(`${BASE}/`, ['v2', 'pairs', 'peth', 'candles'], '')).toBe(
			'http://localhost:8000/api/v2/pairs/peth/candles',
		);
	});

	it('appends a v2 path as-is to a base that does not end in /v1', () => {
		expect(upstreamUrl('http://api:8080/api', ['v2', 'pairs', 'peth', 'candles'], '')).toBe(
			'http://api:8080/api/v2/pairs/peth/candles',
		);
	});
});

describe('path traversal guard', () => {
	it.each([
		[['sst', 'grouped'], false],
		[['..', 'etc'], true],
		[['.'], true],
		[['a%2f'], true],
		[['a\\b'], true],
		[[''], true],
	])('%j -> %s', (path, expected) => {
		expect(hasTraversal(path)).toBe(expected);
	});
});
