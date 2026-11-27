import 'server-only';
import axios from 'axios';
import { env } from '@/config/env';
import { isSignedIn } from '@/lib/auth/require-session';
import { SessionRequiredError } from '@/lib/auth/session-required-error';

/**
 * Server-side axios instance for Server Components that prefetch data. It calls the upstream
 * directly (no BFF hop). It also refuses to send a request on an ungated session (defense in depth
 * behind src/proxy.ts and the `requireSession()` call at the top of each page).
 */
export const axiosServer = axios.create({
	baseURL: env.FRONTEND_OASUS_API_URL,
	headers: { Accept: 'application/json' },
	timeout: env.FRONTEND_UPSTREAM_TIMEOUT_MS,
});

axiosServer.interceptors.request.use(async (config) => {
	if (!(await isSignedIn())) throw new SessionRequiredError();
	return config;
});
