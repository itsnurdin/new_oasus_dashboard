import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SESSION_COOKIE } from '@/config/auth';
import { signSessionToken } from '@/lib/auth/session-token';

const state = vi.hoisted(() => ({
	cookie: undefined as string | undefined,
	env: {
		FRONTEND_ENVIRONMENT: 'production',
		FRONTEND_OASUS_API_URL: 'http://upstream.test/api/v1',
		FRONTEND_OASUS_ACCESS_HASH: 'scrypt$c2FsdA$aGFzaA',
		// Dummy secret generated at test time, never committed.
		FRONTEND_SESSION_SECRET: `${crypto.randomUUID()}${crypto.randomUUID()}`,
		FRONTEND_UPSTREAM_TIMEOUT_MS: 5000,
		NEXT_PUBLIC_APP_NAME: 'OASUS',
	},
}));

vi.mock('server-only', () => ({}));
vi.mock('@/config/env', () => ({ env: state.env }));
vi.mock('next/headers', () => ({
	cookies: async () => ({
		get: (name: string) =>
			name === SESSION_COOKIE && state.cookie ? { value: state.cookie } : undefined,
	}),
}));

const { proxyRequest } = await import('@/lib/api/proxy');
const fetchMock = vi.fn();

function request(method = 'GET', url = 'http://localhost:3000/api/sst/dates') {
	return new NextRequest(url, { method });
}

beforeEach(async () => {
	state.cookie = await signSessionToken(state.env.FRONTEND_SESSION_SECRET, Date.now(), 60);
	fetchMock.mockReset();
	vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe('proxyRequest', () => {
	it('answers 401 without a session when the gate is on, and never calls upstream', async () => {
		state.cookie = undefined;
		const response = await proxyRequest(request(), ['sst', 'dates']);
		expect(response.status).toBe(401);
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it('answers 401 for an expired session', async () => {
		state.cookie = await signSessionToken(
			state.env.FRONTEND_SESSION_SECRET,
			Date.now() - 120_000,
			60,
		);
		expect((await proxyRequest(request(), ['sst', 'dates'])).status).toBe(401);
	});

	it.each(['POST', 'PUT', 'PATCH', 'DELETE'])('answers 405 with Allow for %s', async (method) => {
		const response = await proxyRequest(request(method), ['sst', 'dates']);
		expect(response.status).toBe(405);
		expect(response.headers.get('allow')).toBe('GET, HEAD');
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it('answers 502 when upstream redirects and never forwards the Location', async () => {
		fetchMock.mockResolvedValue(
			new Response(null, { status: 307, headers: { location: 'http://internal.host/x' } }),
		);
		const response = await proxyRequest(request(), ['sst', 'dates']);
		expect(response.status).toBe(502);
		expect(response.headers.get('location')).toBeNull();
		expect(await response.text()).not.toContain('internal.host');
	});

	it('answers 502 when upstream is unreachable', async () => {
		fetchMock.mockRejectedValue(new TypeError('fetch failed'));
		expect((await proxyRequest(request(), ['sst', 'dates'])).status).toBe(502);
	});

	it('answers 504 on an upstream timeout', async () => {
		fetchMock.mockRejectedValue(new DOMException('timed out', 'TimeoutError'));
		expect((await proxyRequest(request(), ['sst', 'dates'])).status).toBe(504);
	});

	it.each([[['%2e%2e', 'etc']], [['%252e%252e', 'etc']], [['a%252fb']], [['..']]])(
		'answers 400 for the encoded traversal path %j and never calls upstream',
		async (path) => {
			const response = await proxyRequest(request(), path);
			expect(response.status).toBe(400);
			expect(fetchMock).not.toHaveBeenCalled();
		},
	);

	it('forwards a valid GET, keeps the query and drops set-cookie', async () => {
		fetchMock.mockResolvedValue(
			new Response('{"ok":true}', {
				status: 200,
				headers: { 'content-type': 'application/json', 'set-cookie': 'a=b' },
			}),
		);
		const response = await proxyRequest(
			request('GET', 'http://localhost:3000/api/sst/grouped?day=2026-09-08'),
			['sst', 'grouped'],
		);
		expect(response.status).toBe(200);
		expect(response.headers.get('set-cookie')).toBeNull();
		expect(fetchMock.mock.calls[0][0]).toBe(
			'http://upstream.test/api/v1/sst/grouped?day=2026-09-08',
		);
	});
});
