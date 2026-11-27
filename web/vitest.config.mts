import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

/**
 * Vitest runs the unit suites under `tests/unit/` (mirrors `src/`). Playwright owns `tests/e2e/`
 * (`bun run test:e2e`), so naming only the unit directory keeps Vitest away from it.
 * `resolve.alias` mirrors the `@/*` path in tsconfig.json so value imports resolve at test time.
 * `maxWorkers: 4` and the wider timeout follow the reference repo: worker count, not code, was the
 * cause of every timeout measured there.
 */
export default defineConfig({
	resolve: {
		alias: {
			'@': fileURLToPath(new URL('./src', import.meta.url)),
		},
	},
	test: {
		include: ['tests/unit/**/*.test.{ts,tsx}'],
		setupFiles: ['tests/setup/no-waapi.ts'],
		maxWorkers: 4,
		testTimeout: 20_000,
		// A complete valid FRONTEND_ set, so importing `@/config/env` never fails inside a spec.
		env: {
			FRONTEND_ENVIRONMENT: 'development',
			FRONTEND_OASUS_API_URL: 'http://localhost:8000/api/v1',
			// Fail-closed gate (D6): the unit suites run in development with the explicit opt-out.
			FRONTEND_AUTH_DISABLED: 'true',
		},
	},
});
