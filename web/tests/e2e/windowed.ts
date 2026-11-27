import type { Page } from '@playwright/test';

const STEP_PX = 500;
const SETTLE_MS = 60;

/**
 * Counts every element of `selector` on a page whose long lists are windowed (D20: no cap, every
 * block reachable). It scrolls the page top to bottom and records each element once, keyed by the
 * `data-index` chain of its windowed ancestors plus its position among the matches inside the
 * innermost block, so a block seen twice is not counted twice.
 */
export async function countAcrossWindows(page: Page, selector: string): Promise<number> {
	const seen = new Set<string>();
	const collect = () =>
		page.evaluate((sel) => {
			const keys: string[] = [];
			const positions = new Map<Element, number>();
			for (const element of document.querySelectorAll(sel)) {
				const chain: string[] = [];
				let block: Element | null = null;
				for (
					let node: Element | null = element.closest('[data-index]');
					node;
					node = node.parentElement?.closest('[data-index]') ?? null
				) {
					block ??= node;
					chain.unshift(node.getAttribute('data-index') ?? '');
				}
				const owner = block ?? document.body;
				const position = positions.get(owner) ?? 0;
				positions.set(owner, position + 1);
				keys.push(`${chain.join('/')}#${position}`);
			}
			return keys;
		}, selector);

	await page.evaluate(() => window.scrollTo(0, 0));
	for (let guard = 0; guard < 2000; guard += 1) {
		await page.waitForTimeout(SETTLE_MS);
		for (const key of await collect()) seen.add(key);
		const atEnd = await page.evaluate((step) => {
			const before = window.scrollY;
			window.scrollBy(0, step);
			return (
				window.scrollY === before ||
				window.scrollY + window.innerHeight >= document.documentElement.scrollHeight
			);
		}, STEP_PX);
		if (atEnd) {
			await page.waitForTimeout(SETTLE_MS);
			for (const key of await collect()) seen.add(key);
			break;
		}
	}
	return seen.size;
}
