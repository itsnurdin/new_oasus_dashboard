import { createEnv } from '@t3-oss/env-nextjs';
import { z } from 'zod';
import { authConfigIssues, MIN_SESSION_SECRET_LENGTH } from './auth-config';

/**
 * The only module that reads `process.env`. FRONTEND_* keys are server-only and read at runtime;
 * an unknown FRONTEND_* key is refused at boot (strict config, as in the reference repo).
 * The gate is fail-closed: authConfigIssues() runs inside createEnv, so a server that lacks the hash
 * and secret (and has no dev-only opt-out) refuses to start. src/instrumentation.ts triggers it at boot.
 * NEXT_PUBLIC_APP_NAME is a display string only: never put a host, URL or secret in a
 * NEXT_PUBLIC_ variable, because it is inlined into the bundle at build time.
 */
const FRONTEND_PREFIX = 'FRONTEND_';
const BUILD_PHASE = 'phase-production-build';

export const frontendEnvironments = ['development', 'staging', 'production', 'loopback'] as const;
export type FrontendEnvironment = (typeof frontendEnvironments)[number];

const accessHash = z
	.string()
	.regex(
		/^scrypt\$[A-Za-z0-9_-]+\$[A-Za-z0-9_-]+$/,
		'FRONTEND_OASUS_ACCESS_HASH must look like scrypt$<salt>$<hash> (bun run hash:password)',
	);

export const frontendEnvSchema = {
	FRONTEND_ENVIRONMENT: z.enum(frontendEnvironments),
	FRONTEND_OASUS_API_URL: z.url({ protocol: /^https?$/ }),
	FRONTEND_OASUS_ACCESS_HASH: accessHash.optional(),
	FRONTEND_SESSION_SECRET: z.string().min(MIN_SESSION_SECRET_LENGTH).optional(),
	/** Dev-only explicit opt-out of the password gate. Rejected unless FRONTEND_ENVIRONMENT=development. */
	FRONTEND_AUTH_DISABLED: z.enum(['true', 'false']).optional(),
	FRONTEND_UPSTREAM_TIMEOUT_MS: z.coerce.number().int().min(1000).max(300_000).default(30_000),
};

export const frontendEnvKeys: string[] = Object.keys(frontendEnvSchema);

export function findUnknownFrontendKeys(source: Record<string, string | undefined>): string[] {
	const declared = new Set(frontendEnvKeys);
	return Object.keys(source)
		.filter((key) => key.startsWith(FRONTEND_PREFIX) && !declared.has(key))
		.sort();
}

const isBuildPhase = process.env.NEXT_PHASE === BUILD_PHASE;

if (!isBuildPhase && typeof window === 'undefined') {
	const unknown = findUnknownFrontendKeys(process.env);
	if (unknown.length > 0) {
		throw new Error(
			`Unknown FRONTEND_ environment variables: ${unknown.join(', ')}. Declare them in src/config/env.ts or remove them.`,
		);
	}
}

export const env = createEnv({
	server: frontendEnvSchema,
	createFinalSchema: (shape) =>
		z.object(shape).superRefine((values, ctx) => {
			const issues = authConfigIssues({
				environment: values.FRONTEND_ENVIRONMENT,
				hash: values.FRONTEND_OASUS_ACCESS_HASH,
				secret: values.FRONTEND_SESSION_SECRET,
				authDisabled: values.FRONTEND_AUTH_DISABLED,
			});
			for (const issue of issues) {
				ctx.addIssue({ code: 'custom', path: [issue.path], message: issue.message });
			}
		}),
	client: {
		NEXT_PUBLIC_APP_NAME: z.string().min(1).max(40).default('OASUS'),
	},
	experimental__runtimeEnv: {
		NEXT_PUBLIC_APP_NAME: process.env.NEXT_PUBLIC_APP_NAME,
	},
	emptyStringAsUndefined: true,
	skipValidation: isBuildPhase,
});
