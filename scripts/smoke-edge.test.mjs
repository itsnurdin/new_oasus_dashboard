// smoke.sh --edge <host> [--port N] [--insecure]: checks through the public HTTPS edge on port 3000 (no port 80, no redirect). Real script, a scripted fake curl (no network).
import assert from 'node:assert/strict';
import { chmodSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { makeSandbox } from './deploy-test-kit.mjs';

const HOST = 'dash.example.duckdns.org';
// Answers by URL and by the -w / -D flags the script uses. FAKE_EDGE_* env vars switch each answer.
const FAKE_EDGE_CURL = `#!/usr/bin/env bash
echo "ARGV: $*" >> "$FAKE_CURL_LOG"
url="\${@: -1}"
all=" $* "
if [[ "$url" == http://* ]]; then
	echo "UNEXPECTED plain http call: $url" >> "$FAKE_CURL_LOG"; printf '\\n000'; exit 0
fi
if [[ "$all" == *" -D "* ]]; then
	case "$url" in
		*/login)
			printf 'HTTP/2 200\\r\\ncontent-type: text/html\\r\\n'
			[ -n "\${FAKE_EDGE_NO_HSTS:-}" ] || printf 'strict-transport-security: max-age=63072000; includeSubDomains\\r\\n' ;;
		*)
			# the app sets no HSTS on /api/* (proxy.ts matcher excludes it)
			printf 'HTTP/2 %s\\r\\ncontent-type: application/json\\r\\n' "\${FAKE_EDGE_ZONES_CODE:-401}" ;;
	esac
	printf '\\r\\n'; exit 0
fi
case "$url" in
	*/api/health) printf '%s\\n%s' '{"status":"ok"}' "\${FAKE_EDGE_HEALTH_CODE:-200}" ;;
	*) printf '\\n000' ;;
esac
`;
let sb;
beforeEach(() => {
	sb = makeSandbox();
	sb.write('.release-current', 'v0.1.0\n');
	writeFileSync(join(sb.dir, '..', 'bin', 'curl'), FAKE_EDGE_CURL);
	chmodSync(join(sb.dir, '..', 'bin', 'curl'), 0o755);
});
afterEach(() => sb.cleanup());

const edge = (args = ['--edge', HOST], env = {}) => sb.run('smoke.sh', args, { SMOKE_TTY_DEVICE: '/nonexistent/tty', ...env });

describe('smoke.sh --edge', () => {
	it('RESULT PASS when every edge check holds, and never reads the password', async () => {
		const r = await edge();
		assert.equal(r.code, 0, r.out);
		assert.match(r.out, /PASS +edge health \(200\)/);
		assert.doesNotMatch(r.out, /redirect/i);
		assert.match(r.out, /PASS +unauthenticated \/api\/sst\/zones over https \(401\)/);
		assert.match(r.out, /PASS +Strict-Transport-Security present/);
		assert.match(r.out, /RESULT PASS/);
		assert.doesNotMatch(r.out, /Password/);
	});
	it('queries https://<host>:3000 only: no port 80, no plain http, no redirect probe', async () => {
		await edge();
		const log = sb.curlLog();
		const origin = `https://${HOST.replaceAll('.', '\\.')}:3000`;
		assert.match(log, new RegExp(`${origin}/api/health`));
		assert.match(log, new RegExp(`${origin}/api/sst/zones`));
		assert.match(log, new RegExp(`${origin}/login`));
		assert.doesNotMatch(log, /http:\/\/|UNEXPECTED|redirect_url|127\.0\.0\.1/);
	});
	it('--port N changes the port of every call (any position after the host)', async () => {
		for (const args of [['--edge', HOST, '--port', '8443'], ['--edge', HOST, '--insecure', '--port', '8443'], ['--edge', HOST, '--port', '8443', '--insecure']]) {
			sb.cleanup();
			sb = makeSandbox();
			sb.write('.release-current', 'v0.1.0\n');
			writeFileSync(join(sb.dir, '..', 'bin', 'curl'), FAKE_EDGE_CURL);
			chmodSync(join(sb.dir, '..', 'bin', 'curl'), 0o755);
			const r = await edge(args);
			assert.ok([0, 2].includes(r.code), r.out);
			const log = sb.curlLog();
			assert.match(log, /https:\/\/dash\.example\.duckdns\.org:8443\/api\/health/);
			assert.doesNotMatch(log, /:3000/);
		}
	});
	for (const bad of ['0', '65536', 'abc', '30 00', '-1', '3000x', '']) {
		it(`refuses --port '${bad}' with no curl call`, async () => {
			const r = await edge(['--edge', HOST, '--port', bad]);
			assert.equal(r.code, 1);
			assert.match(r.out, /port/);
			assert.equal(sb.curlLog(), '');
		});
	}
	it('refuses --port without a value and a repeated --port', async () => {
		for (const args of [['--edge', HOST, '--port'], ['--edge', HOST, '--port', '1', '--port', '2']]) {
			const r = await edge(args);
			assert.equal(r.code, 1);
			assert.match(r.out, /usage/);
		}
	});
	it('FAIL when health is not 200', async () => {
		const r = await edge(undefined, { FAKE_EDGE_HEALTH_CODE: '502' });
		assert.equal(r.code, 1);
		assert.match(r.out, /FAIL +edge health/);
	});
	it('FAIL when /api/sst/zones is not 401 without a session', async () => {
		const r = await edge(undefined, { FAKE_EDGE_ZONES_CODE: '200' });
		assert.equal(r.code, 1);
		assert.match(r.out, /FAIL +unauthenticated \/api\/sst\/zones over https/);
	});
	it('reads Strict-Transport-Security from a page route, not from /api/*', async () => {
		await edge();
		const log = sb.curlLog();
		assert.match(log, /-D - .*https:\/\/dash\.example\.duckdns\.org:3000\/login/);
	});
	it('FAIL when Strict-Transport-Security is missing', async () => {
		const r = await edge(undefined, { FAKE_EDGE_NO_HSTS: '1' });
		assert.equal(r.code, 1);
		assert.match(r.out, /FAIL +Strict-Transport-Security/);
		assert.match(r.out, /RESULT FAIL/);
	});
	it('sends no -k to a verifying run', async () => {
		await edge();
		assert.doesNotMatch(sb.curlLog(), / -k /);
	});
	it('--insecure adds -k to the three https calls and ends PARTIAL (exit 2)', async () => {
		const r = await edge(['--edge', HOST, '--insecure']);
		assert.equal(r.code, 2, r.out);
		assert.match(r.out, /RESULT PARTIAL \(staging certificate not verified\)/);
		assert.match(r.out, /PASS +edge health \(200\)/);
		const lines = sb.curlLog().split('\n').filter(Boolean);
		const https = lines.filter((l) => l.includes(`https://${HOST}:3000`));
		assert.equal(https.length, 3);
		assert.equal(lines.length, 3, 'no other curl call');
		for (const l of https) assert.match(l, / -k /);
	});
	it('--insecure still FAILs (exit 1) when a check fails', async () => {
		const r = await edge(['--edge', HOST, '--insecure'], { FAKE_EDGE_HEALTH_CODE: '502' });
		assert.equal(r.code, 1);
		assert.match(r.out, /RESULT FAIL/);
	});
	it('refuses an unknown option after the host', async () => {
		const r = await edge(['--edge', HOST, '--verbose']);
		assert.equal(r.code, 1);
		assert.match(r.out, /usage/);
		assert.equal(sb.curlLog(), '');
	});
	for (const bad of ['54.183.150.92', 'https://dash.duckdns.org', 'Dash.duckdns.org', 'dash.duckdns.org:443']) {
		it(`refuses host '${bad}' with no curl call`, async () => {
			const r = await edge(['--edge', bad]);
			assert.equal(r.code, 1);
			assert.match(r.out, /hostname/);
			assert.equal(sb.curlLog(), '');
		});
	}
	it('refuses --edge without a host', async () => {
		const r = await edge(['--edge']);
		assert.equal(r.code, 1);
		assert.match(r.out, /usage/);
	});
	it('does not touch the default tunnel checks (no upstream, no tty prompt)', async () => {
		const r = await edge();
		assert.doesNotMatch(r.out, /upstream|SKIP|PARTIAL/);
	});
});
