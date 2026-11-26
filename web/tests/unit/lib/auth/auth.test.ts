import { describe, expect, it } from 'vitest';
import { createLimiter } from '@/lib/auth/login-limiter';
import { hashPassword, verifyPassword } from '@/lib/auth/password';
import { safeReturnTo } from '@/lib/auth/return-to';
import { signSessionToken, verifySessionToken } from '@/lib/auth/session-token';

// Test-only values, never used outside this file.
const SECRET = 'test-secret-test-secret-test-secret-0001';
const NOW = Date.UTC(2026, 8, 8, 2, 55);

describe('session token', () => {
	it('accepts its own token until it expires', async () => {
		const token = await signSessionToken(SECRET, NOW, 60);
		expect(await verifySessionToken(token, SECRET, NOW + 59_000)).toBe(true);
		expect(await verifySessionToken(token, SECRET, NOW + 60_000)).toBe(false);
	});

	it('rejects a wrong secret, a tampered expiry and malformed values', async () => {
		const token = await signSessionToken(SECRET, NOW, 60);
		const [, signature] = token.split('.');
		expect(await verifySessionToken(token, `${SECRET}x`, NOW)).toBe(false);
		expect(await verifySessionToken(`${NOW + 999_999_999}.${signature}`, SECRET, NOW)).toBe(
			false,
		);
		for (const bad of [undefined, '', 'abc', '1.2.3', `x.${signature}`]) {
			expect(await verifySessionToken(bad, SECRET, NOW)).toBe(false);
		}
	});
});

describe('password hash', () => {
	it('verifies the right password only', async () => {
		const encoded = await hashPassword('correct horse', Buffer.alloc(16, 7));
		expect(encoded).toMatch(/^scrypt\$[A-Za-z0-9_-]+\$[A-Za-z0-9_-]+$/);
		expect(await verifyPassword('correct horse', encoded)).toBe(true);
		expect(await verifyPassword('wrong horse', encoded)).toBe(false);
	});

	it('rejects a malformed hash', async () => {
		for (const bad of ['', 'scrypt$', 'bcrypt$a$b', 'scrypt$a$b$c']) {
			expect(await verifyPassword('x', bad)).toBe(false);
		}
	});
});

describe('login limiter', () => {
	it('blocks after the limit inside one window and resets after it', () => {
		const limiter = createLimiter(2, 1000);
		expect(limiter.hit('a', 0)).toBe(true);
		expect(limiter.hit('a', 10)).toBe(true);
		expect(limiter.hit('a', 20)).toBe(false);
		expect(limiter.hit('b', 20)).toBe(true);
		expect(limiter.hit('a', 1000)).toBe(true);
	});
});

describe('safeReturnTo', () => {
	it.each([
		['/set-story?day=2026-09-08', '/set-story?day=2026-09-08'],
		['//evil.example', '/'],
		['https://evil.example', '/'],
		['/\\evil', '/'],
		[null, '/'],
		['', '/'],
	])('%s -> %s', (value, expected) => {
		expect(safeReturnTo(value)).toBe(expected);
	});
});
