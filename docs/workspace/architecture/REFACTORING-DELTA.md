# Refactoring Delta — Phase 0 → Phase 10

**Last updated:** 2026-04-17 (Session 17 / Phase 10)

Before-and-after comparison for each refactoring phase. Tracks what changed,
what was the broken state before the fix, and what the correct state is after.

---

## Summary Table

| Phase | Goal | Status | Tests | Parity |
|-------|------|--------|-------|--------|
| Phase 0 | Parallel-run harness (48 parity tests) | **COMPLETE** | 12/12 | 39.3% baseline |
| Phase 1 | Fix stubs, unblock all imports | **COMPLETE** | 6/6 | ~45% |
| Phase 2 | Secondary indicator parity (PDH/PDL/MDH/MDL + bidask) | PARTIAL (bidask deferred) | 24/24 | ~60% |
| Phase 3 | SR Manager verification (96 ETH + 30 BTC levels) | **COMPLETE** | 25/25 | ~65% |
| Phase 4 | C1-C6 cycle engine (core state machine) | PARTIAL (cross wired, status machine partial) | 22/22 + 7 skip | ~70% |
| Phase 5 | Cross detection + patterns (sling/twin/F02/F03) | **COMPLETE** | cross + sling + twin + formula | ~75% |
| Phase 6 | Route logic (magnetic + capacity routes) | PARTIAL (route_engine complete, tracker deferred) | 30/30 | ~80% |
| Phase 7 | Tracker-driven row emission (row_builder, TrackerProcessor) | PARTIAL (RowBuilder complete, tracker not yet populated) | 35/35 | ~85% |
| Phase 8 | MISC_MAGROUTE branches + isDone row emission | PARTIAL (3xn1stC–5xn1stC + isDone) | session 14+15 | 92.2% |
| Phase 9 | AQSingleData initial state port | **COMPLETE** | 20/20 aeth | 96.1% |
| Phase 10 | Test correctness audit (3 outdated tests fixed) | **COMPLETE** | 237/247 total | 96.1% |
| Phase 11 | MC_id structural parity + multi-pair runner isolation | **COMPLETE** | 245/247 total | 100.0% (aeth) |

**Total passing as of Phase 11:** 245 / 247 (2 failures: fxbtc only — main_crypto Magroute bug)

---

## Phase 0: Parallel-Run Harness

**Before:** No way to compare main_crypto vs refactor_crypto output.

**After:**
- `refactor_crypto/tests/harness/main_crypto_runner.py` — runs legacy pipeline
- `refactor_crypto/tests/harness/refactor_runner.py` — runs refactor pipeline
- `refactor_crypto/tests/harness/diff_engine.py` — field-by-field comparison
- `refactor_crypto/tests/test_parallel_parity.py` — 12 initial parity tests

**Key insight:** March .npy files have real data; May .npy files are stubs (278B). Always use march files.

---

## Phase 1: Stub Fixes

**Before:** Many imports failed due to empty stub files.

**Broken state:**
```python
# aq/engines/single_engine.py — empty (0 bytes)
# aq/engines/collection_engine.py — empty (0 bytes)
# Missing: tracker_manager global singleton
# Missing: add_to_history in cycle_processor
```

**After:** All imports succeed; remaining stubs have placeholder implementations.

**Files fixed:** `aq/engines/single_engine.py`, `aq/engines/collection_engine.py`, `aq/data/storage.py`, `aq/data/adapters.py`, `trading/tracking/tracker_manager.py`

---

## Phase 2: Secondary Indicator Parity

**Goal:** PDH/PDL/MDH/MDL calculations match main_crypto.

**Before:**
```python
# secondary_indicators.py — calculated PDH/PDL correctly but bidask missing
alldata[i]['pdh'] = max(recent_candles, key=lambda x: x['h'])['h']
alldata[i]['pdl'] = min(recent_candles, key=lambda x: x['l'])['l']
# bidask: not merged (combine_data_static() not implemented)
```

**After:**
```python
# combine_data_static() implemented in refactor_runner.py
# bidask merged via pandas merge on timestamp
alldata[i]['bidaskdata'] = [[ask,bid,last,vol,...], ...]
# 24 tests: TestSecondaryIndicatorParity — all pass
```

**Deferred:** bidask in main pipeline (only in harness for now).

---

## Phase 3: SR Manager Verification

**Goal:** `SRManager.setlines()` produces same mainSR/nextR/nextS as main_crypto's `types.SRManager`.

**Before:**
```python
# sr_manager.py — getPercentage() was symmetric (WRONG)
def getPercentage(self, pct, nextS=False):
    spread = self.nextR - self.nextS  # symmetric spread
    return self.mainSR + spread * pct  # wrong for nextS=True case
```

**After (L-034):**
```python
def getPercentage(self, pct, nextS=False):
    if nextS:
        return self.mainSR - (self.mainSR - self.nextS) * pct   # downward ref
    return self.mainSR + (self.nextR - self.mainSR) * pct       # upward ref
```

**Key discovery (L-034):** The two formula branches use DIFFERENT reference points, not a symmetric spread.

**Tests:** 25 SR parity tests pass (ETH 96 levels + BTC 30 levels, exact match).

---

## Phase 4: Cycle Engine Core

**Goal:** Wire cross detection, tandem, hardcode, status machine (C1-C6).

**Before:**
```python
# cycle_engine.py — process_cycle() returned immediately
def process_cycle(self, context):
    return {}  # nothing wired
```

**After:**
```python
def process_cycle(self, context):
    # 1. Cross from ctx.cross (pre-computed by runner)
    if ctx.cross is not False:
        global_state.last_cross = ctx.cross
        tracker.add_cross_to_all_tracks(ctx.cross, False)

    # 2. Tandem logic
    self._handle_tandem_logic(ctx.cross)

    # 3. Status machine
    status_result = self.status_processor.process_cycle_status(
        ctx, self.cycle_state, self.global_state
    )

    return self.cycle_state.get_all_cycles()
```

**Key fix:** `cross_pure()` added to `indicators/cross.py` — stateless, per-pair (prevents cross-pair contamination when running multiple pairs).

---

## Phase 5: Cross Detection + Patterns

**Goal:** Sling / twin / F02 / F03 formula detection matches main_crypto.

**Before:**
```python
# sling_validator.py — always returned False
def validate_sling(self, ...): return False

# status_processor — no formula tracking
# current_formula always None
```

**After:**
```python
# sling_validator.py — full sling conditions
def validate_sling(self, cross, pdl, mainSR, pct):
    threshold = srm.getPercentage(pct, nextS=True)
    return pdl > threshold   # sling = PDL above SR level

# status_processor — formula set at C3/C4
self.current_formula = self._detect_formula_at_c3(ctx)

# refactor_runner reads:
current_formula = engine.status_processor.current_formula or None
```

**Tests:** `TestSlingValidatorParity`, `TestTwinValidatorParity`, `TestFormulaDetectionParity` all pass.

---

## Phase 6: Route Logic

**Goal:** Capacity and Magnetic route engines extracted; MR field wired.

**New file:** `cycles/strategies/route_engine.py`

```python
# Before — route_engine.py didn't exist; MR always None
row["MR"] = None

# After — mr_field_value() in route_engine.py
def mr_field_value(mr_num: int | None) -> int | str | None:
    if mr_num is None: return None
    next_val = mr_num + 1
    return "END" if next_val == 4 else next_val

# refactor_runner:
current_mr = mr_field_value(engine.status_processor.current_mp)
row["MR"] = current_mr
```

**Key fix (BUG-S11-1):** `_MockSR.getPercentage()` in tests was using symmetric spread, making the middle capacity zone unreachable. Fixed with asymmetric formula matching L-034.

**Tests:** 30/30 TestRouteParity pass.

---

## Phase 7: Tracker-Driven Row Emission (This Session)

**Goal:** Port main_crypto's three row-building functions into clean OOP class; wire TrackerProcessor to global singleton; bridge runner.

### 7a. RowBuilder (new file)

**Before:** No equivalent in refactor_crypto. Row building was done ad-hoc in `refactor_runner._stage_cycle_engine()` with a manually constructed dict.

**After — `cycles/processors/row_builder.py`:**
```python
class RowBuilder:
    # Port of HCLatest() — main_crypto __init__.py lines 2347-2373
    @classmethod
    def hc_latest(cls, time, cross, data_track, data, route, track_id,
                  mr_num=None, crossnum=None, ...):
        # crossnum from param (not hardcoded)
        # macd/signal always None
        return {all keys...}

    # Port of tableinfoHC() — datacollect.py lines 356-386
    @classmethod
    def tableinfo_hc(cls, ...):
        # crossnum hardcoded to 1 (main_crypto behavior)
        # macd/signal always None
        return {all keys...}

    # Port of tableinfo() — datacollect.py lines 418-533
    @classmethod
    def tableinfo(cls, time, cross, data_track, data, route, track_id,
                  mr_num=None, ...):
        if cross not in _FC and cross not in _SC: return None
        # fC branch: mdl/pdl from data; mdh/pdh = None
        # sC branch: mdh/pdh from data; mdl/pdl = None
        return {all keys...}
```

**Tests:** 35/35 TestRowBuilder pass.

### 7b. TrackerProcessor (rewritten)

**Before — broken:**
```python
class TrackerProcessor:
    def process_active_tracks(self, context):
        from ...trading.tracking.tracker_manager import TrackerManager
        tracker = TrackerManager().tracks   # BUG: creates new empty instance
        # ... undefined symbols: MISC_C4_CAP, BUY_CAPACITY_ROUTE, etc.
        # returns None
```

**After — clean:**
```python
class TrackerProcessor:
    def process_active_tracks(self, cross, time, data, mr_num=None) -> list[dict]:
        # Use global singleton — NOT TrackerManager()
        from refactor_crypto.trading.tracking.tracker_manager import tracker as _global_tracker
        from refactor_crypto.cycles.processors.row_builder import RowBuilder

        active_tracks = list(_global_tracker.tracker)
        if not active_tracks:
            return []   # empty in Phase 7; bridge fallback handles this

        emitted = []
        for track in active_tracks:
            row = self._emit_row_for_track(track, cross, time, data, mr_num, RowBuilder)
            if row is not None:
                emitted.append(row)
            track.addCross(cross, False)
            if track.isDone():
                tracks_to_remove.append(track)
        return emitted
```

### 7c. CycleEngine — TrackerProcessor activated

**Before:**
```python
# __init__.py
#self.tracker_processor = TrackerProcessor()   # commented out
```

**After:**
```python
from refactor_crypto.cycles.processors.tracker_processor import TrackerProcessor
# ...
self.tracker_processor = TrackerProcessor()   # Phase 7: activated
```

### 7d. refactor_runner — bridge wired

**Before (Phase 6):**
```python
cycle_result = engine.process_cycle(ctx)
# Manual row dict construction for every cross event
row = {"time": time_str, "open": ..., ..., "MR": current_mr, ...}
if cross_result is not False:
    rows_produced.append(row)
```

**After (Phase 7 bridge):**
```python
cycle_result = engine.process_cycle(ctx)

# Phase 7: attempt tracker-driven emission
tracker_rows = engine.tracker_processor.process_active_tracks(
    cross=cross_result, time=xlabels[i-1], data=point, mr_num=current_mr_num
)

if tracker_rows:
    rows_produced.extend(tracker_rows)   # target: tracker-driven
elif cross_result is not False:
    row = {cross_event_fallback}          # compat: existing tests green
    rows_produced.append(row)
```

---

## Pending Phases

### Phase 8: Full Parity (Track Population)
- Port hardcode processor (HC AO/AC events → `RowBuilder.hc_latest()` / `RowBuilder.tableinfo_hc()`)
- Port capacity track creation (MISC_C4_CAP, MISC_CAP_BUY track population)
- Port magnetic route track creation (MISC_MAGROUTE, MISC_MAGROUTE_MAIN)
- Port F02/F03 track creation
- When tracker is populated, `TrackerProcessor` emits real rows → fallback never triggers
- Expected: `tracker_rows` non-empty, `_source = "cross_event_fallback"` never appears

### Phase 7 (remaining): AQ Single Story
- Port `aqsingle.py` (2,105 lines) → `aq/engines/`, `aq/processors/`, `aq/services/`
- VA0/VA1/VA2 counting
- Xpip tracking
- Zone detection (Z0-Z6)
- AC/AO logic

---

## File Change Log (Cumulative)

| Phase | File | Change | Status |
|-------|------|--------|--------|
| 0 | `tests/harness/main_crypto_runner.py` | CREATE: legacy pipeline runner | Complete |
| 0 | `tests/harness/refactor_runner.py` | CREATE: refactor pipeline runner | Evolving |
| 0 | `tests/harness/diff_engine.py` | CREATE: snapshot comparator | Complete |
| 0 | `tests/test_parallel_parity.py` | CREATE: 12 initial tests | Evolving |
| 1 | `aq/engines/single_engine.py` | FIX: stub → placeholder | Complete |
| 1 | `aq/engines/collection_engine.py` | FIX: stub → placeholder | Complete |
| 2 | `tests/harness/refactor_runner.py` | ADD: bidask merge | Complete |
| 3 | `types_setup/managers/sr_manager.py` | FIX: asymmetric getPercentage() | Complete |
| 4 | `core/engine/cycle_engine.py` | FIX: wire cross/tandem/status | Evolving |
| 4 | `indicators/cross.py` | ADD: cross_pure() stateless | Complete |
| 5 | `cycles/validators/sling_validator.py` | FIX: full sling conditions | Complete |
| 5 | `cycles/validators/twin_validator.py` | FIX: twin conditions | Complete |
| 5 | `cycles/processors/status_processor.py` | ADD: current_formula | Complete |
| 6 | `cycles/strategies/route_engine.py` | CREATE: capacity + mag engines | Complete |
| 6 | `tests/test_parallel_parity.py` | ADD: 30 route tests | Complete |
| 7 | `cycles/processors/row_builder.py` | CREATE: RowBuilder OOP class | Complete |
| 7 | `cycles/processors/tracker_processor.py` | REWRITE: clean singleton + list[dict] | Complete |
| 7 | `core/engine/cycle_engine.py` | ADD: activate tracker_processor | Complete |
| 7 | `tests/harness/refactor_runner.py` | ADD: tracker bridge | Complete |
| 7 | `tests/test_parallel_parity.py` | ADD: 35 TestRowBuilder tests | Complete |
