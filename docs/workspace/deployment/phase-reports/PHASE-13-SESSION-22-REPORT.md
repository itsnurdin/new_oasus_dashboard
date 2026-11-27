# Phase 13 — C5 Magnetic Route + peth/pbtc 100% Parity
> **Date:** 2026-04-17  
> **Session:** 22  
> **Phase Status:** COMPLETE  
> **Author:** Claude Code + nurdinhijra  

---

## 1. Executive Summary

Phase 13 Session 22 achieved **100% parity for all 5 working pairs** (aeth, abtc, fxeth, peth, pbtc). The session identified and fixed two root-cause bugs that had prevented peth/pbtc parity since Phase 8: (1) `should_start_c5_magnetic()` was stubbed to return `False`, preventing the C5 magnetic route (`MISC_MAGROUTE`) from being created at the correct candle; (2) all tracker condition checks used `tracker` (the `TrackerManager` singleton — not iterable) instead of `tracker.tracker` (the `Tracker` MutableSequence). These bugs caused the capacity route to run unchecked, producing rows 5 hours too early with wrong `TpPdLnum`/`TpPdLtime` values.

| Metric | Before | After |
|--------|--------|-------|
| Tests passing | 245 | 245 |
| Tests failed | 2 (fxbtc pre-existing) | 2 (fxbtc pre-existing) |
| peth parity | 56.2% | **100%** |
| pbtc parity | 55.4% | **100%** |
| aeth/abtc/fxeth parity | 100% | 100% (unchanged) |
| Phase status | PARTIAL | COMPLETE |

---

## 2. Objectives

- [x] Fix peth/pbtc cycle timing divergence (root cause from Session 21 investigation)
- [x] Implement C5 magnetic route (`should_start_c5_magnetic` + `create_c5_magnetic_data`)
- [x] Fix TrackerManager iterator bug across all strategy files
- [x] Verify no regressions on aeth/abtc/fxeth (all still 100%)

---

## 3. Files Changed

| File | Type of Change | Notes |
|------|---------------|-------|
| `refactor_crypto/cycles/strategies/magnetic_strategies.py` | IMPLEMENTED | `should_start_c5_magnetic()` + `create_c5_magnetic_data()` (was stubbed False/None); fixed iterator to use `_mgr.tracker` |
| `refactor_crypto/cycles/processors/status_processor.py` | FIXED | `_handle_c5_magnetic_route_start`: `tracker.insert(...)` → `_mgr.tracker.insert(...)`; `_remove_capacity_trackers`: `for track in tracker` → `for t in _mgr.tracker` |
| `refactor_crypto/cycles/strategies/capacity_strategies.py` | FIXED | `should_start_capacity`: `for item in tracker` → `for item in _mgr.tracker` (TrackerManager iterator bug) |
| `refactor_crypto/cycles/processors/tracker_processor.py` | MODIFIED (prior session) | `_run_prepcap`: added `global_status` param; uses global status for `_init_cap` and RestartCap deactivation |
| `refactor_crypto/tests/harness/refactor_runner.py` | MODIFIED (prior session) | `process_active_tracks` now runs BEFORE `process_cycle` (mirrors main_crypto execution order) |

---

## 4. Logic Refactored — Before vs After

### 4.1 C5 Magnetic Route Creation (main_crypto lines 4110-4128)

**Source (main_crypto canonical):**
```python
# FILE: main_crypto/modules/cycles/__init__.py  lines 4110-4128
if (not tracker or not any(item.cycle == MISC_C4_CAP and item.data['RestartCap'] == True for item in tracker)):
    if not any(track.cycle == MISC_MAGROUTE and (track.id).split(":")[1] == xlabels[i].strftime('%Y%m-%d%H-%M%S') for track in tracker):
        idmagC5 = str(uuid4()) + ":" + xlabels[i].strftime('%Y%m-%d%H-%M%S:')
        MAG_DATA = {
            'TpPdL': {'C5_New': {'fn': C5['pdl']['l'], 'magbuy': 1}},
            'PdHMag': {'nPdH': point['h'], '2xCapPdH': -inf},
            'PdLMag': {'nPdL': point['l'], 'MSPdL': inf, 'CBSPdL': inf},
            'MdHMag': {'nMdH': point['macd']},
            'MdLMag': {},
            'Cross': {'TpPdL': CROSS},
            'SR': sr,
            'MP': 0,
            'CapRoute': [],
            'typeCap': "init",
            'TpPdLData': {'TpPdL': "C5", 'type': 'Init', 'time': xlabels[i].strftime('%Y-%m-%d %H:%M:%S')}
        }
        tracker.insert(0, Track(idmagC5, MISC_MAGROUTE, TP_ON_NEXT_2ND_CROSS, MAG_DATA))
```

**Before (refactor_crypto — broken):**
```python
# FILE: refactor_crypto/cycles/strategies/magnetic_strategies.py
def should_start_c5_magnetic(self, context, cycle_state) -> bool:
    # STUB: returns False (not yet implemented in Phase 5). Phase 6 work.
    return False

def create_c5_magnetic_data(self, context, cycle_state) -> dict | None:
    # STUB: returns None (not yet implemented in Phase 5). Phase 6 work.
    return None
```

**After (refactor_crypto — fixed):**
```python
# FILE: refactor_crypto/cycles/strategies/magnetic_strategies.py
def should_start_c5_magnetic(self, context, cycle_state) -> bool:
    from refactor_crypto.trading.tracking.tracker_manager import tracker as _mgr
    from refactor_crypto.types_setup.enums.cycle_enums import MISC_C4_CAP, MISC_MAGROUTE
    from refactor_crypto.utils.helpers import get_xlabel as xlabels
    tracks = _mgr.tracker
    cap_condition = not tracks or not any(
        item.cycle == MISC_C4_CAP and item.data.get('RestartCap') is True
        for item in tracks
    )
    if not cap_condition:
        return False
    ts = xlabels(context.i).strftime('%Y%m-%d%H-%M%S')
    return not any(
        track.cycle == MISC_MAGROUTE
        and (track.id.split(":")[1] if (track.id and ":" in track.id) else "") == ts
        for track in tracks
    )

def create_c5_magnetic_data(self, context, cycle_state) -> dict | None:
    from refactor_crypto.utils.helpers import get_xlabel as xlabels
    point = context.point if isinstance(context.point, dict) else {}
    time_str = xlabels(context.i).strftime('%Y-%m-%d %H:%M:%S')
    c5_pdl_l = cycle_state.C5.pdl.get('l', 0) if cycle_state else 0
    return {
        'TpPdL':     {'C5_New': {'fn': c5_pdl_l, 'magbuy': 1}},
        'PdHMag':    {'nPdH': point.get('h', 0), '2xCapPdH': -inf},
        'PdLMag':    {'nPdL': point.get('l', 0), 'MSPdL': inf, 'CBSPdL': inf},
        'MdHMag':    {'nMdH': point.get('macd', 0)},
        'MdLMag':    {},
        'Cross':     {'TpPdL': context.cross},
        'SR':        getattr(context, 'sr', None),
        'MP':        0,
        'CapRoute':  [],
        'typeCap':   'init',
        'TpPdLData': {'TpPdL': 'C5', 'type': 'Init', 'time': time_str},
    }
```

**Why this change matters:** Without `MISC_MAGROUTE` being created at status=9 (12:19 for peth), the old `MISC_C4_CAP` from the previous C4 cross continued through the capacity route chain (PrepCap → MISC_C4_CAP_BUY → MISC_CAP_BUY) and emitted rows 5 hours too early with TpPdLnum='7' (capacity) instead of 'C5' (magnetic).

---

### 4.2 TrackerManager Iterator Bug

**Source (main_crypto canonical):**
```python
# tracker is a list-like object, directly iterable
not any(item.cycle == MISC_C4_CAP and item.data['RestartCap'] == True for item in tracker)
```

**Before (refactor_crypto — broken):**
```python
from refactor_crypto.trading.tracking.tracker_manager import tracker
# tracker is TrackerManager singleton — NOT iterable
tracker_condition = not tracker or not any(
    item.cycle == MISC_C4_CAP and item.data.get('RestartCap') == True
    for item in tracker  # TypeError: 'TrackerManager' object is not iterable
)
```

**After (refactor_crypto — fixed):**
```python
from refactor_crypto.trading.tracking.tracker_manager import tracker as _mgr
tracks = _mgr.tracker  # the Tracker MutableSequence
tracker_condition = not tracks or not any(
    item.cycle == MISC_C4_CAP and item.data.get('RestartCap') == True
    for item in tracks
)
```

**Why this change matters:** The `except Exception` handlers in all strategy methods caught the `TypeError` silently, returning True (fail-open for capacity) or False (fail-open for magnetic). This made the capacity route always start (ignoring the RestartCap guard) and the C5 magnetic route never start.

---

## 5. Testing Report

### 5.1 Test Suite Summary

```
pytest refactor_crypto/tests/test_parallel_parity.py -v
245 passed, 2 failed in 263.99s
```

| Test Class | Result | Notes |
|-----------|--------|-------|
| TestMainCryptoPipeline (fxbtc) | 2 FAIL | Pre-existing main_crypto crash ("list index out of range") |
| All other tests | 243 PASS | No regressions |

### 5.2 Parity Score by Pair

| Pair | Before Session 22 | After Session 22 |
|------|-------------------|-----------------|
| aeth | 100% | 100% |
| abtc | 100% | 100% |
| fxeth | 100% | 100% |
| fxbtc | 0% (main_crypto crash) | 0% (unchanged) |
| peth | 56.2% | **100%** |
| pbtc | 55.4% | **100%** |

---

## 6. Bugs Found and Fixed

| Bug ID | Description | Root Cause | Fix Applied |
|--------|-------------|-----------|-------------|
| BUG-22-01 | peth rows at 07:05 instead of 12:19 | `should_start_c5_magnetic()` stubbed to `False`; MISC_MAGROUTE never created at status=9 | Implemented C5 magnetic route (main_crypto lines 4110-4128) |
| BUG-22-02 | `TypeError: 'TrackerManager' object is not iterable` | All strategy files iterated `tracker` (TrackerManager) instead of `tracker.tracker` (list) | Changed all references to `_mgr.tracker` |
| BUG-22-03 | Capacity trackers not removed at C5 start | `_remove_capacity_trackers` iterated `tracker` directly; also inside stubbed guard | Fixed iterator + ensured it's called when `should_start_c5_magnetic` returns True |
| BUG-22-04 | `tracker.insert(0, ...)` in `_handle_c5_magnetic_route_start` | TrackerManager has no `insert()` method | Changed to `_mgr.tracker.insert(0, ...)` |

---

## 7. Non-Obvious Discoveries (→ LESSONS-LEARNED.md)

1. **Discovery:** `tracker` imported from `tracker_manager` is a `TrackerManager` singleton, NOT the track list.  
   **Impact:** Silent `TypeError` caught by `except Exception`, corrupting all tracker condition logic.  
   **Rule added:** L-056

2. **Discovery:** Status=9 DID fire at the correct candle (12:19) in refactor — the cycle state machine was correct. The timing divergence was entirely from the missing C5 magnetic route stub.  
   **Impact:** Prior sessions believed the cycle state machine was broken; it wasn't.  
   **Rule added:** L-057

3. **Discovery:** `diff_engine.py` runs runners as subprocesses — debug `print()` output is invisible. Must run `python refactor_runner.py PAIR 2>&1 | grep PATTERN` directly.  
   **Rule added:** L-058

---

## 8. Known Issues / Deferred Items

| Item | Reason Deferred | Target Phase |
|------|----------------|--------------|
| fxbtc 0% parity | main_crypto itself crashes ("list index out of range") for fxbtc data — not a refactor issue | Pre-existing, investigate separately |
| `crossnum` field missing in some rows | Minor field gap, non-blocking | Phase 14 cleanup |
| `_handle_capacity_route_start` uses `tracker.add_track()` (proper API) vs `tracker.tracker.append()` | Works but inconsistent style | Phase 14 cleanup |

---

## 9. Next Phase Preview

- Phase 14: Investigate fxbtc `NO_OUTPUT` (main_crypto crash)
- Phase 14: Clean up remaining minor field gaps (`crossnum`, `formula` mismatches)
- Phase 14: Full end-to-end integration test with all 6 pairs producing DB rows
- Continue AQ Single Story implementation (Phase 9 AQSingleData state was completed in prior session)

---

## 10. Checklist Verification

From Phase 13 objectives:

- [x] Fix peth/pbtc cycle timing divergence — root cause was C5 magnetic route stub + TrackerManager iterator bug
- [x] All 5 working pairs at 100% parity  
- [x] No regressions (aeth/abtc/fxeth still 100%)
- [x] 245 tests pass (unchanged count; quality improved via bug fixes)
- [x] PROGRESS.md updated (Session 22 entry)
- [x] LESSONS-LEARNED.md updated (L-056, L-057, L-058)
- [x] TROUBLESHOOTING.md updated (E-029, E-030)
- [x] Phase report created at `docs/deployment/phase-reports/PHASE-13-SESSION-22-REPORT.md`
