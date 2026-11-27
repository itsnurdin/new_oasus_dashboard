import { queryOptions, useQuery } from '@tanstack/react-query';
import { SST_STALE_TIME } from '@/config/cache';
import { axiosClient } from '@/lib/axios/client';
import type { SetStoryChart, SstDayParams } from '@/types/sst';
import { sstQueryKeys } from './query-keys';
import { requestSstGrouped } from './requests';

/** One trading day of one zone, as six chart cards (+ unknown pairs), records ASC (`GET /sst/grouped`). */
export function getSstGrouped(params: SstDayParams): Promise<SetStoryChart[]> {
	return requestSstGrouped(axiosClient, params);
}

export const sstGroupedQueryOptions = (params: SstDayParams) =>
	queryOptions({
		queryKey: sstQueryKeys.grouped(params),
		queryFn: () => getSstGrouped(params),
		staleTime: SST_STALE_TIME,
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
