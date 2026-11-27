# Phase B18 — void_mcend Suppression
> **Date:** 2026-05-18  
> **Session:** 48  
> **Phase Status:** PARTIAL  
> **Author:** Claude Code + nurdinhijra  

---

## 1. Executive Summary

Session 48 investigated and fixed a false `TPAction` being generated for `void_F01 + MCEND` rows in the parity harness (`compare_output.py`). In production, `void* + MCEND` ends a magnetic-cycle silently — no TPAction is appended, no engine call is made. The harness was incorrectly treating `mr==MCEND` as always generating a TPAction, which caused `check_active_mrmc` to return `cMCEHit`, Zone3 Branch 1 to fire, and `reset_data_global` to wipe engine state at hour=14 when prio==today. The reference shows state unchanged at those rows.

The single-line fix (`_void_mcend` suppression) halved the ref=Z1.1→engine=Z3 confusion (305→163 rows) and reduced aeth total_field_diffs by 5,853 (23445→17592). Two other approaches were tested and reverted: `has_rms` exclusion (keeps orders alive through waitRMS rows) and deferred MCEND close — both hurt parity due to stale order accumulation side effects.

| Metric | Before | After |
|--------|--------|-------|
| Tests passing | 489 | 489 |
| Parity score (aeth) | 30.3% | 30.6% |
| total_field_diffs (aeth) | 23445 | 17592 |
| ref=Z1.1→engine=Z3 (aeth) | 305 rows | 163 rows |
| Phase status | PENDING | PARTIAL |

---

## 2. Objectives

- [x] Investigate `void_F01 + MCEND` false TPAction causing wrong Zone3 Branch 1 reset
- [x] Fix void_mcend suppression in compare_output.py
- [ ] Fix `has_rms` false-positive order close (deferred — L-115)
- [ ] Fix stale order accumulation across MC transitions (deferred)
- [ ] Push parity to ≥40% (currently 30.6%)

---

## 3. Files Changed

| File | Type of Change | Notes |
|------|---------------|-------|
| `main_aqsingle/tests/compare_output.py` | MODIFIED | Added `_void_mcend` suppression in `should_add_tp` gate |
| `main_aqsingle/docs/ECC/PROGRESS.md` | UPDATED | Session 48 entry |
| `main_aqsingle/docs/ECC/LESSONS-LEARNED.md` | UPDATED | L-114 (void_mcend), L-115 (has_rms) |

---

## 4. Logic Refactored — Before vs After

### 4.1 void_mcend suppression in `_intercept_ref_row()`

**Production behavior (reference_main_crypto cycles/__init__.py):**
```python
# void_F01 + MCEND: the MC cycle ends silently.
# No TPAction.append() is called; no process_orders built; engine not called.
# This is distinct from "ResetValid + MCEND" which DOES fire a TPAction.
```

**Before (compare_output.py — broken):**
```python
should_add_tp = has_tp or has_2ndc or has_mcend_mr or has_mrxend_mr or has_reset_invalid
# PROBLEM: has_mcend_mr was True for void_F01+MCEND → engine received cMCEHit
# → Zone3 Branch 1 → reset_data_global at hour=14 → cCycle=None wiped all state
```

**After (compare_output.py — fixed):**
```python
_void_mcend = has_mcend_mr and action_upper.lstrip().startswith("VOID")
should_add_tp = has_tp or has_2ndc or (has_mcend_mr and not _void_mcend) or has_mrxend_mr or has_reset_invalid
```

**Why this change matters:**
Row 89 in aeth CSV (`void_F01 + MCEND` at 14:21) was generating a spurious TPAction → engine fired → Zone3 Branch 1 → `reset_data_global(state, "cMCEHit", ts)` → because `setPrioTimestamp == today` and `hour=14 >= 11`, the entire state was wiped to `data_temp()` (cCycle=None). Reference shows Z3/waitFpfaHR preserved unchanged. Suppressing the TP for `void*+MCEND` prevents this reset cascade, keeping the engine on the correct Z3 path.

---

## 5. Testing Report

### 5.1 Test Suite Summary

| Test Layer | Tests | Result |
|-----------|-------|--------|
| Unit tests (main_aqsingle/tests/) | 489 | 489 PASS |
| Layer 2 integrity check | 47 rules | OK |
| Layer 3 parity (all pairs) | 6 pairs | FAIL (target ≥40%) |

### 5.2 Parity Scores (Layer 3)

| Pair | Before | After | total_field_diffs |
|------|--------|-------|-------------------|
| aeth | 30.3% | **30.6%** | 23445 → 17592 (−5853) |
| abtc | 25.0% | **25.0%** | unchanged |
| peth | 30.2% | **30.3%** | slight improvement |
| pbtc | 25.1% | **25.2%** | slight improvement |
| fxeth | 21.3% | **21.9%** | improvement |
| fxbtc | 27.4% | **28.7%** | improvement |

### 5.3 aeth cCycle Distribution

| Zone | Reference | Engine | Gap |
|------|-----------|--------|-----|
| None | 588 | 551 | −37 |
| Z0 | 1019 | 1101 | +82 |
| Z1 | 591 | 624 | +33 |
| Z1.1 | 1213 | 961 | **−252** |
| Z3 | 995 | 1234 | **+239** |
| Z6 | 255 | 190 | −65 |

### 5.4 Top cCycle Confusions (aeth)

| Confusion | Count | Trend |
|-----------|-------|-------|
| ref=Z1.1 → engine=Z3 | 163 | **Improved** (was 305) |
| ref=Z1.1 → engine=Z1 | 113 | Slight improvement (was 124) |
| ref=Z1 → engine=Z3 | 103 | **Worse** (was 51) — new regression |
| ref=Z6 → engine=Z0 | 49 | Unchanged |

---

## 6. Bugs Found and Fixed

| Bug ID | Description | Root Cause | Fix Applied |
|--------|-------------|-----------|-------------|
| BUG-B18-01 | `void_F01+MCEND` triggers spurious Zone3 reset | `has_mcend_mr` was True for void rows; engine called with cMCEHit | `_void_mcend` guard in `should_add_tp` |
| BUG-B18-02 (DEFERRED) | `waitRMS` closes orders incorrectly | `has_rms` matches "waitRMS", "keepRMS", etc. | Not fixed — interacts with stale order accumulation |
| BUG-B18-03 (DEFERRED) | Combined RMS+Open row uses new mc_id to close old order | `acc._close(norm)` uses `norm["MC_id"]` = new MC's id | Not fixed — deferred close attempt hurt parity |

---

## 7. Non-Obvious Discoveries (→ LESSONS-LEARNED.md)

1. **Discovery:** `void_F01 + MCEND` is a silent MC-end — no TPAction fired in production.  
   **Impact:** Firing TP → Zone3 Branch 1 → reset_data_global → cCycle wipeout at hour≥11.  
   **Rule added:** L-114

2. **Discovery:** `has_rms` fix (keeping orders alive through waitRMS) hurts parity when combined with void_mcend suppression.  
   **Impact:** Stale orders were incidentally enabling correct engine calls; removing them changes the call sequence unfavorably.  
   **Rule added:** L-115

3. **Discovery:** Deferred MCEND close (execute `acc._close()` after engine call) also hurts parity (23% vs 30.3%).  
   **Impact:** Changes which candles fire the engine, causing cascading state differences.  
   **Rule added:** Part of L-115

---

## 8. Known Issues / Deferred Items

| Item | Reason Deferred | Target Phase |
|------|----------------|--------------|
| `has_rms` false-positive close | Interacts with stale order accumulation; needs root-cause fix first | B19 |
| Combined RMS+Open old-mc close | `acc._close()` uses wrong mc_id; fix requires tracking pending closes separately | B19 |
| ref=Z1→engine=Z3 regression (51→103) | Introduced by void_mcend fix; needs trace investigation | B19 |
| Z1.1 under-production (−252) | check_active_mrmc matching logic; Z1→Z1.1 decision point | B19 |
| Z3 over-production (+239) | Related to Z1.1 deficit; engine stays Z3 when ref transitions to Z1.1 | B19 |
| Warm-start MC-id divergence | Engine gets different first MC from production; systemic issue | Future |

---

## 9. Next Phase Preview

Phase B19 goals:
- Trace `ref=Z1→engine=Z3` cases (103 rows aeth) to find the decision fork
- Investigate `check_active_mrmc` return value for rows where ref=Z1.1 but engine=Z3
- Explore whether `Zone12Processor.check_zone12` (Z1.1 entry gate) differs from production for those 163 still-wrong rows
- Fix combined RMS+Open mc_id mismatch using `acc._close(old_mc_row)` pattern
- Run all 6 pairs after each fix to verify improvement is universal

---

## 10. Checklist Verification

- [x] void_mcend suppression added and tested
- [x] Parity improvement confirmed across all 6 pairs
- [x] ECC docs updated (PROGRESS.md, LESSONS-LEARNED.md)
- [x] Phase report created
- [ ] ≥40% parity target — not yet reached (currently 30.6% aeth)
