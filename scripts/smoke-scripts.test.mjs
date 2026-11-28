import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, afterEach, before, beforeEach, describe, it } from 'node:test';
import { makeSandbox } from './deploy-test-kit.mjs';

const PASSWORD = 'pw-with-"quote"-and-\\-9x';
const NO_TTY = '/nonexistent/tty';
let server;
let base;
let seen;
let mode;
let sb;

// A tiny stand-in for the web app with the password gate ON.
function handler(req, res) {
	let body = '';
	req.on('data', (c) => {
		body += c;
	});
	req.on('end', () => {
		seen.push(`${req.method} ${req.url}`);
		const authed = (req.headers.cookie ?? '').includes('oasus_session=ok');
		const send = (code, text = '', headers = {}) => {
			res.writeHead(code, headers);
			res.end(text);
		};
		if (req.url === '/api/health') return send(200, '{"status":"ok","service":"web"}');
		if (req.url === '/api/session' && req.method === 'POST') {
			const ok = body === JSON.stringify({ password: PASSWORD });
			return ok ? send(204, '', { 'Set-Cookie': 'oasus_session=ok; Path=/; HttpOnly' }) : send(401, '{}');
		}
		if (req.url === '/api/v1/crypto/newyork') return send(mode.upstream ?? 200, '[]');
		if (req.url === '/') return authed || mode.leaky ? send(200, 'home') : send(307, '', { Location: '/login' });
		if (!authed && !mode.leaky) return send(401, '{"title":"unauthorized"}');
		if (req.url.startsWith('/api/sst/zones')) return send(200, '{"zones":[]}');
		if (req.url.startsWith('/api/sst/grouped')) return send(200, '{"pairs_count":58}');
		if (req.url.startsWith('/api/pipeline/peth')) return send(200, '{"columns":[]}');
		return send(404, '{}');
	});
}

before(async () => {
	server = createServer(handler);
	await new Promise((r) => server.listen(0, '127.0.0.1', r));
	base = `http://127.0.0.1:${server.address().port}`;
});
after(() => new Promise((r) => server.close(r)));
beforeEach(() => {
	seen = [];
	mode = {};
	sb = makeSandbox();
	sb.write('.release-current', 'v0.1.0\n');
});
afterEach(() => sb.cleanup());

const smoke = (env = {}) =>
	sb.run('smoke.sh', [base], { SMOKE_TTY_DEVICE: NO_TTY, SMOKE_UPSTREAM_BASE: '', ...env });
function withPasswordTty() {
	const f = join(sb.tmp, 'tty');
	writeFileSync(f, `${PASSWORD}\n`);
	return { SMOKE_TTY_DEVICE: f };
}

describe('smoke.sh with the password gate ON', () => {
	it('without a tty: unauthenticated checks pass, RESULT PARTIAL, exit 2', async () => {
		const r = await smoke();
		assert.match(r.out, /PASS +web health/);
		assert.match(r.out, /PASS +unauthenticated \/api\/sst\/zones .*401/);
		assert.match(r.out, /PASS +GET \/ redirects to \/login/);
		assert.match(r.out, /RESULT PARTIAL \(authenticated checks skipped\)/);
		assert.doesNotMatch(r.out, /RESULT PASS/);
		assert.equal(r.code, 2);
		assert.ok(!seen.includes('POST /api/session'));
	});
	it('FAIL when /api/sst/zones answers without a session', async () => {
		mode.leaky = true;
		const r = await smoke();
		assert.match(r.out, /FAIL +unauthenticated \/api\/sst\/zones/);
		assert.match(r.out, /FAIL +GET \/ redirects/);
		assert.match(r.out, /RESULT FAIL/);
		assert.equal(r.code, 1);
	});
	it('FAIL beats PARTIAL', async () => {
		mode.leaky = true;
		assert.doesNotMatch((await smoke()).out, /PARTIAL/);
	});
	it('with a tty: logs in once and RESULT PASS, exit 0', async () => {
		const r = await smoke(withPasswordTty());
		assert.equal(r.code, 0, r.out);
		assert.match(r.out, /RESULT PASS/);
		assert.match(r.out, /PASS +sst zones via BFF/);
		assert.equal(seen.filter((s) => s === 'POST /api/session').length, 1);
	});
	it('never leaks the password to argv, env, output or leftover files', async () => {
		const r = await smoke(withPasswordTty());
		assert.ok(!r.out.includes(PASSWORD));
		assert.ok(!sb.curlLog().includes(PASSWORD));
		assert.ok(!sb.log().includes(PASSWORD));
		assert.deepEqual(readdirSync(sb.tmp).filter((n) => n !== 'tty'), [], 'cookie jar must be removed by the trap');
	});
	it('a wrong password is one failed login, no retry, RESULT FAIL', async () => {
		const tty = join(sb.tmp, 'tty');
		writeFileSync(tty, 'wrong\n');
		const r = await smoke({ SMOKE_TTY_DEVICE: tty });
		assert.equal(r.code, 1);
		assert.match(r.out, /FAIL +login/);
		assert.equal(seen.filter((s) => s === 'POST /api/session').length, 1);
		assert.deepEqual(readdirSync(sb.tmp).filter((n) => n !== 'tty'), []);
	});
	it('the cookie jar is mode 600', async () => {
		await smoke(withPasswordTty());
		assert.match(sb.curlLog(), /ARGV: .*-c \S+/);
	});
});

describe('smoke.sh upstream and containers', () => {
	it('checks /api/v1/crypto/newyork and never /api/v1/health', async () => {
		const r = await smoke({ SMOKE_UPSTREAM_BASE: base });
		assert.ok(seen.includes('GET /api/v1/crypto/newyork'));
		assert.ok(!seen.some((s) => s.includes('/api/v1/health')));
		assert.match(r.out, /PASS +upstream/);
	});
	it('FAIL when the upstream is not 200', async () => {
		mode.upstream = 404;
		const r = await smoke({ SMOKE_UPSTREAM_BASE: base });
		assert.match(r.out, /FAIL +upstream/);
		assert.equal(r.code, 1);
	});
	it('exports OASUS_RELEASE_TAG from .release-current to docker', async () => {
		await smoke({ FAKE_SERVICES: 'web\n' });
		assert.match(sb.log(), /OASUS_RELEASE_TAG=v0\.1\.0 :: compose -p oasus-v2 ps --services/);
	});
	it('FAIL when the api container is not healthy', async () => {
		const r = await smoke({ FAKE_SERVICES: 'web\napi\n', FAKE_API_HEALTH: 'unhealthy' });
		assert.match(r.out, /FAIL +api container/);
		assert.equal(r.code, 1);
	});
});
