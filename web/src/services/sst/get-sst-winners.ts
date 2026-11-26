import { queryOptions, useQuery } from '@tanstack/react-query';
import { SST_STALE_TIME } from '@/config/cache';
import { axiosClient } from '@/lib/axios/client';
import { sstQueryKeys } from './query-keys';
import { requestSstWinners } from './requests';
import type { SstDayParams } from './types';
import type { SstWinners } from './winners-schema';

/** Legacy winners view (`GET /sst/winners`), used only behind the `winners` flag (D8). */
export function getSstWinners(params: SstDayParams): Promise<SstWinners> {
	return requestSstWinners(axiosClient, params);
}

const sstWinnersQueryOptions = (params: SstDayParams) =>
	queryOptions({
		queryKey: sstQueryKeys.winners(params),
		queryFn: () => getSstWinners(params),
		staleTime: SST_STALE_TIME,
		meta: { skipGlobalErrorToast: true },
	});

export function useSstWinners(params: SstDayParams | undefined) {
	return useQuery({
		...sstWinnersQueryOptions(params ?? { day: '', zone: '' }),
		enabled: params !== undefined,
	});
}
