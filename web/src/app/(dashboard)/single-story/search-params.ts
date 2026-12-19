import { createLoader, parseAsStringLiteral } from 'nuqs/server';
import { rangeSearchParams } from '@/lib/nuqs/range-params';
import { zoneSearchParams } from '@/lib/nuqs/zone-params';

/**
 * URL state of /single-story/[chart]: the shared trading-day range `?start&end` of the page head,
 * the global zone `?zone` (absent = Zone 1) plus `layout` (table | cards; absent = the default of the Setting page). Parsers come from
 * `nuqs/server` so the server loader and the client hook share one map.
 */
export const singleStorySearchParams = {
	...rangeSearchParams,
	...zoneSearchParams,
	layout: parseAsStringLiteral(['table', 'cards'] as const),
};

export const singleStoryUrlOptions = { history: 'replace', shallow: true } as const;

export const loadSingleStorySearchParams = createLoader(singleStorySearchParams);
