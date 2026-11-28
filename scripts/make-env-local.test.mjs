import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { FAKE_TOKEN, makeSandbox } from './deploy-test-kit.mjs';

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), '..', 'deploy', 'scripts', 'make-env-local.sh');
// Contains characters a shell and sed would mangle, so a leak through argv or env is easy to spot.
const PASSWORD = 'correct horse $battery staple 9!';

/** Runs the real script with the password on fd 3. Returns stdout, stderr and the argv the script was started with. */
function run({ password = PASSWORD, env = {}, hook = true, args = [] } = {}) {
	return new Promise((resolve) => {
		const argv = [SCRIPT, ...args];
		const child = spawn('bash', argv, {
			env: {
				PATH: process.env.PATH,
				...(hook ? { OASUS_MAKE_ENV_TEST: '1', OASUS_MAKE_ENV_TEST_PASSWORD_FD: '3' } : {}),
				...env,
			},
			stdio: ['ignore', 'pipe', 'pipe', 'pipe'],
		});
		let stdout = '';
		let stderr = '';
		child.stdout.on('data', (c) => {
			stdout += c;
		});
		child.stderr.on('data', (c) => {
			stderr += c;
		});
		child.stdio[3].end(`${password}\n`);
		child.on('close', (code) => resolve({ code, stdout, stderr, argv }));
	});
}

const parse = (body) => Object.fromEntries(body.trim().split('\n').map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));

describe('make-env-local.sh', () => {
	let sb;
	beforeEach(() => {
		sb = makeSandbox();
	});
	afterEach(() => sb.cleanup());

	it('prints the complete env body with the required keys and no forbidden key', async () => {
		const r = await run();
		assert.equal(r.code, 0, r.stderr);
		const env = parse(r.stdout);
		assert.deepEqual(Object.keys(env), [
			'COMPOSE_FILE', 'OASUS_WEB_PORT', 'OASUS_WEB_BIND', 'FRONTEND_ENVIRONMENT', 'FRONTEND_OASUS_API_URL',
			'OASUS_OLD_STACK_NETWORK', 'FRONTEND_OASUS_ACCESS_HASH', 'FRONTEND_SESSION_SECRET', 'FRONTEND_UPSTREAM_TIMEOUT_MS',
		]);
		assert.equal(env.OASUS_WEB_BIND, '127.0.0.1');
		assert.equal(env.FRONTEND_ENVIRONMENT, 'loopback');
		assert.equal(env.FRONTEND_OASUS_API_URL, 'http://dashboard2-backend:8000/api/v1');
		assert.match(env.FRONTEND_OASUS_ACCESS_HASH, /^'scrypt\$[\w-]+\$[\w-]+'$/);
		assert.match(env.FRONTEND_SESSION_SECRET, /^[A-Za-z0-9_-]{32,}$/);
		assert.doesNotMatch(r.stdout, /OASUS_RELEASE_TAG|FRONTEND_AUTH_DISABLED/);
	});

	it('output is accepted by the real deploy.sh pre-check (mode 600, fakes for docker and git)', async () => {
		const r = await run();
		sb.write('.env', r.stdout);
		const { chmodSync } = await import('node:fs');
		chmodSync(join(sb.dir, '.env'), 0o600);
		const d = await sb.run('deploy.sh', ['v0.1.0'], { FAKE_PS_OUT: 'oasus-v2-web-1 healthy\n' });
		assert.equal(d.code, 0, d.out);
		assert.doesNotMatch(d.out, /FRONTEND_|must have|is empty|must look like/);
		assert.ok(sb.log().includes('git fetch'), 'deploy.sh passed the pre-check and reached git fetch');
	});

	it('never leaks the password into stdout, stderr or argv, and uses a fresh secret each run', async () => {
		const a = await run();
		const b = await run();
		for (const r of [a, b]) {
			assert.ok(!r.stdout.includes(PASSWORD) && !r.stderr.includes(PASSWORD));
			assert.ok(!r.argv.join(' ').includes(PASSWORD));
		}
		assert.notEqual(parse(a.stdout).FRONTEND_SESSION_SECRET, parse(b.stdout).FRONTEND_SESSION_SECRET);
	});

	it('writes no file under the repo and keeps the password out of the script source', () => {
		assert.ok(!readFileSync(SCRIPT, 'utf8').includes(PASSWORD));
	});

	it('refuses a password under 20 characters and prints nothing on stdout', async () => {
		const r = await run({ password: 'x'.repeat(19) });
		assert.equal(r.code, 1);
		assert.match(r.stderr, /at least 20 characters/);
		assert.equal(r.stdout, '');
	});

	it('accepts exactly 20 characters', async () => {
		assert.equal((await run({ password: 'x'.repeat(20) })).code, 0);
	});

	it('refuses the test hook unless OASUS_MAKE_ENV_TEST=1', async () => {
		const r = await run({ env: { OASUS_MAKE_ENV_TEST: '0' } });
		assert.equal(r.code, 1);
		assert.match(r.stderr, /test-only hook/);
		assert.equal(r.stdout, '');
	});

	it('refuses a hook fd other than 3', async () => {
		const r = await run({ env: { OASUS_MAKE_ENV_TEST_PASSWORD_FD: '4' } });
		assert.equal(r.code, 1);
		assert.match(r.stderr, /only fd 3/);
	});

	describe('edge host (public HTTPS)', () => {
		const HOST = 'dash.example.duckdns.org';
		const STAGING = 'https://acme-staging-v02.api.letsencrypt.org/directory';

		it('with a host argument: overlay, production, host, staging CA, empty e-mail', async () => {
			const r = await run({ args: [HOST] });
			assert.equal(r.code, 0, r.stderr);
			const env = parse(r.stdout);
			assert.deepEqual(Object.keys(env), [
				'COMPOSE_FILE', 'OASUS_WEB_PORT', 'OASUS_WEB_BIND', 'FRONTEND_ENVIRONMENT', 'FRONTEND_OASUS_API_URL',
				'OASUS_OLD_STACK_NETWORK', 'FRONTEND_OASUS_ACCESS_HASH', 'FRONTEND_SESSION_SECRET', 'FRONTEND_UPSTREAM_TIMEOUT_MS',
				'OASUS_EDGE_HOST', 'OASUS_EDGE_ACME_CA', 'OASUS_EDGE_ACME_EMAIL',
			]);
			assert.equal(env.COMPOSE_FILE, 'compose.yaml:compose.edge.yaml');
			assert.equal(env.FRONTEND_ENVIRONMENT, 'production');
			assert.equal(env.OASUS_WEB_BIND, '127.0.0.1');
			assert.equal(env.OASUS_EDGE_HOST, HOST);
			assert.equal(env.OASUS_EDGE_ACME_CA, STAGING);
			assert.equal(env.OASUS_EDGE_ACME_EMAIL, '');
		});

		it('the edge body holds no DuckDNS token, no token key and no UUID; it names the token script on stderr', async () => {
			const r = await run({ args: [HOST] });
			assert.doesNotMatch(r.stdout, /^\w*(TOKEN|DUCKDNS)\w*=|duckdns_token|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/im);
			assert.match(r.stderr, /put-duckdns-token\.sh/);
			assert.match(r.stderr, /3000/);
			const none = await run();
			assert.doesNotMatch(none.stderr, /put-duckdns-token/);
		});

		it('the edge body leaves OASUS_EDGE_UID and OASUS_EDGE_BIND to the operator (defaults apply)', async () => {
			const env = parse((await run({ args: [HOST] })).stdout);
			assert.ok(!('OASUS_EDGE_UID' in env) && !('OASUS_EDGE_BIND' in env) && !('OASUS_EDGE_ALLOW_CIDR' in env));
		});

		it('an OASUS_EDGE_HOST in the environment works like the argument', async () => {
			const env = parse((await run({ env: { OASUS_EDGE_HOST: HOST } })).stdout);
			assert.equal(env.OASUS_EDGE_HOST, HOST);
			assert.equal(env.COMPOSE_FILE, 'compose.yaml:compose.edge.yaml');
		});

		it('without a host the body keeps loopback and has no edge key', async () => {
			const env = parse((await run()).stdout);
			assert.equal(env.FRONTEND_ENVIRONMENT, 'loopback');
			assert.equal(env.COMPOSE_FILE, 'compose.yaml');
			assert.ok(!Object.keys(env).some((k) => k.startsWith('OASUS_EDGE_')));
		});

		it('an empty host argument means no edge', async () => {
			assert.equal(parse((await run({ args: [''] })).stdout).FRONTEND_ENVIRONMENT, 'loopback');
		});

		it('the edge body is accepted by the real deploy.sh pre-check (ports free, fakes)', async () => {
			const r = await run({ args: [HOST] });
			sb.write('.env', r.stdout);
			const { chmodSync } = await import('node:fs');
			chmodSync(join(sb.dir, '.env'), 0o600);
			sb.secret(`${FAKE_TOKEN}\n`);
			const d = await sb.run('deploy.sh', ['v0.1.0'], { FAKE_PS_OUT: 'oasus-v2-web-1 healthy\noasus-v2-edge-1 healthy\n', OASUS_EDGE_UID: String(process.getuid()) });
			assert.equal(d.code, 0, d.out);
			assert.match(d.out, /NOTE.*STAGING/);
			assert.ok(sb.log().includes('git fetch'));
		});

		for (const bad of ['54.183.150.92', 'https://dash.duckdns.org', 'dash.duckdns.org:443', 'Dash.duckdns.org', 'dashboard', 'a b.duckdns.org']) {
			it(`refuses host '${bad}' before reading the password; stdout stays empty`, async () => {
				const r = await run({ args: [bad] });
				assert.equal(r.code, 1);
				assert.match(r.stderr, /OASUS_EDGE_HOST|hostname/);
				assert.equal(r.stdout, '');
			});
		}

		it('never leaks the password with an edge host', async () => {
			const r = await run({ args: [HOST] });
			assert.ok(!r.stdout.includes(PASSWORD) && !r.stderr.includes(PASSWORD));
		});

		it('refuses more than one argument', async () => {
			const r = await run({ args: [HOST, 'extra'] });
			assert.equal(r.code, 1);
			assert.match(r.stderr, /usage/);
		});
	});
});
