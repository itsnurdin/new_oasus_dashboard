import { scrypt, timingSafeEqual } from 'node:crypto';

/**
 * Password check against FRONTEND_OASUS_ACCESS_HASH, format `scrypt$<salt-b64url>$<hash-b64url>`
 * (written by `scripts/hash-password.mjs` with the same parameters). Node runtime only.
 */
export const SCRYPT_PARAMS = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 } as const;
const PREFIX = 'scrypt';

function derive(password: string, salt: Buffer, length: number): Promise<Buffer> {
	return new Promise((resolve, reject) => {
		scrypt(password, salt, length, SCRYPT_PARAMS, (error, key) => {
			if (error) reject(error);
			else resolve(key);
		});
	});
}

export async function hashPassword(password: string, salt: Buffer): Promise<string> {
	const key = await derive(password, salt, 32);
	return `${PREFIX}$${salt.toString('base64url')}$${key.toString('base64url')}`;
}

export async function verifyPassword(password: string, encoded: string): Promise<boolean> {
	const [prefix, saltText, hashText, extra] = encoded.split('$');
	if (prefix !== PREFIX || !saltText || !hashText || extra !== undefined) return false;
	const expected = Buffer.from(hashText, 'base64url');
	if (expected.length === 0) return false;
	const actual = await derive(password, Buffer.from(saltText, 'base64url'), expected.length);
	return timingSafeEqual(actual, expected);
}
