import 'server-only';
import type { QueryClient } from '@tanstack/react-query';
import { CANDLES_STALE_TIME, LIVE_STALE_TIME } from '@/config/cache';
import type { ChartId } from '@/config/charts';
import { axiosServer } from '@/lib/axios/server';
import type { PairCandlesParams } from '@/types/pairs';
import { pairsQueryKeys } from './query-keys';
import { requestPairCandles, requestPairHistory } from './requests';

/** Server prefetch of /single-story/[chart]. A failure is swallowed: the client shows its error state. */
export async function prefetchPairHistory(
	queryClient: QueryClient,
	chart: ChartId,
	limit: number,
): Promise<void> {
	await queryClient.prefetchQuery({
		queryKey: pairsQueryKeys.history(chart, limit),
		queryFn: () => requestPairHistory(axiosServer, chart, limit),
		staleTime: LIVE_STALE_TIME,
	});
}

/** Server prefetch of the /chart candles. A failure is swallowed: the client shows its state. */
export async function prefetchPairCandles(
	queryClient: QueryClient,
	params: PairCandlesParams,
): Promise<void> {
	await queryClient.prefetchQuery({
		queryKey: pairsQueryKeys.candles(params),
		queryFn: () => requestPairCandles(axiosServer, params),
		staleTime: CANDLES_STALE_TIME,
	});
}
