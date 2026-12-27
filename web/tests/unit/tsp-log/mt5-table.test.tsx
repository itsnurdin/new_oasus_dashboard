// @vitest-environment happy-dom
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import {
	LOAD_ERROR_TEXT,
	Mt5Notices,
	NOT_INSTALLED_TEXT,
} from '@/app/(dashboard)/tsp-log/_components/mt5-notice';
import { TspTable } from '@/app/(dashboard)/tsp-log/_components/tsp-table';
import {
	joinMt5Orders,
	type Mt5Source,
	mt5StatusTitle,
	mt5Text,
	readySource,
} from '@/app/(dashboard)/tsp-log/_lib/mt5-orders';
import { buildTspLogData, flatLogItems } from '@/app/(dashboard)/tsp-log/_lib/tsp-log-view';
import type { SstPoint } from '@/app/(dashboard)/tsp-log/_lib/tsp-windows';
import { ProblemError } from '@/lib/api/problem';
import { TSP_LOG_MT5_STATUS_KEY } from '@/lib/pipeline-columns';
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
		lot_unit: 1,
		margin: 25.31,
		equity: 4963.5,
		margin_pct_equity: 0.51,
		equity_close: 4962.88,
		account_margin_open: 25.31,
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
	it('shows the 14 MT5 headers after Broker order (no Ticket, MT5 status, S/L, Swap, D70), the server time labelled and not UTC', async () => {
		renderTable([smoke]);
		await screen.findByText('10:08');
		const names = screen.getAllByRole('columnheader').map((header) => header.textContent);
		const at = names.indexOf('Broker order');
		expect(names.slice(at + 1, at + 15)).toEqual([
			'Symbol',
			'Fill time (ET)',
			'MT5 time (server)',
			'Type',
			'Volume',
			'Lot size unit',
			'Price (open)',
			'T/P',
			'Price (close/current)',
			'Commission',
			'Profit',
			'Margin',
			'Total equity',
			'Comment',
		]);
		for (const removed of ['Ticket', 'MT5 status', 'S/L', 'Swap', 'Broker pips'])
			expect(names).not.toContain(removed);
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
			'T/P',
			'Price (close/current)',
			'Lot size unit',
			'Commission',
			'Profit',
			'Margin',
			'Total equity',
		])
			expect(header(name)?.className).toContain('text-right');
		for (const name of ['Symbol', 'Type', 'Comment'])
			expect(header(name)?.className).not.toContain('text-right');
	});

	it('shows the entry on the AO row and the exit with Profit on the AC row, the derived Broker order untouched', async () => {
		renderTable([smoke]);
		const open = (await screen.findByText('10:08')).closest('tr') as HTMLElement;
		const close = screen.getByText('10:12').closest('tr') as HTMLElement;
		expect(within(open).getByText('ETHUSD')).toBeTruthy();
		// D70: the ticket is no column any more.
		expect(within(open).queryByText('1001')).toBeNull();
		expect(within(open).getByText('2026-12-17 10:08:08 ET')).toBeTruthy();
		const server = within(open).getByText('2026.12.17 17:08:08');
		expect(server.textContent).toContain('broker server time, Europe/Athens, not UTC');
		expect(within(open).getByText('1477.08')).toBeTruthy();
		expect(within(open).queryByText('-0.31')).toBeNull();
		expect(within(close).getByText('-0.31').className).toContain('text-destructive');
		expect(within(close).getByText('1473.98')).toBeTruthy();
		// D71: the broker snapshot fills the three columns. Open row: starting equity; close row: equity at the end.
		const slot = (row: HTMLElement, name: string) =>
			row.querySelector(`[data-slot="${name}"]`) as HTMLElement;
		expect(slot(open, 'mt5-lot-unit').textContent).toBe('1');
		expect(slot(close, 'mt5-lot-unit').textContent).toBe('1');
		expect(slot(open, 'mt5-margin').textContent).toBe('25.31 (0.51%)');
		expect(slot(open, 'mt5-equity').textContent).toBe('4963.50');
		expect(slot(open, 'mt5-equity').getAttribute('title')).toBe(
			'Total equity: starting equity at the beginning of the trade',
		);
		expect(slot(close, 'mt5-equity').textContent).toBe('4962.88');
		expect(slot(close, 'mt5-equity').getAttribute('title')).toBe(
			'Total equity: equity at the end of the trade',
		);
		// A closed position holds no margin: a dash with a note, never 0.
		expect(slot(close, 'mt5-margin').textContent).toContain('—');
		expect(slot(close, 'mt5-margin').querySelector('.sr-only')?.textContent).toContain(
			'no margin',
		);
		// The derived column still shows its own text.
		expect(open.querySelector('[data-slot="tsp-broker"]')?.textContent).toContain('BUY');
	});

	// D70: the MT5 status column is gone, so the state text is no longer rendered in the table; the cell model still
	// holds it (mt5Text), and the table shows dashes for every MT5 value of such a row.
	it('an effective record the ledger does not hold (empty ledger) is state No MT5 order in the model and a dash in every MT5 cell', async () => {
		renderTable([]);
		const open = (await screen.findByText('10:08')).closest('tr') as HTMLElement;
		const cell = joinMt5Orders(data.rows, { state: 'ready', orders: [] }).cellOf('aeth#0');
		expect(cell.kind).toBe('none');
		expect(mt5Text(cell, TSP_LOG_MT5_STATUS_KEY)).toBe('No MT5 order');
		expect(within(open).queryByText('No MT5 order')).toBeNull();
		expect(open.querySelector('[data-slot="mt5-symbol"]')?.textContent).toContain('—');
		expect(open.querySelector('[data-slot="mt5-lot-unit"]')?.textContent).toContain('—');
	});

	it('shows the margin alone when the percent is unknown and a dash for an unknown snapshot, never 0 (D71)', async () => {
		const { unmount } = renderTable([{ ...smoke, marginPctEquity: null }]);
		const open = (await screen.findByText('10:08')).closest('tr') as HTMLElement;
		expect(open.querySelector('[data-slot="mt5-margin"]')?.textContent).toBe('25.31');
		unmount();
		renderTable([
			{
				...smoke,
				lotUnit: null,
				margin: null,
				marginPctEquity: null,
				equity: null,
				equityClose: null,
			},
		]);
		const bare = (await screen.findByText('10:08')).closest('tr') as HTMLElement;
		const close = screen.getByText('10:12').closest('tr') as HTMLElement;
		for (const row of [bare, close])
			for (const slot of ['mt5-lot-unit', 'mt5-margin', 'mt5-equity']) {
				const cell = row.querySelector(`[data-slot="${slot}"]`);
				expect(cell?.textContent).toContain('—');
				expect(cell?.textContent).not.toMatch(/^0/);
			}
	});

	it('a row the cut list may lack is state Not loaded (truncated) with its tooltip in the model, never No MT5 order; the table shows dashes', async () => {
		// The list holds only an order at 09:00: both order rows (10:08, 10:12) lie after the cut.
		const early = { ...smoke, minuteEt: '2026-12-17 09:00', closeMinuteEt: '2026-12-17 09:05' };
		renderTable(null, readySource([early], true));
		const open = (await screen.findByText('10:08')).closest('tr') as HTMLElement;
		const cell = joinMt5Orders(data.rows, readySource([early], true)).cellOf('aeth#0');
		expect(cell.kind).toBe('truncated');
		expect(mt5Text(cell, TSP_LOG_MT5_STATUS_KEY)).toBe('Not loaded (truncated)');
		expect(mt5StatusTitle(cell)).toBe(
			'The list was cut at the row limit; narrow the date range',
		);
		expect(within(open).queryByText('Not loaded (truncated)')).toBeNull();
		expect(open.querySelector('[data-slot="mt5-symbol"]')?.textContent).toContain('—');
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
		// D70: no MT5 status column; the carrier shows the values, the other row of the order shows a dash with a note.
		const first = (await screen.findAllByText('10:08'))[0]?.closest('tr') as HTMLElement;
		const second = (await screen.findAllByText('10:08'))[1]?.closest('tr') as HTMLElement;
		expect(mt5.cellOf('aeth#0').kind).toBe('filled');
		expect(mt5.cellOf('twin#0').kind).toBe('see_first');
		expect(within(first).getByText('ETHUSD')).toBeTruthy();
		expect(within(second).queryByText('ETHUSD')).toBeNull();
		const dash = second.querySelector('[data-slot="mt5-symbol"]');
		expect(dash?.textContent).toContain('—');
		expect(dash?.querySelector('.sr-only')).not.toBeNull();
		expect(screen.getAllByText('1477.08')).toHaveLength(1);
	});

	it('a range that was never asked for is state Not requested (not Unavailable) in the model; the table shows dashes, no state text (D70)', async () => {
		renderTable(null, { state: 'too-long' });
		const open = (await screen.findByText('10:08')).closest('tr') as HTMLElement;
		const cell = joinMt5Orders(data.rows, { state: 'too-long' }).cellOf('aeth#0');
		expect(cell.kind).toBe('too-long');
		expect(mt5Text(cell, TSP_LOG_MT5_STATUS_KEY)).toBe('Not requested');
		expect(mt5StatusTitle(cell)).toContain('not requested');
		expect(within(open).queryByText('Not requested')).toBeNull();
		expect(within(open).queryByText('Unavailable')).toBeNull();
		expect(open.querySelector('[data-slot="mt5-symbol"]')?.textContent).toContain('—');
	});

	it('a failed query is state Unavailable in the model, the other cells stay', async () => {
		renderTable(null);
		const open = (await screen.findByText('10:08')).closest('tr') as HTMLElement;
		const cell = joinMt5Orders(data.rows, { state: 'unavailable' }).cellOf('aeth#0');
		expect(cell.kind).toBe('unavailable');
		expect(mt5Text(cell, TSP_LOG_MT5_STATUS_KEY)).toBe('Unavailable');
		expect(within(open).queryByText('Unavailable')).toBeNull();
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
	it('shows price and profit of a broker close that no row claims at all', () => {
		const gone: TradeOrder = {
			...smoke,
			chart: 'peth',
			tradingDay: '2026-12-26',
			minuteEt: '2026-12-26 16:40',
			closeTimeEt: '2026-12-27T05:02:11-05:00',
			positionKey: 'FrA1',
			state: 'closed',
			closeReason: 'broker_close',
			priceCloseOrCurrent: 1618.5,
			profit: -348,
		};
		const { container } = render(
			<Mt5Notices
				query={ok({ ...emptyOrders, orders: [gone] })}
				tooLong={false}
				unmatched={[gone]}
				brokerExits={[]}
				onRetry={() => undefined}
			/>,
		);
		expect(
			container.querySelector('[data-slot="mt5-notice-unmatched"]')?.textContent,
		).toContain('closed at the broker 2026-12-27 05:02:11 ET · price 1618.50 · profit -348.00');
	});

	it('lists a position the broker closed that no close row shows yet, with its price and profit', () => {
		const gone: TradeOrder = {
			...smoke,
			chart: 'peth',
			tradingDay: '2026-12-27',
			minuteEt: '2026-12-27 04:31',
			closeMinuteEt: '2026-12-27 05:02',
			closeTimeEt: '2026-12-27T05:02:11-05:00',
			positionKey: 'FrA1',
			priceCloseOrCurrent: 1618.5,
			profit: -348,
		};
		const { container } = render(
			<Mt5Notices
				query={ok({ ...emptyOrders, orders: [gone] })}
				tooLong={false}
				unmatched={[]}
				brokerExits={[gone]}
				onRetry={() => undefined}
			/>,
		);
		const notice = container.querySelector('[data-slot="mt5-notice-broker-exit"]');
		expect(notice?.textContent).toContain('1 MT5 position');
		expect(notice?.textContent).toContain(
			'peth · 2026-12-27 · FrA1 · opened 2026-12-27 04:31 ET · closed 2026-12-27 05:02:11 ET · price 1618.50 · profit -348.00',
		);
		expect(container.querySelector('[data-slot="mt5-notice-unmatched"]')).toBeNull();
	});

	it('shows no notice for an empty range: every order row already says No MT5 order (D68)', () => {
		const { container } = render(
			<Mt5Notices
				query={ok(emptyOrders)}
				tooLong={false}
				unmatched={[]}
				brokerExits={[]}
				onRetry={() => undefined}
			/>,
		);
		expect(container.querySelector('[data-slot^="mt5-notice"]')).toBeNull();
		expect(container.textContent).toBe('');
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
				brokerExits={[]}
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
				brokerExits={[]}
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
				brokerExits={[]}
				onRetry={() => undefined}
			/>,
		);
		expect(screen.getByText(LOAD_ERROR_TEXT)).toBeTruthy();
		expect(screen.getByText(/Showing the first 1 MT5 orders of this range/)).toBeTruthy();
		expect(screen.getByText(/1 MT5 order of this range match no TSP Log row/)).toBeTruthy();
	});

	it('shows nothing for watch-fixture test orders: no notice, no table, no unmatched warning', () => {
		const fixture: TradeOrder = { ...smoke, chart: 'fxeth', positionKey: 'FrA90539' };
		const { container } = render(
			<Mt5Notices
				query={ok({ ...emptyOrders, orders: [fixture] })}
				tooLong={false}
				unmatched={[]}
				brokerExits={[]}
				onRetry={() => undefined}
			/>,
		);
		expect(container.textContent).not.toContain('FrA90539');
		expect(container.querySelector('[data-slot="mt5-notice-fixtures"]')).toBeNull();
		expect(container.querySelector('[data-slot="mt5-fixture-table"]')).toBeNull();
		expect(container.querySelector('[data-slot="mt5-notice-unmatched"]')).toBeNull();
	});

	it('counts and lists truncated and unmatched ledger rows', () => {
		render(
			<Mt5Notices
				query={ok({ ...emptyOrders, orders: [smoke], truncated: true })}
				tooLong={false}
				unmatched={[smoke]}
				brokerExits={[]}
				onRetry={() => undefined}
			/>,
		);
		expect(screen.getByText(/Showing the first 1 MT5 orders of this range/)).toBeTruthy();
		expect(screen.getByText(/1 MT5 order of this range match no TSP Log row/)).toBeTruthy();
		expect(
			screen.getByText(/aeth · 2026-12-17 · 2026-12-17 10:08 ET · FrA1-nMR · closed/),
		).toBeTruthy();
		// D-56: an order whose Set Story row is gone after a regeneration stays listed and says so.
		expect(screen.getByText(/FrA1-nMR · closed · no matching row$/)).toBeTruthy();
		expect(screen.getByText(/or a Set Story row that no longer exists/)).toBeTruthy();
	});
});
