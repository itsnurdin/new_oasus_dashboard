# Phase 7 — Tracker-Driven Row Builder — Session 12 Report
> **Date:** 2026-04-15
> **Session:** 12
> **Phase Status:** PARTIAL
> **Author:** Claude Code + nurdinhijra

---

## 1. Executive Summary

Session 12 established the foundational infrastructure for tracker-driven row emission in refactor_crypto. The three main_crypto row-building functions (`HCLatest()`, `tableinfoHC()`, `tableinfo()`) were ported into a clean OOP `RowBuilder` class with full test coverage. `TrackerProcessor` was completely rewritten to fix a critical global-singleton bug and return `list[dict]` rows. The runner was updated with a bridge pattern: tracker rows when available, cross-event fallback when tracker is empty (current state since track population is deferred to Phase 8). Four comprehensive architecture docs were created covering data flow, component ownership, process flow, and refactoring delta.

| Metric | Before | After |
|--------|--------|-------|
| Tests passing | 202 | **237** |
| Tests failing (pre-existing) | 10 | 10 |
| New tests added | 0 | 35 (TestRowBuilder) |
| Phase status | Phase 6 PARTIAL | Phase 7 PARTIAL |
| RowBuilder class | ✗ | ✓ (3 builders, 5 helpers) |
| TrackerProcessor singleton bug | ✗ | ✓ (fixed) |
| Tracker returns list[dict] | ✗ | ✓ |
| Runner bridge | ✗ | ✓ |
| Architecture docs | ✗ | ✓ (4 files, ~1,200 lines) |

---

## 2. Objectives

From `REFACTOR-MAIN-LOGIC-PLAN.md` Phase 7 work initiated this session:

- [x] Port `HCLatest()` → `RowBuilder.hc_latest()` (exact behavioral match)
- [x] Port `tableinfoHC()` → `RowBuilder.tableinfo_hc()` (crossnum hardcoded to 1)
- [x] Port `tableinfo()` → `RowBuilder.tableinfo()` (fC/sC branches, None guard)
- [x] Port `routecheck()` → `RowBuilder._routecheck()` (None when tppdlnum is None)
- [x] Fix `TrackerProcessor` global singleton bug
- [x] Return `list[dict]` from `process_active_tracks()`
- [x] Wire `TrackerProcessor` into `CycleEngine.__init__`
- [x] Add tracker bridge to `refactor_runner._stage_cycle_engine()`
- [x] Add 35 unit tests (`TestRowBuilder`)
- [x] Create architecture docs (DATA-FLOW, COMPONENT-MAP, PROCESS-FLOW, REFACTORING-DELTA)
- [ ] Port hardcode track population (deferred Phase 8)
- [ ] Port capacity/magnetic track population (deferred Phase 8)
- [ ] Achieve parity score ≥ 85% (requires Phase 8 track population)

---

## 3. Files Changed

| File | Type of Change | Lines | Notes |
|------|---------------|-------|-------|
| `refactor_crypto/cycles/processors/row_builder.py` | CREATE | 441 | RowBuilder — exact port of 3 main_crypto row builders |
| `refactor_crypto/cycles/processors/tracker_processor.py` | REWRITE | ~160 | Fixed singleton bug; now returns list[dict] |
| `refactor_crypto/core/engine/cycle_engine.py` | MODIFY | +2 | Import + activate tracker_processor in __init__ |
| `refactor_crypto/tests/harness/refactor_runner.py` | MODIFY | +50 | Phase 7 bridge: tracker rows + cross-event fallback |
| `refactor_crypto/tests/test_parallel_parity.py` | MODIFY | +210 | Added TestRowBuilder class (35 tests) |
| `docs/architecture/DATA-FLOW.md` | CREATE | ~280 | System-level data flow diagrams |
| `docs/architecture/COMPONENT-MAP.md` | CREATE | ~280 | Every file ownership + calls |
| `docs/architecture/PROCESS-FLOW.md` | CREATE | ~280 | Step-by-step per-candle processing |
| `docs/architecture/REFACTORING-DELTA.md` | CREATE | ~230 | Phase 0→7 before/after |
| `docs/ECC/PROGRESS.md` | MODIFY | +70 | Session 12 entry |
| `docs/ECC/LESSONS-LEARNED.md` | MODIFY | +50 | L-035, L-036, L-037 |
| `docs/deployment/REFACTOR-MAIN-LOGIC-PLAN.md` | MODIFY | +8 | Phase 6 checklist updated with Session 12 items |

---

## 4. Logic Refactored — Before vs After

### 4.1 TrackerProcessor Global Singleton Bug

**Source (main_crypto canonical):**
```python
# main_crypto/modules/cycles/__init__.py
# At module level (global):
tracker = Tracker()   # <-- single Tracker instance

# Inside process():
for j in tracker:    # <-- iterates the single global tracker
    ...
```

**Before (refactor_crypto — broken):**
```python
# refactor_crypto/cycles/processors/tracker_processor.py
def process_active_tracks(self, context):
    from ...trading.tracking.tracker_manager import TrackerManager
    tracker = TrackerManager().tracks   # BUG: creates new EMPTY instance each call
    # tracker is always [], returns nothing
    return None   # no rows ever emitted
```

**After (refactor_crypto — fixed):**
```python
# refactor_crypto/cycles/processors/tracker_processor.py
def process_active_tracks(self, cross, time, data, mr_num=None) -> list[dict]:
    # Import the module-level singleton, NOT TrackerManager()
    from refactor_crypto.trading.tracking.tracker_manager import tracker as _global_tracker
    from refactor_crypto.cycles.processors.row_builder import RowBuilder

    active_tracks = list(_global_tracker.tracker)   # snapshot
    if not active_tracks:
        return []   # correct: empty list, not None

    emitted = []
    for track in active_tracks:
        row = self._emit_row_for_track(track, cross, time, data, mr_num, RowBuilder)
        if row is not None:
            emitted.append(row)
        track.addCross(cross, False)   # advance track cross counters
        if track.isDone():
            tracks_to_remove.append(track)
    return emitted   # list[dict]
```

**Behavioral explanation:** In main_crypto, the tracker is a module-level singleton. All track mutations accumulate across candles in the same process. In refactor_crypto, `TrackerManager()` was creating a fresh empty instance each call — meaning zero tracks were ever seen. The fix imports the module-level `tracker` variable (the actual singleton).

---

### 4.2 RowBuilder.tableinfo() — Exact Port of datacollect.tableinfo()

**Source (main_crypto canonical — datacollect.py lines 418-533):**
```python
fC = (-.1, -1)
sC = (.1, 1)

def tableinfo(time, cross, dataTrack, data, route, id,
              MRnum=None, MS_CBS_TP_PdL=None, EntryType=None,
              formula=None, crossnum=None, action=None, TpPdLnum=None):
    if cross not in fC and cross not in sC:
        return None
    cross_str = {-0.1: '+1stC', -1: '-1stC', 0.1: '-2ndC', 1: '+2ndC'}[cross]
    MR = "END" if MRnum is not None and MRnum+1 == 4 else (MRnum+1 if MRnum else None)
    # ... fC branch: mdl=data['mdl'], pdl=data['pdl'], mdh=None, pdh=None
    # ... sC branch: mdl=None, pdl=None, mdh=data['mdh'], pdh=data['pdh']
    return {full row dict}
```

**Before (refactor_crypto — missing):**
```python
# No equivalent existed. Row building was ad-hoc in refactor_runner:
row = {
    "time": time_str,
    "open": point.get("o"),
    "macd": point.get("macd"),
    # ... manually constructed, no branch logic, no MC_id, no TpPdL fields
}
```

**After (refactor_crypto — RowBuilder.tableinfo()):**
```python
# refactor_crypto/cycles/processors/row_builder.py
@classmethod
def tableinfo(cls, time, cross, data_track, data, route, track_id,
              mr_num=None, ms_cbs_tp_pdl=None, entry_type=None,
              formula=None, crossnum=None, action=None, tppdlnum=None) -> dict | None:
    if cross not in _FC and cross not in _SC:
        return None                          # identical guard

    time_str   = time.strftime("%Y-%m-%d %H:%M:%S")
    cross_str  = cls._cross_str(cross)      # identical 4-way mapping
    mr_val     = cls._mr_field(mr_num)      # identical sentinel logic
    mc_id_str  = cls._mc_id(track_id)      # split('-', 1)[0]
    bid_val, ask_val = cls._bid_ask(data)
    route_str  = cls._routecheck(data_track, tppdlnum)   # almost always None

    row = {...all keys...}

    if cross in _FC:                        # fC branch: identical to main_crypto
        row["mdl"] = data.get("mdl")
        row["pdl"] = data.get("pdl")
        row["mdh"] = None
        row["pdh"] = None
    else:                                   # sC branch: identical to main_crypto
        row["mdl"] = None
        row["pdl"] = None
        row["mdh"] = data.get("mdh")
        row["pdh"] = data.get("pdh")
    return row
```

---

### 4.3 Runner Bridge (Cross-Event Fallback)

**Before (Phase 6 — always cross-event row):**
```python
# refactor_runner._stage_cycle_engine()
cycle_result = engine.process_cycle(ctx)
# Manually build row for every cross event:
row = {"time": time_str, "open": ..., "MR": current_mr, ...}
if cross_result is not False:
    rows_produced.append(row)
```

**After (Phase 7 bridge):**
```python
cycle_result = engine.process_cycle(ctx)

# Phase 7: attempt tracker-driven emission
tracker_rows = engine.tracker_processor.process_active_tracks(
    cross=cross_result,
    time=xlabels[i - 1],        # correct time from runner (not context.current_time)
    data=point,
    mr_num=current_mr_num,
)

if tracker_rows:
    rows_produced.extend(tracker_rows)    # tracker-driven (target behavior)
elif cross_result is not False:
    row = {cross_event_fallback}          # backward compat (Phase 4-6 unchanged)
    rows_produced.append(row)
```

---

## 5. Testing Report

### Full Suite Results

```
Platform: darwin / Python 3.10.18
Run command: pytest refactor_crypto/tests/test_parallel_parity.py -q

Results: 237 passed, 10 failed in 370s
```

### Test Class Breakdown

| Class | Tests | Pass | Fail | Notes |
|-------|-------|------|------|-------|
| TestMainCryptoPipeline | 12 | 2 | 10 | Pre-existing: IndexError in main_crypto for abtc/peth/pbtc/fxeth/fxbtc |
| TestRefactorCapabilities | 6 | 6 | 0 | |
| TestIndicatorParity | 6 | 6 | 0 | |
| TestSecondaryIndicatorParity | 24 | 24 | 0 | |
| TestSRParity | 25 | 25 | 0 | |
| TestCycleParity | 22 | 22 | 0 | |
| TestStatusMachine | 7 | 7 | 0 | |
| TestPhase0GapReport | 2 | 2 | 0 | |
| TestCrossDetectionParity | 12 | 12 | 0 | |
| TestSlingValidatorParity | 10 | 10 | 0 | |
| TestTwinValidatorParity | 20 | 20 | 0 | |
| TestFormulaDetectionParity | 22 | 22 | 0 | |
| TestRouteParity | 30 | 30 | 0 | |
| **TestRowBuilder (NEW)** | **35** | **35** | **0** | All Phase 7 builders verified |

### New Tests Added

`TestRowBuilder` — 35 tests covering:
- `_cross_str()` — 5 tests (all 4 canonical values + unknown)
- `_mr_field()` — 4 tests (None, 0→1, 2→3, 3→"END")
- `_mc_id()` — 3 tests (split first hyphen, None, no hyphen)
- `_bid_ask()` — 4 tests (normal, missing, string-None, empty list)
- `_routecheck()` — 2 tests (tppdlnum=None, missing TpPdL)
- `_tppdl_fields()` — 2 tests (absent, present)
- `hc_latest()` — 6 tests (all keys, crossnum param, macd=None, MR sentinel, MC_id, _source)
- `tableinfo_hc()` — 2 tests (crossnum hardcoded to 1, macd=None)
- `tableinfo()` — 7 tests (unknown cross=None, fC branch, sC branch, macd/signal, _source, both fC values, both sC values)

---

## 6. Bugs Found and Fixed

| ID | Root Cause | Fix Applied |
|----|------------|------------|
| BUG-S12-1 | `TrackerProcessor` created `TrackerManager()` (new empty instance) instead of using global singleton | Import `tracker` module-level variable; use `_global_tracker.tracker` |
| BUG-S12-2 | `TrackerProcessor.process_active_tracks()` returned `None` (no rows, wrong type) | Changed to `list[dict]` with proper row emission via RowBuilder |
| BUG-S12-3 | `refactor_runner` hardcoded `context.current_time` (always `xlabels[0]`) | Use `xlabels[i-1]` directly from runner loop |

---

## 7. Non-Obvious Discoveries

1. **L-035: Global tracker singleton** — `TrackerManager().tracker` is a new empty instance each call. Must import `tracker` (module-level variable).

2. **L-036: Phase 7 tracker always empty** — No tracks created yet because hardcode/cap/mag processors not ported. `TrackerProcessor` correctly returns `[]`. Bridge fallback handles this. After Phase 8, tracker will have real tracks.

3. **L-037: `context.current_time` is always `xlabels[0]`** — `ProcessingContext.i` defaults to 0 when OHLC dict has no `'i'` key (harness doesn't set this). Use runner's `xlabels[i-1]` for correct candle time.

4. **RowBuilder `_source` metadata** — Added `"_source"` field (e.g., `"tableinfo"`, `"hc_latest"`, `"cross_event_fallback"`) not in main_crypto. Helps trace which builder emitted each row during debugging.

---

## 8. Known Issues / Deferred Items

| Item | Reason Deferred | Target Phase |
|------|----------------|-------------|
| Hardcode track population (HC AO/AC) | Requires full hardcode processor port | Phase 8 |
| Capacity track creation (MISC_C4_CAP, MISC_CAP_BUY) | Complex capacity state machine | Phase 8 |
| Magnetic route track creation (MISC_MAGROUTE, MISC_MAGROUTE_MAIN) | Complex magnetic state machine | Phase 8 |
| F02/F03 track creation | Complex pattern matching | Phase 8 |
| `magnetic_route()` branches beyond n1stC | Need real test data with those branches | Phase 8 |
| `current_mp` counter incremented by tracker events | Tracker not yet populated | Phase 8 |
| AQ Single Story (VA0/VA1/VA2, Xpip, zones) | Full aqsingle.py port | Phase 7 remaining |
| Parity score ≥ 85% | Blocked by tracker not populated | Phase 8 |

---

## 9. Next Phase Preview

**Phase 8: Full Tracker Parity (Track Population)**

1. Port hardcode processor — HC AO/AC events emit rows via `RowBuilder.hc_latest()` and `RowBuilder.tableinfo_hc()`
2. Port capacity track creation — when C4 capacity conditions met, create `MISC_C4_CAP` → `MISC_CAP_BUY` → `MISC_CAP_BUY` tracks and populate tracker
3. Port magnetic route track creation — when C4/C5 magnetic conditions met, create `MISC_MAGROUTE` → `MISC_MAGROUTE_MAIN` tracks
4. Port F02/F03 track creation
5. With real tracks in tracker, `TrackerProcessor.process_active_tracks()` returns real rows
6. Remove `"cross_event_fallback"` fallback (no longer needed)
7. Run diff_engine to measure parity score improvement

**AQ Single Story (Phase 7 remaining):**
- `aqsingle.py` (2,105 lines) → `aq/engines/`, `aq/processors/`, `aq/services/`
- VA0/VA1/VA2 counting, Xpip tracking, zone detection, AC/AO

---

## 10. Checklist Verification (from REFACTOR-MAIN-LOGIC-PLAN.md)

**Phase 6 items completed this session:**
- [x] `RowBuilder` class — exact ports of HCLatest/tableinfo/tableinfoHC (Session 12)
- [x] `TrackerProcessor` rewritten — global singleton + list[dict] return (Session 12)
- [x] `CycleEngine.tracker_processor` activated (Session 12)
- [x] `refactor_runner.py` bridge: tracker rows → use; empty → cross-event fallback (Session 12)
- [x] `TestRowBuilder` — 35 tests added, all pass (Session 12)

**Still pending:**
- [ ] Tracker-driven row emission with real tracks (Phase 8)
- [ ] Parity score target ≥ 85%
