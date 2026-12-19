// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useActiveRange } from '@/hooks/use-active-range';

/** The day list (bounds, default day) follows the global zone; Zone 1 requests stay unchanged; no live merge off Zone 1. */
const state = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('next/navigation', () => ({
	usePathname: () => '/set-story',
	useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@/lib/axios/client', () => ({ axiosClient: { get: state.get } }));

function setup(search: string) {
	const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
	const wrapper = ({ children }: { children: ReactNode }) => (
		<QueryClientProvider client={client}>
			<NuqsTestingAdapter searchParams={search}>{children}</NuqsTestingAdapter>
		</QueryClientProvider>
	);
	return renderHook(() => useActiveRange(), { wrapper });
}

beforeEach(() => {
	state.get.mockReset();
	state.get.mockImplementation(async (url: string, options?: { params?: { zone?: string } }) => {
		if (url === '/sst/zones') {
			return {
				data: {
					success: true,
					zones: [
						{ zone: 'Zone 1', count: 9 },
						{ zone: 'Zone 2', count: 2 },
					],
				},
			};
		}
		if (url === '/sst/dates') {
			const dates =
				options?.params?.zone === 'Zone 2'
					? ['2026-11-20', '2026-11-19']
					: ['2026-11-27', '2026-11-20', '2026-11-19'];
			return { data: { success: true, dates } };
		}
		if (url === '/v2/sst/live-status') {
			return {
				data: {
					data: { serving_enabled: false, days: [] },
					meta: { total: 0, as_of_et: '2026-11-27 12:00:00' },
				},
			};
		}
		throw new Error(`unexpected ${url}`);
	});
});
afterEach(cleanup);

describe('useActiveRange follows the zone', () => {
	it('Zone 1: /sst/dates without a parameter, the newest Zone 1 day is the default, live status read', async () => {
		const { result } = setup('');
		await waitFor(() => expect(result.current.range).toBeDefined());
		expect(state.get).toHaveBeenCalledWith('/sst/dates');
		expect(result.current.range).toEqual({ start: '2026-11-27', end: '2026-11-27' });
		expect(result.current.bounds).toEqual({ min: '2026-11-19', max: '2026-11-27' });
		expect(state.get.mock.calls.map(([url]) => url)).toContain('/v2/sst/live-status');
	});

	it('Zone 2: only the days of Zone 2 and no live status', async () => {
		const { result } = setup('?zone=Zone%202');
		await waitFor(() => expect(result.current.range).toBeDefined());
		expect(state.get).toHaveBeenCalledWith('/sst/dates', { params: { zone: 'Zone 2' } });
		expect(result.current.range).toEqual({ start: '2026-11-20', end: '2026-11-20' });
		expect(result.current.bounds).toEqual({ min: '2026-11-19', max: '2026-11-20' });
		expect(state.get.mock.calls.map(([url]) => url)).not.toContain('/v2/sst/live-status');
	});
});
