import { queryOptions, useQuery } from '@tanstack/react-query';
import { LIVE_REFETCH_MS, LIVE_STALE_TIME } from '@/config/cache';
import { axiosClient } from '@/lib/axios/client';
import { shouldRetryLiveStatus } from '@/services/sst/get-sst-live-status';
import type { PipelineLiveStatus } from '@/types/pipeline';
import { pipelineQueryKeys } from './query-keys';
import { requestPipelineLiveStatus } from './requests';

/** D-48: live Single Story status (`GET /v2/pipeline/live-status`). Polled on /single-story only. */
export function getPipelineLiveStatus(zone?: string | null): Promise<PipelineLiveStatus> {
	return requestPipelineLiveStatus(axiosClient, zone);
}

export const pipelineLiveStatusQueryOptions = (enabled = true, zone?: string | null) =>
	queryOptions({
		queryKey: pipelineQueryKeys.liveStatus(zone),
		queryFn: () => getPipelineLiveStatus(zone),
		staleTime: LIVE_STALE_TIME,
		refetchInterval: LIVE_REFETCH_MS,
		// 4xx and 503 (ledger not installed, before P3_032 or after its rollback) do not fix themselves on a retry.
		retry: shouldRetryLiveStatus,
		enabled,
		// A missing live ledger is a normal state (no live day): no global error toast.
		meta: { skipGlobalErrorToast: true },
	});

/** `enabled=false` off /single-story: no other page reads the live Single Story status. */
export function usePipelineLiveStatus(enabled = true, zone?: string | null) {
	return useQuery(pipelineLiveStatusQueryOptions(enabled, zone));
}
