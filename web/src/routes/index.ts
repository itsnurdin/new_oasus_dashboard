import { apiRoutes } from './api';
import { bffRoutes } from './bff';
import { webRoutes } from './web';

export type { QuoteTimezone } from './api';

export const routes = {
	web: webRoutes,
	api: apiRoutes,
	bff: bffRoutes,
} as const;
