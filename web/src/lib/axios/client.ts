import axios, { isAxiosError } from 'axios';
import { API_PROXY_PATH } from '@/config/app';
import { LOGIN_PATH, RETURN_TO_PARAM } from '@/config/auth';

/**
 * Browser axios instance. baseURL is the same-origin BFF (`/api`); the upstream host is never
 * known to the browser. Wire keys stay as the contract defines them (snake_case for v1); zod
 * schemas in `src/schemas` parse them at the boundary.
 */
export const axiosClient = axios.create({
	baseURL: API_PROXY_PATH,
	headers: { Accept: 'application/json' },
	timeout: 60_000,
});

function redirectToLogin(): void {
	if (typeof window === 'undefined') return;
	if (window.location.pathname.startsWith(LOGIN_PATH)) return;
	const next = window.location.pathname + window.location.search;
	window.location.assign(`${LOGIN_PATH}?${RETURN_TO_PARAM}=${encodeURIComponent(next)}`);
}

axiosClient.interceptors.response.use(
	(response) => response,
	(error: unknown) => {
		if (isAxiosError(error) && error.response?.status === 401) redirectToLogin();
		return Promise.reject(error);
	},
);
