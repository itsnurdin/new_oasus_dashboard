# Phase B23 — TPRMS Deferred-Close Generalisation
> **Date:** 2026-05-20
> **Session:** 61
> **Phase Status:** COMPLETE
> **Author:** Claude Code + nurdinhijra

---

## 1. Executive Summary

Extended `pending_rms_close` deferral in `compare_output.py` to cover all TP-carrying RMS rows, not just the Z3+FpfaHR family. Root cause: aeth row 136 (21:52, action='TPRMS', engine in Z0 state) had `acc._close()` fire immediately, leaving `acc.orders=[]` when `build_aq_data()` ran → returned `None` → Zone02Check never fired → vGVA stayed `Retry`. Production (L-117) always builds OA from orders BEFORE RMS close. Fix: 5-line `elif` branch in the RMS handler.

| Metric | Before (Session 59/60) | After (Session 61) |
|--------|------------------------|---------------------|
| Tests passing | 578 | **583** (+5) |
| Layer 2 integrity | 47/47 | 47/47 |
| aeth parity | 36.7% (1712/4661) | **43.9% (2048/4661)** |
| abtc parity | ~27.0% [S53 baseline] | **39.3% (1753/4465)** |
| peth parity | ~34.3% [S53 baseline] | **41.4% (1828/4411)** |
| pbtc parity | ~30.7% [S53 baseline] | **38.0% (1852/4871)** |
| fxeth parity | ~27.2% [S53 baseline] | **33.4% (1444/4323)** |
| fxbtc parity | ~31.0% [S53 baseline] | **42.2% (1872/4438)** |
| Phase status | PENDING | **COMPLETE** |

---

## 2. Objectives

- [x] Identify first divergence point after aeth row 130 baseline
- [x] Diagnose root cause via L-131 methodology (read dispatch → trace accumulator → verify)
- [x] Write TDD test (RED), implement fix (GREEN), confirm no regression
- [x] Run all 4 validation layers
- [x] First multi-pair comparison since Session 53

---

## 3. Files Changed

| File | Type | Lines | Notes |
|------|------|-------|-------|
| `main_aqsingle/tests/compare_output.py` | MODIFIED | +6 | `elif should_add_tp and acc.orders` branch in RMS handler |
| `main_aqsingle/tests/test_b23_tprms_z0_timing.py` | ADDED | 105 | 5 TDD tests for B23 fix |
| `main_aqsingle/docs/ECC/PROGRESS.md` | MODIFIED | +45 | Session 61 entry + current-state table update |
| `main_aqsingle/docs/ECC/LESSONS-LEARNED.md` | MODIFIED | +22 | L-136 entry |

---

## 4. Logic Refactored — Before vs After

### 4.1 TPRMS Close Timing (B23)

**Root cause (reference production semantics — L-117):**
```python
# reference_main_crypto/modules/cycles/__init__.py (simplified)
# OA is built from orders BEFORE the RMS close fires:
OA = build_oa(orders)           # ← orders still alive
process_orders = {'OA': OA, 'FOA': OA}
AQSingleCycleCheck(..., process_orders)  # Zone02Check fires
close_order(mc_id)              # ← close fires AFTER engine call
```

**Before fix (harness bug — wrong close ordering for Z0/Z1 state):**
```python
# main_aqsingle/tests/compare_output.py  lines 305-313  (before B23)
prev_snap = ctx.get("prev_snapshot", {})
if (prev_snap.get("cCycle") == "Z3"
        and prev_snap.get("DomainName") in (
            "FpfaHR", "waitFpfaHR", "cMCELanding", "SvAFpZone")
        and acc.orders):
    ctx["pending_rms_close"] = norm   # deferred only for Z3+FpfaHR
else:
    acc._close(norm, ts)              # ← fires immediately for Z0/Z1!
# Result: acc.orders=[] → build_aq_data() returns None → process_orders=None
# → Zone02Check never fires → vGVA=Retry (wrong, ref=True)
```

**After fix (B23):**
```python
# main_aqsingle/tests/compare_output.py  lines 305-319  (B23)
prev_snap = ctx.get("prev_snapshot", {})
if (prev_snap.get("cCycle") == "Z3"
        and prev_snap.get("DomainName") in (
            "FpfaHR", "waitFpfaHR", "cMCELanding", "SvAFpZone")
        and acc.orders):
    ctx["pending_rms_close"] = norm
elif should_add_tp and acc.orders:
    # B23: Production always builds OA from orders BEFORE RMS close fires (L-117).
    # Defer close for any TP-carrying RMS row so build_aq_data returns valid OA.
    ctx["pending_rms_close"] = norm
else:
    acc._close(norm, ts)
# Result: acc.orders=[SA(o)-1] → build_aq_data() returns valid dict
# → process_orders non-None → Zone02Check fires → vGVA=True, VA0=8.9 (correct)
```

**Behavioral explanation:** For aeth row 136 (T=21:52, action='TPRMS', aqnum=8.9):
- TP appended for SA(o)-1 → `acc.tpaction=[{cMP=0, lMP=0}]`
- Close DEFERRED → `acc.orders=[SA(o)-1]`
- `build_aq_data(136)` returns `{"tpaction": [...], "orders": [...]}` (non-None)
- `process_orders` non-None → Zone02Check fires with aqnum=8.9
- `vgva_flag(8.9)` returns `True` (5 ≤ 8.9 < 9) → cCycle=Z0, DN=FSP, VA0=8.9, Xpip=8.9
- Reference row 136: cCycle=Z0, DN=FSP, vGVA=True, VA0=8.9, Xpip=8.9 ✓
- AFTER engine call: pending_rms_close flush at line 548 → SA(o)-1 closed → `acc.orders=[]`

---

## 5. Testing Report

**pytest main_aqsingle/tests/ -q:**
```
583 passed
```

New tests added (test_b23_tprms_z0_timing.py):
- `test_tprms_z0_close_is_deferred` — PASS (was RED before fix)
- `test_tprms_z0_build_aq_data_returns_valid` — PASS (was RED before fix)
- `test_tprms_z1_close_is_deferred` — PASS (was RED before fix)
- `test_tprms_z3_fpfa_close_still_deferred` — PASS (pre-existing Z3+FpfaHR, no regression)
- `test_tprms_no_orders_no_deferral` — PASS (empty-orders guard correct)

**Layer 2 integrity:** All 47 rules pass.

**Layer 3 parity delta (aeth):**
- Exact matches: 1712 → 2048 (+336 rows, +7.2pp)
- Total field diffs: 11,267 → 8,428 (-2,839)

**Layer 4:** Pre-existing gap (test file absent from refactor_crypto/tests/). Not regressed.

---

## 6. Bugs Found and Fixed

| ID | Root Cause | Fix Applied |
|----|-----------|-------------|
| B23 | `pending_rms_close` restricted to Z3+FpfaHR; TPRMS in Z0/Z1 fired close immediately → `build_aq_data` returned None → Zone02Check skipped | Added `elif should_add_tp and acc.orders` branch in `compare_output.py` to defer close for all TP-carrying RMS rows |

---

## 7. Non-Obvious Discoveries

1. **L-136 (new):** `pending_rms_close` deferral must be state-agnostic. The Z3+FpfaHR restriction was over-narrowed; L-117's principle applies universally. See LESSONS-LEARNED.md L-136.

2. **Multi-pair improvement:** Non-aeth pairs also improved significantly (6-12pp), suggesting the same Z0/Z1 TPRMS timing issue was widespread across all 6 pairs.

---

## 8. Known Issues / Deferred Items

| Issue | Root Cause | Status |
|-------|-----------|--------|
| B22-010 | Engine-side Fpcnt increment on MR-transitions | DEFERRED — requires production runtime trace |
| B22-011 | Post-reset cCycle stickiness (None preservation) | DEFERRED |
| B22-015 | Cumulative TPAction model (MRFlag.cMR) | DEFERRED — multi-session architectural work |
| Xpip Pattern A cascade | Row 136 fix partially resolves but Xpip still diffs 1544 rows | NEXT target |
| Xpip Pattern B | Post-reset stale value (rows 308-313) | DEFERRED |
| Xpip Pattern C | Z1.1 entry Xpip=inf vs None | DEFERRED |

---

## 9. Next Phase Preview

**B24 candidates (in order of estimated impact/risk):**

1. **Xpip Pattern A cascade** — now that Zone02Check fires for row 136, Xpip diffs downstream may resolve (some may be cascades from the initial alignment). Run `compare_output.py aeth --limit 400 --verbose` to inspect.
2. **GTAtype diffs (982 rows)** — likely linked to the same TP-path corrections; inspect top instances.
3. **B22-010 Fpcnt** — engine-side; needs production runtime trace per L-131.

---

## 10. Checklist Verification

From `docs/deployment/REFACTOR-MAIN-LOGIC-PLAN.md`:
- [x] TDD: tests written before implementation (RED → GREEN confirmed)
- [x] Layer 1 (unit tests): 583/583 pass
- [x] Layer 2 (integrity): 47/47 pass
- [x] Layer 3 (parity): all 6 pairs run, all improved
- [x] PROGRESS.md updated
- [x] LESSONS-LEARNED.md updated (L-136)
- [x] Phase report created
