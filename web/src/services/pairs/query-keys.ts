import type { ChartId } from '@/config/charts';

/** Query keys of the pairs service (no 'use client', so server pages can import them). */
export const pairsQueryKeys = {
	all: ['pairs'] as const,
	history: (chart: ChartId, limit: number) =>
		[...pairsQueryKeys.all, 'history', chart, limit] as const,
};
