import type { ChartId } from '@/config/charts';
import { nonDefaultZone } from '@/lib/trading-day';
import type { PairCandlesParams } from '@/types/pairs';

/** Query keys of the pairs service (no 'use client', so server pages can import them). */
export const pairsQueryKeys = {
	all: ['pairs'] as const,
	history: (chart: ChartId, limit: number) =>
		[...pairsQueryKeys.all, 'history', chart, limit] as const,
	/** The zone is part of the key only when it is not the default Zone 1 (the Zone 1 key is unchanged). */
	candles: ({ chart, from, to, tf, zone }: PairCandlesParams) => {
		const active = nonDefaultZone(zone);
		const base = [...pairsQueryKeys.all, 'candles', chart, from, to, tf] as const;
		return active === undefined ? base : ([...base, active] as const);
	},
};
