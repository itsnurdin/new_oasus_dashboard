import { createLoader, parseAsStringLiteral } from 'nuqs/server';
import { parseAsSearch } from '@/lib/nuqs/parsers';
import { rangeSearchParams } from '@/lib/nuqs/range-params';
import { zoneSearchParams } from '@/lib/nuqs/zone-params';

/**
 * URL state of /tsp-log: `?start=2026-09-07&end=2026-09-08&mode=flat&kind=all&windowKind=all&order=asc&q=`. The
 * trading-day range is the shared page-head range; the upstream is asked for the calendar dates
 * it touches (start - 1 day .. end). Default range = the latest trading day (resolved on the
 * client). `zone` is the shared global zone (absent = Zone 1). Hidden charts live in the shared pair filter, not in the URL.
 */
export const pipelineSearchParams = {
	...rangeSearchParams,
	...zoneSearchParams,
	mode: parseAsStringLiteral(['flat', 'mc'] as const).withDefault('flat'),
	kind: parseAsStringLiteral(['all', 'entry', 'exit', 'action'] as const).withDefault('all'),
	/** Window kind filter: both kinds, tSP windows only, iSP (Inversion) windows only. */
	windowKind: parseAsStringLiteral(['all', 'tSP', 'iSP'] as const).withDefault('all'),
	order: parseAsStringLiteral(['asc', 'desc'] as const).withDefault('asc'),
	q: parseAsSearch,
};

export const pipelineUrlOptions = { history: 'replace', shallow: true } as const;

export const loadPipelineSearchParams = createLoader(pipelineSearchParams);
