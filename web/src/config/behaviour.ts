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

const BEHAVIOUR_BY_ENVIRONMENT: Record<string, Behaviour> = {
	development: LOCAL,
	staging: DEPLOYED,
	production: DEPLOYED,
};

export function deriveBehaviour(environment: string | undefined): Behaviour {
	if (environment === undefined || !Object.hasOwn(BEHAVIOUR_BY_ENVIRONMENT, environment)) {
		throw new Error(
			`FRONTEND_ENVIRONMENT must be development, staging or production, got ${String(environment)}`,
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
