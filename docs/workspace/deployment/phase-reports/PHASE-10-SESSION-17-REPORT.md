# Phase 10 — Test Correctness Audit
> **Date:** 2026-04-17  
> **Session:** 17  
> **Phase Status:** COMPLETE  
> **Author:** Claude Code + nurdinhijra  

---

## 1. Executive Summary

Phase 10 audited and fixed 3 test assertions in `test_parallel_parity.py` that were written during Phase 4/5 and had become incorrect after Phase 8 changed the row emission model. Phase 8 introduced tracker-driven rows where `crossnum` is a string label (e.g., `"2xn2ndC"`) rather than a numeric value. Phase 8 also implemented the `"2xn2ndC"` route branch, which a test expected to be unimplemented. All 3 fixes were verified against actual main_crypto output — the tests were wrong, not the implementation.

| Metric | Before | After |
|--------|--------|-------|
| Tests passing | 234 | **237** |
| Tests failing | 13 | **10** |
| Tests skipped | same | same |
| Parity score (aeth) | 96.1% | **96.1%** (no logic change) |
| Phase status | PENDING | COMPLETE |

---

## 2. Objectives

- [x] Fix `test_crossnum_populated_when_cross_detected` — update crossnum type assertion
- [x] Fix `test_cross_str_mapping_canonical` — guard numeric→string mapping lookup
- [x] Fix `test_mag_unknown_route_returns_safe_dict` — use a genuinely unimplemented route
- [x] Verify all 3 fixes pass individually and no regressions in full suite
- [x] Update all SSOT docs (PROGRESS.md, LESSONS-LEARNED.md, REFACTOR-MAIN-LOGIC-PLAN.md)

---

## 3. Files Changed

| File | Type of Change | Lines Changed | Notes |
|------|---------------|---------------|-------|
| `refactor_crypto/tests/test_parallel_parity.py` | FIXED (3 assertions) | ~5 | crossnum type semantics + unimplemented route |
| `docs/ECC/PROGRESS.md` | UPDATED | +25 | Session 17 entry |
| `docs/ECC/LESSONS-LEARNED.md` | UPDATED | +22 | L-044, L-045 |
| `docs/deployment/REFACTOR-MAIN-LOGIC-PLAN.md` | UPDATED | +2 | Phase 10 status line |
| `docs/deployment/phase-reports/PHASE-10-SESSION-17-REPORT.md` | CREATED | new | This report |

---

## 4. Logic Refactored — Before vs After

### 4.1 `test_crossnum_populated_when_cross_detected`

**Before (Phase 4/5 assumption — broken after Phase 8):**
```python
# FILE: refactor_crypto/tests/test_parallel_parity.py  ~line 1370
valid_crossnums = {0.1, 1, -0.1, -1}
for i, row in enumerate(snapshot):
    cn = row.get("crossnum")
    if cn is not None:
        assert cn in valid_crossnums, (...)
```

**After (correct — matches Phase 8 tracker-driven row semantics):**
```python
# FILE: refactor_crypto/tests/test_parallel_parity.py  ~line 1370
for i, row in enumerate(snapshot):
    cn = row.get("crossnum")
    assert cn is None or isinstance(cn, str), (
        f"Row {i}: crossnum={cn!r} has unexpected type {type(cn).__name__}. "
        f"Expected None or a string label like '2xn2ndC', '2xn1stC', 'n1stC'"
    )
```

**Why this change matters:**
Phase 8 introduced tracker-driven row emission. TrackerProcessor sets `crossnum` to string labels like `"2xn2ndC"` (2x nth 2nd cross) or `None`. The numeric set `{0.1, 1, -0.1, -1}` was valid only in fallback rows (Phase 4/5 era). Verified: both main_crypto and refactor_crypto produce identical string crossnum values.

---

### 4.2 `test_cross_str_mapping_canonical`

**Before (Phase 4/5 assumption — broken after Phase 8):**
```python
# FILE: refactor_crypto/tests/test_parallel_parity.py  ~line 1774
if cn is not None and cs is not None:
    assert cs == expected.get(cn), (
        f"Row {i}: crossnum={cn} mapped to '{cs}' "
        f"but expected '{expected.get(cn)}'"
    )
```
Where `expected = {-0.1: "+1stC", 0.1: "-1stC", -1: "+2ndC", 1: "-2ndC"}` — numeric keys.
When `cn = "2xn2ndC"` (string), `expected.get("2xn2ndC")` returns `None`, and the assertion `"2xn2ndC" == None` fails.

**After (correct — guard against string crossnum):**
```python
# FILE: refactor_crypto/tests/test_parallel_parity.py  ~line 1774
if cn is not None and isinstance(cn, (int, float)) and cs is not None:
    assert cs == expected.get(cn), (
        f"Row {i}: crossnum={cn} mapped to '{cs}' "
        f"but expected '{expected.get(cn)}'"
    )
```

**Why this change matters:**
The numeric→string cross mapping (`{-0.1: "+1stC", ...}`) is only relevant for legacy numeric crossnum values from fallback rows. String crossnum labels from tracker rows have no entry in this mapping. Adding `isinstance(cn, (int, float))` guard correctly skips the check for string crossnums.

---

### 4.3 `test_mag_unknown_route_returns_safe_dict`

**Before (Phase 5 assumption — broken after Phase 8 implemented `_2xn2ndc_branch()`):**
```python
# FILE: refactor_crypto/tests/test_parallel_parity.py  ~line 2846
result = self._mag_engine().determine_route("2xn2ndC", {}, "7", data)
assert result["route"] is None
assert "unimplemented" in result["action"]
```
Phase 8 (Session 15) implemented `_2xn2ndc_branch()` which returns `action="RMS"` — not "unimplemented".

**After (uses genuinely unimplemented route string):**
```python
# FILE: refactor_crypto/tests/test_parallel_parity.py  ~line 2846
result = self._mag_engine().determine_route("6xn2ndC", {}, "7", data)
assert result["route"] is None
assert "unimplemented" in result["action"]
```

**Why this change matters:**
`"6xn2ndC"` is a route string that does not map to any implemented branch and correctly exercises the unimplemented-route safety fallback. The test intention (verifying the safety fallback exists and returns a safe dict) is preserved; only the trigger input is updated.

---

## 5. Testing Report

### 5.1 Test Suite Summary

```
pytest refactor_crypto/tests/test_parallel_parity.py --tb=no -q
```

| Test Class | # Tests | Result | Notes |
|-----------|---------|--------|-------|
| TestMainCryptoPipeline | 12 | 2 pass / 10 fail | Pre-existing: non-aeth pairs (abtc/peth/pbtc/fxeth/fxbtc data load fails in runner) |
| TestRefactorCapabilities | 12 | 12 pass | ✓ |
| TestIndicatorParity | 6 | 6 pass | ✓ |
| TestSecondaryIndicatorParity | 24 | 24 pass | ✓ |
| TestSRParity | 25 | 25 pass | ✓ |
| TestCycleParity | 22 | 22 pass / 7 skip | ✓ |
| TestStatusMachine | 28+ | pass | ✓ |
| TestPhase0GapReport | 6 | 6 pass (informational) | ✓ |
| Other test classes | remaining | pass | ✓ |
| **TOTAL** | **247** | **237 pass / 10 fail** | Up from 234/13 |

### 5.2 Tests Fixed This Phase

| Test Name | What it Verifies | Result |
|-----------|-----------------|--------|
| `test_crossnum_populated_when_cross_detected` | crossnum field is None or string (tracker rows) | PASS |
| `test_cross_str_mapping_canonical` | numeric crossnum → string cross mapping (when numeric) | PASS |
| `test_mag_unknown_route_returns_safe_dict` | unimplemented mag route returns safe dict | PASS |

### 5.3 Parity Score

No change — Phase 10 fixed tests, not logic.

| Field Category | Before | After | Notes |
|---------------|--------|-------|-------|
| All fields | 96.1% | **96.1%** | MC_id UUID format mismatch (10/10) remains; non-critical |

---

## 6. Bugs Found and Fixed

| Bug ID | Description | Root Cause | Fix Applied |
|--------|-------------|-----------|-------------|
| BUG-17-01 | `test_crossnum_populated_when_cross_detected` FAILED | Test expected numeric crossnum `{0.1,1,-0.1,-1}` but Phase 8 tracker rows emit string labels | Changed assertion to `isinstance(cn, str)` |
| BUG-17-02 | `test_cross_str_mapping_canonical` FAILED | `expected.get("2xn2ndC")` returns None (dict has numeric keys); assertion fails | Added `isinstance(cn, (int, float))` guard |
| BUG-17-03 | `test_mag_unknown_route_returns_safe_dict` FAILED | `_2xn2ndc_branch()` was implemented in Phase 8 (Session 15), returns `action="RMS"` not "unimplemented" | Changed route arg to `"6xn2ndC"` (genuinely unimplemented) |

---

## 7. Non-Obvious Discoveries (→ LESSONS-LEARNED.md)

1. **Discovery:** `crossnum` changed type after Phase 8 — was numeric `{0.1, 1, -0.1, -1}`, now string labels `"2xn2ndC"` etc.  
   **Impact:** Any test asserting numeric crossnum type will silently break when tracker rows dominate.  
   **Rule added to LESSONS-LEARNED:** L-044

2. **Discovery:** Phase-era tests must be re-validated when row emission semantics change.  
   **Impact:** 3 tests from Phase 4/5 were never updated after Phase 8 changed the model.  
   **Rule added to LESSONS-LEARNED:** L-045

---

## 8. Known Issues / Deferred Items

| Item | Reason Deferred | Target Phase |
|------|----------------|--------------|
| MC_id UUID format mismatch (10/10 rows) | Infrastructure-level ID format difference, non-critical for parity | Post Phase 11 |
| non-aeth pairs fail in TestMainCryptoPipeline | Runner fails to load non-aeth data (not data availability — .npy files exist for all 6 pairs) | Phase 11 investigation |

---

## 9. Next Phase Preview

**Phase 11: Multi-Pair Runner Investigation + Parity Expansion**

- Investigate why abtc/peth/pbtc/fxeth/fxbtc fail in main_crypto runner (data files exist, runner initialization fails)
- Expand parity testing to cover additional pairs once runner issue resolved
- Target: 98%+ parity on aeth (resolve MC_id or classify as out-of-scope)
- Candidate: Wire MC_id generation in refactor_runner to use legacy ID format instead of UUID

---

## 10. Checklist Verification

From `REFACTOR-MAIN-LOGIC-PLAN.md` Phase 10 items completed this session:

- [x] Audit test correctness against Phase 8 row semantics
- [x] Fix `test_crossnum_populated_when_cross_detected`
- [x] Fix `test_cross_str_mapping_canonical`
- [x] Fix `test_mag_unknown_route_returns_safe_dict`
- [x] Verify 237/10 pass/fail (up from 234/13)
- [x] Update PROGRESS.md (Session 17 entry)
- [x] Update LESSONS-LEARNED.md (L-044, L-045)
- [x] Update REFACTOR-MAIN-LOGIC-PLAN.md (Phase 10 status)
- [x] Create this phase report
