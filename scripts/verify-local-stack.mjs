#!/usr/bin/env node
// Verifies a RUNNING local stack (deploy/compose.local.yaml on :3100, upstream = scripts/mock-api.mjs) in a real browser.
// It starts nothing and sends nothing but GETs to the base URL. No secrets.
// Usage: node scripts/verify-local-stack.mjs        env VERIFY_BASE_URL (default http://127.0.0.1:3100)
// Exit code 0 = every check passed, 1 = at least one check failed.
// Checks per page x scheme (light, dark) x range (default, explicit nuqs `?start=&end=`):
//   no console error, no pageerror (React #418/#423/#425 included), no error state or error text in main,
//   KPI tiles with a non-zero number, no horizontal overflow at 1440 and 390 px, exactly 5 primary nav links,
//   nothing fixed to the bottom. Plus exact row counts on the explicit ranges (fixtures, D20 no cap).
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const WEB = join(HERE, '..', 'web');
const BASE = (process.env.VERIFY_BASE_URL ?? 'http://127.0.0.1:3100').replace(/\/$/, '');

const DESKTOP = { width: 1440, height: 900 };
const MOBILE = { width: 390, height: 844 };
const ERROR_TEXT = /No fixture|Failed|Something went wrong|error/i;
const HYDRATION = /Minified React error #(418|423|425)|Hydration failed|hydrat/i;

/** `explicit` uses the real nuqs range params (`start`, `end`, trading days). Pages with KPI tiles set `kpi`. */
export const PAGES = [
	{ name: 'set-story', path: '/set-story', explicit: '?start=2026-09-08&end=2026-09-08', kpi: true },
	{ name: 'single-story/peth', path: '/single-story/peth', explicit: '?start=2026-09-02&end=2026-09-02', kpi: true },
	{ name: 'tsp-log', path: '/tsp-log', explicit: '?start=2026-09-02&end=2026-09-02', kpi: true },
	{ name: 'chart', path: '/chart', explicit: '?start=2026-09-02&end=2026-09-02', kpi: false },
	{ name: 'setting', path: '/setting', explicit: '?start=2026-09-02&end=2026-09-02', kpi: false },
];

const STEP_PX = 500;
const SETTLE_MS = 60;

/** Counts each element of `selector` once while scrolling through a page whose lists are windowed (D20). */
async function countAcrossWindows(page, selector) {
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

/** Exact counts on the explicit ranges. Each returns a list of failure strings. */
const COUNT_CHECKS = {
	async 'set-story'(page) {
		const failures = [];
		const rows = await countAcrossWindows(page, '[data-slot="sst-subrow"]');
		if (rows !== 58) failures.push(`Set Story 2026-09-08 sub-rows = ${rows}, expected 58`);
		const anchor = await page
			.locator('[data-chart="fxeth"] [data-slot="sst-minute"][data-minute="2026-09-08T02:55"] [data-slot="sst-subrow"]')
			.count();
		if (anchor !== 3) failures.push(`fxeth 2026-09-08 02:55 sub-rows = ${anchor}, expected 3`);
		return failures;
	},
	async 'tsp-log'(page) {
		const failures = [];
		const label = await page.getByText('231 rows', { exact: true }).count();
		if (label < 1) failures.push('TSP Log 2026-09-02: label "231 rows" not shown');
		const rows = await countAcrossWindows(page, 'tr[data-slot="tsp-row"]');
		if (rows !== 231) failures.push(`TSP Log 2026-09-02 transaction rows = ${rows}, expected 231`);
		const grey = await countAcrossWindows(page, 'tr[data-slot="tsp-row"][data-grey="true"]');
		if (grey !== 36) failures.push(`TSP Log 2026-09-02 grey rows = ${grey}, expected 36`);
		return failures;
	},
	async 'single-story/peth'(page) {
		const failures = [];
		const grey = await countAcrossWindows(page, '[data-slot="pipeline-row"][data-grey="true"]');
		if (grey !== 26) failures.push(`Single Story peth 2026-09-02 grey carry rows = ${grey}, expected 26`);
		return failures;
	},
};

async function inspect(page, spec, vpName) {
	return page.evaluate(
		({ ERROR_SRC, wantKpi }) => {
			const errorRe = new RegExp(ERROR_SRC, 'i');
			const main = document.querySelector('main');
			const mainText = main?.innerText ?? '';
			const out = {};
			out.hasMain = Boolean(main);
			out.errorText = mainText.match(errorRe)?.[0] ?? null;
			out.alerts = [...document.querySelectorAll('main [role="alert"], main [data-slot="error-state"]')]
				.map((node) => node.textContent?.trim().slice(0, 120));
			const root = document.documentElement;
			out.overflowX = root.scrollWidth - root.clientWidth;
			out.navLinks = [...document.querySelectorAll('nav[aria-label="Primary"] a[href]')]
				.filter((a) => a.getClientRects().length > 0)
				.map((a) => a.getAttribute('href'));
			out.fixedBottom = [...document.querySelectorAll('body *')]
				.filter((el) => {
					const style = getComputedStyle(el);
					if (style.position !== 'fixed' || el.getClientRects().length === 0) return false;
					const rect = el.getBoundingClientRect();
					return style.bottom !== 'auto' && rect.bottom >= window.innerHeight - 1 && rect.height > 0;
				})
				.map((el) => `${el.tagName.toLowerCase()}[${el.getAttribute('data-slot') ?? el.className.toString().slice(0, 40)}]`);
			if (wantKpi) {
				out.kpiValues = [...document.querySelectorAll('[data-slot="kpi-tile"] dd:first-of-type')].map((dd) =>
					dd.textContent?.trim() ?? '',
				);
			}
			return out;
		},
		{ ERROR_SRC: ERROR_TEXT.source, wantKpi: spec.kpi },
	);
}

async function runOne(browser, spec, colorScheme, rangeKind, results) {
	const query = rangeKind === 'explicit' ? spec.explicit : '';
	const url = `${BASE}${spec.path}${query}`;
	const tag = `${spec.name} ${query || '(default range)'} [${colorScheme}]`;
	const fail = (message) => results.push({ tag, message });

	for (const [vpName, viewport] of [['1440', DESKTOP], ['390', MOBILE]]) {
		const context = await browser.newContext({ viewport, colorScheme });
		const page = await context.newPage();
		const consoleErrors = [];
		const pageErrors = [];
		page.on('console', (msg) => {
			if (msg.type() === 'error') consoleErrors.push(msg.text());
		});
		page.on('pageerror', (error) => pageErrors.push(error.message));
		try {
			const response = await page.goto(url, { waitUntil: 'networkidle' });
			if (!response || response.status() !== 200) fail(`@${vpName} HTTP ${response?.status()}`);
			await page.waitForSelector('main', { timeout: 15000 });
			await page.waitForTimeout(600);
			const info = await inspect(page, spec, vpName);
			if (!info.hasMain) fail(`@${vpName} no <main>`);
			if (info.errorText) fail(`@${vpName} main text matches error pattern: "${info.errorText}"`);
			if (info.alerts.length > 0) fail(`@${vpName} visible error state: ${JSON.stringify(info.alerts)}`);
			if (info.overflowX > 0) fail(`@${vpName} horizontal page overflow ${info.overflowX}px`);
			if (info.fixedBottom.length > 0) fail(`@${vpName} element fixed to the bottom: ${info.fixedBottom.join(', ')}`);
			// The primary nav is one top bar on desktop; on a phone it may sit in a sheet, so the link count is a 1440 check
			// and, when links are visible at 390, they must also be exactly 5.
			const uniqueNav = [...new Set(info.navLinks)];
			if (vpName === '1440' && uniqueNav.length !== 5) {
				fail(`@1440 nav has ${uniqueNav.length} links (${uniqueNav.join(' ')}), expected 5`);
			}
			if (vpName === '390' && uniqueNav.length > 0 && uniqueNav.length !== 5) {
				fail(`@390 visible nav has ${uniqueNav.length} links (${uniqueNav.join(' ')}), expected 5 or none`);
			}
			if (vpName === '1440' && spec.kpi) {
				const values = info.kpiValues ?? [];
				if (values.length === 0) fail('@1440 no KPI tiles');
				else if (!values.some((value) => /[1-9]/.test(value))) {
					fail(`@1440 every KPI value is zero or empty: ${JSON.stringify(values)}`);
				}
			}
			if (vpName === '1440' && rangeKind === 'explicit' && COUNT_CHECKS[spec.name]) {
				for (const message of await COUNT_CHECKS[spec.name](page)) fail(`@1440 ${message}`);
			}
		} catch (error) {
			fail(`@${vpName} exception: ${error.message}`);
		}
		for (const text of consoleErrors) {
			fail(`@${vpName} console error${HYDRATION.test(text) ? ' (HYDRATION)' : ''}: ${text.slice(0, 200)}`);
		}
		for (const text of pageErrors) {
			fail(`@${vpName} pageerror${HYDRATION.test(text) ? ' (HYDRATION)' : ''}: ${text.slice(0, 200)}`);
		}
		await context.close();
	}
	return tag;
}

async function main() {
	const webRequire = createRequire(join(WEB, 'package.json'));
	const playwright = await import(pathToFileURL(webRequire.resolve('@playwright/test')).href);
	const chromium = playwright.chromium ?? playwright.default.chromium;
	const browser = await chromium.launch();
	const results = [];
	let combos = 0;
	try {
		for (const spec of PAGES) {
			for (const colorScheme of ['light', 'dark']) {
				for (const rangeKind of ['default', 'explicit']) {
					const before = results.length;
					const tag = await runOne(browser, spec, colorScheme, rangeKind, results);
					combos += 1;
					console.log(`${results.length === before ? 'PASS' : 'FAIL'} ${tag}`);
				}
			}
		}
	} finally {
		await browser.close();
	}
	for (const { tag, message } of results) console.error(`  FAIL ${tag}: ${message}`);
	console.log(`\n${combos} page/scheme/range combinations (each at 1440 and 390 px), ${results.length} failures`);
	process.exit(results.length > 0 ? 1 : 0);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
	main().catch((error) => {
		console.error(error.message);
		process.exit(1);
	});
}
