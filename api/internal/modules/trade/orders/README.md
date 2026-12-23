# trade/orders

**What it holds.** The real MT5 orders of the demo executor for the TSP Log (D61): `GET /api/v2/trade/orders?from&to[&chart][&zone][&limit]`
(operation `listTradeOrders`, tag `trade-v2`). Kind: adapter. The module owns no table, runs no migration and never
writes. Source: the views `oasus_v1.trade_orders` and `oasus_v1.trade_switch` of migration `P3_036_trade_orders_v1_view.sql`
(`new_main_dashboard/backend/migrations/oasus/sql/`, over the ledger of `P3_035_trade_ledger.sql`; written by the hub
package `oasus_trade`). The views are named without a schema and found through the session search_path
(`OASUS_POSTGRES__SCHEMA=oasus_v1` -> `oasus_v1,public`), read as role `oasus_ro`. The module never reads
`oasus.trade_intent`, `oasus.trade_exec` or `oasus.trade_control` (a unit test keeps it so). The probe reads the catalog (`pg_attribute`) only.

**Route.** `{data: [TradeOrder], meta: {total, truncated, from, to, chart, as_of_et, switch}}`
(`contracts/openapi.yaml`, schemas `TradeOrdersV2`, `TradeOrder`, `TradeSwitch`; goldens
`contracts/fixtures/synthetic/trade-orders/`). One row per position: the demo open intent, the close intent that targets
it and the MT5 terminal columns of the entry and exit deal. States: `open`, `closed` (`close_source` `ledger` = the close
intent shown is filled, `terminal` = the exit deal was read from the terminal with no filled close intent), `not_filled` (every
MT5 value null), `unknown` (open intent unresolved / sending / pending, or a filled close with an unfilled open), `orphan_close`.
`close_attempts` counts every close intent of the open; the row shows the filled one, else the newest. Swap, profit and fee
are null unless closed; an open row carries the entry commission only. Mode `dry` is never listed. A value the ledger did
not record is `null`, never `0`.

**Rules (`service/`).**
- `from`, `to` are trading days D of the zone, `YYYY-MM-DD` (Zone 1 `[D-1 17:00, D 17:00)`, Zone 2 `[D-1 23:00,
  D 23:00)`, Zone 3 `[D 05:00, D+1 05:00)` ET); the view already carries each row's
  `trading_day`, so the filter is `trading_day BETWEEN from AND to`. `to` before `from`, or `to - from` over 365 days
  (more than 366 trading days), is 422 naming `to`; `chart` must be one of `peth pbtc fxeth fxbtc aeth abtc` (another
  valid chart answers `data: []`, only `aeth` / `abtc` have orders); `limit` is 1..5000, default 1000. Every bad
  parameter is named in one 422; a `limit` that is not a number is 400.
- Answer order: 422 -> 503 -> data. 503 `trade ledger not installed` when `to_regclass` finds either view missing,
  asked per request so applying P3_036 needs no restart.
- Truncation is never silent: the repository reads `limit + 1` rows; the extra row is dropped and `meta.truncated` is true.
- Order (byte-wise, `COLLATE "C"` on every text term, so it never depends on the database locale):
  `coalesce(minute_et, close_minute_et) ASC, chart, position_key NULLS LAST, coalesce(open_idem_key, close_idem_key)`.
- `meta.switch` is the single row of `trade_switch` (`kill`, `armed`, `changed_at_et`; the free-text reason is not exposed), null
  when the view holds none; `meta.as_of_et` is the API clock on the ET clock (D-28).
- Broker snapshot (migration P3_041, appended view columns): `lot_unit` (contract size, units per 1.0 lot), `margin` (USD, this
  trade), `equity` (account total equity at the START of the trade = the open fill), `margin_pct_equity` (`margin / equity * 100`,
  4 decimals), `equity_close` (account total equity at the END of the trade, null until the exit is proven) and
  `account_margin_open`. All six are nullable numbers; null = not recorded, never `0`.
- Zone (D72, migration P3_042, appended view column `zone`): every order carries `zone` (`Zone 1` / `Zone 2` / `Zone 3`) and `chart` is the base chart in each. The optional
  `zone` parameter is exact text (no trim, no case folding): missing, empty or `Zone 1` = the Zone 1 orders (today's answer), `Zone 2` / `Zone 3` = the orders of that
  zone (Zone 3 is empty until P3_044 and a Zone 3 worker write orders), anything else is 422 naming `zone`. Fail safe before the migration: the repository asks the catalog per request whether the view has the column `zone`
  (`sqlZoneColumn`); without it Zone 1 reads the view as before (the constant `'Zone 1'` is selected, no filter) and Zone 2 / 3 answer an empty list without reading
  the view. With it the filter is a bound `zone = ?`.
- Numbers are read as `float8` (the ledger holds `numeric(18,8)`; prices stay below 15 significant digits) and written as JSON numbers.

**Time rule.** `time_label` / `close_time_label` are the broker SERVER label as the MT5 terminal prints it
(`YYYY.MM.DD HH:MM:SS`, the Europe/Athens wall clock, UTC+2 winter / UTC+3 summer, NOT UTC). `time_utc` / `time_et` are the
same instant in UTC and in ET with offset (D-28), converted by the executor; they are null together when it could not
convert the label (fail closed). The API passes all of them through as stored and converts nothing.

**Errors.** `application/problem+json`; a database failure is 503/500 without the cause, a deadline 504.

**How to test.** `go test ./internal/modules/trade/orders/...` (validation table, limit+1 truncation, 503 probe, handler
goldens against the contract fixtures, the 422 / 503 problems, SQL text and column list). Real SQL: `go test -tags=integration
./internal/modules/trade/orders/...` against a throwaway PostgreSQL whose database name contains `test`
(`OASUS_POSTGRES__*`); the repository test stands the views in by tables. The real views (state rules, money rules, order) are
tested on a scratch cluster by the hub: `new_main_dashboard/backend/migrations/oasus/tests/test_oasus_p3_036_integration.py`.
