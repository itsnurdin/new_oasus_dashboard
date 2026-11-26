import 'server-only';
import type { QueryClient } from '@tanstack/react-query';
import { SST_LOOKUP_STALE_TIME, SST_STALE_TIME } from '@/config/cache';
import { axiosServer } from '@/lib/axios/server';
import { isTradingDay } from '@/lib/trading-day';
import { defaultZoneOf, latestDayOf } from './mappers';
import { sstQueryKeys } from './query-keys';
import { requestSstDates, requestSstGrouped, requestSstZones } from './requests';
import type { SstDayParams, TradingDayOption, ZoneOption } from './types';

/**
 * Server prefetch of the Set Story page (reference pattern: page.tsx prefetches, the client
 * hydrates). Failures are swallowed by prefetchQuery: the client then fetches through the BFF and
 * shows its own error state. Returns the resolved day/zone (URL value or default).
 */
export async function prefetchSetStory(
	queryClient: QueryClient,
	url: { day: string | null; zone: string | null },
): Promise<SstDayParams | undefined> {
	await Promise.all([
		queryClient.prefetchQuery({
			queryKey: sstQueryKeys.dates(),
			queryFn: () => requestSstDates(axiosServer),
			staleTime: SST_LOOKUP_STALE_TIME,
		}),
		queryClient.prefetchQuery({
			queryKey: sstQueryKeys.zones(),
			queryFn: () => requestSstZones(axiosServer),
			staleTime: SST_LOOKUP_STALE_TIME,
		}),
	]);
	const dates = queryClient.getQueryData<TradingDayOption[]>(sstQueryKeys.dates());
	const zones = queryClient.getQueryData<ZoneOption[]>(sstQueryKeys.zones());
	const day = url.day && isTradingDay(url.day) ? url.day : dates && latestDayOf(dates);
	const zone = url.zone || (zones ? defaultZoneOf(zones) : undefined);
	if (!day || !zone) return undefined;
	const params = { day, zone };
	await queryClient.prefetchQuery({
		queryKey: sstQueryKeys.grouped(params),
		queryFn: () => requestSstGrouped(axiosServer, params),
		staleTime: SST_STALE_TIME,
	});
	return params;
}
