// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { TspTable } from '@/app/(dashboard)/tsp-log/_components/tsp-table';
import { joinMt5Orders } from '@/app/(dashboard)/tsp-log/_lib/mt5-orders';
import { buildTspLogData, flatLogItems } from '@/app/(dashboard)/tsp-log/_lib/tsp-log-view';
import { PipelineClient } from '@/app/(dashboard)/tsp-log/client';
import { createPrezoneIndex } from '@/lib/prezone-grey';
import type { TradeOrders } from '@/types/trade';

const mocks = vi.hoisted(() => ({
	sstRange: vi.fn(),
	pipelineAll: vi.fn(),
	tradeOrders: vi.fn(),
	range: { start: '2026-09-08', end: '2026-09-08' } as { start: string; end: string } | undefined,
}));

vi.mock('next/navigation', () => ({
	usePathname: () => '/tsp-log',
	useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@/hooks/use-active-range', () => ({
	useActiveRange: () => ({
		range: mocks.range,
		bounds: undefined,
		setRange: () => undefined,
		isError: false,
		isPending: false,
	}),
}));
vi.mock('@/services/sst/get-sst-zones', () => ({
	useSstZones: () => ({
		data: [
			{ zone: 'Zone 1', count: 3 },
			{ zone: 'Zone 2', count: 2 },
		],
		isSuccess: true,
		isError: false,
		isPending: false,
		error: null,
		refetch: () => Promise.resolve(),
	}),
}));
vi.mock('@/services/sst/get-sst-range', () => ({ useSstRange: mocks.sstRange }));
vi.mock('@/services/pipeline/get-pipeline-all', () => ({ useGetPipelineAll: mocks.pipelineAll }));
vi.mock('@/services/trade/get-trade-orders', async (importOriginal) => ({
	...(await importOriginal<typeof import('@/services/trade/get-trade-orders')>()),
	useTradeOrders: mocks.tradeOrders,
}));

const box = { width: 1200, height: 800 };
const saved = HTMLElement.prototype.getBoundingClientRect;
beforeAll(() => {
	HTMLElement.prototype.getBoundingClientRect = () =>
		({ ...box, top: 0, left: 0, right: box.width, bottom: box.height, x: 0, y: 0 }) as DOMRect;
	for (const [key, value] of [
		['offsetHeight', box.height],
		['offsetWidth', box.width],
	] as const)
		Object.defineProperty(HTMLElement.prototype, key, { configurable: true, get: () => value });
});
afterAll(() => {
	HTMLElement.prototype.getBoundingClientRect = saved;
});
afterEach(cleanup);

const record = (id: number, clock: string, status: string | null, action: string) => ({
	id,
	timestamp: `${clock.replace(' ', 'T')}:00+00:00`,
	status,
	pips: null,
	aq_num: null,
	story_action: action,
	detection_zone: null,
});
const sstResult = {
	charts: [
		{
			chart: { id: 'aeth' },
			records: [
				record(1, '2026-09-07 23:30', '#tSP-1', 'story'),
				record(2, '2026-09-08 07:10', null, 'FrA1-nMR AO'),
				record(3, '2026-09-08 07:30', '#dePrio', 'story'),
			],
		},
	],
	isPending: false,
	isError: false,
	error: null,
	refetch: () => undefined,
};
const pipelineResult = {
	data: {
		range: { from: '2026-09-06', to: '2026-09-09', limit: 5000 },
		columns: ['time', 'MC_id', 'EntryType', 'ExitType', 'AQGTAtype'],
		byChart: {
			peth: [],
			pbtc: [],
			fxeth: [],
			fxbtc: [],
			aeth: [
				{
					id: 'aeth#0',
					cells: {
						time: '2026-09-08 07:10:00',
						MC_id: 'm1',
						EntryType: 'BA(o)',
						AQGTAtype: 'FrA1-nMR AO',
					},
				},
			],
			abtc: [],
		},
		total: 1,
		capped: [],
		unmapped: [],
	},
	isPending: false,
	isError: false,
	error: null,
	refetch: () => Promise.resolve(),
};
// Zone 1 orders that sit in the client cache: they must never reach a Zone 2 view.
const cachedZoneOneOrders: TradeOrders = {
	range: { from: '2026-09-07', to: '2026-09-08' },
	orders: [
		{
			chart: 'aeth',
			tradingDay: '2026-09-08',
			minuteEt: '2026-09-08 07:10',
			closeMinuteEt: '2026-09-08 07:30',
			positionKey: 'FrA1-nMR',
			state: 'closed',
			mode: 'demo',
			closeAttempts: 1,
			symbol: 'ETHUSD',
			ticket: 424242,
			zone: 'Zone 1',
		} as unknown as TradeOrders['orders'][number],
	],
	truncated: false,
	switch: null,
	asOfEt: '2026-09-08T08:00:00-04:00',
} as unknown as TradeOrders;
// A Zone 2 order of the same chart, minute and FrA number as the Zone 1 one (the two zones overlap 01:00-06:59 ET).
const zoneTwoOrder = {
	...cachedZoneOneOrders.orders[0],
	symbol: 'ETHZ2',
	ticket: 777777,
	zone: 'Zone 2',
} as unknown as TradeOrders['orders'][number];
let served: TradeOrders = cachedZoneOneOrders;
const ordersResult = () => ({
	data: served,
	error: null,
	isError: false,
	isPending: false,
	refetch: () => Promise.resolve(),
});

beforeEach(() => {
	mocks.range = { start: '2026-09-08', end: '2026-09-08' };
	mocks.sstRange.mockReset().mockReturnValue(sstResult);
	mocks.pipelineAll.mockReset().mockReturnValue(pipelineResult);
	served = cachedZoneOneOrders;
	mocks.tradeOrders.mockReset().mockImplementation(() => ordersResult());
});

function renderPage(search: string) {
	return render(
		<QueryClientProvider client={new QueryClient()}>
			<NuqsTestingAdapter searchParams={search}>
				<PipelineClient />
			</NuqsTestingAdapter>
		</QueryClientProvider>,
	);
}

describe('TSP Log page, Zone 1 (default)', () => {
	it('asks sst and the pipeline without a zone key, the orders enabled, and joins the orders', async () => {
		renderPage('');
		await screen.findAllByText('07:10');
		expect(mocks.sstRange.mock.calls.at(-1)?.[1]).toBe('Zone 1');
		const [range, enabled] = mocks.pipelineAll.mock.calls.at(-1) ?? [];
		expect(range).toEqual({ from: '2026-09-06', to: '2026-09-09', limit: 5000 });
		expect('zone' in range).toBe(false);
		expect(enabled).toBe(true);
		expect(mocks.tradeOrders.mock.calls.at(-1)?.[1]).toBe(true);
		// Zone 1 adds no zone key to the orders request (today's request, byte for byte).
		expect('zone' in (mocks.tradeOrders.mock.calls.at(-1)?.[0] ?? {})).toBe(false);
		expect(document.querySelector('[data-slot="mt5-notice-not-traded"]')).toBeNull();
		expect(document.querySelector('[data-slot="zone-context-note"]')).not.toBeNull();
		const info = document.querySelector('h1 + p')?.textContent ?? '';
		expect(info).toContain('trading day 17:00-17:00 ET');
		const row = (await screen.findAllByText('07:10'))[0].closest('tr') as HTMLElement;
		expect(row.querySelector('[data-slot="mt5-symbol"]')?.textContent).toContain('ETHUSD');
	});

	it('never joins or lists a Zone 2 order that came with the answer (second safety)', async () => {
		served = { ...cachedZoneOneOrders, orders: [zoneTwoOrder] } as TradeOrders;
		renderPage('');
		const row = (await screen.findAllByText('07:10'))[0].closest('tr') as HTMLElement;
		expect(row.querySelector('[data-slot="mt5-symbol"]')?.textContent).not.toContain('ETHZ2');
		expect(document.querySelector('[data-slot="mt5-notice-unmatched"]')).toBeNull();
	});
});

describe('TSP Log page, Zone 2', () => {
	it('reads sst and the pipeline of the zone and asks for the orders of Zone 2', async () => {
		served = { ...cachedZoneOneOrders, orders: [zoneTwoOrder] } as TradeOrders;
		renderPage('?zone=Zone%202');
		await screen.findAllByText('07:10');
		expect(mocks.sstRange.mock.calls.at(-1)?.[1]).toBe('Zone 2');
		const [range] = mocks.pipelineAll.mock.calls.at(-1) ?? [];
		expect(range).toEqual({
			from: '2026-09-06',
			to: '2026-09-09',
			limit: 5000,
			zone: 'Zone 2',
		});
		// Zone 2 is traded: the orders request is enabled and carries the zone.
		const [ordersRange, ordersEnabled] = mocks.tradeOrders.mock.calls.at(-1) ?? [];
		expect(ordersEnabled).toBe(true);
		expect(ordersRange).toEqual({ from: '2026-09-07', to: '2026-09-08', zone: 'Zone 2' });
		// The Zone 2 order joins the Zone 2 row (chart + minute + FrA number).
		const row = (await screen.findAllByText('07:10'))[0].closest('tr') as HTMLElement;
		expect(row.querySelector('[data-slot="mt5-symbol"]')?.textContent).toContain('ETHZ2');
		expect(document.querySelector('[data-slot="mt5-notice-not-traded"]')).toBeNull();
		expect(document.querySelector('[data-slot="mt5-notice-unmatched"]')).toBeNull();
		const info = document.querySelector('h1 + p')?.textContent ?? '';
		// D-56: the Zone 2 day ends at 23:00, not 17:00.
		expect(info).toContain('Zone 2 window 23:00 -> 07:00 -> 23:00 ET');
		expect(info).not.toContain('17:00-17:00');
		expect(document.querySelector('[data-slot="zone-one-note"]')).toBeNull();
	});

	it('never reads a cached Zone 1 order (second safety by the zone of the order)', async () => {
		renderPage('?zone=Zone%202');
		const row = (await screen.findAllByText('07:10'))[0].closest('tr') as HTMLElement;
		expect(screen.queryByText('424242')).toBeNull();
		expect(row.querySelector('[data-slot="mt5-symbol"]')?.textContent).toContain('—');
		// The Zone 1 order is not an unmatched Zone 2 order either: it is not this page's.
		expect(document.querySelector('[data-slot="mt5-notice-unmatched"]')).toBeNull();
	});

	it('titles the row with chart, trading day, date + time ET and the zone', async () => {
		renderPage('?zone=Zone%202');
		const row = (await screen.findAllByText('07:10'))[0].closest('tr') as HTMLElement;
		const ref = row.getAttribute('data-ref') ?? row.getAttribute('title') ?? '';
		expect(ref).toContain('aeth');
		expect(ref).toContain('2026-09-08 07:10');
		expect(ref).toContain('ET');
		expect(ref.endsWith(' · Zone 2') || ref.includes(' · Zone 2')).toBe(true);
	});
});

describe('TSP Log page, Zone 3', () => {
	it('asks for the orders of the zone and shows no order of another zone (SHADOW: no demo row yet)', async () => {
		renderPage('?zone=Zone%203');
		await waitFor(() =>
			expect(mocks.pipelineAll.mock.calls.at(-1)?.[0]).toMatchObject({ zone: 'Zone 3' }),
		);
		const [params, enabled] = mocks.tradeOrders.mock.calls.at(-1) ?? [];
		expect(params).toMatchObject({ zone: 'Zone 3' });
		expect(enabled).toBe(true);
		expect(screen.queryByText('424242')).toBeNull();
		expect(document.body.textContent).not.toContain('Not traded in');
	});
});

describe('TSP Log page, a zone the registry does not know', () => {
	it('shows the window-not-configured notice, sends the zone verbatim and never asks for orders', async () => {
		renderPage('?zone=Zone%209');
		// D-56: an unknown zone has no trading day, so no window is cut with the clock of another zone; the rows are counted.
		await waitFor(() =>
			expect(document.querySelector('[data-slot="tsp-outside"]')?.textContent).toMatch(
				/^1 of 1 transactions of this range are outside/,
			),
		);
		expect(mocks.sstRange.mock.calls.at(-1)?.[1]).toBe('Zone 9');
		expect(mocks.pipelineAll.mock.calls.at(-1)?.[0]).toMatchObject({ zone: 'Zone 9' });
		for (const call of mocks.tradeOrders.mock.calls) expect(call[1]).toBe(false);
		const note = document.querySelector('[data-slot="zone-context-note"]');
		expect(note?.getAttribute('data-zone-configured')).toBe('false');
		expect(note?.textContent).toContain('window for this zone is not configured');
		// D70: no MT5 status column, so no state text in the table.
		expect(screen.queryByText('Not traded in Zone 9')).toBeNull();
		expect(document.querySelector('[data-slot="mt5-symbol"]')).toBeNull();
	});
});

describe('TSP Log page, a zone with no trading days', () => {
	it('names the zone in the empty state and in the head line', () => {
		mocks.range = undefined;
		renderPage('?zone=Zone%209');
		expect(screen.getByText('No trading days for Zone 9')).toBeTruthy();
		expect(document.body.textContent).toContain('The sst table holds no rows for Zone 9.');
		expect(document.querySelector('h1 + p')?.textContent ?? '').not.toContain(
			'starts 17:00 ET',
		);
	});

	it('Zone 1 keeps its original empty state text', () => {
		mocks.range = undefined;
		renderPage('');
		expect(screen.getByText('No trading days')).toBeTruthy();
		expect(document.body.textContent).toContain('The sst table holds no rows yet.');
	});
});

describe('the table zone prop', () => {
	it('writes the Prezone / Postzone tag of the zone: 03:00 is Postzone in Zone 1 and Prezone in Zone 2', async () => {
		const tagOf = async (zone?: string) => {
			const data = buildTspLogData(
				{
					peth: [],
					pbtc: [],
					fxeth: [],
					fxbtc: [],
					aeth: [
						{
							id: 'aeth#0',
							cells: {
								time: '2026-09-08 03:00:00',
								MC_id: 'm1',
								EntryType: 'BA(o)',
								AQGTAtype: 'FrA1-nMR AO',
							},
						},
					],
					abtc: [],
				},
				// The chart entered Prezone at 23:30 the evening before, so the 03:00 row is not grey in Zone 2.
				createPrezoneIndex([
					{
						chart: 'aeth',
						timestamp: '2026-09-07T23:30:00+00:00',
						detectionZone: 'PreZone',
					},
				]),
				{ from: '2026-09-08', to: '2026-09-08' },
				[
					{
						id: 1,
						chart: 'aeth',
						timestamp: '2026-09-07T23:30:00+00:00',
						status: '#tSP-1',
						pips: null,
						aqNum: null,
						storyAction: 'story',
					},
				],
				{ zone },
			);
			const view = render(
				<TspTable
					items={flatLogItems(data.rows, 'asc')}
					columns={['time']}
					rowHeight={36}
					label="Transactions"
					onToggleGroup={() => undefined}
					empty={<p>No data</p>}
					mt5={joinMt5Orders(data.rows, { state: 'not-traded', zone: zone ?? 'Zone 1' })}
					zone={zone}
				/>,
			);
			const row = (await screen.findByText('03:00')).closest('tr') as HTMLElement;
			const tag = row.querySelector('td')?.textContent ?? '';
			view.unmount();
			return tag;
		};
		expect(await tagOf()).toContain('Postzone');
		expect(await tagOf('Zone 2')).toContain('Prezone');
	});
});
