// Standards test (R4): the DuckDNS token and deploy/.env never reach git. Fails when deploy/secrets or deploy/.env is
// tracked or not ignored, or when a tracked deploy file holds a UUID-like value (the token is a UUID, 8-4-4-4-12).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const PLACEHOLDER = '00000000-0000-0000-0000-000000000000';
// Other UUIDs in the repo are Lucid document ids in workspace notes. The deploy surface may hold only the placeholder.
const SCOPE = /^(deploy|scripts|docs\/deployment|docs\/runbooks)\//;

const git = (...args) => spawnSync('git', args, { cwd: ROOT, encoding: 'utf8' });
const inGit = git('rev-parse', '--is-inside-work-tree').stdout.trim() === 'true';
const tracked = inGit ? git('ls-files', '-z').stdout.split('\0').filter(Boolean) : [];

describe('secrets hygiene', { skip: !inGit && 'not a git checkout' }, () => {
	it('tracks nothing under deploy/secrets/ and no deploy/.env', () => {
		const bad = tracked.filter((f) => f.startsWith('deploy/secrets/') || /^deploy\/\.env(\..*)?$/.test(f) && !f.endsWith('.example'));
		assert.deepEqual(bad, []);
	});
	for (const path of ['deploy/secrets/duckdns_token', 'deploy/secrets/anything', 'deploy/.env', 'deploy/.env.local']) {
		it(`git ignores ${path}`, () => {
			assert.equal(git('check-ignore', '-q', path).status, 0, `${path} is not ignored`);
		});
	}
	it('still tracks deploy/env.example (names only)', () => {
		assert.ok(tracked.includes('deploy/env.example'));
	});
	it('no tracked file of the deploy surface holds a UUID other than the all-zero placeholder', () => {
		const hits = [];
		for (const file of tracked.filter((f) => SCOPE.test(f))) {
			let text;
			try {
				text = readFileSync(join(ROOT, file), 'utf8');
			} catch {
				continue;
			}
			for (const id of text.match(UUID) ?? []) if (id !== PLACEHOLDER) hits.push(`${file}: ${id.slice(0, 8)}...`);
		}
		assert.deepEqual(hits, []);
	});
	it('the UUID scanner itself would catch a token (self-check with a fake value)', () => {
		const fake = ['11111111', '2222', '3333', '4444', '555555555555'].join('-'); // built in parts: this file is scanned too
		assert.deepEqual(`x ${fake} y`.match(UUID), [fake]);
	});
});
