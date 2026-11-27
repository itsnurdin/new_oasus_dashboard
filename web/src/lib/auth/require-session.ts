import 'server-only';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { routes } from '@/routes';
import { hasValidSession } from './gate';

/** True when the current request may read data: dev opt-out, or a valid unexpired session cookie. */
export async function isSignedIn(): Promise<boolean> {
	return hasValidSession(await cookies());
}

/**
 * Defense in depth behind src/proxy.ts: a server component or loader calls this so it never serves
 * data on a request the proxy did not gate. Redirects to the login route; never wrap it in try/catch.
 */
export async function requireSession(): Promise<void> {
	if (!(await isSignedIn())) redirect(routes.web.login);
}
