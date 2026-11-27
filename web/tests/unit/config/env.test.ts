import { afterEach, describe, expect, it, vi } from 'vitest';
import { authConfigIssues } from '@/config/auth-config';

// Dummy values generated at test time; nothing here is a real secret.
const HASH = 'scrypt$c2FsdA$aGFzaA';
const SECRET = `${crypto.randomUUID()}${crypto.randomUUID()}`;

describe('authConfigIssues (fail-closed gate, decision D6)', () => {
	it.each(['production', 'staging'] as const)(
		'%s with hash and a 32+ char secret is valid',
		(environment) => {
			expect(
				authConfigIssues({
					environment,
					hash: HASH,
					secret: SECRET,
					authDisabled: undefined,
				}),
			).toEqual([]);
		},
	);

	it.each(['production', 'staging'] as const)(
		'%s without hash and secret is refused',
		(environment) => {
			const issues = authConfigIssues({ environment, hash: undefined, secret: undefined });
			expect(issues.map((issue) => issue.path)).toEqual([
				'FRONTEND_OASUS_ACCESS_HASH',
				'FRONTEND_SESSION_SECRET',
			]);
		},
	);

	it('refuses a secret without a hash', () => {
		const issues = authConfigIssues({
			environment: 'production',
			hash: undefined,
			secret: SECRET,
		});
		expect(issues.map((issue) => issue.path)).toEqual(['FRONTEND_OASUS_ACCESS_HASH']);
	});

	it('refuses a hash without a secret', () => {
		const issues = authConfigIssues({
			environment: 'production',
			hash: HASH,
			secret: undefined,
		});
		expect(issues.map((issue) => issue.path)).toEqual(['FRONTEND_SESSION_SECRET']);
	});

	it('refuses a secret shorter than 32 characters', () => {
		const issues = authConfigIssues({ environment: 'production', hash: HASH, secret: 'short' });
		expect(issues.map((issue) => issue.path)).toEqual(['FRONTEND_SESSION_SECRET']);
	});

	it('development without the opt-out also needs the gate (fail closed)', () => {
		expect(
			authConfigIssues({ environment: 'development', hash: undefined, secret: undefined }),
		).not.toEqual([]);
	});

	it('accepts FRONTEND_AUTH_DISABLED=true in development only', () => {
		expect(
			authConfigIssues({
				environment: 'development',
				hash: undefined,
				secret: undefined,
				authDisabled: 'true',
			}),
		).toEqual([]);
		for (const environment of ['production', 'staging'] as const) {
			const issues = authConfigIssues({
				environment,
				hash: HASH,
				secret: SECRET,
				authDisabled: 'true',
			});
			expect(issues.map((issue) => issue.path)).toContain('FRONTEND_AUTH_DISABLED');
		}
	});

	it('rejects the opt-out together with a hash or secret (ambiguous)', () => {
		const issues = authConfigIssues({
			environment: 'development',
			hash: HASH,
			secret: SECRET,
			authDisabled: 'true',
		});
		expect(issues.map((issue) => issue.path)).toContain('FRONTEND_AUTH_DISABLED');
	});
});

describe('env at load', () => {
	afterEach(() => {
		vi.unstubAllEnvs();
		vi.resetModules();
	});

	it('throws when production has no hash and secret', async () => {
		vi.resetModules();
		vi.stubEnv('FRONTEND_ENVIRONMENT', 'production');
		vi.stubEnv('FRONTEND_OASUS_ACCESS_HASH', '');
		vi.stubEnv('FRONTEND_SESSION_SECRET', '');
		vi.stubEnv('FRONTEND_AUTH_DISABLED', '');
		await expect(import('@/config/env')).rejects.toThrow(/Invalid environment variables/);
	});

	it('throws when FRONTEND_AUTH_DISABLED=true runs in production', async () => {
		vi.resetModules();
		vi.stubEnv('FRONTEND_ENVIRONMENT', 'production');
		vi.stubEnv('FRONTEND_OASUS_ACCESS_HASH', HASH);
		vi.stubEnv('FRONTEND_SESSION_SECRET', SECRET);
		vi.stubEnv('FRONTEND_AUTH_DISABLED', 'true');
		await expect(import('@/config/env')).rejects.toThrow(/Invalid environment variables/);
	});

	it('loads in development with the explicit opt-out', async () => {
		vi.resetModules();
		vi.stubEnv('FRONTEND_ENVIRONMENT', 'development');
		vi.stubEnv('FRONTEND_OASUS_ACCESS_HASH', '');
		vi.stubEnv('FRONTEND_SESSION_SECRET', '');
		vi.stubEnv('FRONTEND_AUTH_DISABLED', 'true');
		const { env } = await import('@/config/env');
		expect(env.FRONTEND_AUTH_DISABLED).toBe('true');
	});
});
