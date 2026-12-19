import {
	createLoader,
	parseAsNumberLiteral,
	parseAsString,
	parseAsStringLiteral,
} from 'nuqs/server';
import { CHART_IDS } from '@/config/charts';
import { rangeSearchParams } from '@/lib/nuqs/range-params';
import { zoneSearchParams } from '@/lib/nuqs/zone-params';
import { CANDLE_TIMEFRAMES, type CandleTimeframe } from '@/schemas/pairs';
import { MARKER_LAYERS } from './_lib/marker-filter';

/**
 * URL state of /chart: the shared trading-day range `?start&end` of the page head, the selected
 * chart (`?chart=peth`, tabs and the TelemetryDesk both write it; absent = peth), the candle size
 * in minutes (`?tf=60`, one of 1 / 5 / 15 / 60 / 240; absent = 15), the Cycle lane filter
 * (`?cycle=MR1`, absent = all), the marker table tab (`?layer=pipe`, absent = all) and its search
 * (`?q=…`, absent = none). `?zone=` is the global dataset zone of the dashboard (verbatim; absent = Zone 1).
 */
export const DEFAULT_TIMEFRAME: CandleTimeframe = 15;

export const chartSearchParams = {
	...rangeSearchParams,
	...zoneSearchParams,
	chart: parseAsStringLiteral(CHART_IDS),
	tf: parseAsNumberLiteral(CANDLE_TIMEFRAMES),
	cycle: parseAsString,
	layer: parseAsStringLiteral(MARKER_LAYERS),
	q: parseAsString,
};

export const chartUrlOptions = { history: 'replace', shallow: true } as const;

export const loadChartSearchParams = createLoader(chartSearchParams);
