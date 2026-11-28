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

test('shell renders one top nav of five links, the desk aside and stubbed data', async ({
	page,
}) => {
	await stubApi(page);
	await page.goto('/status');
	await expect(page.getByRole('navigation', { name: 'Primary' })).toBeVisible();
	const nav = page.getByRole('navigation', { name: 'Primary' });
	await expect(nav.getByRole('link')).toHaveText([
		'Set Story',
		'Single Story',
		'TSP Log',
		'Chart',
		'Setting',
	]);
	await expect(page.getByRole('tablist')).toHaveCount(0);
	await expect(page.getByRole('complementary', { name: 'TelemetryDesk' })).toBeVisible();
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

test('the TelemetryDesk hides from its own button and the choice survives a reload', async ({
	page,
}) => {
	await stubApi(page);
	await page.goto('/status');
	const desk = page.getByRole('complementary', { name: 'TelemetryDesk' });
	await expect(desk).toBeVisible();
	await desk.getByRole('button', { name: 'Hide TelemetryDesk' }).click();
	await expect(desk).toHaveCount(0);
	await page.reload();
	await expect(page.getByRole('complementary', { name: 'TelemetryDesk' })).toHaveCount(0);
	await page.getByRole('button', { name: 'TelemetryDesk', exact: true }).click();
	await expect(page.getByRole('complementary', { name: 'TelemetryDesk' })).toBeVisible();
});

test('/pipeline redirects to /single-story; Chart and Setting render their page head', async ({
	page,
}) => {
	await stubApi(page);
	await page.goto('/pipeline');
	await expect(page).toHaveURL(/\/single-story$/);
	await page.goto('/chart');
	await expect(page.getByRole('heading', { level: 1, name: 'Chart' })).toBeVisible();
	await page.goto('/setting');
	await expect(page.getByRole('heading', { level: 1, name: 'Setting' })).toBeVisible();
});
