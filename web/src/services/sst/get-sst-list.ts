import { queryOptions, useQuery } from '@tanstack/react-query';
import { SST_STALE_TIME } from '@/config/cache';
import { axiosClient } from '@/lib/axios/client';
import type { SstList } from '@/schemas/sst';
import type { SstListParams } from '@/types/sst';
import { sstQueryKeys } from './query-keys';
import { requestSstList } from './requests';

/** Flat sst rows (`GET /sst/`), DESC as sent; optional day, zone and pair filters. */
export function getSstList(params: SstListParams): Promise<SstList> {
	return requestSstList(axiosClient, params);
}

const sstListQueryOptions = (params: SstListParams) =>
	queryOptions({
		queryKey: sstQueryKeys.list(params),
		queryFn: () => getSstList(params),
		staleTime: SST_STALE_TIME,
	});

export function useSstList(params: SstListParams, options: { enabled?: boolean } = {}) {
	return useQuery({ ...sstListQueryOptions(params), enabled: options.enabled ?? true });
}
