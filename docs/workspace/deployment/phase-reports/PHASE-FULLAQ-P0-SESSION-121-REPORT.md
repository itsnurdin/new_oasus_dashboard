# PHASE FULLAQ-P0 / B34 — Session 121 Report

> System B (`main_aqsingle`) full-refactor run (`MASTER-PROMPT-REFACTOR-FULL-AQSINGLE.md`), under ultracode.
> Date: 2026-06-20. Scope: System-B parity vs the 6 golden CSVs (`reference_static_data_aqsingle/`), isolated.

## 1. Executive Summary

Started the full-`aqsingle.py`→System-B parity refactor. Completed **Phase P0** (establish the true
baseline + leverage ordering — the Session-44 status table was stale) and landed the **#1 leverage fix
(B34)**: Xpip `inf→None` output serialization.

- **Parity (compare_output.py all, exact-row %) — every pair up, none down:**

  | Pair | Before (P0 baseline) | After B34 | Δ |
  |---|---|---|---|
  | aeth | 50.1 | **68.4** | +18.3 |
  | abtc | 43.6 | **53.1** | +9.5 |
  | peth | 44.6 | **55.1** | +10.5 |
  | pbtc | 40.1 | **47.8** | +7.7 |
  | fxeth | 36.4 | **46.4** | +10.0 |
  | fxbtc | 45.7 | **54.2** | +8.5 |

  Average **+10.75 pts** from one faithful serialization-fidelity fix.
- **Tests:** L1 838→**844 pass / 0 fail / 1 skip / 7 xfail**; L2 integrity **47/47**. (L4 timestamp parity
  measures end-to-end against `pipeline_runs/` = System-A-capped, NOT the B measure — per master-prompt §5.)

## 2. Files Changed

| File | Repo | Change | Lines |
|---|---|---|---|
| `aq/engines/aq_single_engine.py` | main_aqsingle (nested) | add `import math` + `_sanitize_non_finite` helper; `snapshot()` sanitizes non-finite floats | +33 / −1 |
| `tests/test_b34_xpip_inf_serialization.py` | main_aqsingle (nested) | new TDD suite (6 tests) | +new |
| `docs/ECC/findings/F-041-*.md`, `F-042-*.md` | workspace | new findings | +new |
| `docs/ECC/PROGRESS.md`, `LESSONS-LEARNED.md` (L-195/L-196), `planning/main_aqsingle.md` | workspace | ECC updates | edits |
| `docs/main_aqsingle/PLAN-REFACTOR-FULL-AQSINGLE.md`, `PARITY-RESULTS-VS-REFERENCE.md` | workspace | P0 results + banner | edits |

Commits: `f4369e7` (main_aqsingle nested, pushed to origin/main) · `2312a32` (workspace docs, local-only).

## 3. Logic Refactored — Before vs After

**Monolith (spec, faithful in-memory):** `aqsingle.py:1194/1207/1212` (Zone6Check AQH), `:1311`, `:1450`:
`AQglobal['AQcnt']['Xpip'] = inf` — an in-memory sentinel the next `VA2Validation` collapses to `None` via
`PreTotal+Xpip+VA1num >= 20` (`:592-594`).

**Before (port):** `snapshot()` returned `copy.deepcopy(self._state)` verbatim → emitted `Xpip=inf` on
~1046 rows, but the golden CSV (production's *serialized* output) shows `None` (`float('inf')` is invalid
JSON/JSONB). 462 rows in peth diverged on Xpip alone.

**After (port):** `snapshot()` returns `_sanitize_non_finite(copy.deepcopy(self._state))` — recursively
maps `inf`/`-inf`/`nan` → `None` in the OUTPUT only; `self._state` keeps `inf` so the next-candle VA2
threshold sentinel stays behaviorally faithful (R5). This mirrors production's JSON serialization.

## 4. Testing Report

- TDD: RED (3 failing inf→None assertions) → GREEN (6/6) → full ladder.
- L1 `pytest main_aqsingle/tests/`: 844 passed / 1 skipped / 7 xfailed / 0 failed (+6 new).
- L2 `integrity_check.py`: 47/47.
- L3 `compare_output.py all`: see table §1.

## 5. Bugs Found and Fixed

| ID | Root cause | Fix |
|---|---|---|
| B34 | Output snapshot emitted in-memory `Xpip=inf`; production serializes `inf→None`, so golden CSV never has `inf` | `_sanitize_non_finite` at the `snapshot()` output boundary (F-041) |

## 6. Non-Obvious Discoveries (→ LESSONS-LEARNED)

- **L-195:** a monolith in-memory sentinel (`Xpip=inf`) is serialized to `None` in the stored output — match
  the OUTPUT contract, not the in-memory value (generalizes F-001). Zero-regression when the reference never
  contains the sentinel.
- **L-196:** a read-only investigation agent batch misdiagnosed FrA (init `0` is faithful per spec line 56,
  NOT "warm-start only") and cMC-id (compare_aq already prefix-matches → diffs are lock-VALUE, not
  truncation). Verify every agent fix against the LIVE spec (L-194); scrutinize harness-edit proposals.

## 7. Known Issues / Deferred Items

Next roots (F-042, corrected, leverage-ordered, **re-verify each**): SVAcnt double-fire (prove spec
mutual-exclusivity first) → FrA wrong-branch (port SvAFrAZone-vs-FSP discriminator) → GTAtype/IsoSafe
recompute (after FrA) → cMC-id lock-value bug → Z1.1↔Z3 cascade (gated on ShadowSS-AQH) → MRFlag/
resetDataGlobal lifecycle (last). The remaining `engine=inf → ref=num` Xpip rows (251 peth) are a separate
recompute bug.

## 8. Next Phase Preview

P1/P2 leverage loop per F-042. Target: each independent root via TDD in-loop, re-measuring
`compare_output.py all` with no regression, toward the ≥95%/zone/pair DoD.

## 9. Checklist Verification

- [x] TDD (RED→GREEN), faithfulness verified vs spec (R5)
- [x] Monolith untouched (R3/R13); standalone (no main_crypto import)
- [x] Test ladder run (L1/L2/L3); results recorded (R12)
- [x] ECC updated: PROGRESS, planning, findings, lessons (R8/R11)
- [x] Docs mirror updated (PLAN-REFACTOR, PARITY banner) (R10)
- [x] Committed (R1, no co-author); nested repo pushed
