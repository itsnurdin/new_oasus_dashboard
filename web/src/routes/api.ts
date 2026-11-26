/**
 * Upstream API paths, relative to the BFF base (`/api` in the browser, FRONTEND_OASUS_API_URL on
 * the server). They mirror contracts/openapi.yaml v1 (`/api/v1/...` upstream). Never build an
 * upstream path anywhere else.
 */
export type QuoteTimezone = 'newyork' | 'mexico' | 'rio';

export const apiRoutes = {
	sst: {
		list: '/sst',
		grouped: '/sst/grouped',
		winners: '/sst/winners',
		zones: '/sst/zones',
		dates: '/sst/dates',
	},
	pairs: {
		list: '/pairs/list',
		history: (pair: string) => `/pairs/${encodeURIComponent(pair)}/history`,
	},
	cryptoTest: (tz: QuoteTimezone) => `/crypto-test/${tz}`,
	pipeline: {
		all: '/pipeline/all',
		chart: (key: string) => `/pipeline/${encodeURIComponent(key)}`,
	},
} as const;
