/**
 * Cross-field rules of the fail-closed password gate (decision D6). Pure and env-free, so
 * `config/env.ts` (boot validation) and `lib/auth/gate.ts` (per-request check) share one rule set.
 */
export const MIN_SESSION_SECRET_LENGTH = 32;

export interface AuthConfigInput {
	environment: string | undefined;
	hash: string | undefined;
	secret: string | undefined;
	authDisabled?: string | undefined;
}

export interface AuthConfigIssue {
	path: string;
	message: string;
}

/**
 * Cross-field rules of the fail-closed gate (decision D6). The gate needs both the hash and a secret
 * of at least 32 characters in every environment. The only way out is FRONTEND_AUTH_DISABLED=true,
 * accepted when FRONTEND_ENVIRONMENT=development and with no hash or secret set.
 */
export function authConfigIssues(input: AuthConfigInput): AuthConfigIssue[] {
	const { environment, hash, secret, authDisabled } = input;
	const issues: AuthConfigIssue[] = [];
	if (authDisabled === 'true') {
		if (environment !== 'development') {
			issues.push({
				path: 'FRONTEND_AUTH_DISABLED',
				message:
					'FRONTEND_AUTH_DISABLED=true is accepted only when FRONTEND_ENVIRONMENT=development.',
			});
		} else if (hash || secret) {
			issues.push({
				path: 'FRONTEND_AUTH_DISABLED',
				message:
					'FRONTEND_AUTH_DISABLED=true conflicts with FRONTEND_OASUS_ACCESS_HASH / FRONTEND_SESSION_SECRET. Unset one side.',
			});
		}
		return issues;
	}
	if (!hash) {
		issues.push({
			path: 'FRONTEND_OASUS_ACCESS_HASH',
			message:
				'FRONTEND_OASUS_ACCESS_HASH is required (bun run hash:password). Local development may set FRONTEND_AUTH_DISABLED=true instead.',
		});
	}
	if (!secret || secret.length < MIN_SESSION_SECRET_LENGTH) {
		issues.push({
			path: 'FRONTEND_SESSION_SECRET',
			message: `FRONTEND_SESSION_SECRET is required and must be at least ${MIN_SESSION_SECRET_LENGTH} characters.`,
		});
	}
	return issues;
}
