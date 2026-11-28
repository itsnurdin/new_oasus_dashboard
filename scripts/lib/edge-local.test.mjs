import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { assertEdgeInvariants, changedLines, deriveTestCaddyfile, edgeBuildPins, hardeningProblems, listeningPorts } from './edge-local.mjs';

const DEPLOY = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'deploy');
const real = readFileSync(join(DEPLOY, 'Caddyfile'), 'utf8');
const dockerfile = readFileSync(join(DEPLOY, 'Dockerfile.edge'), 'utf8');

describe('edgeBuildPins', () => {
	const pins = edgeBuildPins(dockerfile);
	it('reads the caddy version and the DuckDNS plugin pin from the xcaddy line', () => {
		assert.match(pins.caddyVersion, /^v\d+\.\d+\.\d+$/);
		assert.equal(pins.plugin, 'github.com/caddy-dns/duckdns');
		assert.match(pins.pluginVersion, /^v\d+\.\d+\.\d+$/);
	});
	it('requires both base images to be pinned by digest', () => {
		assert.equal(pins.images.length, 2);
		for (const image of pins.images) assert.match(image, /^caddy:[\w.-]+@sha256:[0-9a-f]{64}$/);
	});
	it('refuses a tag, a floating caddy version and an unpinned plugin', () => {
		assert.throws(() => edgeBuildPins(dockerfile.replace(/@sha256:[0-9a-f]{64}/, '')), /digest/);
		assert.throws(() => edgeBuildPins(dockerfile.replace(/xcaddy build v[\d.]+/, 'xcaddy build')), /caddy version/);
		assert.throws(() => edgeBuildPins(dockerfile.replace(/duckdns@v[\d.]+/, 'duckdns@latest')), /plugin/);
		assert.throws(() => edgeBuildPins(dockerfile.replace(/duckdns@v[\d.]+/, 'duckdns')), /plugin/);
	});
});

describe('listeningPorts', () => {
	const netstat = [
		'Active Internet connections (only servers)',
		'Proto Recv-Q Send-Q Local Address           Foreign Address         State',
		'tcp        0      0 127.0.0.1:2019          0.0.0.0:*               LISTEN',
		'tcp        0      0 :::3000                 :::*                    LISTEN',
	].join('\n');
	it('lists the listening TCP ports, v4 and v6', () => {
		assert.deepEqual(listeningPorts(netstat), [2019, 3000]);
	});
	it('sees port 80 and 443 when they are open', () => {
		assert.deepEqual(listeningPorts(`${netstat}\ntcp 0 0 0.0.0.0:80 0.0.0.0:* LISTEN\ntcp 0 0 :::443 :::* LISTEN`), [80, 443, 2019, 3000]);
	});
});

describe('hardeningProblems', () => {
	const good = {
		Config: { User: '10001:10001' },
		HostConfig: {
			ReadonlyRootfs: true, CapDrop: ['ALL'], CapAdd: null, SecurityOpt: ['no-new-privileges:true'], Privileged: false,
		},
	};
	it('accepts the compose hardening', () => {
		assert.deepEqual(hardeningProblems(good), []);
	});
	it('names every missing flag', () => {
		const bad = { Config: { User: 'root' }, HostConfig: { ReadonlyRootfs: false, CapDrop: null, CapAdd: ['NET_BIND_SERVICE'], SecurityOpt: null, Privileged: false } };
		const problems = hardeningProblems(bad).join('|');
		for (const word of ['non-root', 'read-only', 'cap_drop', 'cap_add', 'no-new-privileges']) assert.match(problems, new RegExp(word));
	});
});

describe('deriveTestCaddyfile', () => {
	const derived = deriveTestCaddyfile(real, { upstream: 'host.docker.internal:3999' });
	it('swaps exactly the ACME globals, the site address, the tls block and the upstream', () => {
		const changes = changedLines(real, derived);
		assert.deepEqual(changes.removed.map((l) => l.trim()), [
			'acme_ca {$OASUS_EDGE_ACME_CA}',
			'acme_dns duckdns {file./run/secrets/duckdns_token}',
			'{$OASUS_EDGE_HOST}:3000 {',
			'tls {$OASUS_EDGE_ACME_EMAIL} {',
			'# DuckDNS publishes a new TXT record within seconds; wait, then poll up to 5 minutes. The TXT lookup uses public',
			'# resolvers (the VM resolver may cache the old record).',
			'propagation_delay 30s',
			'propagation_timeout 5m',
			'resolvers 1.1.1.1 8.8.8.8',
			'}',
			'reverse_proxy web:3000 {',
		]);
		assert.deepEqual(changes.added.map((l) => l.trim()), [
			'localhost:3000 {',
			'tls internal',
			'reverse_proxy host.docker.internal:3999 {',
		]);
	});
	it('keeps the security directives', () => {
		assert.doesNotThrow(() => assertEdgeInvariants(derived));
	});
	it('rejects a Caddyfile that lost an invariant', () => {
		assert.throws(() => assertEdgeInvariants(derived.replace('header_up X-Forwarded-For {remote_host}', '')), /X-Forwarded-For/);
		assert.throws(() => assertEdgeInvariants(derived.replace('respond 421', 'respond 200')), /421/);
		assert.throws(() => assertEdgeInvariants(derived.replace('request>headers>Cookie delete', '')), /Cookie/);
		assert.throws(() => assertEdgeInvariants(derived.replace('error regexp', 'x regexp')), /token/);
	});
	it('fails loudly when an anchor moved', () => {
		assert.throws(() => deriveTestCaddyfile(real.replace('reverse_proxy web:3000', 'reverse_proxy web:3001'), { upstream: 'x:1' }), /upstream/);
		assert.throws(() => deriveTestCaddyfile(real.replace('{$OASUS_EDGE_HOST}:3000 {', 'other {'), { upstream: 'x:1' }), /site address/);
	});
	it('rejects an upstream that is not host:port', () => {
		assert.throws(() => deriveTestCaddyfile(real, { upstream: 'host.docker.internal' }), /upstream/);
	});
});
