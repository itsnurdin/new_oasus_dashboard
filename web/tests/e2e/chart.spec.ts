import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, type Route, test } from '@playwright/test';

/**
 * Chart page e2e (D23, D24). Every `/api/**` call is stubbed: sst and pipeline from
 * `contracts/fixtures/v1` (captured read-only), candles from the synthetic contract fixtures
 * (`contracts/fixtures/synthetic`, invented values). No backend and never the VM.
 * Candle stubs per chart: peth = 5 bars with a gap, pbtc = 503 "price feed not loaded",
 * aeth = empty window; every other chart answers 404 (unstubbed).
 */
const ROOT = join(process.cwd(), '..', 'contracts', 'fixtures');
const V1 = join(ROOT, 'v1');
const SYNTHETIC = join(ROOT, 'synthetic');
const CHART_IDS = ['peth', 'pbtc', 'fxeth', 'fxbtc', 'aeth', 'abtc'] as const;

const read = (folder: string, path: string): unknown =>
	JSON.parse(readFileSync(join(folder, path), 'utf8'));

function pipelineBody(from: string, to: string) {
	const data = Object.fromEntries(
		CHART_IDS.map((chart) => {
			const body = read(V1, `pipeline-pair/${chart}__sept-2026.json`) as {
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
	return { data, pairs: CHART_IDS, columns: [], date_from: from, date_to: to, total };
}

const CANDLES: Record<string, { status: number; file: string; type: string }> = {
	peth: { status: 200, file: 'candles/peth__tf15__gap.json', type: 'application/json' },
	pbtc: {
		status: 503,
		file: 'candles/peth__tf15__price-feed-not-loaded.json',
		type: 'application/problem+json',
	},
	aeth: { status: 200, file: 'candles/aeth__tf60__empty-window.json', type: 'application/json' },
};

async function stubApi(page: Page, candleCalls: URL[] = []) {
	await page.route('**/api/**', async (route: Route) => {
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
		if (url.pathname === '/api/sst/dates') return json(read(V1, 'sst-dates/_.json'));
		if (url.pathname === '/api/sst/zones') return json(read(V1, 'sst-zones/_.json'));
		if (url.pathname === '/api/sst/grouped') {
			const file = `sst-grouped/date_filter_${url.searchParams.get('date_filter') ?? ''}__zone_Zone-1.json`;
			if (existsSync(join(V1, file))) return json(read(V1, file));
		}
		if (url.pathname === '/api/pipeline/all') {
			return json(
				pipelineBody(
					url.searchParams.get('date_from') ?? '',
					url.searchParams.get('date_to') ?? '',
				),
			);
		}
		const candles = /^\/api\/v2\/pairs\/([a-z]+)\/candles$/.exec(url.pathname);
		if (candles) {
			candleCalls.push(url);
			const stub = CANDLES[candles[1]];
			if (stub) {
				return route.fulfill({
					status: stub.status,
					contentType: stub.type,
					body: readFileSync(join(SYNTHETIC, stub.file), 'utf8'),
				});
			}
		}
		return route.fulfill({
			status: 404,
			contentType: 'application/problem+json',
			body: JSON.stringify({ type: 'about:blank', title: 'Not stubbed', status: 404 }),
		});
	});
}

test.skip(
	!existsSync(V1) || !existsSync(join(SYNTHETIC, 'INDEX.json')),
	'contract fixtures are not present',
);

const DAY = '2026-09-08';
const chartUrl = (query = '') => `/chart?start=${DAY}&end=${DAY}${query}`;

test('draws the peth candles with lightweight-charts, markers, the logo and the table fallback', async ({
	page,
}) => {
	const errors: string[] = [];
	page.on('console', (message) => {
		if (message.type() === 'error') errors.push(message.text());
	});
	const calls: URL[] = [];
	await stubApi(page, calls);
	await page.goto(chartUrl());
	const figure = page.getByRole('figure', {
		name: /Chart peth, 7-8 Sep, times in ET, 5 candles/,
	});
	await expect(figure).toBeVisible();
	await expect(figure.locator('canvas').first()).toBeVisible();
	await expect(figure.locator('a#tv-attr-logo')).toHaveAttribute(
		'title',
		'Charting by TradingView',
	);
	await expect(page.locator('[data-slot="candle-count"]')).toHaveText('5 candles');
	expect(calls.at(-1)?.searchParams.get('from')).toBe(DAY);
	expect(calls.at(-1)?.searchParams.get('to')).toBe(DAY);
	expect(calls.at(-1)?.searchParams.get('tf')).toBe('15');
	const rows = page.locator('[data-slot="marker-row"]');
	await expect(rows.first()).toHaveAttribute(
		'data-ref',
		/^peth · 7-8 Sep · 2026-09-0[78] \d{2}:\d{2} ET$/,
	);
	const results = await new AxeBuilder({ page }).analyze();
	expect(results.violations.map((violation) => violation.id)).toEqual([]);
	expect(errors.filter((text) => /Content Security Policy|lightweight/i.test(text))).toEqual([]);
});

test('switches the candle size through the URL and requests the new tf', async ({ page }) => {
	const calls: URL[] = [];
	await stubApi(page, calls);
	await page.goto(chartUrl());
	await expect(page.locator('[data-slot="candle-count"]')).toHaveText('5 candles');
	await page.getByRole('button', { name: '1h', exact: true }).click();
	await expect(page).toHaveURL(/[?&]tf=60(&|$)/);
	await expect.poll(() => calls.at(-1)?.searchParams.get('tf')).toBe('60');
	await expect(page.getByRole('button', { name: '1h', exact: true })).toHaveAttribute(
		'aria-pressed',
		'true',
	);
});

test('names chart and trading day when the price feed is not loaded (503)', async ({ page }) => {
	await stubApi(page);
	await page.goto(chartUrl('&chart=pbtc'));
	await expect(page.getByText('Price feed not loaded · pbtc · 7-8 Sep')).toBeVisible();
	await expect(page.locator('[data-slot="marker-row"]').first()).toBeVisible();
	await expect(page.getByRole('button', { name: /Volume/ })).toBeDisabled();
});

test('names chart and trading day when the window holds no candle', async ({ page }) => {
	await stubApi(page);
	await page.goto(chartUrl('&chart=aeth'));
	await expect(page.getByText('No candles for aeth · 7-8 Sep')).toBeVisible();
	await expect(page.locator('[data-slot="candle-count"]')).toHaveText('0 candles');
});

test('re-colours the chart in dark mode without errors', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	await stubApi(page);
	await page.emulateMedia({ colorScheme: 'dark' });
	await page.goto(chartUrl());
	await expect(page.getByRole('figure', { name: /5 candles/ })).toBeVisible();
	await page.emulateMedia({ colorScheme: 'light' });
	await expect(page.getByRole('figure', { name: /5 candles/ })).toBeVisible();
	expect(errors).toEqual([]);
});
