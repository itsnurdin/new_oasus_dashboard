# Master prompt: Max CAP (system C) + TradingView-style candle Chart (system A data)

> Written 2026-12-01. Supersedes the "Open questions" of `PROMPT-MAX-CAP-SYSTEM-C.md` (answered below, decisions D23-D26).
> Spec for one multi-repo change. Every VM write (migration, data load, compose up) is prepared as a command and run only
> after the operator's fresh "go" (R16). Discovery evidence: workflow `maxcap-chart-discovery` (2026-12-01, read-only).

## Launcher (paste as-is)

```
GO. Jalankan docs/prompt/PROMPT-MAXCAP-AND-CANDLE-CHART.md (repo new_oasus_dashboard) end-to-end. SAFE mode, gold-prod:
contract first, TDD, /council review dengan refute round, /next-action di akhir tiap fase, /grill-me (AskUserQuestion)
hanya untuk keputusan operator baru. Workflow dinamis: Sonnet/Haiku untuk pengecekan ringan, model utama untuk logic
engine C dan chart. VM read-only (R16): migration, load candle, dan deploy disiapkan sebagai command dan dijalankan
setelah "go". Jangan buka .env/key (R4). Laporan Bahasa Indonesia; setiap baris data menyebut chart + hari trading +
tanggal/jam.
```

## Operator decisions (2026-12-01)

| Id | Decision | Choice |
|---|---|---|
| D23 | Candle source | New Postgres table `candles_m1` in DB `forex`, loaded from the System A 1-minute archive (`new_main_crypto/data_source/sept_2026/csv/*_sept2026_ohlc.csv`) by a guarded migration flow. The Go API reads it with SELECT. Later months are added by the same loader. |
| D24 | Renderer | `lightweight-charts` (TradingView, Apache-2.0), exact pinned version `5.3.0` (verify on npm before install), attribution logo kept on. ADR required. Replaces the price layer of the custom canvas; the canvas code that becomes dead is removed in the same change. |
| D25 | Max CAP meaning | Both: `max_cap` = the per-event V printed today in `{MaxCap +V}` / `{InV MaxCap +Vp}` (V = max(AC,0), inversion max(-AC,0)); `max_cap_cum` = the running `maxcap_sum` (or `inv_maxcap_sum` for an inversion row) right after that event, i.e. progress toward the CAP-01 goal 25p / CAP-02 goal 17.5p. |
| D26 | Max CAP scope | Written by the engine (system C) only on the rows that print the token (FrA AC rows; 34 VM rows Sept 2026, 7 of them InV). Every other row NULL (dashboard shows a dash, never 0). Sept 2026 is backfilled by migration after a dry-run listing chart + trading day + time per row. |

## Facts this spec relies on (verified 2026-12-01)

- A archive: 1-minute OHLC, Sept 2026 only. peth/pbtc (Polygon) `time_utc,open,high,low,close,volume,vwap,transactions,spread`, real UTC.
  fxeth/fxbtc (MT5 fx) label = UTC (engine offset 0). aeth/abtc (MT5 amarkets) label = UTC+3 in Sept (engine offset -3 h,
  `static_npy_ohlc.py:33`); the CSV header "UTC+2" is wrong for Sept. MT5 files miss a few minutes (43185-43198 of 43200):
  gaps are shown as gaps, never filled.
- Proof of alignment: peth A row 2026-09-01 12:37 ET = candle 16:37 UTC; fxeth 13:10 ET = 17:10 label; aeth 2026-08-31 22:49 ET = label 2026-09-01 05:49.
- VM: no OHLC table exists; `*_result` tables hold sparse open/close event rows (never use them as candles; never build a candle from B open/close).
- sst rows and pipeline rows use the stored clock labelled ET (D19). Candles must be served on the same ET clock so markers sit on the right bar.
- Max CAP token: `aqset_story` `tokens.maxcap` / `tokens.inv_maxcap`, attached by `formatter._maxcap_for` on FrA AC rows; running sums `maxcap_sum` / `inv_maxcap_sum` in `reducer.py`. `SstRow` has 13 columns, no max_cap.
- Highest migration: `079` in `new_main_dashboard/backend/migrations/`. Go API has no `/api/v2` mount yet (`route.APIPrefix`).

## Work plan

1. **Contract** (`contracts/openapi.yaml`, lands first)
   - sst record (v1 and v2 schemas): optional `max_cap`, `max_cap_cum`, type `["number","null"]`; v1 clients ignore them.
   - `/api/v2/pairs/{chart}/candles`: `tf` enum `[1,5,15,60,240]` default 15. Buckets are aligned to the trading-day start
     17:00 ET. `time` = bucket open, ET clock `YYYY-MM-DD HH:MM:SS`. OHLC aggregation: first open, max high, min low,
     last close, sum volume (null if all null). A bucket with no minute is absent (gap), never synthesised.
     `from`/`to` are trading-day dates; the window is `[from-1 17:00 ET, to 17:00 ET)`. At most 31 trading days (422).
     `meta` adds `first` and `last` (ET clock of the earliest and latest stored minute of the chart, or null).
     The table missing → 503 Problem "price feed not loaded". An empty window → 200 with `data: []`.
   - Synthetic fixtures for the new fields and candles; golden v1 fixtures keep their provenance. `make contract` and
     `make fixtures-verify` green.
2. **DB** (`new_main_dashboard/backend/migrations/`, user-run on the VM)
   - `080_create_candles_m1.sql`: `candles_m1(chart text, ts timestamptz, open numeric, high numeric, low numeric, close numeric, volume numeric NULL, source text, PRIMARY KEY (chart, ts))`, CHECK on chart ids and high >= low; down file; SELECT grant for the role the Go API uses (verify the role name read-only; do not widen any other grant).
   - Loader `load_candles_m1.py`: reads the A CSVs, converts each source to a true UTC instant (poly as-is, fx +0, amarkets
     -3 h for Sept; refuses any month without an explicit offset rule), validates (no duplicate minute, high >= max(open,close),
     low <= min(open,close)), and writes a COPY file plus a dry-run report (rows per chart, first/last ET, gap count).
     Idempotent (`ON CONFLICT DO NOTHING` via a staging table). pytest for every conversion boundary.
   - `081_add_sst_max_cap.sql`: `ALTER TABLE sst ADD COLUMN max_cap numeric NULL, ADD COLUMN max_cap_cum numeric NULL` + down.
   - `082_backfill_sst_max_cap_sept.sql`: generated from the system C output by `gen_sst_from_c.py` (or a sibling
     generator); updates only those two columns, matched on the row identity the 13c runbook uses; prints the
     34-row preview (chart, trading day, ET time, story_action, max_cap, max_cap_cum). Dry-run `BEGIN..ROLLBACK` first.
3. **System C** (`new_main_aqset_story-`, TDD): `SstRow` gains `max_cap`, `max_cap_cum` (None by default), set by the
   formatter where the token is printed; CSV writer appends the two columns at the end. Table tests: tSP holder, dePrio
   holder, iSP inversion, ShadowVoid (None), V = 0 (+0 token → 0, not None), cumulative crossing 25p / 17.5p. Full suite and
   golden report green; every one of the 13 existing columns byte-identical on the Sept replay (parity diff empty).
4. **Go API** (read-only): first `/api/v2` group (keep every v1 test and parity test green); module `pairs/candles`
   (dto, handler, service, repository, README, tests incl. 404/422/503); aggregation in SQL with `date_bin` anchored at
   17:00 ET and `AT TIME ZONE 'America/New_York'`. sst repository selects `max_cap`, `max_cap_cum` only when the column
   exists (checked once at start), else serves null, so API and migration can ship in any order.
5. **Web**: `lightweight-charts@5.3.0` (exact), ADR + DECISIONS rows; client-only component (dynamic import, ResizeObserver,
   cleanup); ET clock mapped to fake-UTC seconds (one helper, unit-tested on 16:59/17:00 and DST days); colours read from
   CSS tokens at runtime and converted to rgb (no literals, theme switch re-applies); sst/pipeline markers via
   `createSeriesMarkers`; tf selector 1/5/15/60/240; empty and 503 states named per chart + trading day; the marker table
   stays as the accessible fallback; works under the production CSP (nonce, strict-dynamic, no eval). `maxCapOf` shows
   `max_cap`, plus `max_cap_cum` as "Σ x / 25p" (17.5p for InV) next to it; CSV export gains both columns. Docs: PRODUCT.md
   /chart row, DESIGN.md chart line, remove the unused `recharts` dependency if nothing imports it.
6. **Review**: /council (requirements, correctness and time basis, security and R-rules, a11y and tokens) with a refute
   round; fix survivors; full ladders: web check, typecheck, vitest, e2e (`E2E_PORT=3100`); api gofmt, vet, lint, `go test
   -race`; C pytest + golden report; migrations pytest.
7. **Release** (each step a fresh "go"): backup → 080 + candle load → 081 → 082 dry-run then apply → api image → web image.
   Rollback: previous image tags; migrations are additive (down files exist, not needed for readers).

## Acceptance

- Chart page: real candles for all 6 charts for every Sept 2026 trading day, sst/pipeline markers on the correct bar
  (spot-check peth 1 Sep 12:37 ET open 2420.6 close 2425.77), tf switch, zoom/pan, light + dark, no console CSP error.
- Max CAP column: 34 Sept rows show V (and Σ), all other rows a dash; values equal the glossary token on every one of the 34 rows.
- No other sst column changed; v1 clients and the old dashboard unaffected. All ladders green, counts reported.
