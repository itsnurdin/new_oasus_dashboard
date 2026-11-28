// Counts rows of a windowed (virtualised) list by scrolling through the page. Shared by the verify-* scripts.
const STEP_PX = 500;
const SETTLE_MS = 60;

/** Counts each element of `selector` once while scrolling through a page whose lists are windowed (D20). */
export async function countAcrossWindows(page, selector) {
	const seen = new Set();
	const collect = () =>
		page.evaluate((sel) => {
			const keys = [];
			const positions = new Map();
			for (const element of document.querySelectorAll(sel)) {
				const chain = [];
				let block = null;
				for (
					let node = element.closest('[data-index]');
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
	await page.evaluate(() => window.scrollTo(0, 0));
	return seen.size;
}
