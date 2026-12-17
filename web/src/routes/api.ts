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
		/** v2 (Go api, P3 D54): live trading-day status; the BFF maps `/v2/...` to the upstream `/api/v2` root. */
		liveStatus: '/v2/sst/live-status',
	},
	pairs: {
		list: '/pairs/list',
		history: (pair: string) => `/pairs/${encodeURIComponent(pair)}/history`,
		/** v2 (Go api, D23): the BFF maps `/v2/...` to the upstream `/api/v2` root. */
		candles: (chart: string) => `/v2/pairs/${encodeURIComponent(chart)}/candles`,
	},
	cryptoTest: (tz: QuoteTimezone) => `/crypto-test/${tz}`,
	pipeline: {
		all: '/pipeline/all',
		chart: (key: string) => `/pipeline/${encodeURIComponent(key)}`,
		/** v2 (Go api, D-48): live Single Story status; the BFF maps `/v2/...` to the upstream `/api/v2` root. */
		liveStatus: '/v2/pipeline/live-status',
	},
	trade: {
		/** v2 (Go api, D61): real MT5 orders of the demo executor; the BFF maps `/v2/...` to the upstream `/api/v2` root. */
		orders: '/v2/trade/orders',
	},
} as const;
