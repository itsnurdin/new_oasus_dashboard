import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { assertEdgeInvariants, changedLines, deriveTestCaddyfile, pinnedCaddyImage } from './edge-local.mjs';

const DEPLOY = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'deploy');
const real = readFileSync(join(DEPLOY, 'Caddyfile'), 'utf8');
const dockerfile = readFileSync(join(DEPLOY, 'Dockerfile.edge'), 'utf8');

describe('pinnedCaddyImage', () => {
	it('reads the digest-pinned runtime image (the last FROM) of Dockerfile.edge', () => {
		assert.match(pinnedCaddyImage(dockerfile), /^caddy:2-alpine@sha256:[0-9a-f]{64}$/);
	});
	it('refuses a tag', () => {
		assert.throws(() => pinnedCaddyImage('FROM caddy:2-alpine\n'));
		assert.throws(() => pinnedCaddyImage(`FROM caddy:2-alpine@sha256:${'a'.repeat(64)}\nFROM caddy:2-alpine\n`));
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
	});
	it('fails loudly when an anchor moved', () => {
		assert.throws(() => deriveTestCaddyfile(real.replace('reverse_proxy web:3000', 'reverse_proxy web:3001'), { upstream: 'x:1' }), /upstream/);
		assert.throws(() => deriveTestCaddyfile(real.replace('{$OASUS_EDGE_HOST}:3000 {', 'other {'), { upstream: 'x:1' }), /site address/);
	});
	it('rejects an upstream that is not host:port', () => {
		assert.throws(() => deriveTestCaddyfile(real, { upstream: 'host.docker.internal' }), /upstream/);
	});
});
