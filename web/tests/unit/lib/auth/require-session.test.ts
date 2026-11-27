import type { InternalAxiosRequestConfig } from 'axios';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SESSION_COOKIE } from '@/config/auth';
import { signSessionToken } from '@/lib/auth/session-token';

const state = vi.hoisted(() => ({
	cookie: undefined as string | undefined,
	env: {
		FRONTEND_ENVIRONMENT: 'production',
		FRONTEND_OASUS_API_URL: 'http://localhost:8000/api/v1',
		FRONTEND_OASUS_ACCESS_HASH: 'scrypt$c2FsdA$aGFzaA',
		FRONTEND_SESSION_SECRET: `${crypto.randomUUID()}${crypto.randomUUID()}`,
		FRONTEND_UPSTREAM_TIMEOUT_MS: 30_000,
		NEXT_PUBLIC_APP_NAME: 'OASUS',
	},
}));
const redirect = vi.hoisted(() =>
	vi.fn((to: string) => {
		throw new Error(`NEXT_REDIRECT ${to}`);
	}),
);

vi.mock('server-only', () => ({}));
vi.mock('@/config/env', () => ({ env: state.env }));
vi.mock('next/navigation', () => ({ redirect }));
vi.mock('next/headers', () => ({
	cookies: async () => ({
		get: (name: string) =>
			name === SESSION_COOKIE && state.cookie ? { value: state.cookie } : undefined,
	}),
}));

const { requireSession } = await import('@/lib/auth/require-session');
const { axiosServer } = await import('@/lib/axios/server');
const { SessionRequiredError } = await import('@/lib/auth/session-required-error');

beforeEach(() => {
	state.cookie = undefined;
	redirect.mockClear();
});

describe('requireSession', () => {
	it('redirects to the login route without a session', async () => {
		await expect(requireSession()).rejects.toThrow('NEXT_REDIRECT /login');
	});

	it('passes with a valid session cookie', async () => {
		state.cookie = await signSessionToken(state.env.FRONTEND_SESSION_SECRET, Date.now(), 60);
		await expect(requireSession()).resolves.toBeUndefined();
		expect(redirect).not.toHaveBeenCalled();
	});
});

describe('axiosServer data loader guard', () => {
	it('sends no upstream request without a session', async () => {
		const adapter = vi.fn(async (config: InternalAxiosRequestConfig) => ({
			data: {},
			status: 200,
			statusText: 'OK',
			headers: {},
			config,
		}));
		await expect(axiosServer.get('/sst/dates', { adapter })).rejects.toBeInstanceOf(
			SessionRequiredError,
		);
		expect(adapter).not.toHaveBeenCalled();
	});

	it('sends the request with a valid session', async () => {
		state.cookie = await signSessionToken(state.env.FRONTEND_SESSION_SECRET, Date.now(), 60);
		const adapter = vi.fn(async (config: InternalAxiosRequestConfig) => ({
			data: { ok: true },
			status: 200,
			statusText: 'OK',
			headers: {},
			config,
		}));
		const response = await axiosServer.get('/sst/dates', { adapter });
		expect(response.data).toEqual({ ok: true });
	});
});
