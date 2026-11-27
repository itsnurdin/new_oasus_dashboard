import type { NextConfig } from 'next';

/**
 * Static security headers for every response. The per-request CSP (with its nonce) is set in
 * `src/proxy.ts`; these are the headers that never change, so they also cover the static assets
 * the proxy matcher skips.
 */
const SECURITY_HEADERS = [
	{ key: 'X-Content-Type-Options', value: 'nosniff' },
	{ key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
	{ key: 'X-Frame-Options', value: 'DENY' },
	{ key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
];

const nextConfig: NextConfig = {
	output: 'standalone',
	// Deliberate exception to dashboard-web rule 4: next.config.ts cannot import the t3 env module.
	// Only the gate-ON Playwright webServer (playwright.config.ts) sets NEXT_DIST_DIR, so it gets its
	// own build folder beside the default one. Never set it in the Dockerfile or a deploy env: the
	// standalone output would leave the `.next` path the Dockerfile copies.
	distDir: process.env.NEXT_DIST_DIR || '.next',
	reactCompiler: true,
	// Drop the `X-Powered-By: Next.js` header (less information leak, fewer bytes).
	poweredByHeader: false,
	async headers() {
		return [{ source: '/:path*', headers: SECURITY_HEADERS }];
	},
};

export default nextConfig;
