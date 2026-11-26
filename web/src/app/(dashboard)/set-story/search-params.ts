import {
	createLoader,
	createParser,
	parseAsArrayOf,
	parseAsString,
	parseAsStringLiteral,
} from 'nuqs/server';
import { CHART_IDS, type ChartId, isChartId } from '@/config/charts';
import { isTradingDay, type TradingDay } from '@/lib/trading-day';
import { STATUS_CLASSES } from './_lib/filters';

/**
 * URL state of /set-story: `?day=2026-09-08&zone=Zone%201&chart=all&q=&status=tsp,deprio`.
 * Parsers come from `nuqs/server` so the same map serves the server loader (page.tsx) and the
 * client hook (client.tsx). An invalid value parses to null and falls back to the default
 * (day = latest available, zone = "Zone 1"). `history: 'replace'`, `shallow: true`.
 */
const parseAsDay = createParser<TradingDay>({
	parse: (value) => (isTradingDay(value) ? value : null),
	serialize: (value) => value,
});

const parseAsChart = createParser<ChartId | 'all'>({
	parse: (value) => (value === 'all' || isChartId(value) ? value : null),
	serialize: (value) => value,
});

export const setStorySearchParams = {
	day: parseAsDay,
	zone: parseAsString,
	chart: parseAsChart.withDefault('all'),
	q: parseAsString.withDefault(''),
	status: parseAsArrayOf(parseAsStringLiteral(STATUS_CLASSES)).withDefault([]),
};

export const setStoryUrlOptions = { history: 'replace', shallow: true } as const;

export const loadSetStorySearchParams = createLoader(setStorySearchParams);

export const CHART_FILTER_VALUES: readonly (ChartId | 'all')[] = ['all', ...CHART_IDS];
