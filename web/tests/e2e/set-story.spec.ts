import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { countAcrossWindows } from './windowed';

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
	/** Replaces the stubbed `sst/dates` list (the days the picker offers). */
	dates?: string[];
	/** Body of `v2/sst/live-status` (D54); unset = 404, so no live day. */
	live?: unknown;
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
		if (url.pathname === '/api/sst/dates') {
			const body = fixture('sst-dates/_.json') as { dates: string[] };
			return json(options.dates ? { ...body, dates: options.dates } : body);
		}
		if (url.pathname === '/api/sst/zones') return json(fixture('sst-zones/_.json'));
		if (url.pathname === '/api/v2/sst/live-status' && options.live) return json(options.live);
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

function sstDays(): string[] {
	const dates = fixture('sst-dates/_.json') as { dates: string[] };
	return dates.dates.filter((day) => day.startsWith('2026-09'));
}

function groupedCount(day: string): number {
	const file = `sst-grouped/date_filter_${day}__zone_Zone-1.json`;
	if (!existsSync(join(FIXTURES, file))) return 0;
	const body = fixture(file) as GroupedBody;
	return body.data.reduce((sum, group) => sum + group.records.length, 0);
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
	await expect(minute.locator('[data-slot="sst-subrow"]').first()).toHaveAttribute(
		'data-ref',
		'fxeth · 7-8 Sep · 2026-09-08 02:55 ET',
	);
	await expect(minute.locator('th[scope="rowgroup"]')).toHaveText('02:55');
	const badge = minute.locator('[data-status-class="deprio"]');
	await expect(badge).toHaveText('#dePrio');
	expect(await badge.evaluate((node) => getComputedStyle(node).textTransform)).toBe('none');
	await expect(minute.locator('[data-status-class="none"]')).toHaveCount(2);
});

test('pbtc 7 Oct 07:08: the AQH row shows the RT Scan pass, the pink normal row reads fail RT (D34)', async ({
	page,
}) => {
	const record = (id: number, story: string, aq: number | null, glossary: string[]) => ({
		id,
		timestamp: '2026-10-07T07:08:00+00:00',
		date: '2026-10-07',
		story_action: story,
		type: 'pink',
		detection_zone: 'Postzone',
		status: 'None',
		pips: null,
		aq_num: aq,
		aq_type: null,
		action: null,
		glossary,
	});
	await stubSst(page, {
		grouped: () => ({
			success: true,
			pairs_count: 1,
			data: [
				{
					pair: 'poly-btcusd',
					zone: 'Zone 1',
					status: null,
					count: 2,
					records: [
						record(1, 'RT pink normal xPip #Set=2', 2.5, ['pass RT - {RT Scan}']),
						record(2, 'nP-0SP AQH xPip', null, ['fail RTQ - {nonP-0SP.RTQ}']),
					],
				},
			],
		}),
	});
	await page.goto('/set-story?day=2026-10-07');
	const rows = page.locator('[data-chart="pbtc"] [data-slot="sst-subrow"]');
	await expect(rows).toHaveCount(2);
	await expect(rows.nth(0).locator('[data-slot="glossary-line"] li')).toHaveText([
		/^fail RT - \{RT Scan\}display/,
	]);
	await expect(rows.nth(0).locator('[data-slot="glossary-added"]')).toHaveAttribute(
		'title',
		/display rule D34/,
	);
	await expect(rows.nth(1).locator('[data-slot="glossary-line"] li')).toHaveText([
		'pass RT - {RT Scan}',
		'fail RTQ - {nonP-0SP.RTQ}',
	]);
	await expect(rows.nth(1).locator('[data-slot="glossary-added"]')).toHaveCount(0);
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
	await expect(charts(page).and(page.locator('[data-chart="pbtc"]'))).toContainText(
		'No data for pbtc on 7-8 Sep',
	);
	await expect(charts(page)).toHaveCount(6);
});

test('D50: TD 11-01 (US DST change day) shows "No data" with the `data gap` pill on every chart; TD 11-02 has none', async ({
	page,
}) => {
	const emptyDay = (day: string) => ({
		success: true,
		date_filter: day,
		pairs_count: 0,
		data: [],
	});
	await stubSst(page, {
		dates: ['2026-10-31', '2026-11-01', '2026-11-02'],
		grouped: emptyDay,
	});
	await page.goto('/set-story?start=2026-11-01&end=2026-11-01');
	await expect(charts(page)).toHaveCount(6);
	for (const chart of ['peth', 'pbtc', 'fxeth', 'fxbtc', 'aeth', 'abtc']) {
		const card = charts(page).and(page.locator(`[data-chart="${chart}"]`));
		await expect(card).toContainText(`No data for ${chart} on 31 Oct-1 Nov`);
		await expect(card.locator('[data-slot="data-gap-pill"]')).toHaveAttribute(
			'title',
			/^display rule D50: no data: US DST change day, Nov data starts cold at TD 11-02;/,
		);
	}
	await page.goto('/set-story?start=2026-11-02&end=2026-11-02');
	await expect(charts(page)).toHaveCount(6);
	await expect(charts(page).first()).toContainText('No data for peth on 1-2 Nov');
	await expect(page.locator('[data-slot="data-gap-pill"]')).toHaveCount(0);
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
	await page
		.getByRole('group', { name: 'Charts shown' })
		.getByRole('button', { name: 'peth', exact: true })
		.click();
	await expect(charts(page)).toHaveCount(5);
	await expect(page.locator('[data-slot="set-story-chart-hidden"]')).toContainText(
		'hidden by filter · 9 records',
	);
	await expect(page.getByText('5 of 6 charts').first()).toBeVisible();
	await expect(page.getByText('Showing 49 of 58 records')).toBeVisible();
	await expect(page.getByRole('complementary', { name: 'TelemetryDesk' })).toContainText('5 / 6');
	await page.getByRole('button', { name: 'Show all' }).click();
	await expect(charts(page)).toHaveCount(6);
});

test('search filters sub-rows and the latest day is the default', async ({ page }) => {
	await stubSst(page);
	await page.goto('/set-story');
	await expect(page.getByLabel('Start day')).toHaveValue('2026-09-30');
	await page.goto('/set-story?day=2026-09-08');
	// The dev server can hydrate several seconds late; input typed before that is lost, so retry it.
	await expect(async () => {
		await page.getByRole('textbox', { name: /Search story action/ }).fill('regSVA');
		await expect(page).toHaveURL(/q=regSVA/, { timeout: 3000 });
	}).toPass({ timeout: 25_000 });
	await expect(page.locator('[data-chart="fxeth"] [data-slot="sst-subrow"]')).not.toHaveCount(0);
	await expect(charts(page)).toHaveCount(6);
});

test('merge mode lists all 58 records by time with pair-tinted rows and a status line on filter', async ({
	page,
}) => {
	await stubSst(page);
	await page.goto('/set-story?day=2026-09-08&mode=merge');
	const rows = page.locator('[data-slot="sst-subrow"]');
	await expect(rows).toHaveCount(58);
	await expect(page.locator('[data-slot="set-story-chart"]')).toHaveCount(0);
	const times = await rows.evaluateAll((nodes) =>
		nodes.map((node) => node.getAttribute('data-ref')?.split(' · ')[2] ?? ''),
	);
	expect(times).toEqual([...times].sort());
	await expect(rows.first()).toHaveAttribute('data-day', '2026-09-08');
	await page.getByRole('button', { name: 'With status' }).click();
	await expect(page.locator('[data-slot="filter-status"]')).toContainText('of 58 records');
	await page.getByRole('button', { name: 'Clear filters' }).click();
	await expect(rows).toHaveCount(58);
});

test('a filter that matches nothing says how many records the day holds', async ({ page }) => {
	await stubSst(page);
	await page.goto('/set-story?day=2026-09-08&q=zzzz-no-match');
	await expect(
		page.getByText('58 records on this day, 0 match the current filter'),
	).toBeVisible();
	await expect(page.locator('[data-slot="filter-status"]')).toContainText(
		'Showing 0 of 58 records',
	);
});

test('Full Month renders every September record, none capped', async ({ page }) => {
	await stubSst(page);
	const expected = sstDays().reduce((sum, day) => sum + groupedCount(day), 0);
	await page.goto('/set-story?start=2026-09-01&end=2026-09-30&mode=merge');
	await expect(page.locator('[data-slot="windowed-list"]').first()).toBeVisible();
	// Full Month is windowed (D20): scroll through it and count each record once.
	await expect
		.poll(() => countAcrossWindows(page, '[data-slot="sst-subrow"]'), { timeout: 120_000 })
		.toBe(expected);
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

const SYNTHETIC = join(process.cwd(), '..', 'contracts', 'fixtures', 'synthetic');

/** The synthetic live-status body with both days open (finalize grace), so the page strip shows alerts + one line. */
function twoOpenLiveDays(): unknown {
	const body = JSON.parse(
		readFileSync(join(SYNTHETIC, 'sst-live-status', 'serving-on__open-and-final.json'), 'utf8'),
	) as { data: { days: Record<string, unknown>[] } };
	const [open, final] = body.data.days;
	const reopened = {
		...final,
		run_status: 'loading',
		is_final: false,
		coverage_complete: null,
		coverage: [],
	};
	return { ...body, data: { ...body.data, days: [open, reopened] } };
}

test('LIVE-08: the live page strip (alerts once, verbatim, role=status) has no axe violations', async ({
	page,
}) => {
	await stubSst(page, { live: twoOpenLiveDays() });
	await page.goto('/set-story?day=2026-09-08');
	const strip = page.locator('[data-slot="live-page-strip"]');
	await expect(strip).toBeVisible();
	await expect(strip.locator('[data-slot="live-cycle-alerts"] li')).toHaveText([
		'ALERT fxeth: feed start -> down (circuit_open)',
	]);
	await expect(strip.locator('[role="status"]')).toHaveCount(1);
	// (the Next route announcer is the page's only role=alert; the strip has none)
	await expect(strip.locator('[role="alert"]')).toHaveCount(0);
	await expect(strip.locator('[data-slot="live-open-day"]')).toHaveCount(2);
	await expect(page.locator('[data-slot="sst-subrow"]')).toHaveCount(58);
	const results = await new AxeBuilder({ page }).analyze();
	expect(results.violations.map((violation) => violation.id)).toEqual([]);
});

test('a split pair shows its status on the nP-0SP AQH row only: one moved pill on the normal row (D42)', async ({
	page,
}) => {
	await stubSst(page);
	await page.goto('/set-story?start=2026-09-06&end=2026-09-06');
	const normal = page
		.locator('[data-slot="sst-subrow"]:has([data-slot="status-moved-pill"])')
		.first();
	await expect(normal).toBeVisible();
	// the normal row: one moved pill, no status badge; its title names chart + trading day + ET minute
	await expect(normal.locator('[data-slot="status-moved-pill"]')).toHaveCount(1);
	await expect(normal.locator('[data-slot="status-badge"]')).toHaveCount(0);
	await expect(normal.locator('[data-slot="status-moved-pill"]')).toHaveAttribute(
		'title',
		/Stored text: #(tSP-\d|isoeGVA).* peth · 5-6 Sep · 2026-09-06 \d\d:\d\d ET/,
	);
	// the AQH row of the same minute (next sub-row): one display badge, no stored None badge
	const aqh = normal.locator('xpath=following-sibling::tr[1]');
	await expect(aqh).toContainText('nP-0SP AQH xPip');
	await expect(
		aqh.locator('[data-slot="status-display"] [data-slot="status-badge"]'),
	).toHaveCount(1);
	await expect(aqh.locator('[data-slot="status-badge"]')).toHaveCount(1);
});
