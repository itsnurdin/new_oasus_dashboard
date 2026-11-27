# F-073 — new_main_crypto (A) + main_aqsingle (B) via row-replay; served on :3000

**Date:** 2026-07-05 (S125-cont5) · **Status:** DONE · **Scope:** cross-lineage A→B hybrid + dashboard
**Trigger:** user asked to serve `new_main_crypto` (System A) + `main_aqsingle` (System B) on `:3000`.

## The blocker that WAS true, and the path that works
Earlier finding: `new_main_crypto` with `aq=False` emits **0 tracker rows** (F-060; its A-side emission is gated
on its own inline B). That rules out an *engine-level* A-only handoff. BUT the `run_a_to_b` **OrdersAccumulator
reconstructs the System-B inputs FROM the emitted tracker-row columns** (action/EntryType/AQnum/MR/MC_id/route/
close/…) — all of which `new_main_crypto` (aq=True) DOES emit. So a **row-replay** works: take
`new_main_crypto`'s tracker CSV, replay each row through `OrdersAccumulator` + `AQSingleEngine.process()`.

New tool: `pipeline_runs/may_2025_A_to_B/tools/replay_A_into_B.py <src_dir> <out_dir> [pairs]`
(System-B selectable via `AQ_ENGINE` = `main_aqsingle` default | `new_main_aqsingle`). Sorts rows chronologically
(new_main_crypto CSV is unsorted), replays through the stateful accumulator + B engine, writes augmented rows.

## Result — new_main_crypto (A, rows_may_new) → main_aqsingle (B)
| pair | rows | AQ_cCycle | AQGTAtype |
|------|------|-----------|-----------|
| aeth | 2803 | 2742 | 2742 |
| abtc | 2623 | 2607 | 2607 |
| peth | 2237 | 2094 | 2076 |
| pbtc | 2124 | 2038 | 2038 |
| fxeth | 2696 | 2642 | 2642 |
| fxbtc | 2652 | 2636 | 2636 |

Staged to `rows_nmc_A_mainaqsingle_B/`; dashboard backend repointed (`PIPELINE_ROWS_DIR`); verified via the
`:3000` proxy (15135 rows, all 6 pairs, AQGTAtype populated; app renders). The `new_main_crypto` + **new**_main_aqsingle
variant is one flag away (`AQ_ENGINE=new_main_aqsingle`, spot-checked identical row counts).

## ⚠️ What this IS and ISN'T (honest framing)
This is a **HYBRID**: `new_main_crypto` refactors `reference_main_crypto2` (System A, ref2); `main_aqsingle`
refactors `reference_main_crypto`'s `aqsingle.py` (System B, ref1). The combination corresponds to **NO single
production reference**, so it **cannot be parity-gated against any golden** — it is an integration artifact for
visualization, not a validated pipeline. It is also a **lossy replay** (B inputs reconstructed from emitted rows,
not the authentic per-candle order state), lower fidelity than run_a_to_b's inline seam.

The coherent, gate-validated pipelines remain:
- `main_crypto` (A) + `main_aqsingle`/`new_main_aqsingle` (B) — single ref1 lineage (run_a_to_b, F-071).
- `new_main_crypto` (aq=True) alone — single ref2 lineage, A+B fused, 100% vs ref2 (F-064/F-072).

## Cross-refs
`pipeline_runs/may_2025_A_to_B/tools/replay_A_into_B.py` · F-060 (aq=False 0 rows) · F-071 (A→B wiring) ·
F-072 (golden≈ref2) · `docs/dashboard/PUSH-REFERENCE-RESULTS-TO-3000.md` · `docs/SYSTEM-LINEAGE-MAP.md`.
