/**
 * Prints a FRONTEND_OASUS_ACCESS_HASH value for the single-operator gate.
 * Parameters must match src/lib/auth/password.ts (scrypt N=16384, r=8, p=1, 32-byte key).
 *
 * Run with: bun run hash:password   (reads the password from stdin; type it, then end input)
 * Prefer typing at the prompt over piping a literal, so the password stays out of shell history.
 * The password never touches disk; put only the printed hash into the deploy env file.
 */
import { randomBytes, scrypt } from 'node:crypto';

const PARAMS = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

function readStdin() {
	return new Promise((resolve, reject) => {
		let data = '';
		process.stdin.setEncoding('utf8');
		process.stdin.on('data', (chunk) => {
			data += chunk;
		});
		process.stdin.on('end', () => resolve(data.replace(/\r?\n$/, '')));
		process.stdin.on('error', reject);
	});
}

const password = await readStdin();
if (password.length === 0) {
	console.error('No password on stdin.');
	process.exit(1);
}

const salt = randomBytes(16);
scrypt(password, salt, 32, PARAMS, (error, key) => {
	if (error) {
		console.error(error.message);
		process.exit(1);
	}
	console.log(`scrypt$${salt.toString('base64url')}$${key.toString('base64url')}`);
});
