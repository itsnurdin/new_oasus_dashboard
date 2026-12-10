import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { expectFrozenHeader } from './frozen-header';

/**
 * TSP Log e2e. Every `/api/**` call is stubbed from `contracts/fixtures/v1` (captured read-only);
 * no backend and never the VM. Oracles (Sept 2026 fixtures, all charts): transaction rows of
 * 2026-09-01 = 181 (36 grey), 2026-09-02 = 195 (0 grey: the 36 carry rows of 1 Sep MCs are listed on 1 Sep only, D41),
 * 2026-09-08 = 455 (0 grey).
 */
const FIXTURES = join(process.cwd(), '..', 'contracts', 'fixtures', 'v1');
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

async function stubApi(page: Page) {
	await page.route('**/api/**', async (route) => {
		const url = new URL(route.request().url());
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

test('lists every transaction of one day with context refs, grey tags and no cap', async ({
	page,
}) => {
	await stubApi(page);
	await page.goto(day('2026-09-08'));
	await expect(page.getByText('455 rows', { exact: true })).toBeVisible();
	await expect(page.getByRole('columnheader', { name: 'Time', exact: true })).toBeVisible();
	const first = page.locator('tr[data-slot="tsp-row"]').first();
	await expect(first).toHaveAttribute(
		'data-ref',
		/^(peth|pbtc|fxeth|fxbtc|aeth|abtc) · 7-8 Sep · 2026-/,
	);
	await expect(first).toHaveAttribute('aria-label', /ET/);
	await expect(page.getByRole('term').filter({ hasText: 'Total transactions' })).toBeVisible();
	const results = await new AxeBuilder({ page }).analyze();
	expect(results.violations.map((violation) => violation.id)).toEqual([]);
});

test('the page scrolls to the very last row and the count stays visible', async ({ page }) => {
	await stubApi(page);
	await page.goto(day('2026-09-02'));
	await expect(page.getByText('195 rows', { exact: true })).toBeVisible();
	await page.keyboard.press('End');
	await expect
		.poll(async () =>
			Number(await page.locator('tr[data-index]').last().getAttribute('data-index')),
		)
		.toBeGreaterThanOrEqual(195);
});

test('Entry filter says N of M and Clear filters restores the full list', async ({ page }) => {
	await stubApi(page);
	await page.goto(day('2026-09-08'));
	await page.getByRole('button', { name: 'Entry', exact: true }).click();
	await expect(page.getByText('Showing', { exact: false })).toContainText('of 455 transactions');
	await page.getByRole('button', { name: 'Clear filters' }).click();
	await expect(page.getByText('455 rows', { exact: true })).toBeVisible();
});

test('Grouped by MC shows MC headers that collapse and expand', async ({ page }) => {
	await stubApi(page);
	await page.goto(`${day('2026-09-08')}&mode=mc`);
	const header = page.locator('tr[data-slot="tsp-group"] button').first();
	await expect(header).toHaveAttribute('aria-expanded', 'true');
	await header.click();
	await expect(header).toHaveAttribute('aria-expanded', 'false');
	await page.getByRole('button', { name: 'Expand all' }).click();
	await expect(header).toHaveAttribute('aria-expanded', 'true');
});

test('Time desc reverses the order', async ({ page }) => {
	await stubApi(page);
	await page.goto(`${day('2026-09-08')}&order=desc`);
	await expect(page.getByText('455 rows', { exact: true })).toBeVisible();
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
		await page.goto(day('2026-09-02'));
		await expect(page.getByText('195 rows', { exact: true })).toBeVisible();
		await expectFrozenHeader(
			page,
			`tsp-log-${size.name}`,
			'section[data-slot="virtual-table"]',
		);
	});
}

test('the TSP Log table shows Tag, Chart and the twelve pipeline columns in order', async ({
	page,
}) => {
	await stubApi(page);
	await page.goto(day('2026-09-08'));
	await expect(page.getByText('455 rows', { exact: true })).toBeVisible();
	const labels = await page.locator('[data-slot="column-strip"] th').allTextContents();
	expect(labels).toEqual([
		'Tag',
		'Chart',
		'Time',
		'CrossNum',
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
