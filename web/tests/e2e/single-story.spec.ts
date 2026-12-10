import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { expectFrozenHeader } from './frozen-header';
import { countAcrossWindows } from './windowed';

/**
 * Single Story e2e. Every `/api/**` call is stubbed from `contracts/fixtures/v1` (captured
 * read-only); no backend and never the VM. Oracles (Sept 2026 fixtures): peth 2026-09-01 lists
 * 55 pipeline rows (26 grey, tail of MC d95ad096); 2026-09-02 lists 45 (0 grey, no carry row since D41: the 26
 * rows of the MC from the day before stay on 2026-09-01 and a pointer line says so); 2026-09-08 lists 47
 * (0 grey); Set Story 2026-09-08: peth 9 records.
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

test('shows the KPI strip, the story set and the pipeline by MC of one day with context refs', async ({
	page,
}) => {
	await stubApi(page);
	await page.goto('/single-story/peth?start=2026-09-08&end=2026-09-08');
	await expect(page.getByRole('heading', { name: 'Single Story · peth' })).toBeVisible();
	await expect(page.locator('[data-slot="kpi-tile"]')).toHaveCount(4);
	await expect(page.locator('[data-slot="sst-subrow"]')).toHaveCount(9);
	await expect(page.locator('[data-slot="sst-subrow"]').first()).toHaveAttribute(
		'data-ref',
		/^peth · 7-8 Sep · 2026-09-0[78] \d\d:\d\d ET$/,
	);
	// MC cards are windowed (D20): scroll through the page and count each row once.
	expect(await countAcrossWindows(page, '[data-slot="pipeline-row"]')).toBe(47);
	expect(await countAcrossWindows(page, '[data-slot="pipeline-row"][data-grey="true"]')).toBe(0);
	await expect(page.getByText(/Mother/i)).toHaveCount(0);

	const results = await new AxeBuilder({ page }).analyze();
	expect(results.violations.map((violation) => violation.id)).toEqual([]);
});

test('the trading day logic card opens on a one-line verdict and lists the MC that crosses 17:00', async ({
	page,
}) => {
	await stubApi(page);
	await page.goto('/single-story/peth?start=2026-09-01&end=2026-09-01');
	const verdict = page.locator('[data-slot="logic-verdict"]');
	await expect(verdict).toContainText('MC cross 17:00 ET in this range');
	await expect(page.locator('[data-slot="trading-day-logic"]')).not.toHaveAttribute('open', '');
	await page.locator('[data-slot="trading-day-logic"] summary').click();
	await expect(page.getByText(/MC-\d · d95ad096/).first()).toBeVisible();
});

test('the next day lists no row of the MC from the day before and points to the day that does (D41)', async ({
	page,
}) => {
	await stubApi(page);
	await page.goto('/single-story/peth?start=2026-09-02&end=2026-09-02');
	await expect(page.locator('[data-slot="pipeline-row"]')).toHaveCount(45);
	await expect(page.locator('[data-slot="pipeline-row"][data-grey="true"]')).toHaveCount(0);
	await expect(page.locator('[data-slot="pipeline-row"][data-kind="carry"]')).toHaveCount(0);
	const pointer = page.locator('[data-slot="carry-pointer"]');
	await expect(pointer).toHaveCount(1);
	await expect(pointer).toHaveText(
		'26 rows of MC d95ad096 (started 31 Aug-1 Sep) fall in this clock window, listed under 31 Aug-1 Sep',
	);
	await expect(pointer.locator('a')).toHaveAttribute(
		'href',
		'/single-story/peth?start=2026-09-01&end=2026-09-01',
	);
	await expect(page.locator('[data-slot="logic-verdict"]')).not.toContainText('cuts cleanly');
});

test('the day that owns the tail of the MC lists its tail rows', async ({ page }) => {
	await stubApi(page);
	await page.goto('/single-story/peth?start=2026-09-01&end=2026-09-01');
	await expect(page.locator('[data-slot="pipeline-row"]')).toHaveCount(55);
	await expect(page.locator('[data-slot="pipeline-row"][data-grey="true"]')).toHaveCount(26);
	await expect(
		page.locator('[data-slot="pipeline-row"][data-kind="tail"]').first(),
	).toBeVisible();
});

test('an adopted row (MC_id empty in the data) shows a muted ~ <id> in the MC_id column that fits it (D43)', async ({
	page,
}) => {
	await stubApi(page);
	await page.goto('/single-story/peth?start=2026-09-03&end=2026-09-03');
	const row = page.locator('[data-slot="pipeline-row"][data-adopted="true"]').first();
	await expect(row).toBeVisible();
	const marker = row.locator('abbr[data-slot="adopted-marker"]');
	await expect(marker).toContainText('~ ');
	await expect(marker).toHaveAttribute(
		'title',
		/^MC_id empty in the data, listed with MC [0-9a-f]{8} · peth · /,
	);
	// the Tag cell holds the tag text only; the marker sits in the MC_id cell and is not clipped
	await expect(row.locator('td').first().locator('abbr[data-slot="adopted-marker"]')).toHaveCount(
		0,
	);
	const cell = marker.locator('xpath=ancestor::td[1]');
	const fit = await cell.evaluate((node) => ({
		clipped: node.scrollWidth > node.clientWidth,
		lines: Math.round(node.getBoundingClientRect().height / 24),
	}));
	expect(fit.clipped).toBe(false);
	expect(fit.lines).toBeLessThanOrEqual(1);
});

test('chart links keep the range and mark the active chart', async ({ page }) => {
	test.setTimeout(60_000);
	await stubApi(page);
	await page.goto('/single-story/peth?start=2026-09-08&end=2026-09-08');
	const nav = page.getByRole('navigation', { name: 'Chart' });
	await expect(nav.getByRole('link', { name: 'peth' })).toHaveAttribute('aria-current', 'page');
	// "Full Month" is enabled only after hydration and the sst lookup. A click before that is lost.
	await expect(page.getByRole('button', { name: 'Full Month' })).toBeEnabled({ timeout: 20_000 });
	await nav.getByRole('link', { name: 'fxeth' }).click();
	await expect(page).toHaveURL(/\/single-story\/fxeth\?.*start=2026-09-08/, { timeout: 20_000 });
	await expect(page.getByRole('heading', { name: 'Single Story · fxeth' })).toBeVisible();
	await expect(page.locator('[data-slot="sst-subrow"]')).toHaveCount(14);
});

test('the range of Single Story carries to Set Story and back through the top bar', async ({
	page,
}) => {
	// The first client navigation compiles the other route in dev: allow it the same 20 s as the chart links.
	test.setTimeout(60_000);
	await stubApi(page);
	await page.goto('/single-story/peth?start=2026-09-07&end=2026-09-08');
	const nav = page.getByRole('navigation', { name: 'Primary' });
	await nav.getByRole('link', { name: 'Set Story' }).click();
	await expect(page).toHaveURL(/\/set-story\?.*start=2026-09-07/, { timeout: 20_000 });
	await expect(page).toHaveURL(/end=2026-09-08/);
	await expect(page.getByLabel('Start day')).toHaveValue('2026-09-07', { timeout: 20_000 });
	await expect(page.getByLabel('End day')).toHaveValue('2026-09-08', { timeout: 20_000 });
	await nav.getByRole('link', { name: 'Single Story' }).click();
	await expect(page).toHaveURL(/\/single-story\/peth\?.*start=2026-09-07/, { timeout: 20_000 });
	await expect(page.getByLabel('Start day')).toHaveValue('2026-09-07', { timeout: 20_000 });
	await expect(page.getByLabel('End day')).toHaveValue('2026-09-08', { timeout: 20_000 });
});

test('the layout switch shows cards through the URL', async ({ page }) => {
	await stubApi(page);
	await page.goto('/single-story/peth?start=2026-09-08&end=2026-09-08');
	await page.getByRole('button', { name: 'Cards' }).click();
	await expect(page).toHaveURL(/layout=cards/);
	await expect(page.locator('[data-slot="sst-card"]')).toHaveCount(9);
});

test('an unknown chart renders the not-found page', async ({ page }) => {
	await stubApi(page);
	await page.goto('/single-story/xbtc');
	await expect(page.getByText('Page not found')).toBeVisible();
});

for (const size of [
	{ name: '1440', width: 1440, height: 900 },
	{ name: '390', width: 390, height: 844 },
] as const) {
	test(`one shared column header stays visible while scrolling at ${size.name} px`, async ({
		page,
	}) => {
		await page.setViewportSize({ width: size.width, height: size.height });
		await stubApi(page);
		await page.goto('/single-story/peth?start=2026-09-01&end=2026-09-15');
		await expect(page.locator('[data-slot="mc-card"]').first()).toBeVisible();
		await expectFrozenHeader(
			page,
			`single-story-${size.name}`,
			'[data-slot="mc-card"] section[tabindex="0"]',
		);
	});
}

test('the Single Story header lists Tag and the twelve pipeline columns in order', async ({
	page,
}) => {
	await stubApi(page);
	await page.goto('/single-story/peth?start=2026-09-08&end=2026-09-08');
	await expect(page.locator('[data-slot="mc-card"]').first()).toBeVisible();
	const labels = await page.locator('[data-slot="column-strip"] th').allTextContents();
	expect(labels).toEqual([
		'Tag',
		'Time',
		'CrossNum',
		'MR',
		'MC_id',
		'EntryType',
		'ExitType',
		'AQnum',
		'TpPdLtime',
		'TpPdLnum',
		'StoryChar',
		'Action',
		'Route',
	]);
});
