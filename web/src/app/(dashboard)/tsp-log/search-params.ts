import { createLoader, parseAsStringLiteral } from 'nuqs/server';
import { rangeSearchParams } from '@/lib/nuqs/range-params';

/**
 * URL state of /tsp-log/[chart]: the shared trading-day range `?start&end` of the page head
 * plus `layout` (table | cards; absent = the default of the Setting page). Parsers come from
 * `nuqs/server` so the server loader and the client hook share one map.
 */
export const tspLogSearchParams = {
	...rangeSearchParams,
	layout: parseAsStringLiteral(['table', 'cards'] as const),
};

export const tspLogUrlOptions = { history: 'replace', shallow: true } as const;

export const loadTspLogSearchParams = createLoader(tspLogSearchParams);
