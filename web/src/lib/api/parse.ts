import type { z } from 'zod';
import { assertLegacySuccess, ProblemError } from './problem';

/**
 * Boundary parse for every service: a FastAPI `success:false` body becomes a ProblemError, and a
 * body that does not match the contract schema becomes a ProblemError too (never a silent
 * partial render). The zod issue text stays in the console, not in the UI.
 */
export function parseWire<S extends z.ZodType>(
	schema: S,
	body: unknown,
	label: string,
): z.infer<S> {
	const checked = assertLegacySuccess(body);
	const result = schema.safeParse(checked);
	if (result.success) return result.data;
	console.error(`[contract] ${label} did not match its schema`, result.error.issues);
	throw new ProblemError({
		status: 502,
		slug: 'upstream-error',
		detail: `The data service sent a ${label} payload this page cannot read.`,
	});
}
