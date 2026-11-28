#!/usr/bin/env node
// Proves the HTTPS edge end to end on THIS machine, no VM, no DNS, no internet certificate, no secret on disk.
//   web (production build, throwaway password + session secret) <- Caddy (pinned image, real Caddyfile with 3 swaps,
//   `tls internal`) <- Playwright Chromium + raw requests. Usage: node scripts/verify-edge-local.mjs
// Env: EDGE_LOCAL_HTTPS_PORT (default 8443), EDGE_LOCAL_HTTP_PORT (default 8080), EDGE_LOCAL_MOCK_PORT (default 8798).
// Starts and stops only what it started (the container, its volume, web, the mock if it was not already up).
// Exit 0 = every check passed. Needs docker, bun, node 22 and Playwright Chromium (see docs/runbooks/local-dev.md).
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { assertEdgeInvariants, changedLines, deriveTestCaddyfile, pinnedCaddyImage } from './lib/edge-local.mjs';
import { JSON_HEADERS, loginBody, raw } from './lib/edge-local-http.mjs';
import {
	buildIsStale, docker, freePort, hashPassword, httpStatus, portIsBusy, randomSecret, sleep, startProcess, waitFor,
} from './lib/edge-local-stack.mjs';
import { countAcrossWindows } from './lib/window-count.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const WEB = join(ROOT, 'web');
const DEPLOY = join(ROOT, 'deploy');
const HTTPS_PORT = Number(process.env.EDGE_LOCAL_HTTPS_PORT ?? 8443);
const HTTP_PORT = Number(process.env.EDGE_LOCAL_HTTP_PORT ?? 8080);
const MOCK_PORT = Number(process.env.EDGE_LOCAL_MOCK_PORT ?? 8798);
const ORIGIN = `https://localhost:${HTTPS_PORT}`;
const LOGIN_MAX_ATTEMPTS = 10; // web/src/config/auth.ts
const FORGED = (n) => `1.2.3.${n}`;

const results = [];
const check = (name, ok, detail = '') => {
	results.push({ name, ok: Boolean(ok) });
	console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  [${detail}]` : ''}`);
};

const started = { procs: [], container: null, volume: null, tmp: null };

function teardown() {
	if (started.container) docker(['stop', '-t', '3', started.container]);
	if (started.volume) docker(['volume', 'rm', '-f', started.volume]);
	for (const proc of started.procs) proc.stop();
	if (started.tmp?.startsWith(tmpdir())) rmSync(started.tmp, { recursive: true, force: true });
	console.log(`teardown: container=${started.container ?? '-'} volume=${started.volume ?? '-'} processes=${started.procs.length} tmp=${started.tmp ? 'removed' : '-'}`);
}

async function ensureBuild() {
	if (!buildIsStale(WEB)) return console.log('build: .next is current, reused');
	console.log('build: .next missing or stale, running bun run build');
	const env = { PATH: process.env.PATH, HOME: process.env.HOME, FRONTEND_ENVIRONMENT: 'production', FRONTEND_OASUS_API_URL: `http://127.0.0.1:${MOCK_PORT}/api/v1` };
	const proc = startProcess('bun', ['run', 'build'], { cwd: WEB, env });
	const code = await new Promise((resolve) => proc.child.on('exit', resolve));
	if (code !== 0) throw new Error(`bun run build failed:\n${proc.tail()}`);
}

async function ensureMock() {
	const url = `http://127.0.0.1:${MOCK_PORT}/api/v1/sst/zones`;
	if ((await httpStatus(url)) === 200) return console.log(`mock: already on 127.0.0.1:${MOCK_PORT}, reused`);
	const env = { PATH: process.env.PATH, MOCK_API_PORT: String(MOCK_PORT) }; // MOCK_API_HOST unset = loopback only
	const proc = startProcess('node', [join(ROOT, 'scripts', 'mock-api.mjs')], { cwd: ROOT, env });
	started.procs.push(proc);
	await waitFor(async () => (await httpStatus(url)) === 200, 'mock api');
	console.log(`mock: started on 127.0.0.1:${MOCK_PORT}`);
}

async function startWeb(password) {
	const port = await freePort();
	const env = {
		PATH: process.env.PATH, HOME: process.env.HOME, FRONTEND_ENVIRONMENT: 'production',
		FRONTEND_OASUS_API_URL: `http://127.0.0.1:${MOCK_PORT}/api/v1`,
		FRONTEND_OASUS_ACCESS_HASH: hashPassword(WEB, password), FRONTEND_SESSION_SECRET: randomSecret(),
	};
	const proc = startProcess('bun', ['run', 'start', '--port', String(port), '--hostname', '127.0.0.1'], { cwd: WEB, env });
	started.procs.push(proc);
	try {
		await waitFor(async () => (await httpStatus(`http://127.0.0.1:${port}/api/health`)) === 200, 'web /api/health');
	} catch (error) {
		throw new Error(`${error.message}\n${proc.tail()}`);
	}
	console.log(`web: production start on 127.0.0.1:${port}`);
	return port;
}

function startEdge(webPort) {
	const compose = readFileSync(join(DEPLOY, 'compose.edge.yaml'), 'utf8');
	const real = readFileSync(join(DEPLOY, 'Caddyfile'), 'utf8');
	const image = pinnedCaddyImage(compose);
	const derived = deriveTestCaddyfile(real, { upstream: `host.docker.internal:${webPort}` });
	assertEdgeInvariants(real);
	assertEdgeInvariants(derived);
	const { removed, added } = changedLines(real, derived);
	check('test Caddyfile differs from the real one only by site address, tls block, upstream', removed.length === 5 && added.length === 3, `${removed.length} lines out, ${added.length} in`);
	check('derived Caddyfile keeps XFF overwrite, 421 catch-alls, log redaction, body cap, allow list', true);
	started.tmp = mkdtempSync(join(tmpdir(), 'oasus-edge-local-'));
	mkdirSync(join(started.tmp, 'caddy'));
	const file = join(started.tmp, 'caddy', 'Caddyfile');
	writeFileSync(file, derived);
	const suffix = randomSecret(4).toLowerCase().replace(/[^a-z0-9]/g, 'x');
	started.volume = `oasus-edge-local-${suffix}`;
	docker(['volume', 'create', started.volume]);
	const name = `oasus-edge-local-${suffix}`;
	const run = docker([
		'run', '-d', '--rm', '--name', name,
		'-p', `127.0.0.1:${HTTPS_PORT}:443`, '-p', `127.0.0.1:${HTTP_PORT}:80`,
		'--add-host', 'host.docker.internal:host-gateway',
		'-v', `${file}:/etc/caddy/Caddyfile:ro`, '-v', `${started.volume}:/data`, '--tmpfs', '/config:rw,nosuid,size=16m',
		'-e', 'OASUS_EDGE_ALLOW_CIDR=0.0.0.0/0 ::/0',
		'--read-only', '--tmpfs', '/tmp:rw,nosuid,size=16m', '--cap-drop', 'ALL', '--cap-add', 'NET_BIND_SERVICE',
		'--security-opt', 'no-new-privileges:true', image,
	]);
	if (run.status !== 0) throw new Error(`docker run failed: ${run.stderr}`);
	started.container = name;
	console.log(`edge: ${image.slice(0, 19)}... as ${name}`);
	return name;
}

const cookieAttrs = (header) => (Array.isArray(header) ? header.join('; ') : String(header ?? ''));

async function browserChecks(password, chromium) {
	const browser = await chromium.launch();
	const context = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1440, height: 900 } });
	const page = await context.newPage();
	const problems = [];
	const requested = new Set();
	page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && /mixed content|hydrat|insecure|Minified React/i.test(m.text())) problems.push(m.text()); else if (m.type() === 'error') problems.push(m.text()); });
	page.on('pageerror', (e) => problems.push(`pageerror ${e.message}`));
	page.on('request', (r) => requested.add(new URL(r.url()).protocol));
	let loginResponse = null;
	page.on('response', (r) => { if (r.url().endsWith('/api/session') && r.request().method() === 'POST') loginResponse = r; });

	const first = await page.goto(`${ORIGIN}/set-story`, { waitUntil: 'networkidle' });
	check('unauthenticated /set-story lands on /login over https', new URL(page.url()).pathname === '/login' && first?.ok(), page.url());
	await page.locator('#password').fill(password);
	await page.getByRole('button', { name: /sign in|log in|masuk|enter|continue/i }).first().click();
	await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 20_000 });
	check('login with the throwaway password works', !new URL(page.url()).pathname.startsWith('/login'), new URL(page.url()).pathname);

	const setCookie = cookieAttrs((await loginResponse?.allHeaders())?.['set-cookie']);
	check('Set-Cookie has Secure, HttpOnly and SameSite=lax', /;\s*secure/i.test(setCookie) && /;\s*httponly/i.test(setCookie) && /samesite=lax/i.test(setCookie), setCookie.replace(/=[^;]+/, '=<redacted>').slice(0, 120));
	const cookies = (await context.cookies()).filter((c) => c.name === 'oasus_session');
	check('session cookie stored as Secure + HttpOnly + Lax', cookies.length === 1 && cookies[0].secure && cookies[0].httpOnly && cookies[0].sameSite === 'Lax');

	const nav = await page.goto(`${ORIGIN}/set-story?start=2026-09-08&end=2026-09-08`, { waitUntil: 'networkidle' });
	check('session persists across a fresh navigation', new URL(page.url()).pathname === '/set-story' && nav?.ok(), page.url());
	await page.reload({ waitUntil: 'networkidle' });
	check('session persists across reload', new URL(page.url()).pathname === '/set-story');
	await page.locator('[data-slot="sst-subrow"]').first().waitFor({ timeout: 20_000 });
	const rows = await countAcrossWindows(page, '[data-slot="sst-subrow"]');
	check('/set-story shows 58 records for 2026-09-08 through the edge', rows === 58, `rows=${rows}`);

	const headers = (await nav?.allHeaders()) ?? {};
	check('response carries Strict-Transport-Security', /max-age=\d+/.test(headers['strict-transport-security'] ?? ''), headers['strict-transport-security']);
	check('CSP carries upgrade-insecure-requests', /upgrade-insecure-requests/.test(headers['content-security-policy'] ?? ''));
	check('Server header is stripped by the edge', headers.server === undefined, `server=${headers.server}`);
	check('no console, pageerror or hydration problems', problems.length === 0, problems.slice(0, 3).join(' | '));
	check('no non-https request, no mixed content', [...requested].every((p) => p === 'https:' || p === 'data:' || p === 'blob:'), [...requested].join(','));
	await browser.close();
}

async function rawChecks() {
	const noCookie = await raw({ port: HTTPS_PORT, path: '/api/sst/zones' });
	check('unauthenticated GET /api/sst/zones through the edge is 401', noCookie.status === 401, `status=${noCookie.status}`);
	const redirect = await raw({ scheme: 'http', port: HTTP_PORT, path: '/set-story?a=1', headers: { Host: 'localhost' } });
	check('http://localhost:8080 redirects to https', [301, 308].includes(redirect.status) && /^https:\/\/localhost/.test(redirect.headers.location ?? ''), `${redirect.status} -> ${redirect.headers.location}`);
	const unknown = await raw({ port: HTTPS_PORT, headers: { Host: 'evil.example.test' } });
	check('unknown Host header over https gets 421', unknown.status === 421, `status=${unknown.status}`);
	const unknownHttp = await raw({ scheme: 'http', port: HTTP_PORT, headers: { Host: 'evil.example.test' } });
	check('unknown Host header over http gets 421', unknownHttp.status === 421, `status=${unknownHttp.status}`);
	const sni = await raw({ port: HTTPS_PORT, servername: 'evil.example.test', headers: { Host: 'evil.example.test' } }).then((r) => `status ${r.status}`, (e) => `closed (${e.code ?? e.message})`);
	check('unknown SNI is refused (421 or closed), never served', /status 421|closed/.test(sni), sni);
}

async function limiterChecks(webPort) {
	const wrong = `wrong-${randomSecret(6)}`;
	const attempt = (port, scheme, n) => raw({ scheme, port, method: 'POST', path: '/api/session', headers: { ...JSON_HEADERS, 'X-Forwarded-For': FORGED(n) }, body: loginBody(wrong) }).then((r) => r.status);
	const direct = [];
	for (let n = 1; n <= 12; n += 1) direct.push(await attempt(webPort, 'http', n));
	check('CONTROL: straight to web, rotating forged XFF defeats the limiter (12 x 401)', direct.every((s) => s === 401), direct.join(','));
	const viaEdge = [];
	for (let n = 1; n <= 12; n += 1) viaEdge.push(await attempt(HTTPS_PORT, 'https', n));
	const expected = [...Array(LOGIN_MAX_ATTEMPTS).fill(401), 429, 429];
	check('through the edge, rotating forged XFF still throttles (10 x 401 then 429 429)', viaEdge.join() === expected.join(), viaEdge.join(','));
}

async function logChecks(container) {
	const canary = `canary-${randomSecret(4)}`;
	await raw({ port: HTTPS_PORT, path: `/api/health?probe=${canary}`, headers: { Cookie: `oasus_session=${canary}`, Authorization: `Bearer ${canary}`, 'X-Forwarded-For': '1.2.3.4' } });
	await sleep(500);
	const logs = docker(['logs', container]);
	const text = `${logs.stdout}\n${logs.stderr}`;
	const lines = text.split('\n').filter((l) => l.startsWith('{') && l.includes('"http.log.access'));
	const entries = lines.map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
	const probe = entries.find((e) => e.request?.uri === '/api/health');
	check('Caddy JSON access log has the probe request', Boolean(probe), `${entries.length} entries`);
	check('logged client ip is the edge-seen address, not the forged 1.2.3.x', entries.length > 0 && entries.every((e) => !/^1\.2\.3\./.test(e.request?.client_ip ?? e.request?.remote_ip ?? '')), `${probe?.request?.client_ip}`);
	check('log has no query string, no cookie value, no Authorization value', !text.includes(canary) && !text.includes('probe='));
	check('log has no Cookie / Authorization header and no Set-Cookie', entries.every((e) => !e.request?.headers?.Cookie && !e.request?.headers?.Authorization && !e.resp_headers?.['Set-Cookie']));
}

function validateRealCaddyfile() {
	const compose = readFileSync(join(DEPLOY, 'compose.edge.yaml'), 'utf8');
	const r = docker(['run', '--rm', '-v', `${join(DEPLOY, 'Caddyfile')}:/etc/caddy/Caddyfile:ro`,
		'-e', 'OASUS_EDGE_HOST=dash.example.duckdns.org', '-e', 'OASUS_EDGE_ACME_CA=https://acme-staging-v02.api.letsencrypt.org/directory',
		'-e', 'OASUS_EDGE_ACME_EMAIL=', '-e', 'OASUS_EDGE_ALLOW_CIDR=0.0.0.0/0 ::/0',
		pinnedCaddyImage(compose), 'caddy', 'validate', '--config', '/etc/caddy/Caddyfile']);
	check('caddy validate accepts the REAL Caddyfile (pinned image, dummy env)', r.status === 0 && /Valid configuration/.test(`${r.stdout}${r.stderr}`), (r.stderr.split('\n').find((l) => /Valid|error/i.test(l)) ?? '').slice(0, 100));
}

async function main() {
	for (const port of [HTTPS_PORT, HTTP_PORT]) if (await portIsBusy(port)) throw new Error(`port ${port} is busy; stop what holds it or set EDGE_LOCAL_*_PORT`);
	validateRealCaddyfile();
	const webRequire = createRequire(join(WEB, 'package.json'));
	const { chromium } = await import(pathToFileURL(webRequire.resolve('@playwright/test')).href).then((m) => m.default ?? m);
	const password = `pw-${randomSecret(12)}`;
	await ensureBuild();
	await ensureMock();
	const webPort = await startWeb(password);
	const container = startEdge(webPort);
	try {
		await waitFor(async () => (await raw({ port: HTTPS_PORT, path: '/api/health' }).catch(() => ({ status: 0 }))).status === 200, 'edge to serve /api/health', 30_000);
	} catch (error) {
		const logs = docker(['logs', '--tail', '25', container]);
		throw new Error(`${error.message}\n${logs.stdout}${logs.stderr}`.slice(0, 3000));
	}
	console.log('edge: serving /api/health over https (local CA)');
	await browserChecks(password, chromium);
	await rawChecks();
	await limiterChecks(webPort);
	await logChecks(container);
}

let failure = null;
try {
	await main();
} catch (error) {
	failure = error;
	console.error(`ERROR  ${error.message}`);
}
teardown();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} checks passed${failure ? ' (aborted by error)' : ''}`);
process.exit(failure || failed > 0 ? 1 : 0);
