/**
 * Signed session token: `<expiresAtMs>.<hmac-sha256-b64url>`. Uses Web Crypto only, so the same
 * code verifies the cookie in `src/proxy.ts`, in the BFF route handlers and in tests.
 * The token holds no user data: there is one operator.
 */
const encoder = new TextEncoder();

function toBase64Url(bytes: ArrayBuffer): string {
	let binary = '';
	for (const byte of new Uint8Array(bytes)) binary += String.fromCharCode(byte);
	return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function hmac(secret: string, payload: string): Promise<string> {
	const key = await crypto.subtle.importKey(
		'raw',
		encoder.encode(secret),
		{ name: 'HMAC', hash: 'SHA-256' },
		false,
		['sign'],
	);
	return toBase64Url(await crypto.subtle.sign('HMAC', key, encoder.encode(payload)));
}

/** Length-independent comparison of two ASCII strings. */
function constantTimeEqual(a: string, b: string): boolean {
	let diff = a.length ^ b.length;
	const length = Math.max(a.length, b.length);
	for (let index = 0; index < length; index++) {
		diff |= (a.charCodeAt(index) || 0) ^ (b.charCodeAt(index) || 0);
	}
	return diff === 0;
}

export async function signSessionToken(
	secret: string,
	nowMs: number,
	maxAgeSeconds: number,
): Promise<string> {
	const expiresAt = String(nowMs + maxAgeSeconds * 1000);
	return `${expiresAt}.${await hmac(secret, expiresAt)}`;
}

export async function verifySessionToken(
	token: string | undefined,
	secret: string,
	nowMs: number,
): Promise<boolean> {
	if (!token) return false;
	const [expiresAt, signature, extra] = token.split('.');
	if (!expiresAt || !signature || extra !== undefined || !/^\d+$/.test(expiresAt)) return false;
	if (Number(expiresAt) <= nowMs) return false;
	return constantTimeEqual(signature, await hmac(secret, expiresAt));
}
