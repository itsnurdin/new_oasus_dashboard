import { SESSION_COOKIE } from '@/config/auth';
import { authConfigIssues } from '@/config/auth-config';
import { env } from '@/config/env';
import { verifySessionToken } from './session-token';

/**
 * Fail-closed gate (decision D6, supersedes "empty hash = disabled"). The gate is ON whenever the
 * hash and secret are set. It is OFF only with FRONTEND_AUTH_DISABLED=true in development. Any other
 * state throws, so a misconfigured server never serves data.
 */
export type GateConfig = { enabled: false } | { enabled: true; hash: string; secret: string };

export function gateConfig(): GateConfig {
	const hash = env.FRONTEND_OASUS_ACCESS_HASH;
	const secret = env.FRONTEND_SESSION_SECRET;
	const authDisabled = env.FRONTEND_AUTH_DISABLED;
	const issues = authConfigIssues({
		environment: env.FRONTEND_ENVIRONMENT,
		hash,
		secret,
		authDisabled,
	});
	if (issues.length > 0) throw new Error(issues.map((issue) => issue.message).join(' '));
	if (authDisabled === 'true') return { enabled: false };
	// authConfigIssues guarantees both values here; the check narrows the types without casts.
	if (!hash || !secret) throw new Error('Auth gate is misconfigured.');
	return { enabled: true, hash, secret };
}

interface CookieReader {
	get(name: string): { value: string } | undefined;
}

/** True when the request may pass: gate off, or a valid unexpired session cookie. */
export async function hasValidSession(cookies: CookieReader, nowMs = Date.now()): Promise<boolean> {
	const gate = gateConfig();
	if (!gate.enabled) return true;
	return verifySessionToken(cookies.get(SESSION_COOKIE)?.value, gate.secret, nowMs);
}
