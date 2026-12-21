import { z } from 'zod';

/**
 * Wire schema of `GET /api/v2/trade/orders` (contract `TradeOrdersV2`, D61): one row per position of the demo
 * executor with the MT5 terminal columns. Keys stay snake_case as on the wire. Numbers are JSON numbers; null means
 * "not recorded" and is never turned into 0. `time_label` is the broker SERVER label (Europe/Athens, not UTC).
 */
const nullableNumber = z.number().nullable();
const nullableText = z.string().nullable();

export const tradeSwitchWireSchema = z.object({
	kill: z.boolean(),
	armed: z.boolean(),
	changed_at_et: z.string(),
});

export const tradeOrderWireSchema = z.object({
	// chart and mode stay plain strings: one row outside the demo scope must not fail the whole body. The join checks the
	// scope (DEMO_CHARTS, mode demo) and lists such a row as unmatched.
	chart: z.string(),
	trading_day: z.string(),
	minute_et: nullableText,
	close_minute_et: nullableText,
	position_key: nullableText,
	open_idem_key: nullableText,
	close_idem_key: nullableText,
	mode: z.string(),
	inverted: z.boolean(),
	logged_side: nullableText,
	status: nullableText,
	close_status: nullableText,
	reason: nullableText,
	close_reason: nullableText,
	state: z.enum(['closed', 'open', 'not_filled', 'unknown', 'orphan_close']),
	close_source: z.enum(['ledger', 'terminal']).nullable(),
	close_attempts: z.number().int().nonnegative(),
	symbol: nullableText,
	ticket: nullableNumber,
	time_label: nullableText,
	time_utc: nullableText,
	time_et: nullableText,
	type: nullableText,
	volume: nullableNumber,
	price_open: nullableNumber,
	sl: nullableNumber,
	tp: nullableNumber,
	price_close_or_current: nullableNumber,
	swap: nullableNumber,
	commission: nullableNumber,
	profit: nullableNumber,
	fee: nullableNumber,
	comment: nullableText,
	close_type: nullableText,
	close_comment: nullableText,
	close_time_label: nullableText,
	close_time_utc: nullableText,
	close_time_et: nullableText,
	deal_ticket_open: nullableNumber,
	deal_ticket_close: nullableNumber,
	updated_at_et: nullableText,
	// D71: the broker snapshot of the fills (migration P3_041); null = not recorded, never 0.
	lot_unit: nullableNumber,
	margin: nullableNumber,
	equity: nullableNumber,
	margin_pct_equity: nullableNumber,
	equity_close: nullableNumber,
	account_margin_open: nullableNumber,
	// D72: the zone of the order (migration P3_042). The base chart is in `chart`. An API older than the migration sends no
	// key: every order is then a Zone 1 order.
	zone: z.string().default('Zone 1'),
});

export const tradeOrdersWireSchema = z.object({
	data: z.array(tradeOrderWireSchema),
	meta: z.object({
		total: z.number().int().nonnegative(),
		truncated: z.boolean(),
		from: z.string(),
		to: z.string(),
		chart: nullableText,
		as_of_et: z.string(),
		switch: tradeSwitchWireSchema.nullable(),
	}),
});

export type TradeOrderWire = z.infer<typeof tradeOrderWireSchema>;
export type TradeOrdersWire = z.infer<typeof tradeOrdersWireSchema>;
