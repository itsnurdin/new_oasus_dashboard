import { queryOptions, useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { LIVE_REFETCH_MS, LIVE_STALE_TIME, SST_LOOKUP_STALE_TIME } from '@/config/cache';
import { axiosClient } from '@/lib/axios/client';
import { usePipelineLiveStatus } from '@/services/pipeline/get-pipeline-live-status';
import type { LiveSource, TradingDayOption } from '@/types/sst';
import { useSstLiveStatus } from './get-sst-live-status';
import { openLiveDaysOf, withLiveTradingDays } from './mappers';
import { sstQueryKeys } from './query-keys';
import { requestSstDates } from './requests';

/** Available trading days, newest first (`GET /sst/dates`). */
export function getSstDates(): Promise<TradingDayOption[]> {
	return requestSstDates(axiosClient);
}

/** `livePoll` = a live day is open (D54): the list polls at LIVE_REFETCH_MS; otherwise the lookup TTL applies. */
export const sstDatesQueryOptions = (livePoll = false) =>
	queryOptions({
		queryKey: sstQueryKeys.dates(),
		queryFn: getSstDates,
		staleTime: livePoll ? LIVE_STALE_TIME : SST_LOOKUP_STALE_TIME,
		...(livePoll ? { refetchInterval: LIVE_REFETCH_MS } : {}),
	});

/**
 * The trading days of `/sst/dates`. With `live` (`sst` on the Set Story page, D54; `pipeline` on the Single Story
 * page, D-48) the live trading days of that live status
 * are merged in while serving is enabled, and the result stays pending until the live status has answered (or failed),
 * so the default day does not jump from the batch day to the live day. The cache keeps the plain `/sst/dates` list.
 */
export function useSstDates({ live = false }: { live?: LiveSource } = {}) {
	const sstStatus = useSstLiveStatus(live === 'sst');
	const pipelineStatus = usePipelineLiveStatus(live === 'pipeline');
	const status = live === 'pipeline' ? pipelineStatus : sstStatus;
	const liveStatus = live ? status.data : undefined;
	const livePoll = openLiveDaysOf(liveStatus).size > 0;
	const query = useQuery(sstDatesQueryOptions(livePoll));
	const data = useMemo(
		() => (query.data && live ? withLiveTradingDays(query.data, liveStatus) : query.data),
		[query.data, live, liveStatus],
	);
	const waitingForLive = live && status.isPending;
	return {
		...query,
		data: waitingForLive ? undefined : data,
		isPending: query.isPending || waitingForLive,
	};
}
