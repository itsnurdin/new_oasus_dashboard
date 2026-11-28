#!/usr/bin/env node
// Shadow parity check (plan group C7): the live FastAPI (A, the oracle) against the Go API (B). Read-only GETs only.
//
//   OASUS_PARITY_A=http://<fastapi-host>:8000 OASUS_PARITY_B=http://<go-host>:8080 node scripts/parity-shadow.mjs
//
// - Both base URLs come ONLY from env vars (R16, R17). No default host in code, nothing is written to disk.
// - Every deterministic route is fetched A, B, A (bracket). A1 != A2 means the data moved during the run: the route is
//   reported as DRIFT and not counted as a diff. Bodies are compared as parsed JSON (Python `3.0` equals `3`).
// - Volatile routes (live quote tables) must match on status and row key set, and on every row with time <= the older
//   of the two newest times.
// - `/crypto/{tz}` and `/forex/{tz}` are FastAPI-only (ADR-D9) and are not fetched from B.
// - Paced: concurrency 2, OASUS_PARITY_DELAY_MS (default 200) pause after each request. Exit 0 = diff 0 and no 5xx/429.
const A = (process.env.OASUS_PARITY_A ?? '').replace(/\/+$/, '');
const B = (process.env.OASUS_PARITY_B ?? '').replace(/\/+$/, '');
if (!A || !B) {
	console.error('set OASUS_PARITY_A (FastAPI) and OASUS_PARITY_B (Go API)');
	process.exit(2);
}
const DELAY = Number(process.env.OASUS_PARITY_DELAY_MS ?? 200);
const CONCURRENCY = 2;
const TIMEOUT_MS = 60_000;
const ZONE = 'Zone 1';
const PAIRS = [
	'poly-ethusd', 'poly-btcusd', 'fx-ethusd', 'fx-btcusd', 'amarkets-ethusd', 'amarkets-btcusd',
	'amarkets-eurusd', 'amarkets-usdcad', 'metaq-eurusd', 'metaq-usdcad', 'poly-eurusd', 'poly-usdcad',
];
const CHARTS = ['peth', 'pbtc', 'fxeth', 'fxbtc', 'aeth', 'abtc'];
// PD-8 allow-list, item by item, all OFF unless named: OASUS_PARITY_ALLOW=domainname,error-body,winners-order
//  domainname    B rows carry the 13th column DomainName (ADR-D15); the live FastAPI serves 12. Dropped from B before comparing.
//  error-body    non-2xx bodies differ in shape (RFC 9457 problem+json vs FastAPI {detail}); only the status is compared.
//  winners-order the live FastAPI lists a winner's children alphabetically (no sort) and leaves rows of the same minute in heap
//                order (ORDER BY pair, timestamp has no tie-break on either side); compared sorted.
//  invalid-date  /sst/ with a malformed date_filter: FastAPI answers 200 {success:false}, Go answers 422 problem+json (v1 quirk fixed).
const ALLOW = new Set((process.env.OASUS_PARITY_ALLOW ?? '').split(',').map((x) => x.trim()).filter(Boolean));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const jobs = [];
const add = (path, params = {}, kind = 'exact') => {
	const qs = new URLSearchParams(params).toString();
	jobs.push({ url: `${path}${qs ? `?${qs}` : ''}`, kind });
};
add('/', {}, 'exact');
add('/health', {}, 'status');
add('/api/v1/sst/zones');
add('/api/v1/sst/');
add('/api/v1/sst/', { date_filter: 'not-a-date' });
add('/api/v1/sst/', { pair: 'fx-ethusd', date_filter: '2026-09-08' });
add('/api/v1/sst/grouped', { zone: ZONE });
add('/api/v1/sst/winners');
add('/api/v1/sst/dates');
add('/api/v1/pairs/list', {}, 'status-keys');
add('/api/v1/pairs/not-a-pair/history');
add('/api/v1/crypto-test/utc');
add('/api/v1/pipeline/not-a-chart');
add('/api/v1/pipeline/all', { date_from: '2026-09-01', date_to: '2026-09-30', limit: '5' });
add('/api/v1/pipeline/all', { limit: '0' });
for (let d = 1; d <= 30; d += 1) {
	const day = `2026-09-${String(d).padStart(2, '0')}`;
	add('/api/v1/sst/', { date_filter: day });
	add('/api/v1/sst/grouped', { date_filter: day, zone: ZONE });
	add('/api/v1/sst/winners', { date_filter: day, zone: ZONE });
}
for (const c of CHARTS) add(`/api/v1/pipeline/${c}`, { date_from: '2026-09-01', date_to: '2026-09-30', limit: '5000' });
add('/api/v1/pipeline/all', { date_from: '2026-09-01', date_to: '2026-09-30', limit: '5000' });
for (const p of PAIRS) add(`/api/v1/pairs/${p}/history`, { limit: '20' }, 'live');
for (const tz of ['newyork', 'mexico', 'rio']) add(`/api/v1/crypto-test/${tz}`, {}, 'live');

async function get(base, url) {
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
	try {
		const res = await fetch(`${base}${url}`, { signal: controller.signal, headers: { accept: 'application/json' } });
		const text = await res.text();
		let json = null;
		try { json = JSON.parse(text); } catch { /* not JSON */ }
		return { status: res.status, json, bytes: text.length };
	} catch (error) {
		return { status: 0, json: null, bytes: 0, error: String(error?.message ?? error) };
	} finally {
		clearTimeout(timer);
		await sleep(DELAY);
	}
}

const same = (x, y) => JSON.stringify(canon(x)) === JSON.stringify(canon(y));
function canon(v) {
	if (Array.isArray(v)) return v.map(canon);
	if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])]));
	return v;
}
function rowsOf(json) {
	if (Array.isArray(json)) return json;
	if (json && typeof json === 'object') for (const v of Object.values(json)) { const r = rowsOf(v); if (r.length) return r; }
	return [];
}
const keySet = (rows) => (rows[0] && typeof rows[0] === 'object' ? Object.keys(rows[0]).sort().join(',') : '');

const stripDomain = (v) => {
	if (Array.isArray(v)) return v.filter((x) => x !== 'DomainName').map(stripDomain);
	if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).filter(([k]) => k !== 'DomainName').map(([k, x]) => [k, stripDomain(x)]));
	return v;
};

function adjust(job, a, b) {
	if (ALLOW.has('domainname') && job.url.startsWith('/api/v1/pipeline/')) b = { ...b, json: stripDomain(b.json) };
	if (ALLOW.has('winners-order') && job.url.startsWith('/api/v1/sst/winners')) {
		const sortKids = (res) => (Array.isArray(res.json?.data) ? { ...res, json: { ...res.json, data: res.json.data.map((w) => ({ ...w, children: [...(w.children ?? [])].sort((x, y) => (x.pair < y.pair ? -1 : 1)).map((c) => ({ ...c, history: [...(c.history ?? [])].sort((x, y) => { const kx = `${x.time}|${JSON.stringify(canon(x))}`; const ky = `${y.time}|${JSON.stringify(canon(y))}`; return kx < ky ? -1 : kx > ky ? 1 : 0; }) })) })) } } : res);
		return [sortKids(a), sortKids(b)];
	}
	return [a, b];
}

function judge(job, a1, b, a2) {
	if (a1.status === 0 || b.status === 0) return { verdict: 'ERROR', note: a1.error ?? b.error };
	if (b.status >= 500 || b.status === 429) return { verdict: 'BAD', note: `B status ${b.status}` };
	if (ALLOW.has('invalid-date') && job.url.includes('date_filter=not-a-date') && a1.status === 200 && b.status === 422) return { verdict: 'OK', note: 'invalid date allowed' };
	if (a1.status !== b.status) return { verdict: 'DIFF', note: `status A ${a1.status} B ${b.status}` };
	if (ALLOW.has('error-body') && a1.status >= 400) return { verdict: 'OK', note: 'error body allowed' };
	[a1, b] = adjust(job, a1, b);
	a2 = adjust(job, a2, b)[0];
	if (job.kind === 'status') return { verdict: 'OK' };
	if (job.kind === 'status-keys') {
		return same(Object.keys(a1.json ?? {}), Object.keys(b.json ?? {})) ? { verdict: 'OK' } : { verdict: 'DIFF', note: 'top-level keys differ' };
	}
	if (job.kind === 'live') {
		const ra = rowsOf(a1.json); const rb = rowsOf(b.json);
		if (keySet(ra) !== keySet(rb)) return { verdict: 'DIFF', note: `row keys differ (A ${keySet(ra)} / B ${keySet(rb)})` };
		if (!ra.length || !rb.length) return ra.length === rb.length ? { verdict: 'OK', note: 'both empty' } : { verdict: 'DIFF', note: `rows A ${ra.length} B ${rb.length}` };
		const newest = (rows) => rows.map((r) => String(r.time ?? '')).sort().at(-1);
		const cut = [newest(ra), newest(rb)].sort()[0];
		const pick = (rows) => new Map(rows.filter((r) => String(r.time ?? '') <= cut).map((r) => [JSON.stringify(canon(r)), 1]));
		const pa = pick(ra); const pb = pick(rb);
		const miss = [...pa.keys()].filter((k) => !pb.has(k)).length + [...pb.keys()].filter((k) => !pa.has(k)).length;
		return miss ? { verdict: 'DIFF', note: `${miss} rows differ on the overlap (time <= ${cut})` } : { verdict: 'OK' };
	}
	if (!same(a1.json, a2.json)) return { verdict: 'DRIFT', note: 'A changed during the bracket' };
	return same(a1.json, b.json) ? { verdict: 'OK' } : { verdict: 'DIFF', note: `bodies differ (A ${a1.bytes} B ${b.bytes} bytes)` };
}

const results = [];
let next = 0;
async function worker() {
	while (next < jobs.length) {
		const job = jobs[next++];
		const a1 = await get(A, job.url);
		const b = await get(B, job.url);
		const a2 = await get(A, job.url);
		results.push({ url: job.url, ...judge(job, a1, b, a2) });
	}
}
await Promise.all(Array.from({ length: CONCURRENCY }, worker));

const tally = {};
for (const r of results) tally[r.verdict] = (tally[r.verdict] ?? 0) + 1;
for (const r of results.filter((x) => x.verdict !== 'OK')) console.log(`${r.verdict}  ${r.url}  ${r.note ?? ''}`);
console.log(JSON.stringify({ routes: results.length, ...tally }));
process.exit(results.every((r) => r.verdict === 'OK') ? 0 : 1);
