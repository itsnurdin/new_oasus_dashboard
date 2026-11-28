import { env } from '@/config/env';

/**
 * Environment-derived behaviour and feature flags. One table per environment, as in the
 * reference repo: a flag is never read from its own env variable.
 *
 * - `winners`: the legacy winners view is hidden until the user redefines "winner" on the current
 *   status tokens (decision D8). Its endpoint only returns May 2025 legacy rows today.
 */
export type Behaviour = {
	readonly secureCookies: boolean;
	readonly hsts: boolean;
	readonly devCsp: boolean;
	readonly winners: boolean;
	/** TanStack Query devtools panel (local only). */
	readonly devtools: boolean;
};

const LOCAL: Behaviour = {
	secureCookies: false,
	hsts: false,
	devCsp: true,
	winners: false,
	devtools: true,
};

const DEPLOYED: Behaviour = {
	secureCookies: true,
	hsts: true,
	devCsp: false,
	winners: false,
	devtools: false,
};

/**
 * `loopback` is only for the P4 parallel run reached over an SSH tunnel on http://127.0.0.1. It equals
 * DEPLOYED, minus the three settings a plain-http origin breaks: Secure cookies (the browser drops
 * them), HSTS and `upgrade-insecure-requests` (both force https). The password gate stays required.
 * At cutover behind TLS the environment must be `production`.
 */
const LOOPBACK: Behaviour = {
	...DEPLOYED,
	secureCookies: false,
	hsts: false,
};

const BEHAVIOUR_BY_ENVIRONMENT: Record<string, Behaviour> = {
	development: LOCAL,
	staging: DEPLOYED,
	production: DEPLOYED,
	loopback: LOOPBACK,
};

export function deriveBehaviour(environment: string | undefined): Behaviour {
	if (environment === undefined || !Object.hasOwn(BEHAVIOUR_BY_ENVIRONMENT, environment)) {
		throw new Error(
			`FRONTEND_ENVIRONMENT must be development, staging, production or loopback, got ${String(environment)}`,
		);
	}
	return BEHAVIOUR_BY_ENVIRONMENT[environment];
}

const current = (): Behaviour => deriveBehaviour(env.FRONTEND_ENVIRONMENT);

export const behaviour: Behaviour = {
	get secureCookies() {
		return current().secureCookies;
	},
	get hsts() {
		return current().hsts;
	},
	get devCsp() {
		return current().devCsp;
	},
	get winners() {
		return current().winners;
	},
	get devtools() {
		return current().devtools;
	},
};
