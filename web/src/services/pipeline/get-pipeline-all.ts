import { queryOptions, useQuery } from '@tanstack/react-query';
import { LIVE_REFETCH_MS, LIVE_STALE_TIME, PIPELINE_STALE_TIME } from '@/config/cache';
import { axiosClient } from '@/lib/axios/client';
import type { PipelineAll, PipelineRange } from '@/types/pipeline';
import { pipelineQueryKeys } from './query-keys';
import { requestPipelineAll } from './requests';

/** All six charts' rows in one date range: CSV rows, plus the live Single Story rows while serving is on (D-48). */
export function getPipelineAll(range: PipelineRange): Promise<PipelineAll> {
	return requestPipelineAll(axiosClient, range);
}

/** `live` = the range holds an open live Single Story day (D-48): poll at LIVE_REFETCH_MS; same query key. */
export const pipelineAllQueryOptions = (range: PipelineRange, enabled: boolean, live = false) =>
	queryOptions({
		queryKey: pipelineQueryKeys.range(range),
		queryFn: () => getPipelineAll(range),
		staleTime: live ? LIVE_STALE_TIME : PIPELINE_STALE_TIME,
		...(live ? { refetchInterval: LIVE_REFETCH_MS } : {}),
		enabled,
	});

/** `enabled=false` while the range is invalid (from > to), so no request is sent. */
export function useGetPipelineAll(range: PipelineRange, enabled = true, live = false) {
	return useQuery(pipelineAllQueryOptions(range, enabled, live));
}
