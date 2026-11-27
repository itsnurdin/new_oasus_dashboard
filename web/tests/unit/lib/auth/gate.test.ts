import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SESSION_COOKIE } from '@/config/auth';
import { signSessionToken } from '@/lib/auth/session-token';

const SECRET = `${crypto.randomUUID()}${crypto.randomUUID()}`;
const state = vi.hoisted(() => ({ env: {} as Record<string, string | undefined> }));
vi.mock('@/config/env', () => ({ env: state.env }));

const { gateConfig, hasValidSession } = await import('@/lib/auth/gate');

function setEnv(values: Record<string, string | undefined>) {
	for (const key of Object.keys(state.env)) delete state.env[key];
	Object.assign(state.env, { FRONTEND_ENVIRONMENT: 'production', ...values });
}
const jar = (value?: string) => ({
	get: (name: string) => (name === SESSION_COOKIE && value ? { value } : undefined),
});
const NOW = Date.UTC(2026, 10, 27, 12);

beforeEach(() =>
	setEnv({ FRONTEND_OASUS_ACCESS_HASH: 'scrypt$c2FsdA$aGFzaA', FRONTEND_SESSION_SECRET: SECRET }),
);

describe('gateConfig', () => {
	it('is on with hash and secret', () => {
		expect(gateConfig()).toMatchObject({ enabled: true });
	});

	it('fails closed without a hash or secret', () => {
		setEnv({});
		expect(() => gateConfig()).toThrow(/FRONTEND_OASUS_ACCESS_HASH/);
		setEnv({ FRONTEND_OASUS_ACCESS_HASH: 'scrypt$a$b' });
		expect(() => gateConfig()).toThrow(/FRONTEND_SESSION_SECRET/);
	});

	it('is off only with the explicit opt-out in development', () => {
		setEnv({ FRONTEND_ENVIRONMENT: 'development', FRONTEND_AUTH_DISABLED: 'true' });
		expect(gateConfig()).toEqual({ enabled: false });
	});

	it('ignores the opt-out outside development', () => {
		setEnv({ FRONTEND_ENVIRONMENT: 'production', FRONTEND_AUTH_DISABLED: 'true' });
		expect(() => gateConfig()).toThrow();
	});
});

describe('hasValidSession', () => {
	it('accepts a valid token', async () => {
		const token = await signSessionToken(SECRET, NOW, 60);
		expect(await hasValidSession(jar(token), NOW + 1000)).toBe(true);
	});

	it('rejects an expired token', async () => {
		const token = await signSessionToken(SECRET, NOW, 60);
		expect(await hasValidSession(jar(token), NOW + 60_000)).toBe(false);
	});

	it('rejects a bad signature', async () => {
		const token = await signSessionToken(`${SECRET}x`, NOW, 60);
		expect(await hasValidSession(jar(token), NOW)).toBe(false);
	});

	it.each(['', 'garbage', 'a.b.c', '123', '.', `${NOW + 5}.`])(
		'rejects the malformed token %j',
		async (token) => {
			expect(await hasValidSession(jar(token), NOW)).toBe(false);
		},
	);

	it('rejects a missing cookie when the gate is on', async () => {
		expect(await hasValidSession(jar(), NOW)).toBe(false);
	});

	it('passes everything when the dev opt-out is set', async () => {
		setEnv({ FRONTEND_ENVIRONMENT: 'development', FRONTEND_AUTH_DISABLED: 'true' });
		expect(await hasValidSession(jar(), NOW)).toBe(true);
	});
});
