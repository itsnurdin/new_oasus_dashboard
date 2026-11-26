import { queryOptions, useQuery } from '@tanstack/react-query';
import { LIVE_REFETCH_MS, LIVE_STALE_TIME } from '@/config/cache';
import { type ChartId, chartById } from '@/config/charts';
import { PAIR_HISTORY_MAX_LIMIT } from '@/config/paging';
import { parseWire } from '@/lib/api/parse';
import { axiosClient } from '@/lib/axios/client';
import { routes } from '@/routes';
import { toPairHistory } from './mappers';
import { pairsQueryKeys } from './query-keys';
import { pairHistoryWireSchema } from './schema';
import type { PairHistory } from './types';

/**
 * Latest rows of one chart's result table (`/pairs/{historyPair}/history`). The Single Story page
 * fetches a fixed window (same as the current page) and pages/filters it on the client; it polls
 * every 30 s only while that route is mounted.
 */
export const PAIR_HISTORY_WINDOW = 100;

export async function getPairHistory(
	chart: ChartId,
	limit: number = PAIR_HISTORY_WINDOW,
): Promise<PairHistory> {
	const safeLimit = Math.min(Math.max(1, Math.trunc(limit)), PAIR_HISTORY_MAX_LIMIT);
	const response = await axiosClient.get<unknown>(
		routes.api.pairs.history(chartById(chart).historyPair),
		{ params: { limit: safeLimit } },
	);
	return toPairHistory(chart, parseWire(pairHistoryWireSchema, response.data, 'pair history'));
}

const pairHistoryQueryOptions = (chart: ChartId, limit: number) =>
	queryOptions({
		queryKey: pairsQueryKeys.history(chart, limit),
		queryFn: () => getPairHistory(chart, limit),
		staleTime: LIVE_STALE_TIME,
		refetchInterval: LIVE_REFETCH_MS,
		refetchIntervalInBackground: false,
	});

export function useGetPairHistory(chart: ChartId, limit: number = PAIR_HISTORY_WINDOW) {
	return useQuery(pairHistoryQueryOptions(chart, limit));
}
