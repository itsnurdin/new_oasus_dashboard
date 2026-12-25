import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

/**
 * D-62 eight zones, end to end with every `/api/**` call stubbed (no backend, never the VM). Zone 3.5 is the dotted zone
 * whose day [D 08:00, D+1 08:00) and execute time 16:00-02:00 cross midnight; Zone 1.5 is a zone without any record.
 */
const SYNTHETIC = join(process.cwd(), '..', 'contracts', 'fixtures', 'synthetic');
const read = (path: string) => JSON.parse(readFileSync(join(SYNTHETIC, path), 'utf8'));
const CHART_IDS = ['peth', 'pbtc', 'fxeth', 'fxbtc', 'aeth', 'abtc'];
const PAIRS = [
	'poly-ethusd',
	'poly-btcusd',
	'fx-ethusd',
	'fx-btcusd',
	'amarket-ethusd',
	'amarket-btcusd',
];
const DAY = '2026-09-08';
const ZONE = 'Zone 3.5';
const NOTE_35 =
	'Zone 3.5 · Zone 3.5 window 08:00 -> 16:00 -> 08:00 ET · Prezone 08:00-15:59, Postzone 16:00-07:59 (real execute 16:00-02:00, extra time 02:01-07:59)';

const record = (id: number, timestamp: string, story: string) => ({
	id,
	timestamp,
	date: timestamp.slice(0, 10),
	story_action: story,
	type: 'FrA',
	detection_zone: 'Postzone',
	status: 'None',
	pips: 1.5,
	aq_num: 1,
	aq_type: 'FrA1',
	action: 'Action Close',
	glossary: [],
});

const RECORDS = [
	record(950002, '2026-09-09T00:30:00+00:00', 'FrA2-nMR AC'),
	record(950001, '2026-09-08T23:50:00+00:00', 'FrA1-nMR AC'),
];

function grouped(zone: string | null, day: string | null) {
	const served = zone === ZONE && day === DAY;
	return {
		success: true,
		pairs_count: PAIRS.length,
		data: PAIRS.map((pair, index) => {
			const records = served && index === 0 ? RECORDS : [];
			return { pair, zone: zone ?? 'Zone 1', records, status: 'None', count: records.length };
		}),
	};
}

async function stubApi(page: Page, zoneCalls: string[] = []) {
	await page.route('**/api/**', async (route) => {
		const url = new URL(route.request().url());
		if (url.pathname === '/api/health' || url.pathname === '/api/session')
			return route.continue();
		const json = (body: unknown) =>
			route.fulfill({
				status: 200,
				contentType: 'application/json',
				body: JSON.stringify(body),
			});
		const zone = url.searchParams.get('zone');
		if (zone !== null) zoneCalls.push(`${url.pathname} ${zone}`);
		if (url.pathname === '/api/sst/zones')
			return json({
				success: true,
				zones: [
					{ zone: 'Zone 1', count: 1160 },
					{ zone: ZONE, count: 2 },
				],
			});
		if (url.pathname === '/api/sst/dates')
			return json({ success: true, dates: zone === 'Zone 1.5' ? [] : [DAY] });
		if (url.pathname === '/api/sst/grouped')
			return json(grouped(zone, url.searchParams.get('date_filter')));
		if (url.pathname === '/api/v2/sst/live-status' && zone === ZONE) {
			const body = read('sst-live-status/zone3__open-and-final.json');
			body.meta.zone = ZONE;
			const day = body.data.days[0];
			// Healthy charts only: the state pills have their own specs, this one is about the zone.
			const charts = day.charts.map((chart: object) => ({
				...chart,
				state: 'ok',
				reason: null,
			}));
			body.data.days = [{ ...day, trading_day: DAY, charts, alerts: [] }];
			body.meta.total = 1;
			return json(body);
		}
		if (url.pathname === '/api/pipeline/all')
			return json({
				data: Object.fromEntries(CHART_IDS.map((chart) => [chart, []])),
				pairs: CHART_IDS,
				columns: [],
				date_from: url.searchParams.get('date_from'),
				date_to: url.searchParams.get('date_to'),
				total: 0,
			});
		if (url.pathname === '/api/v2/pairs/peth/candles' && zone === ZONE)
			return json(read('candles/peth__tf15__zone-35.json'));
		return route.fulfill({
			status: 404,
			contentType: 'application/problem+json',
			body: JSON.stringify({ type: 'about:blank', title: 'Not stubbed', status: 404 }),
		});
	});
}

test('the dropdown lists the eight zones and picks a dotted one that crosses midnight', async ({
	page,
}) => {
	const calls: string[] = [];
	await stubApi(page, calls);
	await page.goto(`/set-story?day=${DAY}`);
	await page.getByRole('combobox', { name: 'Dataset zone' }).click();
	const options = page.getByRole('option');
	await expect(options).toHaveText([
		/^Zone 0no data$/,
		/^Zone 0\.5no data$/,
		/^Zone 11,160 rows$/,
		/^Zone 1\.5no data$/,
		/^Zone 2no data$/,
		/^Zone 2\.5no data$/,
		/^Zone 3no data$/,
		/^Zone 3\.52 rows$/,
	]);
	await options.filter({ hasText: 'Zone 3.5' }).click();
	await expect(page).toHaveURL(/zone=Zone(\+|%20)3\.5/);
	await expect(page.locator('[data-slot="zone-context-note"]')).toHaveText(NOTE_35);
	await expect(page.getByText('FrA1-nMR AC').first()).toBeVisible();
	await expect(page.getByText('FrA2-nMR AC').first()).toBeVisible();
	await expect(page.locator('[data-slot="live-day-status"]').first()).toContainText('LIVE');
	await expect(page.locator('[data-slot="zone-unknown-note"]')).toHaveCount(0);
	expect(calls).toContain(`/api/sst/grouped ${ZONE}`);
	expect(calls).toContain(`/api/v2/sst/live-status ${ZONE}`);

	const results = await new AxeBuilder({ page }).analyze();
	expect(results.violations.map((violation) => violation.id)).toEqual([]);
});

test('the chart of Zone 3.5 draws the candles on both sides of midnight', async ({ page }) => {
	await stubApi(page);
	await page.goto(`/chart?start=${DAY}&end=${DAY}&zone=Zone+3.5`);
	await expect(
		page.getByRole('figure', { name: /Chart peth, 8 Sep, Zone 3\.5, times in ET, 7 candles/ }),
	).toBeVisible();
	await expect(page.locator('[data-slot="zone-context-note"]')).toHaveText(NOTE_35);
});

for (const path of ['/set-story', '/single-story/peth', '/tsp-log', '/chart']) {
	test(`${path} of a zone without data says so`, async ({ page }) => {
		await stubApi(page);
		await page.goto(`${path}?zone=Zone+1.5`);
		await expect(page.locator('[data-slot="zone-unknown-note"]')).toHaveText(
			'Zone 1.5 has no data yet: it is not in the zone list, so no records are served for it.',
		);
		await expect(page.locator('[data-slot="zone-context-note"]')).toContainText(
			'real execute 04:00-14:00',
		);
	});
}
