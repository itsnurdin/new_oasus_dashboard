# Phase B21 — PreTotal/PostTotal Harness Fix (ResetValid)

> **Date:** 2026-05-19
> **Session:** 53
> **Phase Status:** COMPLETE
> **Author:** Claude Code + nurdinhijra

---

## 1. Executive Summary

Phase B21 identified and fixed the root cause of the PreTotal/PostTotal accumulation
divergence first isolated in B20. The harness `_intercept_ref_row()` in
`compare_output.py` handled `RESETINVALID` rows but NOT `RESETVALID` — both types fire
`TPAction.append()` in production, so missing `ResetValid` caused `process_orders=None`
for those candles instead of `process_orders is not None`. This compounded across the
dataset, keeping the engine's PreTotal systematically below the reference.

The fix (one line added to `compare_output.py` + 6 TDD tests) eliminated PreTotal diffs
entirely and reduced PostTotal diffs from ~61% to 10.3% (remaining are cascading effects
from other state divergences). Overall parity improved across all 6 pairs: aeth +5.4 pp.

| Metric | Before (Session 52) | After (Session 53) |
|--------|--------------------|--------------------|
| Tests passing | 552 | **558** (+6 TDD) |
| aeth parity | 30.8% | **36.2%** (+5.4 pp) |
| PreTotal diff rate (aeth) | **~61%** | **0%** (fully resolved) |
| PostTotal diff rate (aeth) | **~61%** | **10.3%** (cascading) |
| Phase status | PENDING | **COMPLETE** |

---

## 2. Objectives

- [x] B21.1 — Identify root cause of PreTotal/PostTotal divergence
- [x] B21.2 — TDD: write failing test that captures the bug (RED)
- [x] B21.3 — Fix `_intercept_ref_row()` harness (GREEN)
- [x] B21.4 — Confirm 558 tests pass, no regressions
- [x] B21.5 — Measure parity delta across all 6 pairs
- [x] B21.6 — Update SSOT docs (PROGRESS.md, LESSONS-LEARNED, DEPLOYMENT-CHECKLIST)
- [x] B21.7 — Create phase report

---

## 3. Files Changed

| File | Type of Change | Notes |
|------|---------------|-------|
| `main_aqsingle/tests/compare_output.py` | **MODIFIED** | Added `has_reset_valid` flag + included in `should_add_tp` |
| `main_aqsingle/tests/test_b21_harness_reset_valid.py` | **ADDED** (95L) | 6 TDD tests covering ResetValid tpaction |
| `main_aqsingle/docs/ECC/LESSONS-LEARNED.md` | **MODIFIED** | Added L-121 |
| `main_aqsingle/docs/ECC/PROGRESS.md` | **MODIFIED** | Session 53 entry; current state updated |
| `main_aqsingle/docs/ECC/DEPLOYMENT-CHECKLIST.md` | **MODIFIED** | Test count 552→558; L-121 added |
| `docs/deployment/phase-reports/PHASE-B21-SESSION-53-REPORT.md` | **ADDED** | This file |

---

## 4. Logic Fixed — Before vs After

### 4.1 Root Cause Trace

**Diagnostic confirmation (pre-fix):**
Row 112 (`2025-05-01 18:46:00`), `action=ResetValid,RR`, `aqnum=2.4`, `mr=2` (integer, not MRXEND).

```
Engine  PreTotal = 8.00   (missed 2.40 from this row)
Reference PreTotal = 10.40
Delta: -2.40, compounding from row 112 onward
```

Production fires `TPAction.append()` for `ResetValid` events (exitFS path in
`cycles/__init__.py`). The harness only handled `RESETINVALID`, not `RESETVALID`.
With `process_orders=None`, the engine enters the AO dispatch path and returns early
(aqsingle.py line ~2055) without executing the PreTotal accumulation block (line 1987).

### 4.2 Fix Applied

**Before (`compare_output.py` `_intercept_ref_row`, line 178-191):**
```python
# ResetInvalid (exitFS=True from cycles/__init__.py) fires a TP_close in production.
has_reset_invalid = "RESETINVALID" in action_upper
# "void*" + MCEND: production ends the MC cycle silently (no TPAction fired).
_void_mcend = has_mcend_mr and action_upper.lstrip().startswith("VOID")
# ...
should_add_tp = has_tp or has_2ndc or (has_mcend_mr and not _void_mcend) or has_mrxend_mr or has_reset_invalid or has_to_f
```

**After:**
```python
# ResetInvalid and ResetValid both fire a TP_close in production (exitFS path).
# "RESETVALID" is NOT a substring of "RESETINVALID" — no double-match risk.
has_reset_invalid = "RESETINVALID" in action_upper
has_reset_valid = "RESETVALID" in action_upper   # ← L-121
# ...
should_add_tp = (
    has_tp
    or has_2ndc
    or (has_mcend_mr and not _void_mcend)
    or has_mrxend_mr
    or has_reset_invalid
    or has_reset_valid    # ← L-121
    or has_to_f
)
```

**Behavioral impact:** `ResetValid,RR` rows now generate a tpaction entry, so
`build_process_orders()` returns non-None → `process_orders is not None` → engine
enters the B4 block and accumulates PreTotal/PostTotal.

---

## 5. Testing Report

```
pytest main_aqsingle/tests/ -v --tb=short
...
558 passed  (+6 vs Session 52)
```

**New tests (test_b21_harness_reset_valid.py):**
```
TestInterceptResetValid::test_resetvalid_rr_generates_tpaction         PASS
TestInterceptResetValid::test_resetinvalid_rr_still_generates_tpaction PASS
TestInterceptResetValid::test_resetvalid_with_mrxend_mr_generates_tpaction  PASS
TestInterceptResetValid::test_resetvalid_without_open_order_no_crash   PASS
TestInterceptResetValid::test_plain_resetvalid_generates_tpaction      PASS
TestInterceptResetValidDoesNotOverclose::test_orders_count_unchanged_after_resetvalid  PASS
```

Layer 2 (integrity check): 47/47 rules PASS (unchanged).

**Layer 3 parity — all pairs (after fix):**

| Pair | Before | After | Delta | Exact rows added |
|------|--------|-------|-------|-----------------|
| aeth | 30.8% (1434/4661) | **36.2% (1689/4661)** | **+5.4 pp** | +255 |
| abtc | 25.2% (1126/4465) | **27.0% (1205/4465)** | **+1.8 pp** | +79 |
| peth | 30.5% (1347/4411) | **34.3% (1513/4411)** | **+3.8 pp** | +166 |
| pbtc | 26.3% (1283/4871) | **30.7% (1494/4871)** | **+4.4 pp** | +211 |
| fxeth | 25.1% (1086/4323) | **27.2% (1177/4323)** | **+2.1 pp** | +91 |
| fxbtc | 29.1% (1290/4438) | **31.0% (1374/4438)** | **+1.9 pp** | +84 |

**Field diff rates (aeth, post-fix):**
```
AQcnt.Xpip          34.9% (was ~29%)
GTAtype             29.0% (was ~52% — improved by PreTotal fix and cascading correction)
AQcnt.FrA           27.1%
AQcnt.MaxCapAQSingle 16.8%
cMR-id              16.4%
AQcnt.PostTotal     10.3% (was ~61% — largely resolved)
AQcnt.PreTotal       0%   (was ~61% — FULLY RESOLVED)
```

---

## 6. Bugs Found and Fixed

| ID | Root Cause | Fix Applied |
|----|-----------|------------|
| B21-001 | `_intercept_ref_row()` missing `RESETVALID` tpaction condition | Added `has_reset_valid = "RESETVALID" in action_upper` + included in `should_add_tp` (L-121) |

---

## 7. Non-Obvious Discoveries

**L-121 — ResetValid fires tpaction same as ResetInvalid:**
Both `ResetValid` and `ResetInvalid` map to the `exitFS` path in production (cycles/__init__.py).
Both fire `TPAction.append()`, creating `process_orders is not None` for the engine.
The harness only handled `RESETINVALID`. This was invisible because row 19 (first `ResetValid`)
has `mr=MR2END` which was caught by `has_mrxend_mr` — masking the missing general-case fix.

**Counter note — residual 17 isolated rows:**
Analysis of the full aeth dataset found 17 rows where PreTotal/PostTotal increases but neither
the row itself nor any same-timestamp row has a known tpaction trigger. These break down as:
empty action (10), `wait` action (4), `void RMS` (3). These are too rare to explain the 479
PostTotal diff rows; those are primarily cascading effects from other state divergences (GTAtype,
DomainName, Xpip). Deferred to B23+ (low impact).

**GTAtype pattern analysis (B22 preview):**
The top remaining diff (29-32%) is GTAtype. Primary patterns observed:
1. Counter drift: `GVA MR0-SVA12` vs ref `GVA MR0-SVA10` (engine SVAcnt 2 ahead)
2. Prefix mismatch: `engine=GTA, ref=GVA` (cCycle/vGVAFlag divergence)
3. SVA vs FpFA: `engine=Fpfa-SVA, ref=SVA9 MR1-Fpfa` (DomainName state wrong)
Root cause: SVAcnt/Fpcnt increment at different events due to process_orders path differences.

---

## 8. Known Issues / Deferred Items

| Issue | Impact | Reason Deferred |
|-------|--------|----------------|
| 17 isolated PreTotal/PostTotal events (`void RMS`, `wait`, empty action no same-ts TP) | LOW (17 rows / ~0.3%) | Very rare; root cause unclear; negligible parity impact |
| GTAtype counter drift (SVAcnt/Fpcnt off by 1-3) | HIGH (29-32%) | Root cause: B22 target |
| GTAtype GTA/GVA prefix mismatch | HIGH | Linked to cCycle/vGVAFlag — fix with cCycle improvements |
| AQcnt.Xpip diffs (34.9%) | HIGH | B22+ target |
| AQcnt.FrA diffs (27.1%) | HIGH | Linked to GTAtype/DomainName cascade |

---

## 9. Next Phase Preview (B22)

**Target:** Reduce GTAtype diff rate from 29% toward 15%.

**Primary root cause to investigate:**
SVAcnt/Fpcnt counter drift — engine increments these counters at different candles than
reference. The drift pattern suggests `fpfa_hit()` fires on candles where the reference
does NOT fire (or vice versa).

**Plan:**
1. Find first GTAtype diff row in aeth (row ~149 in first 300) — trace `fpfa_hit` call conditions
2. Check what `cCycle`, `DomainName`, and `process_orders` state the engine has vs reference at that row
3. TDD: write failing test with known SVAcnt expected value from reference
4. Fix: adjust `fpfa_hit` firing conditions or counter accumulation in engine
5. Measure L3 parity delta

**Second target:** `emptySVA` vs `regSVA` classification. This appears when `should_ao` returns
True but DomainName is in a state where the string label branch fires the wrong prefix.

---

## 10. Checklist Verification

From `DEPLOYMENT-CHECKLIST.md`:
- [x] Section 3.1: Test count 558 ≥ 550
- [x] Section 9: LESSONS-LEARNED L-121 added (Session 53)
- [x] PROGRESS.md Session 53 entry created

From `REFACTOR-CHECKLIST.md` (B21):
- [x] B21.1 — Root cause identified (ResetValid missing from should_add_tp)
- [x] B21.2 — TDD RED: 2 failing tests confirm bug
- [x] B21.3 — Fix applied: has_reset_valid added
- [x] B21.4 — TDD GREEN: 6/6 new tests pass; 558/558 total pass
- [x] B21.5 — Parity delta measured: all 6 pairs improved
- [x] B21.6 — SSOT docs updated
- [x] B21.7 — Phase report created
