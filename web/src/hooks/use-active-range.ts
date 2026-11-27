'use client';

import { useQueryStates } from 'nuqs';
import { useCallback, useMemo } from 'react';
import { explicitRangeOf, rangeSearchParams, rangeUrlOptions } from '@/lib/nuqs/range-params';
import type { TradingBounds, TradingRange } from '@/lib/trading-range';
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

/** Shared by the page head and the TelemetryDesk: one URL range, bounds from the sst dates. */
export function useActiveRange(): ActiveRange {
	const [url, setUrl] = useQueryStates(rangeSearchParams, rangeUrlOptions);
	const dates = useSstDates();
	const bounds = useMemo<TradingBounds | undefined>(() => {
		const days = (dates.data ?? []).map((option) => option.day).sort();
		return days.length > 0 ? { min: days[0], max: days[days.length - 1] } : undefined;
	}, [dates.data]);
	const latest = dates.data ? latestDayOf(dates.data) : undefined;
	const range = useMemo(
		() => explicitRangeOf(url) ?? (latest ? { start: latest, end: latest } : undefined),
		[url, latest],
	);
	const setRange = useCallback(
		(next: TradingRange) => void setUrl({ start: next.start, end: next.end, day: null }),
		[setUrl],
	);
	return { range, bounds, setRange, isError: dates.isError, isPending: dates.isPending };
}
