// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useActiveRange } from '@/hooks/use-active-range';

/** The day list (bounds, default day) follows the global zone; Zone 1 requests stay unchanged; live days merge per zone. */
const state = vi.hoisted(() => ({
	get: vi.fn(),
	live: undefined as ((zone?: string) => unknown) | undefined,
}));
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
	state.live = undefined;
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
			if (state.live) return { data: state.live(options?.params?.zone) };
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

	it('Zone 2: only the days of Zone 2, and the live status of Zone 2', async () => {
		const { result } = setup('?zone=Zone%202');
		await waitFor(() => expect(result.current.range).toBeDefined());
		expect(state.get).toHaveBeenCalledWith('/sst/dates', { params: { zone: 'Zone 2' } });
		expect(result.current.range).toEqual({ start: '2026-11-20', end: '2026-11-20' });
		expect(result.current.bounds).toEqual({ min: '2026-11-19', max: '2026-11-20' });
		expect(state.get).toHaveBeenCalledWith('/v2/sst/live-status', {
			params: { zone: 'Zone 2' },
		});
		expect(state.get).not.toHaveBeenCalledWith('/v2/sst/live-status');
	});

	const openDay = (day: string, zone?: string) => ({
		data: {
			serving_enabled: true,
			days: [
				{
					trading_day: day,
					run_status: 'loading',
					is_final: false,
					rows_served: 1,
					rows_provisional: 1,
					rows_withdrawn: 0,
					last_cycle_at_et: null,
					last_closed_minute_et: null,
					coverage_complete: null,
					coverage: [],
					data_age_seconds: null,
					outcome: null,
					charts: [],
					alerts: [],
				},
			],
		},
		meta: { total: 1, as_of_et: '2026-12-23T21:00:00-05:00', ...(zone ? { zone } : {}) },
	});

	it('Zone 2: its newest live day is the default day', async () => {
		state.live = (zone) => openDay('2026-12-23', zone);
		const { result } = setup('?zone=Zone%202');
		await waitFor(() => expect(result.current.range).toBeDefined());
		expect(result.current.range).toEqual({ start: '2026-12-23', end: '2026-12-23' });
	});

	it('Zone 2: an API that ignores the zone (no meta.zone, so Zone 1 days) adds no live day', async () => {
		state.live = () => openDay('2026-12-24');
		const { result } = setup('?zone=Zone%202');
		await waitFor(() => expect(result.current.range).toBeDefined());
		expect(result.current.range).toEqual({ start: '2026-11-20', end: '2026-11-20' });
	});
});
