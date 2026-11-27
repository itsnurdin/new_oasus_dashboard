'use client';

import { useQueries } from '@tanstack/react-query';
import type { TradingDay } from '@/lib/trading-day';
import type { SstRangeResult } from '@/types/sst';
import { sstGroupedQueryOptions } from './get-sst-grouped';

/** Grouped sst of every trading day of a range (one cached query per day, shared with the page). */
export function useSstRange(days: readonly TradingDay[], zone: string | undefined): SstRangeResult {
	return useQueries({
		queries: days.map((day) => ({
			...sstGroupedQueryOptions({ day, zone: zone ?? '' }),
			enabled: zone !== undefined,
		})),
		combine: (results) => ({
			charts: results.flatMap((result) => result.data ?? []),
			isPending: zone === undefined || results.some((result) => result.isPending),
			isError: results.some((result) => result.isError),
		}),
	});
}
