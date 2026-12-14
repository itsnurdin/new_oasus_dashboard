'use client';

import { type UseQueryResult, useQueries } from '@tanstack/react-query';
import type { TradingDay } from '@/lib/trading-day';
import type { SetStoryChart, SstRangeResult } from '@/types/sst';
import { sstGroupedQueryOptions } from './get-sst-grouped';

type DayResult = UseQueryResult<readonly SetStoryChart[]>;

/** Pure combine: the successful days' charts, the first real error and a retry of the failed days. */
export function combineSstRange(results: readonly DayResult[], zoneKnown: boolean): SstRangeResult {
	const failed = results.filter((result) => result.isError);
	return {
		charts: results.flatMap((result) => result.data ?? []),
		isPending: !zoneKnown || results.some((result) => result.isPending),
		isError: failed.length > 0,
		error: failed[0]?.error ?? null,
		refetch: () => {
			for (const result of failed) void result.refetch();
		},
	};
}

const NO_LIVE_DAYS: ReadonlySet<TradingDay> = new Set();

/**
 * Grouped sst of every trading day of a range (one cached query per day, shared with the page). `openLive` = the open
 * live trading days (D-48 Single Story page): only their queries poll at LIVE_REFETCH_MS.
 */
export function useSstRange(
	days: readonly TradingDay[],
	zone: string | undefined,
	openLive: ReadonlySet<TradingDay> = NO_LIVE_DAYS,
): SstRangeResult {
	return useQueries({
		queries: days.map((day) => ({
			...sstGroupedQueryOptions({ day, zone: zone ?? '' }, openLive.has(day)),
			enabled: zone !== undefined,
		})),
		combine: (results) => combineSstRange(results as readonly DayResult[], zone !== undefined),
	});
}
