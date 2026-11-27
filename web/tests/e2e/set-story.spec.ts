import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

/**
 * Crypto Set Story e2e. Every `/api/**` call is stubbed with the golden fixtures from
 * `contracts/fixtures/v1` (captured read-only), so no backend and never the VM is contacted.
 * The server prefetch targets the unreachable Playwright upstream and falls back to the client.
 */
const FIXTURES = join(process.cwd(), '..', 'contracts', 'fixtures', 'v1');

function fixture(path: string): unknown {
	return JSON.parse(readFileSync(join(FIXTURES, path), 'utf8'));
}

type GroupedBody = { data: { pair: string; records: unknown[]; count: number }[] };

interface StubOptions {
	grouped?: (day: string) => unknown;
}

async function stubSst(page: Page, options: StubOptions = {}) {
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
			if (options.grouped) return json(options.grouped(day));
			const file = `sst-grouped/date_filter_${day}__zone_Zone-1.json`;
			if (existsSync(join(FIXTURES, file))) return json(fixture(file));
		}
		return route.fulfill({
			status: 404,
			contentType: 'application/problem+json',
			body: JSON.stringify({ type: 'about:blank', title: 'Not stubbed', status: 404 }),
		});
	});
}

const charts = (page: Page) => page.locator('[data-slot="set-story-chart"]');

test.skip(!existsSync(FIXTURES), 'contracts/fixtures/v1 is not present');

test('shows the six charts in fixed order with every record of 7-8 Sep', async ({ page }) => {
	await stubSst(page);
	await page.goto('/set-story?day=2026-09-08');
	await expect(charts(page)).toHaveCount(6);
	const order = await charts(page).evaluateAll((nodes) =>
		nodes.map((node) => node.getAttribute('data-chart')),
	);
	expect(order).toEqual(['peth', 'pbtc', 'fxeth', 'fxbtc', 'aeth', 'abtc']);
	await expect(page.locator('[data-slot="sst-subrow"]')).toHaveCount(58);
	await expect(page.getByLabel('Start day')).toHaveValue('2026-09-08');
	await expect(page.getByLabel('End day')).toHaveValue('2026-09-08');
	await expect(page.getByRole('group', { name: 'Trading day range' })).toContainText('7-8 Sep');
});

test('fxeth 8 Sep 02:55 has three sub-rows and #dePrio renders verbatim', async ({ page }) => {
	await stubSst(page);
	await page.goto('/set-story?day=2026-09-08');
	const minute = page.locator(
		'[data-chart="fxeth"] [data-slot="sst-minute"][data-minute="2026-09-08T02:55"]',
	);
	await expect(minute.locator('[data-slot="sst-subrow"]')).toHaveCount(3);
	await expect(minute).toContainText('fxeth · 7-8 Sep · 2026-09-08 02:55 UTC');
	const badge = minute.locator('[data-status-class="deprio"]');
	await expect(badge).toHaveText('#dePrio');
	expect(await badge.evaluate((node) => getComputedStyle(node).textTransform)).toBe('none');
	await expect(minute.locator('[data-status-class="none"]')).toHaveCount(2);
});

test('an empty chart still shows "No data for 7-8 Sep"', async ({ page }) => {
	await stubSst(page, {
		grouped: (day) => {
			const body = fixture(`sst-grouped/date_filter_${day}__zone_Zone-1.json`) as GroupedBody;
			return {
				...body,
				data: body.data.map((group) =>
					group.pair === 'poly-btcusd' ? { ...group, records: [], count: 0 } : group,
				),
			};
		},
	});
	await page.goto('/set-story?day=2026-09-08');
	await expect(page.locator('[data-chart="pbtc"]')).toContainText('No data for 7-8 Sep');
	await expect(charts(page)).toHaveCount(6);
});

test('the range filter writes start and end to the URL and Prev / Next shift the range', async ({
	page,
}) => {
	await stubSst(page);
	await page.goto('/set-story?day=2026-09-08');
	await page.getByRole('button', { name: 'Previous range' }).click();
	await expect(page).toHaveURL(/start=2026-09-07/);
	await expect(page).toHaveURL(/end=2026-09-07/);
	await expect(page.getByLabel('Start day')).toHaveValue('2026-09-07');
	await page.getByRole('button', { name: 'Full Month' }).click();
	await expect(page).toHaveURL(/start=2026-09-01/);
	await expect(page).toHaveURL(/end=2026-09-30/);
	await expect(page.getByRole('button', { name: 'Next range' })).toBeDisabled();
});

test('the legend chips and the TelemetryDesk cards share one pair filter', async ({ page }) => {
	await stubSst(page);
	await page.goto('/set-story?day=2026-09-08');
	await expect(charts(page)).toHaveCount(6);
	await page.getByRole('button', { name: 'Hide peth' }).first().click();
	await expect(charts(page)).toHaveCount(5);
	await expect(page.getByText('5 of 6 charts')).toBeVisible();
	await expect(page.getByRole('complementary', { name: 'TelemetryDesk' })).toContainText('5 / 6');
	await page.getByRole('button', { name: 'Show all' }).click();
	await expect(charts(page)).toHaveCount(6);
});

test('search filters sub-rows and the latest day is the default', async ({ page }) => {
	await stubSst(page);
	await page.goto('/set-story');
	await expect(page.getByLabel('Start day')).toHaveValue('2026-09-30');
	await page.goto('/set-story?day=2026-09-08');
	await page.getByRole('textbox', { name: /Search story action/ }).fill('regSVA');
	await expect(page).toHaveURL(/q=regSVA/);
	await expect(page.locator('[data-chart="fxeth"] [data-slot="sst-subrow"]')).not.toHaveCount(0);
	await expect(charts(page)).toHaveCount(6);
});

test('a success:false body shows the error state with retry', async ({ page }) => {
	await stubSst(page, { grouped: () => ({ success: false, error: 'driver text', data: [] }) });
	await page.goto('/set-story?day=2026-09-08');
	const error = page.locator('[data-slot="error-state"]');
	// The query retries a 5xx three times with backoff before the error state shows.
	await expect(error).toBeVisible({ timeout: 20_000 });
	await expect(error.getByRole('button', { name: 'Retry' })).toBeVisible();
	await expect(page.getByText('driver text')).toHaveCount(0);
	await expect(page.getByText(/No data for/)).toHaveCount(0);
});

test('the page has no axe violations', async ({ page }) => {
	await stubSst(page);
	await page.goto('/set-story?day=2026-09-08');
	await expect(page.locator('[data-slot="sst-subrow"]')).toHaveCount(58);
	const results = await new AxeBuilder({ page }).analyze();
	expect(results.violations.map((violation) => violation.id)).toEqual([]);
});
