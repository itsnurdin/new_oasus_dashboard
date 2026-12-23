import { queryOptions, useQuery } from '@tanstack/react-query';
import { QUERY_STALE_TIME } from '@/config/cache';
import { axiosClient } from '@/lib/axios/client';
import { addTradingDays } from '@/lib/trading-day';
import { rangeLength, type TradingRange } from '@/lib/trading-range';
import { shouldRetryLiveStatus } from '@/services/sst/get-sst-live-status';
import type { TradeOrders, TradeOrdersRange } from '@/types/trade';
import { tradeQueryKeys } from './query-keys';
import { requestTradeOrders } from './requests';

/** D61: the demo executor's MT5 orders of a trading-day range (`GET /v2/trade/orders`). */
export function getTradeOrders(range: TradeOrdersRange): Promise<TradeOrders> {
	return requestTradeOrders(axiosClient, range);
}

/** The window the API accepts: `to` minus `from` is at most 365 days (422 beyond). */
export const TRADE_ORDERS_MAX_SPAN_DAYS = 365;

/**
 * The window to ask the ledger for a trading-day range, or null when the range is too long to ask. The view gives
 * `trading_day` from the OPEN minute, so a position opened before the day cut of its zone (17:00 ET in Zone 1) and closed after it lies in the day
 * BEFORE the range: the request starts one day earlier. The cap is on the user range (at most 365 trading days), which keeps
 * `to - from` of the extended window within the 365 days the API accepts.
 */
export function tradeOrdersWindow(range: TradingRange): TradeOrdersRange | null {
	if (rangeLength(range) > TRADE_ORDERS_MAX_SPAN_DAYS) return null;
	return { from: addTradingDays(range.start, -1), to: range.end };
}

export function tradeOrdersQueryOptions(range: TradeOrdersRange, enabled: boolean) {
	return queryOptions({
		queryKey: tradeQueryKeys.orders(range),
		queryFn: () => getTradeOrders(range),
		// The TSP Log is not a live page: no polling, a refetch on focus only.
		staleTime: QUERY_STALE_TIME,
		// A 4xx or a 503 (ledger not installed) does not fix itself on a retry.
		retry: shouldRetryLiveStatus,
		enabled,
		// A failed MT5 query never breaks the page: the derived Broker order column stays.
		meta: { skipGlobalErrorToast: true },
	});
}

export function useTradeOrders(range: TradeOrdersRange, enabled = true) {
	return useQuery(tradeOrdersQueryOptions(range, enabled));
}
