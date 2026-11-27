import 'server-only';
import type { QueryClient } from '@tanstack/react-query';
import { SST_LOOKUP_STALE_TIME, SST_STALE_TIME } from '@/config/cache';
import { axiosServer } from '@/lib/axios/server';
import { isTradingDay } from '@/lib/trading-day';
import type { SstDayParams, TradingDayOption, ZoneOption } from '@/types/sst';
import { DEFAULT_ZONE, defaultZoneOf, latestDayOf } from './mappers';
import { sstQueryKeys } from './query-keys';
import { requestSstDates, requestSstGrouped, requestSstWinners, requestSstZones } from './requests';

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

/**
 * Server prefetch of the legacy winners page (D8): the trading-day list, then the winners of the URL
 * day (default: latest) and zone (default: `Zone 1`), under the keys the client hooks use.
 */
export async function prefetchSstWinners(
	queryClient: QueryClient,
	url: { day: string | null; zone: string | null },
): Promise<SstDayParams | undefined> {
	await queryClient.prefetchQuery({
		queryKey: sstQueryKeys.dates(),
		queryFn: () => requestSstDates(axiosServer),
		staleTime: SST_LOOKUP_STALE_TIME,
	});
	const dates = queryClient.getQueryData<TradingDayOption[]>(sstQueryKeys.dates());
	const day = url.day && isTradingDay(url.day) ? url.day : dates && latestDayOf(dates);
	if (!day) return undefined;
	const params = { day, zone: url.zone || DEFAULT_ZONE };
	await queryClient.prefetchQuery({
		queryKey: sstQueryKeys.winners(params),
		queryFn: () => requestSstWinners(axiosServer, params),
		staleTime: SST_STALE_TIME,
	});
	return params;
}
