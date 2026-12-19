export type TradeOrderState = 'closed' | 'open' | 'not_filled' | 'unknown' | 'orphan_close';

/** Only on a closed row: `ledger` = a filled close intent, `terminal` = the exit deal was read from the terminal history. */
export type TradeCloseSource = 'ledger' | 'terminal';

/**
 * One position of the demo executor (D61), mapped from `GET /api/v2/trade/orders`. `null` = not recorded (rendered as
 * a dash, never 0). `timeLabel` / `closeTimeLabel` are the broker SERVER labels as the MT5 terminal prints them
 * (Europe/Athens, UTC+2 winter / UTC+3 summer, NOT UTC); `timeEt` / `closeTimeEt` are the same instants in ET (D-28).
 */
export interface TradeOrder {
	/** As served; the demo scope (the six charts, D64) is checked by the join, not by the schema. */
	readonly chart: string;
	readonly tradingDay: string;
	readonly minuteEt: string | null;
	readonly closeMinuteEt: string | null;
	readonly positionKey: string | null;
	readonly openIdemKey: string | null;
	readonly closeIdemKey: string | null;
	/** As served; only `demo` is joined to the TSP Log. */
	readonly mode: string;
	readonly inverted: boolean;
	readonly loggedSide: string | null;
	readonly status: string | null;
	readonly closeStatus: string | null;
	readonly reason: string | null;
	readonly closeReason: string | null;
	readonly state: TradeOrderState;
	readonly closeSource: TradeCloseSource | null;
	/** How many close intents target the open (any status); the row shows one of them. */
	readonly closeAttempts: number;
	readonly symbol: string | null;
	readonly ticket: number | null;
	readonly timeLabel: string | null;
	readonly timeUtc: string | null;
	readonly timeEt: string | null;
	readonly type: string | null;
	readonly volume: number | null;
	readonly priceOpen: number | null;
	readonly sl: number | null;
	readonly tp: number | null;
	readonly priceCloseOrCurrent: number | null;
	readonly swap: number | null;
	readonly commission: number | null;
	readonly profit: number | null;
	readonly fee: number | null;
	readonly comment: string | null;
	readonly closeType: string | null;
	readonly closeComment: string | null;
	readonly closeTimeLabel: string | null;
	readonly closeTimeUtc: string | null;
	readonly closeTimeEt: string | null;
	readonly dealTicketOpen: number | null;
	readonly dealTicketClose: number | null;
	readonly updatedAtEt: string | null;
}

/** The order switch of the executor (`oasus.trade_control`): kill = no order of any kind, armed = a real order may be sent. */
export interface TradeSwitch {
	readonly kill: boolean;
	readonly armed: boolean;
	readonly changedAtEt: string;
}

export interface TradeOrdersRange {
	/** Trading days D, `YYYY-MM-DD`, inclusive. */
	readonly from: string;
	readonly to: string;
}

export interface TradeOrders {
	readonly range: TradeOrdersRange;
	readonly orders: readonly TradeOrder[];
	/** More rows matched than the limit: the newest are missing. */
	readonly truncated: boolean;
	readonly switch: TradeSwitch | null;
	readonly asOfEt: string;
}
