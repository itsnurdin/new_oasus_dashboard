import { NextRequest } from 'next/server';
import { describe, expect, it, vi } from 'vitest';

// Gate ON with a dummy hash and a secret generated at test time (never committed).
const gateOn = vi.hoisted(() => ({
	env: {
		FRONTEND_ENVIRONMENT: 'production',
		FRONTEND_OASUS_API_URL: 'http://localhost:8000/api/v1',
		FRONTEND_OASUS_ACCESS_HASH: 'scrypt$c2FsdA$aGFzaA',
		FRONTEND_SESSION_SECRET: `${crypto.randomUUID()}${crypto.randomUUID()}`,
		FRONTEND_UPSTREAM_TIMEOUT_MS: 30_000,
		NEXT_PUBLIC_APP_NAME: 'OASUS',
	},
}));
vi.mock('@/config/env', () => gateOn);

const { config, proxy } = await import('@/proxy');

describe('proxy matcher', () => {
	it('has no header-based exemption (prefetch headers are client-controlled)', () => {
		for (const entry of config.matcher) {
			expect(typeof entry === 'string' ? {} : entry).not.toHaveProperty('missing');
			expect(typeof entry === 'string' ? {} : entry).not.toHaveProperty('has');
		}
		expect(JSON.stringify(config)).not.toMatch(/prefetch/i);
	});

	it('still skips the BFF routes and static assets', () => {
		const source = config.matcher.map((entry) =>
			typeof entry === 'string' ? entry : entry.source,
		)[0];
		expect(source).toContain('api');
		expect(source).toContain('_next/static');
	});
});

describe('proxy with the gate ON', () => {
	it.each([
		['next-router-prefetch', '1'],
		['purpose', 'prefetch'],
		['rsc', '1'],
	])(
		'redirects an unauthenticated GET /set-story carrying %s: %s to the login route',
		async (name, value) => {
			const request = new NextRequest('http://localhost:3000/set-story', {
				headers: { [name]: value },
			});
			const response = await proxy(request);
			expect(response.status).toBe(307);
			const location = new URL(response.headers.get('location') ?? '');
			expect(location.pathname).toBe('/login');
			expect(location.searchParams.get('next')).toBe('/set-story');
			expect(response.headers.get('content-security-policy')).toContain("'nonce-");
			expect(response.headers.get('strict-transport-security')).toContain('max-age=');
		},
	);

	it('redirects with all three headers at once', async () => {
		const request = new NextRequest('http://localhost:3000/set-story', {
			headers: { 'next-router-prefetch': '1', purpose: 'prefetch', rsc: '1' },
		});
		const response = await proxy(request);
		expect(response.status).toBe(307);
		expect(new URL(response.headers.get('location') ?? '').pathname).toBe('/login');
	});
});
