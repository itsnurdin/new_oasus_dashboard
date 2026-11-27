import type { AxiosInstance } from 'axios';
import { type ChartId, chartById } from '@/config/charts';
import { PAIR_HISTORY_MAX_LIMIT } from '@/config/paging';
import { parseWire } from '@/lib/api/parse';
import { routes } from '@/routes';
import { pairHistoryWireSchema } from '@/schemas/pairs';
import type { PairHistory } from '@/types/pairs';
import { toPairHistory } from './mappers';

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
