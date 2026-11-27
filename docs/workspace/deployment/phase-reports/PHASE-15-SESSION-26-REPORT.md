# Phase 15 — Session 26 Report: sorted() TypeError Fix (aeth 94.9%→100%)
> **Date:** 2026-04-19  
> **Session:** 26  
> **Phase Status:** PARTIAL (Phase 15 ongoing)  
> **Author:** Claude Code + nurdinhijra  

---

## 1. Executive Summary

Session 26 fixed the final aeth parity gap, raising aeth from 94.9% to 100%. The root cause was a `sorted(tracks_to_insert, reverse=True)` call in `process_active_tracks` that raised `TypeError` when two Track insertions shared the same `insert_idx`. The exception was silently caught by the runner's try/except, setting `tracker_rows = []` and discarding the MISC_MAGROUTE "-2ndC" row at candle 16:49. The fix was a one-line change: adding `key=lambda x: x[0]` to `sorted()` so it never compares Track objects.

| Metric | Before | After |
|--------|--------|-------|
| Tests passing | 247 | 247 |
| Tests skipped | 0 | 0 |
| Parity score (aeth) | 94.9% | 100.0% |
| Parity score (fxeth) | 100.0% | 100.0% |
| Parity score (peth) | 100.0% | 100.0% |
| Parity score (pbtc) | 100.0% | 100.0% |
| Parity score (abtc) | 99.2% | 99.2% |
| Parity score (fxbtc) | 98.1% | 98.1% |
| Phase status | PARTIAL | PARTIAL |

---

## 2. Objectives

Diagnose and fix why aeth parity was stuck at 94.9% despite MISC_MAGROUTE correctly emitting its "-2ndC" row internally.

- [x] Identify why RF row 9 was at 19:43 instead of MC row 9 at 16:49
- [x] Find the TypeError in sorted() that silently dropped the 16:49 row
- [x] Fix with `key=lambda x: x[0]`
- [x] Verify aeth parity reaches 100%
- [x] Run full 247-test suite (no regressions)

---

## 3. Files Changed

| File | Type of Change | Notes |
|------|---------------|-------|
| `refactor_crypto/cycles/processors/tracker_processor.py` | BUG FIX | Line ~367: `sorted(tracks_to_insert, key=lambda x: x[0], reverse=True)` |

---

## 4. Logic Refactored — Before vs After

### 4.1 Batch Insertion Sort in `process_active_tracks`

**Broken (before):**
```python
for insert_idx, new_track in sorted(tracks_to_insert, reverse=True):
    try:
        _global_tracker.tracker.insert(insert_idx, new_track)
    except Exception as exc:
        logger.warning(...)
```

**Fixed (after):**
```python
for insert_idx, new_track in sorted(tracks_to_insert, key=lambda x: x[0], reverse=True):
    try:
        _global_tracker.tracker.insert(insert_idx, new_track)
    except Exception as exc:
        logger.warning(...)
```

**Why it failed:** Python's tuple `<` comparison compares element-by-element. `(2, track_A) < (2, track_B)` first compares `2 < 2` (equal), then falls through to `track_A < track_B`. Since `Track` has no `__lt__`, this raises `TypeError`. The `sorted()` call itself is OUTSIDE the inner try/except block, so the exception propagates all the way to the runner's outer try/except, which sets `tracker_rows = []`.

**Why it's hard to find:** The debug prints inside `_run_magroute` (MAGROUTE_DONE, MAGROUTE_ROW, MR_DISPATCH) all execute correctly before the exception. The exception happens in the batch insertion phase AFTER the main loop, making it look like `process_active_tracks` returned normally with 1 row. Only by adding a `PAT_RETURN` print right before `return emitted` was it possible to confirm the exception path.

**When it triggers:** At aeth candle 16:49, MISC_MAGROUTE fires isDone and creates MISC_MAGROUTE_MAIN (insert at `active_tracks_count=2`). Simultaneously, MISC_C4_CAP from the DoubleTrack of MISC_MAGROUTE_MAIN at 16:24 is also being inserted (also at index 2). Two Track objects at the same index → sorted() TypeError.

---

## 5. Testing Report

```
247 passed in 409.62s (0:06:49)

Parity scores:
  aeth:  100.0% (was 94.9%)
  fxeth: 100.0%
  peth:  100.0%
  pbtc:  100.0%
  abtc:   99.2% (MC_id format pre-existing)
  fxbtc:  98.1% (2 rows MR=2 vs 1 pre-existing)
```

---

## 6. Bugs Found and Fixed

| ID | Bug | Root Cause | Fix |
|----|-----|-----------|-----|
| B-026 | aeth row 9 at 19:43 instead of 16:49 | `sorted(tracks_to_insert, reverse=True)` raises TypeError when two Track insertions share the same insert_idx; exception silently drops entire candle's rows | `key=lambda x: x[0]` in sorted() call |

---

## 7. Non-Obvious Discoveries

1. **Silent exception pattern**: The runner's `except Exception as _tp_exc: tracker_rows = []` catches ANY exception from `process_active_tracks`, including ones that happen AFTER the debug prints show the row was produced. Debug prints in `_run_magroute` are not sufficient evidence that rows will reach the runner — must also verify the batch operations after the main loop.

2. **Two-insertion same-index scenario**: MISC_MAGROUTE_MAIN fires at 16:24 and creates both MISC_MAGROUTE (via `insert_track`) AND MISC_C4_CAP (via `double_track`), both at `idx+1`. At 16:24 this works because `sorted([(1, MR), (1, C4)])` raises TypeError... actually at 16:24 the same bug would have occurred. But at 16:24, MISC_C4_CAP was inserted as `double_track` via `tracks_to_insert.append((idx+1, double_track))`. If `insert_track` and `double_track` have the same index, sorted() would fail at 16:24 too. However the runner at 16:24 did capture the row, which implies at 16:24 only 1 item was in `tracks_to_insert` OR they had different indices.

3. **DoubleTrack is a MISC_C4_CAP**: The DoubleTrack created by MISC_MAGROUTE_MAIN at 16:24 is a MISC_C4_CAP track for restarting the capacity route. This is inserted into the tracker and persists through the 16:25-16:48 candles (as a PrepCap accumulation track), then at 16:49 tries to insert AGAIN (from some lifecycle), colliding with MISC_MAGROUTE's new MISC_MAGROUTE_MAIN insertion.

---

## 8. Deferred Items

| Item | Reason | Impact |
|------|--------|--------|
| abtc 99.2%: MC_id format | Pre-existing infrastructure issue (UUID vs legacy format) | Non-critical |
| fxbtc 98.1%: MR=2 vs MR=1 (2 rows) | MISC_MAGROUTE created after MCEND, needs investigation | Low |

---

## 9. Next Phase Preview

With aeth at 100%, the remaining gaps are:
- **abtc**: MC_id format (1 row, pre-existing, non-critical)  
- **fxbtc**: 2 rows with MR=2 vs MR=1 discrepancy (MISC_MAGROUTE after MCEND)

The core tracker loop is now solid. Next work items:
1. Investigate fxbtc MR=2 vs MR=1 discrepancy (likely `insert_idx` offset issue)
2. Verify MISC_C4_CAP DoubleTrack insertion ordering at 16:24 doesn't also cause collisions

---

## 10. Checklist Verification

- [x] Bug identified and fixed
- [x] All 247 tests pass
- [x] No regressions in any pair
- [x] Debug prints removed from production code
- [x] PROGRESS.md updated
- [x] LESSONS-LEARNED.md updated (L-066)
- [x] Phase report created
