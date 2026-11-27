# main_crypto OOP Refactor — Scorecard

> Honest, evidence-based assessment of the OOP refactor vs `docs/main_crypto/OOP-REFACTOR-PLAN.md`.
> Last updated: Session 115 (2026-06-15). Parity ground truth = `main_crypto` vs `reference_main_crypto`
> (May 2025 full-output, 5-col), measured via `main_crypto/tests/compare_output.py`.

## Headline

- **~15% of the OOP refactor complete.** Only **Step 1 of 10** (TrackerQuery) is genuinely done.
- Current architecture is **a procedural monolith split by import seams, not OOP**. The "route
  classes" (`cap_route.py`, `mag_f01/2/3.py`) are thin delegators (28–95 LOC) wrapping giant
  mixins (`_cap_handlers.py` 1,439 L; `_magroute_main.py` 1,291 L; etc.).
- **Dual-run per-function verification (MANDATE 1/3) applied only to Step 1.** HLOC, cross,
  C1–C6, F01/F02/F03 are verified ONLY at end-of-pipeline output level (5-col parity), which is
  exactly what MANDATE 1 warns against. This is why parity is *visible* (~45%) but *not localized*.

## Per-step / per-component scorecard

| Component | Plan step | OOP extracted? | Dual-run per-fn? | Score |
|---|---|---|---|---|
| TrackerQuery | 1 | ✅ single source of truth | ✅ 17 cases (Session 115) | **85%** |
| RowEmitter | 2 | ❌ still mixin `_row_emitters.py` (330 L) | ❌ | 30% |
| MagF02 | 3 | ❌ delegator → `_f02_rr.py` (960 L) | ❌ | 20% |
| MagF03 | 4 | ❌ delegator → `_f03_route.py` (767 L); F-013 zombie open | ❌ | 18% |
| CapRoute | 5 | ❌ delegator → `_cap_handlers.py` (1,439 L) | ❌ | 18% |
| MagF01 | 6 | ❌ delegator → `_magroute_main.py` (1,291 L) — biggest parity lever | ❌ | 15% |
| Delete mixins | 7 | ❌ | — | 0% |
| HlocProcessor | 8 | ⚠️ exists in `indicators/` but "Partial" | ❌ | 40% |
| CycleState / drop GlobalState | 9 | ❌ singleton still present | — | 5% |
| Polars harness | 10 | ❌ still Pandas | — | 0% |

**Weighted total ≈ 13–18%.**

## 5-col parity baseline (Session 115, pre-Step-1)

| Pair | 5-col match | Note |
|---|---|---|
| ABTC | 46.3% | |
| AETH | 38.7% | |
| FXBTC | **5.8%** | dormant — F-013 zombie (different root cause than abtc) |
| FXETH | 47.8% | |
| PBTC | 47.1% | |
| PETH | 44.7% | |

## Testing posture

- **400 tests collected; 398 pass, 2 fail** (pre-existing test-isolation failures: global tracker
  state leaks across `test_cap_tracks_purged_on_f02_mcend.py` + `test_pipeline_pair_state_reset.py`).
- Tests concentrate on **route behaviors** (magroute/cap/f02/f03) + **end-to-end parity**
  (`test_parallel_parity.py` 145 KB). **No dedicated bottom-up unit tests** for HLOC, cross, or C1–C6.
- 6-pair coverage exists at output level (parametric parity) but parity is low and FXBTC is dormant.

## Recommended correction (open decision)

The plan order is **top-down** (routes first, HLOC at Step 8). MANDATE 1 + the goal of localizing
the ~45% gap argue for a **bottom-up rebuild order**: HLOC → cross → C1–C6 → F01/F02/F03, dual-running
EACH function against `reference_main_crypto` before moving up. This pinpoints the first diverging
function instead of only observing a low end-to-end number. **Decision pending with user.**

## Step 1 — what was actually done (Session 115)

- Wrote `test_step1_trackerquery_dualrun.py` (17 cases) proving `TrackerQuery.track_active` /
  `.track_active_tppdl` are byte-identical to the legacy mixin path across reference-derived scenarios.
- Rewired 7 production call sites (`_cap_handlers.py` ×3, `_magroute.py`, `_f02_rr.py`,
  `_magroute_main.py` ×2) to call `TrackerQuery` directly.
- Converted `MagrouteBuildersMixin._magroute_track_active` / `._track_active_tppdl` into thin
  delegations to `TrackerQuery` (single source of truth; full deletion deferred to Step 7).
- Full suite stayed 398/2 (zero regressions; the 2 fails are pre-existing).
- Parity re-measure: NOT cleanly re-run (pipeline regen environment was unstable — multiple
  orphaned/hung `run_a_to_b_may2025.py` processes racing on `rows/`). Logic proven byte-identical
  via the 17-case dual-run, so 5-col parity cannot change; a clean regen+measure is still owed.

## Foundation verification (Session 115) — bottom-up dual-run

User-directed bottom-up audit. Each layer runs BOTH the refactored code and the actual
`reference_main_crypto` code on the SAME input and diffs every candle. **47 regression tests, green.**

| Layer | Result | Test |
|---|---|---|
| npy input (6 pairs) | ✅ byte-identical (sha256) | inline check |
| SR lines (6 pairs) | ✅ identical: mainSR/nextR/nextS/nnextR/nnextS/mainSRi + `_lines` | `test_sr_orginal_main_parity.py` (extended) |
| MACD + Signal (6 pairs) | ✅ identical per-candle | `test_macd_signal_parity.py` (new) |
| Cross detection (6 pairs) | ✅ identical per-candle | `test_cross_parity.py` (new) |
| Cycle/route output (C1–C6 + F01/F02/F03/Cap) | ⏳ DIVERGES — the ~45% gap lives here | next phase |

**Decisive localization:** input, SR, MACD/Signal, and cross all match exactly, so the entire
5-col parity gap is isolated to the cycle/route layer (`process()` and below). The next phase is a
minute-by-minute `process()` dual-run that finds the first diverging candle per pair.

Non-obvious: main_crypto has TWO cross functions — production `cross_pure()` faithfully ports the
reference's last-match-wins `if` (not elif) semantics; the legacy `cross()` (elif) is NOT faithful
but is OFF the production path. Don't "fix" cross() into the pipeline.
