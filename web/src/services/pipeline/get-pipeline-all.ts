import { queryOptions, useQuery } from '@tanstack/react-query';
import { PIPELINE_STALE_TIME } from '@/config/cache';
import { axiosClient } from '@/lib/axios/client';
import type { PipelineAll, PipelineRange } from '@/types/pipeline';
import { pipelineQueryKeys } from './query-keys';
import { requestPipelineAll } from './requests';

/** All six charts' CSV rows in one date range (no polling: the CSVs are rebuilt offline). */
export function getPipelineAll(range: PipelineRange): Promise<PipelineAll> {
	return requestPipelineAll(axiosClient, range);
}

export const pipelineAllQueryOptions = (range: PipelineRange, enabled: boolean) =>
	queryOptions({
		queryKey: pipelineQueryKeys.range(range),
		queryFn: () => getPipelineAll(range),
		staleTime: PIPELINE_STALE_TIME,
		enabled,
	});

/** `enabled=false` while the range is invalid (from > to), so no request is sent. */
export function useGetPipelineAll(range: PipelineRange, enabled = true) {
	return useQuery(pipelineAllQueryOptions(range, enabled));
}
