import { afterEach, describe, expect, it, vi } from 'vitest';
import { authConfigIssues } from '@/config/auth-config';
import { deriveBehaviour } from '@/config/behaviour';
import { frontendEnvironments } from '@/config/env';

const HASH = 'scrypt$c2FsdA$aGFzaA';
const SECRET = `${crypto.randomUUID()}${crypto.randomUUID()}`;

describe('FRONTEND_ENVIRONMENT=loopback (P4 parallel run over an SSH tunnel)', () => {
	afterEach(() => {
		vi.unstubAllEnvs();
		vi.resetModules();
	});

	it('is a declared environment', () => {
		expect(frontendEnvironments).toContain('loopback');
	});

	it('behaves like DEPLOYED except for the three http-hostile flags', () => {
		expect(deriveBehaviour('loopback')).toEqual({
			secureCookies: false,
			hsts: false,
			devCsp: false,
			winners: false,
			devtools: false,
		});
		expect(deriveBehaviour('production')).toEqual({
			secureCookies: true,
			hsts: true,
			devCsp: false,
			winners: false,
			devtools: false,
		});
	});

	it('requires the password gate exactly like production', () => {
		const issues = authConfigIssues({
			environment: 'loopback',
			hash: undefined,
			secret: undefined,
		});
		expect(issues.map((i) => i.path).sort()).toEqual([
			'FRONTEND_OASUS_ACCESS_HASH',
			'FRONTEND_SESSION_SECRET',
		]);
		expect(
			authConfigIssues({ environment: 'loopback', hash: HASH, secret: 'short' }),
		).toHaveLength(1);
		expect(authConfigIssues({ environment: 'loopback', hash: HASH, secret: SECRET })).toEqual(
			[],
		);
	});

	it('rejects the FRONTEND_AUTH_DISABLED opt-out', () => {
		const issues = authConfigIssues({
			environment: 'loopback',
			hash: undefined,
			secret: undefined,
			authDisabled: 'true',
		});
		expect(issues.map((i) => i.path)).toEqual(['FRONTEND_AUTH_DISABLED']);
	});

	it('refuses to boot without hash and secret', async () => {
		vi.resetModules();
		vi.stubEnv('FRONTEND_ENVIRONMENT', 'loopback');
		vi.stubEnv('FRONTEND_OASUS_API_URL', 'http://127.0.0.1:8000/api/v1');
		vi.stubEnv('FRONTEND_OASUS_ACCESS_HASH', '');
		vi.stubEnv('FRONTEND_SESSION_SECRET', '');
		vi.stubEnv('FRONTEND_AUTH_DISABLED', '');
		await expect(import('@/config/env')).rejects.toThrow(/Invalid environment variables/);
	});

	it('refuses to boot with the opt-out', async () => {
		vi.resetModules();
		vi.stubEnv('FRONTEND_ENVIRONMENT', 'loopback');
		vi.stubEnv('FRONTEND_OASUS_API_URL', 'http://127.0.0.1:8000/api/v1');
		vi.stubEnv('FRONTEND_OASUS_ACCESS_HASH', HASH);
		vi.stubEnv('FRONTEND_SESSION_SECRET', SECRET);
		vi.stubEnv('FRONTEND_AUTH_DISABLED', 'true');
		await expect(import('@/config/env')).rejects.toThrow(/Invalid environment variables/);
	});

	it('the app exits 1 at start without the gate (instrumentation)', async () => {
		vi.resetModules();
		vi.stubEnv('NEXT_RUNTIME', 'nodejs');
		vi.stubEnv('FRONTEND_ENVIRONMENT', 'loopback');
		vi.stubEnv('FRONTEND_OASUS_API_URL', 'http://127.0.0.1:8000/api/v1');
		vi.stubEnv('FRONTEND_OASUS_ACCESS_HASH', '');
		vi.stubEnv('FRONTEND_SESSION_SECRET', '');
		vi.stubEnv('FRONTEND_AUTH_DISABLED', '');
		const exit = vi.spyOn(process, 'exit').mockImplementation((() => undefined) as never);
		const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
		const { register } = await import('@/instrumentation');
		await register();
		expect(exit).toHaveBeenCalledWith(1);
		exit.mockRestore();
		logged.mockRestore();
	});
});
