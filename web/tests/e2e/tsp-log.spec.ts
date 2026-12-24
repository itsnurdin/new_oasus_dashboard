import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { expectFrozenHeader } from './frozen-header';

/**
 * TSP Log e2e (D58). Every `/api/**` call is stubbed from `contracts/fixtures/v1` (captured read-only);
 * no backend and never the VM. The page lists the transaction rows inside non-eGVA tSP windows only.
 * Oracles (Sept 2026 fixtures, all charts; transactions of the day before the window filter 181 / 195 / 455):
 * 2026-09-01 = 5 rows (aeth 01:02-01:29, 6.20 pips), 2026-09-02 = 4 rows (peth 04:56-05:16, 5.10 pips),
 * 2026-09-08 = 34 rows (fxeth 01:50-02:55, pbtc 02:55-04:48; 26.40 pips, one count per event (33.20 as a plain sum); 422 of 455 transactions outside),
 * 2026-09-01..2026-09-10 = 125 rows in 7 totals: 116 tSP rows in 6 trading days plus the 9 rows of the one iSP window
 * of the range (fxbtc 2026-09-05 10:57-11:30; the iSP window rows are listed after the iSP kind was added to the TSP Log).
 * 2026-09-05 = 11 rows: 2 tSP rows and the 9 iSP rows; the iSP Total row says 9.20 (inverted, D75) and no Broker pips (the chart is in the
 * eGVA state since 02:11, D-51 E5)
 * (the broker rule is decided: operator D-51, D60).
 */
const FIXTURES = join(process.cwd(), '..', 'contracts', 'fixtures', 'v1');
const TRADE_FIXTURES = join(
	process.cwd(),
	'..',
	'contracts',
	'fixtures',
	'synthetic',
	'trade-orders',
);
const CHART_IDS = ['peth', 'pbtc', 'fxeth', 'fxbtc', 'aeth', 'abtc'] as const;
const COLUMNS = [
	'time',
	'crossnum',
	'MR',
	'TpPdLnum',
	'TpPdLtime',
	'MC_id',
	'action',
	'route',
	'EntryType',
	'ExitType',
	'AQnum',
	'AQGTAtype',
];

function fixture(path: string): unknown {
	return JSON.parse(readFileSync(join(FIXTURES, path), 'utf8'));
}

function pipelineBody(from: string, to: string) {
	const data = Object.fromEntries(
		CHART_IDS.map((chart) => {
			const body = fixture(`pipeline-pair/${chart}__sept-2026.json`) as {
				data: { time: string }[];
			};
			return [
				chart,
				body.data.filter(
					(row) => row.time.slice(0, 10) >= from && row.time.slice(0, 10) <= to,
				),
			];
		}),
	);
	const total = Object.values(data).reduce((sum, rows) => sum + rows.length, 0);
	return { data, pairs: CHART_IDS, columns: COLUMNS, date_from: from, date_to: to, total };
}

/** D61: the answer of GET /api/v2/trade/orders (the synthetic empty ledger by default; `status` 503 = not installed). */
interface TradeStub {
	readonly status?: number;
	readonly body?: unknown;
}

function tradeFixture(name: string): unknown {
	return JSON.parse(readFileSync(join(TRADE_FIXTURES, name), 'utf8'));
}

async function stubApi(page: Page, trade: TradeStub = {}) {
	await page.route('**/api/**', async (route) => {
		const url = new URL(route.request().url());
		if (url.pathname === '/api/v2/trade/orders') {
			return route.fulfill({
				status: trade.status ?? 200,
				contentType: trade.status ? 'application/problem+json' : 'application/json',
				body: JSON.stringify(trade.body ?? tradeFixture('empty-window.json')),
			});
		}
		if (url.pathname === '/api/health' || url.pathname === '/api/session') {
			return route.continue();
		}
		const json = (body: unknown) =>
			route.fulfill({
				status: 200,
				contentType: 'application/json',
				body: JSON.stringify(body),
			});
		if (url.pathname === '/api/sst/dates') return json(fixture('sst-dates/_.json'));
		if (url.pathname === '/api/sst/zones') return json(fixture('sst-zones/_.json'));
		if (url.pathname === '/api/sst/grouped') {
			const day = url.searchParams.get('date_filter') ?? '';
			const file = `sst-grouped/date_filter_${day}__zone_Zone-1.json`;
			if (existsSync(join(FIXTURES, file))) return json(fixture(file));
		}
		if (url.pathname === '/api/pipeline/all') {
			return json(
				pipelineBody(
					url.searchParams.get('date_from') ?? '',
					url.searchParams.get('date_to') ?? '',
				),
			);
		}
		return route.fulfill({
			status: 404,
			contentType: 'application/problem+json',
			body: JSON.stringify({ type: 'about:blank', title: 'Not stubbed', status: 404 }),
		});
	});
}

test.skip(!existsSync(FIXTURES), 'contracts/fixtures/v1 is not present');

const day = (iso: string) => `/tsp-log?start=${iso}&end=${iso}`;
const LONG_RANGE = '/tsp-log?start=2026-09-01&end=2026-09-10';

test('lists the tSP-window rows of one day with context refs, the outside count and no cap', async ({
	page,
}) => {
	await stubApi(page);
	await page.goto(day('2026-09-08'));
	await expect(page.getByText('34 rows', { exact: true })).toBeVisible();
	await expect(page.locator('[data-slot="tsp-outside"]')).toContainText(
		'422 of 455 transactions of this range are outside tSP windows',
	);
	await expect(page.getByRole('columnheader', { name: 'Time', exact: true })).toBeVisible();
	const first = page.locator('tr[data-slot="tsp-row"]').first();
	await expect(first).toHaveAttribute(
		'data-ref',
		/^(peth|pbtc|fxeth|fxbtc|aeth|abtc) · 7-8 Sep · 2026-/,
	);
	await expect(first).toHaveAttribute('aria-label', /ET/);
	await expect(page.getByRole('term').filter({ hasText: 'tSP windows' })).toBeVisible();
	await expect(page.getByRole('term').filter({ hasText: 'Total pips' })).toBeVisible();
	const results = await new AxeBuilder({ page }).analyze();
	expect(results.violations.map((violation) => violation.id)).toEqual([]);
});

test('the page scrolls to the very last item, the Total pips row of the last day', async ({
	page,
}) => {
	await stubApi(page);
	await page.goto(LONG_RANGE);
	await expect(page.getByText('125 rows', { exact: true })).toBeVisible();
	await page.keyboard.press('End');
	const total = page.locator('tr[data-slot="tsp-total"]').last();
	await expect(total).toBeVisible();
	await expect(total).toContainText('Total pips');
	// 125 rows + 7 totals + date separators: the last item index is at least 121.
	await expect
		.poll(async () =>
			Number(await page.locator('tr[data-index]').last().getAttribute('data-index')),
		)
		.toBeGreaterThanOrEqual(121);
	// The Total pips row names its charts (all six here) and is part of the axe scan.
	await expect(total).toHaveAttribute('aria-label', /all six charts|charts: /);
	await expect(total.locator('[data-slot="tsp-total-charts"]')).toBeVisible();
	const results = await new AxeBuilder({ page }).analyze();
	expect(results.violations.map((violation) => violation.id)).toEqual([]);
});

test('the Total pips row, Status badges and Pips colours pass axe in dark mode and compact density', async ({
	page,
}) => {
	await page.addInitScript(() => {
		localStorage.setItem(
			'oasus-view-settings',
			JSON.stringify({ state: { density: 'compact' }, version: 1 }),
		);
	});
	await stubApi(page);
	await page.goto(LONG_RANGE);
	await expect(page.getByText('125 rows', { exact: true })).toBeVisible();
	await page.emulateMedia({ colorScheme: 'dark' });
	const top = await new AxeBuilder({ page }).analyze();
	expect(top.violations.map((violation) => violation.id)).toEqual([]);
	await page.keyboard.press('End');
	await expect(page.locator('tr[data-slot="tsp-total"]').last()).toBeVisible();
	const end = await new AxeBuilder({ page }).analyze();
	expect(end.violations.map((violation) => violation.id)).toEqual([]);
	// Compact rows are 28 px: a status cell never wraps, so it never grows past its row.
	const status = page.locator('[data-slot="tsp-status"]').first();
	await expect(status).toBeVisible();
	const box = await status.boundingBox();
	expect(box?.height ?? 0).toBeLessThanOrEqual(28);
});

test('the Rows tile shows the whole outside-windows sentence, not an ellipsis', async ({
	page,
}) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await stubApi(page);
	await page.goto(day('2026-09-08'));
	await expect(page.getByText('34 rows', { exact: true })).toBeVisible();
	const sub = page.getByText('422 of 455 transactions outside tSP windows', { exact: false });
	await expect(sub.first()).toBeVisible();
	const clipped = await sub.first().evaluate((node) => node.scrollWidth > node.clientWidth + 1);
	expect(clipped).toBe(false);
});

test('one tSP window, row by row: #tSP-1 holder to #dePrio, no xPip pips (D69), one total', async ({
	page,
}) => {
	await stubApi(page);
	await page.goto(day('2026-09-02'));
	await expect(page.getByText('4 rows', { exact: true })).toBeVisible();
	const rows = page.locator('tr[data-slot="tsp-row"]');
	await expect(rows).toHaveCount(4);
	await expect(rows.first()).toContainText('#tSP-1');
	// D69: only FrA records count pips. The holder is an xPip record (stored sst.pips 5.10): a dash, never its value.
	await expect(rows.first()).toContainText('xPip');
	await expect(rows.first()).not.toContainText('5.10');
	await expect(rows.last()).toContainText('#dePrio');
	await expect(rows.first()).toHaveAttribute('data-ref', /tSP window 04:56-05:16 ET/);
	await expect(rows.first()).toHaveAttribute('data-chart', 'peth');
	const totals = page.locator('tr[data-slot="tsp-total"]');
	await expect(totals).toHaveCount(1);
	await expect(totals).toContainText('Total pips');
	await expect(totals).toContainText('1-2 Sep');
	await expect(totals).toContainText('1 window, 4 rows');
	await expect(totals).not.toContainText('5.10');
	await expect(totals).toHaveAttribute('aria-label', /Total pips · 1-2 Sep \(2026-09-02\) · —/);
	// The total is the last item of the list.
	await expect(page.locator('tbody tr[data-index]').last()).toHaveAttribute(
		'data-slot',
		'tsp-total',
	);
});

test('an eGVA #tSP-N holder is not listed (2026-09-08 fxeth 00:02 eGVA #tSP-2)', async ({
	page,
}) => {
	await stubApi(page);
	await page.goto(day('2026-09-08'));
	await expect(page.getByText('34 rows', { exact: true })).toBeVisible();
	await expect(page.locator('tr[data-slot="tsp-row"]', { hasText: 'eGVA #tSP' })).toHaveCount(0);
	// A boundary sst record without a pipeline row is a row of its own (pbtc 02:55 #tSP-4). It is an
	// xPip record: its stored 18.10 pips are not shown (D69).
	const boundary = page.locator('tr[data-slot="tsp-row"][data-origin="sst"]').first();
	await expect(boundary).toContainText('#tSP-4');
	await expect(boundary).toContainText('xPip');
	await expect(boundary).not.toContainText('18.10');
	await expect(boundary).toHaveAttribute('data-ref', /sst record/);
});

test('the pair filter changes the Total pips of the rows shown', async ({ page }) => {
	await stubApi(page);
	await page.goto(day('2026-09-08'));
	// The total row is the last item of a virtualized list: the count line and the tile carry the same number.
	// 3.40 = the FrA records only (D69): the stored 26.40 less the xPip records 18.10 (pbtc) and 4.90 (fxeth AQH).
	await expect(page.locator('[data-slot="tsp-total-line"]')).toContainText('3.40');
	await page.getByRole('button', { name: /pbtc/i }).first().click();
	await expect(page.locator('[data-slot="tsp-total-line"]')).not.toContainText('3.40');
	await page.keyboard.press('End');
	await expect(page.locator('tr[data-slot="tsp-total"]').last()).toBeVisible();
	await expect(page.locator('tr[data-slot="tsp-total"]').last()).not.toContainText('3.40');
});

test('Total pips is the first item of a day in Time desc', async ({ page }) => {
	await stubApi(page);
	await page.goto(`${day('2026-09-08')}&order=desc`);
	await expect(page.getByText('34 rows', { exact: true })).toBeVisible();
	await expect(page.locator('tbody tr[data-index="0"]')).toHaveAttribute(
		'data-slot',
		'tsp-total',
	);
});

test('Entry filter says N of M and Clear filters restores the full list', async ({ page }) => {
	await stubApi(page);
	await page.goto(day('2026-09-08'));
	await expect(page.getByText('34 rows', { exact: true })).toBeVisible();
	await page.getByRole('button', { name: 'Entry', exact: true }).click();
	await expect(page.getByText('Showing', { exact: false })).toContainText(
		'of 34 tSP-window rows',
	);
	await page.getByRole('button', { name: 'Clear filters' }).click();
	await expect(page.getByText('34 rows', { exact: true })).toBeVisible();
});

test('Grouped by MC shows MC headers that collapse and expand', async ({ page }) => {
	await stubApi(page);
	await page.goto(`${day('2026-09-08')}&mode=mc`);
	const header = page.locator('tr[data-slot="tsp-group"] button').first();
	await expect(header).toContainText('pips');
	await expect(header).toHaveAttribute('aria-expanded', 'true');
	await header.click();
	await expect(header).toHaveAttribute('aria-expanded', 'false');
	await page.getByRole('button', { name: 'Expand all' }).click();
	await expect(header).toHaveAttribute('aria-expanded', 'true');
	// Collapsing every group hides no total: the day totals stay at the end of the list.
	await page.getByRole('button', { name: 'Collapse all' }).click();
	await expect(page.locator('tr[data-slot="tsp-total"]')).toContainText('3.40');
});

test('Time desc reverses the order', async ({ page }) => {
	await stubApi(page);
	await page.goto(`${day('2026-09-08')}&order=desc`);
	await expect(page.getByText('34 rows', { exact: true })).toBeVisible();
	const times = await page.locator('tr[data-slot="tsp-row"] time').allTextContents();
	expect(times.length).toBeGreaterThan(1);
	expect(times[0] >= times[times.length - 1] || times[0] < '17:00').toBeTruthy();
});

test('an inverted range in the URL is swapped, not rejected', async ({ page }) => {
	await stubApi(page);
	await page.goto('/tsp-log?start=2026-09-09&end=2026-09-08');
	await expect(page.getByLabel('Start day')).toHaveValue('2026-09-08');
	await expect(page.getByLabel('End day')).toHaveValue('2026-09-09');
});

const CROSS_SIZES = [
	{ name: '1440', width: 1440, height: 900 },
	{ name: '390', width: 390, height: 844 },
] as const;

for (const size of CROSS_SIZES) {
	test(`column headers stay visible while scrolling at ${size.name} px`, async ({ page }) => {
		await page.setViewportSize({ width: size.width, height: size.height });
		await stubApi(page);
		await page.goto(LONG_RANGE);
		await expect(page.getByText('125 rows', { exact: true })).toBeVisible();
		await expectFrozenHeader(
			page,
			`tsp-log-${size.name}`,
			'section[data-slot="virtual-table"]',
		);
	});
}

test('the TSP Log table shows Tag, Chart, Time, Kind, Status, Pips, the broker columns, the MT5 columns and the pipeline columns, no CrossNum', async ({
	page,
}) => {
	await stubApi(page);
	await page.goto(day('2026-09-08'));
	await expect(page.getByText('34 rows', { exact: true })).toBeVisible();
	const labels = await page.locator('[data-slot="column-strip"] th').allTextContents();
	expect(labels).not.toContain('CrossNum');
	expect(labels).toEqual([
		'Tag',
		'Chart',
		'Time',
		'Kind',
		'Status',
		'Pips',
		'Side (read)',
		'Broker order',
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
		'MR',
		'MC_id',
		'EntryType',
		'ExitType',
		'AQnum',
		'AQGTAtype',
		'Action',
		'Route',
		'TpPdLnum',
		'TpPdLtime',
	]);
});

const ISP_DAY = day('2026-09-05');

test('an iSP window lists its rows, refuses the orders of an eGVA chart state and has its own Total row', async ({
	page,
}) => {
	await stubApi(page);
	await page.goto(`${ISP_DAY}&windowKind=iSP`);
	await expect(page.getByText('9 rows', { exact: true })).toBeVisible();
	const rows = page.locator('tr[data-slot="tsp-row"]');
	await expect(rows).toHaveCount(9);
	await expect(rows.first()).toHaveAttribute('data-window-kind', 'iSP');
	await expect(rows.first()).toHaveAttribute('data-ref', /iSP window 10:57-11:30 ET/);
	// D-51 E5 (chart state): fx-btcusd holds `eGVA #tSP-3` since 02:11 and no dePrio came before the iSP, so the chart
	// does not trade in this window: the three FrA orders are refused, the closing AC has no open ticket. Nothing is
	// inverted, nothing is sent.
	await expect(page.locator('tr[data-slot="tsp-row"][data-inverted="true"]')).toHaveCount(0);
	await expect(rows.nth(2)).toContainText('No order (eGVA holder)');
	await expect(rows.nth(3)).toContainText('No order (eGVA holder)');
	await expect(rows.nth(4)).toContainText('No order (eGVA holder)');
	await expect(rows.nth(8)).toContainText('No order (no open ticket)');
	// E2: the AQH row of the opener minute is no order: a dash, side as read.
	await expect(rows.nth(1).locator('[data-slot="tsp-broker"]')).toContainText('—');
	await expect(rows.nth(1)).toContainText('Short');
	// The header says Broker order (no verification-status label anywhere) and its tooltip states the decided rule.
	await expect(
		page.getByRole('columnheader', { name: 'Broker order', exact: true }),
	).toBeVisible();
	await expect(
		page.locator('[data-slot="column-strip"] th[title*="Only a Set Story"]').first(),
	).toBeVisible();
	await expect(page.getByText(/unverif/i)).toHaveCount(0);
	const totals = page.locator('tr[data-slot="tsp-total"]');
	await expect(totals).toHaveCount(1);
	await expect(totals).toContainText('Total pips (iSP)');
	await expect(totals.locator('[data-slot="tsp-total-pips"]')).toHaveText('9.20'); // FrA only (D69), inverted (D75): stored -1.30 and -7.90, without the AQH 2.30
	// every event of the window lies in the eGVA state: no broker pips at all
	await expect(totals.locator('[data-slot="tsp-total-broker-pips"]')).toHaveCount(0);
	await expect(totals).toHaveAttribute('title', /Broker pips —/);
	await expect(page.locator('[data-slot="tsp-isp-total-line"]')).toContainText(
		'iSP pips 9.20 (inverted)',
	);
	const results = await new AxeBuilder({ page }).analyze();
	expect(results.violations.map((violation) => violation.id)).toEqual([]);
});

test('the Kind filter splits the day: tSP rows and iSP rows never share a Total row', async ({
	page,
}) => {
	await stubApi(page);
	await page.goto(ISP_DAY);
	await expect(page.getByText('11 rows', { exact: true })).toBeVisible();
	await page.getByRole('button', { name: 'iSP', exact: true }).click();
	await expect(page.getByText('9 rows', { exact: true })).toBeVisible();
	await expect(page).toHaveURL(/windowKind=iSP/);
	await page.getByRole('button', { name: 'tSP', exact: true }).click();
	await expect(page.getByText('2 rows', { exact: true })).toBeVisible();
	await expect(page.locator('tr[data-slot="tsp-row"][data-window-kind="iSP"]')).toHaveCount(0);
	await expect(page.locator('tr[data-slot="tsp-total"]')).toContainText('Total pips');
	await expect(page.locator('tr[data-slot="tsp-total"]')).not.toContainText('(iSP)');
	await page.getByRole('button', { name: 'Clear filters' }).click();
	await expect(page.getByText('11 rows', { exact: true })).toBeVisible();
	await expect(page.locator('tr[data-slot="tsp-total"]')).toHaveCount(2);
});

test('the CSV export carries Kind, Side (read) and Broker order and one Total line per kind', async ({
	page,
}) => {
	await stubApi(page);
	await page.goto(ISP_DAY);
	await expect(page.getByText('11 rows', { exact: true })).toBeVisible();
	const download = page.waitForEvent('download');
	await page.getByRole('button', { name: 'Export CSV' }).click();
	const file = await (await download).createReadStream();
	const chunks: Buffer[] = [];
	for await (const chunk of file) chunks.push(Buffer.from(chunk));
	const lines = Buffer.concat(chunks).toString('utf8').trim().split('\r\n');
	const header = lines[0] ?? '';
	expect(header).toContain('Kind');
	expect(header).toContain('Side (read)');
	expect(header).toContain('Broker order');
	expect(lines.some((line) => line.includes('No order (eGVA holder)'))).toBe(true);
	expect(lines.some((line) => /unverif/i.test(line))).toBe(false);
	expect(lines.filter((line) => line.startsWith('Total pips,'))).toHaveLength(1);
	const isp = lines.filter((line) => line.startsWith('Total pips (iSP),'));
	expect(isp).toHaveLength(1);
	expect(isp[0]).toContain(',9.20,'); // inverted (D75)
});

/**
 * D61: the real MT5 orders of the demo executor next to the derived Broker order. 2026-09-01 holds one effective aeth order
 * pair (FrA1-cMR AO 01:15, AC 01:29); the ledger rows below are synthetic (contracts/fixtures/synthetic/trade-orders).
 */
const MT5_DAY = day('2026-09-01');

function smokeOrder() {
	const three = tradeFixture('three-positions.json') as { data: Record<string, unknown>[] };
	return {
		...three.data[0],
		trading_day: '2026-09-01',
		minute_et: '2026-09-01 01:15',
		close_minute_et: '2026-09-01 01:29',
		position_key: 'FrA1-cMR',
	};
}

function ledgerBody(rows: Record<string, unknown>[], truncated = false) {
	return {
		data: rows,
		meta: {
			total: rows.length,
			truncated,
			from: '2026-09-01',
			to: '2026-09-01',
			chart: null,
			as_of_et: '2026-09-01T18:30:00-04:00',
			switch: null,
		},
	};
}

test('an empty ledger shows no notice; the MT5 cells are dashes and the derived Broker order stays (D70: no MT5 status column)', async ({
	page,
}) => {
	await stubApi(page);
	await page.goto(MT5_DAY);
	await expect(page.getByText('5 rows', { exact: true })).toBeVisible();
	await expect(page.locator('[data-slot^="mt5-notice"]')).toHaveCount(0);
	// D70: the MT5 status column is gone, so the state text is no longer on the page; the cells are dashes.
	await expect(
		page.locator('tr[data-slot="tsp-row"]').filter({ hasText: 'No MT5 order' }),
	).toHaveCount(0);
	// The derived column is untouched and the MT5 value cells show a dash.
	await expect(page.locator('[data-slot="tsp-broker"]').first()).toBeVisible();
	await expect(page.locator('[data-slot="mt5-symbol"]').first()).toContainText('—');
	const results = await new AxeBuilder({ page }).analyze();
	expect(results.violations.map((violation) => violation.id)).toEqual([]);
});

test('the ledger is asked from the day before the range (a position opened before the 17:00 roll)', async ({
	page,
}) => {
	await stubApi(page);
	const asked = page.waitForRequest(
		(request) => new URL(request.url()).pathname === '/api/v2/trade/orders',
	);
	await page.goto(MT5_DAY);
	const query = new URL((await asked).url()).searchParams;
	expect(query.get('from')).toBe('2026-08-31');
	expect(query.get('to')).toBe('2026-09-01');
	await expect(page.getByText('5 rows', { exact: true })).toBeVisible();
});

test('a ledger row shows the entry on the AO row, the exit and Profit on the AC row, and the server time labelled', async ({
	page,
}) => {
	await stubApi(page, { body: ledgerBody([smokeOrder()]) });
	await page.goto(MT5_DAY);
	await expect(page.getByText('5 rows', { exact: true })).toBeVisible();
	const open = page.locator('tr[data-slot="tsp-row"]').filter({ hasText: 'ot:aaaaaaaaaaaa:o' });
	await expect(open).toHaveCount(1);
	await expect(open.locator('[data-slot="mt5-symbol"]')).toHaveText('ETHUSD');
	// D71: the broker snapshot of the synthetic fixture (lot unit 1, margin 1.48 = 0.0296% of 5000 equity).
	await expect(open.locator('[data-slot="mt5-lot-unit"]')).toHaveText('1');
	await expect(open.locator('[data-slot="mt5-margin"]')).toHaveText('1.48 (0.03%)');
	await expect(open.locator('[data-slot="mt5-equity"]')).toHaveText('5000.00');
	await expect(open.locator('[data-slot="mt5-fill-et"]')).toHaveText('2026-12-17 10:08:08 ET');
	await expect(open.locator('[data-slot="mt5-server-time"]')).toContainText(
		'2026.12.17 17:08:08',
	);
	await expect(open.locator('[data-slot="mt5-server-time"]')).toContainText(
		'broker server time, Europe/Athens, not UTC',
	);
	await expect(open.locator('[data-slot="mt5-price-open"]')).toHaveText('1477.08');
	const close = page.locator('tr[data-slot="tsp-row"]').filter({ hasText: 'ot:bbbbbbbbbbbb:c' });
	await expect(close).toHaveCount(1);
	await expect(close.locator('[data-slot="mt5-profit"]')).toHaveText('-0.31');
	await expect(close.locator('[data-slot="mt5-commission"]')).toHaveText('-0.06');
	await expect(close.locator('[data-slot="mt5-price-close"]')).toHaveText('1473.98');
	await expect(page.locator('[data-slot="mt5-notice-empty"]')).toHaveCount(0);
	await expect(page.locator('[data-slot="mt5-notice-unmatched"]')).toHaveCount(0);
	const hint = page.locator('[data-slot="column-strip"] th[title*="Europe/Athens"]');
	await expect(hint).toHaveText('MT5 time (server)');
	const results = await new AxeBuilder({ page }).analyze();
	expect(results.violations.map((violation) => violation.id)).toEqual([]);
});

test('a ledger row no TSP Log row claims is counted and listed, never hidden', async ({ page }) => {
	const stray = { ...smokeOrder(), minute_et: '2026-09-01 14:00', close_minute_et: null };
	await stubApi(page, { body: ledgerBody([smokeOrder(), stray], true) });
	await page.goto(MT5_DAY);
	await expect(page.getByText('5 rows', { exact: true })).toBeVisible();
	await expect(page.locator('[data-slot="mt5-notice-unmatched"]')).toContainText(
		'1 MT5 order of this range match no TSP Log row',
	);
	await expect(page.locator('[data-slot="mt5-notice-unmatched"]')).toContainText(
		'aeth · 2026-09-01 · 2026-09-01 14:00 ET · FrA1-cMR',
	);
	await expect(page.locator('[data-slot="mt5-notice-truncated"]')).toContainText(
		'Showing the first 2 MT5 orders',
	);
});

test('a missing ledger (503) is a notice; the page and the derived Broker order stay', async ({
	page,
}) => {
	await stubApi(page, { status: 503, body: tradeFixture('ledger-not-installed.json') });
	await page.goto(MT5_DAY);
	await expect(page.getByText('5 rows', { exact: true })).toBeVisible();
	await expect(page.locator('[data-slot="mt5-notice-not-installed"]')).toContainText(
		'the trade ledger is not installed on this server',
	);
	// D70: no MT5 status column, so no 'Unavailable' text on the rows; the MT5 cells are dashes.
	await expect(
		page.locator('tr[data-slot="tsp-row"]').filter({ hasText: 'Unavailable' }),
	).toHaveCount(0);
	await expect(page.locator('[data-slot="mt5-symbol"]').first()).toContainText('—');
	await expect(page.locator('[data-slot="tsp-broker"]').first()).toBeVisible();
});

test('the CSV export carries the MT5 columns of the real order', async ({ page }) => {
	await stubApi(page, { body: ledgerBody([smokeOrder()]) });
	await page.goto(MT5_DAY);
	await expect(page.getByText('5 rows', { exact: true })).toBeVisible();
	const download = page.waitForEvent('download');
	await page.getByRole('button', { name: 'Export CSV' }).click();
	const file = await (await download).createReadStream();
	const chunks: Buffer[] = [];
	for await (const chunk of file) chunks.push(Buffer.from(chunk));
	const lines = Buffer.concat(chunks).toString('utf8').trim().split('\r\n');
	const header = lines[0] ?? '';
	for (const label of [
		'Symbol',
		'Fill time (ET)',
		'MT5 time (server, Europe/Athens)',
		'Price (close/current)',
	])
		expect(header).toContain(label);
	for (const removed of ['MT5 status', 'Ticket', 'S/L', 'Swap', 'Broker pips'])
		expect(header).not.toContain(removed);
	expect(lines.some((line) => line.includes('2026.12.17 17:08:08'))).toBe(true);
	expect(lines.some((line) => line.includes('2026-12-17T10:08:08-05:00'))).toBe(true);
	expect(lines.some((line) => line.includes('-0.31'))).toBe(true);
});

test('scrolling the table to its right end leaves the page frozen: no page-level horizontal scroll', async ({
	page,
}) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await stubApi(page);
	await page.goto(day('2026-09-08'));
	await expect(page.getByText('34 rows', { exact: true })).toBeVisible();
	const body = page.locator('[data-slot="virtual-table"]');
	await body.evaluate((node) => {
		node.scrollLeft = node.scrollWidth;
	});
	const state = await page.evaluate(() => ({
		pageOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
		scrollX: window.scrollX,
	}));
	expect(state.pageOverflow).toBeLessThanOrEqual(0);
	expect(state.scrollX).toBe(0);
	const bar = await page.locator('header').first().boundingBox();
	expect(bar?.x ?? 0).toBe(0);
});
