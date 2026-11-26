import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

/**
 * Shell smoke test. Every upstream call goes through same-origin `/api/**` and is stubbed here,
 * so no backend (and never the VM) is contacted. The gate is off in the Playwright webServer env.
 */
const ZONES = { success: true, zones: [{ zone: 'Zone 1', count: 1160 }] };

async function stubApi(page: Page, status = 200, body: unknown = ZONES) {
	await page.route('**/api/**', async (route) => {
		const url = new URL(route.request().url());
		if (url.pathname === '/api/health' || url.pathname === '/api/session')
			return route.continue();
		if (url.pathname === '/api/sst/zones') {
			return route.fulfill({
				status,
				contentType: 'application/json',
				body: JSON.stringify(body),
			});
		}
		return route.fulfill({
			status: 404,
			contentType: 'application/problem+json',
			body: JSON.stringify({ type: 'about:blank', title: 'Not stubbed', status: 404 }),
		});
	});
}

test('health endpoint answers', async ({ request }) => {
	const response = await request.get('/api/health');
	expect(response.ok()).toBe(true);
	expect(await response.json()).toMatchObject({ status: 'ok' });
});

test('root redirects to Set Story', async ({ page }) => {
	await stubApi(page);
	await page.goto('/');
	await expect(page).toHaveURL(/\/set-story$/);
});

test('shell renders navigation, UTC clock and stubbed data', async ({ page }) => {
	await stubApi(page);
	await page.goto('/status');
	await expect(page.getByRole('navigation', { name: 'Primary' })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Set Story' })).toBeVisible();
	await expect(page.getByText('UTC', { exact: true })).toBeVisible();
	await expect(page.getByText('Zone 1 · 1160')).toBeVisible();

	const results = await new AxeBuilder({ page }).analyze();
	expect(results.violations.map((violation) => violation.id)).toEqual([]);
});

test('an upstream failure shows the error state, not "No data"', async ({ page }) => {
	await stubApi(page, 200, { success: false, error: 'driver text' });
	await page.goto('/status');
	await expect(page.locator('[data-slot="error-state"]')).toContainText(
		'The data service reported an error',
	);
	await expect(page.getByText('driver text')).toHaveCount(0);
});
