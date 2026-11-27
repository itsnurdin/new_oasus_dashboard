/**
 * Runs once when the Next server starts. `src/config/env.ts` skips validation during `next build`,
 * so the fail-closed gate check (hash + secret, or the dev-only opt-out) happens here, at runtime.
 * Next swallows an error thrown from register() and keeps serving 500s, so a bad configuration is
 * logged and the process exits with code 1: the container stops and the healthcheck goes red.
 * Only the nodejs runtime loads the validator: `process.env.NEXT_RUNTIME` is set by Next, so this is
 * the one env read outside env.ts.
 */
export async function register(): Promise<void> {
	if (process.env.NEXT_RUNTIME !== 'nodejs') return;
	try {
		await import('@/config/env');
	} catch (error) {
		console.error(error instanceof Error ? error.message : 'Invalid environment variables');
		process.exit(1);
	}
}
