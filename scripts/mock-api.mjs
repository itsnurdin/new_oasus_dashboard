#!/usr/bin/env node
// Local fixture server: serves contracts/fixtures/v1 by matching path + query to INDEX.json.
// GET only, no dependencies, binds 127.0.0.1 unless MOCK_API_HOST is set (e.g. 0.0.0.0 so a Docker container can reach it).
// Never makes outbound requests.
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const FIXTURE_DIR = join(HERE, '..', 'contracts', 'fixtures', 'v1');
const DEFAULT_PORT = 8799;
const DEFAULT_HOST = '127.0.0.1';

/** Listen address from MOCK_API_HOST; unset or blank keeps the loopback default. */
export function resolveHost(env = process.env) {
	const raw = env.MOCK_API_HOST?.trim();
	return raw ? raw : DEFAULT_HOST;
}

/** Canonical form of a request target: path + query parameters sorted by key then value. */
export function normaliseRequest(target) {
	const url = new URL(target, 'http://local');
	const pairs = [...url.searchParams.entries()].sort(([ak, av], [bk, bv]) =>
		ak === bk ? (av < bv ? -1 : av > bv ? 1 : 0) : ak < bk ? -1 : 1,
	);
	const query = new URLSearchParams(pairs).toString();
	return query ? `${url.pathname}?${query}` : url.pathname;
}

function loadRoutes(dir) {
	const index = JSON.parse(readFileSync(join(dir, 'INDEX.json'), 'utf8'));
	const routes = new Map();
	for (const entry of index.entries) {
		routes.set(normaliseRequest(entry.request), {
			status: entry.status,
			body: readFileSync(join(dir, entry.file), 'utf8'),
		});
	}
	return routes;
}

const PIPELINE_CHARTS = ['aeth', 'abtc', 'peth', 'pbtc', 'fxeth', 'fxbtc'];

/**
 * Degraded fallback for GET /api/v1/pipeline/all with a range that has no captured fixture.
 * It slices the six Sept pair fixtures: date_from/date_to are inclusive calendar dates of `time`,
 * `limit` is per chart and keeps the earliest rows, `total` counts the rows returned.
 * Output is labelled with x-mock-degraded so it is never mistaken for a live capture.
 */
export function derivePipelineAll(dir, searchParams) {
	const from = searchParams.get('date_from');
	const to = searchParams.get('date_to');
	const limit = Number(searchParams.get('limit') ?? '');
	if (!from || !to || !Number.isFinite(limit) || limit < 1) return null;
	const data = {};
	let columns = [];
	let total = 0;
	for (const chart of PIPELINE_CHARTS) {
		const fixture = JSON.parse(readFileSync(join(dir, 'pipeline-pair', `${chart}__sept-2026.json`), 'utf8'));
		columns = fixture.columns;
		const rows = fixture.data.filter((row) => row.time.slice(0, 10) >= from && row.time.slice(0, 10) <= to).slice(0, limit);
		data[chart] = rows;
		total += rows.length;
	}
	return { data, pairs: PIPELINE_CHARTS, columns, date_from: from, date_to: to, total };
}

function send(res, status, contentType, body, extra = {}) {
	res.writeHead(status, {
		'content-type': contentType,
		'cache-control': 'no-store',
		...extra,
	});
	res.end(body);
}

export function createMockServer({ fixtureDir = FIXTURE_DIR, log = console.log } = {}) {
	const routes = loadRoutes(fixtureDir);
	return createServer((req, res) => {
		const target = req.url ?? '/';
		let status;
		if (req.method !== 'GET') {
			status = 405;
			send(
				res,
				405,
				'application/problem+json',
				JSON.stringify({
					type: 'about:blank',
					title: 'Method Not Allowed',
					status: 405,
					detail: 'The fixture server accepts GET only.',
				}),
				{ allow: 'GET' },
			);
		} else {
			const hit = routes.get(normaliseRequest(target));
			const url = new URL(target, 'http://local');
			const derived = hit || url.pathname !== '/api/v1/pipeline/all' ? null : derivePipelineAll(fixtureDir, url.searchParams);
			if (derived) {
				status = 200;
				send(res, 200, 'application/json; charset=utf-8', JSON.stringify(derived), {
					'x-mock-degraded': 'pipeline-all-derived-from-pair-fixtures',
				});
			} else if (hit) {
				status = hit.status;
				send(res, hit.status, 'application/json; charset=utf-8', hit.body);
			} else {
				status = 404;
				send(
					res,
					404,
					'application/problem+json',
					JSON.stringify({
						type: 'about:blank',
						title: 'No fixture for this route',
						status: 404,
						detail: `No golden fixture matches ${target}.`,
					}),
				);
			}
		}
		log(`${req.method} ${target} -> ${status}`);
	});
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
	const port = Number(process.env.MOCK_API_PORT ?? DEFAULT_PORT);
	const server = createMockServer();
	const host = resolveHost();
	server.listen(port, host, () => {
		console.log(`mock-api: serving fixtures on http://${host}:${port}/api/v1`);
	});
	for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close(() => process.exit(0)));
}
