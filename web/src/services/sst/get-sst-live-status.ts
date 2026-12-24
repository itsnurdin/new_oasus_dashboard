import { queryOptions, useQuery } from '@tanstack/react-query';
import { LIVE_REFETCH_MS, LIVE_STALE_TIME } from '@/config/cache';
import { toProblemError } from '@/lib/api/problem';
import { axiosClient } from '@/lib/axios/client';
import type { SstLiveStatus } from '@/types/sst';
import { sstQueryKeys } from './query-keys';
import { requestSstLiveStatus } from './requests';

/** D54: live trading-day status of the per-minute worker (`GET /v2/sst/live-status`, P3). Polled on /set-story only. */
export function getSstLiveStatus(zone?: string | null): Promise<SstLiveStatus> {
	return requestSstLiveStatus(axiosClient, zone);
}

const MAX_RETRIES = 3;

/** 4xx and 503 ("live ledger not installed", before P3_031 or after its rollback) do not fix themselves on a retry. */
export function shouldRetryLiveStatus(failureCount: number, error: unknown): boolean {
	const { status } = toProblemError(error);
	if ((status >= 400 && status < 500) || status === 503) return false;
	return failureCount < MAX_RETRIES;
}

export const sstLiveStatusQueryOptions = (enabled = true, zone?: string | null) =>
	queryOptions({
		queryKey: sstQueryKeys.liveStatus(zone),
		queryFn: () => getSstLiveStatus(zone),
		staleTime: LIVE_STALE_TIME,
		refetchInterval: LIVE_REFETCH_MS,
		retry: shouldRetryLiveStatus,
		enabled,
		// A missing live ledger is a normal state (no live day): no global error toast.
		meta: { skipGlobalErrorToast: true },
	});

/** `enabled=false` off /set-story: no other page reads the live status. */
export function useSstLiveStatus(enabled = true, zone?: string | null) {
	return useQuery(sstLiveStatusQueryOptions(enabled, zone));
}
