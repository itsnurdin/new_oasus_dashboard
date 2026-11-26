/**
 * RFC 9457 problem catalogue owned by the web BFF. The reference repo generates this file from the
 * backend catalogue; OASUS has no backend catalogue yet, so it is hand-written.
 * TODO(api): align PROBLEM_TYPE_BASE and slugs with the Go api `apperror` catalogue when it lands.
 */
export const PROBLEM_TYPE_BASE = 'urn:oasus:problem:';

export const PROBLEMS = {
	'malformed-request': { title: 'The request is not valid' },
	unauthorized: { title: 'Sign in required' },
	forbidden: { title: 'Request refused' },
	'not-found': { title: 'Not found' },
	'payload-too-large': { title: 'The request is too large' },
	'too-many-requests': { title: 'Too many attempts' },
	'invalid-credentials': { title: 'Wrong password' },
	'upstream-error': { title: 'The data service reported an error' },
	'bad-gateway': { title: 'Cannot reach the data service' },
	'gateway-timeout': { title: 'The data service did not answer in time' },
	'service-unavailable': { title: 'Service unavailable' },
} as const satisfies Record<string, { title: string }>;

export type ProblemSlug = keyof typeof PROBLEMS;

export function isProblemSlug(value: string): value is ProblemSlug {
	return Object.hasOwn(PROBLEMS, value);
}
