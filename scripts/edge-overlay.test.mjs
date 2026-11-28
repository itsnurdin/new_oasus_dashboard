// Static checks of the edge overlay (deploy/compose.edge.yaml + deploy/Caddyfile) and, when docker is present, a
// `docker compose config` / `caddy validate` pass with dummy non-secret values. No VM, no network, no real certificate.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const DEPLOY = join(dirname(fileURLToPath(import.meta.url)), '..', 'deploy');
const read = (name) => readFileSync(join(DEPLOY, name), 'utf8');
const compose = read('compose.edge.yaml');
const caddyfile = read('Caddyfile');
const STAGING = 'https://acme-staging-v02.api.letsencrypt.org/directory';

const hasDocker = spawnSync('docker', ['info'], { stdio: 'ignore' }).status === 0;
const hasCaddyImage = hasDocker && spawnSync('docker', ['image', 'inspect', 'caddy:2-alpine'], { stdio: 'ignore' }).status === 0;

describe('compose.edge.yaml', () => {
	it('pins caddy by digest and names the version in a comment', () => {
		assert.match(compose, /image: caddy@sha256:[0-9a-f]{64}\b/);
		assert.match(compose, /#.*caddy:2-alpine.*v?2\.\d+\.\d+/i);
		assert.doesNotMatch(compose, /image: caddy:/);
	});
	it('publishes only 80 and 443 on 0.0.0.0', () => {
		const ports = [...compose.matchAll(/^\s+- "([^"]+:\d+:\d+)"/gm)].map((m) => m[1]);
		assert.deepEqual(ports.sort(), ['0.0.0.0:443:443', '0.0.0.0:80:80']);
	});
	it('joins only the internal network, never oldstack', () => {
		const service = compose.slice(compose.indexOf('  edge:'), compose.indexOf('\nvolumes:'));
		assert.match(service, /networks:\n\s+- internal/);
		assert.doesNotMatch(service, /oldstack/);
		assert.doesNotMatch(compose, /^networks:/m, 'the internal network comes from compose.yaml');
	});
	it('is hardened and limited', () => {
		for (const re of [
			/read_only: true/,
			/- \/tmp:rw,nosuid/,
			/cap_drop:\n\s+- ALL/,
			/cap_add:\n\s+- NET_BIND_SERVICE\n(?!\s+-)/,
			/no-new-privileges:true/,
			/mem_limit: 128m/,
			/memswap_limit: 128m/,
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
	});
	it('persists /data and /config in named volumes', () => {
		assert.match(compose, /oasus-v2-caddy-data:\/data/);
		assert.match(compose, /oasus-v2-caddy-config:\/config/);
		assert.match(compose, /name: oasus-v2-caddy-data/);
		assert.match(compose, /name: oasus-v2-caddy-config/);
		assert.match(compose, /Caddyfile:\/etc\/caddy\/Caddyfile:ro/);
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
		assert.doesNotMatch(compose + caddyfile, /duckdns_token|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
	});
	it('no script removes volumes or prunes', () => {
		for (const f of readdirSync(join(DEPLOY, 'scripts')).filter((n) => n.endsWith('.sh'))) {
			const text = read(join('scripts', f)).split('\n').filter((l) => !l.trim().startsWith('#')).join('\n');
			assert.doesNotMatch(text, /down\s+(-\S+\s+)*-v\b|volume\s+(rm|prune)|system\s+prune|image\s+prune|rm\s+-rf/, f);
		}
	});
});

describe('Caddyfile', () => {
	it('takes host, CA, email and allow list from the environment', () => {
		assert.match(caddyfile, /^\{\$OASUS_EDGE_HOST\} \{/m);
		assert.match(caddyfile, /tls \{\$OASUS_EDGE_ACME_EMAIL\} \{\n\s+ca \{\$OASUS_EDGE_ACME_CA\}/);
		assert.match(caddyfile, /not remote_ip \{\$OASUS_EDGE_ALLOW_CIDR\}/);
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
	it('answers 421 for any other Host on 443 and 80', () => {
		assert.match(caddyfile, /^:443 \{\n\theader -Server\n\trespond 421/m);
		assert.match(caddyfile, /^:80 \{\n\theader -Server\n\trespond 421/m);
	});
});

const dummy = { OASUS_RELEASE_TAG: 'v0.0.0', OASUS_WEB_PORT: '3001', FRONTEND_ENVIRONMENT: 'production', FRONTEND_OASUS_API_URL: 'http://x:1/api/v1', FRONTEND_OASUS_ACCESS_HASH: 'dummy', FRONTEND_SESSION_SECRET: 'dummy', OASUS_OLD_STACK_NETWORK: 'dummy-net' };
const composeConfig = (env) =>
	spawnSync('docker', ['compose', '-p', 'oasus-v2-edge-test', '-f', 'compose.yaml', '-f', 'compose.edge.yaml', 'config', '--quiet'], {
		cwd: DEPLOY,
		env: { PATH: process.env.PATH, HOME: process.env.HOME, ...dummy, ...env },
		encoding: 'utf8',
	});

describe('with docker', { skip: !hasDocker && 'docker not available' }, () => {
	it('compose config passes with a valid host', () => {
		const r = composeConfig({ OASUS_EDGE_HOST: 'dash.example.duckdns.org' });
		assert.equal(r.status, 0, r.stderr);
	});
	it('compose config refuses a missing OASUS_EDGE_HOST', () => {
		const r = composeConfig({});
		assert.notEqual(r.status, 0);
		assert.match(r.stderr, /OASUS_EDGE_HOST/);
	});
	it('caddy validate accepts the Caddyfile (empty and set email, open and CIDR allow list)', { skip: !hasCaddyImage && 'caddy:2-alpine not pulled' }, () => {
		for (const [email, cidr] of [['', '0.0.0.0/0 ::/0'], ['ops@example.com', '10.0.0.0/8 192.0.2.0/24']]) {
			const r = spawnSync('docker', ['run', '--rm', '-v', `${join(DEPLOY, 'Caddyfile')}:/etc/caddy/Caddyfile:ro`,
				'-e', `OASUS_EDGE_HOST=dash.example.duckdns.org`, '-e', `OASUS_EDGE_ACME_CA=${STAGING}`,
				'-e', `OASUS_EDGE_ACME_EMAIL=${email}`, '-e', `OASUS_EDGE_ALLOW_CIDR=${cidr}`,
				'caddy:2-alpine', 'caddy', 'validate', '--config', '/etc/caddy/Caddyfile'], { encoding: 'utf8' });
			assert.equal(r.status, 0, r.stderr);
			assert.match(`${r.stdout}${r.stderr}`, /Valid configuration/);
		}
	});
});
