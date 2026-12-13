'use client';

import { usePathname } from 'next/navigation';
import { useQueryStates } from 'nuqs';
import { useCallback, useMemo } from 'react';
import { useIsHydrated } from '@/hooks/use-is-hydrated';
import { explicitRangeOf, rangeSearchParams, rangeUrlOptions } from '@/lib/nuqs/range-params';
import type { TradingBounds, TradingRange } from '@/lib/trading-range';
import { routes } from '@/routes';
import { useSstDates } from '@/services/sst/get-sst-dates';
import { latestDayOf } from '@/services/sst/mappers';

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
 * Shared by the page head and the TelemetryDesk: one URL range, bounds from the sst dates. On /set-story the live
 * trading days join the list while serving is enabled (D54), so the newest live day is the default day there; every
 * other page (no pipeline rows for live days) keeps the batch list and never reads the live status.
 */
export function useActiveRange(): ActiveRange {
	const [url, setUrl] = useQueryStates(rangeSearchParams, rangeUrlOptions);
	const live = usePathname() === routes.web.setStory.index;
	const query = useSstDates({ live });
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
