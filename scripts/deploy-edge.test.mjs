// deploy.sh pre-checks for the edge overlay (compose.edge.yaml). Real script, fake docker / git / ss.
import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { HASH, SECRET, makeSandbox, validEnv } from './deploy-test-kit.mjs';

const HOST = 'dash.example.duckdns.org';
const HEALTHY = 'oasus-v2-web-1 healthy\noasus-v2-edge-1 healthy\n';
const STAGING = 'https://acme-staging-v02.api.letsencrypt.org/directory';
const PROD_CA = 'https://acme-v02.api.letsencrypt.org/directory';
let sb;
beforeEach(() => {
	sb = makeSandbox();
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

describe('deploy.sh edge port check', () => {
	it('FAILS when 443 is already bound and the edge is not running; never builds', async () => {
		edgeEnv();
		const r = await deploy({ FAKE_SS_OUT: 'LISTEN 0 4096 0.0.0.0:443 0.0.0.0:*\\n' });
		assert.equal(r.code, 1);
		assert.match(r.out, /ports? 80\/443.*already bound|already bound.*80\/443/i);
		assert.equal(buildCalls().length, 0);
	});
	it('FAILS when 80 is bound on IPv6', async () => {
		edgeEnv();
		const r = await deploy({ FAKE_SS_OUT: 'LISTEN 0 4096 [::]:80 [::]:*\\n' });
		assert.equal(r.code, 1);
		assert.equal(buildCalls().length, 0);
	});
	it('ignores other ports and ports that merely end in 80 or 443', async () => {
		edgeEnv();
		const out = 'LISTEN 0 4096 127.0.0.1:3001 0.0.0.0:*\\nLISTEN 0 4096 0.0.0.0:8080 0.0.0.0:*\\nLISTEN 0 4096 0.0.0.0:3000 0.0.0.0:*\\nLISTEN 0 4096 0.0.0.0:5443 0.0.0.0:*\\n';
		assert.equal((await deploy({ FAKE_SS_OUT: out })).code, 0);
	});
	it('passes when the ports are bound by the running edge container (redeploy)', async () => {
		edgeEnv();
		const r = await deploy({ FAKE_SS_OUT: 'LISTEN 0 4096 0.0.0.0:443 0.0.0.0:*\\nLISTEN 0 4096 0.0.0.0:80 0.0.0.0:*\\n', FAKE_EDGE_RUNNING: 'oasus-v2-edge-1\\n' });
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
		const r = await deploy({ FAKE_SS_OUT: 'LISTEN 0 4096 0.0.0.0:443 0.0.0.0:*\\n' });
		assert.equal(r.code, 0, r.out);
		assert.doesNotMatch(sb.log(), /^ss /m);
		assert.doesNotMatch(sb.log(), /--filter/);
	});
	it('ignores OASUS_EDGE_* values without the overlay', async () => {
		sb.env(validEnv(['OASUS_EDGE_HOST=54.183.150.92']));
		assert.equal((await deploy()).code, 0);
	});
});
