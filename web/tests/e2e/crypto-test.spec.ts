import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

/** Crypto Test: every `/api/**` call is stubbed (same-origin BFF); no backend, never the VM. */
const ROW = {
	time: '2025-06-07 22:47:00',
	crossnum: '3xn2ndC',
	mr: 'MCEND',
	mc_id: '45c7a030',
	entrytype: null,
	exittype: null,
	aqnum: -4.8,
	aqgtatype: 'GTA MR1-SVA4',
	action: 'void_F01',
	route: '2ndC:- route:right',
	tppdlnum: '5',
	tppdltime: '2025-06-07 22:17:00',
};
const EMPTY = {
	poly_ethusd: [],
	poly_btcusd: [],
	fx_ethusd: [],
	fx_btcusd: [],
	amarkets_ethusd: [],
	amarkets_btcusd: [],
};

async function stubApi(page: Page) {
	await page.route('**/api/**', async (route) => {
		const url = new URL(route.request().url());
		if (url.pathname === '/api/health' || url.pathname === '/api/session')
			return route.continue();
		if (url.pathname === '/api/crypto-test/newyork') {
			return route.fulfill({
				status: 200,
				json: { data: { ...EMPTY, poly_btcusd: [ROW] }, timezone: 'newyork', count: 1 },
			});
		}
		if (url.pathname === '/api/crypto-test/rio') {
			return route.fulfill({
				status: 200,
				json: { data: { ...EMPTY, poly_btcusd: [ROW] }, timezone: 'rio', count: 1 },
			});
		}
		if (url.pathname === '/api/crypto-test/mexico') {
			return route.fulfill({
				status: 200,
				json: { data: EMPTY, timezone: 'mexico', count: 0 },
			});
		}
		return route.fulfill({
			status: 404,
			contentType: 'application/problem+json',
			body: JSON.stringify({ type: 'about:blank', title: 'Not stubbed', status: 404 }),
		});
	});
}

test('crypto test shows the pbtc rows with the UTC zone rule of the New York wall clock', async ({
	page,
}) => {
	await stubApi(page);
	await page.goto('/crypto-test?tz=newyork&chart=pbtc');
	await expect(page.getByText('pbtc · newyork')).toBeVisible();
	// 22:47 New York in June is EDT = 02:47 UTC, PostZone (01:00-16:59 UTC).
	await expect(page.getByRole('cell', { name: 'PostZone' })).toBeVisible();
	await expect(page.getByText('Eggva').first()).toBeVisible();

	const results = await new AxeBuilder({ page }).analyze();
	expect(results.violations.map((violation) => violation.id)).toEqual([]);
});

test('an empty timezone variant says so', async ({ page }) => {
	await stubApi(page);
	await page.goto('/crypto-test?tz=mexico');
	await expect(page.getByText('No data for mexico')).toBeVisible();
});

test('the tz switch shows the wire time verbatim with the zone label and the derived UTC', async ({
	page,
}) => {
	await stubApi(page);
	await page.goto('/crypto-test?tz=newyork&chart=pbtc');
	await expect(
		page.getByRole('columnheader', { name: /New York \(E[SD]T, UTC-[45]\)/ }),
	).toBeVisible();
	await expect(page.locator('[data-slot="local-time"]').first()).toContainText(
		'2025-06-07 22:47:00',
	);
	await expect(page.locator('[data-slot="utc-time"]').first()).toContainText(
		'2025-06-08 02:47:00 UTC',
	);

	await page.getByRole('button', { name: 'rio' }).click();
	await expect(page).toHaveURL(/tz=rio/);
	await expect(page.getByRole('columnheader', { name: /Rio \(UTC-3\)/ })).toBeVisible();
	await expect(page.locator('[data-slot="local-time"]').first()).toContainText(
		'2025-06-07 22:47:00',
	);
	await expect(page.locator('[data-slot="utc-time"]').first()).toContainText(
		'2025-06-08 01:47:00 UTC',
	);
});
