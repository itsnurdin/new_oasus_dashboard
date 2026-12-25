package repository

import "github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/trade/orders/service"

// The statements are fixed text: only `?` placeholders vary, so no request value ever reaches the SQL string, and the
// two views are constants. The module reads ONLY the views trade_orders and trade_switch of migration P3_036 (never the
// ledger tables oasus.trade_intent / oasus.trade_exec; the role oasus_ro also holds SELECT on those tables through the grants of
// P3_035, a separate item, but this module never names them). They are named without a schema and found through the session
// search_path (OASUS_POSTGRES__SCHEMA=oasus_v1 -> oasus_v1,public), read as role oasus_ro, which has SELECT on them
// only. The order is byte-wise (COLLATE "C"), never the database locale. numeric columns (the six broker-snapshot columns lot_unit .. account_margin_open of P3_041 included) are cast to float8 (prices stay below 15 significant digits); a NULL stays NULL.
const (
	// sqlZoneColumn asks the catalog whether the view trade_orders has the column zone (asked per request, so applying
	// P3_042 needs no API restart). A missing view gives no row: false.
	sqlZoneColumn = `SELECT EXISTS (SELECT 1 FROM pg_attribute
	WHERE attrelid = to_regclass('trade_orders') AND attname = 'zone' AND attnum > 0 AND NOT attisdropped) AS has_zone`

	sqlInstalled = `SELECT to_regclass('trade_orders') IS NOT NULL
	AND to_regclass('trade_switch') IS NOT NULL AS installed`

	sqlOrdersHead = `SELECT chart,
	to_char(trading_day, 'YYYY-MM-DD') AS trading_day,
	minute_et,
	close_minute_et,
	position_key,
	open_idem_key,
	close_idem_key,
	mode,
	inverted,
	logged_side,
	status,
	close_status,
	reason,
	close_reason,
	state,
	close_source,
	close_attempts,
	symbol,
	ticket,
	time_label,
	time_utc,
	time_et,
	type,
	volume::float8 AS volume,
	price_open::float8 AS price_open,
	sl::float8 AS sl,
	tp::float8 AS tp,
	price_close_or_current::float8 AS price_close_or_current,
	swap::float8 AS swap,
	commission::float8 AS commission,
	profit::float8 AS profit,
	fee::float8 AS fee,
	comment,
	close_type,
	close_comment,
	close_time_label,
	close_time_utc,
	close_time_et,
	deal_ticket_open,
	deal_ticket_close,
	updated_at_et,
	lot_unit::float8 AS lot_unit,
	margin::float8 AS margin,
	equity::float8 AS equity,
	margin_pct_equity::float8 AS margin_pct_equity,
	equity_close::float8 AS equity_close,
	account_margin_open::float8 AS account_margin_open,
	`

	// The last column is the zone of the order (migration P3_042, a name of the zone table; chart is then the BASE chart). While the view
	// has no zone column yet (the API deployed before the migration) every row is a Zone 1 order: the constant is selected
	// and no zone filter is added, so the answer is the one of before.
	sqlZoneSelect = `zone`
	sqlZoneLegacy = `'Zone 1'::text AS zone`

	sqlOrdersFrom = `
FROM trade_orders
WHERE trading_day BETWEEN ?::date AND ?::date`

	sqlZoneFilter = `
	AND zone = ?`

	sqlChartFilter = `
	AND chart = ?`

	sqlOrdersTail = `
ORDER BY coalesce(minute_et, close_minute_et) COLLATE "C" ASC, chart COLLATE "C" ASC,
	position_key COLLATE "C" ASC NULLS LAST, coalesce(open_idem_key, close_idem_key) COLLATE "C" ASC
LIMIT ?`

	sqlSwitch = `SELECT kill, armed, changed_at_et FROM trade_switch LIMIT 1`
)

// buildOrders is the orders SELECT and its arguments (from, to, [zone], [chart], limit); zone and chart are bound
// values, never text. The zone filter exists only when the view has the zone column (query.ZoneColumn).
func buildOrders(query service.Query) (string, []any) {
	args := []any{query.From, query.To}
	statement := sqlOrdersHead + sqlZoneLegacy + sqlOrdersFrom

	if query.ZoneColumn {
		statement = sqlOrdersHead + sqlZoneSelect + sqlOrdersFrom + sqlZoneFilter

		args = append(args, query.Zone)
	}

	if query.Chart != nil {
		statement += sqlChartFilter

		args = append(args, *query.Chart)
	}

	return statement + sqlOrdersTail, append(args, query.Limit)
}
