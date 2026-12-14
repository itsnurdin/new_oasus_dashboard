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

const SYNTHETIC = join(process.cwd(), '..', 'contracts', 'fixtures', 'synthetic');

interface StubOptions {
	/** Body of `v2/pipeline/live-status` (D-48); unset = 404, so no live day (the page of today). */
	readonly live?: unknown;
	/** Extra rows of `/pipeline/all` for peth (the live Single Story rows the Go API merges after the CSV). */
	readonly liveRows?: readonly Record<string, string>[];
	/** Counts the requests per pathname. */
	readonly calls?: Map<string, number>;
}

const EMPTY_GROUPED = { success: true, pairs_count: 0, data: [] };

async function stubApi(page: Page, options: StubOptions = {}) {
	await page.route('**/api/**', async (route) => {
		const url = new URL(route.request().url());
		if (url.pathname === '/api/health' || url.pathname === '/api/session') {
			return route.continue();
		}
		options.calls?.set(url.pathname, (options.calls.get(url.pathname) ?? 0) + 1);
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
			if (options.live && day >= '2026-12-01') return json(EMPTY_GROUPED);
		}
		if (url.pathname === '/api/v2/pipeline/live-status' && options.live) {
			return json(options.live);
		}
		if (url.pathname === '/api/pipeline/all') {
			const from = url.searchParams.get('date_from') ?? '';
			const to = url.searchParams.get('date_to') ?? '';
			const body = pipelineBody(from, to);
			const live = (options.liveRows ?? []).filter(
				(row) => row.time.slice(0, 10) >= from && row.time.slice(0, 10) <= to,
			);
			return json({
				...body,
				data: { ...body.data, peth: [...body.data.peth, ...live] },
				total: body.total + live.length,
			});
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

test('D57: the status header shows the state pill, latest detection and latest HLOC; the 17:00 rule sits closed below', async ({
	page,
}) => {
	await stubApi(page);
	await page.goto('/single-story/peth?start=2026-09-01&end=2026-09-01');
	await expect(page.getByText('Trading day result')).toHaveCount(0);
	const status = page.getByRole('region', { name: 'Single Story status of peth, times ET' });
	const line = status.locator('[data-slot="status-day"]');
	await expect(line).toHaveCount(1);
	await expect(line).not.toHaveAttribute('role', 'status');
	await expect(line).toHaveAttribute('data-state', 'historical');
	await expect(line).toHaveAttribute(
		'title',
		/^peth · 31 Aug-1 Sep \(2026-09-01\) · historical · /,
	);
	// The live region announces chart, day and state only (no changing data age).
	await expect(line.getByRole('status')).toHaveText('peth 31 Aug-1 Sep historical');
	await expect(line.locator('[data-slot="token-pill"]')).toHaveText('historical');
	await expect(line.locator('[data-slot="status-detection"]')).toHaveText(
		/^Latest detection \d\d:\d\d ET$/,
	);
	// A batch day reads no candle: the visible label says the time is the newest row.
	await expect(line.locator('[data-slot="status-hloc"]')).toHaveText(/^Latest row \d\d:\d\d ET$/);
	const logic = status.locator('[data-slot="trading-day-logic"]');
	await expect(logic).not.toHaveAttribute('open', '');
	await expect(page.locator('[data-slot="logic-verdict"]')).toBeHidden();
	await logic.locator('summary').click();
	await expect(page.locator('[data-slot="logic-verdict"]')).toContainText(
		'MC cross 17:00 ET in this range',
	);
	await expect(page.getByText(/MC-\d · d95ad096/).first()).toBeVisible();
});

test('D57: a range of several days lists the older days in a closed list', async ({ page }) => {
	await stubApi(page);
	await page.goto('/single-story/peth?start=2026-09-07&end=2026-09-08');
	const status = page.locator('[data-slot="single-story-status"]');
	await expect(status.locator('[data-slot="status-day"]').first()).toHaveAttribute(
		'data-day',
		'2026-09-08',
	);
	const older = status.locator('[data-slot="status-older"]');
	await expect(older.locator('summary')).toHaveText('1 earlier trading day');
	await older.locator('summary').click();
	await expect(older.locator('[data-slot="status-day"][data-day="2026-09-07"]')).toBeVisible();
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
	await page.locator('[data-slot="trading-day-logic"] summary').click();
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

/** D-48 synthetic live Single Story status: TD 2026-12-15 open (and 2026-12-14 final), horizon 2026-11-30. */
function liveStatusOn(): unknown {
	return JSON.parse(
		readFileSync(
			join(SYNTHETIC, 'pipeline-live-status', 'serving-on__open-and-final.json'),
			'utf8',
		),
	);
}

function liveRow(time: string, mcId: string, action: string): Record<string, string> {
	return {
		time,
		crossnum: '1xn',
		MR: '1',
		TpPdLnum: '',
		TpPdLtime: '',
		MC_id: mcId,
		action,
		route: 'r',
		EntryType: '',
		ExitType: '',
		AQnum: '',
		AQGTAtype: '',
	};
}

const LIVE_ROWS = [
	liveRow('2026-12-14 18:02:00', 'c0ffee01-live', 'nothing'),
	liveRow('2026-12-14 19:15:00', 'c0ffee01-live', 'nothing'),
];

test.describe('live Single Story (D-48)', () => {
	test.skip(
		!existsSync(join(SYNTHETIC, 'INDEX.json')),
		'contracts/fixtures/synthetic is not present',
	);

	test('an open live day shows LIVE · provisional, the alert once (role=status), its rows, and polls every 30 s', async ({
		page,
	}) => {
		const calls = new Map<string, number>();
		await page.clock.install();
		await stubApi(page, { live: liveStatusOn(), liveRows: LIVE_ROWS, calls });
		await page.goto('/single-story/peth?start=2026-12-15&end=2026-12-15');
		const strip = page.locator('[data-slot="live-day-status"][data-day="2026-12-15"]');
		await expect(strip).toBeVisible();
		await expect(strip.getByText('LIVE · provisional')).toBeVisible();
		await expect(strip).toHaveAttribute(
			'aria-label',
			/^Live Single Story trading day 14-15 Dec \(2026-12-15\), times ET$/,
		);
		// The pipeline pills of other charts are not shown on the peth page.
		await expect(strip.locator('[data-slot="live-chart-pill"]')).toHaveCount(0);
		const alerts = page.locator('[data-slot="live-cycle-alerts"]');
		await expect(alerts).toHaveAttribute('role', 'status');
		await expect(alerts.locator('li')).toHaveCount(1);
		await expect(page.getByText('ALERT fxeth: feed start -> down (circuit_open)')).toHaveCount(
			1,
		);
		await expect(page.getByText(/ALERT ALERT/)).toHaveCount(0);
		await expect(page.locator('[data-slot="pipeline-row"]')).toHaveCount(2);
		// D57: running (fresh cycle, peth ok), latest detection = newest live row, latest HLOC = peth last bar.
		const line = page.locator('[data-slot="status-day"][data-day="2026-12-15"]');
		await expect(line).toHaveAttribute('data-state', 'running');
		await expect(line.locator('[data-slot="token-pill"]')).toHaveText('running');
		await expect(line.locator('[data-slot="token-pill"]')).toHaveAttribute(
			'data-tone',
			'success',
		);
		await expect(line.locator('[data-slot="status-detection"]')).toHaveText(
			'Latest detection 19:15 ET',
		);
		await expect(line.locator('[data-slot="status-hloc"]')).toHaveText('Latest HLOC 21:04 ET');
		await expect(line.getByRole('status')).toHaveText('peth 14-15 Dec running');

		const results = await new AxeBuilder({ page }).analyze();
		expect(results.violations.map((violation) => violation.id)).toEqual([]);

		const before = {
			status: calls.get('/api/v2/pipeline/live-status') ?? 0,
			rows: calls.get('/api/pipeline/all') ?? 0,
		};
		await page.clock.fastForward(31_000);
		await expect
			.poll(() => calls.get('/api/v2/pipeline/live-status') ?? 0)
			.toBeGreaterThan(before.status);
		await expect.poll(() => calls.get('/api/pipeline/all') ?? 0).toBeGreaterThan(before.rows);
	});

	test('D57: the final live day is final, in the neutral tone, and passes axe', async ({
		page,
	}) => {
		await stubApi(page, { live: liveStatusOn() });
		await page.goto('/single-story/peth?start=2026-12-14&end=2026-12-14');
		const line = page.locator('[data-slot="status-day"][data-day="2026-12-14"]');
		await expect(line).toHaveAttribute('data-state', 'final');
		await expect(line.locator('[data-slot="token-pill"]')).toHaveAttribute(
			'data-tone',
			'neutral',
		);
		await expect(line.locator('[data-slot="status-hloc"]')).toHaveText(
			'Latest HLOC 2026-12-14 21:04 ET',
		);
		const results = await new AxeBuilder({ page })
			.include('[data-slot="single-story-status"]')
			.analyze();
		expect(results.violations.map((violation) => violation.id)).toEqual([]);
		await page.emulateMedia({ colorScheme: 'dark' });
		const dark = await new AxeBuilder({ page })
			.include('[data-slot="single-story-status"]')
			.analyze();
		expect(dark.violations.map((violation) => violation.id)).toEqual([]);
	});

	test('serving off: the page of today (no live strip, the same rows, no polling of the rows)', async ({
		page,
	}) => {
		const calls = new Map<string, number>();
		const off = JSON.parse(
			readFileSync(join(SYNTHETIC, 'pipeline-live-status', 'serving-off.json'), 'utf8'),
		);
		await page.clock.install();
		await stubApi(page, { live: off, calls });
		await page.goto('/single-story/peth?start=2026-09-08&end=2026-09-08');
		await expect(page.getByRole('heading', { name: 'Single Story · peth' })).toBeVisible();
		await expect(page.locator('[data-slot="sst-subrow"]')).toHaveCount(9);
		expect(await countAcrossWindows(page, '[data-slot="pipeline-row"]')).toBe(47);
		await expect(page.locator('[data-slot="single-story-live"]')).toHaveCount(0);
		await expect(page.getByText('LIVE · provisional')).toHaveCount(0);
		const rows = calls.get('/api/pipeline/all') ?? 0;
		await page.clock.fastForward(31_000);
		await page.waitForTimeout(500);
		expect(calls.get('/api/pipeline/all') ?? 0).toBe(rows);
	});
});
