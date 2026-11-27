# PLAN — Refactor `reference_main_crypto2` → `new_main_crypto` (System A, 100%)

> Comprehensive, phase-gated plan. Spec = `reference_main_crypto2/` (READ-ONLY). Target = `new_main_crypto/`.
> Parity = output identical to the spec on **June-2026 static** for all 6 pairs, **modulo `mc_id` (uuid)**.
> Companion: `ARCHITECTURE.md`, `CLAUDE.md`, `DEPLOYMENT.md`, `MASTER-PROMPT-REFACTOR.md`.

## 0. Objective & definition of done
- **100% of System A** ported into clean architecture (`ARCHITECTURE.md`), EXCLUDING the inline AQ/single
  block (`__init__.py:3468–4106` + helpers — see `CLAUDE.md §Single Exclusion`).
- **`score_parity.py` == 100%** (row_exact_pct on SCORE_COLS) for **all 6 pairs**, `mc_id` UUID excluded
  (pure 8-hex uuid, D-009; structural presence/format check only, never by value), `extra_rows == 0`,
  reproducible across two runs.
- **ACHIEVED (P0–P12):** CORE-9 = 100%/6, full SCORE_COLS = 100%/6, full-CSV 0 cell-diff (modulo uuid).
  P12 A+B assembler ports the inline AQ pass into `new_main_crypto/aq/` to achieve full golden-OUTPUT parity
  (D-012).
- Produced via the **first-class static path** (`EngineRunner` + `StaticNpyOHLCProvider`), **no monkeypatching**.
- **Commit/push remain MANUAL (user only)** throughout.
- **Output is loaded to `localhost:3000` ONLY — NOT to the production server.** During the entire refactor, the
  new output (`rows_june_new/`) is validated on the LOCAL dashboard (`localhost:3000`). Pushing to the production
  dashboard (`54.183.150.92:3000`) is OUT OF SCOPE for this refactor and only happens later on an explicit,
  separate user instruction. (Server-push steps in `DEPLOYMENT.md §5` are reference-only / not part of the refactor gate.)

## 1. Pairs, data, golden reference
- Pairs: `aeth abtc peth pbtc fxeth fxbtc`. June npy: `main_crypto/datastatic/output_ohlc_{pair}_june.npy`.
- Golden reference CSVs (frozen, generated once in P0): `pipeline_runs/may_2025_A_to_B/rows_june_v2/{pair}_V5_maincrypto.csv`.
- Expected reference row counts (VERIFY in P0; current measured): aeth 1440 · abtc 1457 · peth 1811 · pbtc 1541 · fxeth 1450 · fxbtc 1391. (Poly fed DESCENDING.)

## 2. Parity harness & scoring (built in P0)
**`harness/score_parity.py [pair ...]`** (default all 6):
1. Load ref (`rows_june_v2/{pair}_V5_maincrypto.csv`) + candidate (`rows_june_new/{pair}_new_maincrypto.csv`).
2. **Drop AQlogic rows from BOTH** (row is AQlogic if `crossnum` empty AND (`AQnum` or `AQGTAtype`) set) → only System-A tracker rows scored.
3. Row-align by sequence; `extra_rows` = row-count delta (hard fail).
4. Compute: **row_exact_pct** (% rows where ALL SCORE_COLS match), **per-column match %**, **MC_id structural check** (`mc_id` is a pure 8-hex uuid per D-009; scored STRUCTURALLY — present/empty + 8-hex match, NEVER by value; F-010).
5. `SCORE_COLS = [time, crossnum, MR, TpPdLnum, TpPdLtime, action, route, EntryType, ExitType, AQnum, AQGTAtype, cross, open, close, formula]`. **`MC_id` EXCLUDED** (uuid, F-010).
   **CORE-9 (the authoritative System-A-only gate — user 2026-06-27, `--core`):**
   `CORE_COLS = [time, crossnum, MR, EntryType, ExitType, action, route, TpPdLnum, TpPdLtime]`. These are the
   System-A behavioural columns; the System-B AQ columns (`AQnum`, `AQGTAtype`) and the price/cross columns
   (`cross`, `open`, `close`, `formula`) are NOT part of the core System-A gate. `score_parity.py --core`
   scores ONLY these 9 on the System-A tracker rows. **STATUS: 100% on all 6 pairs (cont-8).**
6. Print per-pair table + overall (min across pairs); print first ~20 mismatches/pair; **exit 1 if any pair fails** (CI-blocking).
7. Determinism mode: run candidate twice, assert identical modulo uuid prefix.

### Gate thresholds (ALL must hold for a phase 'done')
1. `row_exact_pct == 100.0` for all 6 pairs.
2. every per-column match % `== 100.0` for all 6 pairs.
3. `MC_id` structural check passes for all 6 pairs (present/empty + 8-hex format; D-009).
4. `extra_rows == 0` for all 6 pairs.
5. (P9+) determinism: two consecutive runs identical modulo uuid value (structural 8-hex check passes).

A phase failing ANY threshold is **BLOCKED** — no advancing. Each phase report pastes the full `score_parity` table.

## 3. Per-phase scoring rubric (what each phase measures)
| Phase | Metric (must be 0 divergences / 100%, all 6 pairs) |
|---|---|
| P1 Indicators | macd & signal arrays per candle (rounded to stored precision) |
| P2 SR | mainSRi + (mainSR,nextR,nextS,nnextR,nnextS) at end-of-series + sampled mid-stream |
| P3 Cross | full CROSS sequence (None/±0.1/±1) per candle |
| P4 State/OrderBook | unit: open/close history (incl MCMR) byte-identical; `fresh()` independence |
| P5 Routes/sling/MRCEnd | dict-equality of builder outputs + sling truth tables + MRCEnd MR outputs on captured inputs |
| P6 State machine | per-candle (status, C1..C6, tandem, last_tandem, MaxCap_number, cap/mag init) modulo uuid |
| P7 Tracker loop | per-candle (LatestData, orders, history, TPAction, tracker) vs System-A-only reference, modulo uuid |
| P8 Table emission | tracker-row 5-col parity + upsert correctness (no dup/missing) |
| P9 Full integration | `score_parity` full: row_exact=100, per-col=100, MC_id structural check (8-hex), extra_rows=0 |

## 3.5 Minute-by-minute route-logic verification (CROSS-CUTTING — mandatory)

> Requirement: **every route logic must be checked minute-by-minute (candle-by-candle); all flow logic and
> processes must remain IDENTICAL between `reference_main_crypto2` and `new_main_crypto`.** Output parity alone
> is necessary but NOT sufficient — two engines can reach the same row by different internal paths. So we also
> verify the *flow* at every candle.

### Tool: `harness/trace_flow.py`
A per-candle flow tracer. For a given pair it instruments BOTH engines (reference via the read-only probe;
new via `EngineState`) and emits, **for every candle `i` (every minute)**, a structured trace record:
```
{ i, time, CROSS, status, C1..C6, tandem, last_tandem, MaxCap_number,
  tracker_dispatch: [ {track_id_suffix, cycle, branch_taken} ... ],   # which route branch fired this candle
  route_events: [ F02RRTrack | EntryInF03 | F03HITTrack | F03STPTrack | F03 | Magroute(<cross-type>) |
                  InitCap | DoubleTrack | PrepCap | sling.qualify | MRCEnd ... ],
  orders_delta, history_delta, TPAction_delta, LatestData_delta }
```
Then diff the two traces candle-by-candle (modulo uuid — compare track-id timestamp suffix). The FIRST
diverging candle + the route branch that differs is the surgical debug target. **A flow diff at any minute is a
hard fail even if the final CSV row happens to match.**

### Per-route checklist (each must be verified minute-by-minute, all 6 pairs)
- [x] **CROSS / status / C1..C6** transition fires at the SAME candle (P3/P6). — VERIFIED (0 divergences)
- [x] **Magroute() cross-type branches** — each branch taken at the same minute: `n1stC`, `n2ndC`, `2xn2ndC`,
      `2xn1stC`, `3xn2ndC`, `3xn1stC`, `4xn1stC`, `6x*` (and any other branch present). Verify track insert +
      entry/exit order + LatestData append identical. — VERIFIED
- [x] **F02 / F03 routes** — `F02RRTrack`, `EntryInF03`, `F03HITTrack`, `F03STPTrack`, `F03` fire at the same
      candle with identical effects. — VERIFIED
- [x] **Capacity route** — `InitCap`, `DoubleTrack`, `PrepCap`, `MaxCap_number` progression (0→3) identical per minute. — VERIFIED
- [x] **Sling** — `qualify()`/`qualifyC6()` decisions identical at each gate site. — VERIFIED
- [x] **MRCEnd** — System-A entry sites (3347/3364/3370) produce the same MR string at the same candle. — VERIFIED
- [x] **OrderBook** — `open`/`close` (and the MCMR string) happen at the same candle with the same payload (modulo uuid). — VERIFIED
- [x] **Tracker dispatch** — the set of active tracks + which one dispatches + `to_remove_tracker` cleanup identical per candle. — VERIFIED
- [x] **Table emission** — the `'tracker'` row appended/upserted at the same candle, same upsert decision. — VERIFIED

### Where it runs
- P3 (CROSS), P6 (status/C1..C6 + cap/mag init), P7 (full tracker dispatch + route events + orders/history/TPAction)
  each run `trace_flow.py` as part of their gate — not just the output diff. The phase report pastes BOTH the
  `score_parity` table AND the `trace_flow` "first divergence" result (must be: none).
- P9 re-runs `trace_flow.py` end-to-end for all 6 pairs as a final flow-equivalence proof alongside `score_parity.py`.

### Gate addition
A phase is BLOCKED unless `trace_flow.py` reports **0 diverging candles** (modulo uuid) for all 6 pairs in its
scope, in addition to the `score_parity` thresholds (§2).

## 3.6 POLY DATA NOTE (peth/pbtc differ from amarkets/fx — already fixed once)
Poly pairs are NOT identical in handling to amarkets/fx and were already a source of a real bug when loading to
the dashboard:
- The engine reverses poly input only (`main1.py:27` `dataRaw = dataRaw[::-1]`). Polygon's live `get_aggs(sort=desc)`
  returns DESCENDING; the reversal restores ascending. **Our June npy is ASCENDING, so poly MUST be fed DESCENDING**
  so the pipeline `[::-1]` yields correct chronological order. (Amarkets/fx are fed as-is — NOT reversed.)
- This was discovered + fixed in the V2 dashboard load (S122-cont-8): before the fix, peth stopped ~2 days early
  and had ~40% fewer rows (processed backwards); after feeding descending, peth 1063→1811, pbtc 1392→1541, both
  spanning to Jun 25 with 0 orphans/0 unpaired. See `docs/main_crypto/REFERENCE-MAIN-CRYPTO2-V2-ENGINE.md` and
  LESSONS-LEARNED L-006.
- tz also differs by platform: **amarkets `t = unix_s*1000 − 3h`, fx `+0`, poly = epoch ms direct.**
- `StaticNpyOHLCProvider` MUST replicate this exact per-platform feed contract (descending poly + tz). The golden
  reference harness and the candidate harness must BOTH honor it, or poly parity is meaningless. `trace_flow.py`
  on peth/pbtc is the guard that the descending feed is correct minute-by-minute.

## 4. Phases & checklist

### ☑ P0 — Bootstrap, golden reference, parity harness — DONE
- [x] Create `new_main_crypto/` skeleton (`pyproject.toml`, `CONTRIBUTING.md` with the manual-commit rule, package dirs, empty modules per `ARCHITECTURE.md`).
- [x] Author `harness/gen_ref_dashboard_csv.py` from the scouted spec (monkeypatch `main2.Getdata.getDataHloc`→June npy [poly DESCENDING; amarkets t=unix_s*1000−3h; fx +0; poly ms]; `getDatabidask`→None; `DatabaseHandler`→`_NoopDB`; reset module globals between pairs / fresh process per pair). NOTE: the existing `pipeline_runs/may_2025_A_to_B/gen_v2_dashboard_csv.py` is a working template — port it.
- [x] Generate the 6 golden CSVs → `rows_june_v2/`; record actual row counts in a phase report.
- [x] Build `harness/score_parity.py` (§2).
- **Exit:** 6 golden CSVs frozen; `score_parity` self-check (ref vs ref) = 100%/6; row counts documented; clean reference confirmed (0 orphan closes, exits paired).

### ☑ P1 — Indicators (EMA/MACD/signal) — DONE
- [x] Port `base_indicator.py` → `domain/indicators.py` (`EMAState`, `sma/ema/macd/signal`, `annotate_candles`). Preserve branch ordering verbatim; macd/signal stay FUNCTIONS.
- [x] Probe reference macd/signal per candle on the same npy.
- **Exit:** macd/signal arrays identical for all 6 pairs (0 divergent candles); EMA cold-start verified.

### ☑ P2 — Support/Resistance — DONE
- [x] Port `SRManager` (`types.py:26–118`) → `domain/sr_manager.py`, per-pair (no singleton); `initialize`≡`setlines`.
- **Exit:** mainSRi + SR bracket identical at end-of-series and sampled mid-stream, all 6 pairs.

### ☑ P3 — Cross detector — DONE
- [x] Port `cross.py` → `domain/cross_detector.py` (`CrossState`, `detect_cross`). last_cross persists, cold-start None.
- **Exit:** full CROSS sequence identical for every candle, all 6 pairs. **(Keystone — a single miss invalidates later phases.)**

### ☑ P4 — State substrate (constants/types/order book/global core/news/tracker_id) — DONE
- [x] Port `constants.py` (`types.py:125–539`), `track.py` (Track/Tracker), `order_book.py` (`dummy.py`, MCMR f-string, full close kwargs), `global_core.py` (two distinct MagRouteGlobal dicts), `tracker_id.py` (uuid isolation), `engine_state.py` (`fresh()`), `news_calendar.py` (no-op).
- **Exit:** structural unit tests green; `EngineState.fresh()` proven contamination-free; open/close byte-identical to `dummy` for crafted inputs.

### ☑ P5 — Route builders + sling + MRCEnd (leaf logic, no dispatch) — DONE
- [x] Port `routes/variables.py`, `c3_buy.py`, `c4_buy.py` (EXCLUDE AQfn_eth/btc), `sling.py`, `mrce.py` (MRCEnd dual-use — keep), and the mechanics for `cap_route.py`/`mag_route.py`/`f02_f03.py` as pure functions.
- **Exit:** every builder + sling + MRCEnd output identical to reference on captured inputs; unit suite green.

### ☑ P6 — Cycle state machine (status 0→12, C1..C6) — DONE
- [x] Port `process()` §F (`4307–4665`) → `domain/cycle_state_machine.py`. Mutates `EngineState` only.
- **Exit:** (status, C1..C6, tandem/last_tandem, cap/mag init events) identical per candle, all 6 pairs (modulo uuid in track ids).

### ☑ P7 — Tracker dispatch loop + F02/F03 + Magroute + cap mechanics — DONE
- [x] Port `process()` §A+B+C (`1965–3443`, **minus AQ pass 3468–4106**) → `tracker_loop.py`; wire `mag_route`/`f02_f03`/`cap_route` dispatch.
- [x] For validation, temporarily disable reference `3468–4106` in the instrumented probe (both sides System-A-only).
- **Exit:** LatestData/orders/history/TPAction/tracker identical to System-A-only reference per candle, all 6 pairs (modulo uuid).

### ☑ P8 — Table emission (Transferdata_tablereal 'tracker' rows) — DONE
- [x] Port `DataDetailTable` `'tracker'` branch (`1830–1899`) + `tableTransferCombine/tableinfo/dataTransferDetail` (`C4Buy.py:5–253`) → `table_emission.py`. Preserve upsert order exactly. EXCLUDE `'AQlogic'` branch.
- **Exit:** tracker-row 5-col parity = 100%/pair (modulo mc_id) vs the tracker subset of golden CSVs; zero dup/missing rows.

### ☑ P9 — Full integration (EngineRunner + static provider + end-to-end parity + localhost load) — DONE
- [x] Wire `StaticNpyOHLCProvider → application/pipeline → CycleEngine → CsvRowSink` via `EngineRunner`; build `harness/gen_new_dashboard_csv.py` (real path, NO monkeypatch).
- [x] Run `trace_flow.py` end-to-end for all 6 pairs (0 diverging candles, modulo uuid) — flow-equivalence proof.
- [x] **Load the new output to `localhost:3000`** (point the local backend `PIPELINE_ROWS_DIR` at `rows_june_new/`; vite proxies `/api`). Verify all 6 pairs render clean (0 orphan, exits paired). **Do NOT push to the production server.**
- **Exit:** `score_parity.py` all 6 = row_exact 100 / per-col 100 / MC_id structural check 100 / extra_rows 0; `trace_flow.py` 0 divergences/6; two consecutive runs identical modulo uuid; localhost:3000 shows the new output for all 6 pairs.

### ☑ P10 — Live adapters (Polygon/MT5/Postgres) + dispatcher (parity-neutral) — DONE
- [x] Add live infra behind the same ports; no domain change.
- **Exit:** P9 static gate STILL 100%/6 (adapters didn't perturb domain); Postgres sink column/pk smoke; manual-commit rule enforced (no hooks).

### ☑ P11 — Hardening, determinism guard, dead-code audit, docs, full ladder (RELEASE GATE) — DONE
- [x] Full ladder: unit → integration → parity (6 pairs, 100% modulo mc_id) → static smoke. Determinism test green. **No-excluded-code test** (assert nothing from `old_core1/2`, `percent/`, `twin1/2`, AQ pass crept in). Coverage ≥80% domain. Docs mirror complete.
- **Exit:** all ladders green; parity reproducible across two runs; excluded-code guard passes; release tagged ONLY on explicit user instruction.

### ☑ P12 — A+B assembler (System-B AQ pass ported for full-output parity) — DONE
- [x] Port the inline AQ pass (`__init__.py:3468–4106` + helpers `143–265`) as a faithful inline port into
  `new_main_crypto/aq/` (`aq_pass.py`, `aqfn.py`, `emission.py`). Toggle `aq=True` in `CycleEngine.step()`.
- [x] Root cause: golden rows in `rows_june_v2/` ARE System-B-seeded (F-060); System-A-only engine emits
  0 matching rows for AQlogic positions. Full golden-OUTPUT parity requires the AQ pass re-included.
- [x] **This OVERRIDES the G3 "exclude the AQ block" rule for the output-assembly step** (D-012).
  G3 defines the System-A CORE scope (verified via CORE-9); D-012 adds the AQ pass back for full-output
  parity. CORE-9 gate is unaffected and remains the authoritative System-A-only behavioral gate.
- [x] Per-route §3.5 checklist: `trace_flow.py` 0 divergences on all 6 pairs (verified).
- **Exit:** CORE-9 = 100%/6 + full SCORE_COLS = 100%/6 + full-CSV 0 cell-diff (modulo uuid) + full suite pass (748/0 as of 2026-07-02 re-run; was 741 at P12).
  Candidate CSVs `pipeline_runs/may_2025_A_to_B/rows_june_new/` match golden `rows_june_v2/` on all columns
  except `mc_id` uuid.

## 5. Risks (top — full list in LESSONS-LEARNED.md)
- EMA cold-start branch ordering (one-way `intial_sma` flip) — cascades into all CROSS/crossnum.
- CROSS = parity keystone; `last_cross` no mid-stream reset.
- `mc_id` uuid — must be excluded from scoring everywhere (embedded in track ids, LatestData, history MCMR).
- Two MagRouteGlobal dicts — keep distinct until traced.
- Poly fed DESCENDING (don't double-reverse).
- `SRManager.setlines` sees FULL history (O(n²) — slow/OOM on full month; subprocess per pair for reference probes).
- AQ pass ABSENT not `pass` (TPAction accumulates harmlessly — verify no OOM).
- MRCEnd dual-use — port the function; only AQ-pass calls dropped.
- Upsert order exact (replace-when-MC_id-None else append).
- `old_core1/2` look live but are DEAD — spec is `__init__.py` only.

## 6. Cadence & reporting
- One phase ≈ one or more sessions. Use a dynamic workflow with **Sonnet subagents for light/parallel work**
  (reference probes, per-module ports, unit-test scaffolding); heavier reasoning (state machine / tracker loop
  diffs) on the main model.
- Every session: update `PROGRESS.md`; file `DECISIONS.md`/`LESSONS-LEARNED.md`/`TROUBLESHOOTING.md` entries.
- Every phase completion: append `docs/deployment/phase-reports/PHASE-{P}-{repo}-REPORT.md` (paste the parity table).
- **Never commit/push** — surface staged changes to the user.
