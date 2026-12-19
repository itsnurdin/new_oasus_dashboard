'use client';

import { usePathname } from 'next/navigation';
import { useQueryStates } from 'nuqs';
import { useCallback, useMemo } from 'react';
import { useActiveZone } from '@/hooks/use-active-zone';
import { useIsHydrated } from '@/hooks/use-is-hydrated';
import { explicitRangeOf, rangeSearchParams, rangeUrlOptions } from '@/lib/nuqs/range-params';
import type { TradingBounds, TradingRange } from '@/lib/trading-range';
import { routes } from '@/routes';
import { useSstDates } from '@/services/sst/get-sst-dates';
import { latestDayOf } from '@/services/sst/mappers';
import type { LiveSource } from '@/types/sst';

export interface ActiveRange {
	/** The range of the URL, or the latest trading day (today's single-day default); undefined while loading. */
	readonly range: TradingRange | undefined;
	/** First and last trading day that hold data; undefined until the lookup answers. */
	readonly bounds: TradingBounds | undefined;
	readonly setRange: (next: TradingRange) => void;
	readonly isError: boolean;
	readonly isPending: boolean;
}

/**
 * D54 / D-48: which live status feeds the day list: the Set Story one on /set-story, the Single Story (pipeline) one on
 * /single-story/*, none elsewhere.
 */
export function liveSourceOf(pathname: string): LiveSource {
	if (pathname === routes.web.setStory.index) return 'sst';
	const single = routes.web.singleStory.index;
	if (pathname === single || pathname.startsWith(`${single}/`)) return 'pipeline';
	return false;
}

/**
 * Shared by the page head and the TelemetryDesk: one URL range, bounds from the sst dates. On /set-story the live
 * trading days join the list while serving is enabled (D54), so the newest live day is the default day there; on
 * /single-story the live Single Story days do, from their own switch (D-48); every other page keeps the batch list and
 * never reads a live status. The days follow the global zone (`useActiveZone`): another zone lists only its own days and
 * never merges live days (the live engine serves Zone 1 only); Zone 1 keeps the request and the cache key it had.
 */
export function useActiveRange(): ActiveRange {
	const [url, setUrl] = useQueryStates(rangeSearchParams, rangeUrlOptions);
	const { value: zone } = useActiveZone();
	const query = useSstDates({ live: liveSourceOf(usePathname()), zone });
	// The lookup can already sit in the client cache while the server HTML was built without it
	// (HydrationBoundary skips queries a layout component created first). Ignore it until hydration
	// is done so the server render and the first client render agree.
	const hydrated = useIsHydrated();
	const data = hydrated ? query.data : undefined;
	const bounds = useMemo<TradingBounds | undefined>(() => {
		const days = (data ?? []).map((option) => option.day).sort();
		return days.length > 0 ? { min: days[0], max: days[days.length - 1] } : undefined;
	}, [data]);
	const latest = data ? latestDayOf(data) : undefined;
	const range = useMemo(
		() => explicitRangeOf(url) ?? (latest ? { start: latest, end: latest } : undefined),
		[url, latest],
	);
	const setRange = useCallback(
		(next: TradingRange) => void setUrl({ start: next.start, end: next.end, day: null }),
		[setUrl],
	);
	return {
		range,
		bounds,
		setRange,
		isError: hydrated && query.isError,
		isPending: !hydrated || query.isPending,
	};
}
