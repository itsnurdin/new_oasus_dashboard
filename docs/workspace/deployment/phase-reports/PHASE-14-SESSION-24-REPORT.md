# Phase 14 — F03 STP Chain Fix + Test Isolation Report
> **Date:** 2026-04-19  
> **Session:** 24  
> **Phase Status:** PARTIAL  
> **Author:** Claude Code + nurdinhijra  

---

## 1. Executive Summary

Fixed 4 silent `TypeError` bugs in `_run_stp_f03` (tracker_processor.py) that prevented chained `MISC_STP_F03` tracks from emitting rows 8-9 for `peth`. Root cause: `dict.get("key", default)` returns `None` (not the default) when the key is **present** with value `None`. In Python 3, `float < None` raises `TypeError` which was silently caught by `process_active_tracks`, causing the chained track to fail without producing output.

Also discovered and documented that running multiple pairs in the same Python process causes GlobalState singleton contamination, invalidating parity scores. Established true isolated baseline for all 6 pairs.

| Metric | Before | After |
|--------|--------|-------|
| Tests passing | 245 | **247** |
| Tests failing | 2 | **0** |
| peth parity score | 96.8% → 83.7% (regression) | **99.6%** |
| aeth parity score | ~89% | **94.9%** |
| pbtc parity score | 100% | **100%** |
| fxeth parity score | 97.2% | **97.2%** |
| abtc parity (true isolated) | N/A (contaminated) | **86.4%** |
| fxbtc parity (true isolated) | N/A (contaminated) | **83.0%** |
| Phase status | PARTIAL | PARTIAL |

---

## 2. Objectives

- [x] Diagnose why peth rows 8-9 not emitting from chained MISC_STP_F03
- [x] Fix None-comparison TypeErrors in `_run_stp_f03`
- [x] Establish true isolated parity baseline for all 6 pairs
- [ ] Fix MCEND row emission (aeth, abtc, fxbtc)
- [ ] Fix action field population after track state transitions (abtc, fxbtc)
- [ ] Fix crossnum reset after ResetValid (fxeth)
- [ ] Implement 6xn routes in route_engine.py (fxeth)

---

## 3. Files Changed

| File | Type of Change | Lines Changed | Notes |
|------|---------------|---------------|-------|
| `refactor_crypto/cycles/processors/tracker_processor.py` | FIXED | ~20 | 4 None-comparison bugs in `_run_stp_f03` |
| `docs/ECC/PROGRESS.md` | UPDATED | ~50 | Session 24 entry + true isolated scores |
| `docs/ECC/LESSONS-LEARNED.md` | UPDATED | ~40 | L-062, L-063, L-064 |
| `docs/ECC/TROUBLESHOOTING.md` | UPDATED | ~4 | E-031, E-032 |
| `docs/deployment/REFACTOR-MAIN-LOGIC-PLAN.md` | UPDATED | ~2 | Phase 14 status line |

---

## 4. Logic Refactored — Before vs After

### 4.1 `_run_stp_f03` — Condition 2: n2ndC range check

**Source (main_crypto canonical):**
```python
# main_crypto/modules/cycles/__init__.py  ~line 1800
# When entering the n2ndC range, check if candle low went below nPdL
cur_npdl = pdl_hit.get("nPdL")  # may be None for chained tracks
if cur_npdl is not None and data.get("l", float("inf")) < cur_npdl:
    ...
```

**Before (refactor_crypto — broken):**
```python
# tracker_processor.py _run_stp_f03 condition 2
cur_npdl = pdl_hit.get("nPdL", inf)   # BUG: returns None if key exists with None value
if data.get("l", inf) < cur_npdl:      # TypeError: float < None in Python 3
    ...
```

**After (refactor_crypto — fixed):**
```python
_cur_raw = pdl_hit.get("nPdL")
cur_npdl = _cur_raw if _cur_raw is not None else inf
if data.get("l", inf) < cur_npdl:
    ...
```

**Behavioral explanation:** `_make_fo3_stp_data(..., "hit_hit")` creates the chained track's `PdLHit` dict with `"nPdL": pdl_hit.get("next_nPdL")`. When the parent track didn't have a `next_nPdL` key, the chained track gets `"nPdL": None` — the key is PRESENT but its value is `None`. Python's `dict.get(key, default)` only uses `default` when the key is **absent**; if the key is present with `None`, `None` is returned.

### 4.2 `_run_stp_f03` — Condition 1: nPdH/nMdH range check (two fields)

**Before:**
```python
cur_npdh = pdh_hit.get("nPdH", -inf)  # BUG: same pattern
cur_nmdh = mdh_hit.get("nMdH", -inf)  # BUG: same pattern
if data.get("h", -inf) > cur_npdh or data.get("h", -inf) > cur_nmdh:
    ...
```

**After:**
```python
_nh_raw = pdh_hit.get("nPdH")
cur_npdh = _nh_raw if _nh_raw is not None else -inf
_nm_raw = mdh_hit.get("nMdH")
cur_nmdh = _nm_raw if _nm_raw is not None else -inf
```

### 4.3 `_run_stp_f03` — Condition 4: chained track nPdL extraction

**Before:**
```python
# When creating chained MISC_STP_F03 in condition 4:
n_pdl = pdl_hit.get("nPdL", pdl_hit.get("pPdL", 0))  # BUG: outer get returns None
```

**After:**
```python
_n_pdl_raw = pdl_hit.get("nPdL")
if _n_pdl_raw is None:
    _n_pdl_raw = pdl_hit.get("pPdL")
n_pdl = _n_pdl_raw if _n_pdl_raw is not None else 0
```

---

## 5. Testing Report

### 5.1 Pytest Suite

```
247 passed in 412.36s
```

Previously: 245 passed / 2 failed. The 2 failures were fxbtc-specific and are now resolved (fxbtc runner works in isolation; the failures were from a contaminated multi-pair run).

### 5.2 Per-Pair Parity Scores (Isolated Subprocess Runs)

| Pair | Parity | Verdict | Rows Matched | Issues |
|------|--------|---------|-------------|--------|
| pbtc | 100.0% | PASS | 10/10 | None |
| peth | 99.6% | PASS | 9/10 | Row 9: action HITivSTPiv vs HITvSTPiv |
| fxeth | 97.2% | PASS | ~9/10 | Rows 8-9: crossnum reset + 6xn routes |
| aeth | 94.9% | FAIL | ~9/10 | Row 9: MCEND not emitted |
| abtc | 86.4% | FAIL | ~8/10 | Rows 5-9: action fields + MCEND |
| fxbtc | 83.0% | FAIL | ~6/10 | Rows 3-9: action fields + MCEND |

---

## 6. Bugs Found and Fixed

| Bug ID | Root Cause | Fix Applied | Pair Impact |
|--------|-----------|-------------|-------------|
| B-01 | `dict.get("nPdL", inf)` returns `None` when key present with `None` value (condition 2) | Explicit `_cur_raw = d.get("nPdL"); cur = _cur_raw if _cur_raw is not None else inf` | peth rows 8-9 |
| B-02 | Same pattern in condition 3 of `_run_stp_f03` | Same fix | peth rows 8-9 |
| B-03 | Same pattern in condition 1 — `nPdH` | Explicit None check with `-inf` default | peth rows 8-9 |
| B-04 | Same pattern in condition 1 — `nMdH` | Explicit None check with `-inf` default | peth rows 8-9 |

---

## 7. Non-Obvious Discoveries

### D-01: GlobalState contamination from multi-pair Python process

Running all pairs in the same Python process (`run_all_pairs.py`) causes GlobalState singletons to carry state between pairs. Symptoms include wildly wrong candle counts (abtc: 128 RF vs 433 MC expected) and impossible parity scores. Must isolate each pair in its own subprocess.

### D-02: Pytest 100% pass ≠ good parity

The `test_parallel_parity.py` TestCycleParity tests only check: no crash, ≥1 row, 'cross' key present. They never compare field VALUES between main_crypto and refactor. The `diff_engine.py` is the ONLY real parity measurement tool. Always run `diff_engine.py` per pair after refactor_runner.py.

### D-03: Previous "100% parity" for aeth/abtc/fxbtc was contamination artifact

Sessions 22-23 ran parity checks using contaminated multi-pair processes. The true isolated scores are: aeth 94.9%, abtc 86.4%, fxbtc 83.0%. The remaining gaps are pre-existing Phase 4-5 issues (MCEND rows, track state action fields).

### D-04: MCEND row emission is the key missing feature for aeth/abtc/fxbtc

When a track terminates in main_crypto (returning `MR='MCEND'`), it emits a final row and starts the next track. The refactor doesn't emit this MCEND row, causing all subsequent rows to be time-shifted and compared against wrong track data. This is Phase 4 unfinished work.

---

## 8. Known Issues / Deferred Items

| Issue | Reason Deferred | Pairs Affected |
|-------|----------------|----------------|
| MCEND row emission | Phase 4 work — requires track lifecycle management rewrite | aeth (row 9), abtc (rows 8-9), fxbtc (rows 6-9) |
| Track action fields (FS, ResetValid, ResetInvalid, waitRMS) | Phase 4-5 work — track state machine incomplete | abtc (rows 5-7), fxbtc (rows 3-5) |
| crossnum reset after ResetValid | Requires understanding of track reset mechanism | fxeth (rows 8-9) |
| 6xn routes in route_engine.py | Only implemented 2xn-5xn currently | fxeth (row 9) |
| peth row 9: HITivSTPiv vs HITvSTPiv | 1-character action difference — n_pdl vs p_pdl comparison | peth (1 row) |

---

## 9. Next Phase Preview

Phase 14 continuation should:
1. **MCEND row emission**: When a tracker's `_for.isDone()` is True, emit a row with `MR='MCEND'` before retiring the track. Reference: main_crypto's track termination logic.
2. **Track action fields**: Populate `action` field in tracker rows for FS, ResetValid, ResetInvalid states. Reference: main_crypto's `__init__.py` around track state transitions.
3. **crossnum reset after ResetValid**: When `ResetValid,RR` fires, reset track's `fcrosses` and `scrosses` to 0 so crossnum starts from '-1stC' again.
4. **6xn routes**: Extend `route_engine.py` with `_6xn2ndc_branch` and `_6xn1stc_branch` mirroring the 5xn implementations.

---

## 10. Checklist Verification

From `REFACTOR-MAIN-LOGIC-PLAN.md`:

- [x] F03 STP chained track — None-comparison bug fixed
- [x] Isolated per-pair subprocess runs established as standard
- [x] True baseline parity documented for all 6 pairs
- [ ] MCEND row emission
- [ ] Track state action fields (FS/Reset states)
- [ ] crossnum reset mechanism
- [ ] 6xn routes
