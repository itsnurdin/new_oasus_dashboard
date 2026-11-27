import { createLoader, parseAsStringLiteral } from 'nuqs/server';
import { CHART_IDS } from '@/config/charts';
import { rangeSearchParams } from '@/lib/nuqs/range-params';

/**
 * URL state of /chart: the shared trading-day range `?start&end` of the page head, the selected
 * chart (`?chart=peth`, tabs and the TelemetryDesk both write it; absent = peth) and the candle
 * size (`?tf=H1`; absent = M15).
 */
export const CHART_TIMEFRAMES = ['M15', 'H1', 'H4'] as const;
export type ChartTimeframeParam = (typeof CHART_TIMEFRAMES)[number];

export const chartSearchParams = {
	...rangeSearchParams,
	chart: parseAsStringLiteral(CHART_IDS),
	tf: parseAsStringLiteral(CHART_TIMEFRAMES),
};

export const chartUrlOptions = { history: 'replace', shallow: true } as const;

export const loadChartSearchParams = createLoader(chartSearchParams);
