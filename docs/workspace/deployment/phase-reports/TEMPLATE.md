# Phase N — [Phase Name] Refactor Report
> **Date:** YYYY-MM-DD  
> **Session:** N  
> **Phase Status:** COMPLETE / PARTIAL  
> **Author:** Claude Code + nurdinhijra  

---

## 1. Executive Summary

**One paragraph** — what was done, why it matters, and current parity status.

| Metric | Before | After |
|--------|--------|-------|
| Tests passing | N | N |
| Tests skipped | N | N |
| Parity score (aeth) | N% | N% |
| Phase status | PENDING | COMPLETE / PARTIAL |

---

## 2. Objectives

What this phase aimed to achieve, taken directly from `REFACTOR-MAIN-LOGIC-PLAN.md`:

- [ ] Objective 1
- [ ] Objective 2
- [ ] Objective 3

---

## 3. Files Changed

| File | Type of Change | Lines Changed | Notes |
|------|---------------|---------------|-------|
| `path/to/file.py` | ADDED / MODIFIED / FIXED | ~N | What and why |

---

## 4. Logic Refactored — Before vs After

### 4.1 [Component Name]

**Source (main_crypto canonical):**
```python
# FILE: main_crypto/modules/cycles/__init__.py  line N
# What the original logic does
original_code_snippet
```

**Before (refactor_crypto — broken):**
```python
# FILE: refactor_crypto/cycles/processors/...py  line N
broken_code_snippet
```

**After (refactor_crypto — fixed):**
```python
# FILE: refactor_crypto/cycles/processors/...py  line N
fixed_code_snippet
```

**Why this change matters:**
Explain the behavioral impact — what would go wrong without this fix, what parity it restores.

---

### 4.2 [Next Component]

_(repeat section 4.x for each distinct logic change)_

---

## 5. Testing Report

### 5.1 Test Suite Summary

```
pytest refactor_crypto/tests/test_parallel_parity.py -v
```

| Test Class | # Tests | Result | Notes |
|-----------|---------|--------|-------|
| TestMainCryptoPipeline | N | N pass / N fail | Pre-existing env issue |
| TestRefactorCapabilities | N | N pass | ✓ |
| TestIndicatorParity | N | N pass | ✓ |
| TestSecondaryIndicatorParity | N | N pass | ✓ |
| TestSRParity | N | N pass | ✓ |
| TestCycleParity | N | N pass / N skip | ✓ |
| TestStatusMachine | N | N pass | NEW this phase |
| TestPhase0GapReport | N | N pass | informational |
| **TOTAL** | **N** | **N pass / N fail / N skip** | |

### 5.2 New Tests Added This Phase

| Test Name | What it Verifies | Result |
|-----------|-----------------|--------|
| `test_name` | Description | PASS / SKIP |

### 5.3 Parity Score

```bash
python refactor_crypto/tests/harness/diff_engine.py aeth
```

| Field Category | Before | After | Notes |
|---------------|--------|-------|-------|
| Numeric fields | N% | N% | open, close, macd, signal |
| String fields | N% | N% | cross, action, MC_id |
| Overall parity | N% | N% | |

---

## 6. Bugs Found and Fixed

| Bug ID | Description | Root Cause | Fix Applied |
|--------|-------------|-----------|-------------|
| BUG-N | Short description | Root cause | What was done |

---

## 7. Non-Obvious Discoveries (→ LESSONS-LEARNED.md)

List any discoveries that are non-obvious and might be re-discovered in future sessions:

1. **Discovery:** ...  
   **Impact:** ...  
   **Rule added to LESSONS-LEARNED:** L-NNN

---

## 8. Known Issues / Deferred Items

| Item | Reason Deferred | Target Phase |
|------|----------------|--------------|
| Description | Why deferred | Phase N |

---

## 9. Next Phase Preview

What the next session/phase will tackle:

- Item 1
- Item 2
- Item 3

---

## 10. Checklist Verification

From `REFACTOR-MAIN-LOGIC-PLAN.md` Phase N checklist — items completed this session:

- [x] Completed item
- [x] Completed item
- [ ] Deferred item
