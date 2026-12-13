// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, renderHook, waitFor } from '@testing-library/react';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LiveDayStatus } from '@/app/(dashboard)/set-story/_components/live-day-status';
import { SetStoryDay } from '@/app/(dashboard)/set-story/_components/set-story-day';
import { useActiveRange } from '@/hooks/use-active-range';
import { ownerDaysOf } from '@/lib/sst-owner-days';
import type { SstRecord } from '@/schemas/sst';
import { toSetStoryCharts } from '@/services/sst/mappers';
import { sstQueryKeys } from '@/services/sst/query-keys';
import type { SstLiveChart, SstLiveDay, SstLiveStatus } from '@/types/sst';

/**
 * D54 on the Set Story page: the live day header (LIVE · provisional, DataFreshness, chart pills, alerts), the badge on
 * each chart card of an open live day, and the day list: the live day is the default ONLY while serving is enabled.
 */
const state = vi.hoisted(() => ({
	pathname: '/set-story',
	owner: null as unknown,
	ownerArgs: [] as unknown[][],
}));
vi.mock('next/navigation', () => ({
	usePathname: () => state.pathname,
	useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@/hooks/use-is-hydrated', () => ({ useIsHydrated: () => true }));
vi.mock('@/services/sst/get-sst-owner-days', async (importOriginal) => ({
	...(await importOriginal<typeof import('@/services/sst/get-sst-owner-days')>()),
	useSstOwnerDays: (...args: unknown[]) => {
		state.ownerArgs.push(args);
		return state.owner;
	},
}));

const LIVE = '2026-12-15';

const ok = (chart: string, pair: string): SstLiveChart => ({
	chart,
	pair,
	state: 'ok',
	reason: null,
	lastBarEt: '2026-12-14T21:04:00-05:00',
});

function liveDay(overrides: Partial<SstLiveDay> = {}): SstLiveDay {
	return {
		tradingDay: LIVE,
		runStatus: 'loading',
		isFinal: false,
		rowsServed: 1,
		rowsProvisional: 1,
		rowsWithdrawn: 1,
		lastCycleAtEt: '2026-12-14T21:05:31-05:00',
		lastClosedMinuteEt: '2026-12-14T21:04:00-05:00',
		coverageComplete: null,
		coverage: [],
		dataAgeSeconds: 29,
		outcome: 'degraded',
		charts: [
			ok('peth', 'poly-ethusd'),
			ok('pbtc', 'poly-btcusd'),
			{
				chart: 'fxeth',
				pair: 'fx-ethusd',
				state: 'down',
				reason: 'bridge timeout',
				lastBarEt: '2026-12-14T20:51:00-05:00',
			},
			ok('fxbtc', 'fx-btcusd'),
			ok('aeth', 'amarket-ethusd'),
			ok('abtc', 'amarket-btcusd'),
		],
		alerts: ['fxeth down since 2026-12-14T20:52:00-05:00'],
		...overrides,
	};
}

const rec = (id: number, timestamp: string): SstRecord => ({
	id,
	timestamp,
	date: timestamp.slice(0, 10),
	story_action: 'preAQ',
	type: null,
	detection_zone: 'Prezone',
	status: 'None',
	pips: null,
	aq_num: null,
	aq_type: null,
	action: null,
	glossary: [],
});

function ownerReady(day: string) {
	const charts = toSetStoryCharts({
		success: true,
		pairs_count: 1,
		data: [
			{
				pair: 'poly-ethusd',
				zone: 'Zone 1',
				status: null,
				count: 1,
				records: [rec(1, '2026-12-14T18:01:00+00:00')],
			},
		],
	});
	return {
		status: 'ready',
		byDay: ownerDaysOf({
			days: [day],
			clock: new Map([[day, charts]]),
			rows: null,
			loadedFrom: null,
			capped: [],
		}),
		notice: null,
		error: null,
		refetch: () => undefined,
	};
}

function dayView(live: SstLiveDay | undefined) {
	state.owner = ownerReady(LIVE);
	return render(
		<NuqsTestingAdapter>
			<SetStoryDay
				day={LIVE}
				zone="Zone 1"
				showHeading={false}
				mode="chart"
				layout="table"
				dir="asc"
				compact={false}
				bulk={{ open: true, epoch: 0 }}
				onClearFilters={() => undefined}
				live={live}
			/>
		</NuqsTestingAdapter>,
	);
}

beforeEach(() => {
	state.pathname = '/set-story';
	state.owner = null;
	state.ownerArgs = [];
});
afterEach(() => cleanup());

describe('LiveDayStatus', () => {
	it('open day: LIVE · provisional, freshness, ET with offset, counts, one pill per non-ok chart, alerts', () => {
		const { container } = render(<LiveDayStatus live={liveDay()} />);
		const text = container.textContent ?? '';
		expect(text).toContain('LIVE · provisional');
		expect(text).toContain('fresh');
		expect(text).toContain('29 s');
		expect(text).toContain('2026-12-14 21:05 ET (-05:00)');
		expect(text).toContain('1 served · 1 provisional · 1 withdrawn');
		const pills = container.querySelectorAll('[data-slot="live-chart-pill"]');
		expect(pills).toHaveLength(1);
		expect(pills[0].textContent).toBe('fxeth down');
		expect(pills[0].getAttribute('title')).toContain('fxeth · 14-15 Dec · down');
		expect(container.querySelector('[role="alert"]')?.textContent).toContain(
			'fxeth down since 2026-12-14T20:52:00-05:00',
		);
		expect(container.querySelector('section')?.getAttribute('aria-label')).toBe(
			'Live trading day 14-15 Dec (2026-12-15), times ET',
		);
	});

	it('final day with incomplete coverage: no LIVE badge, final (incomplete: <charts>)', () => {
		const { container } = render(
			<LiveDayStatus
				live={liveDay({
					isFinal: true,
					runStatus: 'complete',
					rowsProvisional: 0,
					coverageComplete: false,
					coverage: [
						{ chart: 'peth', state: 'ok' },
						{ chart: 'fxeth', state: 'incomplete' },
					],
				})}
			/>,
		);
		const text = container.textContent ?? '';
		expect(text).not.toContain('LIVE · provisional');
		expect(text).toContain('final (incomplete: fxeth)');
		expect(container.querySelectorAll('[data-slot="live-chart-pill"]')).toHaveLength(0);
	});

	it('stalled feed uses the destructive tone, delayed the warning tone (semantic tokens only)', () => {
		const stalled = render(<LiveDayStatus live={liveDay({ dataAgeSeconds: 900 })} />);
		expect(
			stalled.container
				.querySelector('[data-slot="live-freshness"]')
				?.getAttribute('data-state'),
		).toBe('stalled');
		expect(stalled.container.innerHTML).toContain('text-destructive');
		cleanup();
		const delayed = render(<LiveDayStatus live={liveDay({ dataAgeSeconds: 200 })} />);
		expect(delayed.container.innerHTML).toContain('text-warning');
	});
});

describe('SetStoryDay with a live day', () => {
	it('marks the day and each chart card LIVE · provisional and polls the open day', () => {
		const { container } = dayView(liveDay());
		expect(container.querySelector('[data-slot="live-day-status"]')).not.toBeNull();
		const peth = container.querySelector('[data-slot="set-story-chart"][data-chart="peth"]');
		expect(peth?.textContent).toContain('LIVE · provisional');
		const fxeth = container.querySelector('[data-slot="set-story-chart"][data-chart="fxeth"]');
		expect(fxeth?.querySelector('[data-slot="live-chart-pill"]')?.textContent).toBe(
			'fxeth down',
		);
		// The record still renders (nothing hide).
		expect(peth?.textContent).toContain('preAQ');
		const [, , open] = state.ownerArgs[state.ownerArgs.length - 1] as [
			unknown,
			unknown,
			Set<string>,
		];
		expect([...open]).toEqual([LIVE]);
	});

	it('a final live day keeps no provisional badge and does not poll', () => {
		const { container } = dayView(
			liveDay({ isFinal: true, coverageComplete: true, rowsProvisional: 0 }),
		);
		expect(container.textContent).not.toContain('LIVE · provisional');
		expect(container.textContent).toContain('final');
		const [, , open] = state.ownerArgs[state.ownerArgs.length - 1] as [
			unknown,
			unknown,
			Set<string>,
		];
		expect(open.size).toBe(0);
	});

	it('a history day has no live strip and no badge', () => {
		const { container } = dayView(undefined);
		expect(container.querySelector('[data-slot="live-day-status"]')).toBeNull();
		expect(container.textContent).not.toContain('LIVE · provisional');
	});
});

function hookClient(status: SstLiveStatus): QueryClient {
	const client = new QueryClient({
		defaultOptions: { queries: { retry: false, staleTime: Number.POSITIVE_INFINITY } },
	});
	client.setQueryData(sstQueryKeys.dates(), [
		{ day: '2026-11-30', label: '29-30 Nov' },
		{ day: '2026-11-27', label: '26-27 Nov' },
	]);
	client.setQueryData(sstQueryKeys.liveStatus(), status);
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

describe('useActiveRange with live days', () => {
	it('serving off shows no live day and keeps the default day', async () => {
		const client = hookClient({
			servingEnabled: false,
			days: [],
			asOfEt: '2026-12-14T21:06:00-05:00',
		});
		const { result } = rangeWith(client);
		await waitFor(() => expect(result.current.range).toBeDefined());
		expect(result.current.range).toEqual({ start: '2026-11-30', end: '2026-11-30' });
		expect(result.current.bounds).toEqual({ min: '2026-11-27', max: '2026-11-30' });
	});

	it('serving on: the open live day joins the bounds and becomes the default day on /set-story', async () => {
		const client = hookClient({
			servingEnabled: true,
			days: [liveDay()],
			asOfEt: '2026-12-14T21:06:00-05:00',
		});
		const { result } = rangeWith(client);
		await waitFor(() => expect(result.current.range).toBeDefined());
		expect(result.current.range).toEqual({ start: LIVE, end: LIVE });
		expect(result.current.bounds).toEqual({ min: '2026-11-27', max: LIVE });
	});

	it('other pages never read the live status', async () => {
		state.pathname = '/tsp-log';
		const client = hookClient({
			servingEnabled: true,
			days: [liveDay()],
			asOfEt: '2026-12-14T21:06:00-05:00',
		});
		const { result } = rangeWith(client);
		await waitFor(() => expect(result.current.range).toBeDefined());
		expect(result.current.range).toEqual({ start: '2026-11-30', end: '2026-11-30' });
	});
});
