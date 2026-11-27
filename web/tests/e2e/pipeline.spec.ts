import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

/** TSP Log (was Pipeline): every `/api/**` call is stubbed (same-origin BFF); no backend, never the VM. */
const COLUMNS = ['time', 'crossnum', 'MR', 'AQnum', 'AQGTAtype'];
const row = (time: string, aq: string, action = '') => ({
	time,
	crossnum: '2xn1stC',
	MR: '2',
	AQnum: aq,
	AQGTAtype: action,
});
const PETH = [
	row('2026-09-08 00:02:00', '10'),
	row('2026-09-08 00:03:00', '9', 'preAQ'),
	row('2026-09-08 00:04:00', '-2.5'),
];

async function stubApi(page: Page, requests: string[] = []) {
	await page.route('**/api/**', async (route) => {
		const url = new URL(route.request().url());
		if (url.pathname === '/api/health' || url.pathname === '/api/session')
			return route.continue();
		if (url.pathname === '/api/pipeline/all') {
			requests.push(url.search);
			return route.fulfill({
				status: 200,
				json: {
					data: { aeth: [], abtc: [], peth: PETH, pbtc: [PETH[0]], fxeth: [], fxbtc: [] },
					pairs: ['aeth', 'abtc', 'peth', 'pbtc', 'fxeth', 'fxbtc'],
					columns: COLUMNS,
					date_from: url.searchParams.get('date_from'),
					date_to: url.searchParams.get('date_to'),
					total: 4,
				},
			});
		}
		if (url.pathname === '/api/sst/dates') {
			return route.fulfill({ status: 200, json: { success: true, dates: ['2026-09-09'] } });
		}
		return route.fulfill({
			status: 404,
			contentType: 'application/problem+json',
			body: JSON.stringify({ type: 'about:blank', title: 'Not stubbed', status: 404 }),
		});
	});
}

test('pipeline shows chart tabs with counts and the dynamic columns', async ({ page }) => {
	const requests: string[] = [];
	await stubApi(page, requests);
	await page.goto('/tsp-log?chart=peth&start=2026-09-09&end=2026-09-09');
	await expect(page.getByRole('tab', { name: /peth/ })).toContainText('3');
	await expect(page.getByRole('columnheader', { name: 'AQGTAtype' })).toBeVisible();
	await expect(page.getByRole('cell', { name: 'preAQ' })).toBeVisible();
	expect(requests[0]).toContain('date_from=2026-09-08');
	expect(requests[0]).toContain('date_to=2026-09-09');
	expect(requests[0]).toContain('limit=5000');

	const results = await new AxeBuilder({ page }).analyze();
	expect(results.violations.map((violation) => violation.id)).toEqual([]);
});

test('pipeline sorts AQnum as a number', async ({ page }) => {
	await stubApi(page);
	await page.goto('/tsp-log?chart=peth&start=2026-09-09&end=2026-09-09');
	await page.getByRole('button', { name: 'AQnum' }).click();
	const firstAq = page.locator('tbody tr[data-index="0"] td').nth(3);
	await expect(firstAq).toHaveText('-2.5');
});

test('an inverted range in the URL is swapped, not rejected', async ({ page }) => {
	const requests: string[] = [];
	await stubApi(page, requests);
	await page.goto('/tsp-log?start=2026-09-09&end=2026-09-08');
	await expect(page.getByLabel('Start day')).toHaveValue('2026-09-08');
	await expect(page.getByLabel('End day')).toHaveValue('2026-09-09');
	await expect.poll(() => requests.length).toBeGreaterThan(0);
	expect(requests[0]).toContain('date_from=2026-09-07');
});
