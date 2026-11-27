import { afterEach, describe, expect, it, vi } from 'vitest';

describe('instrumentation register()', () => {
	afterEach(() => {
		vi.unstubAllEnvs();
		vi.resetModules();
	});

	it('refuses to start a production server without hash and secret', async () => {
		vi.resetModules();
		vi.stubEnv('NEXT_RUNTIME', 'nodejs');
		vi.stubEnv('FRONTEND_ENVIRONMENT', 'production');
		vi.stubEnv('FRONTEND_OASUS_ACCESS_HASH', '');
		vi.stubEnv('FRONTEND_SESSION_SECRET', '');
		vi.stubEnv('FRONTEND_AUTH_DISABLED', '');
		const exit = vi.spyOn(process, 'exit').mockImplementation((() => undefined) as never);
		const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
		const { register } = await import('@/instrumentation');
		await register();
		// Next swallows an error thrown from register(), so the process must exit itself (fail-closed).
		expect(exit).toHaveBeenCalledWith(1);
		expect(String(logged.mock.calls[0]?.[0])).toMatch(/Invalid environment variables/);
		exit.mockRestore();
		logged.mockRestore();
	});

	it('starts a development server with the explicit opt-out', async () => {
		vi.resetModules();
		vi.stubEnv('NEXT_RUNTIME', 'nodejs');
		vi.stubEnv('FRONTEND_ENVIRONMENT', 'development');
		vi.stubEnv('FRONTEND_AUTH_DISABLED', 'true');
		const { register } = await import('@/instrumentation');
		await expect(register()).resolves.toBeUndefined();
	});

	it('does not load the env validator in the edge runtime', async () => {
		vi.resetModules();
		vi.stubEnv('NEXT_RUNTIME', 'edge');
		vi.stubEnv('FRONTEND_ENVIRONMENT', 'production');
		vi.stubEnv('FRONTEND_OASUS_ACCESS_HASH', '');
		vi.stubEnv('FRONTEND_SESSION_SECRET', '');
		vi.stubEnv('FRONTEND_AUTH_DISABLED', '');
		const { register } = await import('@/instrumentation');
		await expect(register()).resolves.toBeUndefined();
	});
});
