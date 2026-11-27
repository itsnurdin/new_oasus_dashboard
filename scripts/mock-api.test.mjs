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

	it('derives /pipeline/all for any date range from the Sept pair fixtures (labelled degraded)', async () => {
		const res = await fetch(`${base}/api/v1/pipeline/all?date_from=2026-09-02&date_to=2026-09-02&limit=5000`);
		assert.equal(res.status, 200);
		assert.equal(res.headers.get('x-mock-degraded'), 'pipeline-all-derived-from-pair-fixtures');
		const body = await res.json();
		assert.deepEqual(body.pairs, ['aeth', 'abtc', 'peth', 'pbtc', 'fxeth', 'fxbtc']);
		assert.equal(body.date_from, '2026-09-02');
		assert.equal(body.date_to, '2026-09-02');
		assert.ok(body.data.peth.length > 0);
		assert.ok(body.data.peth.every((r) => r.time.startsWith('2026-09-02')));
		const count = Object.values(body.data).reduce((n, rows) => n + rows.length, 0);
		assert.equal(body.total, count);
	});
	it('keeps the exact pipeline fixture when one exists and applies limit per chart otherwise', async () => {
		const exact = await (await fetch(`${base}/api/v1/pipeline/all?date_from=2026-09-01&date_to=2026-09-30&limit=5`)).json();
		assert.equal(exact.data.peth.length, 5);
		const limited = await (await fetch(`${base}/api/v1/pipeline/all?date_from=2026-09-01&date_to=2026-09-30&limit=7`)).json();
		assert.ok(Object.values(limited.data).every((rows) => rows.length === 7));
	});
	it('returns empty lists, not an error, for a range outside the fixtures', async () => {
		const res = await fetch(`${base}/api/v1/pipeline/all?date_from=2026-10-05&date_to=2026-10-06&limit=5000`);
		assert.equal(res.status, 200);
		const body = await res.json();
		assert.equal(body.total, 0);
		assert.ok(Object.values(body.data).every((rows) => rows.length === 0));
	});
	it('logs one line per request', () => {
		assert.ok(logs.length >= 5);
		assert.ok(logs.some((l) => l.includes('404')));
	});
});
