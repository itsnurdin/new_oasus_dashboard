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
