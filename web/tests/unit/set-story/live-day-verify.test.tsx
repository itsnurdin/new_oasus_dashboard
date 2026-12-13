// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, renderHook, waitFor } from '@testing-library/react';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SetStoryDay } from '@/app/(dashboard)/set-story/_components/set-story-day';
import { useActiveRange } from '@/hooks/use-active-range';
import { ProblemError } from '@/lib/api/problem';
import { sstQueryKeys } from '@/services/sst/query-keys';

/**
 * D54 edge cases: a failed live status (503 'live ledger not installed') must not hold the day list, and a history day
 * whose owner windows reach the open live day polls that window too (the grouped query of an open live day polls).
 */
const state = vi.hoisted(() => ({
	pathname: '/set-story',
	ownerArgs: [] as unknown[][],
	liveCalls: 0,
}));
vi.mock('next/navigation', () => ({
	usePathname: () => state.pathname,
	useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@/hooks/use-is-hydrated', () => ({ useIsHydrated: () => true }));
vi.mock('@/services/sst/requests', async (importOriginal) => ({
	...(await importOriginal<typeof import('@/services/sst/requests')>()),
	requestSstLiveStatus: () => {
		state.liveCalls += 1;
		return Promise.reject(
			new ProblemError({
				status: 503,
				slug: 'service-unavailable',
				detail: 'live ledger not installed',
			}),
		);
	},
}));
vi.mock('@/services/sst/get-sst-owner-days', async (importOriginal) => ({
	...(await importOriginal<typeof import('@/services/sst/get-sst-owner-days')>()),
	useSstOwnerDays: (...args: unknown[]) => {
		state.ownerArgs.push(args);
		return {
			status: 'loading',
			byDay: new Map(),
			notice: null,
			error: null,
			refetch: () => undefined,
		};
	},
}));

const LIVE = '2026-12-15';
const HISTORY = '2026-12-14';

beforeEach(() => {
	state.pathname = '/set-story';
	state.ownerArgs = [];
	state.liveCalls = 0;
});
afterEach(cleanup);

describe('useActiveRange when the live status fails', () => {
	it('a 503 (ledger not installed) falls back to the batch day list and default day', async () => {
		const client = new QueryClient({
			defaultOptions: { queries: { staleTime: Number.POSITIVE_INFINITY } },
		});
		client.setQueryData(sstQueryKeys.dates(), [
			{ day: '2026-11-30', label: '29-30 Nov' },
			{ day: '2026-11-27', label: '26-27 Nov' },
		]);
		const wrapper = ({ children }: { children: ReactNode }) => (
			<QueryClientProvider client={client}>
				<NuqsTestingAdapter>{children}</NuqsTestingAdapter>
			</QueryClientProvider>
		);
		const { result } = renderHook(() => useActiveRange(), { wrapper });
		await waitFor(() => expect(result.current.range).toBeDefined());
		expect(result.current.range).toEqual({ start: '2026-11-30', end: '2026-11-30' });
		expect(result.current.bounds).toEqual({ min: '2026-11-27', max: '2026-11-30' });
		// No retry on a 503.
		expect(state.liveCalls).toBe(1);
	});
});

describe('SetStoryDay of a history day next to an open live day', () => {
	it('passes the open live days to the owner hook so the window of the open day polls', () => {
		render(
			<NuqsTestingAdapter>
				<SetStoryDay
					day={HISTORY}
					zone="Zone 1"
					showHeading={false}
					mode="chart"
					layout="table"
					dir="asc"
					compact={false}
					bulk={{ open: true, epoch: 0 }}
					onClearFilters={() => undefined}
					openLiveDays={new Set([LIVE])}
				/>
			</NuqsTestingAdapter>,
		);
		const [days, , open] = state.ownerArgs[state.ownerArgs.length - 1] as [
			string[],
			unknown,
			ReadonlySet<string>,
		];
		expect(days).toEqual([HISTORY]);
		expect(open.has(LIVE)).toBe(true);
	});
});
