import {
	createLoader,
	createParser,
	parseAsArrayOf,
	parseAsBoolean,
	parseAsString,
	parseAsStringLiteral,
} from 'nuqs/server';
import { type ChartId, isChartId } from '@/config/charts';
import { rangeSearchParams } from '@/lib/nuqs/range-params';
import { zoneSearchParams } from '@/lib/nuqs/zone-params';
import { STATUS_CLASSES } from './_lib/filters';

/**
 * URL state of /set-story: `?start=2026-09-08&end=2026-09-08&zone=Zone%202&chart=all&q=&status=tsp,deprio`.
 * Parsers come from `nuqs/server` so the same map serves the server loader (page.tsx) and the
 * client hook (client.tsx). An invalid value parses to null and falls back to the default
 * (day = latest available). `zone` is the global zone (`zoneSearchParams`, absent = Zone 1). `history: 'replace'`, `shallow: true`.
 */
const parseAsChart = createParser<ChartId | 'all'>({
	parse: (value) => (value === 'all' || isChartId(value) ? value : null),
	serialize: (value) => value,
});

export const setStorySearchParams = {
	...rangeSearchParams,
	...zoneSearchParams,
	chart: parseAsChart.withDefault('all'),
	q: parseAsString.withDefault(''),
	status: parseAsArrayOf(parseAsStringLiteral(STATUS_CLASSES)).withDefault([]),
	/** Detection-zone pill; absent = all zones. */
	dz: parseAsStringLiteral(['pre', 'post'] as const),
	/** "With status" pill. */
	ws: parseAsBoolean.withDefault(false),
	/** View: absent = the default of the Setting page. */
	mode: parseAsStringLiteral(['chart', 'merge'] as const),
	layout: parseAsStringLiteral(['table', 'cards'] as const),
	order: parseAsStringLiteral(['asc', 'desc'] as const).withDefault('asc'),
};

export const setStoryUrlOptions = { history: 'replace', shallow: true } as const;

export const loadSetStorySearchParams = createLoader(setStorySearchParams);
