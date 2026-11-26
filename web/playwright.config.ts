import { defineConfig, devices } from '@playwright/test';

/**
 * Playwright E2E config. Specs live in `tests/e2e/` and stub every `/api/**` call with
 * `page.route`, so no backend (and never the VM) is contacted. The dev server is reused when it
 * is already running. The Chromium flags avoid the headless-shell GPU crash seen on Windows
 * (exit 0xC0000005), as in the reference repo.
 */
const PORT = Number(process.env.E2E_PORT ?? 3000);
const BASE_URL = `http://localhost:${PORT}`;

export default defineConfig({
	testDir: './tests/e2e',
	fullyParallel: true,
	use: {
		baseURL: BASE_URL,
		trace: 'on-first-retry',
	},
	projects: [
		{
			name: 'chromium',
			use: {
				...devices['Desktop Chrome'],
				launchOptions: {
					args: ['--disable-gpu', '--disable-software-rasterizer', '--disable-dev-shm-usage'],
				},
			},
		},
	],
	webServer: {
		command: `bun dev --port ${PORT}`,
		url: BASE_URL,
		reuseExistingServer: true,
		timeout: 120_000,
		env: {
			FRONTEND_ENVIRONMENT: 'development',
			FRONTEND_OASUS_API_URL: 'http://127.0.0.1:9/api/v1',
		},
	},
});
