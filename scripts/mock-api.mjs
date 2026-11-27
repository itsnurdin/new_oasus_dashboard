#!/usr/bin/env node
// Local fixture server: serves contracts/fixtures/v1 by matching path + query to INDEX.json.
// GET only, no dependencies, binds 127.0.0.1. Never talks to the network beyond localhost.
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const FIXTURE_DIR = join(HERE, '..', 'contracts', 'fixtures', 'v1');
const DEFAULT_PORT = 8799;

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
			if (hit) {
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
	server.listen(port, '127.0.0.1', () => {
		console.log(`mock-api: serving fixtures on http://127.0.0.1:${port}/api/v1`);
	});
	for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close(() => process.exit(0)));
}
