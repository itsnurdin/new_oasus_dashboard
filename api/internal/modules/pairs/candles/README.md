# pairs/candles

**What it holds.** The v2 price series of one chart for the Chart page: `GET /api/v2/pairs/{chart}/candles?from&to&tf&zone`.
Kind: adapter. The module owns no table, runs no migration and never writes. Source (D23): table `candles_m1` of
database `forex` (`chart text, ts timestamptz, open, high, low, close, volume NULL, source`, primary key `(chart, ts)`; since migration
085 also `spread integer NULL`, D29),
loaded from the System A 1-minute archive by the guarded flow in `new_main_dashboard/backend/migrations/` (R16).

**Route.** `{data: [{time, open, high, low, close, volume, spread}], meta: {chart, tf, from, to, total, first, last[, zone]}}`
(`contracts/openapi.yaml`, operation `getPairCandles`).

**Rules (`service/`).**
- `chart` is one of `peth, pbtc, fxeth, fxbtc, aeth, abtc` (lower case); anything else is 404.
- `tf` in `1, 5, 15, 60, 240` minutes, default 15. `from` and `to` are trading days `YYYY-MM-DD`. A bad value is 422
  naming the parameter (`from`, `to`, `tf`; every bad one in one answer); `tf` that is not a number is 400.
- Window of trading days `from..to` = `[from-1 17:00 ET, to 17:00 ET)` for Zone 1, half-open, read on the
  `America/New_York` wall clock in `service.WindowIn` (the only place; `Window` is Zone 1): 25 hours on the fall-back day, 23 on the spring-forward day. `to`
  before `from`, or `to - from` over 30 days (more than 31 trading days), is 422 naming `to`.
- `zone` (optional, at most 200 characters, exact text: no trim, no case folding). Missing, empty or `Zone 1` is Zone 1
  and byte-identical to a request without `zone` (no `meta.zone`). The compile-time table `zoneClocks` in
  `service/window.go` holds the clocks: Zone 1 = 17:00 -> 17:00 ET, Zone 2 = 23:00 -> 17:00 ET (window
  `[from-1 23:00 ET, to 17:00 ET)`; the 17:00-22:59 ET dead window holds no candle, also between two days of a long
  window; buckets start at 23:00 ET, so tf 240 opens 23, 03, 07, 11, 15). A zone that is not in the table is 422
  naming `zone` (reported together with the other bad parameters), never the Zone 1 window. `meta.zone` is present only
  for a non-default zone. Add a zone by adding one table row.
- Answer order: 404 (chart) -> 422 (parameters) -> 503 -> data. 503 `price feed not loaded` when
  `to_regclass('candles_m1')` is null, asked per request so a later load needs no restart. An empty window is 200 with
  `data: []`.
- `meta.first` / `meta.last` are the ET clock of the chart's earliest and latest stored minute whatever the window
  (`null` when the chart has none); `meta.total` = `len(data)`.

**Aggregation (`repository/queries.go`, one SELECT).** The ET clock of a stored minute is
`ts AT TIME ZONE 'America/New_York'`; a bucket is `date_bin(tf minutes, that clock, 17:00 origin)`, so every bucket
starts on a multiple of `tf` after 17:00 ET (the trading-day start). Per bucket: first open and last close through
`array_agg(... ORDER BY ts)`, max high, min low, sum volume (`null` when every volume is null), spread of the last stored minute (`null` for
Polygon). The spread column is read only when `pg_attribute` lists it for `candles_m1`, asked per request, so the
route works before migration 085 (every `spread` null) and after it without a restart. `time` is the bucket
open as `YYYY-MM-DD HH24:MI:SS` on the ET clock. A bucket with no stored minute is absent (a gap), never synthesised;
every candle of the window is returned, nothing is sampled. The table name is a constant and every value (chart,
tf, window) is a `?` parameter.

**Known edge.** On the fall-back day (first Sunday of November) the repeated 01:00-01:59 ET hour folds into one set of
buckets so every ET time of a series is unique (the chart needs one bar per time). Sept 2026 has no such day.

**Errors.** `application/problem+json`; a database failure is 503/500 without the cause, a deadline 504.

**How to test.** `go test ./internal/modules/pairs/candles/...` (window maths incl. 2026-11-01 and 2026-03-08 and the
16:59/17:00 boundaries, one handler test per status, SQL text). Real SQL: `go test -tags=integration
./internal/modules/pairs/candles/... ./internal/wiring/` against a throwaway Postgres 18 whose database name
contains `test` (`OASUS_POSTGRES__*`).
