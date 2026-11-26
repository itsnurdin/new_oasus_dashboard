import 'server-only';
import axios from 'axios';
import { env } from '@/config/env';

/**
 * Server-side axios instance for Server Components that prefetch data. It calls the upstream
 * directly (no BFF hop). Server code that uses it must sit behind the auth gate (the
 * `(dashboard)` layout is, through src/proxy.ts).
 */
export const axiosServer = axios.create({
	baseURL: env.FRONTEND_OASUS_API_URL,
	headers: { Accept: 'application/json' },
	timeout: env.FRONTEND_UPSTREAM_TIMEOUT_MS,
});
