/** Routes served by this Next app itself (not proxied upstream). */
export const bffRoutes = {
	session: '/api/session',
	health: '/api/health',
} as const;
