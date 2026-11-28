import { createLoader, parseAsStringLiteral } from 'nuqs/server';
import { parseAsSearch } from '@/lib/nuqs/parsers';
import { rangeSearchParams } from '@/lib/nuqs/range-params';

/**
 * URL state of /single-story: `?start=2026-09-07&end=2026-09-08&mode=flat&kind=all&order=asc&q=`. The
 * trading-day range is the shared page-head range; the upstream is asked for the calendar dates
 * it touches (start - 1 day .. end). Default range = the latest trading day (resolved on the
 * client). Hidden charts live in the shared pair filter, not in the URL.
 */
export const singleStorySearchParams = {
	...rangeSearchParams,
	mode: parseAsStringLiteral(['flat', 'mc'] as const).withDefault('flat'),
	kind: parseAsStringLiteral(['all', 'entry', 'exit', 'action'] as const).withDefault('all'),
	order: parseAsStringLiteral(['asc', 'desc'] as const).withDefault('asc'),
	q: parseAsSearch,
};

export const singleStoryUrlOptions = { history: 'replace', shallow: true } as const;

export const loadSingleStorySearchParams = createLoader(singleStorySearchParams);
