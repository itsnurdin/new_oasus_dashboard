import type { TradeOrdersRange } from '@/types/trade';

/** Query keys of the trade service (no 'use client'). The key holds the whole range, so two ranges never merge. */
export const tradeQueryKeys = {
	all: ['trade'] as const,
	orders: ({ from, to }: TradeOrdersRange) =>
		[...tradeQueryKeys.all, 'orders', { from, to }] as const,
};
