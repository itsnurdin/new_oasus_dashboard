import { createLoader, parseAsNumberLiteral, parseAsStringLiteral } from 'nuqs/server';
import { CHART_IDS } from '@/config/charts';
import { rangeSearchParams } from '@/lib/nuqs/range-params';
import { CANDLE_TIMEFRAMES, type CandleTimeframe } from '@/schemas/pairs';

/**
 * URL state of /chart: the shared trading-day range `?start&end` of the page head, the selected
 * chart (`?chart=peth`, tabs and the TelemetryDesk both write it; absent = peth) and the candle
 * size in minutes (`?tf=60`, one of 1 / 5 / 15 / 60 / 240; absent = 15).
 */
export const DEFAULT_TIMEFRAME: CandleTimeframe = 15;

export const chartSearchParams = {
	...rangeSearchParams,
	chart: parseAsStringLiteral(CHART_IDS),
	tf: parseAsNumberLiteral(CANDLE_TIMEFRAMES),
};

export const chartUrlOptions = { history: 'replace', shallow: true } as const;

export const loadChartSearchParams = createLoader(chartSearchParams);
