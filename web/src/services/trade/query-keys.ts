import { isDefaultZone } from '@/lib/trading-day';
import type { TradeOrdersRange } from '@/types/trade';

/** Query keys of the trade service (no 'use client'). The key holds the whole range, so two ranges never merge. */
export const tradeQueryKeys = {
	all: ['trade'] as const,
	// Zone 1 and the absent zone are one key; another zone has its own (D72).
	orders: ({ from, to, zone }: TradeOrdersRange) =>
		[
			...tradeQueryKeys.all,
			'orders',
			{ from, to, ...(isDefaultZone(zone) ? {} : { zone }) },
		] as const,
};
