# F-052 — Phase D coverage: cold oracle extended to all 6 pairs; B26.1 drift is UNIVERSAL

**Status:** ✅ ground-truthed (S121 Phase D coverage). Harness parameterized (committed; gate unaffected).
Diagnostic truthiness-flips RUN then REVERTED (gate 14/14, zone_processor clean). No faithfulness code changed.
**Repo:** main_aqsingle (System B). Extends F-051; addresses D-007 single-pair coverage caveat.

## Harness now multi-pair (committed)
`feed_compare_clean.py` → `main(pair="peth")` + `PAIR_CFG` (6 pairs × poly/amarkets/fx, ETH_SR/BTC_SR) +
CLI arg (`python3.10 …/feed_compare_clean.py <pair>`). `run_feed_compare()`/the gate call `main()` with the
peth default → **gate unchanged (14/14)**. All 6 pairs run cleanly (9964 AQlogic calls each).

## Complete 6-pair baseline cold-oracle map (System B `is not None` vs JUNE monolith)
| Pair | platform | Overall | Z0 | Z1 | Z1.1 | Z3 | Z6 | None | Z1 SVAcnt | Z3 SVAcnt |
|---|---|---|---|---|---|---|---|---|---|---|
| peth | poly | 78.8% | 70.2 | 83.0 | 92.3 | 24.3 | 100 | 99.5 | 100% | 100% |
| pbtc | poly | 73.0% | **100** | 49.9 | 63.6 | 47.9 | 100 | 97.4 | 0% | 44% |
| aeth | amarkets | 81.1% | 70.5 | 43.1 | 83.8 | 91.7 | 100 | 99.2 | 0% | 80% |
| abtc | amarkets | 89.5% | **99.2** | 19.1 | 94.7 | 66.2 | 100 | 98.9 | 0% | 35% |
| fxeth | fx | 62.7% | 46.9 | 14.4 | 99.7 | 51.0 | 100 | 97.9 | 0% | 42% |
| fxbtc | fx | 79.8% | **100** | 70.5 | 74.8 | 48.7 | 100 | 98.6 | 0% | 38% |

## Findings

### 1. The B26.1 `checkActiveMRMC` drift is UNIVERSAL (all 6 pairs, all 3 platforms)
Identical signature everywhere: Z6=100%, None~98%, **Z1 `SVAcnt`=0% / Z3 `SVAcnt` partial**, cluster
depressed. Truthiness-flip PROVEN on 3 pairs spanning all platforms — closes the cluster + SVAcnt to ~100%:
- peth (poly): 78.8→90.9 · pbtc (poly): 73.0→**99.1** (Z1/Z3 SVAcnt 0%/44% → **100%/100%**) ·
  fxeth (fx): 62.7→76.3 (Z1/Z3 SVAcnt 0%/42% → **100%/100%**).
⇒ the cluster gap (incl. the HARD field `SVAcnt`) is **not a System B bug** — System B's `is not None` is
faithful to the APRIL golden; the cold oracle understates it because it runs the drifted JUNE monolith.

### 2. ⚠ The cold gate's HARD `SVAcnt`=100% is PETH-SPECIFIC (does NOT generalize)
peth is the ONLY pair where `SVAcnt` matches June (100%); the other 5 have **Z1 `SVAcnt`=0%** vs June
(drift). So `test_feed_compare_parity`'s HARD assertion (`SVAcnt`=100%), calibrated on peth, would FAIL on
the other 5 pairs vs June — even though System B is faithful (April). **Multi-pair cold-gating must either
(a) compare the flip-corrected "System-B-as-June vs June" (isolates non-gate residual), or (b) use per-pair
FLOORs.** Do NOT "fix" SVAcnt toward June (= the S65 regression, D-007).

### 3. The Z0 `cMR-id` residual is ETH-pair-specific (F-051 generalized)
BTC pairs: Z0 **99.2–100%** (pbtc, abtc, fxbtc) — no residual. ETH pairs: Z0 **46.9–70.5%** (peth, aeth,
fxeth) — the cMR-id SET-lifecycle residual (F-051). Under the flip the residual persists and VARIES:
pbtc ≈0, peth moderate, **fxeth large** (Z0 46.9 / Z1 59.5 / Z3 74.8 even gate-matched). It is the F-043
coupled cMR-id lock lifecycle (24 engine SET sites) — drift-suspected (FLOOR field) but pair-varying;
definitive classification needs the F-043 coupled multi-site treatment (not isolated — L-188).

## Bottom line (answers (a) + (b))
- **(a) Coverage:** the drift decomposition GENERALIZES across all 6 pairs / 3 platforms. The B26.1
  `checkActiveMRMC` drift (cluster + SVAcnt) is universal; System B is faithful to the April golden on it.
  The cold gate as written is peth-calibrated and needs flip-correction / per-pair FLOORs to extend.
- **(b) cMR-id residual:** ETH-pair-specific, in the F-043 coupled lock lifecycle, pair-varying (largest on
  fxeth). Drift-suspected; classifying/fixing it is the F-043 coupled effort, NOT an isolated fix.
- **No faithfulness code changed; gate 14/14; 6+ wrong-fixes avoided across A–E.** System B is faithful to
  the April canonical spec; the cold-oracle deficit is overwhelmingly documented June version drift.
