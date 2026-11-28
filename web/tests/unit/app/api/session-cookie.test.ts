import { randomBytes } from 'node:crypto';
import { NextRequest } from 'next/server';
import { describe, expect, it, vi } from 'vitest';
import { hashPassword } from '@/lib/auth/password';

// Throwaway password and secret generated at test time, never committed or printed.
const password = randomBytes(18).toString('base64url');
const state = vi.hoisted(() => ({ env: {} as Record<string, unknown> }));
vi.mock('@/config/env', () => ({ env: state.env }));

const hash = await hashPassword(password, randomBytes(16));
Object.assign(state.env, {
	FRONTEND_ENVIRONMENT: 'production',
	FRONTEND_OASUS_API_URL: 'http://localhost:8000/api/v1',
	FRONTEND_OASUS_ACCESS_HASH: hash,
	FRONTEND_SESSION_SECRET: randomBytes(32).toString('hex'),
	FRONTEND_UPSTREAM_TIMEOUT_MS: 30_000,
});

const { POST } = await import('@/app/api/session/route');

async function login(environment: string) {
	state.env.FRONTEND_ENVIRONMENT = environment;
	const request = new NextRequest('http://127.0.0.1:3001/api/session', {
		method: 'POST',
		headers: { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' },
		body: JSON.stringify({ password }),
	});
	const response = await POST(request);
	return { status: response.status, cookie: response.headers.get('set-cookie') ?? '' };
}

describe('session cookie flags per environment', () => {
	it('production sets Secure', async () => {
		const { status, cookie } = await login('production');
		expect(status).toBe(204);
		expect(cookie).toMatch(/;\s*Secure/i);
		expect(cookie).toMatch(/HttpOnly/i);
		expect(cookie).toMatch(/SameSite=lax/i);
	});

	it('loopback does not set Secure but keeps HttpOnly and SameSite=Lax', async () => {
		const { status, cookie } = await login('loopback');
		expect(status).toBe(204);
		expect(cookie).not.toMatch(/Secure/i);
		expect(cookie).toMatch(/HttpOnly/i);
		expect(cookie).toMatch(/SameSite=lax/i);
	});
});
