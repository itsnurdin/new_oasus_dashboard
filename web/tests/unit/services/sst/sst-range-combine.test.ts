import { describe, expect, it, vi } from 'vitest';
import { combineSstRange } from '@/services/sst/get-sst-range';

const ok = (id: string) => ({
	data: [{ chart: { id }, records: [] }],
	isPending: false,
	isError: false,
	error: null,
	refetch: vi.fn(),
});

describe('combineSstRange', () => {
	it('reports the real error of the first failed day and keeps the successful days', () => {
		const boom = new Error('sst day failed');
		const failed = {
			data: undefined,
			isPending: false,
			isError: true,
			error: boom,
			refetch: vi.fn(),
		};
		// biome-ignore lint/suspicious/noExplicitAny: minimal query result stubs
		const out = combineSstRange([ok('peth'), failed] as any, true);
		expect(out.isError).toBe(true);
		expect(out.error).toBe(boom);
		expect(out.charts).toHaveLength(1);
		out.refetch();
		expect(failed.refetch).toHaveBeenCalledTimes(1);
	});
	it('stays pending while the zone is unknown', () => {
		// biome-ignore lint/suspicious/noExplicitAny: minimal query result stubs
		const out = combineSstRange([ok('peth')] as any, false);
		expect(out.isPending).toBe(true);
		expect(out.error).toBeNull();
	});
});
