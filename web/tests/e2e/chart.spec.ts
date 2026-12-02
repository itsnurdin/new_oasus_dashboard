import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, type Route, test } from '@playwright/test';

/**
 * Chart page e2e (D23, D24). Every `/api/**` call is stubbed: sst and pipeline from
 * `contracts/fixtures/v1` (captured read-only), candles from the synthetic contract fixtures
 * (`contracts/fixtures/synthetic`, invented values). No backend and never the VM.
 * Candle stubs per chart: peth = 5 bars with a gap, pbtc = 503 "price feed not loaded",
 * aeth = empty window, fxbtc = 6 bars of 4 h with an MT5 spread (D29); every other chart answers
 * 404 (unstubbed).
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
	fxbtc: {
		status: 200,
		file: 'candles/fxbtc__tf240__null-volume.json',
		type: 'application/json',
	},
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

test('draws the peth candles with lightweight-charts, markers, the credit link and the table fallback', async ({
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
	// D29: no in-canvas logo; the TradingView credit is a link in the legend.
	await expect(figure.locator('a#tv-attr-logo')).toHaveCount(0);
	await expect(
		page.getByRole('link', { name: 'TradingView Lightweight Charts' }),
	).toHaveAttribute('href', 'https://www.tradingview.com/lightweight-charts/');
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

/** Sweeps the plot until the hover card shows; returns the x where it appeared (0 when never). */
async function findBarWithRecords(
	page: Page,
	box: { x: number; y: number; width: number; height: number },
) {
	const card = page.getByRole('tooltip');
	for (let step = 1; step < 80; step += 1) {
		const x = box.x + (box.width * step) / 80;
		await page.mouse.move(x, box.y + box.height * 0.35);
		if (await card.isVisible()) return x;
	}
	return 0;
}

test('workbench: clean candles, detection lanes, legend and the hover card', async ({ page }) => {
	await stubApi(page);
	await page.goto(chartUrl());
	const toolbar = page.locator('[data-slot="chart-toolbar"]');
	// The legend is hidden by default (like the TelemetryDesk); the toolbar shows it.
	const legend = page.getByRole('list', { name: 'Marker legend' });
	await expect(legend).toHaveCount(0);
	await toolbar.getByRole('button', { name: 'Legend' }).click();
	await expect(legend).toContainText(
		'Candles stay clean; every record sits in the lanes below them',
	);
	await expect(legend).toContainText('Cycle lane = TpPdL / MRnE / MRn+0 / MCEND / cMCE');
	await expect(legend).toContainText('colour = chart identity (peth)');
	await page.getByRole('button', { name: 'Hide legend' }).click();
	await expect(legend).toHaveCount(0);
	const cycleToggle = toolbar.getByRole('button', { name: /^Cycle \d+$/ });
	await expect(cycleToggle).toHaveAttribute('aria-pressed', 'true');
	await expect(toolbar.getByRole('button', { name: /^PIPE \d+$/ })).toBeVisible();
	await expect(page.locator('[data-slot="ohlc-readout"]')).toContainText(
		/2026-09-0[78] \d{2}:\d{2} ET/,
	);

	const figure = page.getByRole('figure', { name: /5 candles/ });
	await expect(figure.locator('canvas').first()).toBeVisible();
	await expect(figure.locator('[data-slot="cycle-lane"]')).toBeVisible();
	await expect(figure.locator('[data-slot="density-lane"]')).toBeVisible();
	await expect(figure.locator('[data-slot="cycle-pill"]').first()).toBeVisible();
	// The hover point must be inside the viewport: centre the figure first (the legend wraps).
	await figure.evaluate((node) => node.scrollIntoView({ block: 'center' }));
	const box = await figure.boundingBox();
	if (!box) throw new Error('chart figure has no box');
	const x = await findBarWithRecords(page, box);
	expect(x, 'a bar with records').toBeGreaterThan(0);
	const card = page.getByRole('tooltip');
	await expect(card).toContainText(/^peth · 7-8 Sep · 2026-09-0[78] \d{2}:\d{2} ET · 15m bar/);
	await expect(card).toContainText(/\d+ records? on this bar · click to pin and inspect all/);
	await expect(card).not.toContainText('UTC');
	expect(await card.evaluate((node) => getComputedStyle(node).pointerEvents)).toBe('none');
	const results = await new AxeBuilder({ page }).analyze();
	expect(results.violations.map((violation) => violation.id)).toEqual([]);

	await page.mouse.move(box.x + box.width / 2, box.y + box.height + 60);
	await expect(card).toBeHidden();
	await cycleToggle.click();
	await expect(cycleToggle).toHaveAttribute('aria-pressed', 'false');
	await expect(figure.locator('[data-slot="cycle-pill"]')).toHaveCount(0);
});

test('workbench: click pins the bar in the inspector, [ ] step, Escape unpins', async ({
	page,
}) => {
	await stubApi(page);
	await page.goto(chartUrl());
	const figure = page.getByRole('figure', { name: /5 candles/ });
	await expect(figure.locator('canvas').first()).toBeVisible();
	const inspector = page.getByRole('complementary', { name: 'Pinned bar inspector' });
	await expect(inspector).toContainText('nothing pinned');
	// The hover point must be inside the viewport: centre the figure first (the legend wraps).
	await figure.evaluate((node) => node.scrollIntoView({ block: 'center' }));
	const box = await figure.boundingBox();
	if (!box) throw new Error('chart figure has no box');
	const x = await findBarWithRecords(page, box);
	expect(x).toBeGreaterThan(0);
	await page.mouse.click(x, box.y + box.height * 0.35);
	const heading = inspector.locator('[data-slot="inspector-heading"]');
	await expect(heading).toHaveText(/^peth · 7-8 Sep · 2026-09-0[78] \d{2}:\d{2} ET · 15m bar$/);
	await expect(inspector.locator('[data-slot="inspector-record"]').first()).toBeVisible();
	await expect(inspector.locator('[data-slot="inspector-record"]').first()).toHaveAttribute(
		'aria-label',
		/^peth · 7-8 Sep · 2026-09-0[78] \d{2}:\d{2} ET$/,
	);
	await expect(page.locator('[data-slot="pinned-pill"]')).toContainText(
		/^Pinned: peth · 7-8 Sep/,
	);
	await expect(figure.locator('[data-slot="pinned-line"]')).toBeVisible();
	const first = await heading.textContent();
	await page.mouse.move(box.x + box.width / 2, box.y + box.height + 60);
	await page.keyboard.press(']');
	await expect(heading).not.toHaveText(first ?? '');
	await page.keyboard.press('[');
	await expect(heading).toHaveText(first ?? '');
	const results = await new AxeBuilder({ page }).analyze();
	expect(results.violations.map((violation) => violation.id)).toEqual([]);
	await page.keyboard.press('Escape');
	await expect(inspector).toContainText('nothing pinned');
	await expect(page.locator('[data-slot="pinned-pill"]')).toHaveCount(0);
});

test('workbench: table tabs, search and row pin; cycle filter in the URL', async ({ page }) => {
	await stubApi(page);
	await page.goto(chartUrl());
	await expect(page.getByRole('figure', { name: /5 candles/ })).toBeVisible();
	const shown = page.locator('[data-slot="marker-shown"]');
	await expect(shown).toHaveText(/^(\d+) of \1 rows$/);
	await page
		.getByRole('button', { name: /^Cycle \d+$/ })
		.last()
		.click();
	await expect(page).toHaveURL(/[?&]layer=cycle(&|$)/);
	const rows = page.locator('[data-slot="marker-row"]');
	await expect(rows.first()).toHaveAttribute('data-kind', 'cycle');
	await page.getByRole('searchbox', { name: 'Search markers' }).fill('MCEND');
	await expect(page).toHaveURL(/[?&]q=MCEND(&|$)/);
	await expect(rows.first()).toContainText('MCEND');
	await rows.first().click();
	await expect(rows.first()).toHaveAttribute('data-pinned', 'true');
	await expect(
		page
			.getByRole('complementary', { name: 'Pinned bar inspector' })
			.locator('[data-slot="inspector-heading"]'),
	).toHaveText(/^peth · 7-8 Sep · /);

	const filter = page.getByLabel('Cycle event type');
	const values = await filter
		.locator('option')
		.evaluateAll((options) => options.map((option) => (option as HTMLOptionElement).value));
	expect(values[0]).toBe('all');
	if (values.length > 1) {
		await filter.selectOption(values[1]);
		await expect(page).toHaveURL(new RegExp(`[?&]cycle=${values[1]}(&|$)`));
	}
});

test('shows the MT5 spread of the last bar in points and says Polygon has none (D29)', async ({
	page,
}) => {
	await stubApi(page);
	await page.goto(`/chart?chart=fxbtc&tf=240&start=${DAY}&end=${DAY}`);
	const readout = page.locator('[data-slot="ohlc-readout"]');
	await expect(readout).toContainText('Spread 205 pt');
	await expect(readout).toContainText('Vol —');
	await page.goto(chartUrl());
	await expect(readout).toContainText('Spread no spread (Polygon)');
	const results = await new AxeBuilder({ page }).analyze();
	expect(results.violations.map((violation) => violation.id)).toEqual([]);
});

test('the legend hides like the TelemetryDesk: hidden by default, kept after a reload', async ({
	page,
}) => {
	await stubApi(page);
	await page.goto(chartUrl());
	const toggle = page
		.locator('[data-slot="chart-toolbar"]')
		.getByRole('button', { name: 'Legend' });
	const panel = page.getByRole('region', { name: 'Chart legend' });
	await expect(toggle).toHaveAttribute('aria-pressed', 'false');
	await expect(panel).toHaveCount(0);
	await expect(page.getByRole('link', { name: 'TradingView Lightweight Charts' })).toBeVisible();
	await toggle.click();
	await expect(panel).toBeVisible();
	await expect(toggle).toHaveAttribute('aria-pressed', 'true');
	const results = await new AxeBuilder({ page }).analyze();
	expect(results.violations.map((violation) => violation.id)).toEqual([]);
	await page.reload();
	await expect(panel).toBeVisible();
	await page.getByRole('button', { name: 'Hide legend' }).click();
	await expect(panel).toHaveCount(0);
	await page.reload();
	await expect(page.locator('[data-slot="chart-toolbar"]')).toBeVisible();
	await expect(panel).toHaveCount(0);
	await expect(page.getByRole('link', { name: 'TradingView Lightweight Charts' })).toBeVisible();
});
