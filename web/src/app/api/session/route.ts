import { type NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
	LOGIN_MAX_ATTEMPTS,
	LOGIN_WINDOW_MS,
	SESSION_COOKIE,
	SESSION_MAX_AGE_SECONDS,
} from '@/config/auth';
import { behaviour } from '@/config/behaviour';
import { problemResponse } from '@/lib/api/response';
import { clientKeyFromForwardedFor } from '@/lib/auth/client-key';
import { gateConfig } from '@/lib/auth/gate';
import { createLimiter } from '@/lib/auth/login-limiter';
import { verifyPassword } from '@/lib/auth/password';
import { signSessionToken } from '@/lib/auth/session-token';

/**
 * Single-operator password gate (decision D6).
 * POST { password } -> sets an httpOnly, SameSite=Lax session cookie (Secure when deployed).
 * DELETE -> clears it. The gate is fail-closed: it is off only with FRONTEND_AUTH_DISABLED=true in development
 * (POST then answers 204); any other missing hash or secret stops the app at start.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_PASSWORD_LENGTH = 256;
const loginSchema = z.object({ password: z.string().min(1).max(MAX_PASSWORD_LENGTH) });
const limiter = createLimiter(LOGIN_MAX_ATTEMPTS, LOGIN_WINDOW_MS);

function clientKey(req: NextRequest): string {
	return clientKeyFromForwardedFor(req.headers.get('x-forwarded-for'));
}

function isSameOrigin(req: NextRequest): boolean {
	const site = req.headers.get('sec-fetch-site');
	if (site !== null) return site === 'same-origin' || site === 'none';
	const origin = req.headers.get('origin');
	return origin === null || origin === new URL(req.url).origin;
}

function cookieOptions(maxAge: number) {
	return {
		httpOnly: true,
		sameSite: 'lax' as const,
		secure: behaviour.secureCookies,
		path: '/',
		maxAge,
	};
}

export async function POST(req: NextRequest) {
	if (!isSameOrigin(req)) {
		return problemResponse('forbidden', 403, 'This request did not come from this site.');
	}
	const gate = gateConfig();
	if (!gate.enabled) return new NextResponse(null, { status: 204 });

	const key = clientKey(req);
	if (!limiter.hit(key, Date.now())) {
		return problemResponse('too-many-requests', 429, 'Wait a minute, then try again.', {
			'Retry-After': String(LOGIN_WINDOW_MS / 1000),
		});
	}

	const parsed = loginSchema.safeParse(await req.json().catch(() => null));
	if (!parsed.success) {
		return problemResponse('malformed-request', 400, 'Enter the password.');
	}
	if (!(await verifyPassword(parsed.data.password, gate.hash))) {
		return problemResponse('invalid-credentials', 401, 'The password is not correct.');
	}

	limiter.reset(key);
	const token = await signSessionToken(gate.secret, Date.now(), SESSION_MAX_AGE_SECONDS);
	const response = new NextResponse(null, { status: 204 });
	response.cookies.set(SESSION_COOKIE, token, cookieOptions(SESSION_MAX_AGE_SECONDS));
	return response;
}

export function DELETE(req: NextRequest) {
	if (!isSameOrigin(req)) {
		return problemResponse('forbidden', 403, 'This request did not come from this site.');
	}
	const response = new NextResponse(null, { status: 204 });
	response.cookies.set(SESSION_COOKIE, '', cookieOptions(0));
	return response;
}
