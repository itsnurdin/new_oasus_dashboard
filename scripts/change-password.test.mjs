// deploy/scripts/change-password.sh: hash made locally, only the hash and a fresh session secret reach ssh.
// A stub `ssh` on PATH records its argv and stdin; nothing touches a real host.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), '..', 'deploy', 'scripts', 'change-password.sh');
const PASSWORD = 'correct-horse-battery-staple-42';

function runWithFd3(password, args = []) {
	const dir = mkdtempSync(join(tmpdir(), 'chpw-'));
	writeFileSync(join(dir, 'ssh'), `#!/bin/sh\nprintf '%s\\n' "$@" > "${dir}/argv"\ncat > "${dir}/stdin"\n`);
	chmodSync(join(dir, 'ssh'), 0o755);
	writeFileSync(join(dir, 'pw'), `${password}\n`);
	const r = spawnSync('bash', ['-c', `exec 3<"${dir}/pw"; exec bash "${SCRIPT}" "$@"`, 'x', ...args], {
		env: { PATH: `${dir}:${process.env.PATH}`, OASUS_CHANGE_PW_TEST: '1', OASUS_CHANGE_PW_TEST_FD: '3' },
		encoding: 'utf8',
	});
	return { r, dir };
}

describe('change-password.sh', () => {
	it('sends only a scrypt hash line and a session secret over ssh, never the password', () => {
		const { r, dir } = runWithFd3(PASSWORD);
		try {
			assert.equal(r.status, 0, r.stderr);
			const stdin = readFileSync(join(dir, 'stdin'), 'utf8');
			const argv = readFileSync(join(dir, 'argv'), 'utf8');
			assert.match(stdin, /^FRONTEND_OASUS_ACCESS_HASH='scrypt\$/m);
			assert.match(stdin, /^FRONTEND_SESSION_SECRET=.{32,}$/m);
			for (const text of [stdin, argv, r.stdout, r.stderr]) assert.ok(!text.includes(PASSWORD));
			assert.match(argv, /^oasusserver$/m);
			assert.match(argv, /--no-build --no-deps --force-recreate web/);
			assert.match(argv, /cp -p "\$bak" \.env/, 'restores the backup when web is not healthy');
		} finally { rmSync(dir, { recursive: true, force: true }); }
	});

	it('accepts a short password but refuses an empty one', () => {
		const ok = runWithFd3('short1');
		const empty = runWithFd3('');
		try {
			assert.equal(ok.r.status, 0, ok.r.stderr);
			assert.notEqual(empty.r.status, 0);
			assert.match(empty.r.stderr, /cannot be empty/);
			assert.throws(() => readFileSync(join(empty.dir, 'argv')));
		} finally { rmSync(ok.dir, { recursive: true, force: true }); rmSync(empty.dir, { recursive: true, force: true }); }
	});

	it('refuses the fd hook without OASUS_CHANGE_PW_TEST=1 and a bad host name', () => {
		const dir = mkdtempSync(join(tmpdir(), 'chpw-'));
		try {
			const a = spawnSync('bash', [SCRIPT], { env: { PATH: process.env.PATH, OASUS_CHANGE_PW_TEST_FD: '3' }, encoding: 'utf8' });
			assert.notEqual(a.status, 0);
			assert.match(a.stderr, /test-only/);
			const b = spawnSync('bash', [SCRIPT, 'a;rm -rf x'], { env: { PATH: process.env.PATH }, encoding: 'utf8' });
			assert.notEqual(b.status, 0);
			assert.match(b.stderr, /plain name/);
		} finally { rmSync(dir, { recursive: true, force: true }); }
	});
});
