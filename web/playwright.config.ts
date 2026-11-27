import { randomBytes, scryptSync } from 'node:crypto';
import { defineConfig, devices } from '@playwright/test';

/**
 * Playwright E2E config. Specs live in `tests/e2e/` and stub every `/api/**` call with
 * `page.route`, so no backend (and never the VM) is contacted. The dev servers are reused when
 * already running. The Chromium flags avoid the headless-shell GPU crash seen on Windows
 * (exit 0xC0000005), as in the reference repo.
 *
 * Two projects, two servers (decision D6, fail-closed gate):
 * - `chromium`: development with the explicit opt-out FRONTEND_AUTH_DISABLED=true (port 3000).
 * - `gate-on`: the gate ON (port 3001) with a dummy password, hash and secret generated here at
 *   test time. Nothing is committed. `??=` keeps the values stable across Playwright workers,
 *   which reload this file and inherit the main process environment.
 */
const PORT = Number(process.env.E2E_PORT ?? 3000);
const GATE_PORT = Number(process.env.E2E_GATE_PORT ?? 3001);
const BASE_URL = `http://localhost:${PORT}`;
const GATE_URL = `http://localhost:${GATE_PORT}`;

process.env.E2E_GATE_PASSWORD ??= randomBytes(18).toString('base64url');
process.env.E2E_GATE_SECRET ??= randomBytes(32).toString('base64url');
const gatePassword = process.env.E2E_GATE_PASSWORD;
const gateSecret = process.env.E2E_GATE_SECRET;
if (!process.env.E2E_GATE_HASH) {
	// Same format and parameters as src/lib/auth/password.ts (scrypt$<salt>$<hash>, N=16384 r=8 p=1).
	const salt = randomBytes(16);
	const key = scryptSync(gatePassword, salt, 32, {
		N: 16384,
		r: 8,
		p: 1,
		maxmem: 64 * 1024 * 1024,
	});
	process.env.E2E_GATE_HASH = `scrypt$${salt.toString('base64url')}$${key.toString('base64url')}`;
}
const gateHash = process.env.E2E_GATE_HASH;

const CHROMIUM = {
	...devices['Desktop Chrome'],
	launchOptions: {
		args: ['--disable-gpu', '--disable-software-rasterizer', '--disable-dev-shm-usage'],
	},
};

export default defineConfig({
	testDir: './tests/e2e',
	fullyParallel: true,
	forbidOnly: !!process.env.CI,
	use: { baseURL: BASE_URL, trace: 'on-first-retry' },
	projects: [
		{ name: 'chromium', testIgnore: /gate\/.*\.spec\.ts$/, use: CHROMIUM },
		{
			name: 'gate-on',
			testMatch: /gate\/.*\.spec\.ts$/,
			use: { ...CHROMIUM, baseURL: GATE_URL },
		},
	],
	webServer: [
		{
			command: `bun dev --port ${PORT}`,
			url: BASE_URL,
			reuseExistingServer: !process.env.CI,
			timeout: 120_000,
			env: {
				FRONTEND_ENVIRONMENT: 'development',
				FRONTEND_OASUS_API_URL: 'http://127.0.0.1:9/api/v1',
				FRONTEND_AUTH_DISABLED: 'true',
				FRONTEND_OASUS_ACCESS_HASH: '',
				FRONTEND_SESSION_SECRET: '',
			},
		},
		{
			command: `bun dev --port ${GATE_PORT}`,
			url: `${GATE_URL}/api/health`,
			reuseExistingServer: !process.env.CI,
			timeout: 120_000,
			env: {
				NEXT_DIST_DIR: '.next-e2e-gate',
				FRONTEND_ENVIRONMENT: 'development',
				FRONTEND_OASUS_API_URL: 'http://127.0.0.1:9/api/v1',
				FRONTEND_AUTH_DISABLED: '',
				FRONTEND_OASUS_ACCESS_HASH: gateHash,
				FRONTEND_SESSION_SECRET: gateSecret,
			},
		},
	],
});
