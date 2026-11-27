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

/** Grouped sst of every trading day of a range (one cached query per day, shared with the page). */
export function useSstRange(days: readonly TradingDay[], zone: string | undefined): SstRangeResult {
	return useQueries({
		queries: days.map((day) => ({
			...sstGroupedQueryOptions({ day, zone: zone ?? '' }),
			enabled: zone !== undefined,
		})),
		combine: (results) => combineSstRange(results as readonly DayResult[], zone !== undefined),
	});
}
