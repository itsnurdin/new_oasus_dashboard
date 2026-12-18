// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ChartClient } from '@/app/(dashboard)/chart/client';
import { SingleStoryClient } from '@/app/(dashboard)/single-story/[chart]/client';
import { PipelineClient } from '@/app/(dashboard)/tsp-log/client';
import { ZONE_ONE_NOTE, ZoneOneNote } from '@/components/zone-note';

/**
 * Single Story, TSP Log and Chart stay Zone 1: each says so on the page, and each reads Zone 1 even when the zone list
 * names only another zone (the first listed zone is never their default). The TSP Log therefore never joins Zone 2 sst
 * windows to the MT5 orders of the armed connector.
 */
const DAY = '2026-12-15';
const state = vi.hoisted(() => ({
	zones: [] as { zone: string; count: number }[],
	rangeArgs: [] as unknown[][],
	ownerArgs: [] as unknown[][],
	prefetched: [] as unknown[],
}));

vi.mock('next/navigation', () => ({
	usePathname: () => '/tsp-log',
	useSearchParams: () => new URLSearchParams(),
}));
vi.mock('next/dynamic', () => ({ default: () => () => null }));
vi.mock('@/hooks/use-is-hydrated', () => ({ useIsHydrated: () => true }));
vi.mock('@/hooks/use-active-range', () => ({
	useActiveRange: () => ({
		range: { start: DAY, end: DAY },
		bounds: undefined,
		setRange: () => undefined,
		isError: false,
		isPending: false,
	}),
}));
vi.mock('@/services/sst/get-sst-zones', () => ({
	useSstZones: () => ({ data: state.zones, isError: false, refetch: () => undefined }),
}));
vi.mock('@/services/sst/get-sst-range', () => ({
	useSstRange: (...args: unknown[]) => {
		state.rangeArgs.push(args);
		return {
			charts: [],
			isPending: false,
			isError: false,
			error: null,
			refetch: () => undefined,
		};
	},
}));
vi.mock('@/services/sst/get-sst-owner-days', () => ({
	useSstOwnerDays: (...args: unknown[]) => {
		state.ownerArgs.push(args);
		return {
			status: 'ready',
			byDay: new Map(),
			notice: null,
			error: null,
			refetch: () => undefined,
		};
	},
}));
vi.mock('@/services/pipeline/get-pipeline-live-status', () => ({
	usePipelineLiveStatus: () => ({ data: undefined }),
}));
vi.mock('@/services/pipeline/get-pipeline-all', () => ({
	useGetPipelineAll: () => ({
		data: {
			range: { from: '2026-12-14', to: '2026-12-16', limit: 5000 },
			columns: [],
			byChart: { peth: [], pbtc: [], fxeth: [], fxbtc: [], aeth: [], abtc: [] },
			total: 0,
			capped: [],
			unmapped: [],
		},
		isError: false,
		isPending: false,
	}),
}));
vi.mock('@/services/trade/get-trade-orders', async (importOriginal) => ({
	...(await importOriginal<typeof import('@/services/trade/get-trade-orders')>()),
	useTradeOrders: () => ({ data: undefined, isError: false, isPending: false }),
}));
vi.mock('@/services/pairs/get-pair-candles', () => ({
	useGetPairCandles: () => ({
		data: undefined,
		isError: false,
		isPending: true,
		error: null,
		refetch: () => undefined,
	}),
}));

const ONLY_ZONE_2 = [{ zone: 'Zone 2', count: 42 }];
const BOTH = [
	{ zone: 'Zone 1', count: 1160 },
	{ zone: 'Zone 2', count: 42 },
];

const PAGES: [string, () => ReactElement][] = [
	['TSP Log', () => <PipelineClient />],
	['Chart', () => <ChartClient />],
	['Single Story', () => <SingleStoryClient chartId="peth" />],
];

function renderIn(ui: ReactElement) {
	return render(<NuqsTestingAdapter searchParams="">{ui}</NuqsTestingAdapter>);
}

beforeEach(() => {
	state.zones = BOTH;
	state.rangeArgs = [];
	state.ownerArgs = [];
});
afterEach(cleanup);

describe('ZoneOneNote', () => {
	it('is a visible status note that names Zone 1 and Set Story, in plain text, never UTC', () => {
		render(<ZoneOneNote />);
		const note = screen.getByRole('note');
		expect(note.textContent).toBe(ZONE_ONE_NOTE);
		expect(ZONE_ONE_NOTE).toContain('Zone 1');
		expect(ZONE_ONE_NOTE).toContain('Zone 2');
		expect(ZONE_ONE_NOTE).toContain('Set Story');
		expect(ZONE_ONE_NOTE).not.toMatch(/utc/i);
		expect(note.getAttribute('class') ?? '').not.toMatch(/uppercase|capitalize/);
	});
});

describe.each(PAGES)('%s is Zone 1 only', (_name, ui) => {
	it('shows the Zone 1 note', () => {
		renderIn(ui());
		expect(screen.getByText(ZONE_ONE_NOTE)).toBeTruthy();
	});

	it('reads Zone 1 although the zone list names only Zone 2 (first listed zone is never the default)', () => {
		state.zones = ONLY_ZONE_2;
		renderIn(ui());
		const asked = [...state.rangeArgs, ...state.ownerArgs];
		expect(asked.length).toBeGreaterThan(0);
		for (const args of asked) expect(args[1]).toBe('Zone 1');
	});

	it('reads Zone 1 when both zones are listed', () => {
		renderIn(ui());
		for (const args of [...state.rangeArgs, ...state.ownerArgs]) expect(args[1]).toBe('Zone 1');
	});
});
