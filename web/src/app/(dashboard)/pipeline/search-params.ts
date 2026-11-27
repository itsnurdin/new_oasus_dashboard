import { createLoader } from 'nuqs/server';
import { parseAsChartId, parseAsSearch, parseAsTradingDay } from '@/lib/nuqs/parsers';

/**
 * URL state of /pipeline: `?chart=peth&from=2026-09-01&to=2026-09-30&q=`. `from` / `to` are
 * calendar dates (the upstream compares `time[:10]`), validated with the ISO-date parser.
 * Default range = September 2026, the loaded data set.
 */
export const PIPELINE_DEFAULT_FROM = '2026-09-01';
export const PIPELINE_DEFAULT_TO = '2026-09-30';

export const pipelineSearchParams = {
	chart: parseAsChartId.withDefault('peth'),
	from: parseAsTradingDay.withDefault(PIPELINE_DEFAULT_FROM),
	to: parseAsTradingDay.withDefault(PIPELINE_DEFAULT_TO),
	q: parseAsSearch,
};

export const pipelineUrlOptions = { history: 'replace', shallow: true } as const;

export const loadPipelineSearchParams = createLoader(pipelineSearchParams);
