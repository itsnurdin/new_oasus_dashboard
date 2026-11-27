#!/usr/bin/env node
// Visits a RUNNING dashboard (it starts nothing) and saves full-page PNGs, light and dark.
// Usage: node scripts/screenshots.mjs [--out <dir>]    env SCREENSHOT_BASE_URL (default http://127.0.0.1:3000)
// Start the app first with `bun run dev:mock` (web/): it disables the password gate.
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const WEB = join(HERE, '..', 'web');
const baseUrl = (process.env.SCREENSHOT_BASE_URL ?? 'http://127.0.0.1:3000').replace(/\/$/, '');

const DESKTOP = { width: 1440, height: 900 };
const MOBILE = { width: 390, height: 844 };

export const PAGES = [
	{ name: 'set-story', path: '/set-story?day=2026-09-08', viewports: { desktop: DESKTOP, mobile: MOBILE } },
	{ name: 'single-story-pbtc', path: '/single-story/pbtc', viewports: { desktop: DESKTOP } },
	{ name: 'tsp-log', path: '/tsp-log', viewports: { desktop: DESKTOP } },
	{ name: 'chart', path: '/chart', viewports: { desktop: DESKTOP } },
	{ name: 'setting', path: '/setting', viewports: { desktop: DESKTOP } },
	{ name: 'crypto-test-newyork-pbtc', path: '/crypto-test?tz=newyork&chart=pbtc', viewports: { desktop: DESKTOP } },
	{
		name: 'pipeline-peth',
		path: '/pipeline?chart=peth&from=2026-09-01&to=2026-09-30',
		viewports: { desktop: DESKTOP },
	},
];
const SCHEMES = ['light', 'dark'];

export function parseOut(argv) {
	const i = argv.indexOf('--out');
	if (i === -1) return join(WEB, 'test-results', 'screens');
	const value = argv[i + 1];
	if (!value || value.startsWith('--')) throw new Error('--out needs a directory');
	return resolve(value);
}

async function main() {
	const out = parseOut(process.argv.slice(2));
	mkdirSync(out, { recursive: true });
	const webRequire = createRequire(join(WEB, 'package.json'));
	const playwright = await import(pathToFileURL(webRequire.resolve('@playwright/test')).href);
	// The package is CommonJS: named exports are missing when the static analysis fails, so fall back to default.
	const chromium = playwright.chromium ?? playwright.default.chromium;
	const browser = await chromium.launch();
	let failures = 0;
	try {
		for (const page of PAGES) {
			for (const [vpName, viewport] of Object.entries(page.viewports)) {
				for (const colorScheme of SCHEMES) {
					const context = await browser.newContext({ viewport, colorScheme });
					const tab = await context.newPage();
					const file = join(out, `${page.name}-${vpName}-${colorScheme}.png`);
					try {
						const res = await tab.goto(`${baseUrl}${page.path}`, { waitUntil: 'networkidle' });
						await tab.screenshot({ path: file, fullPage: true });
						console.log(`${res?.status() ?? '?'} ${page.path} [${vpName}/${colorScheme}] -> ${file}`);
					} catch (error) {
						failures += 1;
						console.error(`FAIL ${page.path} [${vpName}/${colorScheme}]: ${error.message}`);
					} finally {
						await context.close();
					}
				}
			}
		}
	} finally {
		await browser.close();
	}
	process.exit(failures > 0 ? 1 : 0);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
	main().catch((error) => {
		console.error(error.message);
		process.exit(1);
	});
}
