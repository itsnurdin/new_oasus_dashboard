import type { TradeOrdersWire, TradeOrderWire } from '@/schemas/trade';
import type { TradeOrder, TradeOrders, TradeOrdersRange } from '@/types/trade';

/** Wire -> domain, one to one: no row is dropped, no null becomes 0. */
export function toTradeOrder(row: TradeOrderWire): TradeOrder {
	return {
		chart: row.chart,
		tradingDay: row.trading_day,
		minuteEt: row.minute_et,
		closeMinuteEt: row.close_minute_et,
		positionKey: row.position_key,
		openIdemKey: row.open_idem_key,
		closeIdemKey: row.close_idem_key,
		mode: row.mode,
		inverted: row.inverted,
		loggedSide: row.logged_side,
		status: row.status,
		closeStatus: row.close_status,
		reason: row.reason,
		closeReason: row.close_reason,
		state: row.state,
		closeSource: row.close_source,
		closeAttempts: row.close_attempts,
		symbol: row.symbol,
		ticket: row.ticket,
		timeLabel: row.time_label,
		timeUtc: row.time_utc,
		timeEt: row.time_et,
		type: row.type,
		volume: row.volume,
		priceOpen: row.price_open,
		sl: row.sl,
		tp: row.tp,
		priceCloseOrCurrent: row.price_close_or_current,
		swap: row.swap,
		commission: row.commission,
		profit: row.profit,
		fee: row.fee,
		comment: row.comment,
		closeType: row.close_type,
		closeComment: row.close_comment,
		closeTimeLabel: row.close_time_label,
		closeTimeUtc: row.close_time_utc,
		closeTimeEt: row.close_time_et,
		dealTicketOpen: row.deal_ticket_open,
		dealTicketClose: row.deal_ticket_close,
		updatedAtEt: row.updated_at_et,
		lotUnit: row.lot_unit,
		margin: row.margin,
		equity: row.equity,
		marginPctEquity: row.margin_pct_equity,
		equityClose: row.equity_close,
		accountMarginOpen: row.account_margin_open,
		zone: row.zone,
	};
}

export function toTradeOrders(body: TradeOrdersWire, range: TradeOrdersRange): TradeOrders {
	const sw = body.meta.switch;
	return {
		range,
		orders: body.data.map(toTradeOrder),
		truncated: body.meta.truncated,
		switch: sw ? { kill: sw.kill, armed: sw.armed, changedAtEt: sw.changed_at_et } : null,
		asOfEt: body.meta.as_of_et,
	};
}
