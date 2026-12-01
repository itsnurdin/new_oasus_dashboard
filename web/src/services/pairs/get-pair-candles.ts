import { queryOptions, useQuery } from '@tanstack/react-query';
import { CANDLES_STALE_TIME } from '@/config/cache';
import { toProblemError } from '@/lib/api/problem';
import { axiosClient } from '@/lib/axios/client';
import type { PairCandles, PairCandlesParams } from '@/types/pairs';
import { pairsQueryKeys } from './query-keys';
import { requestPairCandles } from './requests';

/**
 * Candles of one chart over a trading-day range (`/v2/pairs/{chart}/candles`, D23). No polling.
 * No `keepPreviousData`: after a chart or tf switch the old bars would sit under the new label.
 */
export function getPairCandles(params: PairCandlesParams): Promise<PairCandles> {
	return requestPairCandles(axiosClient, params);
}

const MAX_RETRIES = 3;

/** 4xx and 503 ("price feed not loaded") do not fix themselves on a retry; other failures retry. */
export function shouldRetryCandles(failureCount: number, error: unknown): boolean {
	const { status } = toProblemError(error);
	if ((status >= 400 && status < 500) || status === 503) return false;
	return failureCount < MAX_RETRIES;
}

export const pairCandlesQueryOptions = (params: PairCandlesParams, enabled = true) =>
	queryOptions({
		queryKey: pairsQueryKeys.candles(params),
		queryFn: () => getPairCandles(params),
		staleTime: CANDLES_STALE_TIME,
		retry: shouldRetryCandles,
		enabled,
	});

/** `enabled=false` while the page has no trading-day range yet. */
export function useGetPairCandles(params: PairCandlesParams, enabled = true) {
	return useQuery(pairCandlesQueryOptions(params, enabled));
}
