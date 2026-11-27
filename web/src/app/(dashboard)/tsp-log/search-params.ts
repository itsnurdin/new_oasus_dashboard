import { createLoader } from 'nuqs/server';
import { parseAsChartId, parseAsSearch } from '@/lib/nuqs/parsers';
import { rangeSearchParams } from '@/lib/nuqs/range-params';

/**
 * URL state of /tsp-log: `?chart=peth&start=2026-09-07&end=2026-09-08&q=`. The trading-day range
 * is the shared page-head range; the upstream is asked for the calendar dates it touches
 * (start - 1 day .. end). Default range = the latest trading day (resolved on the client).
 */
export const pipelineSearchParams = {
	chart: parseAsChartId.withDefault('peth'),
	...rangeSearchParams,
	q: parseAsSearch,
};

export const pipelineUrlOptions = { history: 'replace', shallow: true } as const;

export const loadPipelineSearchParams = createLoader(pipelineSearchParams);
