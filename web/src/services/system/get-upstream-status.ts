import { queryOptions, useQuery } from '@tanstack/react-query';
import { LIVE_STALE_TIME } from '@/config/cache';
import { axiosClient } from '@/lib/axios/client';
import type { UpstreamStatus } from '@/types/system';
import { systemQueryKeys } from './query-keys';
import { requestUpstreamStatus } from './requests';

/** Upstream readiness through the BFF (fetcher -> queryOptions -> hook). */
export function getUpstreamStatus(): Promise<UpstreamStatus> {
	return requestUpstreamStatus(axiosClient);
}

const upstreamStatusQueryOptions = () =>
	queryOptions({
		queryKey: systemQueryKeys.upstream(),
		queryFn: getUpstreamStatus,
		staleTime: LIVE_STALE_TIME,
		retry: false,
		meta: { skipGlobalErrorToast: true },
	});

export function useUpstreamStatus() {
	return useQuery(upstreamStatusQueryOptions());
}
