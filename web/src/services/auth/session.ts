import { problemFromResponse } from '@/lib/api/problem';
import { routes } from '@/routes';

/**
 * Session operations against the same-origin BFF (`/api/session`). Components call these instead of
 * fetching directly. Both throw a ProblemError on failure.
 */
export async function signIn(password: string): Promise<void> {
	const response = await fetch(routes.bff.session, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ password }),
	});
	if (!response.ok) {
		const body: unknown = await response.json().catch(() => null);
		throw problemFromResponse(response.status, body);
	}
}

export async function signOut(): Promise<void> {
	const response = await fetch(routes.bff.session, { method: 'DELETE' });
	if (!response.ok) {
		throw problemFromResponse(response.status, null);
	}
}
