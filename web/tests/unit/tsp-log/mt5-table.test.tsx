// @vitest-environment happy-dom
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import {
	emptyText,
	fixtureCells,
	fixtureNoticeText,
	LOAD_ERROR_TEXT,
	Mt5Notices,
	NOT_INSTALLED_TEXT,
} from '@/app/(dashboard)/tsp-log/_components/mt5-notice';
import { TspTable } from '@/app/(dashboard)/tsp-log/_components/tsp-table';
import {
	joinMt5Orders,
	type Mt5Source,
	readySource,
} from '@/app/(dashboard)/tsp-log/_lib/mt5-orders';
import { buildTspLogData, flatLogItems } from '@/app/(dashboard)/tsp-log/_lib/tsp-log-view';
import type { SstPoint } from '@/app/(dashboard)/tsp-log/_lib/tsp-windows';
import { ProblemError } from '@/lib/api/problem';
import { createPrezoneIndex } from '@/lib/prezone-grey';
import { tradeOrderWireSchema } from '@/schemas/trade';
import { toTradeOrder } from '@/services/trade/mappers';
import type { TradeOrder, TradeOrders } from '@/types/trade';

const box = { width: 900, height: 700 };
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

const point = (
	id: number,
	clock: string,
	status: string | null,
	storyAction: string,
): SstPoint => ({
	id,
	chart: 'aeth',
	timestamp: `${clock.replace(' ', 'T')}:00+00:00`,
	status,
	pips: null,
	aqNum: null,
	storyAction,
});
const NONE = { peth: [], pbtc: [], fxeth: [], fxbtc: [], aeth: [], abtc: [] };
const data = buildTspLogData(
	{
		...NONE,
		aeth: [
			{
				id: 'aeth#0',
				cells: {
					time: '2026-12-17 10:08:00',
					MC_id: 'm1',
					EntryType: 'BA(o)',
					AQGTAtype: 'FrA1-nMR AO',
				},
			},
			{
				id: 'aeth#1',
				cells: {
					time: '2026-12-17 10:12:00',
					MC_id: 'm1',
					ExitType: 'SA(o)',
					AQGTAtype: 'FrA1-nMR AC',
				},
			},
		],
	},
	createPrezoneIndex([]),
	{ from: '2026-12-17', to: '2026-12-17' },
	[
		point(1, '2026-12-17 10:00', '#tSP-1', 'story'),
		point(2, '2026-12-17 10:08', null, 'FrA1-nMR AO'),
		point(3, '2026-12-17 10:12', null, 'FrA1-nMR AC'),
		point(4, '2026-12-17 10:30', '#dePrio', 'story'),
	],
);
const smoke: TradeOrder = toTradeOrder(
	tradeOrderWireSchema.parse({
		chart: 'aeth',
		trading_day: '2026-12-17',
		minute_et: '2026-12-17 10:08',
		close_minute_et: '2026-12-17 10:12',
		position_key: 'FrA1-nMR',
		open_idem_key: 'a'.repeat(64),
		close_idem_key: 'b'.repeat(64),
		mode: 'demo',
		inverted: false,
		logged_side: 'buy',
		status: 'filled',
		close_status: 'filled',
		reason: '',
		close_reason: '',
		state: 'closed',
		close_source: 'ledger',
		close_attempts: 1,
		symbol: 'ETHUSD',
		ticket: 1001,
		time_label: '2026.12.17 17:08:08',
		time_utc: '2026-12-17T15:08:08+00:00',
		time_et: '2026-12-17T10:08:08-05:00',
		type: 'buy',
		volume: 0.01,
		price_open: 1477.08,
		sl: 0,
		tp: 0,
		price_close_or_current: 1473.98,
		swap: 0,
		commission: -0.06,
		profit: -0.31,
		fee: 0,
		comment: 'ot:aaaaaaaaaaaa:o',
		close_type: 'sell',
		close_comment: 'ot:bbbbbbbbbbbb:c',
		close_time_label: '2026.12.17 17:12:30',
		close_time_utc: '2026-12-17T15:12:30+00:00',
		close_time_et: '2026-12-17T10:12:30-05:00',
		deal_ticket_open: 5001,
		deal_ticket_close: 5002,
		updated_at_et: '2026-12-17T10:12:31-05:00',
	}),
);

function renderTable(orders: readonly TradeOrder[] | null, source?: Mt5Source) {
	const mt5 = joinMt5Orders(
		data.rows,
		source ?? (orders ? { state: 'ready', orders } : { state: 'unavailable' }),
	);
	return render(
		<TspTable
			items={flatLogItems(data.rows, 'asc')}
			columns={['time', 'MC_id', 'EntryType', 'ExitType', 'AQGTAtype']}
			rowHeight={36}
			label="Transactions"
			onToggleGroup={() => undefined}
			empty={<p>No data</p>}
			mt5={mt5}
		/>,
	);
}

describe('TspTable MT5 column group', () => {
	it('shows the 15 MT5 headers after Broker order, the server time labelled and not UTC', async () => {
		renderTable([smoke]);
		await screen.findByText('10:08');
		const names = screen.getAllByRole('columnheader').map((header) => header.textContent);
		const at = names.indexOf('Broker order');
		expect(names.slice(at + 1, at + 16)).toEqual([
			'MT5 status',
			'Symbol',
			'Ticket',
			'Fill time (ET)',
			'MT5 time (server)',
			'Type',
			'Volume',
			'Price (open)',
			'S/L',
			'T/P',
			'Price (close/current)',
			'Swap',
			'Commission',
			'Profit',
			'Comment',
		]);
		// The visible header strip carries the hint as a tooltip (the accessible header row is a screen-reader copy).
		const strip = document.querySelector('[data-slot="column-strip"]');
		const server = [...(strip?.querySelectorAll('th') ?? [])].find(
			(header) => header.textContent === 'MT5 time (server)',
		);
		expect(server?.getAttribute('title')).toContain('Europe/Athens');
		expect(server?.getAttribute('title')).toContain('Not UTC');
		// The screen-reader header row carries the same hint as its title (the other tables keep none).
		const accessible = screen
			.getAllByRole('columnheader')
			.find(
				(header) => header.textContent === 'MT5 time (server)' && !strip?.contains(header),
			);
		expect(accessible?.getAttribute('title')).toContain('Europe/Athens');
	});

	it('aligns the numeric MT5 columns to the end like the Pips columns', async () => {
		renderTable([smoke]);
		await screen.findByText('10:08');
		const strip = document.querySelector('[data-slot="column-strip"]');
		const header = (name: string) =>
			[...(strip?.querySelectorAll('th') ?? [])].find((entry) => entry.textContent === name);
		for (const name of [
			'Volume',
			'Price (open)',
			'S/L',
			'T/P',
			'Price (close/current)',
			'Swap',
			'Commission',
			'Profit',
		])
			expect(header(name)?.className).toContain('text-right');
		for (const name of ['Symbol', 'Ticket', 'Type', 'Comment'])
			expect(header(name)?.className).not.toContain('text-right');
	});

	it('shows the entry on the AO row and the exit with Profit on the AC row, the derived Broker order untouched', async () => {
		renderTable([smoke]);
		const open = (await screen.findByText('10:08')).closest('tr') as HTMLElement;
		const close = screen.getByText('10:12').closest('tr') as HTMLElement;
		expect(within(open).getByText('Filled')).toBeTruthy();
		expect(within(open).getByText('1001')).toBeTruthy();
		expect(within(open).getByText('2026-12-17 10:08:08 ET')).toBeTruthy();
		const server = within(open).getByText('2026.12.17 17:08:08');
		expect(server.textContent).toContain('broker server time, Europe/Athens, not UTC');
		expect(within(open).getByText('1477.08')).toBeTruthy();
		expect(within(open).queryByText('-0.31')).toBeNull();
		expect(within(close).getByText('-0.31').className).toContain('text-destructive');
		expect(within(close).getByText('1473.98')).toBeTruthy();
		// The derived column still shows its own text.
		expect(open.querySelector('[data-slot="tsp-broker"]')?.textContent).toContain('BUY');
	});

	it('says No MT5 order for an effective record the ledger does not hold (empty ledger)', async () => {
		renderTable([]);
		const open = (await screen.findByText('10:08')).closest('tr') as HTMLElement;
		expect(within(open).getByText('No MT5 order')).toBeTruthy();
		expect(open.querySelector('[data-slot="mt5-ticket"]')?.textContent).toContain('—');
	});

	it('says Not loaded (truncated) for a row the cut list may lack, with its tooltip, never No MT5 order', async () => {
		// The list holds only an order at 09:00: both order rows (10:08, 10:12) lie after the cut.
		const early = { ...smoke, minuteEt: '2026-12-17 09:00', closeMinuteEt: '2026-12-17 09:05' };
		renderTable(null, readySource([early], true));
		const open = (await screen.findByText('10:08')).closest('tr') as HTMLElement;
		const status = open.querySelector('[data-slot="mt5-status"]') as HTMLElement;
		expect(status.textContent).toBe('Not loaded (truncated)');
		expect(status.getAttribute('title')).toBe(
			'The list was cut at the row limit; narrow the date range',
		);
		expect(within(open).queryByText('No MT5 order')).toBeNull();
	});

	it('shows a dash with a screen-reader text on the other rows of one order, the values on the first only', async () => {
		const at = data.rows.findIndex((row) => row.id === 'aeth#0');
		const twin = { ...data.rows[at], id: 'twin#0' } as (typeof data.rows)[number];
		const rows = [...data.rows.slice(0, at + 1), twin, ...data.rows.slice(at + 1)];
		const mt5 = joinMt5Orders(rows, { state: 'ready', orders: [smoke] });
		const items = flatLogItems(rows, 'asc').filter((item) => item.type === 'row');
		render(
			<TspTable
				items={items}
				columns={['time', 'MC_id']}
				rowHeight={36}
				label="Transactions"
				onToggleGroup={() => undefined}
				empty={<p>No data</p>}
				mt5={mt5}
			/>,
		);
		await screen.findAllByText('10:08');
		const statuses = [...document.querySelectorAll('[data-slot="mt5-status"][data-kind]')];
		expect(statuses.filter((node) => node.getAttribute('data-kind') === 'filled')).toHaveLength(
			2,
		);
		const second = statuses.find((node) => node.getAttribute('data-kind') === 'see_first');
		expect(second?.textContent).toContain('See the first row of this order');
		expect(second?.querySelector('.sr-only')).not.toBeNull();
		expect(screen.getAllByText('1477.08')).toHaveLength(1);
	});

	it('says Not requested (not Unavailable) for a range that was never asked for', async () => {
		renderTable(null, { state: 'too-long' });
		const open = (await screen.findByText('10:08')).closest('tr') as HTMLElement;
		expect(within(open).getByText('Not requested')).toBeTruthy();
		expect(within(open).queryByText('Unavailable')).toBeNull();
		expect(open.querySelector('[data-slot="mt5-status"]')?.getAttribute('title')).toContain(
			'not requested',
		);
	});

	it('says Unavailable when the query failed, the other cells stay', async () => {
		renderTable(null);
		const open = (await screen.findByText('10:08')).closest('tr') as HTMLElement;
		expect(within(open).getByText('Unavailable')).toBeTruthy();
		expect(open.querySelector('[data-slot="tsp-broker"]')).not.toBeNull();
	});
});

const emptyOrders: TradeOrders = {
	range: { from: '2026-12-17', to: '2026-12-17' },
	orders: [],
	truncated: false,
	switch: {
		kill: true,
		armed: false,
		changedAtEt: '2026-12-16T21:00:00-05:00',
	},
	asOfEt: '2026-12-17T18:30:00-05:00',
};
const ok = (value: TradeOrders) => ({ data: value, error: null, isError: false, isPending: false });

describe('Mt5Notices', () => {
	it('names an empty range and the order switch (kill engaged, auto execution off)', () => {
		render(
			<Mt5Notices
				query={ok(emptyOrders)}
				tooLong={false}
				unmatched={[]}
				onRetry={() => undefined}
			/>,
		);
		const text = screen.getByText(/MT5 orders: none in this range/).textContent ?? '';
		expect(text).toBe(emptyText(emptyOrders));
		expect(text).toContain('from 2026-12-17 to 2026-12-17');
		expect(text).toContain(
			'Order switch: kill engaged, auto execution off (changed 2026-12-16 21:00:00 ET)',
		);
	});

	it('says the order switch state is not recorded when the view holds none', () => {
		render(
			<Mt5Notices
				query={ok({ ...emptyOrders, switch: null })}
				tooLong={false}
				unmatched={[]}
				onRetry={() => undefined}
			/>,
		);
		expect(screen.getByText(/The order switch state is not recorded/)).toBeTruthy();
	});

	it('says the ledger is not installed on a 503 and offers a retry on another error', () => {
		const query = (status: number) => ({
			data: undefined,
			error: new ProblemError({ status }),
			isError: true,
			isPending: false,
		});
		const { rerender } = render(
			<Mt5Notices
				query={query(503)}
				tooLong={false}
				unmatched={[]}
				onRetry={() => undefined}
			/>,
		);
		expect(screen.getByText(NOT_INSTALLED_TEXT)).toBeTruthy();
		expect(screen.queryByRole('button')).toBeNull();
		rerender(
			<Mt5Notices
				query={query(500)}
				tooLong={false}
				unmatched={[]}
				onRetry={() => undefined}
			/>,
		);
		expect(screen.getByText(LOAD_ERROR_TEXT)).toBeTruthy();
		expect(screen.getByRole('button', { name: /Retry MT5 orders/ })).toBeTruthy();
	});

	it('keeps the notices of the data in use next to the error of a failed refetch (W5)', () => {
		render(
			<Mt5Notices
				query={{
					data: { ...emptyOrders, orders: [smoke], truncated: true },
					error: new ProblemError({ status: 500 }),
					isError: true,
					isPending: false,
				}}
				tooLong={false}
				unmatched={[smoke]}
				onRetry={() => undefined}
			/>,
		);
		expect(screen.getByText(LOAD_ERROR_TEXT)).toBeTruthy();
		expect(screen.getByText(/Showing the first 1 MT5 orders of this range/)).toBeTruthy();
		expect(screen.getByText(/1 MT5 order of this range match no TSP Log row/)).toBeTruthy();
	});

	it('lists watch-fixture test orders in their own notice, apart from the unmatched warning', () => {
		const fixture: TradeOrder = { ...smoke, chart: 'fxeth', positionKey: 'FrA90539' };
		const { container } = render(
			<Mt5Notices
				query={ok({ ...emptyOrders, orders: [smoke, fixture] })}
				tooLong={false}
				unmatched={[smoke]}
				fixtures={[fixture]}
				onRetry={() => undefined}
			/>,
		);
		const info = container.querySelector('[data-slot="mt5-notice-fixtures"]');
		const warn = container.querySelector('[data-slot="mt5-notice-unmatched"]');
		expect(info?.textContent).toContain(fixtureNoticeText(1));
		expect(info?.textContent).toContain('FrA90539');
		expect(info?.textContent).not.toContain(smoke.positionKey ?? 'no-such-key');
		const cells = [...(info?.querySelectorAll('tbody td') ?? [])].map((td) => td.textContent);
		expect(cells).toEqual([...fixtureCells(fixture)]);
		expect(info?.querySelectorAll('thead th').length).toBe(10);
		expect(cells).toContain(fixture.tradingDay);
		expect(warn?.textContent).toContain('1 MT5 order of this range match no TSP Log row');
		expect(warn?.textContent).not.toContain('FrA90539');
	});

	it('shows the fixture notice and no unmatched warning when only fixture orders exist', () => {
		const fixture: TradeOrder = { ...smoke, positionKey: 'FrA90539' };
		const { container } = render(
			<Mt5Notices
				query={ok({ ...emptyOrders, orders: [fixture] })}
				tooLong={false}
				unmatched={[]}
				fixtures={[fixture]}
				onRetry={() => undefined}
			/>,
		);
		expect(container.querySelector('[data-slot="mt5-notice-unmatched"]')).toBeNull();
		expect(container.querySelector('[data-slot="mt5-notice-fixtures"]')).not.toBeNull();
		expect(container.querySelector('[data-slot="mt5-notice-fixtures"]')?.textContent).toContain(
			fixtureNoticeText(1),
		);
	});

	it('names the range the user asked for, not the extended request window', () => {
		const requested: TradeOrders = {
			...emptyOrders,
			range: { from: '2026-12-16', to: '2026-12-17' },
		};
		render(
			<Mt5Notices
				query={ok(requested)}
				tooLong={false}
				unmatched={[]}
				range={{ start: '2026-12-17', end: '2026-12-17' }}
				onRetry={() => undefined}
			/>,
		);
		expect(screen.getByText(/MT5 orders: none in this range/).textContent).toContain(
			'from 2026-12-17 to 2026-12-17',
		);
	});

	it('counts and lists truncated and unmatched ledger rows', () => {
		render(
			<Mt5Notices
				query={ok({ ...emptyOrders, orders: [smoke], truncated: true })}
				tooLong={false}
				unmatched={[smoke]}
				onRetry={() => undefined}
			/>,
		);
		expect(screen.getByText(/Showing the first 1 MT5 orders of this range/)).toBeTruthy();
		expect(screen.getByText(/1 MT5 order of this range match no TSP Log row/)).toBeTruthy();
		expect(
			screen.getByText(/aeth · 2026-12-17 · 2026-12-17 10:08 ET · FrA1-nMR · closed/),
		).toBeTruthy();
	});
});
