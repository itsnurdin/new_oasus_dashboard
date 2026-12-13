import { queryOptions, useQuery } from '@tanstack/react-query';
import { LIVE_REFETCH_MS, LIVE_STALE_TIME, SST_STALE_TIME } from '@/config/cache';
import { axiosClient } from '@/lib/axios/client';
import type { SetStoryChart, SstDayParams } from '@/types/sst';
import { sstQueryKeys } from './query-keys';
import { requestSstGrouped } from './requests';

/** One trading day of one zone, as six chart cards (+ unknown pairs), records ASC (`GET /sst/grouped`). */
export function getSstGrouped(params: SstDayParams): Promise<SetStoryChart[]> {
	return requestSstGrouped(axiosClient, params);
}

/** `live` = `params.day` is an open live day (D54): poll at LIVE_REFETCH_MS. Final days keep SST_STALE_TIME. */
export const sstGroupedQueryOptions = (params: SstDayParams, live = false) =>
	queryOptions({
		queryKey: sstQueryKeys.grouped(params),
		queryFn: () => getSstGrouped(params),
		staleTime: live ? LIVE_STALE_TIME : SST_STALE_TIME,
		...(live ? { refetchInterval: LIVE_REFETCH_MS } : {}),
		// The page renders its own error state with a retry button.
		meta: { skipGlobalErrorToast: true },
	});

/** Disabled until both the day and the zone are known (they default from the lookups). */
export function useSstGrouped(params: SstDayParams | undefined) {
	return useQuery({
		...sstGroupedQueryOptions(params ?? { day: '', zone: '' }),
		enabled: params !== undefined,
	});
}
