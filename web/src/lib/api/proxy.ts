import 'server-only';
import { cookies } from 'next/headers';
import { type NextRequest, NextResponse } from 'next/server';
import { env } from '@/config/env';
import { hasValidSession } from '@/lib/auth/gate';
import { problemResponse } from './response';

/**
 * BFF proxy (adapted from the reference `lib/api/proxy.ts`). The browser calls same-origin
 * `/api/<path>`; this forwards to `${FRONTEND_OASUS_API_URL}/<path>` server-side, so no upstream
 * host is ever baked into the bundle. Swapping FastAPI for the Go api is one env change.
 *
 * OASUS is read-only: only GET and HEAD are forwarded; every other method is refused here.
 */
const STRIPPED_RESPONSE_HEADERS = new Set([
	'content-encoding',
	'content-length',
	'transfer-encoding',
	'connection',
	'keep-alive',
	'proxy-authenticate',
	'proxy-authorization',
	'te',
	'trailer',
	'upgrade',
	'set-cookie',
	'server',
	'x-powered-by',
]);

const FORWARDED_REQUEST_HEADERS = ['accept', 'if-none-match', 'if-modified-since'] as const;
const ALLOWED_METHODS = new Set(['GET', 'HEAD']);

/**
 * FastAPI v1 declares these collection routes WITH a trailing slash (`/api/v1/sst/`). The catch-all
 * route loses the slash, and FastAPI would answer 307 with an absolute upstream Location, so the
 * slash is restored here. Remove an entry once the Go api serves the path without a slash.
 */
const TRAILING_SLASH_PATHS = new Set(['sst']);

const INVALID_SEGMENT = /^\.{0,2}$|\.\.|[%?#\\/]|\p{Cc}/u;

export function hasTraversal(path: readonly string[]): boolean {
	return path.some((segment) => INVALID_SEGMENT.test(segment));
}

/**
 * FRONTEND_OASUS_API_URL points at the v1 root (`.../api/v1`). A browser path that starts with `v2`
 * (`/api/v2/pairs/{chart}/candles`) goes to the sibling v2 root of the same upstream.
 */
const V2_SEGMENT = 'v2';
const V1_ROOT = /\/v1$/;

export function upstreamUrl(base: string, path: readonly string[], search: string): string {
	const root = base.replace(/\/+$/, '');
	if (path[0] === V2_SEGMENT && V1_ROOT.test(root)) {
		return `${root.replace(V1_ROOT, '')}/${path.join('/')}${search}`;
	}
	const joined = path.join('/');
	const suffix = TRAILING_SLASH_PATHS.has(joined) ? '/' : '';
	return `${root}/${joined}${suffix}${search}`;
}

function buildForwardHeaders(req: NextRequest): Headers {
	const headers = new Headers();
	for (const name of FORWARDED_REQUEST_HEADERS) {
		const value = req.headers.get(name);
		if (value) headers.set(name, value);
	}
	const requestId = req.headers.get('x-request-id');
	headers.set('x-request-id', requestId ?? crypto.randomUUID());
	return headers;
}

function isTimeout(error: unknown): boolean {
	return error instanceof DOMException && error.name === 'TimeoutError';
}

export async function proxyRequest(req: NextRequest, path: string[]): Promise<NextResponse> {
	if (!ALLOWED_METHODS.has(req.method)) {
		return problemResponse('forbidden', 405, 'This dashboard is read-only.', {
			Allow: 'GET, HEAD',
		});
	}
	if (hasTraversal(path)) {
		return problemResponse('malformed-request', 400, 'The request path is not valid.');
	}
	if (!(await hasValidSession(await cookies()))) {
		return problemResponse('unauthorized', 401, 'Sign in to load data.');
	}

	const target = upstreamUrl(env.FRONTEND_OASUS_API_URL, path, new URL(req.url).search);

	let upstream: Response;
	try {
		upstream = await fetch(target, {
			method: req.method,
			headers: buildForwardHeaders(req),
			redirect: 'manual',
			cache: 'no-store',
			signal: AbortSignal.timeout(env.FRONTEND_UPSTREAM_TIMEOUT_MS),
		});
	} catch (error) {
		if (isTimeout(error)) {
			return problemResponse(
				'gateway-timeout',
				504,
				'The data service did not answer in time.',
			);
		}
		return problemResponse(
			'bad-gateway',
			502,
			'The data service could not be reached. Try again.',
		);
	}

	if (upstream.status >= 300 && upstream.status < 400) {
		// Never forward an upstream Location: it would expose the upstream host to the browser.
		return problemResponse('bad-gateway', 502, 'The data service answered with a redirect.');
	}

	const headers = new Headers();
	upstream.headers.forEach((value, key) => {
		if (!STRIPPED_RESPONSE_HEADERS.has(key)) headers.set(key, value);
	});
	return new NextResponse(upstream.body, { status: upstream.status, headers });
}
