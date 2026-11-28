import { NextRequest } from 'next/server';
import { describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
	env: {
		FRONTEND_ENVIRONMENT: 'production',
		FRONTEND_OASUS_API_URL: 'http://localhost:8000/api/v1',
		FRONTEND_OASUS_ACCESS_HASH: 'scrypt$c2FsdA$aGFzaA',
		FRONTEND_SESSION_SECRET: `${crypto.randomUUID()}${crypto.randomUUID()}`,
		FRONTEND_UPSTREAM_TIMEOUT_MS: 30_000,
		NEXT_PUBLIC_APP_NAME: 'OASUS',
	} as Record<string, unknown>,
}));
vi.mock('@/config/env', () => ({ env: state.env }));

const { proxy } = await import('@/proxy');

async function headersFor(environment: string) {
	state.env.FRONTEND_ENVIRONMENT = environment;
	const response = await proxy(new NextRequest('http://127.0.0.1:3001/login'));
	return response.headers;
}

describe('proxy security headers per environment', () => {
	it('production sends HSTS and upgrade-insecure-requests', async () => {
		const headers = await headersFor('production');
		expect(headers.get('strict-transport-security')).toContain('max-age=');
		expect(headers.get('content-security-policy')).toContain('upgrade-insecure-requests');
	});

	it('loopback sends neither HSTS nor upgrade-insecure-requests, but keeps the rest of the CSP', async () => {
		const headers = await headersFor('loopback');
		expect(headers.get('strict-transport-security')).toBeNull();
		const csp = headers.get('content-security-policy') ?? '';
		expect(csp).not.toContain('upgrade-insecure-requests');
		expect(csp).toContain("default-src 'self'");
		expect(csp).toContain("frame-ancestors 'none'");
		expect(csp).not.toContain('unsafe-eval');
		expect(headers.get('x-frame-options')).toBe('DENY');
	});
});
