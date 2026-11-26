import { SESSION_COOKIE } from '@/config/auth';
import { env } from '@/config/env';
import { verifySessionToken } from './session-token';

/**
 * The gate is ON when FRONTEND_OASUS_ACCESS_HASH is set. With the hash set, a missing
 * FRONTEND_SESSION_SECRET is a configuration error (fail closed). With no hash, the gate is off:
 * local development only (the deployed stack must set both; see docs/runbook).
 */
export type GateConfig = { enabled: false } | { enabled: true; hash: string; secret: string };

export function gateConfig(): GateConfig {
	const hash = env.FRONTEND_OASUS_ACCESS_HASH;
	if (!hash) return { enabled: false };
	const secret = env.FRONTEND_SESSION_SECRET;
	if (!secret) {
		throw new Error(
			'FRONTEND_SESSION_SECRET is required when FRONTEND_OASUS_ACCESS_HASH is set (at least 32 characters).',
		);
	}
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
