import type { AxiosInstance } from 'axios';
import { parseWire } from '@/lib/api/parse';
import { isDefaultZone } from '@/lib/trading-day';
import { routes } from '@/routes';
import { tradeOrdersWireSchema } from '@/schemas/trade';
import type { TradeOrders, TradeOrdersRange } from '@/types/trade';
import { toTradeOrders } from './mappers';

/**
 * D61: the real MT5 orders of the demo executor in a trading-day range (v2, read-only). A 503 (trade ledger not
 * installed, P3_036 not applied) and a 422 reach the caller as an axios error.
 */
export async function requestTradeOrders(
	http: AxiosInstance,
	range: TradeOrdersRange,
): Promise<TradeOrders> {
	const response = await http.get<unknown>(routes.api.trade.orders, {
		// Zone 1 (named or not) is today's request: the zone key is added for another zone only (D72).
		params: {
			from: range.from,
			to: range.to,
			...(isDefaultZone(range.zone) ? {} : { zone: range.zone }),
		},
	});
	return toTradeOrders(parseWire(tradeOrdersWireSchema, response.data, 'trade orders'), range);
}
