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
	/** Contract size read from the MT5 terminal: units per 1.0 lot. */
	readonly lotUnit: number | null;
	/** Margin of this trade (USD), from the broker snapshot at the open fill. */
	readonly margin: number | null;
	/** Account total equity at the START of the trade (the open fill). */
	readonly equity: number | null;
	/** `margin / equity * 100`: the percent of the equity invested at the beginning of the trade. */
	readonly marginPctEquity: number | null;
	/** Account total equity at the END of the trade; null until the exit is proven. */
	readonly equityClose: number | null;
	/** Account used margin (all positions) at the open fill. */
	readonly accountMarginOpen: number | null;
	/** Zone of the order (D72): `Zone 1` or `Zone 2`; `chart` is the base chart in both. A row served without the key is `Zone 1`. */
	readonly zone: string;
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
	/** The zone to read (D72). Absent or `Zone 1` = the Zone 1 orders and no `zone` key on the request. */
	readonly zone?: string | undefined;
}

export interface TradeOrders {
	readonly range: TradeOrdersRange;
	readonly orders: readonly TradeOrder[];
	/** More rows matched than the limit: the newest are missing. */
	readonly truncated: boolean;
	readonly switch: TradeSwitch | null;
	readonly asOfEt: string;
}
