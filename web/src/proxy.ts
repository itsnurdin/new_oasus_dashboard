import { type NextRequest, NextResponse } from 'next/server';
import { CURRENT_PATH_HEADER, LOGIN_PATH, RETURN_TO_PARAM } from '@/config/auth';
import { behaviour } from '@/config/behaviour';
import { hasValidSession } from '@/lib/auth/gate';
import { safeReturnTo } from '@/lib/auth/return-to';

/**
 * Next 16 proxy (formerly middleware), adapted from the reference: a per-request CSP nonce,
 * security headers, and the single-operator auth redirect. `/api/*` is excluded by the matcher:
 * the BFF route handlers verify the session themselves (lib/api/proxy.ts).
 */
function buildCsp(nonce: string): string {
	const isDevCsp = behaviour.devCsp;
	return `
		default-src 'self';
		script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDevCsp ? " 'unsafe-eval'" : ''};
		style-src 'self' 'unsafe-inline';
		img-src 'self' blob: data:;
		font-src 'self';
		connect-src 'self'${isDevCsp ? ' ws: wss:' : ''};
		object-src 'none';
		base-uri 'self';
		form-action 'self';
		frame-ancestors 'none';
		${behaviour.hsts ? 'upgrade-insecure-requests;' : ''}
	`
		.replace(/\s{2,}/g, ' ')
		.trim();
}

function withSecurityHeaders(response: NextResponse, csp: string): NextResponse {
	response.headers.set('Content-Security-Policy', csp);
	response.headers.set('X-Content-Type-Options', 'nosniff');
	response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
	response.headers.set('X-Frame-Options', 'DENY');
	if (behaviour.hsts) {
		response.headers.set('Strict-Transport-Security', 'max-age=63072000; includeSubDomains');
	}
	return response;
}

function isLoginPath(pathname: string): boolean {
	return pathname === LOGIN_PATH || pathname.startsWith(`${LOGIN_PATH}/`);
}

export async function proxy(request: NextRequest) {
	const nonce = btoa(crypto.randomUUID());
	const csp = buildCsp(nonce);
	const { pathname, search } = request.nextUrl;

	const requestHeaders = new Headers(request.headers);
	requestHeaders.set('x-nonce', nonce);
	requestHeaders.set('Content-Security-Policy', csp);
	requestHeaders.set(CURRENT_PATH_HEADER, pathname + search);

	const signedIn = await hasValidSession(request.cookies);

	if (isLoginPath(pathname) && signedIn) {
		const target = safeReturnTo(request.nextUrl.searchParams.get(RETURN_TO_PARAM));
		return withSecurityHeaders(NextResponse.redirect(new URL(target, request.url)), csp);
	}
	if (!isLoginPath(pathname) && !signedIn) {
		const login = new URL(LOGIN_PATH, request.url);
		if (pathname !== '/') login.searchParams.set(RETURN_TO_PARAM, pathname + search);
		return withSecurityHeaders(NextResponse.redirect(login), csp);
	}

	return withSecurityHeaders(NextResponse.next({ request: { headers: requestHeaders } }), csp);
}

export const config = {
	matcher: [
		{
			source: '/((?!api(?:/|$)|_next/static|_next/image|.*\\.(?:svg|png|ico|webp|jpg|jpeg|avif|txt|xml|webmanifest)$).*)',
			missing: [
				{ type: 'header', key: 'next-router-prefetch' },
				{ type: 'header', key: 'purpose', value: 'prefetch' },
			],
		},
	],
};
