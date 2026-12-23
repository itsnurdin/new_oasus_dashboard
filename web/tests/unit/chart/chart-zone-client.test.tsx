// @vitest-environment happy-dom

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, cleanup, render, screen } from '@testing-library/react';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ChartClient } from '@/app/(dashboard)/chart/client';
import { parseWire } from '@/lib/api/parse';
import { toChartTime } from '@/lib/chart-view/time-axis';
import { candleSeriesWireSchema } from '@/schemas/pairs';
import { toPairCandles } from '@/services/pairs/mappers';

/**
 * The Chart follows the global zone (`?zone=`): the sst range, the pipeline and the candle request carry a non-default
 * zone only; Zone 1 requests stay exactly as before. Zone 2 plots its own window (23:00 start), names the zone in the
 * labels and keeps every record. A zone without a configured window says so and sends no candle request.
 */
const DAY = '2026-09-08';
const state = vi.hoisted(() => ({
	zones: [] as { zone: string; count: number }[],
	sstArgs: [] as unknown[][],
	pipelineArgs: [] as unknown[][],
	candleArgs: [] as unknown[][],
	chartProps: [] as Record<string, unknown>[],
	inspectorProps: [] as Record<string, unknown>[],
	pipelineIsPending: false,
	sstCharts: [] as unknown[],
	candles: undefined as unknown,
	candlesPending: false,
	rangeless: false,
	pipelinePeth: [] as unknown[],
}));

vi.mock('next/navigation', () => ({
	usePathname: () => '/chart',
	useSearchParams: () => new URLSearchParams(),
}));
vi.mock('next/dynamic', () => ({
	default: () => (props: Record<string, unknown>) => {
		state.chartProps.push(props);
		return <div data-slot="stub-price-chart" />;
	},
}));
vi.mock('@/hooks/use-is-hydrated', () => ({ useIsHydrated: () => true }));
vi.mock('@/hooks/use-active-range', () => ({
	useActiveRange: () => ({
		range: state.rangeless ? undefined : { start: DAY, end: DAY },
		bounds: undefined,
		setRange: () => undefined,
		isError: false,
		isPending: false,
	}),
}));
vi.mock('@/components/layout/page-head', () => ({
	PageHead: ({ title, info }: { title: string; info?: string }) => (
		<header>
			<h1>{title}</h1>
			<p data-slot="head-info">{info}</p>
		</header>
	),
}));
vi.mock('@/services/sst/get-sst-zones', () => ({
	useSstZones: () => ({
		data: state.zones,
		isError: false,
		isSuccess: true,
		isPending: false,
		refetch: () => undefined,
	}),
}));
vi.mock('@/services/sst/get-sst-range', () => ({
	useSstRange: (...args: unknown[]) => {
		state.sstArgs.push(args);
		return {
			charts: state.sstCharts,
			isPending: false,
			isError: false,
			error: null,
			refetch: () => undefined,
		};
	},
}));
vi.mock('@/services/pipeline/get-pipeline-all', () => ({
	useGetPipelineAll: (...args: unknown[]) => {
		state.pipelineArgs.push(args);
		return {
			data: {
				range: { from: DAY, to: DAY, limit: 5000 },
				columns: [],
				byChart: {
					peth: state.pipelinePeth,
					pbtc: [],
					fxeth: [],
					fxbtc: [],
					aeth: [],
					abtc: [],
				},
				total: 0,
				capped: [],
				unmapped: [],
			},
			isPending: state.pipelineIsPending,
			isError: false,
			error: null,
			refetch: () => undefined,
		};
	},
}));
vi.mock('@/services/pairs/get-pair-candles', () => ({
	useGetPairCandles: (...args: unknown[]) => {
		state.candleArgs.push(args);
		return {
			data: state.candles,
			isPending: state.candlesPending,
			isError: false,
			error: null,
			refetch: () => undefined,
		};
	},
}));
vi.mock('@/app/(dashboard)/chart/_components/bar-inspector', () => ({
	BarInspector: (props: Record<string, unknown>) => {
		state.inspectorProps.push(props);
		return <aside data-slot="stub-inspector" />;
	},
}));

const BOTH = [
	{ zone: 'Zone 1', count: 1160 },
	{ zone: 'Zone 2', count: 42 },
];

function zone2Candles() {
	const raw = readFileSync(
		join(
			process.cwd(),
			'..',
			'contracts',
			'fixtures',
			'synthetic',
			'candles',
			'peth__tf15__zone-2.json',
		),
		'utf8',
	);
	return toPairCandles('peth', parseWire(candleSeriesWireSchema, JSON.parse(raw), 'candles'));
}

function sstOf(timestamps: string[]) {
	return [
		{
			chart: { id: 'peth' },
			records: timestamps.map((timestamp, index) => ({
				id: 900 + index,
				timestamp,
				story_action: `FrA${index}`,
				status: 'None',
				detection_zone: 'Prezone',
			})),
		},
	];
}

const lastPipeline = (): Record<string, unknown> =>
	(state.pipelineArgs.at(-1) ?? [{}])[0] as Record<string, unknown>;
const lastCandles = (): Record<string, unknown> =>
	(state.candleArgs.at(-1) ?? [{}])[0] as Record<string, unknown>;

function renderPage(search: string) {
	return render(
		<NuqsTestingAdapter searchParams={search}>
			<ChartClient />
		</NuqsTestingAdapter>,
	);
}

beforeEach(() => {
	state.zones = BOTH;
	state.sstArgs = [];
	state.pipelineArgs = [];
	state.candleArgs = [];
	state.chartProps = [];
	state.inspectorProps = [];
	state.pipelineIsPending = false;
	state.candlesPending = false;
	state.rangeless = false;
	state.pipelinePeth = [];
	state.sstCharts = [];
	state.candles = undefined;
});
afterEach(cleanup);

describe('Chart, Zone 1 (default)', () => {
	it('keeps the Zone 1 requests (no zone on the pipeline and the candles) and the Zone 1 heading', () => {
		state.candles = { ...zone2Candles(), zone: undefined };
		renderPage('');
		expect(state.sstArgs.at(-1)?.[1]).toBe('Zone 1');
		const pipeline = state.pipelineArgs.at(-1) as [Record<string, unknown>, boolean];
		expect(pipeline[0].zone).toBeUndefined();
		const candles = state.candleArgs.at(-1) as [Record<string, unknown>, boolean];
		expect(candles[0].zone).toBeUndefined();
		expect(candles[1]).toBe(true);
		expect(
			screen.getByText(/trading day starts 17:00 ET/, {
				selector: '[data-slot="head-info"]',
			}),
		).toBeTruthy();
		expect(screen.getByRole('note').textContent).toContain(
			'Zone 1 · trading day starts 17:00 ET',
		);
		expect(screen.queryByText(/Zone 1 only/)).toBeNull();
	});

	it('an explicit ?zone=Zone 1 is the default as well (no zone on any request)', () => {
		renderPage('?zone=Zone%201');
		expect(lastPipeline().zone).toBeUndefined();
		expect(lastCandles().zone).toBeUndefined();
	});

	it('names no zone in the chart label', () => {
		state.candles = zone2Candles();
		renderPage('');
		const props = state.chartProps.at(-1);
		expect(String(props?.label)).toMatch(
			/^Chart peth, .+, times in ET, 5 candles of 15 min, 0 SST, 0 PIPE and 0 Cycle markers$/,
		);
		expect(String(props?.label)).not.toContain('Zone');
		expect(props?.zone).toBeUndefined();
	});
});

describe('Chart, Zone 2', () => {
	it('sends the zone on the sst range, the pipeline and the candles', () => {
		state.candles = zone2Candles();
		renderPage('?zone=Zone%202');
		expect(state.sstArgs.at(-1)?.[1]).toBe('Zone 2');
		expect(lastPipeline().zone).toBe('Zone 2');
		const [params, enabled] = state.candleArgs.at(-1) as [Record<string, unknown>, boolean];
		expect(params.zone).toBe('Zone 2');
		expect(enabled).toBe(true);
	});

	it('names the Zone 2 window in the heading and the note, never the 17:00 start', () => {
		state.candles = zone2Candles();
		renderPage('?zone=Zone%202');
		const info = document.querySelector('[data-slot="head-info"]')?.textContent ?? '';
		// D-56: the Zone 2 day ends at 23:00, not 17:00.
		expect(info).toContain('Zone 2 window 23:00 -> 07:00 -> 23:00 ET');
		expect(info).not.toContain('starts 17:00');
		expect(screen.getByRole('note').textContent).toContain(
			'Prezone 23:00-06:59, Postzone 07:00-22:59 (real execute 07:00-17:00, extra time 17:01-22:59)',
		);
	});

	it('plots the served candles on the zone grid and names the zone in the aria labels', () => {
		state.candles = zone2Candles();
		state.sstCharts = sstOf(['2026-09-07T23:30:00+00:00', '2026-09-08T07:15:00+00:00']);
		renderPage('?zone=Zone%202');
		const props = state.chartProps.at(-1);
		expect(props?.zone).toBe('Zone 2');
		expect(String(props?.label)).toContain(', Zone 2, times in ET, 5 candles of 15 min, 2 SST');
		expect(screen.getByLabelText('Price and detection lanes of peth · Zone 2')).toBeTruthy();
		expect(state.inspectorProps.at(-1)?.zone).toBe('Zone 2');
		const first = ((props?.candles ?? []) as { clock: string }[])[0];
		expect(first.clock).toContain('23:00');
		expect(
			screen.getByRole('region', { name: /Markers of peth, .*, Zone 2, times in ET/ }),
		).toBeTruthy();
	});

	it('markers from 23:00 sit on the Zone 2 bar of the chosen tf (240: 23:00 and 07:00)', () => {
		state.candles = zone2Candles();
		state.sstCharts = sstOf([
			'2026-09-07T23:30:00+00:00',
			'2026-09-08T04:10:00+00:00',
			'2026-09-08T07:15:00+00:00',
		]);
		renderPage('?zone=Zone%202&tf=240');
		const byBar = state.chartProps.at(-1)?.byBar as Map<number, unknown[]>;
		const hours = [...byBar.keys()].map((time) => new Date(time * 1000).getUTCHours());
		expect(hours).toEqual([23, 3, 7]);
	});

	it('an empty Zone 2 view names the zone', () => {
		state.candles = { ...zone2Candles(), candles: [] };
		renderPage('?zone=Zone%202');
		expect(screen.getByText(/No data for peth · .* · Zone 2/)).toBeTruthy();
		expect(screen.getByText(/No candles for peth · .* · Zone 2/)).toBeTruthy();
	});

	it('keeps a record of 17:00-22:59, the Zone 2 extra time since D-56 (nothing hidden)', () => {
		state.candles = zone2Candles();
		state.sstCharts = sstOf(['2026-09-07T20:30:00+00:00']);
		renderPage('?zone=Zone%202');
		const markers = state.chartProps.at(-1)?.markers as { ms: number | null }[];
		expect(markers).toHaveLength(1);
		expect(document.querySelector('[data-slot="chart-count"]')?.textContent).toContain(
			'peth · 1 markers',
		);
	});
});

describe('Chart, the origin of the pinned bar follows the zone grid', () => {
	const cycleRow = (tpPdLtime: string) => [
		{
			id: 'peth#1',
			cells: {
				time: '2026-09-08 07:30:00',
				MC_id: 'a',
				MR: 'MCEND',
				TpPdLnum: '1',
				TpPdLtime: tpPdLtime,
			},
		},
	];
	const pin = (clock: string) => {
		const onClickBar = state.chartProps.at(-1)?.onClickBar as (time: number) => void;
		act(() => onClickBar(toChartTime(clock) as number));
	};
	const strip = () => document.querySelector('[data-slot="chart-strip"]')?.textContent ?? '';

	it('Zone 2 tf=240: an anchor inside the pinned 07:00 bar is that bar itself (no origin jump)', () => {
		state.candles = zone2Candles();
		state.pipelinePeth = cycleRow('2026-09-08 07:10:00');
		renderPage('?zone=Zone%202&tf=240');
		pin('2026-09-08 07:00:00');
		expect(strip()).toContain('Pinned');
		expect(strip()).not.toContain('TpPdL #');
	});

	it('Zone 2 tf=240: an anchor of an earlier bar is named in the strip', () => {
		state.candles = zone2Candles();
		state.pipelinePeth = cycleRow('2026-09-07 23:30:00');
		renderPage('?zone=Zone%202&tf=240');
		pin('2026-09-08 07:00:00');
		expect(strip()).toContain('TpPdL #1 · ');
	});
});

describe('Chart, a zone without a configured window', () => {
	it('shows the notice, sends no candle request and plots no Zone 1 window', () => {
		renderPage('?zone=Zone%209');
		expect(screen.getByRole('note').textContent).toContain(
			'window for this zone is not configured',
		);
		const [params, enabled] = state.candleArgs.at(-1) as [Record<string, unknown>, boolean];
		expect(params.zone).toBe('Zone 9');
		expect(enabled).toBe(false);
		expect(lastPipeline().zone).toBe('Zone 9');
		expect(state.sstArgs.at(-1)?.[1]).toBe('Zone 9');
		const info = document.querySelector('[data-slot="head-info"]')?.textContent ?? '';
		expect(info).toContain('window for this zone is not configured');
		expect(info).not.toContain('17:00');
		expect(document.querySelector('[data-state="zone-not-configured"]')?.textContent).toContain(
			'No candles for peth',
		);
		expect(screen.getByText(/No data for peth · .* · Zone 9/)).toBeTruthy();
	});

	it('the verbatim hand-typed name stays (no trim, no case fold)', () => {
		renderPage('?zone=zone%209');
		expect(state.sstArgs.at(-1)?.[1]).toBe('zone 9');
	});
});

describe('Chart, no trading day of the zone', () => {
	it('names the zone in the empty state', () => {
		state.rangeless = true;
		renderPage('?zone=Zone%202');
		expect(screen.getByText('The sst table holds no rows for Zone 2 yet.')).toBeTruthy();
		cleanup();
		renderPage('');
		expect(screen.getByText('The sst table holds no rows yet.')).toBeTruthy();
	});
});
