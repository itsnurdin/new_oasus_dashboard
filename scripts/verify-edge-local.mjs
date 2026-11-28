#!/usr/bin/env node
// Proves the HTTPS edge end to end on THIS machine, no VM, no DNS, no internet certificate, no secret on disk.
//   web (production build, throwaway password + session secret) <- the BUILT edge image (deploy/Dockerfile.edge: xcaddy +
//   DuckDNS plugin, run non-root, read-only rootfs, cap_drop ALL like compose.edge.yaml) with the real Caddyfile whose ONLY
//   change is the ACME part (acme_ca, acme_dns, tls block -> `tls internal`; plus the site address and the upstream)
//   <- Playwright Chromium + raw requests. Usage: node scripts/verify-edge-local.mjs
// The real edge listens only on 3000 (no port 80, no redirect); here it is published on 127.0.0.1:EDGE_LOCAL_HTTPS_PORT.
// No DuckDNS token, no ACME, no DNS: the dummy-token and ACME error path is shown by hand (docs/runbooks/local-dev.md).
// Env: EDGE_LOCAL_HTTPS_PORT (default 8443), EDGE_LOCAL_MOCK_PORT (default 8798), EDGE_LOCAL_IMAGE (use this prebuilt
// image instead of building oasus-edge:local-verify).
// Starts and stops only what it started (the container, its volumes, web, the mock if it was not already up, the image
// tag it built; a tag that existed before the run is never removed).
// Exit 0 = every check passed. Needs docker, bun, node 22 and Playwright Chromium (see docs/runbooks/local-dev.md).
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { assertEdgeInvariants, changedLines, deriveTestCaddyfile, edgeBuildPins, hardeningProblems, listeningPorts } from './lib/edge-local.mjs';
import { JSON_HEADERS, loginBody, raw } from './lib/edge-local-http.mjs';
import {
	buildIsStale, docker, freePort, hashPassword, httpStatus, portIsBusy, randomSecret, sleep, startProcess, waitFor,
} from './lib/edge-local-stack.mjs';
import { countAcrossWindows } from './lib/window-count.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const WEB = join(ROOT, 'web');
const DEPLOY = join(ROOT, 'deploy');
const HTTPS_PORT = Number(process.env.EDGE_LOCAL_HTTPS_PORT ?? 8443);
const MOCK_PORT = Number(process.env.EDGE_LOCAL_MOCK_PORT ?? 8798);
const ORIGIN = `https://localhost:${HTTPS_PORT}`;
const LOGIN_MAX_ATTEMPTS = 10; // web/src/config/auth.ts
const FORGED = (n) => `1.2.3.${n}`;
const IMAGE_TAG = 'oasus-edge:local-verify';
const EDGE_UID = 10001; // Dockerfile.edge default and compose.edge.yaml default

const results = [];
const check = (name, ok, detail = '') => {
	results.push({ name, ok: Boolean(ok) });
	console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  [${detail}]` : ''}`);
};

const started = { procs: [], container: null, volumes: [], image: null, tmp: null };

function teardown() {
	if (started.container) docker(['stop', '-t', '3', started.container]);
	for (const volume of started.volumes) docker(['volume', 'rm', '-f', volume]);
	if (started.image) docker(['rmi', started.image]);
	for (const proc of started.procs) proc.stop();
	if (started.tmp?.startsWith(tmpdir())) rmSync(started.tmp, { recursive: true, force: true });
	console.log(`teardown: container=${started.container ?? '-'} volumes=${started.volumes.length} image=${started.image ?? '-'} processes=${started.procs.length} tmp=${started.tmp ? 'removed' : '-'}`);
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

function ensureImage(dockerfile) {
	const pins = edgeBuildPins(dockerfile);
	if (process.env.EDGE_LOCAL_IMAGE) {
		console.log(`image: using prebuilt ${process.env.EDGE_LOCAL_IMAGE}`);
		return { tag: process.env.EDGE_LOCAL_IMAGE, pins };
	}
	const existed = docker(['image', 'inspect', IMAGE_TAG]).status === 0;
	const build = docker(['build', '-q', '-f', join(DEPLOY, 'Dockerfile.edge'), '-t', IMAGE_TAG, DEPLOY]);
	if (build.status !== 0) throw new Error(`docker build failed:\n${`${build.stdout}${build.stderr}`.slice(-2000)}`);
	if (!existed) started.image = IMAGE_TAG;
	console.log(`image: built ${IMAGE_TAG} from deploy/Dockerfile.edge${existed ? ' (tag existed, kept afterwards)' : ''}`);
	return { tag: IMAGE_TAG, pins };
}

function imageChecks({ tag, pins }) {
	const version = docker(['run', '--rm', '--entrypoint', 'caddy', tag, 'version']).stdout.trim();
	check(`built caddy version equals the pin ${pins.caddyVersion}`, version.startsWith(`${pins.caddyVersion} `), version.split(' ')[0]);
	const modules = docker(['run', '--rm', '--entrypoint', 'caddy', tag, 'list-modules']).stdout.split('\n').map((l) => l.trim());
	check('built caddy has dns.providers.duckdns', modules.includes('dns.providers.duckdns'));
	const info = docker(['run', '--rm', '--entrypoint', 'caddy', tag, 'build-info']).stdout;
	check(`built caddy carries ${pins.plugin} ${pins.pluginVersion}`, new RegExp(`dep\\s+${pins.plugin.replace(/\./g, '\\.')}\\s+${pins.pluginVersion}\\b`).test(info));
}

function startEdge(webPort, image) {
	const real = readFileSync(join(DEPLOY, 'Caddyfile'), 'utf8');
	const derived = deriveTestCaddyfile(real, { upstream: `host.docker.internal:${webPort}` });
	assertEdgeInvariants(real);
	assertEdgeInvariants(derived);
	const { removed, added } = changedLines(real, derived);
	check('test Caddyfile differs from the real one only by ACME globals, site address, tls block, upstream', removed.length === 11 && added.length === 3, `${removed.length} lines out, ${added.length} in`);
	check('derived Caddyfile has no acme_ca, no acme_dns, no DuckDNS token path, and uses tls internal', !/acme_ca|acme_dns|duckdns|propagation_/i.test(derived.split('\n').filter((l) => !l.trim().startsWith('#')).join('\n')) && /^\ttls internal$/m.test(derived));
	check('derived Caddyfile keeps XFF overwrite, 421 catch-alls, log redaction, body cap, allow list, https_port 3000', true);
	started.tmp = mkdtempSync(join(tmpdir(), 'oasus-edge-local-'));
	mkdirSync(join(started.tmp, 'caddy'));
	const file = join(started.tmp, 'caddy', 'Caddyfile');
	writeFileSync(file, derived);
	const suffix = randomSecret(4).toLowerCase().replace(/[^a-z0-9]/g, 'x');
	const data = `oasus-edge-local-data-${suffix}`;
	const config = `oasus-edge-local-config-${suffix}`;
	for (const volume of [data, config]) {
		docker(['volume', 'create', volume]);
		started.volumes.push(volume);
	}
	const name = `oasus-edge-local-${suffix}`;
	// Same hardening as compose.edge.yaml: uid, read-only root, tmpfs /tmp, cap_drop ALL and NO cap_add, no-new-privileges,
	// limits, named volumes for /data and /config (a new volume inherits the owner from the image).
	const run = docker([
		'run', '-d', '--rm', '--name', name, '--user', `${EDGE_UID}:${EDGE_UID}`,
		'-p', `127.0.0.1:${HTTPS_PORT}:3000`,
		'--add-host', 'host.docker.internal:host-gateway',
		'-v', `${file}:/etc/caddy/Caddyfile:ro`, '-v', `${data}:/data`, '-v', `${config}:/config`,
		'-e', 'OASUS_EDGE_ALLOW_CIDR=0.0.0.0/0 ::/0',
		'--read-only', '--tmpfs', '/tmp:rw,nosuid,size=16m', '--cap-drop', 'ALL',
		'--security-opt', 'no-new-privileges:true',
		'--memory', '192m', '--memory-swap', '192m', '--cpus', '0.5', '--pids-limit', '64', image,
	]);
	if (run.status !== 0) throw new Error(`docker run failed: ${run.stderr}`);
	started.container = name;
	console.log(`edge: ${image} as ${name}`);
	return name;
}

function hardeningChecks(container) {
	const inspect = JSON.parse(docker(['inspect', container]).stdout)[0];
	const problems = hardeningProblems(inspect);
	check('container hardening equals compose.edge.yaml (non-root, read-only, cap_drop ALL, no cap_add, no-new-privileges)', problems.length === 0, problems.join('; '));
	const uid = docker(['exec', container, 'id', '-u']).stdout.trim();
	check(`caddy process runs as uid ${EDGE_UID}, not root`, uid === String(EDGE_UID), `uid=${uid}`);
	const ports = listeningPorts(docker(['exec', container, 'netstat', '-tln']).stdout);
	check('no listener on 80 or 443; only 3000 plus the loopback admin port 2019', ports.every((p) => p !== 80 && p !== 443) && ports.includes(3000) && ports.every((p) => [2019, 3000].includes(p)), `ports=${ports.join(',')}`);
	const write = docker(['exec', container, 'sh', '-c', 'touch /etc/probe 2>&1; echo rc=$?']);
	check('root filesystem is read-only in practice', /rc=[1-9]/.test(write.stdout), write.stdout.trim().slice(0, 80));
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
	const unknown = await raw({ port: HTTPS_PORT, headers: { Host: 'evil.example.test' } });
	check('unknown Host header over https gets 421', unknown.status === 421, `status=${unknown.status}`);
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

async function main() {
	for (const port of [HTTPS_PORT]) if (await portIsBusy(port)) throw new Error(`port ${port} is busy; stop what holds it or set EDGE_LOCAL_*_PORT`);
	const webRequire = createRequire(join(WEB, 'package.json'));
	const { chromium } = await import(pathToFileURL(webRequire.resolve('@playwright/test')).href).then((m) => m.default ?? m);
	const password = `pw-${randomSecret(12)}`;
	const image = ensureImage(readFileSync(join(DEPLOY, 'Dockerfile.edge'), 'utf8'));
	imageChecks(image);
	await ensureBuild();
	await ensureMock();
	const webPort = await startWeb(password);
	const container = startEdge(webPort, image.tag);
	try {
		await waitFor(async () => (await raw({ port: HTTPS_PORT, path: '/api/health' }).catch(() => ({ status: 0 }))).status === 200, 'edge to serve /api/health', 30_000);
	} catch (error) {
		const logs = docker(['logs', '--tail', '25', container]);
		throw new Error(`${error.message}\n${logs.stdout}${logs.stderr}`.slice(0, 3000));
	}
	console.log('edge: serving /api/health over https (local CA)');
	hardeningChecks(container);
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
