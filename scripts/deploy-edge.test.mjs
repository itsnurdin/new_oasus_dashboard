// deploy.sh pre-checks for the edge overlay (compose.edge.yaml). Real script, fake docker / git / ss.
import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { FAKE_TOKEN, HASH, SECRET, makeSandbox, validEnv } from './deploy-test-kit.mjs';

const HOST = 'dash.example.duckdns.org';
const HEALTHY = 'oasus-v2-web-1 healthy\noasus-v2-edge-1 healthy\n';
const STAGING = 'https://acme-staging-v02.api.letsencrypt.org/directory';
const PROD_CA = 'https://acme-v02.api.letsencrypt.org/directory';
let sb;
const UID = String(process.getuid());
beforeEach(() => {
	sb = makeSandbox();
	sb.secret(`${FAKE_TOKEN}\n`);
});
afterEach(() => sb.cleanup());

/** Edge .env: production, the overlay in COMPOSE_FILE, a valid host. `over` replaces or (null) removes a key. */
function edgeEnv(over = {}) {
	const base = validEnv().filter((l) => !/^(FRONTEND_ENVIRONMENT|OASUS_WEB_BIND)=/.test(l));
	const all = {
		COMPOSE_FILE: 'compose.yaml:compose.edge.yaml',
		FRONTEND_ENVIRONMENT: 'production',
		OASUS_WEB_BIND: '127.0.0.1',
		OASUS_EDGE_HOST: HOST,
		OASUS_EDGE_UID: UID,
		...over,
	};
	sb.env([...base, ...Object.entries(all).filter(([, v]) => v !== null).map(([k, v]) => `${k}=${v}`)]);
}
const deploy = (env = {}) => sb.run('deploy.sh', ['v0.1.0'], { FAKE_PS_OUT: HEALTHY, ...env });
const dockerCalls = () => sb.log().split('\n').filter((l) => l.includes(' :: '));
const buildCalls = () => dockerCalls().filter((l) => / (build|up) /.test(l));

describe('deploy.sh edge pre-checks: accepted', () => {
	it('accepts a valid edge .env, notes the staging CA, no tunnel-login warning', async () => {
		edgeEnv();
		const r = await deploy();
		assert.equal(r.code, 0, r.out);
		assert.match(r.out, /NOTE.*STAGING/);
		assert.doesNotMatch(r.out, /WARNING/);
		assert.ok(!r.out.includes(HASH) && !r.out.includes(SECRET));
	});
	it('notes staging when the CA is explicitly the staging URL', async () => {
		edgeEnv({ OASUS_EDGE_ACME_CA: STAGING });
		assert.match((await deploy()).out, /NOTE.*STAGING/);
	});
	it('stays quiet about staging for the production CA', async () => {
		edgeEnv({ OASUS_EDGE_ACME_CA: PROD_CA });
		const r = await deploy();
		assert.equal(r.code, 0, r.out);
		assert.doesNotMatch(r.out, /STAGING/);
	});
	it('accepts the overlay together with the api overlay, an email and a CIDR allow list', async () => {
		edgeEnv({
			COMPOSE_FILE: 'compose.yaml:compose.api.yaml:compose.edge.yaml',
			OASUS_EDGE_ACME_EMAIL: 'ops@example.com',
			OASUS_EDGE_ALLOW_CIDR: '203.0.113.7/32 2001:db8::/32',
		});
		assert.equal((await deploy()).code, 0);
	});
	it('takes COMPOSE_FILE from the caller environment too (compose gives it precedence)', async () => {
		edgeEnv({ COMPOSE_FILE: null, OASUS_EDGE_HOST: 'Bad_Host' });
		const r = await deploy({ COMPOSE_FILE: 'compose.yaml:compose.edge.yaml' });
		assert.equal(r.code, 1);
		assert.match(r.out, /OASUS_EDGE_HOST/);
	});
});

describe('deploy.sh edge pre-checks: refused before any docker call', () => {
	it('FAILS on FRONTEND_ENVIRONMENT=loopback', async () => {
		edgeEnv({ FRONTEND_ENVIRONMENT: 'loopback' });
		const r = await deploy();
		assert.equal(r.code, 1);
		assert.match(r.out, /loopback/);
		assert.match(r.out, /production/);
		assert.equal(dockerCalls().length, 0);
	});
	it('FAILS on a missing FRONTEND_ENVIRONMENT', async () => {
		edgeEnv({ FRONTEND_ENVIRONMENT: null });
		const r = await deploy();
		assert.equal(r.code, 1);
		assert.match(r.out, /FRONTEND_ENVIRONMENT/);
	});
	for (const bind of ['0.0.0.0', '10.0.0.5', 'localhost']) {
		it(`FAILS on OASUS_WEB_BIND=${bind}`, async () => {
			edgeEnv({ OASUS_WEB_BIND: bind });
			const r = await deploy();
			assert.equal(r.code, 1);
			assert.match(r.out, /OASUS_WEB_BIND/);
			assert.equal(dockerCalls().length, 0);
		});
	}
	it('accepts an unset OASUS_WEB_BIND (default 127.0.0.1)', async () => {
		edgeEnv({ OASUS_WEB_BIND: null });
		assert.equal((await deploy()).code, 0);
	});
	for (const [name, host] of [
		['empty', ''],
		['missing', null],
		['an IPv4 address', '54.183.150.92'],
		['a scheme', 'https://dash.duckdns.org'],
		['a port', 'dash.duckdns.org:443'],
		['a path', 'dash.duckdns.org/x'],
		['uppercase', 'Dash.duckdns.org'],
		['no dot', 'dashboard'],
		['an underscore', 'da_sh.duckdns.org'],
		['a leading hyphen', '-dash.duckdns.org'],
		['a trailing hyphen', 'dash-.duckdns.org'],
		['an empty label', 'dash..duckdns.org'],
		['a trailing dot', 'dash.duckdns.org.'],
		['a numeric top label', 'dash.duckdns.123'],
		['a wildcard', '*.duckdns.org'],
		['a space', 'dash duckdns.org'],
		['a Caddyfile injection', 'dash.duckdns.org{'],
	]) {
		it(`FAILS on OASUS_EDGE_HOST: ${name}`, async () => {
			edgeEnv({ OASUS_EDGE_HOST: host });
			const r = await deploy();
			assert.equal(r.code, 1, r.out);
			assert.match(r.out, /OASUS_EDGE_HOST/);
			assert.equal(dockerCalls().length, 0);
		});
	}
	for (const ca of ['http://acme.example/dir', 'acme.example', `${STAGING} extra`, 'https://a{b}/x']) {
		it(`FAILS on OASUS_EDGE_ACME_CA=${ca}`, async () => {
			edgeEnv({ OASUS_EDGE_ACME_CA: ca });
			const r = await deploy();
			assert.equal(r.code, 1);
			assert.match(r.out, /OASUS_EDGE_ACME_CA/);
			assert.equal(dockerCalls().length, 0);
		});
	}
	for (const email of ['no-at-sign', 'a b@example.com', 'a@b{c}.com']) {
		it(`FAILS on OASUS_EDGE_ACME_EMAIL=${email}`, async () => {
			edgeEnv({ OASUS_EDGE_ACME_EMAIL: email });
			const r = await deploy();
			assert.equal(r.code, 1);
			assert.match(r.out, /OASUS_EDGE_ACME_EMAIL/);
		});
	}
	for (const cidr of ['evil}', '10.0.0.0/8; respond', 'all']) {
		it(`FAILS on OASUS_EDGE_ALLOW_CIDR=${cidr}`, async () => {
			edgeEnv({ OASUS_EDGE_ALLOW_CIDR: cidr });
			const r = await deploy();
			assert.equal(r.code, 1);
			assert.match(r.out, /OASUS_EDGE_ALLOW_CIDR/);
		});
	}
});

describe('deploy.sh edge port check (3000)', () => {
	const OLD = 'LISTEN 0 4096 0.0.0.0:3000 0.0.0.0:*\\n';
	it('FAILS with a clear message when the old dashboard still publishes 0.0.0.0:3000; never builds', async () => {
		edgeEnv();
		const r = await deploy({ FAKE_SS_OUT: OLD });
		assert.equal(r.code, 1);
		assert.match(r.out, /port 3000 is already bound/i);
		assert.match(r.out, /move the old dashboard/i);
		assert.match(r.out, /127\.0\.0\.1:3000/);
		assert.equal(buildCalls().length, 0);
	});
	for (const [name, line] of [['IPv6 wildcard', 'LISTEN 0 4096 [::]:3000 [::]:*\\n'], ['star', 'LISTEN 0 4096 *:3000 *:*\\n']]) {
		it(`FAILS when 3000 is bound on the ${name}`, async () => {
			edgeEnv();
			const r = await deploy({ FAKE_SS_OUT: line });
			assert.equal(r.code, 1);
			assert.match(r.out, /port 3000 is already bound/i);
			assert.equal(buildCalls().length, 0);
		});
	}
	it('FAILS with the Linux wildcard-conflict hint when only 127.0.0.1:3000 is bound (old dashboard already moved)', async () => {
		edgeEnv();
		const r = await deploy({ FAKE_SS_OUT: 'LISTEN 0 4096 127.0.0.1:3000 0.0.0.0:*\\n' });
		assert.equal(r.code, 1);
		assert.match(r.out, /127\.0\.0\.1:3000/);
		assert.match(r.out, /OASUS_EDGE_BIND/);
		assert.equal(buildCalls().length, 0);
	});
	it('accepts OASUS_EDGE_BIND=<address> next to the old dashboard on 127.0.0.1:3000', async () => {
		edgeEnv({ OASUS_EDGE_BIND: '172.31.5.10' });
		const r = await deploy({ FAKE_SS_OUT: 'LISTEN 0 4096 127.0.0.1:3000 0.0.0.0:*\\n' });
		assert.equal(r.code, 0, r.out);
	});
	it('FAILS with OASUS_EDGE_BIND=<address> when that address or a wildcard holds 3000', async () => {
		edgeEnv({ OASUS_EDGE_BIND: '172.31.5.10' });
		for (const line of ['LISTEN 0 4096 172.31.5.10:3000 0.0.0.0:*\\n', OLD]) {
			const r = await deploy({ FAKE_SS_OUT: line });
			assert.equal(r.code, 1, line);
			assert.match(r.out, /port 3000 is already bound/i);
		}
	});
	for (const bind of ['localhost', '1.2.3', '999.1.1.1', '10.0.0.1:3000', '0.0.0.0/0']) {
		it(`FAILS on OASUS_EDGE_BIND=${bind}`, async () => {
			edgeEnv({ OASUS_EDGE_BIND: bind });
			const r = await deploy();
			assert.equal(r.code, 1);
			assert.match(r.out, /OASUS_EDGE_BIND/);
			assert.equal(dockerCalls().length, 0);
		});
	}
	it('ignores other ports and ports that merely end in 3000', async () => {
		edgeEnv();
		const out = 'LISTEN 0 4096 127.0.0.1:3001 0.0.0.0:*\\nLISTEN 0 4096 0.0.0.0:8080 0.0.0.0:*\\nLISTEN 0 4096 0.0.0.0:443 0.0.0.0:*\\nLISTEN 0 4096 0.0.0.0:13000 0.0.0.0:*\\nLISTEN 0 4096 0.0.0.0:80 0.0.0.0:*\\n';
		assert.equal((await deploy({ FAKE_SS_OUT: out })).code, 0);
	});
	it('does not care about ports 80 and 443 any more', async () => {
		edgeEnv();
		const r = await deploy({ FAKE_SS_OUT: 'LISTEN 0 4096 0.0.0.0:443 0.0.0.0:*\\nLISTEN 0 4096 [::]:80 [::]:*\\n' });
		assert.equal(r.code, 0, r.out);
	});
	it('passes when 3000 is held by the running edge container (redeploy)', async () => {
		edgeEnv();
		const r = await deploy({ FAKE_SS_OUT: OLD, FAKE_EDGE_RUNNING: 'oasus-v2-edge-1\\n' });
		assert.equal(r.code, 0, r.out);
	});
	it('looks for the edge by compose labels and runs ss -ltn', async () => {
		edgeEnv();
		await deploy();
		assert.match(sb.log(), /ps --filter label=com\.docker\.compose\.project=oasus-v2 --filter label=com\.docker\.compose\.service=edge/);
		assert.match(sb.log(), /^ss -ltn$/m);
	});
	it('does not run ss or look for the edge without the overlay', async () => {
		sb.env(validEnv());
		const r = await deploy({ FAKE_SS_OUT: OLD });
		assert.equal(r.code, 0, r.out);
		assert.doesNotMatch(sb.log(), /^ss /m);
		assert.doesNotMatch(sb.log(), /--filter/);
	});
	it('ignores OASUS_EDGE_* values without the overlay', async () => {
		sb.env(validEnv(['OASUS_EDGE_HOST=54.183.150.92']));
		assert.equal((await deploy()).code, 0);
	});
});

describe('deploy.sh DuckDNS token pre-check (never prints the content)', () => {
	const refused = async (extra = {}) => {
		const r = await deploy(extra);
		assert.equal(r.code, 1, r.out);
		assert.equal(dockerCalls().length, 0, 'no docker call before the token check passes');
		assert.ok(!r.out.includes(FAKE_TOKEN), 'the token content must never be printed');
		return r;
	};
	it('accepts one UUID line, mode 600, regular file, owned by the edge uid; prints no content', async () => {
		edgeEnv();
		const r = await deploy();
		assert.equal(r.code, 0, r.out);
		assert.ok(!r.out.includes(FAKE_TOKEN));
		assert.ok(!sb.log().includes(FAKE_TOKEN));
	});
	it('accepts the token without a trailing newline and in upper case', async () => {
		edgeEnv();
		sb.secret(FAKE_TOKEN.toUpperCase().replaceAll('0', 'A'));
		assert.equal((await deploy()).code, 0);
	});
	it('FAILS when the file is missing and points to put-duckdns-token.sh', async () => {
		edgeEnv();
		const { rmSync } = await import('node:fs');
		rmSync(sb.secretPath());
		const r = await refused();
		assert.match(r.out, /secrets\/duckdns_token/);
		assert.match(r.out, /put-duckdns-token\.sh/);
	});
	it('FAILS when it is a directory or a symlink', async () => {
		edgeEnv();
		const { mkdirSync, rmSync, symlinkSync, writeFileSync } = await import('node:fs');
		rmSync(sb.secretPath());
		mkdirSync(sb.secretPath());
		assert.match((await refused()).out, /regular file/);
		rmSync(sb.secretPath(), { recursive: true });
		writeFileSync(`${sb.secretPath()}.real`, `${FAKE_TOKEN}\n`);
		symlinkSync(`${sb.secretPath()}.real`, sb.secretPath());
		assert.match((await refused()).out, /regular file/);
	});
	for (const mode of [0o644, 0o640, 0o660, 0o400, 0o700]) {
		it(`FAILS on mode ${mode.toString(8)} (must be exactly 600)`, async () => {
			edgeEnv();
			sb.secret(`${FAKE_TOKEN}\n`, { mode });
			assert.match((await refused()).out, /mode 600/);
		});
	}
	it('FAILS when the file is empty', async () => {
		edgeEnv();
		sb.secret('');
		assert.match((await refused()).out, /empty/);
	});
	for (const [name, body] of [
		['two lines', `${FAKE_TOKEN}\n${FAKE_TOKEN}\n`],
		['a blank second line', `${FAKE_TOKEN}\n\n`],
		['a comment line before it', `# token\n${FAKE_TOKEN}\n`],
		['CRLF', `${FAKE_TOKEN}\r\n`],
		['trailing space', `${FAKE_TOKEN} \n`],
		['a prefix', `token=${FAKE_TOKEN}\n`],
		['quotes', `"${FAKE_TOKEN}"\n`],
		['a short UUID', '0000000-0000-0000-0000-000000000000\n'],
		['a non-hex UUID', 'zzzzzzzz-0000-0000-0000-000000000000\n'],
		['a plain word', 'not-a-token\n'],
	]) {
		it(`FAILS on ${name}, without echoing the content`, async () => {
			edgeEnv();
			sb.secret(body);
			const r = await refused();
			assert.match(r.out, /exactly one line.*UUID|UUID/i);
			assert.ok(!r.out.includes('not-a-token') && !r.out.includes('zzzzzzzz'));
		});
	}
	it('FAILS when the file owner is not the edge uid, and says which variable fixes it', async () => {
		edgeEnv({ OASUS_EDGE_UID: String(process.getuid() + 7) });
		const r = await refused();
		assert.match(r.out, /owner/i);
		assert.match(r.out, /OASUS_EDGE_UID/);
	});
	it('FAILS on the default uid 10001 when the file belongs to someone else', async () => {
		edgeEnv({ OASUS_EDGE_UID: null });
		if (process.getuid() === 10001) return;
		const r = await refused();
		assert.match(r.out, /10001/);
	});
	it('takes OASUS_EDGE_UID from the caller environment too', async () => {
		edgeEnv({ OASUS_EDGE_UID: '4242' });
		const r = await deploy({ OASUS_EDGE_UID: UID });
		assert.equal(r.code, 0, r.out);
	});
	for (const bad of ['0', 'root', '-1', '10 01', '1e3', '12345678901']) {
		it(`FAILS on OASUS_EDGE_UID=${bad} (never root, numeric only)`, async () => {
			edgeEnv({ OASUS_EDGE_UID: bad });
			const r = await refused();
			assert.match(r.out, /OASUS_EDGE_UID/);
		});
	}
	it('does not check the token without the overlay', async () => {
		sb.env(validEnv());
		const { rmSync } = await import('node:fs');
		rmSync(sb.secretPath());
		assert.equal((await deploy()).code, 0);
	});
	it('the script source never prints, copies or greps the token into output', async () => {
		const { readFileSync } = await import('node:fs');
		const src = readFileSync(`${sb.dir}/scripts/deploy.sh`, 'utf8');
		const code = src.split('\n').filter((l) => !l.trim().startsWith('#')).join('\n');
		assert.doesNotMatch(code, /cat[^\n]*duckdns_token|\$\(<[^\n]*duckdns_token|<\s*"?\$secret_file"?\s*\)|set -x/);
		assert.doesNotMatch(code, /(echo|printf)[^\n]*\$\(?(cat|head|tail|<)[^\n]*secret/);
	});
});

describe('deploy.sh builds one service at a time (no parallel Go + next build on the live host)', () => {
	const buildOnly = (env = {}) => sb.run('deploy.sh', ['--build-only', 'v0.1.0'], { FAKE_PS_OUT: HEALTHY, ...env });
	const buildLines = () => dockerCalls().filter((l) => / build /.test(l));
	it('runs one `compose build` per service, web first, never a bare all-services build', async () => {
		edgeEnv();
		const r = await deploy({ FAKE_CONFIG_SERVICES: 'edge\nweb\n' });
		assert.equal(r.code, 0, r.out);
		const lines = buildLines();
		assert.equal(lines.length, 2, lines.join('\n'));
		assert.match(lines[0], / build --pull web$/);
		assert.match(lines[1], / build --pull edge$/);
	});
	it('--build-only builds, skips the port-3000 check and never runs up or writes release files', async () => {
		edgeEnv();
		const r = await buildOnly({ FAKE_SS_OUT: 'LISTEN 0 4096 0.0.0.0:3000 0.0.0.0:*\n', FAKE_CONFIG_SERVICES: 'web\nedge\n' });
		assert.equal(r.code, 0, r.out);
		assert.equal(buildLines().length, 2);
		assert.ok(!dockerCalls().some((l) => / up /.test(l)));
		assert.equal(sb.read('.release-current'), null);
		assert.match(r.out, /build-only/i);
	});
	it('--build-only still runs the .env checks', async () => {
		edgeEnv({ FRONTEND_ENVIRONMENT: 'loopback' });
		const r = await buildOnly();
		assert.equal(r.code, 1);
		assert.equal(buildLines().length, 0);
	});
	it('a plain deploy still refuses a busy port 3000 before building', async () => {
		edgeEnv();
		const r = await deploy({ FAKE_SS_OUT: 'LISTEN 0 4096 0.0.0.0:3000 0.0.0.0:*\n' });
		assert.equal(r.code, 1);
		assert.equal(buildCalls().length, 0);
	});
});
