import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { verifyPassword } from '@/lib/auth/password';

/**
 * The hash that deploy/scripts/make-env-local.sh prints must verify through the web app's own verifyPassword.
 * The script runs with the test-only hook (password on fd 3, OASUS_MAKE_ENV_TEST=1).
 */
const SCRIPT = join(process.cwd(), '..', 'deploy', 'scripts', 'make-env-local.sh');
const PASSWORD = 'correct horse $battery staple 9!';

function runWithFd3(password: string) {
	const wrapper = `exec 3<<<"$PW"; unset PW; exec bash "$SCRIPT"`;
	return spawnSync('bash', ['-c', wrapper], {
		env: {
			PATH: process.env.PATH ?? '',
			PW: password,
			SCRIPT,
			OASUS_MAKE_ENV_TEST: '1',
			OASUS_MAKE_ENV_TEST_PASSWORD_FD: '3',
			NODE_ENV: 'test',
		},
		encoding: 'utf8',
	});
}

describe('make-env-local.sh hash', () => {
	it('verifies against the password through verifyPassword and rejects another password', async () => {
		const result = runWithFd3(PASSWORD);
		expect(result.status, result.stderr).toBe(0);
		const line = result.stdout
			.split('\n')
			.find((l) => l.startsWith('FRONTEND_OASUS_ACCESS_HASH='));
		const hash = line?.slice('FRONTEND_OASUS_ACCESS_HASH='.length).replace(/^'|'$/g, '') ?? '';
		expect(hash.startsWith('scrypt$')).toBe(true);
		expect(await verifyPassword(PASSWORD, hash)).toBe(true);
		expect(await verifyPassword(`${PASSWORD}x`, hash)).toBe(false);
		expect(result.stdout).not.toContain(PASSWORD);
		expect(result.stderr).not.toContain(PASSWORD);
	});
});
