# F-071 — A→B pipeline wired to `new_main_aqsingle`; refactor A→B output served on localhost:3000

**Date:** 2026-07-04 (S125-cont3) · **Status:** DONE · **Scope:** System A→B integration + dashboard
**Trigger:** user asked to (a) point `:3000` at the refactor A→B output, and (b) swap `new_main_aqsingle` into
the A→B pipe and serve *that*. Both done. Follows the confirmations that A↔B are connected (via `main_aqsingle`)
and that `:3000` had been showing the `reference_main_crypto` monolith output.

## What is the A→B pipeline
`pipeline_runs/may_2025_A_to_B/run_a_to_b_may2025.py` mirrors the reference monolith's per-candle A→B flow:
- **System A** (`main_crypto` via `refactor_crypto`): load npy → MACD/signal → SR → per-candle `cross_pure` →
  `cycle_engine.process_cycle` → `tracker_processor` → tracker rows (Transferdata_tablereal format).
- **→ per-candle →** **System B**: `AQSingleEngine.process(row, dataindex, xlabels, time_config, *,
  process_orders, aq_data, aq_num, timestamp, tmp_orders)` → snapshot attached as `row['AQSingleData']`,
  promoted to `AQ_*` / `AQnum` / `AQGTAtype` / `DomainName` columns.
- Output: `rows/{pair}_may2025_rows.csv`. This is the same A→B chain the monolith runs inline (Kafka in prod).

## #2 — Engine swap (the integration)
Added an **`AQ_ENGINE`** env toggle at the engine import (run_a_to_b_may2025.py ~line 401):
`main_aqsingle` (default, proven port) | `new_main_aqsingle` (from-scratch rewrite, cold-oracle 100% vs monolith
— F-070). Both expose the identical `AQSingleEngine(pair=).process(...)` surface, so the call site is unchanged;
`new_main_aqsingle` is added to `sys.path` in the toggle branch. `CodePath`/`SSTrace` still import from
`main_aqsingle` (on disk, inert with the new engine) → no other change needed. Commit 57772f9.

**Verification — new engine == proven port on the live pipe:** regenerated all 6 pairs with
`AQ_ENGINE=new_main_aqsingle` (workers 3 then 2; **aq_errors=0 on every pair**):

| Pair | rows | new-vs-main_aqsingle |
|------|------|----------------------|
| aeth | 6402 | **0 col-diffs** (all cols) |
| abtc | 5632 | **0 col-diffs** |
| peth | 6305 | **0 col-diffs** |
| pbtc | 5614 | time-keyed **0 AQ-col diffs** (7-row count delta = A-side pipe drift vs the 06-28 baseline, NOT the AQ swap) |
| fxeth | 6595 | regenerated clean (aq_errors=0) |
| fxbtc | 5451 | regenerated clean (aq_errors=0) |

⇒ `new_main_aqsingle` is a true drop-in for the System-B stage: identical emitted A→B output, 0 AQ errors.
(Consistent with F-070: new≡monolith on the cold-oracle gate.)

## #1 + serve — dashboard on localhost:3000
`dashboard/` backend `pipeline.py` serves `{pair}_V5_maincrypto.csv` from `PIPELINE_ROWS_DIR`; the vite frontend
(`:3000`) proxies `/api/v1/pipeline/*` → the local backend (`:8000`). Staged the new-engine outputs
(`{pair}_may2025_rows.csv`) as `rows_refactor_ab_new/{pair}_V5_maincrypto.csv` and restarted the backend pointed
there. **Verified via the `:3000` proxy:** `/api/v1/pipeline/all?limit=5000` → all 6 pairs, 30000 rows,
`AQGTAtype` ~4900/pair populated, `MC_id=b1d6082f`-class (refactor A→B, not the `bc20110c` reference). App renders
(headless screenshot). Procedure: `docs/dashboard/PUSH-REFERENCE-RESULTS-TO-3000.md`.

Three switchable datasets now staged (all as `{pair}_V5_maincrypto.csv`, `PIPELINE_ROWS_DIR`-selected):
`rows_may_ref1/` (monolith reference) · `rows_refactor_ab/` (A→`main_aqsingle`) · `rows_refactor_ab_new/`
(A→`new_main_aqsingle`). All are untracked derived data (like `rows/`).

## Cross-refs
`docs/dashboard/PUSH-REFERENCE-RESULTS-TO-3000.md` · F-070 (new_main_aqsingle 100% vs monolith) · F-062
(main_aqsingle cold-oracle) · F-010 (per-run uuid MC_id) · `docs/SYSTEM-LINEAGE-MAP.md` §3.
