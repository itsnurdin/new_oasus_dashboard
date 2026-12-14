// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SingleStoryLiveStrip } from '@/app/(dashboard)/single-story/_components/live-strip';
import { openLiveDaysInRange } from '@/app/(dashboard)/single-story/_lib/live-days';
import { useActiveRange } from '@/hooks/use-active-range';
import { pipelineQueryKeys } from '@/services/pipeline/query-keys';
import { sstQueryKeys } from '@/services/sst/query-keys';
import type { PipelineLiveStatus } from '@/types/pipeline';
import type { SstLiveChart, SstLiveDay } from '@/types/sst';

/**
 * D-48 (v0.1.30) on the Single Story page: the live Single Story trading days (pipeline live status) join the day list
 * only while its serving switch is on, the page shows a `LIVE · provisional` strip for a live day in the range, the
 * cycle alerts once, and only the queries of an open live day poll.
 */
const state = vi.hoisted(() => ({ pathname: '/single-story/peth' }));
vi.mock('next/navigation', () => ({
	usePathname: () => state.pathname,
	useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@/hooks/use-is-hydrated', () => ({ useIsHydrated: () => true }));

const LIVE = '2026-12-15';
const ALERT_FX = 'ALERT fxeth: feed start -> down (circuit_open)';
const AS_OF = '2026-12-14T21:06:00-05:00';

const chart = (
	id: string,
	pair: string,
	state = 'ok',
	reason: string | null = null,
): SstLiveChart => ({
	chart: id,
	pair,
	state,
	reason,
	lastBarEt: '2026-12-14T21:04:00-05:00',
	srAddedBelow: id === 'pbtc' ? 4 : 0,
	srAddedAbove: 0,
});

function liveDay(overrides: Partial<SstLiveDay> = {}): SstLiveDay {
	return {
		tradingDay: LIVE,
		runStatus: 'loading',
		isFinal: false,
		rowsServed: 12,
		rowsProvisional: 12,
		rowsWithdrawn: 2,
		lastCycleAtEt: '2026-12-14T21:05:31-05:00',
		lastClosedMinuteEt: '2026-12-14T21:04:00-05:00',
		coverageComplete: null,
		coverage: [],
		dataAgeSeconds: 29,
		outcome: 'ok',
		charts: [
			chart('peth', 'poly-ethusd', 'held_sr_edge', 'SR edge'),
			chart('pbtc', 'poly-btcusd'),
			chart('fxeth', 'fx-ethusd', 'down', 'circuit_open'),
			chart('fxbtc', 'fx-btcusd'),
			chart('aeth', 'amarket-ethusd'),
			chart('abtc', 'amarket-btcusd'),
		],
		alerts: [ALERT_FX],
		...overrides,
	};
}

const status = (servingEnabled: boolean, days: SstLiveDay[]): PipelineLiveStatus => ({
	servingEnabled,
	horizonTd: servingEnabled ? '2026-11-30' : null,
	days: servingEnabled ? days : [],
	asOfEt: AS_OF,
});

beforeEach(() => {
	state.pathname = '/single-story/peth';
});
afterEach(() => cleanup());

describe('SingleStoryLiveStrip', () => {
	it('open live day in the range: LIVE · provisional, counts, only this chart pill, the alert once', () => {
		render(
			<SingleStoryLiveStrip chart="peth" live={status(true, [liveDay()])} shown={[LIVE]} />,
		);
		const strip = screen.getByRole('region', {
			name: /Live Single Story trading day 14-15 Dec \(2026-12-15\)/,
		});
		expect(within(strip).getByText('LIVE · provisional')).toBeTruthy();
		expect(within(strip).getByText(/12 served · 12 provisional · 2 withdrawn/)).toBeTruthy();
		const pills = [...strip.querySelectorAll('[data-slot="live-chart-pill"]')];
		expect(pills.map((pill) => pill.getAttribute('data-chart'))).toEqual(['peth']);
		expect(strip.querySelectorAll('[data-slot="live-sr-pill"]')).toHaveLength(0);
		expect(screen.getAllByText(ALERT_FX)).toHaveLength(1);
		expect(screen.queryByText(`ALERT ${ALERT_FX}`)).toBeNull();
		expect(screen.getByRole('status').textContent).toContain(ALERT_FX);
	});

	it('serving off, or no live day in the range and none open: renders nothing', () => {
		const { container } = render(
			<SingleStoryLiveStrip chart="peth" live={status(false, [liveDay()])} shown={[LIVE]} />,
		);
		expect(container.innerHTML).toBe('');
		const final = render(
			<SingleStoryLiveStrip
				chart="peth"
				live={status(true, [
					liveDay({
						isFinal: true,
						runStatus: 'complete',
						rowsProvisional: 0,
						coverageComplete: true,
					}),
				])}
				shown={['2026-11-30']}
			/>,
		);
		expect(final.container.innerHTML).toBe('');
		expect(
			render(<SingleStoryLiveStrip chart="peth" live={undefined} shown={[LIVE]} />).container
				.innerHTML,
		).toBe('');
	});

	it('a range without the open live day: no day strip, the alert still once (LIVE-03); two open days give the compact line (LIVE-06)', () => {
		render(
			<SingleStoryLiveStrip
				chart="peth"
				live={status(true, [liveDay()])}
				shown={['2026-11-30']}
			/>,
		);
		expect(document.querySelectorAll('[data-slot="live-day-status"]')).toHaveLength(0);
		expect(screen.getAllByText(ALERT_FX)).toHaveLength(1);
		cleanup();
		const two = status(true, [liveDay({ tradingDay: '2026-12-16' }), liveDay()]);
		render(<SingleStoryLiveStrip chart="peth" live={two} shown={['2026-12-16']} />);
		expect(document.querySelectorAll('[data-slot="live-day-status"]')).toHaveLength(1);
		expect(document.querySelectorAll('[data-slot="live-open-day"]')).toHaveLength(1);
		expect(screen.getAllByText(ALERT_FX)).toHaveLength(1);
	});
});

describe('openLiveDaysInRange', () => {
	it('lists the open live days the range shows; serving off or a final day never polls', () => {
		const final = liveDay({ tradingDay: '2026-12-14', isFinal: true, runStatus: 'complete' });
		const on = status(true, [liveDay(), final]);
		expect([...openLiveDaysInRange(on, ['2026-12-14', LIVE])]).toEqual([LIVE]);
		expect(openLiveDaysInRange(on, ['2026-12-14']).size).toBe(0);
		expect(openLiveDaysInRange(status(false, [liveDay()]), [LIVE]).size).toBe(0);
		expect(openLiveDaysInRange(undefined, [LIVE]).size).toBe(0);
	});
});

function hookClient(pipeline: PipelineLiveStatus, sstServing = true): QueryClient {
	const client = new QueryClient({
		defaultOptions: { queries: { retry: false, staleTime: Number.POSITIVE_INFINITY } },
	});
	client.setQueryData(sstQueryKeys.dates(), [
		{ day: '2026-11-30', label: '29-30 Nov' },
		{ day: '2026-11-27', label: '26-27 Nov' },
	]);
	client.setQueryData(pipelineQueryKeys.liveStatus(), pipeline);
	client.setQueryData(sstQueryKeys.liveStatus(), {
		servingEnabled: sstServing,
		days: sstServing ? [liveDay({ tradingDay: '2026-12-16' })] : [],
		asOfEt: AS_OF,
	});
	return client;
}

function rangeWith(client: QueryClient) {
	const wrapper = ({ children }: { children: ReactNode }) => (
		<QueryClientProvider client={client}>
			<NuqsTestingAdapter>{children}</NuqsTestingAdapter>
		</QueryClientProvider>
	);
	return renderHook(() => useActiveRange(), { wrapper });
}

describe('useActiveRange on /single-story', () => {
	it('pipeline serving on: its open live day joins the bounds and becomes the default day', async () => {
		const { result } = rangeWith(hookClient(status(true, [liveDay()])));
		await waitFor(() => expect(result.current.range).toBeDefined());
		expect(result.current.range).toEqual({ start: LIVE, end: LIVE });
		expect(result.current.bounds).toEqual({ min: '2026-11-27', max: LIVE });
	});

	it('pipeline serving off: the batch default day, whatever the Set Story live status says', async () => {
		const { result } = rangeWith(hookClient(status(false, []), true));
		await waitFor(() => expect(result.current.range).toBeDefined());
		expect(result.current.range).toEqual({ start: '2026-11-30', end: '2026-11-30' });
		expect(result.current.bounds).toEqual({ min: '2026-11-27', max: '2026-11-30' });
	});

	it('/set-story still reads the Set Story live status, not the pipeline one', async () => {
		state.pathname = '/set-story';
		const { result } = rangeWith(hookClient(status(true, [liveDay()]), true));
		await waitFor(() => expect(result.current.range).toBeDefined());
		expect(result.current.range).toEqual({ start: '2026-12-16', end: '2026-12-16' });
	});
});
