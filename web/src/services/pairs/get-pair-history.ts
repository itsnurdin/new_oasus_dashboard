import { queryOptions, useQuery } from '@tanstack/react-query';
import { LIVE_REFETCH_MS, LIVE_STALE_TIME } from '@/config/cache';
import type { ChartId } from '@/config/charts';
import { PAIR_HISTORY_WINDOW } from '@/config/paging';
import { axiosClient } from '@/lib/axios/client';
import type { PairHistory } from '@/types/pairs';
import { pairsQueryKeys } from './query-keys';
import { requestPairHistory } from './requests';

/**
 * Latest rows of one chart's result table (`/pairs/{historyPair}/history`). The Single Story page
 * fetches a fixed window (same as the current page) and pages/filters it on the client; it polls
 * every 30 s only while that route is mounted.
 */
export { PAIR_HISTORY_WINDOW };

export function getPairHistory(
	chart: ChartId,
	limit: number = PAIR_HISTORY_WINDOW,
): Promise<PairHistory> {
	return requestPairHistory(axiosClient, chart, limit);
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
