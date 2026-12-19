import type { AxiosInstance } from 'axios';
import { type ChartId, chartById } from '@/config/charts';
import { PAIR_HISTORY_MAX_LIMIT } from '@/config/paging';
import { parseWire } from '@/lib/api/parse';
import { nonDefaultZone } from '@/lib/trading-day';
import { routes } from '@/routes';
import { candleSeriesWireSchema, pairHistoryWireSchema } from '@/schemas/pairs';
import type { PairCandles, PairCandlesParams, PairHistory } from '@/types/pairs';
import { toPairCandles, toPairHistory } from './mappers';

/** Transport-agnostic request of one chart's result table (browser: axiosClient, server: axiosServer). */
export async function requestPairHistory(
	http: AxiosInstance,
	chart: ChartId,
	limit: number,
): Promise<PairHistory> {
	const safeLimit = Math.min(Math.max(1, Math.trunc(limit)), PAIR_HISTORY_MAX_LIMIT);
	const response = await http.get<unknown>(
		routes.api.pairs.history(chartById(chart).historyPair),
		{
			params: { limit: safeLimit },
		},
	);
	return toPairHistory(chart, parseWire(pairHistoryWireSchema, response.data, 'pair history'));
}

/** Transport-agnostic request of one chart's candles (v2, D23); problem+json errors reach the caller as axios errors. */
export async function requestPairCandles(
	http: AxiosInstance,
	params: PairCandlesParams,
): Promise<PairCandles> {
	const zone = nonDefaultZone(params.zone);
	const zoneParam = zone === undefined ? {} : { zone };
	const response = await http.get<unknown>(routes.api.pairs.candles(params.chart), {
		params: { from: params.from, to: params.to, tf: params.tf, ...zoneParam },
	});
	return toPairCandles(params.chart, parseWire(candleSeriesWireSchema, response.data, 'candles'));
}
