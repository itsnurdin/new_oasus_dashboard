# Progress

Living status of the migration from `new_main_dashboard` to this repo. Newest log entry first. Phases follow the
migration blueprint (P0-P7); decisions are in [DECISIONS.md](DECISIONS.md).

### 2026-12-24 - D75: TSP Log shows the pips of an iSP inverted (LIVE in v0.1.49 since 05:26 ET)
- An InV close of an iSP window shows the opposite sign in the Pips cell, the totals, the tile, the count line and the CSV; tSP rows are unchanged. Real Zone 3 rows of 21 Dec: aeth 15:18 +4.80 (was -4.80), peth tSP total 3.10 as before. Web only, no API or data change.
- Ladder: biome, tsc, next build ok; vitest 2604 passed / 0 failed / 77 skipped; one review pass (edge cases fixed); e2e updated, runs in CI. Release: together with D74, tag `v0.1.49`.

### 2026-12-24 - D74: Zones 2 and 3 show LIVE and reload themselves (LIVE in v0.1.49 since 05:26 ET)
- API: optional `zone` on both live-status routes, `meta.zone` in the answer; Zone 1 SQL unchanged; no migration (the `*_zone` views exist on the VM and `oasus_ro` reads them; 1-2 ms per query there).
- Web: live strip, live day in the day list and 30 s polling per zone; live days are named by their zone (Zone 3: "23 Dec").
- Ladder: biome, tsc, vitest 2600 passed / 0 failed / 77 skipped, all Go packages, golangci-lint 0 issues, SQL integration test on PostgreSQL 16, contract lint and fixtures PASS. e2e NOT run. Release: API and web together, tag `v0.1.49`.

### 2026-12-23 - D73 (workspace D-56): three 24 h zones in API and web (code complete locally, not committed, not deployed)
- Zone 2 day 23:00 -> 23:00 ET (no dead window), Zone 3 05:00 -> 05:00; new orders only in the execute time of the zone. CONTEXT.md and DECISIONS D73 updated.
- A council review asked for fixes before the release; the release gates and order are in the hub `new_main_crypto/docs/ops/RUNBOOK-D56-ROLLOUT.md`.

## Log

### 2026-12-21 - D72 Zone 2 orders in the API and the TSP Log (implemented, not deployed)
- Operator plan D-55 (hub `docs/trade/ZONE2-AUTO-TRADE-PLAN.md`): the demo executor also trades Zone 2. Contract first: `TradeOrder` gets the last required field `zone` (view `oasus_v1.trade_orders` keeps its 47 columns and gets `zone` as the 48th, written outside this repo by migration P3_042; `chart` is then the base chart), `listTradeOrders` gets the optional `zone` query parameter (absent / empty / `Zone 1` = today's answer; `Zone 2` = Zone 2 only; another name 422 naming `zone`). The `chart` enum of the schema is widened to the six charts (it still said `aeth`, `abtc`).
- Go (`api/internal/modules/trade/orders`): per request the repository asks `pg_attribute` whether the view has the column `zone`. Column absent (API released before P3_042): Zone 1 selects `'Zone 1'::text AS zone` with no filter (the same rows as before) and Zone 2 returns `data []` without reading the view (the switch is still read). Column present: `AND zone = ?` bound. One new synthetic fixture `zone2-open-position.json`; all other fixtures carry `zone: Zone 1`.
- Web: Zone 2 `ordersTraded = true`; `useTradeOrders` gets the zone for a non-default zone only (Zone 1 request byte for byte as before), the query key holds it; `readySource(orders, truncated, zone)` keeps only the orders whose own `zone` is the page zone, so a Zone 1 order never reaches the Zone 2 page and the reverse (neither joined nor in the unmatched notice); join key unchanged (chart, minute, FrA number). A wire row without `zone` is a Zone 1 order. `Not traded in <zone>` stays for a zone the registry does not know (tooltip now names Zone 1 and Zone 2).
- Ladder: gofmt clean, go vet clean, `go test -race -cover ./...` ok on every package (golang:1.27.5 container), integration tests of the orders repository ran against a throwaway PostgreSQL 16 container (zone column probe, legacy read, zone filter): ok; `verify-fixtures` PASS (31 synthetic), `synthetic-fixtures.test.mjs` 22/22, generated types regenerated (`bun run gen:api-types`); web vitest 2576 total / 2499 passed / 0 failed / 77 skipped (before: 2565 / 2488 / 0 / 77); tsc clean; biome clean. Redocly lint (`make contract-lint`) NOT run (needs network for `npx`). e2e NOT run.
- Deploy order: the API and web can ship before P3_042 (Zone 1 unchanged, Zone 2 empty). Apply P3_042, then Zone 2 orders appear without a restart (the column probe is per request). Web must not ship before the API only for Zone 2 (an old API ignores `?zone=`, but the web then filters every order by its own zone, which an old API does not send: it defaults to Zone 1, so Zone 2 shows nothing, never a Zone 1 order).

### 2026-12-21 - v0.1.46 TSP Log joins the ledger position key `FrA1` (fix)

Found live on TD 24 Nov: the connector stores `position_key` as the part of the key before the first dash (`FrA1`, `derive.py`), the TSP Log row link carries `FrA1-nMR`, so no ledger order joined any row (all listed as unmatched). `mt5-orders.ts` now compares both sides by the FrA number (`joinKeyOf`); a regression test covers a ledger row keyed `FrA1`. Web vitest 2488 passed / 0 failed / 77 skipped; biome + tsc clean. Deployed as v0.1.46.

### 2026-12-21 - D71 TSP Log MT5 equity / margin / lot unit from the broker snapshot (implemented, not deployed)
- Operator: the demo executor records the account data per fill; the TSP Log shows it. Contract first: `TradeOrder` gets six required nullable numbers (`lot_unit`, `margin`, `equity`, `margin_pct_equity`, `equity_close`, `account_margin_open`; view columns of migration P3_041, written outside this repo); Go module, five synthetic fixtures (additive), generated types, zod schema, mapper and the three MT5 columns follow it (AO: lot unit, `25.31 (0.51%)`, starting equity; AC: lot unit, dash, end equity). Design: `docs/design/tsp-log-mt5-orders.md` section 4.5.
- Ladder: biome clean, tsc clean, vitest 2487 passed / 0 failed / 77 skipped, go vet + go test -race (golang:1.27.5 container) all packages ok, verify-fixtures PASS. e2e specs not touched and NOT run (dev server needs the env). Not deployed: needs P3_041 applied, the executor recording the snapshot, then API and web released together (the web schema requires the six keys).

### 2026-12-21 - v0.1.44 (D70 TSP Log MT5 columns reshaped, Broker pips out)
- Operator: MT5 group without Ticket / MT5 status / S/L / Swap, plus Lot size unit / Margin / Total equity as dashes (no ledger field yet), Broker pips column removed. Web only. Ladder: biome, tsc, vitest 2476 passed / 0 failed; e2e edited, NOT run (dev server needs env). Known loss: MT5 state texts no longer visible (see D70). Rollback: `scripts/rollback.sh` to v0.1.43.

### 2026-12-21 - v0.1.42 / v0.1.43 DEPLOYED (D69 TSP Log pips FrA only + type bullet)
- Operator (before a presentation): xPip records (AQH, vGVA, pink / Blue VA2, ...) show a dash for pips and are not in Total pips; only FrA counts; the Status column gets a bullet `FrA` / `xPip`. Web only, no data change (the view model is computed from the stored records). Tags `v0.1.42` (pips) and `v0.1.43` (bullets read from the chart-minute records, status title verbatim), deployed on the VM, previous v0.1.41.
- Ladder: biome, tsc, vitest 2476 passed / 0 failed (77 skipped), new tests `tsp-fra-only-pips`, `tsp-record-type`; e2e tsp-log spec NOT run (dev server needs the env, exit at env validation). Live check in Chrome: aeth 20-21 Dec shows 7 FrA and 2 xPip bullets, FrA -3.80 counted, xPip rows dash.
- Rollback: `scripts/rollback.sh` to v0.1.41.

### 2026-12-20 (night) - v0.1.41 DEPLOYED (D68 no MT5 notes) + Dec backfill complete
- Operator: 'cek masih ada note comment' (smoke-order warning on 17-18 Dec, 'none in this range' note on 16-17 Dec) and 'backfill semua ... zone 1 ataupun zone 2'. D68: smoke orders are test orders (never in the unmatched warning); the empty-range and Zone 2 not-traded notices are removed; the real warnings stay. Tag `v0.1.41` = `15ae988`, web CI green, `deploy.sh` ok on the VM (previous v0.1.40). Ladder: biome, tsc, vitest 2439 passed, e2e tsp-log 25 passed, fixtures verify PASS.
- Live check in the operator's Chrome: 17-18 Dec, 16-17 Dec and 7-16 Dec: no notice, 0 console errors, no page overflow. 16-17 and 17-18 Dec show 0 rows because their runs hold only eGVA tSP (no non-eGVA tSP / iSP window), by the TSP Log rule.
- Data: ledger now holds every Dec TD 12-01..12-19 as one complete v0.1.6 run; Zone 2 Dec empty (fence closed). Details: hub `Progress/13-*.md`.

### 2026-12-20 - v0.1.40 DEPLOYED (D66 Side/Broker order wording + D67 no test orders, no sideways scroll)
- Operator "deploy NOW". Tag `v0.1.40` = `147d15f` (code of `2fae158`, CI web check / image / e2e green; the commits above it are docs). Read-only audit before the start (3 lenses + a skeptic per finding, 10 agents): ledger, web diff and preflight all clean; load 0.77, 10 GB free, `crypto_live` healthy, Sunday 09:40 ET outside the forex session. `deploy.sh v0.1.40` on the VM (nohup nice ionice, started 14:41 UTC): `oasus-api` / `oasus-web` / `oasus-edge` `v0.1.40` healthy, `.release-current` v0.1.40, `.release-previous` v0.1.39. The build tail peaked at load 3.9 after the images were built; no abort. No DB change, no migration, API unchanged.
- Proof (live, signed in with headless Chromium, read-only): `/tsp-log` 19-20 Dec and 16-17 Dec: 0 `mt5-notice-fixtures`, no unmatched warning, 0 console errors or warnings, 0 failed requests, 0 cells clipped without ellipsis, 35 column headers, 32 rows on 16-17 Dec; after the table is scrolled to its right end the document overflow is 0, `scrollX` 0 and the top bar stays at x = 0. Single Story pbtc 29-30 Nov in Zone 2 and Zone 1: 0 engine values (`GTA MR..-SVA..`, `emptySVA`, `cMCEhit`). `smoke.sh` PASS (authenticated checks skipped by the script, RESULT PARTIAL). Chrome extension tools were not available in the session, so Playwright Chromium was used instead.
- Rollback: `scripts/rollback.sh` to v0.1.39 (images cached on the VM).

### 2026-12-20 - TSP Log: no test-order notice, no sideways page scroll (D67)
- Operator (Image #99 / #100): the 15 `watch-fixture` orders are test results and must not show; the page must not shift when the table is scrolled to its right end.
- D67: the notice `mt5-notice-fixtures` and its table are removed (`fixtures` stays split off in the join, so the unmatched warning stays quiet for them). Unit test replaced by one that proves nothing of a fixture order renders.
- Sideways scroll: measured with Playwright (document 1422 px wider than the viewport). Cause: the `sr-only` (position absolute) spans inside the table cells escaped the `overflow-x-auto` section because it was not a containing block, so they widened the document. Fix: `relative` on the page-mode section of `components/virtual-table`. New e2e `scrolling the table to its right end leaves the page frozen` (RED before, GREEN after).
- Checks: biome, tsc, vitest 2441 passed / 77 skipped, fixtures verify PASS, e2e tsp-log + chart 35 passed. Commit `2fae158`.

### 2026-12-20 - TSP Log wording: Side names the action, Broker order names order and position (D66)
- Operator item 5 (peth 17 Dec, Zone 1 iSP): the rows `06:01 Buy -> Open SELL (short)`, `06:02 Short -> Open BUY`, `06:02 Buy -> Close BUY`, `06:06 Short -> Close SELL` looked as if the short opened at 06:01 closed only at 06:06. Investigation: times, pairing and the executor are correct (FrA1 06:01-06:02, FrA2 06:02-06:06); only the wording was ambiguous. No value, sst, B, C or executor change.
- Side (read) now reads `Open Buy` / `Close Buy` / `Open Short` / `Close Short` (new row field `sideAction`; `sideRead` unchanged). Broker order reads `Open SHORT (SELL)`, `Open LONG (BUY)`, `Close SHORT (BUY)`, `Close LONG (SELL)` in tSP and iSP; `No order (...)` and `?` unchanged. Tooltip, CSV, CONTEXT, tests follow. Pair hint (open time on the Close row) skipped on purpose.
- Hardening: the Broker order close direction is now taken from the ticket of the AO that opened it (`ticketSide`), as the executor does, not from the AC row's own read side; the second order pass runs whenever a side is known. New tests `tsp-action-wording.test.ts` (RED first, then GREEN); the old expected strings in `inversion`, `tsp-log-isp` and `tsp-table` tests were changed deliberately.
- Local commit only: NOT deployed, no tag (next web release carries it). The orders of the executor are untouched.

### 2026-12-20 - v0.1.39 DEPLOYED (D64 six-chart order join + D65 test-order notice)
- Operator "go tag dan deploy now". Tag `v0.1.39` = `5d78c3f` (CI web green; contract and api ran green on `41987ba`, no Go change since). `deploy.sh v0.1.39` on the VM, started 21:16 ET (load 0.4, 10 GB free, `crypto_live` / `oasus-live` healthy; the build peaked at load 5.3 and ended at 1.1): `oasus-api` / `oasus-web` / `oasus-edge` `v0.1.39` healthy, `.release-current` v0.1.39, `.release-previous` v0.1.38. No DB change, no migration. The Turbopack warning about `process.exit` in the env module is old and not from this release.
- Proof (read-only): `smoke.sh` without a tty = PASS for web health 200, `/api/sst/zones` 401 without a session, `/` redirects to `/login`, upstream 200, api `/ready`; authenticated checks SKIPPED (no password, RESULT PARTIAL, exit 2). The API container GET `/api/v2/trade/orders?from=2026-12-19&to=2026-12-19` returns 15 orders (fxeth, fxbtc, peth, pbtc, abtc, 3 each, all `demo`, `closed`, keys `FrA90539`..`FrA90580`), switch kill false / armed true. The running web bundle holds `mt5-notice-fixtures` and the unchanged `match no TSP Log row` warning text. The six `oasus-trade-watch` units were not touched: active, armed, restarts 0, killed 0, alerts 0.
- Not checked: the TSP Log page in a browser (the edge needs a sign-in). Operator: open TSP Log for 19 Dec; expect the info notice with 15 test orders instead of the orphan warning, and the MT5 columns filled for orders of the six charts from now on.
- Still open: the Chart server prefetch 404 (see v0.1.38); the credentials rotation.
- Rollback: `scripts/rollback.sh` to v0.1.38.

### 2026-12-20 - TSP Log lists the test orders of the hardcoded-ingest check apart (D65)
- Operator saw `15 MT5 orders of this range match no TSP Log row` (fxeth, fxbtc, peth, pbtc, abtc, 3 each, keys `FrA90539`..`FrA90580`, 19 Dec) and asked to show the test results in the web. Cause: the hub `watch-fixture` check sends real demo orders without a Set Story row.
- `joinMt5Orders` returns `fixtures` next to `unmatched` (exact key `^FrA9\d{4}$`, the hub rule); the page shows an info notice with a detail table of those orders and keeps the warning for every other unclaimed order. The TSP Log table rows and the claim logic are unchanged.
- Checks: biome, tsc, vitest 2430 passed / 77 skipped (new join, key, mode and notice tests; a review round fixed the mode rule, the inner scroll and the trading day column), fixtures verify PASS. Deployed in v0.1.39 (see above).

### 2026-12-19 - TSP Log shows the orders of all six charts (D64)
- Operator: every Zone 1 detection of all six charts executes as a demo order at amarkets (hub D-52). `DEMO_CHARTS` of the TSP Log MT5 join is now the six charts; the tooltip and the contract text say so. An unknown chart id still shows `Not in demo scope`.
- Contract text only (`chart` query description of `GET /api/v2/trade/orders`); types regenerate identical to the committed file; no route or schema change.
- Checks: biome, tsc, vitest 2423 passed / 77 skipped, new per-chart join tests (6), fixtures verify PASS, Go tests `./...` in the golang container green.

### 2026-12-19 - v0.1.38 DEPLOYED (global Zone dropdown, Zone 2 on every page)
- Operator pushed tag `v0.1.38` = `a3cdcb6` (CI api / web / contract green; the first push 76b450d had one testifylint failure, fixed in a3cdcb6). `deploy.sh v0.1.38` on the VM: EXIT=0, `oasus-api` / `oasus-web` / `oasus-edge` `v0.1.38` healthy, `.release-current` v0.1.38, `.release-previous` v0.1.37. No DB change, no migration.
- Read-only proof (GET against the API container): `/sst/zones` = Zone 1 3199 + Zone 2 1824. `grouped` zone-less = Zone 1 (16 Sep 26 = 26, 14 Oct 22 = 22, 18 Nov 49 = 49); Zone 2 = 10 / 14 / 33 (the 36 = 26 + 10 leak of a zone-less call is closed). `/sst/dates`: zone-less 114 = Zone 1 114, Zone 2 90, unknown Zone 9 = 1 (the legacy zone '' row, as the contract says). Pipeline `peth` / `fxbtc` with `zone=Zone 2` differs from Zone 1 in content (action, route, AQnum, MC_id), zone-less = Zone 1 (same hash). Candles tf=240 14 Oct: Zone 2 = 5 buckets 23/03/07/11/15 with `meta.zone`, Zone 1 = 6 buckets from 17:00 without `meta.zone`, Zone 9 = 422.
- Connector: `oasus.sst_v2` has Zone 1 (3199) + the legacy row only, 0 Zone 2 rows; `oasus-trade-watch` active, armed, 0 warnings, cycling with `events=0`. The view fingerprint moved only by Zone 1 live growth (sst_v2 3195 -> 3200, pipeline_live_row 7308 -> 7329 since the earlier baseline).
- Not checked: the pages in a browser (the edge needs a sign-in; the operator should open `?zone=Zone 2` on Set Story, Winners, Single Story, TSP Log and Chart).
- Known pre-existing issue, not from this release: the server prefetch of the Chart page calls `/api/v1/v2/pairs/{chart}/candles` (the `axiosServer` base URL is the v1 root and `routes.api.pairs.candles` starts with `/v2`), so it answers 404; it is swallowed and the client fetches `/api/v2/...` fine (one 404 seen in the API log at the first Chart load). Fix = map the `/v2` path with `upstreamUrl` in the server prefetch.
- Rollback: `scripts/rollback.sh` to v0.1.37.

### 2026-12-19 - Global Zone dropdown for all pages + Zone 2 API params (D63, committed, NOT deployed)
- Operator request: one zone dropdown in the top bar (left of the More menu) instead of per-page buttons, ready for Zone 8, applying to Set Story, Winners, Single Story, TSP Log and Chart.
- Found before building: since `serve_sst` is on, a zone-less `/api/v1/sst/grouped` returned every zone (16 Sep: 36 records = Zone 1 26 + Zone 2 10). The v0.1.37 pages always send a zone, so no page showed it; the Go change M1 (zone-less = Zone 1 plus legacy '') closes it for every caller.
- Web: `lib/nuqs/zone-params.ts`, `hooks/use-active-zone.ts`, top-bar `ZoneSelect` (kit Select, `Dataset zone`, data-driven, 8 zones tested), `lib/trading-day.ts` zone table with a `configured` flag (unconfigured zone = visible notice, never Zone 1 windows), zone-aware grey rule / `pipelineTag` / time axis / data gaps, `ZoneContextNote` (old `ZoneOneNote` removed), zone on nav links and the `/pipeline` redirect, hidden on Setting / Crypto Test / Status. Zone 1 URLs, keys and requests unchanged (zone sent only when non-default).
- Pages: Set Story and Winners (tabs removed), Single Story and TSP Log (Zone 2 now served, owner-day join on for Zone 2; TSP Log MT5 order columns say `Not traded in <zone>` and never call the orders API), Chart (zone in sst / pipeline / candles requests, tf=240 buckets 23/03/07/11/15 in Zone 2).
- Go API (contract-first, additive): M1 zone-less = Zone 1 plus legacy ''; M3 `zone` on `/sst/dates`; M4 `zone` on `/pipeline/all` and `/{pair}` (released + live zone views, relation names from an allow-list); M5 `zone` on candles (window and bucket origin by zone, `meta.zone` for a non-default zone, unconfigured zone = 422). 6 synthetic fixtures + a zone-aware checker (22 checker tests).
- Checks run: web biome clean, tsc clean, vitest 161 files / 2417 passed / 77 skipped (9 files skipped as before); Go in docker `golang:1.27.5-trixie` gofmt clean, vet clean, `go test -race ./...` 36 packages ok; `verify-fixtures` PASS (165/165, snapshot counts unchanged). Zone 2 SQL shapes checked read-only on the VM (`oasus.pipeline_v1_row_zone`: header / cells arrays, `oasus_ro` grants true; peth 14 Oct Zone 2 = 46 rows 00:19-07:40, 101 cells each).
- Review: 5-lens council, 25 raw findings, 13 upheld and fixed (desk and owner-pointer links lacked the zone, Winners skeleton on an empty zone, TSP Log empty state, head text, touch target, dead `ZoneOneNote`, recased zone name, default zone flagged unknown, `/dates` wording, candles `from` text, dead-window marker range bypass, chart bar origin without zone), 12 refuted.
- Not done: no browser run (layout of the dropdown on narrow screens and the Zone 2 Chart canvas are covered by happy-dom tests only); no integration test of the new pipeline zone SQL against Postgres; the sibling fixture `peth__tf15__window-too-long.json` detail text may drift from the Go text (not touched). Zone 3..8 need a row in the `ZONE_TABLE` of `lib/trading-day.ts` before their pages show windows.
- Side effect to know: one agent ran `docker builder prune` on the local Docker (16.4 GB regenerable build cache, no images or volumes) and created two Go cache volumes (`oasus-a2-gomod`, `oasus-a2-gobuild`).
- Deploy: needs the operator's tag (next `v0.1.38`), then `deploy.sh v0.1.38`; rollback = `scripts/rollback.sh` to v0.1.37.

### 2026-12-19 - v0.1.37 DEPLOYED + Zone 2 static serving ON (Set Story Zone 2 button live)
- Operator pushed tag `v0.1.37` = `a03947a` (code of `4724af8`, CI api / web / contract green). `deploy.sh v0.1.37` on the VM: EXIT=0, `oasus-api` / `oasus-web` / `oasus-edge` `v0.1.37` healthy, `.release-current` v0.1.37, `.release-previous` v0.1.36; load 0.8 before, 2.7 right after the build; `crypto_live`, `oasus-live` v0.1.5 and `oasus-trade-watch` unaffected. `smoke.sh`: PASS web health, `/api/sst/zones` 401, `/` 307 to `/login`, upstream 200, api healthy; authenticated checks SKIP (no tty password), RESULT PARTIAL.
- Data (new_main_dashboard migrations 111-113 + ledger runs 90 / 92, published on `v1_z2` / `api_v1_z2`) and fence `zone_control` Zone 2: `write_enabled = false`, `serve_sst = true`, `serve_pipeline = true` (`live_zone_control.sql`, reason `Zone_2_static_Sept_Nov_serving_on_operator_go_2026_12_19`; the live Zone 2 worker is NOT deployed, so no live write).
- Read-only proof after opening: `/api/v1/sst/zones` = Zone 1 3194 + Zone 2 1824; `grouped` Zone 2 16 Sep = 10 records = the DB window 15 Sep 23:00 .. 16 Sep 17:00 (1 + 9), 14 Oct 14, 18 Nov 33; Zone 1 counts equal the legacy viewer on 16 Sep / 14 Oct / 18 Nov (26 / 22 / 49). The trade connector views `oasus.sst_v2` and `oasus_v1.pipeline_live_row` are byte-identical before and after (3195 rows md5 e51d3900..., 7308 rows md5 c65cda55...), zones `,Zone 1` only; `oasus-trade-watch` kept cycling (`mode=armed`, 0 warnings).
- Single Story page stays Zone 1 only by design (its rows are the Zone 1 stream); the Zone 2 pipeline rows are in the ledger (run 92) with no web page yet.
- Rollback: `scripts/rollback.sh` to v0.1.36; close the fence with `live_zone_control.sql -v write_enabled=false -v serve_sst=false -v serve_pipeline=false -v apply=yes`.

### 2026-12-19 - Zone 2 in the Set Story: web + API text (D62, uncommitted, NOT deployed)
- Scope: the `new_oasus_dashboard` slice of Zone 2 (Option B). No release tag, no deploy, no VM access, no data change, no fixture change.
- `lib/trading-day.ts`: `ZONE_RANGES` (frozen `ZoneSpec`), optional zone on `zoneOf` / `windowOf` / `isInTradingDay`, `zoneWindowText`, `zoneRangesText`; defaults keep every Zone 1 call site and test unchanged.
- Set Story: the active zone reaches the detection-zone fallback, the KPI split, the minute zone, the heading, the toolbar titles and the basis card; Zone 2 has no owner-day join (`NO_OWNER_JOIN_NOTICE`), no live strip, no live day block and no per-day clock-window polling (the zone-independent live-status query still polls every 30 s). Zone tab still data-driven (aria-label `Dataset zone`).
- Single Story, TSP Log, Chart: pinned to Zone 1 (never the first listed zone) with a visible note (`ZoneOneNote`). The right-hand `DeskPanel` follows `?zone=` only on `/set-story`, other pages pin Zone 1 (test `app/desk-panel-zone`).
- Intended Zone 1 UI text changes (data identical): `Zone` -> `Detection zone` (toolbar label), tab aria-label `Dataset zone`, day picker heading `Trading days (ET)`, filter status `detection zone Prezone`, Set Story description, Setting basis card. No Playwright locator reads them.
- Dead window: the legacy empty-zone row (id 55) still comes with a Zone 2 filter (v1 clause) and has no detection zone when its clock is 17:00-22:59 (test in `set-story/zone2`).
- Contract text only: parameter `Zone` and `SstRow.zone`; `bun run gen:api-types` regenerated `web/src/types/generated/oasus-api.ts` (6 description lines). dto tags edited to the same wording.
- Tests added first (RED, then GREEN): web `trading-day-zone2`, `set-story/zone2`, `zone-tabs`, `toolbar-zone`, `app/zone-set-story`, `app/zone-one-pages`, `services/sst/owner-days-zone2`, mappers + hydration-parity Zone 2 cases; Go `handler|service|repository/zone2_test.go`.
- Gates run (Mac, no Docker): `biome check ./src ./tests` clean; `tsc --noEmit` clean; vitest 143 files passed, 2187 tests passed, 77 skipped (9 files skipped: real-data inputs absent); `node scripts/verify-fixtures.mjs` RESULT PASS (165/165, snapshot counts unchanged); Go 1.27.5 (toolchain in a scratch folder): `gofmt -l` empty, `go vet`, `go test -race -cover ./...` 384 passed in 60 packages, golangci-lint v2.15.0 on `internal/modules/setstory/...` 0 issues; Redocly 1.34.3 lint valid (12 warnings, no error; HEAD `contracts/openapi.yaml` with the same config also gives 12 warnings, so no new warning) Playwright `bunx playwright test` (own port, BFF stubbed from `contracts/fixtures/v1`): 83 passed (the first run failed one TSP Log test because the Zone 1 note added a row of height to the windowed table; the note now shares the legend row). Not run: Zone 2 e2e specs (the stubs serve Zone 1 only), Docker tests, `make contract` git-diff step (no commit), the full golangci-lint run.
- Open: operator confirms the named defaults of D62 (owner join off, live off for Zone 2); e2e specs and golden fixtures for Zone 2 need real Zone 2 rows from the VM (capture is GET only, R16); `verify-fixtures.mjs` and `capture-fixtures.mjs` stay Zone 1 until then.

### 2026-12-18 - v0.1.36 DEPLOYED (scanner fixes: Go 1.27.5, x/net, quic-go, apk upgrade)
- Operator pushed tag `v0.1.36` = commit `31a0c88` (CI green: api all jobs, web green at `87c77b1`, web unchanged since). `deploy.sh v0.1.36` on the VM: EXIT=0, `oasus-api` / `oasus-web` / `oasus-edge` `v0.1.36` healthy, `.release-current` v0.1.36, `.release-previous` v0.1.35.
- `smoke.sh`: PASS web health 200, `/api/sst/zones` 401, `/` redirects to `/login` (307), upstream crypto/newyork 200, api `/ready` healthy; authenticated checks SKIP (no tty password), RESULT PARTIAL.
- No data change, no migration. The `oasus-trade-watch` connector (armed on the demo account) stayed active, `mode=armed`, 0 warnings after the deploy.
- Rollback: `scripts/rollback.sh` back to v0.1.35.

### 2026-12-18 - CI scanners fixed (govulncheck + Trivy)
- Cause (red since 2026-12-13): `govulncheck` found 10 vulnerabilities (Go 1.27.4 stdlib: GO-2026-7038/7049/7051/7052; `golang.org/x/net` v0.58.0: GO-2026-6603/6610/6611/6612/6617 + 7051/7052; `quic-go` v0.59.0: GO-2026-5676). Trivy found 10 HIGH in the `oasus-web` runner image (busybox 1.37.0-r31 CVE-2026-140044 / CVE-2026-38754, openssl 3.5.9-r0 CVE-2026-107494 / CVE-2026-124709).
- Go: the `go` directive (setup-go reads it, not the `toolchain` line; the first push still ran 1.27.4 in CI) and build image 1.27.4 -> 1.27.5 (`api/go.mod`, `api/docker/Dockerfile` digest pinned, both Makefiles, README, rules); `x/net` v0.64.0, `quic-go` v0.59.1; `go mod tidy` also moved `x/crypto` v0.60.0, `x/sys` v0.50.0, `x/text` v0.44.0, `x/sync` v0.25.0. Checked in `golang:1.27.5-trixie`: gofmt empty, `go mod verify`, build, vet, golangci-lint v2.15.0 0 issues, `go test -race` 34 packages ok, govulncheck v1.8.0 "No vulnerabilities found".
- Web: `apk upgrade --no-cache` in the runner stage of `web/docker/Dockerfile` (amd64 simulation: busybox r35, openssl 3.5.10; every Trivy finding is fixed upstream). No `.trivyignore` entry. hadolint v2.15.1 (CI pin) passes on both Dockerfiles.
- Released in v0.1.36 (see the entry above).

### 2026-12-18 - D61 DEPLOYED: P3_036 applied + web/api v0.1.35
- `P3_036` dry-run (ROLLBACK) then applied on the VM (sha 6776c2664844; views `oasus_v1.trade_orders` and `trade_switch`, 0 rows, `oasus_ro` SELECT only, ledger row `applied`).
- Operator pushed tag `v0.1.35` = commit `a1bbf54`; `deploy.sh v0.1.35` EXIT=0 (previous v0.1.34): `oasus-web` / `oasus-api` / `oasus-edge` `v0.1.35` healthy, `.release-current` v0.1.35, `.release-previous` v0.1.34, `crypto_live` healthy, 0 restarts, load 3.2 right after the build.
- Smoke: `RESULT PARTIAL` (authenticated checks skipped: no tty for the password); `GET /api/v2/trade/orders` without a session = 401. Open: the TSP Log MT5 columns and the empty state read after login (operator).
- CI of `a1bbf54`: tests green; `govulncheck` (x/net v0.58.0, Go 1.27.4) and Trivy (busybox in the base image) red, as for v0.1.33 / v0.1.34; follow-up item, not part of this release.
- Rollback: `scripts/rollback.sh` (back to v0.1.34); `P3_036_trade_orders_v1_view.rollback.sql` drops only the two views.

### 2026-12-17 - TSP Log: real MT5 orders (D61), built and verified locally, NOT deployed
- New read-only route `GET /api/v2/trade/orders` (Go module `trade/orders`, reads only `oasus_v1.trade_orders` + `trade_switch`), contract + 8 synthetic fixtures, web column group in the TSP Log (MT5 status, symbol, ticket, fill time ET, MT5 time (server), type, volume, price, S/L, T/P, close price, swap, commission, profit, comment), CSV columns, empty state (the ledger is empty and auto execution is off).
- Three adversarial review rounds; fixed: truncated list read as 'No MT5 order', one order double counted on several rows (carrier re-assigned after filters/sort/grouping), open positions showing profit 0, terminal closes, extra close intents (`close_attempts`), collation-dependent order (`COLLATE "C"`), Athens offset check per date, free-text switch reason removed.
- Gates: web biome + tsc clean, vitest 2084 passed / 77 skipped, Playwright tsp-log 24 passed (axe incl.); fixtures PASS (165 v1 + 24 synthetic); Go (container) vet, race tests, golangci-lint 0 issues; migrations repo scratch PostgreSQL 18: p3_031/032/035/036 integration passed.
- Open: apply of `P3_036` on the VM and the web deploy need the operator's go (R16); the first real filled order read through the view confirms the pairing assumptions of the design (sections 1.5 and 4.3).

## Phase table (status 2026-11-27)

| Phase | Deliverables | Exit gate | Status |
|---|---|---|---|
| **P0 Baseline and safety** | Repo created and pushed; golden fixtures captured read-only; VM drift documented; read-only facts (`\d sst`, `SELECT version()`, `docker network ls`); decisions D1-D16; hub registration | Fixtures committed with SHA256 manifest; drift documented; decisions recorded | DONE 2026-11-27: fixtures re-captured as a dated snapshot (Sept 889, `INDEX.json.snapshot`); VM facts and drift in `reports/2026-11-27-p0-vm-facts.md` (repo is a superset of the VM build; the old stack is not reconciled, it retires at P6); decisions: D1-D6, D8, D10, D11, D14, D16-D18 decided, D13 deferred, D7, D9, D12, D15 PROPOSED; repo registered as the sixth required workspace repo, mirror in sync |
| **P1 Contract + design system** | `contracts/openapi.yaml` (v1 exact + v2 planned); `web/` scaffold; tokens; shell; token components + tests; CI | CI green; contrast test passes; fixtures validate; user approves screenshots (light and dark) | IN PROGRESS: contract valid (Redocly); `web/` and `api/` scaffolded and green locally; open: first GitHub CI run, web cleanups (types/schemas folders, `nuqs/server` loaders, `vitest.config.mts`, Geom fallback metrics), user screenshot approval |
| **P2 Set Story on the new FE** | BFF to FastAPI; sst services; `/set-story` with sub-rows, day context, zone tabs, toolbar; error mapping; e2e over all Sept days | Rendered sub-rows per day/chart = fixture counts (sum = INDEX.json `snapshot.sstSeptTotal`); fxeth 7-8 Sep 02:55 shows 3 statuses; axe clean | CODE IN REPO (`/set-story`, BFF, sst services; Playwright over fixtures green); exit gate UNVERIFIED: no run over all Sept days, no user validation |
| **P3 Remaining pages** | `/tsp-log/[chart]`, `/crypto-test`, `/single-story` (was `/pipeline`), winners per D8, auth per D6 | Parity checklist ticked; pipeline Sept total = live total (`snapshot.pipelineSeptTotal`) | CODE IN REPO (`/tsp-log/[chart]`, `/crypto-test`, `/single-story` (was `/pipeline`), auth per D6 fail-closed; winners hidden per D8); exit gate UNVERIFIED: parity checklist not ticked, no live total check |
| **P4 Parallel run on the VM** | compose project `oasus-v2`, `web` on :3001 joined to the old stack network; user-run deploy | User validates Sept day by day; 1 week without issues | NOT STARTED (deploy files prepared) |
| **P5 Go API** | modules sst, pairs, quotes, pipeline; problem+json; /health /ready; parity harness; flip env | Parity diff 0; latency baseline met; scans clean; 1 week on Go | NOT STARTED (scaffold in progress) |
| **P6 Cutover** | `web` takes :3000; stop old frontend/backend (images kept 30 days); hub SSOT update | :3000 serves v2; smoke green; SSOT synced | NOT STARTED |
| **P7 Hardening (user-run)** | DB password rotation, SELECT-only role, firewall :6544/:5050/:8000, optional SSE, retire Redis | Security checklist done; DASH-INC-001 closed | DEFERRED to the last session (D13) |

## Log

### 2026-12-15 (D60): TSP Log orders, operator decisions D-51 E1-E12 (web only, LOCAL change, NOT committed by the lane, NOT deployed, no release tag, no data change, no VM write)
- Scope: only a Set Story `FrA<n>-<cMR|nMR> AO` / `AC` record is an order (ledger per chart and position key); a per-chart eGVA state replaces the chart-minute join; `#shadowVoid` never opens an order (its AC still closes); only `#dePrio #iSP` / `dePrio #n iSP-cC` closes an iSP window; an InV AO outside an iSP window or after the dePrio row is no order; a non-order row shows a dash; every unconfirmed-rule label is removed (header `Broker order`).
- Files: `_lib/tsp-windows.ts` (header = the window semantic the Python port mirrors; `isIspDePrio`, `isShadowVoid`), `_lib/broker-orders.ts` (new), `_lib/row-orders.ts` (new), `_lib/inversion.ts`, `_lib/tsp-log-view.ts` + `_lib/tsp-log-totals.ts` (split: the view was 863 lines), `_lib/csv.ts`, `_components/tsp-table.tsx`, `tsp-kpis.tsx`, `client.tsx`, `src/lib/pipeline-columns.ts`; tests `broker-orders.test.ts`, `tsp-orders-real-days.test.ts`, `tsp-parity-golden.test.ts` (+ `fixtures/parity-golden.json`, `real-sst-2026-12-15-pbtc-isp.json`, `real-shadowvoid-ao-rows.json`), `tsp-windows.test.ts`, `tsp-log-isp.test.ts`, `tsp-table.test.tsx`, `tsp-kpis.test.tsx`, e2e `tsp-log.spec.ts`.
- Real-data consequence for the operator: real 5 Sep 2026 fxbtc holds `eGVA #tSP-3` at 02:11 with no dePrio before its iSP window 10:57-11:30, so by E5 the chart does not trade in that window (three `No order (eGVA holder)`, no Broker pips); the e2e oracle `11.50` is replaced.
- Review round 2 (F1-F3, F6, F7, D60): an AO read as FSA opens no ticket (its AC finds none; an AC read as FSA still closes a real ticket); an effective AC after the window end is listed as a close-only row of its window; an InV AO after the closer record of an iSP window is an anomaly in any later minute; a plain FrA AO outside every window is `No order (outside window)`; the dash cells have screen-reader text; a non-order record with `#shadowVoid` shows the dash. Golden `parity-golden.json` regenerated (new reason `outside-window`, a second `inv-after-dePrio`).
- Ladder numbers: see the lane report (biome, tsc, vitest, playwright tsp-log).

### 2026-12-15 (review round): TSP Log iSP review defects R1-R6 fixed (D59; web only, second LOCAL commit, NOT pushed, NOT deployed)
- R4 (important): the tSP windows are again computed by the v0.1.32 machine alone; the iSP windows are laid around them (an iSP window ends the minute before a tSP window opens, `closedBy: 'tSP'`). Regression tests: a verbatim copy of the v0.1.32 machine against the new tSP windows on the 2 recorded real days, every real sst-list day of the contract fixtures and 400 random sequences; plus a no-overlap fuzz.
- R1 (important): an InV record of an iSP window with no pipeline row in its minute is listed (`?`) and counted as not joined even without pips. On the real 24 Nov fxeth fixture the two InV AO records (05:21, 05:22) are now listed when the B rows are absent.
- R2 (important): the fallback join only takes an order row with no story label of its own; a normal labelled entry is never inverted (unjoined, as read).
- R3 (important): `eGVA #tSP-N` minute: order rows not joined to an InV record show `No order (eGVA holder)`, its pips are not Broker pips (the chart-minute join was replaced by the per-chart eGVA state in D60 E5).
- R5 (nit): a shadow row is never `inverted` (no note, no count).
- R6 (process, admitted): the first commit wrote its tests before the code but did not run them first, and its later RED check restored only 3 lib files, so its `45 failed` count is not a clean RED baseline. This round did a real RED run first: 9 new or changed tests failed before the code change (windows: 3 + 1, view: 5), 243 passed after.
- Operator decisions applied: D-50 eGVA holder never trades (R3); shadow FSA never an order (R5); unknown side shows `?` (R1, R2); inversion = broker order opposite of the read for InV opening rows, the close closes the opened ticket (unchanged). NOT applied (open point 12): 'eGVA never dePrios' on the window closers, to keep tSP identical to v0.1.32.

### 2026-12-15: TSP Log iSP windows, side as read and Broker order (D59; web only, local commit, NOT pushed, NOT deployed, no release tag)
- Scope: operator request 2026-12-15 (quoted in D59). `/tsp-log` gets a second window kind, `iSP` (from a `#iSP` record to its iSP dePrio, `#dePrio #iSP` (a plain `#dePrio` closes the tSP window only, D60 E6), else day end), beside the tSP windows. New columns Kind, Side (read), Broker order (header, tooltip and docs; the rule was decided in D60), Broker pips; Kind filter (URL `windowKind`); iSP windows KPI tile; CSV columns; separate `Total pips (iSP)` rows. The tSP rows, keys and totals are unchanged.
- Rule (operator note, decided in D60): no inversion in tSP; an `InV` record inside an iSP window is sent to the broker as the opposite of the side read, and its close closes that ticket. The side comes only from the pipeline row (EntryType / ExitType prefix BA / SA / FSA) joined by the StoryChar label, else the unique non-FSA entry / exit of the chart-minute; unjoinable = `?`, never a guess; FSA = no order.
- Files: `web/src/app/(dashboard)/tsp-log/_lib/tsp-windows.ts` (`windowsOf`, kinds, anomalies), `inversion.ts` (new), `tsp-log-view.ts`, `csv.ts`, `_components/tsp-table.tsx`, `tsp-kpis.tsx`, `tsp-toolbar.tsx`, `client.tsx`, `search-params.ts`; `web/src/lib/pipeline-columns.ts`; shared `column-strip` and `virtual-table` (optional header tooltip); tests `inversion.test.ts`, `tsp-log-isp.test.ts` (new), `tsp-windows.test.ts`, `tsp-real-days.test.ts`, `tsp-table.test.tsx`, `tsp-kpis.test.tsx`, `tsp-log-view.test.ts`, `pipeline-columns.test.ts`, fixture `real-pipeline-fxeth-2026-11-24.json` (trimmed B rows, no secrets), `e2e/tsp-log.spec.ts`; `docs/DECISIONS.md` D59, `CONTEXT.md`.
- Real data: 24 Nov 2026 fxeth iSP 05:06-05:23 (pipeline rows from the local B CSV, read-only), 28 Sep 2026 aeth (dePrio at FrA1 AC, InV FrA2 AO after it in the minute), 5 Sep 2026 fxbtc (e2e oracle). The iSP `expectedWindows` entry of the 24 Nov fixture is hand-derived, not from an SQL query (not from an SQL query).
- Ladder: `bunx biome check ./src ./tests`, `bunx tsc --noEmit`, `bunx vitest run`, `playwright test tests/e2e/tsp-log.spec.ts` (alt. ports via `E2E_PORT` because another app can hold :3000 locally), `smoke.spec.ts`, `single-story.spec.ts`: see the commit message for the counts.
- Open points: all twelve of D59 are answered in D60. No order is sent by this view; a broker bridge needs its own design and a demo-account test (amarkets demo only), run by the operator.

### 2026-12-14: v0.1.32 prepared: TSP Log shows non-eGVA tSP windows only, with Status, Pips and Total pips rows (D58; web only, local change, NOT committed, NOT deployed, no release tag)
- DEPLOYED 2026-12-14 ~17:35 UTC (operator pushed tag `v0.1.32` = commit `b91159f`, which also carries v0.1.31): `deploy.sh v0.1.32` EXIT=0, `oasus-web` / `oasus-api` / `oasus-edge` `v0.1.32` healthy, `.release-current` v0.1.32, `.release-previous` v0.1.30; smoke local PARTIAL (authenticated checks skipped, no tty password), edge smoke PASS (health 200, sst/zones 401, HSTS, edge healthy); oasus-live worker and crypto_live untouched and healthy. Rollback: `scripts/rollback.sh` to v0.1.30. UNVERIFIED: the authenticated pages (TSP Log windows / Total pips row, Single Story status header) on real data: needs a logged-in look by the operator.

- Scope: operator request 2026-12-14 (quoted in D58). `/tsp-log` lists only the transaction rows inside a non-eGVA tSP window (`#tSP-N` holder until `#dePrio`, inclusive; no dePrio = open at day end, 17:00 ET), adds Status and Pips columns after Time, drops CrossNum, and ends every trading day with one bold `Total pips` row (a `total` item of the virtualized list; Time desc puts it first of the day; Grouped by MC adds a group pips subtotal and the day totals at the end). KPI tiles: tSP windows, Rows (with the count of transactions outside windows), Total pips, Last record. CSV follows the table and adds the total lines.
- Files: `web/src/app/(dashboard)/tsp-log/_lib/tsp-windows.ts`, `pips.ts`, `tsp-log-view.ts` (new), `_lib/csv.ts` (`toTspLogCsv`), `_lib/tsp-view.ts` (filter / sort / group / items made generic, behaviour unchanged), `_components/tsp-table.tsx`, `tsp-kpis.tsx`, `tsp-toolbar.tsx` (placeholder), `client.tsx`, `web/src/lib/pipeline-columns.ts` (`variant: 'tsp-log'`, Single Story and the default unchanged); `buildTspData` and the Chart page are untouched.
- Tests (RED first): new `tsp-windows.test.ts`, `tsp-log-view.test.ts`, `tsp-real-days.test.ts` (+ two recorded real-day fixtures), updated `tsp-table.test.tsx`, `data-gap.test.tsx`, `pipeline-columns.test.ts`, `e2e/tsp-log.spec.ts`. Ladder: `bun run check` clean, `bun run typecheck` clean, `bun run test` 1,792 passed / 77 skipped (124 files passed, 9 skipped), Playwright chromium (E2E_PORT=3105, E2E_GATE_PORT=3106) `tsp-log.spec.ts` 13 passed incl. axe, plus `smoke.spec.ts`, `single-story.spec.ts`, `chart.spec.ts` 32 passed.
- Real data (read-only `SELECT` on `public.sst`, 2026-12-14): all 2,663 rows, 55 windows in 44 trading days, equal to an independent SQL window query (0 differences); TD 2 Sep 2026 (EDT) peth 04:56-05:16 5.10 pips; TD 24 Nov 2026 (EST) peth 01:41-02:08 4.90 pips (eGVA holders not listed). `sst.date` is the calendar date of the clock, not the trading day (D58 data note).
- Total-pips rule DECIDED by the operator on 2026-12-15 ('Satu kali per event'): records of one chart-minute with the same `aq_num` and pips count once (null `aq_num` is its own value; null pips never count). `SstPoint.aqNum` added (from sst `aq_num`), the rule is the one function `minutePips`; sst-built rows of one event key show the pips on the first shown row only. Real data (read-only, 2,663 rows, 55 windows, 44 days): independent SQL = code = 507.30 pips (plain sum 533.10); 24 Nov 2026 4.90 -> 3.70; e2e fixture TD 2026-09-08 33.20 -> 26.40. Tests RED first (6 failed before the change); the real-day fixtures now carry `aq_num`. Ladder: `bun run check` clean, `bun run typecheck` clean, `bun run test` 1,826 passed / 77 skipped (126 files passed, 9 skipped), Playwright chromium `tsp-log` + `single-story` + `chart` + `smoke` 47 passed.
- Open for the operator (D58): the ASSUMPTION points of D58 (window extension at minute resolution, interior pips records, group subtotal and totals in Grouped mode, first row of a minute carries the pips).
- Review fixes (same release): Total pips row names its charts (title, aria-label, Chart cell, CSV); minute pips follow the first row that survives the kind filter / search (`applyTspFilters`); a row / sst record in a minute shared by two windows is listed once; unparseable-clock transactions counted separately (`unparsedClockRows`); Status cell on one line (240 px, title = verbatim text); Rows tile sub-line wraps (`Tile wrap`); Total row hover fill; binary-search windows (`_lib/minute-slice.ts`); minute-resolution window membership documented (D58). Tests RED first (22 failed before the fix): new `minute-slice.test.ts`, `tsp-kpis.test.tsx`, more cases in `tsp-log-view.test.ts` and `tsp-table.test.tsx`; e2e adds axe after the End scroll, axe in dark + compact density, and the Rows tile sentence not clipped at 390 px. Ladder: `bun run check` clean, `bun run typecheck` clean, `bun run test` 1,820 passed / 77 skipped (126 files passed, 9 skipped), Playwright chromium `tsp-log.spec.ts` 15 passed.
- Not done here: screenshots light/dark; deploy.

### 2026-12-14: v0.1.31 prepared: Single Story status header (D57; web only, local change, NOT committed, NOT deployed, no release tag)
- DEPLOYED 2026-12-14 ~17:35 UTC (operator pushed tag `v0.1.32` = commit `b91159f`, which also carries v0.1.31): `deploy.sh v0.1.32` EXIT=0, `oasus-web` / `oasus-api` / `oasus-edge` `v0.1.32` healthy, `.release-current` v0.1.32, `.release-previous` v0.1.30; smoke local PARTIAL (authenticated checks skipped, no tty password), edge smoke PASS (health 200, sst/zones 401, HSTS, edge healthy); oasus-live worker and crypto_live untouched and healthy. Rollback: `scripts/rollback.sh` to v0.1.30. UNVERIFIED: the authenticated pages (TSP Log windows / Total pips row, Single Story status header) on real data: needs a logged-in look by the operator.

- Scope: operator request 2026-12-14 (quoted in D57). On `/single-story/[chart]` the "Trading day result" title and the "N MC cross 17:00 ET in this range" subtitle are replaced by a status header per shown trading day: `Latest detection HH:MM ET`, `Latest HLOC HH:MM ET` and a state pill (running / pending / delayed / stalled / down / held / stale / final / final (..) / data gap / historical) in the `#Set=N` TokenPill shape, one tone per state from the Badge tints. The 17:00 ET rule, the verdict and the crossing-MC list stay in a closed details at the foot of the header.
- Files: `web/src/app/(dashboard)/single-story/_lib/status-header.ts` (new, state machine), `_components/status-header.tsx` (new), `_components/logic-card.tsx` (foot details, verdict inside), `[chart]/client.tsx` (wiring), `web/src/components/token-pill/index.tsx` (optional `tone`), `web/src/components/ui/badge.tsx` (exported `BADGE_TONE_CLASS`, same classes), `web/src/lib/live-day-status.ts` (exported `LIVE_HELD_TEXT`).
- Tests (RED first: the new unit files failed to load before the module existed): `bun run check` clean, `bun run typecheck` clean, `bun run test` (vitest) green, Playwright `single-story.spec.ts` (chromium, E2E_PORT=3210) 16 passed incl. axe light + dark on the status header.
- Review fixes (same release): (1) a partial documented hole (fxeth / fxbtc TD 10-17, aeth / abtc TD 10-25) no longer turns a day with rows into `data gap`; it is `historical` with `partial data gap: ...` in the reason (`data gap` only for a hole over the whole window or a hole + no row). (2) A batch day reads no candle, so its visible label is `Latest row HH:MM ET`, not `Latest HLOC`. (3) The polite live region is a hidden span with only `<chart> <label> <state>`, so the 30 s poll (data age) does not re-announce; the line itself has no role / aria-label any more. RED first: 6 unit tests failed before the fix.
- Not done here: screenshots light/dark; check against real live Single Story rows before deploy (P3_032 is applied; done in the post-deploy smoke).

### 2026-12-14: v0.1.30 prepared: live Single Story / Pipeline Data (D56, workspace D-48 scope item 4; api + web + contract, local change, NOT committed, NOT deployed, no release tag)

- Scope: Go `/api/v1/pipeline/{all,pair}` merges the live rows of `oasus_v1.pipeline_live_row` (trading days above `oasus_v1.pipeline_live_serving.horizon_td`, switch on) after the CSV rows, same served columns and v1 shape; the CSV rows above the horizon are not served while the switch is on; switch off / views missing / switch unreadable = CSV only, as before. New additive `GET /api/v2/pipeline/live-status` (`getPipelineLiveStatus`, `PipelineLiveStatusV2` = the sst live-status shape + `horizon_td`), served by `modules/setstory/live` as a second ledger. Web: the Single Story page (`app/(dashboard)/single-story/[chart]`) shows `SingleStoryLiveStrip` (`LIVE · provisional`, freshness, last cycle ET with offset, pipeline counts, this chart's pill, alerts once in `role="status"`) and polls only an open live day's queries every 30 s; the live Single Story days join the day list on `/single-story/*` only while the switch is on.
- Read-only VM evidence (2026-12-14): `migration_applied('P3_032')` = f (not applied yet, so v0.1.30 serves exactly the CSV answer today); api_v1 pipeline release = run 4, TD 2026-09-01..2026-11-30; the six CSV files in the rows folder end at 2026-11-30 16:59:00 with the 17-column header; the running api (v0.1.29) has `OASUS_PIPELINE__ALL_COLUMNS=false` (13 served columns) and schema `oasus_v1`.
- Tests (RED first): Go builds failed on `NewPipeline` / `Status.HorizonTD` / `WithLive` / the new `Rows` signature, the wiring contract tests failed on the missing `GET /api/v2/pipeline/live-status`; the synthetic checker test failed (1); web: the new `live-status.test.ts` and `live-single-story.test.tsx` failed to load, `live-wiring.test.tsx` 2 failed. GREEN ladder: Go `gofmt -l` empty, `go vet` (also `-tags integration`) clean, golangci-lint v2.15.0 0 issues, `go test -race -cover ./...` 32 packages ok, 325 tests passed (Go 1.27.4); integration tests of both live repositories on fixture views (scratch PG18, database `oasus_api_test`) 3 passed; biome clean (465 files), tsc clean, vitest 1,674 passed / 77 skipped; `node --test scripts/lib/synthetic-fixtures.test.mjs` 12 passed; `node scripts/verify-fixtures.mjs` RESULT PASS (165 + 16 synthetic); redocly lint valid, 12 warnings (HEAD 11; the new one is the same `operation-4xx-response` as `getSstLiveStatus`); `gen:api-types` regenerated (diff = the new path and schemas); Playwright all 66 passed (`E2E_PORT=3210 E2E_GATE_PORT=3211`), incl. 'live Single Story (D-48)' (open live day with axe + 30 s poll via clock fast-forward; serving off = 9 sub-rows, 47 rows, no strip, no row poll).
- Not done here: screenshots light/dark; the SQL against the real P3_032 views (fixture views only, UNVERIFIED); the Set Story page still does not poll the pipeline rows of an open live day for its owner days (D54 unchanged); hub docs (P3-LIVE-DESIGN, Progress 07) are hub-only edits.

### 2026-12-14: v0.1.29 prepared: Set Story live strip fixes and the D-44 SR extension pill (D55; web + api + contract, local change, NOT committed, NOT deployed, no release tag)

- Scope: P3 live review plan step 4 (4a-4h). Web: alerts verbatim and once per page (`_components/live-page-strip.tsx`, `liveCycleAlertsOf`), no alerts on a final day, `role="status"` + labelled list, a compact line per open live day outside the range (`openLiveDaysOutside`), final with held / absent charts = warning tone with the charts by state, pill text with the reason (`fxeth down (circuit_open)`, `peth held: SR edge (from 2026-12-09 17:00 ET)`), info pill `peth SR extended +9 below` (`liveSrPillsOf`). API: `sr_added_below` / `sr_added_above` passed through from `live_cycle.charts` (negative = null). Contract: the two fields on `SstLiveChart`, the alert text form and its cycle-level scope; synthetic fixture with the real worker alert form.
- Tests (RED first): web vitest against the old sources: 13 failed in `live-day-status.test.ts` and `live-day.test.tsx` failed to load (no `live-page-strip`) (the new mapper cases were written with the fixture change and not run RED on their own); Go tests failed against the HEAD `dto.go` / `model.go` / `service.go` (build failed + handler body). GREEN ladder: biome clean (457 files), tsc clean, vitest 1,658 passed / 77 skipped; Go `gofmt -l` empty, `go vet` clean, `go test -race -cover ./...` 301 passed in 54 packages (Go 1.27.4 toolchain, Docker daemon did not start); `node scripts/verify-fixtures.mjs` PASS (165 + 13 synthetic); redocly lint valid with 11 warnings (same 11 as HEAD); `gen:api-types` diff = the two new fields only; Playwright `set-story.spec.ts` 15 passed (`E2E_PORT=3210 E2E_GATE_PORT=3211`), incl. the new axe test with the live-status stub. golangci-lint not run (not installed locally).
- Not done here: the worker side (oasus-live v0.1.1 writes `sr_added_*`, held reason = first hit ET), the hub design doc edit (P3-LIVE-DESIGN.md 4.5 and section 6), the VM deploy (operator go).

### 2026-12-13: v0.1.26 deployed on the VM (D51 #setjoin=0 Set pill, D52 live data-freshness strip, D53 no false 'engine paused' text; operator go 'Go deploy web v0.1.26 (Rekomendasi)')

- Tag `v0.1.26` (annotated) = `b29bee0` (fcab246 D51, c4b00ef D52, b291804 D53 + hub mirror syncs on top of v0.1.25); `git diff v0.1.25 v0.1.26 -- api deploy contracts` empty (web only).
- Ladder before the tag: biome clean (446 files), tsc clean, vitest 1,603 passed / 77 skipped (b291804, no web code after it), Playwright 63 passed (`E2E_PORT=3210 E2E_GATE_PORT=3211`, dev server; the Mac has 2.2 GiB free, so no local production build).
- Deploy: VM precheck (load 0.36, 11.5 GB available, crypto_live healthy, disk 32%), checkout detached at v0.1.26, builder `oasus-build` 2 -> 4 GiB, `nice -n 19 ionice -c3 docker buildx build --builder oasus-build --load -f web/docker/Dockerfile -t oasus-web:v0.1.26 web` (0 error lines, mostly cached; load 1.37), cap back to 2 GiB; api / edge retagged v0.1.25 -> v0.1.26; `OASUS_RELEASE_TAG=v0.1.26 docker compose -p oasus-v2 up -d --no-deps --no-build web`: healthy, restarts 0, memory 805306368, pids 128, 0 error lines; api and edge container IDs unchanged; `.release-previous` v0.1.25, `.release-current` v0.1.26.
- Edge smoke (from the VM, `--resolve` to the bound private IP): certificate verified, `/login` 200, `/api/health` 200, `/crypto-test` and `/set-story` without a session 307; old dashboard 200; crypto_live healthy, 0 restarts. The bundle still holds the paused text constant (used only when `LIVE_ENGINE_PAUSED` is true; it is false since D53).
- Rollback: `OASUS_RELEASE_TAG=v0.1.25 docker compose -p oasus-v2 up -d --no-deps --no-build web` (user go). UNVERIFIED: the pages in a real browser after login.

### 2026-12-11: v0.1.24 deployed on the VM (D48 tail rule in two steps, D49 Set Story owner day = TpPdL; operator go 'yes go lakukan lanjutkan execute next action for me now')

- Tag `v0.1.24` = `baaf163` (e154199, 0b57744, baaf163 on top of v0.1.23). Ladder before the tag: biome clean, tsc clean, vitest with live rows + sst dump after 103: 1,614 passed; Playwright 62 passed, build OK, fixtures PASS (workflow synthesis run). Council: 3 lenses ran, 4 minor / nit findings survived and were fixed in baaf163 (one STEP 1 function in production, grey reads `phase`, verbatim quotes).
- Effect: 0 of 64,853 pipeline labels changed; 32 sst records listed one day earlier on Set Story (list in D49); Max CAP per-day totals unchanged.
- Deploy: precheck (repo 3 ahead, VM healthy, disk 31%), image built on the VM (builder 4 GiB, back to 2 GiB), api / edge retagged, `.release-current` v0.1.24, `.release-previous` v0.1.23; container healthy, `/login` 200, no error in the logs. Rollback: `OASUS_RELEASE_TAG=v0.1.23` + the same compose command. UNVERIFIED: the pages in a real browser on live data.

### 2026-12-11: F4 and F5 closed: the tail tag is two explicit steps (D48), the Set Story owner day is the TpPdL owner day (D49) (web only, local commits, NOT deployed, no release tag)

- Operator answers of 2026-12-11. F4: "intinya adalah sudah benar, hanya saja implementasinya haurs berdasarkan cek tppdltime dulu!, lalu detection apakah setelah atau sebelum 17:00!". F5: "Yes set story juga,  go lalukan fixing dan implement!". Decisions D48 and D49 (quotes, rule, counts); D45 'PENDING' note replaced; `CONTEXT.md` terms (`tail rule (two steps)`, `TpPdL start`, `owner day (sst record)`); `CLAUDE.md` pointer D1-D49.
- F4 (D48): `ownerDayOfMc` (STEP 1, the day of the TpPdLtime, the first row without one), `detectionPhaseOf` (STEP 2, before or at/after the 17:00 that ends the owner day) and `tailPlacementOf` in `lib/mc-ownership.ts`; `McOwnedRow.phase` feeds the listing kind; `isGreyRow` takes `phase` (the value that sets the listing kind) and lost the `kind !== ''` shortcut; `assignMcOwnership` calls `ownerDayOfMc(first, tp, frontDate)` so STEP 1 is one function (council F1, F2, F3, COR-1). Live result unchanged: 64,853 rows (every chart x every trading day of Sept + Oct 2026 x Single Story, TSP Log and whole-range views) compared at 0636257 and after the change, 0 labels changed; fxeth `2cf66c58` still 43 `tail · noPZ` + 2 `tail · Postzone` on 26-27 Oct.
- F5 (D49): `lib/sst-owner.ts` reads the default TpPdL owner day (the `ownerStart: 'first-row'` option is deleted from `assignMcOwnership`, nothing used it any more); the service now maps the pipeline `TpPdLtime` cell into the owner rows (`pipelineRowsOf`). 32 sst records are listed on an earlier day (6 of D44 + 26 new, ids in D49), 12 day pages change their record count, Max CAP per-day totals move on no day, the Active status count moves on 26-27 and 27-28 Oct. The counters stay as stored (the `clock day` pill and the pointer line explain them); nine more `#Set` exceptions, listed in D49.
- Tests (RED first, against 0636257 sources): 45 failed on the new / changed tests run against the 0636257 sources (owner-clock 23, prezone-grey 6, sst-owner 4, owner-days 2, owner-day-live 5, owner-day-partition-live 1, tail-two-step-live 3, tppdl-card 1), all green after; `tail-two-step-live` and `owner-day-partition-live` (157 partitions: k = 1..14, 21, 31 at every offset, plus k = 61) are new. Ladder: biome 440 files clean, tsc clean, vitest 1,534 passed + 77 skipped (118 files) without env, 1,611 passed (118 files) with `NOMCID_LIVE_DIR` (rows of 2026-12-11) + `OWNER_SST_DUMP` (`sst_after_103.csv`; baseline at 0636257 was 1,552); `next build` passes; `node scripts/verify-fixtures.mjs` RESULT PASS; Playwright (E2E_PORT 3100, E2E_GATE_PORT 3101) 62 passed.
- Known limits: the TSP Log, the Chart page and the desk panel still read the sst clock window (D44 open item); the TpPdL leads the first row by at most 2 h 11 min in the live data, so the 5-date look-back (`OWNER_LOOKBACK_DATES`) is enough (UNVERIFIED for future data). UNVERIFIED: the pages in a real browser on live data. The council of 2026-12-11 (C1, REQ-1) is not re-run for this change.

### 2026-12-11: v0.1.23 deployed on the VM (D45, D46, D47, review + council fixes; operator go '3. dan yes go lakukan deploy!')

- Tag `v0.1.23` = `08a49da` (b962d27, 4293181, 49ed6d0, 2f0886c, 08a49da on top of v0.1.22). Ladder before the tag: biome clean, tsc clean, vitest with `NOMCID_LIVE_DIR` (rows refreshed 2026-12-11 after the `aqgta_pink_postoa_edge_20261211` reload) + `OWNER_SST_DUMP` (sst after migration 103): 1,552 passed; Playwright (E2E_PORT 3100) 62 passed, fixtures 165/165 (council synthesis run).
- Council (3 lenses, skeptic per lens): 4 raw findings, 2 survived (C1 TpPdLtime read from rows dated like the first row, fixed in 08a49da; REQ-1 Set Story owner day = open question F5). The a11y / tokens lens returned no result (not re-run).
- Deploy: image built on the VM (builder 4 GiB, back to 2 GiB), api / edge retagged, `.release-current` v0.1.23, `.release-previous` v0.1.22, `compose up -d --no-deps --no-build web`; container healthy, bundle contains `setjoin`, `last row`, `mc-start-note`; `/login` 200; API serves `#setjoin=N` (28-29 Oct) and `{vGVA.btSP-9}` (29-30 Oct). Rollback: `OASUS_RELEASE_TAG=v0.1.22` + the same compose command.
- Open for the operator: F4 (`tail · noPZ` on rows at or after the first Prezone detection), F5 (Set Story owner day first row vs TpPdL): both CLOSED later the same day by D48 / D49. UNVERIFIED: the pages in a real browser on live data.

### 2026-12-11: review round of D45 / D46 (span wording, start note, M12 test, timeouts) and `#setjoin=N` (D47) (web only, local commits, NOT deployed, no release tag)

- UI-1 (operator item 8, 'tppdl - cmce!, no start with detection'): the MC card span and the Trading day result item read `<TpPdL> ET -> <cMCE> ET`. An MC whose rows continue after its MCEND (D40, live fxeth `9b6b902a`) puts the last row after it: `2026-10-16 08:19 ET -> 2026-10-17 06:55 ET, last row 2026-10-17 09:37 ET` (`mcEndText` in `lib/mc-closure.ts`; the old `<last row>, MCEND <minute>` form is gone). An MC without MCEND keeps `closed without MCEND ...` / `still running`. D45 text updated.
- UI-2 / UI-3: measured on the rows refreshed from the VM on 2026-12-11 (read-only `scp`; pbtc / fxbtc / peth changed cell-wise, same line counts, no D45 pin changed): 790 MCs, 740 start at a TpPdL before their first row (the span start moves), 45 have TpPdL = first row, 5 carry no TpPdL, 0 have a TpPdL after the first row (pinned in `after-mcend-live.test.ts`). D45 states it; `CONTEXT.md` 'owner day' row no longer shows the D40 `<first row> -> <last row>, MCEND <minute>` header.
- UI-4: the Trading day result item carries the same sr-only `mc-start-note` as the MC card (`logic-card.tsx`); an MC without a TpPdL before its first row gets none.
- F1: new test in the D45 block of `mc-range-partition.test.ts` (fx weekend shape: TpPdL Friday 16:xx, first row Friday 17:01, no Saturday row, none on Sunday before 17:00; 18 cases over TpPdL leads 5 / 25 / 131 min, MCs of 2 / 3 / 4 days, a row every 1 / 5 h). It kills mutant M12 (`ownerSpanEnd` from the first row): 18 failed with the mutant, 99 passed on the code.
- F3: the three slow live TSP tests (`hide-carry-live` 'every transaction row is listed on exactly one day', `nomcid-live` and `mc-closure-live` 'TSP Log output is unchanged', 10 to 17 s each) have an explicit 60,000 ms timeout; the 'vitest with env' rung no longer rests on the 20 s default.
- D47 `#setjoin=N` (operator, 'Print on every row (N=1 too)'): `storyTokenRole` gives `#setjoin=N` (N >= 1) the `set` role of `#Set=N`; text unchanged. Live dump after migration 103: 167 rows (`=1` 111, `=2` 44, `=3` 12), each after its `#Set=N`.
- Repinned (dump `sst_after_103.csv`, 1,883 rows, 297 rows reloaded under new ids by migration 103): `owner-day-live.test.ts` ids 38908 / 38909 / 39144 / 42125 -> 42585 / 42584 / 42610 / 42696, aeth 41623 / 41624 -> 42681 / 42682, Sept + Oct 1,614 -> 1,613 records, 357 -> 354 with a glossary. The same six records move (D44 rule unchanged).
- Tests (RED first): UI-1 and UI-4 8 failed before the code, 195 passed after; `#setjoin` 10 failed (4 role cases, 3 split cases, 3 component cases), 98 passed after. Ladder: biome, tsc pass; vitest 1497 passed + 52 skipped without env, 1549 passed with `NOMCID_LIVE_DIR` (rows of 2026-12-11) + `OWNER_SST_DUMP` (after 103); `next build` passes; `node scripts/verify-fixtures.mjs` RESULT PASS; Playwright (E2E_PORT 3100, E2E_GATE_PORT 3101) 62 passed.
- OPEN operator question F4 (CLOSED by D48, see the entry above; text as it stood): the design gives `tail · noPZ` ('not in Prezone yet') to the rows of a TpPdL-start MC before its first Prezone detection, but the grey rule it reuses (`isGreyRow`: every tail row in the Prezone clock) also prints `noPZ` on the rows at and after the chart's first Prezone detection (fxeth `2cf66c58`: the 18:16 row of 27-28 Oct reads `tail · noPZ`; live 26-27 Oct 43 `tail · noPZ` + 2 `tail · Postzone`). It follows the existing vocabulary, but the words are literally wrong for those rows; the operator decides whether they get another word. Code and tests unchanged.
- UNVERIFIED: the pages in a real browser on live data (same as D45).
- OPEN operator question F5 (CLOSED by D49, see the entry above; text as it stood, council REQ-1): Single Story, TSP Log and Chart now start an MC at its TpPdL (D45), Set Story keeps the first row (`ownerStart: 'first-row'` in `lib/sst-owner.ts`). The reason 'C counts #Set per clock trading day' is an implementer note, no operator quote; the operator's 2026-12-11 item 7 says 'always tppdltime reference after 17:00 for prezone-postzone'. On fxeth `2cf66c58` (TpPdL 27 Oct 16:47, first row 17:12) the two pages disagree: Single Story lists its 45 rows on 26-27 Oct (`tail · noPZ`), while sst records 41918 (27 Oct 18:16, Prezone), 41920, 41922, 41926, 42764 and 42765 (28 Oct 01:10, `#dePrio cMCE`) sit on Set Story 27-28 Oct. The operator picks: keep the first row for Set Story, or move the Set Story owner day to the TpPdL too (counters stay as stored, with the existing 'clock day' pill). Code unchanged.
- Council C1 (2026-12-11, fixed): `fallbackDayOf` read the TpPdLtime of an MC from any loaded row, so a page that loaded a later row carrying it and a page that did not disagreed on the MC start; a row could be listed on no single-day page (synthetic MC: first row 8 Oct 18:00, `r` 9 Oct, TpPdLtime only on the 10 Oct row; `checkAllPartitions` k = 1..3 lost `m1` and `r`). A page now reads the TpPdLtime only from the rows dated like its first loaded row of the MC (`tpOnDateOf` in `lib/mc-ownership.ts`); the live rows are unchanged (the first TpPdL-carrying row is on the first row's date, largest gap 2 h 11 min). Tests: new C1 cases in `mc-range-partition.test.ts` (2 RED -> GREEN) and `mc-ownership.test.ts` (1 RED -> GREEN).

### 2026-12-11: MC start = TpPdL (D45) and date rows in Single Story (D46) (web only, local commits, NOT deployed, no release tag)

- Operator items 7, 8, 9 of 2026-12-11 (fxeth MC-1 of image 41, TpPdL 27 Oct 16:47, first row 17:12): the owner day and the card span start at the TpPdL (`tppdl - cmce`), and Single Story prints the Set Story date row. Decisions D45, D46 (quotes, counts, what is unchanged).
- Code: `lib/mc-ownership.ts` (`ownerStart`, the TpPdL as a virtual first row seen only when its date is loaded, `fallbackDay` models the same, option `{ ownerStart: 'first-row' }`), `lib/sst-owner.ts` (D44 keeps the first row), `single-story/_lib/pipeline-view.ts` (TpPdLtime wired into the ownership, `ownerStart`, `McGroup.firstRow`, `mcSpanText`, `mcStartNote`, `withDateRows`, pointer from `ownerStart`), `mc-section.tsx` (span, sr-only start note, date rows), `logic-card.tsx` (shared span text, rule names the TpPdL).
- Resumed from an interrupted draft (uncommitted edits of a first attempt): the draft TpPdL rule was kept, but on its own it let the Monday page of the weekend MCs fxeth `ca2d34dc` / fxbtc `dc048ef6` read the Friday TpPdL, hide 67 rows and list them on Saturday via `fallbackDay` (live partition pins failed, TSP per-day proof double-counted, and the per-row chart scan timed out); fixed with the loaded-date guard (binary search) and the test helper pointer now mirrors the page (`fallbackDay ?? owner day`).
- Live (six live files Sept + Oct, `NOMCID_LIVE_DIR`): 6 MCs / 169 rows move one day earlier (list in D45); 10 chart-day pages change (D45). TSP Log whole range and per-day sums unchanged 20,876 / 20,650. Pins changed because they encoded the first-row rule: carry listings 2,056 -> 2,225 and carry-only cards 120 -> 126 (`hide-carry-live`), TSP per-day `carry: 'list'` sums 22,989 / 22,763 -> 23,158 / 22,932 (diff 2,113 -> 2,282), pointer chart-days 120 -> 125, 'cuts cleanly' 168 -> 162; fxeth `9b6b902a` span start 08:38 -> 08:19 (TpPdL, same day; `firstRow` 08:38); the three rule S excerpt MCs start at their TpPdL (05:49, 18:01, 06:54; `firstRow` keeps 06:14, 18:15, 07:04); the grey unit test with TpPdL 13:46 now proves the D45 tail + grey case (a TpPdL-less copy keeps the old case). Unchanged: weekend MC pins, range partitions (k = 1..14, 21, 31), fxeth 15-16 / 16-17 = 98 / 6, D44 sst owner days (`OWNER_SST_DUMP`).
- Tests (RED first): draft lib tests 77 failed on the HEAD source (5 D45 ownership, the D45 partition sweep, and the helper's `ownerStart` read) then 190 passed; `pipeline-view-tppdl.test.ts` 6 RED -> GREEN, `tppdl-card.test.tsx` 3 RED -> GREEN; new live tests (6 MCs / 169 rows; fxeth 2cf66c58 45 rows, 43 `tail · noPZ`). Ladder: biome, tsc pass; vitest 1459 passed + 47 skipped without env, 1506 passed with `NOMCID_LIVE_DIR` + `OWNER_SST_DUMP`; `next build` passes; `make fixtures-verify` RESULT PASS; Playwright (E2E_PORT 3100, E2E_GATE_PORT 3101) 62 passed.
- UNVERIFIED: the pages in a real browser on live data (Single Story fxeth 26-27 Oct, peth 9-10 Oct, TSP Log, Chart page); Set Story still lists the records of the 6 MCs on their first-row day (D44 kept), so a Single Story card on 26-27 Oct and its Set Story records on 27-28 Oct differ by design.

### 2026-12-11: D44 merged onto main (cherry-pick of D44 over D40 - D43 and the D41 range fix), review fixes, D41 amendment 3 (web only, local commits, NOT deployed, no release tag)

- Merge: cherry-pick of the three D44 commits onto `main` (2c6372a); conflicts kept both sides (`rt-scan.ts` `ShownRecord` docs: D42 `displayStatusMoved` + D44 `displayOwner`; `CONTEXT.md` owner day rows; `DECISIONS.md` rows D41, D42, D43, D44 in order; this log, newest first); `CLAUDE.md` pointer D1-D44. `mc-ownership.ts` is identical to 2c6372a (mayHide, startKnown, inOwnerSpan, calendarSpanOf kept, nothing duplicated); `sst-owner.ts` reuses `assignMcOwnership`, the owner day is the one the range fix uses; Single Story builds with `carry: 'list'` + `splitCarry` (carry hide and pointers) and reads the recap and KPIs from `useSstOwnerDays`. Merge baseline: biome 431 files, tsc, vitest 1,381 passed + 39 skipped without env, 1,420 passed with `NOMCID_LIVE_DIR` + `OWNER_SST_DUMP` on both md5 sets, `next build`, `make fixtures-verify` PASS, e2e 62 passed (`E2E_PORT=3100 E2E_GATE_PORT=3101`; `single-story.spec.ts:111` passes since 5166c90).
- D44 fixes (D44 amendment of 2026-12-11): the move is capped by the clock windows the owner day reads (`kept-beyond-lookahead`); a hidden chart keeps its pointer (by-chart view); a pointer-only day shows one message; the pointer line names chart, clock day, stored ET minute, owner day and MC (title kept, sr-only note); `latestStatusOf` follows the Go rule (NULL, empty, exactly `None`); the unreachable `ownerDay > clockDay` guard is removed; the span-path open start and the `loadedFrom` wiring are pinned; the five counter oddities are listed in D44 (e); the CSV export is unchanged.
- D41 amendment 3: clause (a) of `mayHide` pinned (unit, dense random, live-background injection), honest margin and live gaps (48.1 h fxeth, 48.6 h fxbtc, pbtc 41.6 h (41 h 34 min, 17 Sep 19:01 to 19 Sep 12:35) is a chart-wide hole), `carry: 'list'` kind label `tail` for 73 rows in range views, proof coverage stated exactly, single-day pointer names the fallback day (`PipelineViewRow.fallbackDay`), `TRADING_DAY_RULE` one sentence for range views.
- Tests (RED first): D44 fixes 8 RED (cap 2, status rule 1, pointer text and hidden chart 3, pointer-only day and hidden chart on the day block 2) then GREEN; mutation survivors killed (span-path open start 1, `loadedFrom` 1, cap 2 tests fail when the code is removed); P3 `carry-pointer-truth` 2 RED then GREEN (4,873 false pointers before); `mayHide` clause (a) removed: 3 unit tests and the live test fail; `TRADING_DAY_RULE` 1 RED. New tests: 23 (21 run without env, 2 live). After: vitest 1,402 passed + 41 skipped without env, 1,443 passed with the live env on both md5 sets; biome 433 files, tsc, `next build`, `make fixtures-verify`, e2e 62 passed.
- Review follow-up (web tests, one wording, docs; no behaviour change): the Single Story KPI strip wiring (owner-day records, not the clock window) is pinned (`kpi-owner-wiring.test.tsx`; mutation `computeKpis(mine ...)` in a scratch copy: 1 failed); the real-data helper `readSstDump` now parses the `glossary` column (Postgres text[] literal, 357 non-empty), so `rtScanOnZeroSp` runs on real records in the owner-day listing: 21 `moved` status pills and 91 rows with chain marks, identical to the clock listing, and the aeth 14-15 Oct 02:03 pair (41623 pink `#tSP-3` `moved`, 41624 AQH shows it) holds; the owner pointer sr-only note is separated by a space; the Time basis text states the single-day and the range sentence (as `TRADING_DAY_RULE`); D41 amendment 3 says pbtc 41.6 h and marks '23 of 2,508 range views' as measured by the review scratch script (reproduced by the skeptic), not pinned.
- Open: TSP Log, Chart page and desk panel still read the clock window; an `mc_id` column in `sst` is the long-term fix; Single Story loads the pipeline twice; the server prefetch does not cover the look-ahead windows; sparse MCs can still name the start day on a single-day pointer. UNVERIFIED: Single Story, TSP Log and Set Story in a real browser for the moved records and for a range view over a weekend MC (built through tested code; e2e does not exercise them).

### 2026-12-10: sst records are listed on the day their MC started (D44, web only, built on branch `setstory-owner-day`, merged onto `main` 2026-12-11, NOT deployed, no release tag)

- Operator (fxeth 17 Oct 06:55 `0SP pink cMCE #Set=1` on Set Story 16-17): 'perbaiki di single maupun set! data 6:55 dan setelahnya bukan seharusnya di 16-17!'; 'its ok membawa ke next day ... jika 15-16, setelah 17:00 masih running, belum cmce, maka tetap belong to 15-16'. D40 / D41 did this for pipeline rows; D44 does it for the sst records of the Set Story page and the Single Story recap.
- Web only: `lib/sst-owner.ts` (SAFE RULE, join chart + ET minute), `lib/sst-owner-days.ts`, `lib/pipeline-chunks.ts`, `services/sst/get-sst-owner-days.ts` (`useSstOwnerDays`), `owner-day-pill`, owner pointer lines. Counters stay as stored (pill 'clock day 16-17 Oct'). sst data, the Go API, C and the pipeline CSVs unchanged.
- Live (sst dump after migration 102, Sept + Oct 2026, 1,614 records, 61 days): exactly six records move (38908, 38909, 39144, 39152, 39153, 42125); six day pages change count (trading-day keys): 09-22 42 -> 44, 09-23 15 -> 13, 09-28 46 -> 49, 09-29 21 -> 18, 10-16 31 -> 32, 10-17 44 -> 43.
- Tests: vitest 1325 passed + 28 skipped without env (baseline 1263 + 19), 1353 passed with `NOMCID_LIVE_DIR` + `OWNER_SST_DUMP` (baseline 1282), same for both md5 sets; biome, tsc, `next build`, `make fixtures-verify` pass; e2e `set-story` + `single-story`: 21 passed, 1 failed that also fails on the base commit 4e5e47f (`single-story.spec.ts:111`, 'MC cross 17:00 ET in this range').
- Open: TSP Log, Chart page, desk panel still use the clock window; an `mc_id` column in `sst` is the long-term fix; Single Story loads the pipeline twice.

### 2026-12-10: D41 amendment 2, range views (Prev / Next by the range length, Full Month) lose no row and print no false pointer (web only, local commits, NOT deployed)

- Finding (second D41 review): the carry hide and `fallbackDay` were proven for single-day pages only. On range views of 3+ days a row of an MC that started before the range was hidden although no view listed it (fxeth `ca2d34dc` 27 rows 4 Oct, fxbtc `dc048ef6` 40 rows 11 Oct) and the pointer named a day that did not list it. Rule (`mayHide`, `lib/mc-ownership.ts`): a range hides a carry row only when the MC start is known in that view and the row is within owner day + 1 calendar day; otherwise the row is listed as `tail` on its window day. Single days and `carry: 'list'` unchanged.
- Measured (six live files, both md5 sets, k = 1 .. 31, every offset): lost / twice in a view / false pointers 0 / 0 / 0 (HEAD: 27 and 40 lost for k >= 3). Rows on two views of one partition (accepted, minimised): fxeth 27, fxbtc 40, pbtc 6, none for k = 1. Pinned single-day numbers unchanged (2,056 / 120 / 98 / 6 / 104 / [20,876, 20,650] / 10).
- Tests (RED first): `mc-range-partition.test.ts` 36 of 41 RED then 41 GREEN; `range-partition-live.test.ts` 6 of 11 RED on both md5 sets then GREEN. `hide-carry-live` got a 120 s timeout for the slow whole-range test (it timed out at 20 s on this Mac at HEAD too). Limit: a gap over 24 h of one MC inside a view front with interleaved MCs can still lose a row (synthetic only); details and rejected alternatives in D41.

### 2026-12-10: D41 review fixes, Set Story status of a split pair on its AQH row (D42), adopted marker in the MC_id column (D43) (web only, 4 local commits, release tag proposal v0.1.22 covering D40 - D43, NOT deployed)

- D41 review R1 (major): `rowsInRange` could list a row of a long MC on NO day (a page loads `calendarSpanOf` only; the later page read the MC start from its first loaded row and hid the row as carry, the owner day did not load it). New `McOwnedRow.fallbackDay` (`lib/mc-ownership.ts`): a row that no page lists as own / tail is listed as `tail` on the last day whose page loads it; every other row is unchanged. Simulation `tests/unit/lib/mc-page-span.test.ts` (each page loaded as the app does): MCs of 1 .. 10 days, dense and sparse, 40 seeded random charts, the reviewed MC (12 Oct 18:00 .. 16 Oct 12:00): every row on at least one day page, never twice in a range; RED 39 of 44 failed, GREEN 44. Live: 0 MCs / 0 rows need the fallback, no pinned live number changed. Two live MCs span a weekend (fxeth `ca2d34dc` 42 rows, fxbtc `dc048ef6` 48 rows): unchanged, see the D41 amendment. The D41 limit text is corrected.
- R3: pointer line on a chart-day whose clock window holds rows of the previous day's MC (120 chart-days, 2,056 rows, the six `No data` days included); the verdict says `cuts cleanly` only without such rows (chart-days 246 -> 168). R2: Playwright specs updated (peth 2026-09-02 71 / 26 grey / carry -> 45 / 0 / pointer; TSP Log 231 -> 195); the e2e suite RUNS without the VM: baseline 46 passed + 4 failed, now 61 passed (chromium + gate-on). R4: the D39 anchors fxeth 4 Oct 21:14 and fxbtc 11 Oct 22:33 match no live `sst` record (fx has none on those days; the 22:33 `cMCE` is `poly-btcusd`): report only, not a wrong-id swap, table unchanged. R5: tooltips in `title` as the existing pattern.
- D42 (operator: "kenapa double status \"#tsp\" , harusnya milik nP-0SP AQH xPip, right!"): the status of a split pair is shown on the AQH row only (display badge in place of its stored `None`, stored text in the pill title), the normal row shows one `moved` pill; 64 golden pairs, 20 visible changes (live dump: 70 pairs, 21 with a status). Stored values, filter, counts, KPIs, CSV and TSP Log unchanged; a status filter matches the normal row, not the AQH row (reported). D43 (operator: "kenapa mc_id di dalam kolom tags, \"Postzone ~ 31470553\"?"): the adopted `~ <id>` is in the MC_id cell (75 of 80 px in the 104 px column), the Tag cell holds the tag only.
- Tests (TDD, RED first): `mc-page-span.test.ts` (39 RED), `carry-pointer.test.ts` + `components-pointer.test.tsx` (RED: missing exports / props), `status-move.test.tsx` (7 RED), `components-adoption.test.tsx` (5 RED incl. a width test later dropped); pinned tests changed because they encoded the replaced behaviour: `hide-carry.test.ts` (Single Story builds with `carry: 'list'` only to split off the pointer rows), `rt-scan-chain-display` / `rt-scan-moved-display` / `rt-scan-moved` (status stays on both rows -> moved pill), `components-adoption` (marker in the Tag cell -> MC_id cell). vitest 1,278 passed + 19 skipped without `NOMCID_LIVE_DIR` (was 1,208 + 17), 1,297 passed with it (old and new md5 sets identical; was 1,225). The 3 new rows files (abtc / fxbtc / fxeth, nP-0SP AQH label) differ from the old ones in 6 `AQGTAtype` cells only (3 + 2 + 1 rows): no measured number changes. Deploy: web only, tag `v0.1.22`, operator's go; the VM and `sync_workspace_docs.py` untouched.

### 2026-12-10: carry rows are hidden on every chart, a row is listed only on its owner day (D41, web only, local commits, release tag proposal v0.1.22 covering D40 + D41, NOT deployed)

- Operator (fxeth 16-17 after D40, 23 rows instead of 6): "Sembunyikan carry di semua chart". `rowsInRange` (`lib/mc-ownership.ts`) lists a row only in a range that holds its owner day; the kind `carry` is not listed by default; the explicit option `carry: 'list'` keeps the old listing (`buildPipelineView`, `buildTspData`). A row moves to its owner day, where it is already own or `tail`; none disappears (measured: every row of the six live files is listed on exactly one of the 61 trading days).
- Real rows (six live files, Sept + Oct 2026): 120 of 366 chart-days change (2,056 carry rows, 120 carry-only cards; 6 chart-days now read `No data`); fxeth 15-16 = 98 (unchanged), 16-17 = 6 rows from 11:37 (was 23), 15-17 = 104 (unchanged); TSP Log whole range IDENTICAL (20,876 / 20,650, KPIs equal), per-day sums 22,989 / 22,763 -> 20,876 / 20,650 (the 2,113 carry listings, all transaction rows); Chart page keeps the old listing (`carry: 'list'`); Set Story untouched (no ownership code). Single Story: the MC tile reads `N cross 17:00 ET` (it said `N carried over`), the verdict counts an MC on its owner day only. Details and every changed pinned number: D41.
- D40 review minor findings fixed: list item of the Trading day result has the `title` D40 claimed (`mcSpanTitle`); `mcAfterEndTitle` names the day the MC started + full dates and times; the header note `MCEND <minute>` only when a non-MCEND row follows the first MCEND (pbtc `5012cb07` plain again); D39 `data gap` note of fxeth `9b6b902a` ends at 09:37 like its header; D39 row: the four `09:48` places marked SUPERSEDED in place, anchors checked against the live `sst` dump (two match, the two weekend anchors match nothing).
- Tests (TDD, RED first: 37 failing without `NOMCID_LIVE_DIR`, 46 with it, before the code): `tests/unit/lib/mc-ownership.test.ts`, `mc-closure.test.ts`, `single-story/hide-carry.test.ts`, `hide-carry-live.test.ts` (needs `NOMCID_LIVE_DIR`), `after-mcend.test.tsx`, `components.test.tsx`, `data-gap.test.tsx` and the pinned tests that encoded the carry listing (see D41). `scripts/verify-local-stack.mjs` numbers updated, not run (needs a local stack). Deploy: tag, build and release stay for the operator's go; no rows reload, no `sst` migration, no VM step.

### 2026-12-10: every row of an MC id stays in the day its MC started, also after its MCEND row (D40, web only, local commit, no release tag, NOT deployed)

- Operator (fxeth trading day 16-17): "kenapa bukan start dari 17:00. 06:49 seharusnya bagian dari 15-16."; answer "Semua sampai 09:37 hanya di 15-16". Cause: OA-INC-21 (2026-12-09) moved the fxeth `9b6b902a` MCEND rows from 09:48 to 06:55 but not the 14 MR 3 rows of the same MC_id at 17 Oct 07:36 .. 09:37; the old owner-day rule ended the MC at its first MCEND, so those rows fell to 16-17 as own rows. D40: the owner day of every row that carries an MC id is the day its MC started (`lib/mc-ownership.ts`); `mcEnd` stays the first MCEND minute, new `mcLast` / group `last`; the Single Story card header and the Trading day result list read `<first row> -> <last row>, MCEND <minute>` when rows follow the MCEND; rule S (D36) unchanged. Texts: `TRADING_DAY_RULE`, Setting "Time basis".
- Regression fix of my D39: the `mc-closed` anchor of the fxeth cMCE moved from 17 Oct 09:48 to 06:55 (`lib/data-gaps.ts`, migration 099); tests and docstring updated. Against the live `sst` dump of 2026-12-10 (1878 rows) the two fxeth anchors match exactly one record each (id 42071 and 42125); the two weekend anchors (fxeth 4 Oct 21:14, fxbtc 11 Oct 22:33) match no record (the dump has no row of that chart at that minute), so they mark nothing today (kept, harmless).
- Real rows (six live files, 61 trading days): exactly 14 fxeth rows change owner day (fxeth 15-16 = 84 -> 98 rows, 16-17 = 23 rows before and after: 14 own -> 14 carry; the 17 rows of `9b6b902a` after 06:49 are carry there). Whole-range counts, TSP Log (20,876 / 20,650; per-day sums 22,989 / 22,763), CSV: unchanged. Open point: 16-17 still lists the 17 rows as `carry` (the carry rule of every MC); hiding them there is a separate decision. (RESOLVED by D41 the same day: carry is hidden on every chart.)
- Tests (TDD, RED first, 21 failing before the code): `tests/unit/lib/mc-ownership.test.ts`, `mc-closure.test.ts`, `single-story/after-mcend.test.tsx`, `after-mcend-live.test.ts` (live rows, needs `NOMCID_LIVE_DIR`), `lib/data-gaps.test.ts`, `set-story/data-gap.test.tsx`, `single-story/data-gap.test.tsx`, `tsp-log/data-gap.test.tsx`. Next release proposal: v0.1.22.

### 2026-12-09: `data gap` pill on MCs and Set Story rows that touch a documented candle hole (D39, web only, DEPLOYED 2026-12-09 as v0.1.21: tag `v0.1.21`, commit `63410f8`, `oasus-web:v0.1.21` healthy on the VM, previous v0.1.20)

- Operator: "yes go tambahkan penanda yang kena". The Oct 2026 archive of fxeth / fxbtc has candle holes (hub `data_source/oct_2026/GAPS.csv`), so the MCs that span them (fxeth `9b6b902a`, `ca2d34dc`, fxbtc `dc048ef6`) have an artefact length and end; the Set Story iSP opened fxeth 16 Oct 09:43 is closed only by the 17 Oct 09:48 `0SP pink cMCE` row because of that. D39 marks what is affected; it does not change data.
- Display only (`lib/data-gaps.ts`, `components/display-pill/data-gap-pill.tsx`, `buildPipelineView`, `buildDayView`): one `data gap` pill per affected MC (Single Story card, Trading day result list, TSP Log group header) and on the Set Story rows inside a hole plus the documented rows (fxeth 16 Oct 09:43 `Inversion-nP-1SP`, fxeth 17 Oct 09:48, fxeth 4 Oct 21:14 and fxbtc 11 Oct 22:33 `cMCE`). Counts, ownership, filters, search, CSV, API, contract, VM `sst`: unchanged. Not covered: MC opening rows, the rows between, the first row after a hole, Chart page (see D39).
- Tests (TDD, RED first): `tests/unit/lib/data-gaps.test.ts` (table pinned to GAPS.csv, boundaries), `set-story/data-gap.test.tsx`, `single-story/data-gap.test.tsx`, `tsp-log/data-gap.test.tsx`.

### 2026-12-09: split pair chain entries MOVE to the AQH row, the normal row shows a `moved` marker (D38, web only, DEPLOYED 2026-12-09 as v0.1.20)

- Operator (fxeth 14 Oct 03:46 ET, after v0.1.19): the normal xPip row still lists `pass btSP - {AQH.btSP-2aSVyes}`; the operator had chosen MOVE on 2026-12-08 and D37 implemented a COPY (alternative (3) rejected without asking). D38 restores the choice: D37 (b) copy -> move, D37 alternative (3) and 'the normal row is NOT changed' superseded (history kept in DECISIONS).
- Display only (`set-story/_lib/rt-scan.ts`, `components/glossary-line`, `components/display-pill`): the normal row lists `fail RT` [display] + its non-chain entries + ONE `moved` pill (title / sr-only text = the verbatim stored entries). The AQH row, the status badges (both rows), search (the normal row keeps the stored text of the moved entries), status filter, KPI / TSP counts, CSV, API, contract, VM `sst`: unchanged. 44 of the 64 real pairs byte-identical to D34 / D37.
- Tests (TDD, RED first): `rt-scan-moved.test.ts`, `rt-scan-moved-display.test.tsx`; the D32 / D34 / D37 tests that pinned 'the normal row keeps every stored token' were re-pinned with a D38 comment.

### 2026-12-08: split pair shows its chain tokens and status on the AQH row (D37, web only, NOT committed, no release tag, NOT deployed)

- Operator decision D-4b / D-4c (2026-12-08, with System C AMB-161..164): on a split pair the AQH row reads RT -> Gate -> RTQ -> btSP -> atSP -> IQ and also shows the status badge of the pair. Display only (`set-story/_lib/rt-scan.ts`): the chain entries of the normal row after its RT Scan are copied after the last RTQ of the AQH row; the status tokens the AQH row lacks are shown as a badge. The normal row keeps its stored tokens (nothing hidden); the AQH copies carry the `display` pill (`components/display-pill`). Next web release v0.1.19 = D36 + D37.
- Stored values unchanged: `status` is never replaced; search skips the copies; status filter, TSP / KPI counts and CSV read the stored values (tests). The CSV export is built from the stored records (`storedVisibleCharts`: page rows -> record id -> `entry.records`, same row filter and order), so the D34 rewrite and the D37 copies never reach it; tested through `buildDayView` for the fxeth 14 Oct shape and all 64 real pairs. API, contract, VM `sst` untouched; no migration.
- Real data (64 pairs): 20 pairs change (Sept 10, Oct 10: chain_report TABLE 1 / 2), 44 are byte-identical to D34.
- Tests (TDD, RED first, 10 + 4 failing before the code): `tests/unit/set-story/rt-scan-chain.test.ts` (64 real pairs, golden g2-05 / g2-17, fxeth 14 Oct 03:46 shape after AMB-161, Blue VA2 own pair, AQH row with own tokens, stored-value proofs), `rt-scan-chain-display.test.tsx`; the D34 / D32 tests that listed the AQH glossary were updated. Gates: biome, tsc, vitest, build green.
- Open: the D37 copy shows the tokens on two adjacent rows (marked); if the operator wants the normal row to carry a marker instead, that is a follow-up.

### 2026-12-08: MC without MCEND reads "closed without MCEND" (D36, web only, NOT committed, no release tag, NOT deployed)

- Operator: "Label di web saja". Three mid-file MCs never got an MCEND row (fxeth `3d82ee22` Sept, aeth `637f8ad6` Oct, abtc `1c0ae6a6` Oct) and read "still running" on the Single Story card and in the TSP Log group header. Rule S (display only): an MC without MCEND that a later MC of the chart follows reads `closed without MCEND, last row ...`, plus `, replaced by <MC id>` when the next MC starts within 15 min (fxeth 6 min, aeth 7 min, abtc 318 min = neutral text). Code: `lib/mc-closure.ts` (new, one pass per chart), `pipeline-view.ts` (`mcClosure`, `closure`, option `closure`), `mc-section.tsx`, `logic-card.tsx`, `tsp-view.ts`, `tsp-table.tsx`; `mc-ownership.ts` only exports two helpers (logic unchanged). No row, B, C, sst, VM or ownership change.
- Cause: byte-proven only for the Sept fxeth case (engine supersede rule, the server script output is byte-identical); INFERRED for aeth (same rule) and abtc (MRCEnd order-count rule on an unclosed order).
- Replay of the real live rows (6 charts x 61 trading days + whole range, 1720 cards): exactly 3 cards change; the 2 month-end MCs (aeth `7fdf23c8`, fxeth `f5d2f0c3`) stay "still running"; every other card, count, carry, tail, grey, adopted and ordinal equals the rule-S-off result; TSP Log numbers identical (22989 / 22763). Per-card before / after list: scratch `after_report.md` (not committed).
- Tests (TDD, RED first): `tests/unit/lib/mc-closure.test.ts`, `components-closure.test.tsx`, `mc-closure-excerpt.test.ts` (committed `mc-closure-excerpt.json`), `mc-closure-live.test.ts` (real files, set `MCCLOSURE_LIVE_DIR` or `NOMCID_LIVE_DIR`, skipped without), a TSP header case in `tsp-table.test.tsx`.
- Open: Chart page MCEND marker for the three MCs (deferred); a successor beyond the fetched span (TD-2 .. TD+1) is not seen.

### 2026-12-07: Single Story lists id-less rows with their same-minute MC (D35, web only, deployed 2026-12-07 as v0.1.18)

- Operator example: pbtc TD 30-1 `No MC id (2 rows)` and peth TD 1-2 Oct `No MC id (1 rows)`. 139 id-less pipeline rows exist in Sept + Oct 2026 (127 placeholders with an owner, 12 last-candle rows without). Display-side fix only: `lib/mc-adoption.ts` (rule R1), `mc-ownership.ts` (effective id, `adopted`), `pipeline-view.ts` (`groupId`, `adopted`, `rowCountText`, option `adopt`), `mc-section.tsx` (marker, legend, fallback note), `logic-card.tsx` (rule text). TSP Log passes `adopt: false`; CSV export keeps the raw cell. Data in A / B / VM untouched.
- Engine root cause is inferred, not verified (tracker emits no MC_id on the bar where the AQ pass closes the MC).
- Replay of the real live rows, 61 trading days x 6 charts: 127 adopted, 12 remain; No MC id cards 115 -> 12; 10 tail rows added (the adopted rows that cross 17:00 ET); TSP Log numbers identical (22844 / 22621 over single days, 20748 / 20525 over the range).
- Tests (TDD, RED first: 37 failing, then GREEN): `mc-adoption.test.ts`, `mc-ownership.test.ts`, `pipeline-view-adoption.test.ts`, `components-adoption.test.tsx`, `nomcid-excerpt.test.ts` (committed excerpt `nomcid-excerpt.json`), `nomcid-live.test.ts` (real files, set `NOMCID_LIVE_DIR`, skipped without), TSP and CSV pins. Three old title assertions updated (`No MC id`).

### 2026-12-07: Set Story normal xPip row reads fail RT (D34, web only, not committed, not built, not deployed; next tag would be v0.1.17)

- User (pbtc 6-7 Oct 07:08 ET, "visual issue"): "RT scan pass ini buat np-0sp. dan RT normal pink harusnya yang fail RT scan". Extends D32:
  the `nP-0SP AQH xPip` row shows the real RT Scan verdict, the `RT ... normal xPip` row of the pair (pink and Blue VA2) reads
  `fail RT - {RT Scan}`. The added entry is a display entry, marked with a small `display` pill and a title (D34); the stored text,
  CSV export, API and VM data are untouched. Applies to the Set Story page and cards and the Single Story recap (one helper).
- Real pairs (final C outputs of 2026-12-07): 64 changed (Sept 36, Oct 28): 58 pass moved, 3 stored fail moved (fxeth 6 Sep 03:02,
  aeth 6 Sep 03:02, fxeth 13 Sep 07:18), 3 Blue VA2 with the pass already on the AQH row (peth 18 Sep 02:17, pbtc 30 Sep 04:59, aeth 31 Oct 03:17).
- Tests (TDD, RED first: 7 + 3 failing, then GREEN): helper `tests/unit/lib/rt-scan-pairs.ts` holds the 64 real pairs;
  Biome clean, tsc clean, vitest 75 files / 975 tests, Playwright `set-story` + `single-story` 22 / 22 on ports 3110 / 3111
  (port 3000 held an SSH tunnel to the VM, so the default `reuseExistingServer` would have tested the VM web: use `E2E_PORT`).

### 2026-12-06: Oct review tokens on the web (D33, web only, deployed in v0.1.17)

- User: "yes go hapus file sisa di VM dan perbaiki tampilan web". The Oct review batch printed tokens the web did not know: status
  `#shadowVoid` showed as Legacy, and the Set Story `story_action` `FrA2-cMR AC | EZreg` showed a lone `|` pill. Now: `#shadowVoid`
  is class `shadowvoid` (neutral badge, status filter, KPI count); `|` is no pill; `EZreg` / `FSP` / `{FSP range = N minutes}, {EZreg range = N minutes}`
  have the `marker` role; a `{..}` brace is one token. StoryChar width stays 400 px (longest real char 41 characters). No status
  legend or glossary of statuses exists in the web, so none was extended. Details and token choices: D33.
- Real shapes checked (Sept + Oct C output, 18 distinct statuses; B `SingleAction` chars): none of them is Legacy.
- Tests (TDD, RED first: 25 failing, then GREEN): Biome clean (375 files), tsc clean, vitest 73 files / 965 tests, Playwright
  `set-story` + `single-story` + `tsp-log` 30 / 30 (free ports); visual check in Chromium light and dark on injected real shapes
  (screenshots kept out of the repo), no pill overflows its 400 px StoryChar cell.

### 2026-12-05: Set Story RT Scan on its 0SP row (D32, web only, not deployed yet)

- User (screenshot pbtc 2-3 Oct 01:39 ET): "ini RT scan belong to 0sp, jadi perbaiki tampilan"; chose the web display fix. The RT Scan
  entry of an `RT ...` record moves (display only) to the `nP-0SP` record of the same chart and minute, before its RTQ. Applies to the
  Set Story page and the Single Story recap; the CSV export (built from the stored records, `storedVisibleCharts`) and the API keep the stored glossary. 61 VM pairs affected (Sept 34, Oct 27).
- Tests (TDD, RED first): Biome clean (374 files), tsc clean, vitest 73 files / 906 tests, Playwright `set-story` + `single-story` 21 / 21.

### 2026-12-07: v0.1.18 (web only, deployed 2026-12-07) - D35 id-less rows listed with their MC, together with the seam gap fill rows

- User "yes go, bawa gap fill dan fix No MC id ke VM". Tag v0.1.18 = 11362c4 (annotated); `git diff v0.1.17 v0.1.18 -- api deploy contracts` empty.
  Built on the VM with the capped `oasus-build` builder (4 GiB for the build, back to 2 GiB; EXIT 0). api / edge retagged v0.1.17 -> v0.1.18
  (container IDs unchanged); `web` recreated (healthy, restarts 0, 0 error lines); `.release-previous` = v0.1.17, `.release-current` = v0.1.18.
  Edge smoke: `/login` 200, `/single-story/abtc` 307, `/api/health` 200; the served chunks hold the new fallback note. Same day the VM rows
  were reloaded with the seam gap fill (OA-INC-18, tag `seam_gap_20261207`, +128 rows; backup `rows_backup_pre_seam_gap_20261207`).
  Tests 1030 passed (+5 env-gated live tests, pinned to the gap-filled rows: 141 id-less, 129 adopted, 12 in the fallback card), biome, tsc, build OK.
  Rollback: `OASUS_RELEASE_TAG=v0.1.17 docker compose -p oasus-v2 up -d --no-deps --no-build web` (user go). Visual check pending a real login.

### 2026-12-07: v0.1.17 (web only, deployed 2026-12-07) - Oct review tokens (D33) + RT Scan verdict on the AQH row (D32 / D34)

- User "yes go continue, implement semua fix-nya dan bawa ke VM". Tag v0.1.17 = b896afe (annotated); `git diff v0.1.16 v0.1.17 -- api deploy contracts`
  empty. Built on the VM like v0.1.16 (capped `oasus-build` 4 GiB for the build, back to 2 GiB; EXIT 0, crypto_live healthy). api / edge retagged
  v0.1.16 -> v0.1.17 (container IDs unchanged); `web` recreated (healthy, restarts 0, 0 error lines); `.release-previous` = v0.1.16,
  `.release-current` = v0.1.17. Edge smoke: `/login` 200, `/single-story/abtc` 307, `/api/health` 200; the served chunks hold the `shadowvoid` class.
  Ships D32 (RT Scan moved to the 0SP row, undeployed since 2026-12-05), D33 (`#shadowVoid` status class, EZreg / FSP marker pill, no stray `|`
  pill) and D34 (the normal xPip row of a split pair shows `fail RT - {RT Scan}`, the AQH row the real verdict). Rollback:
  `OASUS_RELEASE_TAG=v0.1.16 docker compose -p oasus-v2 up -d --no-deps --no-build web` (user go). Visual check pending a real login.

### 2026-12-05: v0.1.16 (web only, deployed 2026-12-05) - StoryChar one pill per char (D31 follow-up 2)

- User: "char seperti FrA2-cMR AC atau 1.SP cMCE harusnya satu kesatuan, jadi dibuat satu pill; pembatasnya adalah jika sebelumnya pakai
  '|'". v0.1.15 split each char on spaces (Set Story `StoryAction`); now each char is ONE `TokenPill` (verbatim, role from the
  shared rule: a char holding `xPip` is info). Width stays 400 px (longest char 46 characters of 11 px mono fits).
- Tests: Biome clean, tsc clean, vitest 72 files / 901 tests, Playwright `single-story` 10 / 10 (free ports).
- Deploy (user "yes go deploy, commit dan push"). Tag v0.1.16 = 5bfa57b (annotated); `git diff v0.1.15 v0.1.16 -- api deploy contracts`
  empty. Built on the VM like v0.1.15 (capped `oasus-build` 4 GiB for the build, back to 2 GiB; EXIT 0, crypto_live healthy, 0 restarts).
  api / edge retagged v0.1.15 -> v0.1.16; `web` recreated (healthy, restarts 0, 0 error lines; api and edge IDs unchanged);
  `.release-previous` = v0.1.15, `.release-current` = v0.1.16. Edge smoke: `/login` 200, `/single-story/abtc` 307, `/api/health` 200;
  the served `story-char` chunk no longer holds `story-action` (one TokenPill per char). Rollback: `OASUS_RELEASE_TAG=v0.1.15 docker
  compose -p oasus-v2 up -d --no-deps --no-build web` (user go). Visual check pending a real login.

### 2026-12-05: v0.1.15 (web only, deployed 2026-12-05) - StoryChar as Set Story token pills (D31 follow-up)

- User (screenshot v0.1.14): Single Story StoryChar was plain text while Set Story shows story-action pills ("di single tidak ada
  border, hanya pure text?"). StoryChar now renders each char (one per line) with the Set Story `StoryAction` component (token pills,
  `xPip` info, `#Set=N` primary ring, verbatim, full text as title); width 360 -> 400 px.
- Tests: Biome clean, tsc clean, vitest 72 files / 901 tests, Playwright `single-story` 10 / 10 (free ports).
- Deploy (user "yes go deploy, commit dan push"). Tag v0.1.15 = 27e34d8 (annotated); `git diff v0.1.14 v0.1.15 -- api deploy contracts`
  empty. Built on the VM like v0.1.14 (capped `oasus-build`, 4 GiB for the build then back to 2 GiB; EXIT 0, crypto_live healthy, 0
  restarts). api / edge retagged v0.1.14 -> v0.1.15; `web` recreated (healthy, restarts 0, 0 error lines; api and edge IDs unchanged);
  `.release-previous` = v0.1.14, `.release-current` = v0.1.15. Edge smoke: `/login` 200, `/single-story/abtc` 307, `/api/health` 200;
  the served chunk with `story-char` holds `token-pill`. Rollback: `OASUS_RELEASE_TAG=v0.1.14 docker compose -p oasus-v2 up -d
  --no-deps --no-build web` (user go). Visual check pending a real login.

### 2026-12-05: v0.1.14 (web only, deployed 2026-12-05) - Single Story Tag + StoryChar compact (D31)

- User: "tail · not in Prezone yet" / "carry · not in Prezone yet" too long, pushing the other columns right; "Prezone, Postzone tidak perlu
  di ganti"; StoryChar should not show "|" but the Set Story story-action layout (one char per line). Single Story only; TSP Log unchanged.
- Tag: grey state `noPZ` (`abbr` title "not in Prezone yet", MC card legend `noPZ = not in Prezone yet N`); Prezone / Postzone unchanged;
  width 264 -> 152 px. `tail · Postzone` is real: an MC that started before 17:00 and runs past 01:00 the next day (Sept: aeth MC
  d2eba954 and fxbtc MC 0c801667, trading day 27-28 Sep, 29 Sep 01:07-06:41 ET; aeth / fxeth 21-22 Sep MCs, 23 Sep 01:15 ET).
- StoryChar: one B char per line, names verbatim, raw value (with ` | `) as the cell title; width 560 -> 360 px. Display only.
- Tests (TDD, RED first): Biome clean (372 files), tsc clean, vitest 72 files / 901 tests, Playwright `single-story` + `tsp-log` 19 / 19
  on free ports (`E2E_PORT=3105 E2E_GATE_PORT=3106`: a dev server on local :3000 serving the old dashboard made the default run reuse it and
  fail all 10 Single Story tests; not a code failure).
- Deploy (user "yes go deploy, commit dan push"). Tag v0.1.14 = b78254f (annotated); `git diff v0.1.13 v0.1.14 -- api deploy contracts`
  empty. Built ON THE VM like v0.1.13: checkout detached at v0.1.14, capped builder `oasus-build` (cpuset 2-3) memory cap 2 -> 4 GiB for the
  build, `nice -n 19 ionice -c3 docker buildx build --builder oasus-build --load -f web/docker/Dockerfile -t oasus-web:v0.1.14 web` (EXIT 0,
  peak load 4.7, available memory >= 10 GiB, crypto_live healthy, 0 restarts), cap set back to 2 GiB. api and edge retagged v0.1.13 ->
  v0.1.14; `web` recreated (healthy, restarts 0, 0 error lines; api and edge container IDs unchanged); `.release-previous` = v0.1.13,
  `.release-current` = v0.1.14. Edge smoke: `/login` 200, `/single-story/abtc` without a session 307, `/api/health` 200; the served
  chunks contain `noPZ` and `story-char`. Rollback: `OASUS_RELEASE_TAG=v0.1.13 docker compose -p oasus-v2 up -d --no-deps --no-build web`
  (user go). Visual check pending a real login.

### 2026-12-02: v0.1.13 (web only, deployed 2026-12-02) - Chart legend hides like the TelemetryDesk (D30)

- User: "buat menjadi legend yang bisa di hide seperti TelemetryDesk", "auto hide by default". The legend is a card panel ("Legend",
  X to hide), hidden by default; the chart toolbar has a "Legend" toggle; the choice persists (`localStorage` `oasus-chart-legend`).
  The TradingView credit moved under the chart so it stays visible while the legend is hidden.
- Tests: Biome clean (372 files), tsc clean, vitest 72 files / 890 tests, Playwright 58 / 58 (new: hidden by default, toggle, X,
  kept after a reload, axe clean), production build OK (one old Turbopack warning: `process.exit` in `instrumentation.ts`); light +
  dark screenshots checked (hidden and open).
- Deploy (user "continue sampai deploy"; then "Build di VM saja"). The Mac build failed: the Mac disk was full (126 MiB free of 460 GiB,
  Docker Desktop stopped answering). The user chose to build on the VM: VM checkout detached at v0.1.13 (= bda069f, tag annotated);
  capped builder `oasus-build` (cpuset 2-3) memory cap raised 2 GiB -> 4 GiB for this build (2 GiB had thrashed for web at v0.1.6), `nice
  -n 19 ionice -c3 docker buildx build --builder oasus-build --load -f web/docker/Dockerfile -t oasus-web:v0.1.13 web`; peak load 3.67,
  available memory never below 9.6 GiB, builder peak about 2 GiB, crypto_live healthy with 0 restarts throughout; cap set back to 2 GiB
  afterwards. api and edge retagged v0.1.12 -> v0.1.13 (`git diff v0.1.12 v0.1.13 -- api deploy` empty); `web` recreated (healthy, restarts
  0; api and edge IDs unchanged); `.release-previous` = v0.1.12, `.release-current` = v0.1.13. Edge smoke: `/login` 200 (valid
  certificate), `/chart` 307, candles without a session 401, 0 web error lines; the served chunks contain `oasus-chart-legend` and "Hide
  legend". Rollback: `OASUS_RELEASE_TAG=v0.1.12 docker compose -p oasus-v2 up -d --no-deps --no-build web` (user go).

### 2026-12-02: v0.1.12 (api + web, deployed 2026-12-02) - candle spread and chart credit (D29)

- User: show the latest spread per candle; Polygon has none, take it from MT5 (answer 1b: fx and amarkets shown, Polygon not
  borrowed); move or hide the TradingView logo. Archive facts (System A Sept 2026 CSVs): peth / pbtc spread column empty;
  fxeth 10..447, fxbtc 161..9950, aeth 260..310, abtc 0..1 (0 on 43,184 of 43,185 minutes) points.
- DB (`new_main_dashboard`): `load_candles_m1.py` reads the MT5 `spread` (whole number >= 0, poly NULL, report "spread rows"
  = 172,769); migration `085_add_candles_m1_spread.sql` (+ down) adds `spread integer NULL` with CHECKs; README runbook steps 7-8
  (fill from the COPY file, refuses on row / OHLC mismatch). Local proof on a throwaway Postgres 14; NOT applied to the VM.
- API: `spread` = the spread of the bucket's last stored minute; the column is probed per request (`pg_attribute`), so the
  route answers before 085 (`spread: null`) and after it without a restart. Contract `CandleV2.spread` (integer | null),
  synthetic fixtures updated, web types regenerated.
- Web: OHLC readout, hover card and inspector show `Spread N pt`, `—` for a missing MT5 value, `no spread (Polygon)` for peth /
  pbtc; legend explains it. In-canvas TradingView logo off; credit link "Charts by TradingView Lightweight Charts" in the legend
  (ADR 0008 amendment).
- Tests: migrations pytest 194 passed; Go gofmt / vet clean, golangci-lint 0 issues, `go test -race` 28 packages ok, integration
  (`-tags=integration`, throwaway Postgres 18) ok; contract lint valid (10 old warnings), fixtures-verify PASS; Biome clean,
  tsc clean, vitest 72 files / 886 tests, Playwright 57 / 57 (chromium + gate-on), production build OK; light + dark screenshot
  checked (fxbtc hover card `Spread 206 pt`).
- Deploy (user "go push / go deploy / go execute", 2026-12-02). DB first: VM preconditions (259169 rows, no spread column, oasus_ro
  SELECT only); 085 dry-run clean, apply COMMIT; fill dry-run COPY 259169 / UPDATE 172769 / ROLLBACK (0 kept); fill COMMIT UPDATE
  172769; verify aeth 31 Aug 22:49 ET 260, fxbtc 31 Aug 20:00 ET 204, peth NULL, 0 poly rows with spread, 0 MT5 rows without. Tag
  v0.1.12 = b8ffdaf (annotated). Both images built on the Mac (linux/amd64, `desktop-linux` builder), shipped with `docker save | ssh
  docker load`; VM checkout detached at v0.1.12 (`git diff v0.1.11 v0.1.12 -- deploy` empty); edge retagged v0.1.11 -> v0.1.12. `api`
  recreated first (healthy, `postgres reachable`, 256 MiB, read-only, user 65532, restarts 0); smoke from the web container: aeth 1 Sep
  tf 15 = 96 bars all with spread (first 260), aeth tf 1 31 Aug 22:49 ET spread 260 open 2460.24, fxbtc 31 Aug 20:00 ET 204, peth tf 1
  = 1260 bars all spread null (12:37 ET open 2420.6 close 2425.77), abtc Sept tf 240 = 180 bars spread 0, > 31 days 422, unknown chart
  404; fxbtc 31 Aug-1 Sep tf 15: 84 / 84 bars carry the last minute's spread (the first minute differs in 80). Then `web` recreated
  (healthy, restarts 0; edge ID unchanged); `.release-previous` = v0.1.11, `.release-current` = v0.1.12. Edge (https, port 3000):
  `/login` 200 (valid certificate, also from outside), `/chart` without a session 307 to login, candles without a session 401; 0 web
  error lines, 0 api 5xx. The user saw the new legend live. Rollback: `OASUS_RELEASE_TAG=v0.1.11 docker compose -p oasus-v2 up -d
  --no-deps --no-build api web` (user go); 085 down only with its own go (R7).
  Note: port 3000 on this Mac answers `{"detail":"Not Found"}` for `/api/*` (the old dashboard through the SSH tunnel), so smoke the v2
  edge at `https://<edge host>:3000` (host from `docker logs oasus-v2-edge-1`).

### 2026-12-02: v0.1.11 (web only, deployed 2026-12-02) - Chart detection workbench (D28)

- User: implement the UX of `pipeline_detection_chart_workbench.html` on the Chart page, current theme. Built: clean candles; Cycle lane and
  SST / PIPE lane in two empty lightweight-charts panes with a DOM overlay; toolbar (candle size, live OHLCV readout, layer pills with
  counts, Cycle family filter `?cycle`, Reset zoom); hover card; docked Pinned bar inspector (every record and field verbatim, empty fields
  folded with a count, copy MC, pin the TpPdL origin bar, Prev / Next, `[` `]`); marker table tabs `?layer`, search `?q`, MC / TpPdL# /
  TpPdLtime / MR columns, row click pins. Decision D28, ADR 0008 amendment, PRODUCT.md `/chart` row.
- Bugs found in the e2e run and fixed: the lane panes collapsed (pixel `setHeight` before the first layout; now stretch factors), the lane
  overlay painted under the library canvases (container `z-0`, overlay `z-10`), the chart squeezed next to the inspector with the
  TelemetryDesk open (container query, docks right from 64rem).
- Council (3 lenses, skeptic per lens): 23 raw findings, 19 upheld, merged into 14 fixes, all applied (TpPdL #n pill label, strip origin of
  the pinned bar, clipboard guard on plain http + message reset, bridge hidden with the Cycle layer, Escape scoped to the workbench, table
  rows with aria-current and a full label, coarse-pointer targets incl. the shared Segmented, readout with chart + trading day, pane
  separators locked, memoised counts and table callbacks, pin kept while candles load, double-click no longer pins).
- Tests: Biome clean (368 files), tsc clean, vitest 71 files / 876 tests, Playwright 56 / 56 (chromium + gate-on), production build OK.
  Local e2e note: port 3000 on this Mac is the SSH tunnel to the VM; run e2e with `E2E_PORT=3210 E2E_GATE_PORT=3211`.
- Deploy (user "go deploy v0.1.11"): image built on the Mac (linux/amd64, tag v0.1.11 = 78fb8e6), shipped with `docker save | ssh docker
  load`; VM checkout detached at v0.1.11; edge and api retagged v0.1.10 -> v0.1.11; `web` recreated (healthy, RestartCount 0; edge and api IDs
  unchanged); `.release-previous` = v0.1.10, `.release-current` = v0.1.11. Smoke: public `/login` 200, `/chart` without a session 307 (to
  login), candles without a session 401, 0 error lines in the web log.
- Open: visual check with a real login on real (denser) VM data, touch devices.

### 2026-12-02: release v0.1.10 (web only) - Chart bar tooltip, Cycle markers, legend (D27)

- Tag v0.1.10 = commit 258fbec (annotated). Content: hover tooltip on a Chart bar (chart, trading day, bar time ET, OHLC and every SST / PIPE /
  Cycle record on the bar), click to pin, new "Cycle" layer (`TpPdL`, `MRnE`, `MRn+0`, `MCEND`, `cMCE`), legend. Web only, no API or DB change.
- Tests before release: vitest 852 passed, chart e2e 7/7 (axe clean), Biome + tsc clean, build OK. Council: 16 raw findings, 8 upheld, 5 fixes applied.
- Deploy (user "go deploy v0.1.10"): image built on the Mac (linux/amd64), shipped with `docker save | ssh docker load`; VM checkout detached at
  v0.1.10; edge and api retagged v0.1.9 -> v0.1.10; `web` recreated (healthy; edge and api IDs unchanged); `.release-previous` = v0.1.9,
  `.release-current` = v0.1.10. Smoke: public `/login` 200, candles route without a session 401, 0 error lines in the web log.
- Open: visual check with a real login (hover + pin, Cycle labels, light / dark, touch).

### 2026-12-01: release v0.1.9 (api and web) - candles route, Chart page, Max CAP (ET clock for times)

- Tag v0.1.9 = commit 1b868ca (annotated). Content: `/api/v2` with `GET /api/v2/pairs/{chart}/candles` (D23, table `candles_m1`), Max CAP fields
  `max_cap` / `max_cap_cum` on the sst records (D25 / D26), Chart page on `lightweight-charts` 5.3.0 (D24, ADR 0008), Set Story Max CAP column.
- DB first (new_main_dashboard migrations, user "go" each, dry-run first): 080 `candles_m1` + candle load 259,169 rows (Sept 2026, 6 charts, 35 missing
  minutes, MT5 volume NULL), 081 `sst.max_cap` / `max_cap_cum` with CHECKs, 082 backfill of 34 Sept rows (7 InV). `sst` stays 1139 rows. Next migration: 083.
- Deploy (details in [deployment/go-api-deploy-plan.md](deployment/go-api-deploy-plan.md), v0.1.9 bullet): `api` recreated first (healthy), `web` second
  (healthy), edge retagged, release files v0.1.8 -> v0.1.9. Smoke: public `/login` 200, candles route without a session 401, v2 candles OK
  (peth 1 Sep 12:37 ET open 2420.6 close 2425.77), v1 serves 34 Sept rows with `max_cap` (example: fxbtc / abtc, trading day 25-26 Sep, 26 Sep 09:22 ET,
  V 22.8, Sigma 0).
- Process lesson (R4 slip, nothing printed or stored): one session command ran `grep` on the VM file `deploy/.env` with output discarded. Get the edge
  hostname from `docker logs oasus-v2-edge-1`, never from `.env`.
- Open:
  - Visual check of the Chart page and the Max CAP column with a real login (operator).
  - The v1 parity golden test is still red: the VM `sst` drifted (1139 rows vs the 1159-row fixture snapshot). Unchanged by this release.
  - `anaconda3` was removed on purpose by the user; this Mac uses a uv / venv Python 3.10.

### 2026-11-29: Single Story / TSP Log keep their original content; all pipeline columns, zone tags, frozen headers

- The swap of 2026-11-29 (commit 360ea93) was a misreading of the operator and is reverted: `/single-story/[chart]` is the per-chart
  MC page again, `/tsp-log` is the all-charts transaction table, `/pipeline` redirects to `/tsp-log`. Nav order unchanged.
- Both pages show Tag, then Time, CrossNum, MR, MC_id, EntryType, ExitType, AQnum, AQGTAtype, Action, Route, TpPdLnum,
  TpPdLtime (two columns; extras such as DomainName after them); the all-charts page keeps Chart after Tag. Tag shows
  `Prezone` / `Postzone` from `zoneOf` for rows that are not grey, besides the grey tags, with a `tail` / `carry` prefix where it applies.
- Column headers are frozen (`components/column-strip`, sticky below the top bar, shared fixed widths, synced sideways scroll).
- Gates after the revert: biome, tsc, vitest 758/758, e2e 47/47 (run on ports 3100/3101 because a tunnel may hold 3000).
- Go API flipped on 2026-11-28 23:35 UTC (see `docs/deployment/go-api-deploy-plan.md`).

### 2026-11-28 (malam): redeploy lokal + `verify-local-stack.mjs`

- Image `oasus-web:local` dibangun ulang (`compose.local.yaml`, arm64) dan container `oasus-v2-local-web-1` dibuat ulang, healthy,
  upstream `http://host.docker.internal:8798/api/v1` (mock fixture `scripts/mock-api.mjs`, PID 38677, port 8798).
- Skrip baru `scripts/verify-local-stack.mjs` (Playwright, tanpa secret): 5 halaman x light/dark x range default/eksplisit
  (`?start=&end=`), pada 1440 dan 390 px. Run pertama menemukan tiga masalah produk, semuanya diperbaiki (test dulu):
  1. React #418 di `/tsp-log` dan `/chart` dengan range eksplisit (zona dari cache klien, HTML server tanpa zona): gate `useIsHydrated`.
  2. Overflow horizontal 62 px di `/tsp-log` pada 390 px (sub-baris KPI `truncate` tanpa `max-w-full`): kelas ditambah di `Tile`.
  3. Selector nav skrip terlalu lebar (ikut `nav[aria-label=Chart]`): dipersempit ke `nav[aria-label="Primary"]`.
- Run akhir: 20 kombinasi, 0 kegagalan. Screenshot diperbarui (gitignored). Detail: `test-reports/2026-11-28-ui-port.md`.

### 2026-11-28: UI port (v13 layout, hybrid tokens), council fixes, local Docker redeploy

- Ported the v13 mockup layout and interaction model: one top-bar nav (Set Story, Single Story, TSP Log, Chart, Setting), no
  sidebar, no bottom dock; TelemetryDesk right panel (hideable, persisted, pair filter mirrors the legend chips); Set Story
  with auto-expanded chart groups, "merge all charts" mode sorted by time with pair-tinted rows, HH:MM time column plus a
  context ref (chart, trading day, full date + time) on every row; grey only for pipeline rows in the Prezone window before
  the chart entered Prezone or inside a running MC (2026-11-29: a row whose own TpPdLtime is already a same-day Prezone clock is Prezone, not grey: 8 Sep 455 rows, 19 grey -> 0; a row without its own TpPdLtime takes the latest one of the same MC above it); carry and tail rows tagged; Setting page (theme, density, auto-expand,
  grey toggle, default mode and layout, pair colours, reset filters).
- Council review: 81 raw findings, 72 upheld after adversarial verification; fixes applied in the commits of this day.
- Decisions D19-D22 recorded in [DECISIONS.md](DECISIONS.md); ADR [0007](adr/0007-hybrid-design-system.md) amends ADR 0005.
  D19: clock values are used as-is and labelled ET. D20: no row or MC caps. D21: hybrid design system. D22: KPI strip.
- Local Docker stack rebuilt and redeployed (`deploy/compose.local.yaml`, mock on :8798); evidence in
  [test-reports/2026-11-28-ui-port.md](test-reports/2026-11-28-ui-port.md). `scripts/screenshots.mjs` now covers `/tsp-log`,
  `/chart`, `/setting`.
- Open:
  - D19 conflicts with F-080 / D16 ("sst is UTC"). UNVERIFIED on the VM: the user is asked to check read-only which clock the
    `sst` and pipeline timestamps use. All Prezone records fall in clock hours 18-00 and Postzone in 01-16, which supports ET.
  - Screenshots (light and dark) await the user's approval; the P1 approval is NOT given.
  - GitHub CI has not run on these changes.

### 2026-11-27: local Docker deploy, P0 security fixes (fail-closed gate), D16 test

- Local Docker stack (`deploy/compose.local.yaml`, project `oasus-v2-local`) deployed on the dev Mac. It is not the VM; P4 stays NOT STARTED.
- Disk incident: free space fell to about 9 GB during Docker builds. Check `df -h /` before each build.
- Screenshots (light and dark) are generated from the fixture mock. They await the user's approval. The P1 screenshot approval is NOT given.
- P0 fixes, each test-first:
  - The proxy matcher no longer skips requests that carry `next-router-prefetch` or `purpose: prefetch` (a client can send them). `requireSession()` repeats the check in the `(dashboard)` layout, and `axiosServer` sends no upstream call without a session.
  - D6 is fail-closed: cross-field env rules, a runtime check in `src/instrumentation.ts`, `:?` guards in `deploy/compose.yaml`, a `deploy.sh` pre-check. The opt-out is `FRONTEND_AUTH_DISABLED=true` in development only.
  - P4 exposure: `web` publishes on `${OASUS_WEB_BIND:-127.0.0.1}`; the target is a TLS reverse proxy.
  - New tests: `hasValidSession`, `proxyRequest` (401, 405, 502, 504, encoded traversal), env rules, instrumentation, a Playwright `gate-on` project with a generated dummy password, `forbidOnly` in CI, and the D16 UTC-label test.
- Docs: D4, D6, D14, D16 recorded in [DECISIONS.md](DECISIONS.md); P0, P2, P3 wording fixed above; parity baseline now 889 with 22 Sep = 42.
- Open: `deploy/scripts/smoke.sh` sends no session cookie, so its BFF checks get 401 behind the gate. GitHub CI has not run on these changes.

### 2026-11-27: P1 work done, reference/design/planning session closed, handoff to the deployment PC

- P1 work:
  - Web cleanup: rule 3 homes; server loaders + `HydrationBoundary` on every data route; D10 legacy marker.
  - D16 time basis on F-080: market `time` is the local wall clock (New York / UTC-6 / UTC-3); sst and pipeline are UTC.
  - Fixture mock API, `dev:mock` and the screenshot harness (D18).
  - Gates: biome, tsc, 346 vitest, build, playwright 21/21, fixtures PASS.
- Open P1 items (the deployment PC does them): the first GitHub CI run and the user's screenshot approval.
- Handoff audit (5 auditors plus a council, CONDITIONAL GO) closed these items:
  - deploy scripts made executable;
  - `MIGRATION-BLUEPRINT.md` and `RISKS-AND-BUGS.md` (incl. `DASH-INC-001`) persisted;
  - `DESIGN.md` / ADR 0005 equal `tokens.css`, and the fonts are stated correctly (Geom through `next/font/google`, so
    the VM build needs outbound HTTPS);
  - ARCHITECTURE has a "not adopted from the reference" table;
  - hub `NEW-PC-SETUP` lists bun and Playwright.
- Next session: [prompt/PROMPT-NEW-DASHBOARD-DEPLOY-PC.md](prompt/PROMPT-NEW-DASHBOARD-DEPLOY-PC.md) (S0 baseline, then S1 P1 close-out). All planning and deployment docs: [deployment/](deployment/README.md).

### 2026-11-27: P0 closed (registry, VM facts, snapshot fixtures, decisions)

- The hub `tools/workspace/repos.json` now lists this repo as the sixth required repo (D17, user). Hub docs and shared rules
  say "six repos". This repo now receives the `docs/workspace/` mirror and the shared rules, and `CLAUDE.md` imports
  `@docs/workspace/START-HERE.md`.
- Read-only VM facts (PG 18.0, `public.sst`, networks, ports, compose projects) and the drift of 5 non-secret files are in
  [reports/2026-11-27-p0-vm-facts.md](reports/2026-11-27-p0-vm-facts.md). `deploy/env.example` now holds the network names.
- The fixtures are now a dated snapshot:
  - `capture-fixtures.mjs` writes `INDEX.json.snapshot`, and `verify-fixtures.mjs` recomputes the counts and compares
    them. Optional pin: `OASUS_EXPECTED_SEPT_TOTAL`.
  - They were re-captured after sst 076/077: Sept 889, whole table 1159, Zone 1 1158, pipeline Sept 11,266.
  - The anchor fxeth 7-8 Sep 02:55 still has 3 records (None / None / `#dePrio`).
- The API default schema is `public` (the VM table is `public.sst`); its search_path is `public`.
- Decisions D6 (password gate), D8 (winners behind a flag) and D11 (git-tag deploy) are DECIDED. D13 now includes Redis
  `:6379`.
- Gates: see [test-reports/2026-11-27-p0.md](test-reports/2026-11-27-p0.md).

### 2026-11-26: repo scaffold, contract and fixtures

- Repo renamed to `new_oasus_dashboard`, monorepo layout decided (ADR 0001).
- Root docs (README, CLAUDE, AGENTS, ARCHITECTURE, CONTEXT, PRODUCT, DESIGN, CHECKLIST, REDEPLOY), repo config
  (`.gitattributes`, `.editorconfig`, `.dockerignore`, `.trivyignore`, `.pre-commit-config.yaml`, Makefile).
- `contracts/openapi.yaml`: 14 v1 GET paths (incl. `/`, `/health`) + 3 planned v2 paths, RFC 9457 `Problem`.
  Redocly CLI 1.34.3 lint: valid, 9 warnings (`operation-4xx-response` on v1 routes that answer 200 `success:false`).
- Fixtures: `scripts/capture-fixtures.mjs` run once against the live FastAPI (read-only GET, concurrency 2):
  165 requests, 165 ok, 0 failures. `scripts/verify-fixtures.mjs`: RESULT PASS; Sept 2026 sst = 891; whole table 1161;
  Zone 1 = 1160; pipeline Sept = 11,266 (peth 2262, pbtc 1923, fxeth 1819, fxbtc 1714, aeth 1849, abtc 1699).
- ADRs 0001-0006, runbooks (local-dev, deploy-vm, parity-check), deploy skeleton, GitHub workflows, `.claude/`.
