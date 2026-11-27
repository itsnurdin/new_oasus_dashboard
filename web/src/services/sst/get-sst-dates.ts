import { queryOptions, useQuery } from '@tanstack/react-query';
import { SST_LOOKUP_STALE_TIME } from '@/config/cache';
import { axiosClient } from '@/lib/axios/client';
import type { TradingDayOption } from '@/types/sst';
import { sstQueryKeys } from './query-keys';
import { requestSstDates } from './requests';

/** Available trading days, newest first (`GET /sst/dates`). */
export function getSstDates(): Promise<TradingDayOption[]> {
	return requestSstDates(axiosClient);
}

const sstDatesQueryOptions = () =>
	queryOptions({
		queryKey: sstQueryKeys.dates(),
		queryFn: getSstDates,
		staleTime: SST_LOOKUP_STALE_TIME,
	});

export function useSstDates() {
	return useQuery(sstDatesQueryOptions());
}
