# TSP Log: real MT5 orders of the demo executor (design D61, 2026-12-17)

Status: contract, fixtures, checker, the two SQL files, the hub integration test and the Go module exist (revised 2026-12-17 after the adversarial reviews: states, close_source, close_attempts, no switch reason, per-date Athens offsets, byte-wise order; round 3: carriers after the filters, the extra day of the window, terminal-close fallback by time, the third unknown case, exit columns gated on a proven exit); the web follows. Nothing is deployed and
no migration is applied anywhere except a throwaway scratch PostgreSQL (section 1.5). A draft decision row (D61) and the follow-ups are in section 7.

Goal: show the real MT5 order data of the demo executor on `/tsp-log`, next to the derived `Broker order` column, so the operator can see
what the broker really did for a Set Story order record (ticket, price, commission, profit) and with which broker clock.

Proven facts this design builds on (not re-derived here):

- The MT5 `Time` is the broker SERVER LABEL, the Europe/Athens wall clock (UTC+2 winter, UTC+3 summer). It is NOT UTC.
  Winter example: label `16:50:44` = `14:50:44` UTC = `09:50:44` ET. Smoke: label `2026.12.17 17:08:08` = `15:08:08` UTC = `10:08:08` ET.
- The TSP Log keeps ET as its primary time (D-28). The label is an extra column that is always named `MT5 time (server)`.
- Only the charts `aeth` and `abtc` (ETHUSD, BTCUSD on amarkets) ever have orders.
- The derived `Broker order` column (`broker-orders.ts`, D60) is untouched. Real fills never feed `Broker pips` or any KPI.
- Demo smoke (real): ETHUSD 0.01 buy at 1477.08, sell at 1473.98, commission -0.06, profit -0.31.

## 1. Read model (database)

Files (hub repo `new_main_dashboard`, `backend/migrations/oasus/sql/`): `P3_036_trade_orders_v1_view.sql` and
`P3_036_trade_orders_v1_view.rollback.sql`. Prepared, NOT applied on the VM. Apply later with the operator's go (R16) through
`ops/oasus_apply_sql.sh` (`--dry-run` first), the same path as P3_035.

### 1.1 Objects

| Object | What |
|---|---|
| `oasus_v1.trade_orders` | One row per POSITION of the demo ledger (open intent + the close intent that targets it + the MT5 columns of the entry deal and the exit deal). |
| `oasus_v1.trade_switch` | The kill / arm switch of `oasus.trade_control` (one row), so the page can say why no order exists. |

Both are plain views over `oasus.trade_intent`, `oasus.trade_exec` (P3_035) and `oasus.trade_control`, owned by `oasus_owner`, SELECT-only for
`oasus_ro` (the role P1_011 / P3_030 / P3_031 grant the other `oasus_v1` views to; the API finds them through `search_path oasus_v1,public`).
`REVOKE ALL FROM PUBLIC`; a post-check block fails the migration when any role can write them or PUBLIC can read them.

### 1.2 Columns of `trade_orders`

| Group | Columns |
|---|---|
| Key | `chart`, `trading_day`, `minute_et`, `close_minute_et`, `position_key`, `open_idem_key`, `close_idem_key` |
| Context | `mode` (always `demo`), `inverted`, `logged_side` (buy / short / shadow as read from the B row; NULL = not joined) |
| Status | `status`, `close_status`, `reason`, `close_reason`, `state` (`open`, `closed`, `not_filled`, `unknown`, `orphan_close`), `close_source` (`ledger` / `terminal`, only when closed), `close_attempts` (count of close intents of the open) |
| MT5 columns | `symbol`, `ticket`, `time_label`, `time_utc`, `time_et`, `type`, `volume`, `price_open`, `sl`, `tp`, `price_close_or_current`, `swap`, `commission`, `profit`, `fee`, `comment` |
| Close side | `close_type`, `close_comment`, `close_time_label`, `close_time_utc`, `close_time_et`, `deal_ticket_open`, `deal_ticket_close` |
| Audit | `updated_at_et` |

Rules:

- `time_label` is rebuilt from the executor's stored label seconds as `YYYY.MM.DD HH24:MI:SS` (what the terminal prints). `time_utc` is the
  executor's `broker_utc` (true UTC, `+00:00`), NULL when the label fell in a repeated or missing hour (fail closed, never guessed).
  `time_et` = `oasus.et_text(time_utc)` (ET with its own offset). `time_utc` and `time_et` are NULL together.
- State is derived from the intents AND the trail (the `filled` events and the reconciled deals). `open` = open intent filled, no exit deal, no filled close
  intent and no `filled` trail row of the close intent. `closed` = open filled and (a filled close intent, a `filled` trail row of the close intent, or a
  reconciled `out` deal); `close_source` is `ledger` when the close intent shown is filled or its own trail holds the `filled` event while its status lags,
  and `terminal` when the exit deal came from the terminal history with no close fill (manual close, S/L, T/P). `not_filled` = the open
  intent never filled and the trail holds no fill or deal; EVERY MT5 value is NULL. `unknown` = the ledger does not know the broker outcome, in three cases:
  (1) the open intent is unresolved / sending / pending; (2) a close intent is filled while the open is not; (3) the open intent holds any other status that
  is not filled (failed, rejected_guard, rejected_check, retry, dry_run_ok) while the trail holds a `filled` event or a reconciled entry / exit deal, so the
  status contradicts the trail and neither is trusted. MT5 values appear only where a trail row proves them.
- Exit columns (`price_close_or_current`, `close_type`, `close_comment`, `close_time_*`, `deal_ticket_close`) are NULL unless the ledger proves an exit
  (a filled close intent, a `filled` trail row of it, or a reconciled `out` deal). A close intent that never reached the broker (failed, retry,
  unresolved ...) shows only `close_status`, `close_reason` and `close_attempts`, never its side or comment.
- `swap`, `commission`, `profit`, `fee` are NULL while the result is unknown, never 0. State `open`: `profit`, `swap`, `fee` NULL and `commission` is the
  entry-deal commission when known (reconciled `in` deal, else the `filled` trail row). State `closed`: entry + exit totals, NULL when either side was not
  recorded. Every other state: NULL.
- `close_attempts` counts the demo close intents that target the open (any status). The row shows the filled one, else the newest, so a number above 1
  tells that more exist in the ledger (they stay in `oasus.trade_intent` for the audit).
- Order (applied by the API query): `coalesce(minute_et, close_minute_et)`, `chart`, `position_key` (NULLS LAST), `coalesce(open_idem_key, close_idem_key)`,
  every text term `COLLATE "C"` (byte-wise; `FrA1-nMR` sorts before `FrA10-cMR` whatever the database locale).
- `price_close_or_current` is the exit deal price, NULL until the close is filled. The ledger holds no mark-to-market price, so an open
  position shows no "current" price (the column is named as the MT5 terminal names it).
- `volume` and `price_open` are the deal's; an intent that never filled shows NULL, not the lot it asked for.
- `trading_day` = the ET 17:00 roll (minute + 7 hours, date) of `minute_et` (of `close_minute_et` for an orphan close).
- Mode `dry` is not listed (a dry run never has a broker ticket). Every other intent is listed: a rejected, failed or retry open is a `not_filled` row with
  its reason, an unresolved / sending / pending open is an `unknown` row, a close intent whose open is not in the demo ledger is an `orphan_close` row.
  A position with several close intents is one row; `close_attempts` says how many exist.
- Privileges: the API module reads only these two views. `oasus_ro` also holds SELECT on the raw ledger tables through the grants of P3_035;
  that is a known, separate item (follow-up in section 7), neither added nor revoked here. The free-text `reason` of `trade_control` is not exposed.

### 1.3 Join from a TSP Log row

The executor's idempotency key is `sha256(chart|minute_et|position_key|aq_num|action)`. The web cannot compute it (it does not know
`aq_num`; a close row's `aq_num` holds pips). The join therefore uses the readable parts:

| TSP Log row | Ledger match |
|---|---|
| Order record `... AO` (effective decision) | `chart` = row chart, `minute_et` = decision minute, `position_key` = decision key (`FrA1-nMR`) |
| Order record `... AC` (effective decision) | `chart` = row chart, `close_minute_et` = decision minute, `position_key` = decision key |
| Any other row, or a no-order decision | no join; the MT5 cells show a dash |

`minute_et` and `close_minute_et` are ET wall clock `YYYY-MM-DD HH:MM`, the executor's signal minute (not the fill time).
Several ledger rows can share the 4-tuple only when `aq_num` differs: the web takes the first (filled before not filled, then idem key),
shows `+n` in the status cell, and names every extra in the unmatched notice, so no ledger row of the window goes unlisted. The idem keys stay in the payload as unique ids and for audit.

### 1.4 What happens with no order or an unfilled order

| Situation | View | Page cell |
|---|---|---|
| No ledger row for an effective record | no row | `No MT5 order` (the executor has not sent it; tooltip names the ledger and the switch) |
| Chart outside the demo scope (not aeth / abtc) | no row (the endpoint answers `[]`) | `Not in demo scope` |
| Open intent not filled | `state = not_filled`, `status`, `reason`, MT5 values NULL | `Not filled: rejected_guard (kill_switch)` |
| Open filled, close not filled yet | `state = open`, `close_status` (e.g. `retry`), `close_attempts`, no exit values (also no `close_type` / `close_comment`), profit / swap / fee NULL, commission = entry commission | open row shows the fill; close row shows `Close retry: no_tick` |
| Close status lags its own `filled` trail row | `state = closed`, `close_source = ledger`, `close_status` as stored (e.g. `sending`), exit values from the trail | full exit values |
| Closed by the terminal (manual, S/L, T/P) | `state = closed`, `close_source = terminal`, `close_status` NULL or not filled | full values, exit time from the deal |
| Both filled | `state = closed`, `close_source = ledger` | full values |
| Open unresolved / sending / pending; filled close with unfilled open; or any other unfilled open status while the trail holds a fill or deal | `state = unknown`, MT5 values only where a trail row proves them | `Broker outcome not known to the ledger (<status>)` |
| Close with no demo open | `state = orphan_close` | not joinable to an AO row; listed in the unmatched notice |
| View missing (before P3_036 or after its rollback) | endpoint 503 | notice `trade ledger not installed` |

### 1.5 Scratch verification (done, 2026-12-17)

A throwaway PostgreSQL 18.7 cluster under the session scratchpad (own directory, removed afterwards): P0_001, P0_002, P1_010, P1_011, P1_012,
a stub ledger row for P3_031, P3_035, then P3_036 through the `file_sha256` wrapper variable.

- Dry run (COMMIT replaced by ROLLBACK): the view is absent afterwards. Real apply: OK. Second apply: refused (`P3_036 is already applied`).
- Empty ledger: 0 rows; `trade_switch` = kill true, armed false.
- Smoke scenario: closed ETHUSD `aeth` 10:08 ET, label `2026.12.17 17:08:08`, `time_utc` `...15:08:08+00:00`, `time_et` `...10:08:08-05:00`,
  1477.08 to 1473.98, commission -0.06 (entry deal), profit -0.31 (exit deal, reconciled twice, counted once), fee 0.
- An open BTCUSD position with the exit still `retry` (`state open`, `time_label` set, `time_utc` NULL because the label was not converted,
  profit NULL), a `rejected_guard` open (`not_filled`, volume and price NULL), an orphan close (`orphan_close`), a `dry` intent (not listed).
- Privileges: `oasus_ro` reads; an INSERT through the view is refused; PUBLIC has no SELECT.
- Rollback: both views dropped, the 7 intent rows untouched, ledger row `rolled_back`; re-apply works.
- Checked at the first real filled order read through the view: that the executor writes `reconciled` events on the close intent as in the scratch data
  (the view reads them on either intent); that the entry deal is `in` and the exit deal `out` as MT5 reports them for a netting versus hedging account;
  that the executor's `minute_et` clock equals the web `decision.minute` clock.
- The checks above are now the hub integration test `backend/migrations/oasus/tests/test_oasus_p3_036_integration.py` with
  `ops/tests/p3_036_trade_orders.sql` (dry run keeps nothing, apply, second apply refused, grants, the smoke scenario, one seeded case per state rule,
  close attempts, the byte-wise order, the trading-day roll, the 2026-10-25 label, rollback keeps the ledger, re-apply).

## 2. API endpoint (contract first)

`GET /api/v2/trade/orders`, operationId `listTradeOrders`, tag `trade-v2`, `x-status: implemented` (the Go module serves it). Path choice: v1 is the frozen FastAPI parity set; every new served route is v2 with the `{data, meta}` envelope and RFC 9457 errors
(like `/api/v2/pipeline/live-status`). Additive: no existing path, schema or fixture changed.

Query:

| Param | Rule |
|---|---|
| `from`, `to` | required `YYYY-MM-DD` trading days D (window `[from-1 17:00 ET, to 17:00 ET)`), `to` not before `from`, `to - from <= 365` days, else 422 |
| `chart` | optional, one of `peth pbtc fxeth fxbtc aeth abtc`; unknown 422; a valid non-demo chart answers `[]` |
| `limit` | optional, 1..5000, default 1000, else 422 |

Response 200 `TradeOrdersV2`: `data: TradeOrder[]`, `meta { total, truncated, from, to, chart, as_of_et, switch }`. `switch` is
`{ kill, armed, changed_at_et }` or null (no free-text reason; the page must not show one). `TradeOrder` carries the exact MT5 keys (`symbol ticket time_label type volume price_open sl tp
price_close_or_current swap commission profit comment`) plus `time_utc`, `time_et`, `status`, `close_status`, `state`, `close_source`, `close_attempts`, `mode`, `inverted`,
`logged_side` and the idem keys. Numbers are JSON numbers (numeric(18,8) as stored). `sl` / `tp` 0 = not set (as MT5), null = not read.
`as_of_et` (not `as_of`) follows the sibling routes. Errors: 422 and 503 `application/problem+json` (`Problem`); 503 text `trade ledger not installed`
when a view is missing. Ordering, byte-wise: `minute_et ASC, chart, position_key (NULLS LAST), open_idem_key` (a row without `minute_et` sorts by `close_minute_et`).
Truncation is never silent: `meta.truncated` true when more rows matched than `limit`.

Contract files changed: `contracts/openapi.yaml` (path, tag, `TradeOrdersV2`, `TradeSwitch`, `TradeOrder`), `contracts/README.md` (one bullet),
`contracts/fixtures/synthetic/INDEX.json` and `contracts/fixtures/synthetic/trade-orders/`:

| Fixture | Case |
|---|---|
| `three-positions.json` | the real smoke closed ETHUSD position, an inverted BTCUSD closed position, an ETHUSD open position whose close is `retry` (no `close_type` / `close_comment`) |
| `empty-window.json` | `data: []`, kill switch engaged, auto execution off |
| `not-filled-and-orphan.json` | a `rejected_guard` open (`not_filled`), an orphan close, an open BTCUSD position, four `unknown` rows (no evidence, fill proven by the trail, filled close with an unfilled open, a `failed` open whose fill the trail proves); switch armed |
| `terminal-and-attempts.json` | closed by the terminal (no close intent), closed with three close attempts, open with two close attempts (no close side), closed whose close status `sending` lags its own filled trail row |
| `order-tiebreak.json` | the same minute: `FrA9-nMR` (abtc), `FrA1-nMR`, `FrA10-cMR`, a null position key last |
| `amarkets-fold.json` | 2026-10-25: label 03:30 = 00:30 UTC (verified fold), label 03:45 unconverted (`time_utc` null), label 04:00 = 02:00 UTC |
| `ledger-not-installed.json` | 503 problem |
| `window-too-long.json` | 422 problem, type `.../problems/validation-error` (what the handler returns; the handler test compares it) |

The fixture values are invented except the smoke numbers. The checker `checkTradeOrders` (`scripts/lib/synthetic-fixtures.mjs`, tests in
`scripts/lib/synthetic-fixtures.test.mjs`) checks `meta.total`, the byte-wise ASC order (code-point compare, position key NULLS LAST), state coherence
(`close_source` only when closed; `terminal` never with a filled close; `ledger` needs the close intent shown; `close_type` / `close_comment` null unless an exit is proven; `close_attempts` 0 exactly when no close intent is shown, swap / profit / fee NULL unless
closed, commission NULL unless open or closed), that `not_filled` carries no MT5 value, an `unknown` row without a trail deal carries none and the third `unknown` case needs an MT5 value as evidence,
`time_utc` / `time_et` both set or both null and the same instant, and the Athens label: `time_label` minus `time_utc` must equal the Europe/Athens offset of
THAT date exactly (computed with `Intl.DateTimeFormat`, never "7200 or 10800"). A label in a repeated or missing hour has `time_utc` null unless its fold is
verified (amarkets 2026-10-25, first pass). The generated types `web/src/types/generated/oasus-api.ts` were regenerated (additive).

Verification run (2026-12-17, after the round-3 review fixes): `node scripts/verify-fixtures.mjs` PASS (165 v1 fixtures + 24 synthetic);
`node --test scripts/lib/synthetic-fixtures.test.mjs` 20 pass; `@redocly/cli` 1.34.3 lint valid with 12 warnings, the same 12 as before (none new);
`bun run gen:api-types` regenerated.

## 3. Go module (written; this section is the outline it follows)

`api/internal/modules/trade/orders/` with `handler.go`, `service.go`, `repository.go`, `dto.go`, `README.md`, tests next to them. Read-only:

- Handler: parse and validate `from`, `to`, `chart`, `limit` (422 `Problem` with `errors[]` as `candles` does); call the service; map to the envelope.
- Repository: one `SELECT` list of explicit columns from `oasus_v1.trade_orders` with the window as `trading_day BETWEEN $1 AND $2`, optional
  `chart = $3`, `ORDER BY coalesce(minute_et, close_minute_et) COLLATE "C", chart COLLATE "C", position_key COLLATE "C" NULLS LAST, coalesce(open_idem_key, close_idem_key) COLLATE "C"`,
  `LIMIT $4 + 1` (the extra row sets `truncated` and is dropped). A second `SELECT` of the single `oasus_v1.trade_switch` row.
  Parameterised SQL only; no write statement anywhere in the module.
- 503 probe: `to_regclass('oasus_v1.trade_orders')` and `to_regclass('oasus_v1.trade_switch')` null (or SQLSTATE 42P01) = `trade ledger not installed`.
- Numbers: scan `numeric` into a decimal and emit JSON numbers (no float rounding noise; the 10-decimal rule of the loaders is not needed, values have 8).
- The state, `close_source` and the exit gating are decided by the view; the module passes the columns through unchanged (the golden comparison against the
  fixtures holds the third `unknown` case and the lagging close).
- Wiring: router registration next to `pipeline/live`, the BFF `/v2/...` mapping already exists. Module README states the time rule.

## 4. Web design

### 4.1 Files

| File | Change |
|---|---|
| `web/src/routes/api.ts` | add `trade.orders: '/v2/trade/orders'` |
| `web/src/schemas/trade/orders.ts`, `index.ts` | zod wire schema (`tradeOrdersWireSchema`: strict keys as the contract, nullable numbers, `state` enum, `meta.switch` nullable); snake_case stays at the edge |
| `web/src/types/trade.ts` | domain types `TradeOrder` (camelCase), `TradeOrders`, `TradeSwitch` |
| `web/src/services/trade/{query-keys,requests,mappers,get-trade-orders,index}.ts` | `requestTradeOrders(http, {from,to})`, key `['trade','orders',{from,to}]`, `useTradeOrders(range, enabled)` |
| `web/src/lib/pipeline-columns.ts` | `TSP_LOG_MT5_*` keys and labels after `Broker order`, `MT5_TIME_NOTE` |
| `web/src/app/(dashboard)/tsp-log/_lib/mt5-orders.ts` | pure join and cell text (section 4.3) |
| `web/src/app/(dashboard)/tsp-log/_lib/mt5-format.ts` | number formatting |
| `web/src/app/(dashboard)/tsp-log/_lib/csv.ts` | `logCellText` and `toTspLogCsv` take the MT5 columns |
| `web/src/app/(dashboard)/tsp-log/_components/tsp-table.tsx` | `cellOf` renders the MT5 cells |
| `web/src/app/(dashboard)/tsp-log/_components/mt5-notice.tsx` | empty, 503, error, truncated and unmatched notices (next to `pipeline-notices.tsx`) |
| `web/src/app/(dashboard)/tsp-log/client.tsx` | call `useTradeOrders`, build the join, pass it to the table and the CSV |
| `web/src/app/(dashboard)/tsp-log/_components/tsp-toolbar.tsx`, `search-params.ts` | the `MT5 orders` show/hide toggle (`mt5` URL param, default on) |

NOT changed: `broker-orders.ts`, `row-orders.ts`, `tsp-log-totals.ts`, `tsp-kpis.tsx` (KPIs untouched), `Broker pips`, the pipeline services.

### 4.2 Query and states

- Range: the active trading-day range (`useActiveRange`), `to = range.end`, `from = range.start` minus one calendar day. The view assigns `trading_day` from the
  OPEN minute, so a position opened before the 17:00 ET roll and closed after it lies in the previous trading day; its AC row is in the requested range. The
  extra day is inside the 365-day window the API accepts, so a range is requested only when it holds at most 365 trading days (the cap is on the user range);
  a longer range is not requested and the notice says so. An extra-day order that no TSP row claims is not in the unmatched notice unless its close day lies in the
  user range. `limit` is left at the default; `meta.truncated` shows a notice.
- Timing: `QUERY_STALE_TIME`, refetch on window focus, NO `refetchInterval` (the TSP Log is not a live page). 4xx and 503 are not retried
  (reuse `shouldRetryLiveStatus`). `meta.skipGlobalErrorToast: true`: a failed MT5 query never breaks the page; the derived columns stay.
- The orders query runs in parallel with the pipeline query and does not block the table (cells show `...` while pending).

### 4.3 Join and cell rules (`mt5-orders.ts`)

`joinMt5Orders({ decisions, rows, orders })` returns a `Map<rowId, Mt5Cell>` plus `unmatched: TradeOrder[]`.

- Candidates: only rows with an effective `OrderDecision` (the same decisions the `Broker order` column uses). AO decisions look up
  `(chart, minute, key)` against `(chart, minute_et, position_key)`; AC decisions against `(chart, close_minute_et, position_key)`.
- Role split (decided to avoid double counting): the AO row shows the entry (Symbol, Ticket, times of the open, Type, Volume, Price open, S/L, T/P,
  open Comment); the AC row shows the exit (Symbol, Ticket, times of the close, `close_type`, Volume, Price (close), Swap, Commission, Profit, close Comment).
  Swap, Commission and Profit are position totals and appear on the AC row only; they are not summed anywhere.
- Cell kinds: `filled`, `open`, `not_filled`, `none` (no ledger row), `out-of-scope`, `pending`, `unavailable`, `dash` (row is no order). Text per kind in section 1.4.
- Carriers (one order, several rows): the join keeps one full cell per row with a group key `(chart, minute, key, phase)`; the carrier is chosen AFTER the filters
  and the sort, over the rows shown in the order shown (flat asc / desc, Grouped by MC, and the rows of the CSV in its own order): the first shown row of a group carries
  the ledger values, the other shown rows say `See the first row of this order`. A filter that hides the first row never leaves the values on no visible row.
- Terminal close (no close intent): an AC row with no normal join takes the unclaimed `closed` / `terminal` order of the same chart and key whose open is at or before the AC
  minute, the LATEST such open, when the order's close day or open day is the AC row's trading day (a position opened before the roll and closed after it matches). An order a
  normal close join claimed is never taken.
- Unmatched: ledger rows (including `orphan_close` and 4-tuple extras) that no row claimed go to `unmatched`; the notice lists them with chart, minute,
  key, state, so every ledger row of the window is named somewhere.
- Null renders `—`, never 0 (so `sl` / `tp` 0 renders `0`, meaning not set, and null renders `—`).
- Checked at the first real order: the executor's `minute_et` is the same ET minute string as `decision.minute`; if the first real order disagrees by a minute
  the join must move to the executor's own minute rule, not to a tolerance window.

### 4.4 Columns and labels

Inserted after `Broker order` (same `PipelineColumn` shape, new keys `mt5_status`, `mt5_symbol`, ...). Header group tooltip on the first column:
`Real orders of the demo executor, read from the MT5 ledger. Independent of the derived Broker order column: nothing here feeds Broker pips.`

| Header | Content | Width |
|---|---|---|
| `MT5 status` | `Filled`, `Open`, `Not filled: <status> (<reason>)`, `No MT5 order`, `Not in demo scope`, `...`, `Unavailable` (query failed), `Not requested` (range over 365 days), `—` | 200 |
| `Symbol` | `ETHUSD` | 88 |
| `Ticket` | position ticket | 96 |
| `Fill time (ET)` | `time_et` as `YYYY-MM-DD HH:MM:SS ET` (the primary time) | 168 |
| `MT5 time (server)` | `time_label` verbatim, e.g. `2026.12.17 17:08:08` | 168 |
| `Type` | `buy` / `sell` | 64 |
| `Volume` | `0.01` | 72 |
| `Price (open)` | `1477.08` | 112 |
| `S/L` | `0` or the level | 88 |
| `T/P` | `0` or the level | 88 |
| `Price (close/current)` | exit deal price, `—` while open | 128 |
| `Swap` | total | 80 |
| `Commission` | total, `-0.06` | 96 |
| `Profit` | total, `-0.31` | 88 |
| `Comment` | `ot:aaaaaaaaaaaa:o` | 152 |

`MT5 time (server)` header hint and the cell title / sr-only text: `Broker server time as the MT5 terminal prints it (Europe/Athens, UTC+2 in winter,
UTC+3 in summer). Not UTC. The ET time is the column on its left.` The cell renders the label verbatim and adds
`<span className="sr-only">broker server time, Europe/Athens, not UTC</span>`. A label with no `time_et` (fail closed conversion) shows `—` under `Fill time (ET)`
and its tooltip says `the broker label could not be converted to UTC; not guessed`.

Formatting (`mt5-format.ts`): `font-mono tabular-nums`, trailing zeros trimmed to at least 2 decimals and at most 8; money columns negative in the
existing pips sign tokens (same as `PipsCell`); no raw colours, no `dark:`; status chips use existing semantic tokens (`text-muted-foreground` for none,
destructive for `Not filled`, as the notices do). Profit / commission carry no currency symbol (the account currency is read at the first real order); the header hint says
`account currency, as MT5 prints`.

### 4.5 Empty and error text (`mt5-notice.tsx`)

- Zero orders, switch known: `MT5 orders: none in this range. The demo ledger holds no order from <from> to <to>. Order switch: kill engaged, auto execution off (changed <changed_at_et>).`
  Wording follows the real flags (`kill true` -> `kill engaged`, `armed false` -> `auto execution off`; armed -> `kill off, auto execution on`).
- Zero orders, switch null: `MT5 orders: none in this range. The order switch state is not recorded.`
- 503: `MT5 orders: the trade ledger is not installed on this server (migration P3_036 is not applied).`
- Other error: `MT5 orders could not be loaded. The derived Broker order column above is still valid.` with a retry button. A refetch that fails while earlier data exists keeps
  that data in use: the error notice AND the truncated / unmatched / empty notices of the data stay.
- Truncated: `Showing the first <n> MT5 orders of this range. Narrow the range to see the rest.`
- Unmatched: `<n> MT5 orders of this range match no TSP Log row (orphan close, or outside the visible rows).` with a details list.

### 4.6 CSV

`toTspLogCsv` adds the 15 columns after `Broker order` with the same header labels, values verbatim (`Fill time (ET)` ISO with offset, `MT5 time (server)`
the label), empty for a dash, and `MT5 status` carries the state text so a CSV row also says `No MT5 order`; a row that points to the first row of its order says `See first row`
(empty = the row is no order); a missing ledger answer says `Not loaded`. Total lines leave the MT5 columns empty.
`csvCell` quoting and the formula guard are reused (a `Comment` starting with `=` gets the leading quote). Only the rows the user sees are exported (as today);
the unmatched ledger rows are not in the CSV (they are in the notice), listed as an open question.

### 4.5 Broker snapshot columns: Lot size unit, Margin, Total equity (D71, 2026-12-21)

The three columns of D70 that were dashes are filled from six nullable columns the view `oasus_v1.trade_orders` gets from migration P3_041
(`lot_unit`, `margin`, `equity`, `margin_pct_equity`, `equity_close`, `account_margin_open`; the executor reads them from the MT5 terminal per fill).
The API selects them as `float8` and passes them through under the same names (contract `TradeOrder`, all six required, nullable; null = not recorded, never 0).

| Column | AO (open) row | AC (close) row |
|---|---|---|
| `Lot size unit` | `lot_unit` (units per 1.0 lot), trailing zeros trimmed | same |
| `Margin` | `<margin> (<margin_pct_equity>%)`, 2 decimals each, e.g. `25.31 (0.51%)`; the margin alone when the percent is null; a dash when the margin is null | dash (a closed position holds no margin) |
| `Total equity` | `equity`, 2 decimals: the account total equity at the START of the trade. Cell title: starting equity at the beginning of the trade | `equity_close`, 2 decimals: the equity at the END of the trade; a dash until the exit is proven. Cell title: equity at the end of the trade |

The three columns are right-aligned like the other numeric MT5 columns. CSV: `Lot size unit` and `Total equity` are plain numbers, `Margin` carries the same text as the table.
`account_margin_open` reaches the web model (`TradeOrder.accountMarginOpen`) but has no column. A never-filled order and a row with no joined order keep the dash cells.
The web schema requires the six keys, so the web must be released with an API that serves them.

## 5. Test plan (TDD)

1. DB: the scratch checks of section 1.5 are the integration test `tests/test_oasus_p3_036_integration.py` (skipped without Postgres) plus the
   `ops/tests/p3_036_trade_orders.sql` smoke, as `p3_035_trade.sql` does for P3_035.
2. Contract: the checker and its test (done, 19 tests).
3. Go: validation table (missing / reversed / too long / bad chart / limit 0 / limit 5001), 503 probe, truncation (`limit+1`), ordering, envelope
   golden against `three-positions.json`; repository test with a fake `pgx` rows or the integration database.
4. Web (vitest): zod parses the three fixtures and rejects a renamed MT5 key; `joinMt5Orders` (AO by `minute_et`, AC by `close_minute_et`, no ledger,
   not filled, orphan, out of scope, inverted record, duplicate 4-tuple, role split of Profit); `mt5-format` (null is a dash, 0 is `0`); CSV header and
   a formula-start comment; a render test of the empty-state text with the switch values; the `MT5 time (server)` header hint and the sr-only text.
5. Gates: `make check && make test`, `make contract`, `node scripts/verify-fixtures.mjs`, then a manual check against the first real filled demo order
   (settles the items listed in 1.5 and 4.3).

## 6. Risks and rejected options

- Showing the broker label as the time column: rejected (it is not UTC and not ET; D-28 keeps ET primary).
- A browser-side idem key: rejected (needs `aq_num`, and would couple the web to the executor's hash).
- Putting MT5 profit into `Broker pips` or KPIs: rejected (different units, different truth; the derived column stays the decided rule D60).
- Polling the endpoint: rejected for now (not a live page); a refresh button is the way until the executor is armed.
- A `/api/v1` path (the task example): rejected, v1 is frozen parity.

## 7. Follow-ups for the lead

Draft decision D61 (for `docs/DECISIONS.md`): `TSP Log shows the real MT5 orders of the demo executor as an additive column group, read from the
read-only v2 route GET /api/v2/trade/orders over oasus_v1.trade_orders (P3_036, prepared not applied). ET stays primary; the broker label is shown only as
'MT5 time (server)' (Europe/Athens, not UTC). The derived Broker order column and Broker pips are untouched; real fills are never summed into them.`

Follow-up (least privilege, separate item): `oasus_ro` holds SELECT on the raw ledger tables `oasus.trade_intent`, `oasus.trade_exec` and
`oasus.trade_control_event` through the grants of P3_035, although the API reads only the two views of P3_036. Decide later whether to revoke those grants from
`oasus_ro` (the views run as their owner and need none); not done in P3_036.

PROGRESS entries to add: contract + fixtures + checker done; P3_036 prepared and scratch verified (not applied); next steps = Go module, web
(section 4), the operator's go to apply P3_036 on the VM, a row in `backend/migrations/oasus/README.md` of the hub repo, then flip `x-status` to implemented.

## 8. Open questions

1. Role split (entry on the AO row, exit and totals on the AC row) versus the whole position on the AO row only?
2. Window cap 365 days and limit 5000: agreed, or the same 31-day cap as candles?
3. Is `trade_switch` in `meta.switch` wanted? Answered in the fix pass: it stays, without the free-text reason (kill, armed, changed_at_et only).
4. Duplicate 4-tuple (same chart, minute, key, different `aq_num`): first match plus a notice (as designed), or refuse to join?
5. Should unmatched ledger rows also be in the CSV?
6. Account currency of Profit / Commission (read at the first real order): show a currency code once it is known?
7. Open positions show no current price or floating profit (the ledger has none); is a later `positions_get` snapshot table wanted?
8. Is a refresh button enough, or should the TSP Log poll while auto execution is armed?
