#!/usr/bin/env node
// Captures golden v1 fixtures from the running FastAPI dashboard API with read-only HTTP GETs.
//
// Usage (from the repo root):
//   OASUS_FIXTURE_BASE_URL=http://<api-host>:<port> node scripts/capture-fixtures.mjs
//
// - The base URL comes ONLY from the env var. There is no default host in code (R16, R17).
// - Only GET requests are sent. Concurrency 2, timeout 60 s per request, one retry on a network error.
// - Output: contracts/fixtures/v1/<endpoint>/<params>.json (pretty-printed JSON, LF), INDEX.json,
//   MANIFEST.sha256 and, when a call fails, FAILURES.md. The base URL is never written to disk.
// - JSON is re-serialised with JSON.parse/JSON.stringify: number formatting is normalised (Python `3.0`
//   becomes `3`). Parity checks compare parsed values, not raw bytes (docs/deployment/parity-check.md).

import { createHash } from 'node:crypto';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { computeSnapshot, indexWithSnapshot, makeReadJson } from './lib/fixture-counts.mjs';

const CONCURRENCY = 2;
const TIMEOUT_MS = 60_000;
const SEPT_FROM = '2026-09-01';
const SEPT_TO = '2026-09-30';
const ZONE = 'Zone 1';

const HISTORY_PAIRS = [
	'poly-ethusd', 'poly-btcusd', 'fx-ethusd', 'fx-btcusd', 'amarkets-ethusd', 'amarkets-btcusd',
	'amarkets-eurusd', 'amarkets-usdcad', 'metaq-eurusd', 'metaq-usdcad', 'poly-eurusd', 'poly-usdcad',
];
const PIPELINE_CHARTS = ['peth', 'pbtc', 'fxeth', 'fxbtc', 'aeth', 'abtc'];
const TIMEZONES = ['newyork', 'mexico', 'rio'];

const scriptDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(scriptDir, '..');
const outDir = join(repoRoot, 'contracts', 'fixtures', 'v1');

function readBaseUrl() {
	const raw = (process.env.OASUS_FIXTURE_BASE_URL ?? '').trim();
	if (!raw) {
		console.error('OASUS_FIXTURE_BASE_URL is not set. Example: OASUS_FIXTURE_BASE_URL=http://<host>:<port>');
		process.exit(2);
	}
	const url = new URL(raw);
	if (url.protocol !== 'http:' && url.protocol !== 'https:') {
		console.error('OASUS_FIXTURE_BASE_URL must be http(s)');
		process.exit(2);
	}
	return raw.replace(/\/+$/, '');
}

function septDays() {
	const days = [];
	for (let d = 1; d <= 30; d += 1) days.push(`2026-09-${String(d).padStart(2, '0')}`);
	return days;
}

function slug(params) {
	const entries = Object.entries(params);
	if (entries.length === 0) return '_';
	return entries
		.map(([k, v]) => `${k}_${String(v).replace(/[^A-Za-z0-9.-]+/g, '-')}`)
		.join('__');
}

// One job = one GET. `name` is the fixture folder, `template` the OpenAPI path it must match.
function job(name, template, path, params = {}, extra = {}) {
	const qs = new URLSearchParams(params).toString();
	return { name, template, path, params, query: qs ? `?${qs}` : '', file: `${name}/${slug(params)}.json`, ...extra };
}

function buildStaticJobs() {
	const jobs = [
		job('root', '/', '/', {}, { volatile: false }),
		job('health', '/health', '/health', {}, { volatile: true }),
		job('sst-zones', '/api/v1/sst/zones', '/api/v1/sst/zones'),
		job('sst-list', '/api/v1/sst/', '/api/v1/sst/'),
		job('sst-list', '/api/v1/sst/', '/api/v1/sst/', { date_filter: 'not-a-date' }, { expectFailure: true }),
		job('sst-list', '/api/v1/sst/', '/api/v1/sst/', { pair: 'fx-ethusd', date_filter: '2026-09-08' }),
		job('sst-grouped', '/api/v1/sst/grouped', '/api/v1/sst/grouped', { zone: ZONE }),
		job('sst-winners', '/api/v1/sst/winners', '/api/v1/sst/winners'),
		job('pairs-list', '/api/v1/pairs/list', '/api/v1/pairs/list'),
		job('pairs-history', '/api/v1/pairs/{pair_name}/history', '/api/v1/pairs/not-a-pair/history', {}, { file: 'pairs-history/not-a-pair.json', expectStatus: 400 }),
		job('crypto-test', '/api/v1/crypto-test/{timezone}', '/api/v1/crypto-test/utc', {}, { file: 'crypto-test/utc.json', expectStatus: 400 }),
		job('pipeline-pair', '/api/v1/pipeline/{pair}', '/api/v1/pipeline/not-a-chart', {}, { file: 'pipeline-pair/not-a-chart.json', expectStatus: 404 }),
		job('pipeline-all', '/api/v1/pipeline/all', '/api/v1/pipeline/all', { date_from: SEPT_FROM, date_to: SEPT_TO, limit: '5' }),
		job('pipeline-all', '/api/v1/pipeline/all', '/api/v1/pipeline/all', { limit: '0' }, { expectStatus: 422 }),
	];
	for (const pair of HISTORY_PAIRS) {
		jobs.push(job('pairs-history', '/api/v1/pairs/{pair_name}/history', `/api/v1/pairs/${pair}/history`, { limit: '20' }, { file: `pairs-history/${pair}__limit_20.json`, volatile: true }));
	}
	for (const tz of TIMEZONES) {
		for (const name of ['crypto', 'forex', 'crypto-test']) {
			jobs.push(job(name, `/api/v1/${name}/{timezone}`, `/api/v1/${name}/${tz}`, {}, { file: `${name}/${tz}.json`, volatile: true }));
		}
	}
	for (const chart of PIPELINE_CHARTS) {
		jobs.push(job('pipeline-pair', '/api/v1/pipeline/{pair}', `/api/v1/pipeline/${chart}`, { date_from: SEPT_FROM, date_to: SEPT_TO, limit: '5000' }, { file: `pipeline-pair/${chart}__sept-2026.json` }));
	}
	return jobs;
}

function buildDayJobs(days) {
	const jobs = [];
	for (const day of days) {
		jobs.push(job('sst-list', '/api/v1/sst/', '/api/v1/sst/', { date_filter: day }));
		jobs.push(job('sst-grouped', '/api/v1/sst/grouped', '/api/v1/sst/grouped', { date_filter: day, zone: ZONE }));
		jobs.push(job('sst-winners', '/api/v1/sst/winners', '/api/v1/sst/winners', { date_filter: day, zone: ZONE }));
	}
	return jobs;
}

async function getOnce(url) {
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
	const started = Date.now();
	try {
		const res = await fetch(url, { method: 'GET', signal: controller.signal, headers: { accept: 'application/json' } });
		const text = await res.text();
		return { status: res.status, contentType: res.headers.get('content-type') ?? '', text, ms: Date.now() - started };
	} finally {
		clearTimeout(timer);
	}
}

async function get(url) {
	try {
		return await getOnce(url);
	} catch (first) {
		try {
			return await getOnce(url);
		} catch (second) {
			throw new Error(`${second.name}: ${second.message} (first attempt: ${first.message})`);
		}
	}
}

async function runPool(items, worker) {
	const results = new Array(items.length);
	let next = 0;
	async function lane() {
		while (next < items.length) {
			const i = next;
			next += 1;
			results[i] = await worker(items[i], i);
		}
	}
	await Promise.all(Array.from({ length: CONCURRENCY }, lane));
	return results;
}

function sha256(text) {
	return createHash('sha256').update(text, 'utf8').digest('hex');
}

function writeFixture(file, body) {
	const target = join(outDir, ...file.split('/'));
	mkdirSync(dirname(target), { recursive: true });
	writeFileSync(target, body, { encoding: 'utf8' });
	return target;
}

async function capture(base, j) {
	const label = `${j.path}${j.query}`;
	try {
		const res = await get(`${base}${j.path}${j.query}`);
		let parsed;
		try {
			parsed = JSON.parse(res.text);
		} catch {
			return { ...j, ok: false, status: res.status, ms: res.ms, error: `non-JSON body (${res.contentType})`, label };
		}
		const expected = j.expectStatus ?? 200;
		const body = `${JSON.stringify(parsed, null, 2)}\n`;
		writeFixture(j.file, body);
		const statusOk = res.status === expected;
		return { ...j, ok: statusOk, status: res.status, ms: res.ms, bytes: Buffer.byteLength(body), sha: sha256(body), label, error: statusOk ? null : `expected HTTP ${expected}` };
	} catch (err) {
		return { ...j, ok: false, status: null, label, error: err.message };
	}
}

let snapshotFailed = false;

function writeIndex(results, startedAt) {
	const entries = results
		.filter((r) => r.sha)
		.map((r) => ({
			file: r.file,
			operation: r.name,
			pathTemplate: r.template,
			request: r.label,
			status: r.status,
			volatile: Boolean(r.volatile),
			expectFailure: Boolean(r.expectFailure),
		}))
		.sort((a, b) => a.file.localeCompare(b.file));
	const index = { capturedAt: startedAt, source: 'live FastAPI v1 (read-only GET)', count: entries.length, entries };
	// The snapshot dates the totals: every approved VM load changes them (shared code: scripts/lib/fixture-counts.mjs).
	let text = `${JSON.stringify(index, null, 2)}\n`;
	try {
		text = indexWithSnapshot(index, computeSnapshot(makeReadJson(outDir), startedAt));
	} catch (err) {
		console.error(`snapshot not written (a fixture is missing or malformed): ${err.message}`);
		snapshotFailed = true;
	}
	writeFileSync(join(outDir, 'INDEX.json'), text, 'utf8');
	const manifest = results
		.filter((r) => r.sha)
		.map((r) => `${r.sha}  ${r.file}`)
		.sort((a, b) => a.slice(66).localeCompare(b.slice(66)))
		.join('\n');
	writeFileSync(join(outDir, 'MANIFEST.sha256'), `${manifest}\n`, 'utf8');
}

function writeFailures(failures, startedAt) {
	const file = join(outDir, 'FAILURES.md');
	if (failures.length === 0) return;
	const rows = failures.map((f) => `| \`${f.label}\` | ${f.status ?? '-'} | ${String(f.error).replace(/\|/g, '/')} |`);
	const text = [
		'# Fixture capture failures',
		'',
		`Run started ${startedAt}. Every row is a read-only GET that did not return the expected result.`,
		'',
		'| Request | HTTP | Error |',
		'|---|---|---|',
		...rows,
		'',
	].join('\n');
	writeFileSync(file, text, 'utf8');
}

async function main() {
	const base = readBaseUrl();
	const startedAt = new Date().toISOString();
	const resolvedOut = resolve(outDir);
	if (!resolvedOut.endsWith(['contracts', 'fixtures', 'v1'].join(sep))) throw new Error('refusing to clean an unexpected folder');
	rmSync(resolvedOut, { recursive: true, force: true });
	mkdirSync(resolvedOut, { recursive: true });

	const datesRes = await capture(base, job('sst-dates', '/api/v1/sst/dates', '/api/v1/sst/dates'));
	let apiDates = [];
	if (datesRes.ok) {
		apiDates = JSON.parse((await get(`${base}/api/v1/sst/dates`)).text).dates ?? [];
	}
	const days = [...new Set([...septDays(), ...apiDates])].sort();
	const jobs = [...buildStaticJobs(), ...buildDayJobs(days)];
	console.log(`capturing ${jobs.length + 1} GETs (concurrency ${CONCURRENCY}, timeout ${TIMEOUT_MS / 1000}s)`);

	let done = 0;
	const results = await runPool(jobs, async (j) => {
		const r = await capture(base, j);
		done += 1;
		if (!r.ok || done % 25 === 0) console.log(`[${done}/${jobs.length}] ${r.ok ? 'ok ' : 'ERR'} ${r.status ?? '-'} ${r.label}${r.error ? ` - ${r.error}` : ''}`);
		return r;
	});
	const all = [datesRes, ...results];
	writeIndex(all, startedAt);
	const failures = all.filter((r) => !r.ok);
	writeFailures(failures, startedAt);
	console.log(`done: ${all.length - failures.length} ok, ${failures.length} failed; output ${relative(repoRoot, outDir)}`);
	process.exit(failures.length === 0 && !snapshotFailed ? 0 : 1);
}

main().catch((err) => {
	console.error(`capture failed: ${err.message}`);
	process.exit(1);
});
