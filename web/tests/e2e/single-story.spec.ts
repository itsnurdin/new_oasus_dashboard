import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

/** Single Story: every `/api/**` call is stubbed (same-origin BFF); no backend, never the VM. */
const ROW = {
	crossnum: '2xn1stC',
	mr: 'MCEND',
	mc_id: '300ce0b6',
	entrytype: null,
	exittype: 'SA(c)-MCEND',
	aqgtatype: 'GTA MR1-SVA4',
	action: 'Void_F01',
	route: '2ndC:- route:left',
	tppdlnum: 'C5',
	tppdltime: '2026-09-08 09:32:00',
};
const HISTORY = {
	pair: 'poly-ethusd',
	data: [
		{ ...ROW, time: '2026-09-08 09:55:00', aqnum: 2.97 },
		{ ...ROW, time: '2026-09-07 18:10:00', aqnum: null, action: 'MagBuy' },
	],
	timestamp: '2026-09-08T10:00:00',
	count: 2,
};

async function stubApi(page: Page) {
	await page.route('**/api/**', async (route) => {
		const url = new URL(route.request().url());
		if (url.pathname === '/api/health' || url.pathname === '/api/session')
			return route.continue();
		if (url.pathname === '/api/pairs/poly-ethusd/history') {
			return route.fulfill({ status: 200, json: HISTORY });
		}
		return route.fulfill({
			status: 404,
			contentType: 'application/problem+json',
			body: JSON.stringify({ type: 'about:blank', title: 'Not stubbed', status: 404 }),
		});
	});
}

test('single story shows the latest-row hero and the history with day context', async ({
	page,
}) => {
	await stubApi(page);
	await page.goto('/single-story/peth');
	await expect(page.getByRole('heading', { name: 'Single Story · peth' })).toBeVisible();
	await expect(page.getByText('peth · latest row')).toBeVisible();
	await expect(page.getByText('7-8 Sep (2026-09-08)')).toBeVisible();
	await expect(page.getByRole('cell', { name: /2026-09-07 18:10:00/ })).toBeVisible();

	const results = await new AxeBuilder({ page }).analyze();
	expect(results.violations.map((violation) => violation.id)).toEqual([]);
});

test('single story search filters the history through the URL', async ({ page }) => {
	await stubApi(page);
	await page.goto('/single-story/peth?q=MagBuy&limit=10');
	await expect(page.getByText('1 of 2 rows', { exact: false })).toBeVisible();
});

test('an unknown chart renders the not-found page', async ({ page }) => {
	await stubApi(page);
	// The (dashboard) loading boundary streams, so Next answers 200 and renders not-found.tsx.
	await page.goto('/single-story/xbtc');
	await expect(page.getByText('Page not found')).toBeVisible();
});

test('the tz switch keeps the New York wire time, labels the zone and shows the derived UTC', async ({
	page,
}) => {
	await stubApi(page);
	await page.goto('/single-story/peth?tz=newyork');
	await expect(
		page.getByRole('columnheader', { name: /New York \(E[SD]T, UTC-[45]\)/ }),
	).toBeVisible();
	await expect(page.locator('[data-slot="local-time"]').first()).toContainText(
		'2026-09-08 09:55:00',
	);
	// 09:55 New York in September is EDT (UTC-4) = 13:55 UTC.
	await expect(page.locator('[data-slot="utc-time"]').first()).toContainText(
		'2026-09-08 13:55:00 UTC',
	);

	await page.getByRole('button', { name: 'rio' }).click();
	await expect(page).toHaveURL(/tz=rio/);
	await expect(page.getByRole('columnheader', { name: /Rio \(UTC-3\)/ })).toBeVisible();
	await expect(page.locator('[data-slot="local-time"]').first()).toContainText(
		'2026-09-08 10:55:00',
	);
	await expect(page.locator('[data-slot="utc-time"]').first()).toContainText(
		'2026-09-08 13:55:00 UTC',
	);
});

test('the UTC label stays on every row while the tz switch changes (D16)', async ({ page }) => {
	await stubApi(page);
	await page.goto('/single-story/peth');
	const utcCells = page.locator('[data-slot="utc-time"]');
	const expectUtcLabels = async () => {
		await expect(utcCells).toHaveCount(2);
		await expect(utcCells.first()).toContainText('2026-09-08 13:55:00 UTC');
		await expect(utcCells.nth(1)).toContainText('2026-09-07 22:10:00 UTC');
	};
	await expectUtcLabels();
	for (const tz of ['rio', 'mexico', 'newyork']) {
		await page.getByRole('button', { name: tz }).click();
		await expect(page).toHaveURL(tz === 'newyork' ? /^(?!.*tz=)/ : new RegExp(`tz=${tz}`));
		await expectUtcLabels();
	}
});
