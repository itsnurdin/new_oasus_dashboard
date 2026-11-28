// Static checks of the edge overlay (deploy/compose.edge.yaml + deploy/Caddyfile) and, when docker is present, a
// `docker compose config` / `caddy validate` pass with dummy non-secret values. No VM, no network, no real certificate.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const DEPLOY = join(dirname(fileURLToPath(import.meta.url)), '..', 'deploy');
const read = (name) => readFileSync(join(DEPLOY, name), 'utf8');
const compose = read('compose.edge.yaml');
const caddyfile = read('Caddyfile');
const dockerfile = read('Dockerfile.edge');
const STAGING = 'https://acme-staging-v02.api.letsencrypt.org/directory';
const ZERO_UUID = '00000000-0000-0000-0000-000000000000';
// Built from deploy/Dockerfile.edge: `docker build -f deploy/Dockerfile.edge -t oasus-edge:dns01-test deploy`.
const TEST_IMAGE = process.env.OASUS_EDGE_TEST_IMAGE ?? 'oasus-edge:dns01-test';

const hasDocker = spawnSync('docker', ['info'], { stdio: 'ignore' }).status === 0;
const hasEdgeImage = hasDocker && spawnSync('docker', ['image', 'inspect', TEST_IMAGE], { stdio: 'ignore' }).status === 0;
const code = (text) => text.split('\n').filter((l) => !l.trim().startsWith('#')).join('\n');

describe('Dockerfile.edge', () => {
	const froms = [...dockerfile.matchAll(/^FROM (\S+)(?: AS (\w+))?$/gm)];
	it('is multi-stage: caddy:2-builder-alpine builds, caddy:2-alpine runs, both pinned by digest', () => {
		assert.equal(froms.length, 2);
		assert.match(froms[0][1], /^caddy:2-builder-alpine@sha256:[0-9a-f]{64}$/);
		assert.equal(froms[0][2], 'builder');
		assert.match(froms[1][1], /^caddy:2-alpine@sha256:[0-9a-f]{64}$/);
	});
	it('records the base image versions in comments', () => {
		assert.match(dockerfile, /#.*caddy:2-alpine.*Caddy v2\.\d+\.\d+/);
		assert.match(dockerfile, /#.*caddy:2-builder-alpine.*xcaddy v\d+\.\d+\.\d+/);
	});
	it('builds Caddy with the DuckDNS plugin pinned to an exact version, and Caddy itself pinned', () => {
		assert.match(dockerfile, /xcaddy build v2\.\d+\.\d+ \\\n\s+--with github\.com\/caddy-dns\/duckdns@(v\d+\.\d+\.\d+|[0-9a-f]{40})\b/);
		assert.doesNotMatch(dockerfile, /duckdns@(latest|master|main)\b/);
	});
	it('copies the built binary into the runtime image', () => {
		assert.match(dockerfile, /COPY --from=builder \S+ \/usr\/bin\/caddy/);
	});
	it('runs as a non-root user and needs no capability', () => {
		assert.match(dockerfile, /^USER (?!root\b|0\b)\S+/m);
		assert.doesNotMatch(code(dockerfile), /NET_BIND_SERVICE|setcap -[^r]|setcap cap_/);
		assert.match(dockerfile, /&& setcap -r \/out\/caddy/, 'the file capability is removed, or cap_drop ALL cannot exec the binary');
	});
	it('chowns /data and /config to that user so a new named volume is writable', () => {
		assert.match(dockerfile, /chown -R \S+ \/data \/config/);
	});
	it('keeps .env and secrets/ out of the build context (deploy/.dockerignore ignores everything but the Dockerfile)', () => {
		const ignore = read('.dockerignore').split('\n').filter((l) => l && !l.startsWith('#'));
		assert.deepEqual(ignore, ['*', '!Dockerfile.edge']);
	});
	it('exposes 3000 only and holds no secret, token build arg or env', () => {
		assert.match(dockerfile, /^EXPOSE 3000$/m);
		assert.doesNotMatch(code(dockerfile), /EXPOSE (80|443)\b|TOKEN|DUCKDNS_API|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
	});
});

describe('compose.edge.yaml', () => {
	it('builds the edge from Dockerfile.edge and tags it oasus-edge:<release tag>', () => {
		assert.match(compose, /build:\n\s+context: \.\n\s+dockerfile: Dockerfile\.edge/);
		assert.match(compose, /image: oasus-edge:\$\{OASUS_RELEASE_TAG:\?[^}]+\}/);
		assert.doesNotMatch(compose, /image: caddy/);
	});
	it('publishes only 3000 (on 0.0.0.0 unless OASUS_EDGE_BIND names an address), never 80 or 443', () => {
		const ports = [...compose.matchAll(/^\s+- "([^"]+:\d+:\d+)"/gm)].map((m) => m[1]);
		assert.deepEqual(ports, ['${OASUS_EDGE_BIND:-0.0.0.0}:3000:3000']);
		assert.doesNotMatch(code(compose), /\b(80|443)\b/);
	});
	it('joins only the internal network, never oldstack', () => {
		const service = compose.slice(compose.indexOf('  edge:'), compose.indexOf('\nsecrets:'));
		assert.match(service, /networks:\n\s+- internal/);
		assert.doesNotMatch(service, /oldstack/);
		assert.doesNotMatch(compose, /^networks:/m, 'the internal network comes from compose.yaml');
	});
	it('is hardened and limited, with no capability added', () => {
		for (const re of [
			/read_only: true/,
			/- \/tmp:rw,nosuid/,
			/cap_drop:\n\s+- ALL\n(?!\s+-)/,
			/no-new-privileges:true/,
			/mem_limit: 192m/,
			/memswap_limit: 192m/,
			/cpus: 0\.5/,
			/pids_limit: 64/,
			/restart: unless-stopped/,
			/healthcheck:/,
			/driver: json-file/,
			/max-size: "10m"/,
			/max-file: "5"/,
		]) {
			assert.match(compose, re);
		}
		assert.doesNotMatch(code(compose), /cap_add|NET_BIND_SERVICE|privileged/);
	});
	it('runs as the non-root uid that owns the secret file (OASUS_EDGE_UID, default 10001), also baked into the image', () => {
		assert.match(compose, /user: "\$\{OASUS_EDGE_UID:-10001\}:\$\{OASUS_EDGE_UID:-10001\}"/);
		assert.match(compose, /args:\n(\s+#.*\n)*\s+EDGE_UID: \$\{OASUS_EDGE_UID:-10001\}/);
		assert.match(dockerfile, /^ARG EDGE_UID=10001$/m);
	});
	it('persists /data and /config in named volumes', () => {
		assert.match(compose, /oasus-v2-caddy-data:\/data/);
		assert.match(compose, /oasus-v2-caddy-config:\/config/);
		assert.match(compose, /name: oasus-v2-caddy-data/);
		assert.match(compose, /name: oasus-v2-caddy-config/);
		assert.match(compose, /Caddyfile:\/etc\/caddy\/Caddyfile:ro/);
	});
	it('mounts the DuckDNS token as a file-based compose secret, never as an environment variable', () => {
		assert.match(compose, /^secrets:\n\s+duckdns_token:\n\s+file: \.\/secrets\/duckdns_token$/m);
		assert.match(compose, /^\s+secrets:\n\s+- duckdns_token$/m);
		const env = code(compose.slice(compose.indexOf('    environment:'), compose.indexOf('    secrets:')));
		assert.doesNotMatch(env, /duckdns_token|api_token|token:/i);
		const args = code(compose.slice(compose.indexOf('      args:'), compose.indexOf('    image:')));
		assert.doesNotMatch(args, /duckdns|token/i, 'no build arg may carry the token');
	});
	it('requires OASUS_EDGE_HOST and defaults the CA to the Let\'s Encrypt staging directory', () => {
		assert.match(compose, /OASUS_EDGE_HOST: \$\{OASUS_EDGE_HOST:\?[^}]+\}/);
		assert.ok(compose.includes(`\${OASUS_EDGE_ACME_CA:-${STAGING}}`));
		assert.match(compose, /OASUS_EDGE_ACME_EMAIL: \$\{OASUS_EDGE_ACME_EMAIL:-\}/);
		assert.match(compose, /OASUS_EDGE_ALLOW_CIDR: \$\{OASUS_EDGE_ALLOW_CIDR:-0\.0\.0\.0\/0 ::\/0\}/);
	});
	it('waits for web to be healthy', () => {
		assert.match(compose, /depends_on:\n\s+web:\n\s+condition: service_healthy/);
	});
	it('holds no secret value', () => {
		assert.doesNotMatch(compose + caddyfile + dockerfile, /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
	});
	it('no script removes volumes or prunes', () => {
		for (const f of readdirSync(join(DEPLOY, 'scripts')).filter((n) => n.endsWith('.sh'))) {
			const text = read(join('scripts', f)).split('\n').filter((l) => !l.trim().startsWith('#')).join('\n');
			assert.doesNotMatch(text, /down\s+(-\S+\s+)*-v\b|volume\s+(rm|prune)|system\s+prune|image\s+prune|rm\s+-rf/, f);
		}
	});
});

describe('Caddyfile', () => {
	const global = caddyfile.slice(caddyfile.indexOf('{\n'), caddyfile.indexOf('\n}\n') + 3);
	it('listens only on 3000 with DNS-01 through DuckDNS, the token read from the secret file', () => {
		assert.match(global, /^\thttps_port 3000$/m);
		assert.match(global, /^\tauto_https disable_redirects$/m);
		assert.match(global, /^\tacme_ca \{\$OASUS_EDGE_ACME_CA\}$/m);
		assert.match(global, /^\tacme_dns duckdns \{file\.\/run\/secrets\/duckdns_token\}$/m);
		assert.doesNotMatch(code(caddyfile), /\{env\.[A-Z_]*(TOKEN|DUCKDNS)|api_token [0-9a-f]/i);
	});
	it('has no port 80, port 443, http_port or http:// site', () => {
		assert.doesNotMatch(code(caddyfile), /:80\b|:443\b|http_port|http:\/\//);
		assert.doesNotMatch(code(caddyfile), /auto_https (off|disable_certs)/);
	});
	it('takes host, CA, email and allow list from the environment', () => {
		assert.match(caddyfile, /^\{\$OASUS_EDGE_HOST\}:3000 \{/m);
		assert.match(caddyfile, /^\ttls \{\$OASUS_EDGE_ACME_EMAIL\} \{/m);
		assert.match(caddyfile, /not remote_ip \{\$OASUS_EDGE_ALLOW_CIDR\}/);
	});
	it('waits for DuckDNS TXT propagation and resolves through 1.1.1.1 and 8.8.8.8', () => {
		assert.match(caddyfile, /^\t\tpropagation_delay \d+s$/m);
		assert.match(caddyfile, /^\t\tpropagation_timeout \d+m$/m);
		assert.match(caddyfile, /^\t\tresolvers 1\.1\.1\.1 8\.8\.8\.8$/m);
	});
	it('overwrites X-Forwarded-For and sets proto and host', () => {
		assert.match(caddyfile, /reverse_proxy web:3000/);
		assert.match(caddyfile, /header_up X-Forwarded-For \{remote_host\}/);
		assert.match(caddyfile, /header_up X-Forwarded-Proto https/);
		assert.match(caddyfile, /header_up Host \{host\}/);
	});
	it('strips Server, caps the body, sets timeouts, and leaves HSTS to the app', () => {
		assert.match(caddyfile, /^\s+header -Server$/m);
		assert.match(caddyfile, /max_size 1MB/);
		for (const t of ['read_body', 'read_header', 'write', 'idle']) assert.match(caddyfile, new RegExp(`\\b${t} \\d+s`));
		assert.doesNotMatch(caddyfile, /Strict-Transport-Security/i);
	});
	it('logs JSON to stdout without query string, cookies or Authorization', () => {
		assert.match(caddyfile, /output stdout/);
		assert.match(caddyfile, /wrap json/);
		assert.match(caddyfile, /request>uri regexp \\\?\.\* ""/);
		for (const f of ['request>headers>Cookie', 'request>headers>Authorization', 'resp_headers>Set-Cookie']) {
			assert.ok(caddyfile.includes(`${f} delete`), f);
		}
	});
	it('answers 421 for any other Host or SNI on the same port 3000', () => {
		assert.match(caddyfile, /^:3000 \{\n\theader -Server\n\trespond 421/m);
	});
});

const dummy = { OASUS_RELEASE_TAG: 'v0.0.0', OASUS_WEB_PORT: '3001', FRONTEND_ENVIRONMENT: 'production', FRONTEND_OASUS_API_URL: 'http://x:1/api/v1', FRONTEND_OASUS_ACCESS_HASH: 'dummy', FRONTEND_SESSION_SECRET: 'dummy', OASUS_OLD_STACK_NETWORK: 'dummy-net' };
const composeConfig = (env, args = ['--quiet']) =>
	spawnSync('docker', ['compose', '-p', 'oasus-v2-edge-test', '-f', 'compose.yaml', '-f', 'compose.edge.yaml', 'config', ...args], {
		cwd: DEPLOY,
		env: { PATH: process.env.PATH, HOME: process.env.HOME, ...dummy, ...env },
		encoding: 'utf8',
	});

describe('with docker', { skip: !hasDocker && 'docker not available' }, () => {
	it('compose config passes with a valid host and the secret file present', () => {
		const r = composeConfig({ OASUS_EDGE_HOST: 'dash.example.duckdns.org' });
		assert.equal(r.status, 0, r.stderr);
	});
	it('compose config refuses a missing OASUS_EDGE_HOST', () => {
		const r = composeConfig({});
		assert.notEqual(r.status, 0);
		assert.match(r.stderr, /OASUS_EDGE_HOST/);
	});
	it('compose config publishes only 3000 and carries the secret, no token variable', () => {
		const r = composeConfig({ OASUS_EDGE_HOST: 'dash.example.duckdns.org' }, []);
		assert.equal(r.status, 0, r.stderr);
		const edge = r.stdout.slice(r.stdout.indexOf('\n  edge:'), r.stdout.indexOf('\n  web:'));
		assert.match(edge, /host_ip: 0\.0\.0\.0/);
		assert.match(edge, /published: "3000"/);
		assert.doesNotMatch(edge, /published: "(80|443)"/);
		assert.match(edge, /secrets:\n\s+- source: duckdns_token/);
		assert.match(edge, /user: 10001:10001/);
		assert.match(r.stdout, /image: oasus-edge:v0\.0\.0/);
	});
});

describe('with the built edge image', { skip: (!hasEdgeImage && `${TEST_IMAGE} not built (docker build -f deploy/Dockerfile.edge -t ${TEST_IMAGE} deploy)`) || false }, () => {
	const run = (envHost, caddyArgs, { email = '', cidr = '0.0.0.0/0 ::/0' } = {}) => {
		const dir = mkdtempSync(join(tmpdir(), 'oasus-edge-secret-'));
		try {
			writeFileSync(join(dir, 'duckdns_token'), `${ZERO_UUID}\n`);
			return spawnSync('docker', ['run', '--rm', '--read-only', '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges:true',
				'-v', `${join(DEPLOY, 'Caddyfile')}:/etc/caddy/Caddyfile:ro`, '-v', `${join(dir, 'duckdns_token')}:/run/secrets/duckdns_token:ro`,
				'-e', `OASUS_EDGE_HOST=${envHost}`, '-e', `OASUS_EDGE_ACME_CA=${STAGING}`,
				'-e', `OASUS_EDGE_ACME_EMAIL=${email}`, '-e', `OASUS_EDGE_ALLOW_CIDR=${cidr}`,
				TEST_IMAGE, 'caddy', ...caddyArgs], { encoding: 'utf8' });
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	};
	it('contains the DuckDNS DNS provider module', () => {
		const r = spawnSync('docker', ['run', '--rm', TEST_IMAGE, 'caddy', 'list-modules'], { encoding: 'utf8' });
		assert.match(r.stdout, /^dns\.providers\.duckdns$/m);
	});
	it('runs as a non-root user', () => {
		const r = spawnSync('docker', ['run', '--rm', TEST_IMAGE, 'id', '-u'], { encoding: 'utf8' });
		assert.notEqual(r.stdout.trim(), '0');
		assert.match(r.stdout.trim(), /^\d+$/);
	});
	it('caddy validate accepts the Caddyfile (empty and set email, open and CIDR allow list)', () => {
		for (const opts of [{ email: '', cidr: '0.0.0.0/0 ::/0' }, { email: 'ops@example.com', cidr: '10.0.0.0/8 192.0.2.0/24' }]) {
			const r = run('dash.example.duckdns.org', ['validate', '--config', '/etc/caddy/Caddyfile'], opts);
			assert.equal(r.status, 0, r.stderr);
			assert.match(`${r.stdout}${r.stderr}`, /Valid configuration/);
		}
	});
	it('the adapted config listens only on :3000 and has no redirect listener', () => {
		const r = run('dash.example.duckdns.org', ['adapt', '--config', '/etc/caddy/Caddyfile']);
		assert.equal(r.status, 0, r.stderr);
		const http = JSON.parse(r.stdout).apps.http;
		const listens = Object.values(http.servers).flatMap((srv) => srv.listen);
		assert.deepEqual(listens, [':3000']);
		assert.equal(http.https_port, 3000);
		for (const srv of Object.values(http.servers)) assert.equal(srv.automatic_https.disable_redirects, true);
	});
	it('the adapted ACME issuer uses DNS-01 only: DuckDNS, secret file placeholder, resolvers, no HTTP-01 or TLS-ALPN-01', () => {
		const r = run('dash.example.duckdns.org', ['adapt', '--config', '/etc/caddy/Caddyfile']);
		const policies = JSON.parse(r.stdout).apps.tls.automation.policies;
		assert.ok(policies.length > 0);
		for (const policy of policies) {
			for (const issuer of policy.issuers) {
				assert.equal(issuer.ca, STAGING);
				assert.equal(issuer.challenges.dns.provider.name, 'duckdns');
				assert.equal(issuer.challenges.dns.provider.api_token, '{file./run/secrets/duckdns_token}');
				assert.notEqual(issuer.challenges.http?.disabled, false);
				assert.notEqual(issuer.challenges['tls-alpn']?.disabled, false);
			}
		}
		assert.deepEqual(policies[0].issuers[0].challenges.dns.resolvers, ['1.1.1.1', '8.8.8.8']);
		assert.ok(policies[0].issuers[0].challenges.dns.propagation_delay > 0);
	});
});
