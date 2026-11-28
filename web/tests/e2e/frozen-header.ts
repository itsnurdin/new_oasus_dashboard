import { expect, type Page } from '@playwright/test';

const SCROLL_PAST_STRIP_PX = 1200;
const TOLERANCE_PX = 2;

/**
 * The column header strip must stay visible below the app header while the page scrolls, and
 * stay aligned with the body columns when a body scrolls sideways. Saves a screenshot when
 * E2E_SHOT_DIR is set (a name like `single-story-1440`).
 */
export async function expectFrozenHeader(page: Page, shotName: string, bodySelector: string) {
	const strip = page.locator('[data-slot="column-strip"]');
	await expect(strip).toHaveCount(1);
	await expect(strip.getByText('Time', { exact: true })).toBeVisible();

	// Scroll well past the natural place of the strip: it must not leave the screen.
	await page.evaluate((past) => {
		const element = document.querySelector('[data-slot="column-strip"]') as HTMLElement;
		const top = element.getBoundingClientRect().top + window.scrollY;
		window.scrollTo(0, top + past);
	}, SCROLL_PAST_STRIP_PX);
	await page.waitForTimeout(400);
	expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(SCROLL_PAST_STRIP_PX);

	const header = await page.locator('header').first().boundingBox();
	const box = await strip.boundingBox();
	expect(header).not.toBeNull();
	expect(box).not.toBeNull();
	expect(
		Math.abs((box?.y ?? -999) - ((header?.y ?? 0) + (header?.height ?? 0))),
	).toBeLessThanOrEqual(TOLERANCE_PX);
	await expect(strip.getByText('Time', { exact: true })).toBeInViewport();

	// Sideways: the strip follows the body and each header cell sits over its column.
	const body = page.locator(bodySelector).first();
	const scrollable = await body.evaluate((element) => element.scrollWidth > element.clientWidth);
	expect(scrollable).toBe(true);
	await body.evaluate((element) => {
		element.scrollLeft = 300;
	});
	await page.waitForTimeout(200);
	const lefts = await page.evaluate((selector) => {
		const stripElement = document.querySelector('[data-slot="column-strip"]') as HTMLElement;
		const bodyElement = document.querySelector(selector) as HTMLElement;
		return [stripElement.scrollLeft, bodyElement.scrollLeft];
	}, bodySelector);
	expect(lefts[0]).toBe(lefts[1]);
	expect(lefts[0]).toBeGreaterThan(0);
	const routeHeader = await strip.getByText('Route', { exact: true }).boundingBox();
	const routeCell = await page
		.locator(
			`${bodySelector} tbody tr[data-slot$="row"] td:nth-child(${await routeIndex(page)})`,
		)
		.first()
		.boundingBox();
	expect(Math.abs((routeHeader?.x ?? -999) - ((routeCell?.x ?? 0) + 0))).toBeLessThanOrEqual(16);

	if (process.env.E2E_SHOT_DIR) {
		await body.evaluate((element) => {
			element.scrollLeft = 0;
		});
		await page.screenshot({ path: `${process.env.E2E_SHOT_DIR}/${shotName}.png` });
	}
}

async function routeIndex(page: Page): Promise<number> {
	const labels = await page.locator('[data-slot="column-strip"] th').allTextContents();
	return labels.indexOf('Route') + 1;
}
