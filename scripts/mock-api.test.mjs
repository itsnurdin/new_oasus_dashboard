import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { createMockServer, normaliseRequest, resolveHost } from './mock-api.mjs';

describe('normaliseRequest', () => {
	it('sorts query parameters so order does not matter', () => {
		assert.equal(
			normaliseRequest('/api/v1/sst/grouped?zone=Zone%201&date_filter=2026-09-08'),
			normaliseRequest('/api/v1/sst/grouped?date_filter=2026-09-08&zone=Zone%201'),
		);
	});
	it('keeps a path without query as is', () => {
		assert.equal(normaliseRequest('/api/v1/sst/zones'), '/api/v1/sst/zones');
	});
});

describe('resolveHost', () => {
	it('defaults to loopback when MOCK_API_HOST is unset or blank', () => {
		assert.equal(resolveHost({}), '127.0.0.1');
		assert.equal(resolveHost({ MOCK_API_HOST: '   ' }), '127.0.0.1');
	});
	it('uses MOCK_API_HOST when set', () => {
		assert.equal(resolveHost({ MOCK_API_HOST: '0.0.0.0' }), '0.0.0.0');
	});
});

describe('mock server', () => {
	let server;
	let base;
	const logs = [];
	before(async () => {
		server = createMockServer({ log: (line) => logs.push(line) });
		await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
		base = `http://127.0.0.1:${server.address().port}`;
	});
	after(() => new Promise((resolve) => server.close(resolve)));

	it('serves a fixture by path', async () => {
		const res = await fetch(`${base}/api/v1/sst/zones`);
		assert.equal(res.status, 200);
		assert.ok(res.headers.get('content-type').includes('application/json'));
		await res.json();
	});

	it('matches a query regardless of parameter order', async () => {
		const a = await fetch(`${base}/api/v1/sst/grouped?date_filter=2026-09-08&zone=Zone%201`);
		const b = await fetch(`${base}/api/v1/sst/grouped?zone=Zone%201&date_filter=2026-09-08`);
		assert.equal(a.status, 200);
		assert.equal(b.status, 200);
		assert.deepEqual(await a.json(), await b.json());
	});

	it('returns the stored non-200 status and body', async () => {
		const res = await fetch(`${base}/api/v1/crypto-test/utc`);
		assert.equal(res.status, 400);
		assert.ok((await res.json()).detail);
	});

	it('returns 404 problem JSON for an unknown route', async () => {
		const res = await fetch(`${base}/api/v1/nope`);
		assert.equal(res.status, 404);
		assert.ok(res.headers.get('content-type').includes('application/problem+json'));
		const body = await res.json();
		assert.equal(body.status, 404);
	});

	it('returns 405 for a non-GET method', async () => {
		const res = await fetch(`${base}/api/v1/sst/zones`, { method: 'POST' });
		assert.equal(res.status, 405);
		assert.equal(res.headers.get('allow'), 'GET');
	});

	it('logs one line per request', () => {
		assert.ok(logs.length >= 5);
		assert.ok(logs.some((l) => l.includes('404')));
	});
});
