// smoke.sh --edge <host>: checks through the public HTTPS edge. Real script, a scripted fake curl (no network).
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
if [[ "$all" == *"redirect_url"* ]]; then
	printf '%s' "\${FAKE_EDGE_REDIRECT:-308 https://${HOST}/}"; exit 0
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
		assert.match(r.out, /PASS +http redirects to https/);
		assert.match(r.out, /PASS +unauthenticated \/api\/sst\/zones over https \(401\)/);
		assert.match(r.out, /PASS +Strict-Transport-Security present/);
		assert.match(r.out, /RESULT PASS/);
		assert.doesNotMatch(r.out, /Password/);
	});
	it('queries https and http on the given host only', async () => {
		await edge();
		const log = sb.curlLog();
		assert.match(log, new RegExp(`https://${HOST.replaceAll('.', '\\.')}/api/health`));
		assert.match(log, new RegExp(`http://${HOST.replaceAll('.', '\\.')}/`));
		assert.doesNotMatch(log, /127\.0\.0\.1/);
	});
	it('FAIL when health is not 200', async () => {
		const r = await edge(undefined, { FAKE_EDGE_HEALTH_CODE: '502' });
		assert.equal(r.code, 1);
		assert.match(r.out, /FAIL +edge health/);
	});
	it('FAIL when http does not redirect to https', async () => {
		for (const redirect of ['200 ', '308 http://dash.example.duckdns.org/', '308 https://other.example/']) {
			const r = await edge(undefined, { FAKE_EDGE_REDIRECT: redirect });
			assert.equal(r.code, 1, redirect);
			assert.match(r.out, /FAIL +http redirects to https/);
		}
	});
	it('FAIL when /api/sst/zones is not 401 without a session', async () => {
		const r = await edge(undefined, { FAKE_EDGE_ZONES_CODE: '200' });
		assert.equal(r.code, 1);
		assert.match(r.out, /FAIL +unauthenticated \/api\/sst\/zones over https/);
	});
	it('reads Strict-Transport-Security from a page route, not from /api/*', async () => {
		await edge();
		const log = sb.curlLog();
		assert.match(log, /-D - .*https:\/\/dash\.example\.duckdns\.org\/login/);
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
	it('--insecure adds -k to the three https calls only, never to http, and ends PARTIAL (exit 2)', async () => {
		const r = await edge(['--edge', HOST, '--insecure']);
		assert.equal(r.code, 2, r.out);
		assert.match(r.out, /RESULT PARTIAL \(staging certificate not verified\)/);
		assert.match(r.out, /PASS +edge health \(200\)/);
		const lines = sb.curlLog().split('\n').filter(Boolean);
		const https = lines.filter((l) => l.includes(`https://${HOST}`));
		const http = lines.filter((l) => l.includes(`http://${HOST}`));
		assert.equal(https.length, 3);
		for (const l of https) assert.match(l, / -k /);
		for (const l of http) assert.doesNotMatch(l, / -k /);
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
