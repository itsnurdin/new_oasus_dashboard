# Phase 4 — Cycle Engine: Status Machine Sequential Dispatch
## Refactor Report — Session 7

> **Date:** 2026-04-14  
> **Session:** 7 (Phase 4, part 2)  
> **Phase Status:** PARTIAL — sequential dispatch fixed, tandem handlers fixed, 101 tests passing  
> **Author:** Claude Code (claude-sonnet-4-6) + nurdinhijra  
> **Report location:** `docs/deployment/phase-reports/PHASE-4-SESSION-7-REPORT.md`

---

## 1. Executive Summary

Session 7 fixed the **single most critical architectural bug** in the refactor_crypto status machine: the sequential `if`-chain dispatch. In `main_crypto`, ALL `if status==N` blocks execute in order on every candle — when status transitions 0→1 within a candle, the status_1 block ALSO fires that same candle. The refactored code used a dict dispatch that called only ONE handler per candle, causing all C1-C6 transitions to be exactly one candle late compared to main_crypto.

Additionally, 4 tandem handler methods had broken `ImportError`-causing imports, 1 method had a no-op local variable bug, 1 had an unreachable code block referencing an undefined variable, and `GlobalState.reset_to_defaults()` silently did nothing (breaking all unit tests).

After fixes: **101 tests pass** (up from 89), **12 new `TestStatusMachine` tests** verify status machine behavioral correctness, and the `crossnum` field is wired in all emitted rows.

| Metric | Before Session 7 | After Session 7 |
|--------|-----------------|-----------------|
| Tests passing | 89 | **101** (+12) |
| Tests skipped | 7 | 8 |
| Tests failing | 12 (pre-existing env) | 12 (same env issue) |
| `TestStatusMachine` tests | 0 | **12 pass, 1 skip** |
| `crossnum` field | always `None` | populated on cross events |
| Sequential dispatch | BROKEN (1 handler/candle) | **FIXED** (all handlers/candle) |
| Tandem handler imports | BROKEN (ImportError) | **FIXED** |
| `GlobalState.reset_to_defaults()` | silently no-op | **FIXED** |

---

## 2. Objectives (from REFACTOR-MAIN-LOGIC-PLAN.md Phase 4)

From the Phase 4 status machine checklist:

- [x] Sequential dispatch: `process_cycle_status` uses sequential `if` chain (mirrors main_crypto)
- [x] C1 state: status 0→1 trigger when cross in sC — VERIFIED by unit tests
- [x] C2 state: status 2→3 confirmation — VERIFIED by unit tests
- [x] C4→C2 tandem: sling validation enabled, ImportError fixed, cycle reset verified
- [x] C5→C2 tandem: ImportError fixed, PdH2nd reset correctly
- [x] C6→C2 tandem: ImportError fixed
- [x] Status 12→3 (C6 tandem): GlobalState tandem flags set correctly
- [x] `crossnum` field wired in emitted rows
- [x] PdH tracking updated at each cycle transition
- [x] `GlobalState.reset_to_defaults()` fixed
- [ ] `crossdetect` field (deferred — Phase 5+)
- [ ] `MC_id` field (deferred — Phase 5+)
- [ ] `action` field (deferred — Phase 6+)
- [ ] Parity score ≥ 65% (BLOCKED — pandas env)

---

## 3. Files Changed

| File | Type | Lines Changed | Notes |
|------|------|---------------|-------|
| `refactor_crypto/cycles/processors/status_processor.py` | MODIFIED | ~120 | Sequential dispatch + 7 bug fixes |
| `refactor_crypto/cycles/state/global_state.py` | MODIFIED | 3 | `reset_to_defaults()` fix |
| `refactor_crypto/tests/harness/refactor_runner.py` | MODIFIED | 3 | `crossnum` field wired |
| `refactor_crypto/tests/test_parallel_parity.py` | MODIFIED | ~200 | `TestStatusMachine` class + `_fresh_state()` fix |
| `docs/deployment/REFACTOR-MAIN-LOGIC-PLAN.md` | MODIFIED | ~30 | Phase 4 checklist updated, version 1.3 |
| `docs/ECC/PROGRESS.md` | MODIFIED | ~80 | Session 7 entry prepended |
| `docs/ECC/LESSONS-LEARNED.md` | MODIFIED | ~80 | L-022 through L-025 added |
| `docs/ECC/TROUBLESHOOTING.md` | MODIFIED | ~80 | E-016 through E-019 added |
| `CLAUDE.md` | MODIFIED | 2 | R9 (phase report rule) added |
| `.claude/rules/non-negotiables.md` | MODIFIED | ~20 | R9 added |
| `docs/deployment/phase-reports/TEMPLATE.md` | CREATED | 110 | Phase report template |
| `docs/deployment/phase-reports/PHASE-4-SESSION-7-REPORT.md` | CREATED | this file | Session report |

---

## 4. Logic Refactored — Before vs After

### 4.1 Sequential Dispatch in `process_cycle_status`

**Source — main_crypto canonical behavior:**
```python
# FILE: main_crypto/modules/cycles/__init__.py  ~line 1900-2320
# ALL blocks use plain `if`, NOT `elif`.
# When status transitions 0→1, the block for status 1 ALSO fires the SAME candle.

if status == 0 and not timeskip:
    if CROSS in sC:
        tracker.addCross(CROSS, True)
        status = 1                  # transitions!
        C1['start'] = i; C1['mdl'] = point; C1['pdl'] = point

if status == 1 and not timeskip:   # ← runs SAME candle if 0→1 above!
    if CROSS == -1:
        d_history.append((i, 'C1 1st'))
        status = 2
        C1['mdh'] = point; C1['pdh'] = point
    elif CROSS in sC:
        C1['start'] = i; C1['mdl'] = point  # false cross reset
    else:
        if C1['mdl']['macd'] > point['macd']: C1['mdl'] = point
        if C1['pdl']['l'] > point['l']:       C1['pdl'] = point

# ... continues for status 2 through 12, ALL plain `if`
```

**Before (refactor_crypto — BROKEN single dispatch):**
```python
# FILE: refactor_crypto/cycles/processors/status_processor.py (Session 6)
status_handlers = {
    0: self._process_status_0,
    1: self._process_status_1,
    # ... etc
}
handler = status_handlers.get(self.status)
if handler:
    result = handler(context, cycle_state)   # ← ONLY ONE handler runs!
    global_state.status = self.status
    return result
# When status 0→1 inside _process_status_0, status_1 never fires this candle.
```

**After (refactor_crypto — FIXED sequential dispatch):**
```python
# FILE: refactor_crypto/cycles/processors/status_processor.py (Session 7)
# Sequential if-chain mirrors main_crypto's structure exactly.
# All blocks use `if` (NOT elif) — when handler transitions status
# mid-candle (e.g. 0→1), the NEXT if-block for the new status ALSO
# runs on the same candle.

if self.status == 0:
    result = self._process_status_0(context, cycle_state)

if self.status == 1:     # ← runs SAME candle if 0→1 above!
    result = self._process_status_1(context, cycle_state)

if self.status == 2:
    result = self._process_status_2(context, cycle_state)

# ... through self.status == 12

global_state.status = self.status   # sync final status after all blocks
return result
```

**Why this change matters:** Without sequential dispatch, every C1-C6 state transition was exactly 1 candle late relative to main_crypto. Parity of `status`, `cross`, and all downstream fields (MC_id, action) would be offset by 1 candle across all pairs. This is the single biggest behavioral divergence in Phase 4.

---

### 4.2 Tandem Handler — Broken `global_state` Import

**Source — main_crypto canonical:**
```python
# FILE: main_crypto/modules/cycles/__init__.py  ~line 2140
# status 7: invalid C4 → C4_C2 tandem
last_tandem = C4_C2   # module-level global updated directly
C1 = deepcopy(C3); C2 = deepcopy(C4)
C3 = default.copy(); C4 = default.copy(); C5 = default.copy(); C6 = default.copy()
```

**Before (refactor_crypto — BROKEN, causes ImportError):**
```python
# FILE: refactor_crypto/cycles/processors/status_processor.py
def _handle_c4_tandem_transition(self, cycle_state):
    from ...utils.helpers import global_state   # ← ImportError! Not exported.
    global_state.last_tandem = C4_C2           # ← Would crash if import succeeded.
    cycle_state.C1 = deepcopy(cycle_state.C3)
    # ...
```

**After (refactor_crypto — FIXED):**
```python
def _handle_c4_tandem_transition(self, cycle_state):
    from refactor_crypto.cycles.state.global_state import GlobalState
    GlobalState().tandem.last_tandem = C4_C2   # ← Correct singleton access.
    cycle_state.C1 = deepcopy(cycle_state.C3)
    cycle_state.C2 = deepcopy(cycle_state.C4)
    cycle_state.C3 = deepcopy(default); cycle_state.C4 = deepcopy(default)
    cycle_state.C5 = deepcopy(default); cycle_state.C6 = deepcopy(default)
```

**Why this matters:** Every time a C4 sling validation failed (invalid C4 → C4_C2 tandem), the method would crash with `ImportError`. The tandem transition is essential for the cycle to continue correctly when C4 is invalid. The same bug existed in C5, C6, and status-12 tandem handlers — 4 methods total.

---

### 4.3 `_handle_c5_tandem_transition` — Wrong PdH2nd Reset

**Before (BROKEN — wrong attribute + local var reassignment):**
```python
def _handle_c5_tandem_transition(self, cycle_state):
    from ...utils.helpers import global_state        # ImportError
    global_state.PdH2nd = {                          # Wrong: PdH2nd is not an attr
        'C1': global_state.PdH2nd['C4'],             # Wrong: would fail anyway
        'C2': global_state.PdH2nd['C5'],
        'C3': [], 'C4': [], 'C5': [], 'C6': []
    }
```

**After (FIXED):**
```python
def _handle_c5_tandem_transition(self, cycle_state):
    from refactor_crypto.cycles.state.global_state import GlobalState
    gs = GlobalState()
    gs.tandem.last_tandem = C5_C2
    # Correct: read old C4/C5 values first, then reset
    old_c4 = list(gs.pdh_tracking.pdh_2nd.get('C4', []))
    old_c5 = list(gs.pdh_tracking.pdh_2nd.get('C5', []))
    gs.pdh_tracking.pdh_2nd = {
        'C1': old_c4, 'C2': old_c5,
        'C3': [], 'C4': [], 'C5': [], 'C6': []
    }
    cycle_state.C1 = deepcopy(cycle_state.C4)
    cycle_state.C2 = deepcopy(cycle_state.C5)
    # ...
```

**Why this matters:** The C5→C2 tandem rearranges PdH tracking — C4 becomes new C1, C5 becomes new C2. Without this, the historical pdh_pn entries would be misaligned with the new cycle numbering.

---

### 4.4 `_reset_pdh_tracking_for_tandem` — Local Variable Bug

**Before (BROKEN — local variable reassignment, GlobalState not updated):**
```python
def _reset_pdh_tracking_for_tandem(self, context):
    from ...utils.helpers import PdH2nd   # ImportError! Not exported.
    PdH2nd = {'C1': [], 'C2': [], ...}   # Only reassigns LOCAL var — no effect on state
```

**After (FIXED):**
```python
def _reset_pdh_tracking_for_tandem(self, context):
    from refactor_crypto.cycles.state.global_state import GlobalState
    GlobalState().reset_pdh_2nd()   # Uses the proper reset method on the singleton
```

---

### 4.5 Status 7 — `if True:` Hardcode + Undefined `sling_result`

**Before (BROKEN — sling validation bypassed, else branch unreachable + NameError):**
```python
if True:  # sling_result['valid']:   ← hardcoded bypass
    capacity_result = self._handle_capacity_route_start(...)
    self.status = 8
    return {'status': 8, 'sling_validation': None, ...}
else:
    # This else block is UNREACHABLE (if True always fires)
    self.status = 4
    tandem_result = self._handle_c4_tandem_transition(cycle_state)
    return {'status': 4, 'sling_validation': sling_result, ...}
    # ↑ NameError: sling_result undefined (never called _validate_c4_with_sling)
```

**After (FIXED — real sling validation, reachable tandem branch):**
```python
sling_result = self._validate_c4_with_sling(cycle_state)  # Real call

if sling_result['valid']:
    capacity_result = self._handle_capacity_route_start(...)
    self.status = 8
    return {'status': 8, 'sling_validation': sling_result, ...}
else:
    # Now reachable when C4 mdl fails sling qualification
    self.status = 4
    tandem_result = self._handle_c4_tandem_transition(cycle_state)
    return {'status': 4, 'sling_validation': sling_result, 'tandem': True, ...}
```

---

### 4.6 `GlobalState.reset_to_defaults()` — `_initialized` Guard

**Before (BROKEN — reset silently does nothing):**
```python
def reset_to_defaults(self):
    with self._lock:
        self.__init__()   # ← __init__ starts with `if self._initialized: return` → exits immediately!
```

**After (FIXED):**
```python
def reset_to_defaults(self):
    with self._lock:
        self._initialized = False   # ← Clear guard FIRST
        self.__init__()             # ← Now actually re-initializes all dataclass sub-objects
```

**Why this matters:** All unit tests that called `GlobalState().reset_to_defaults()` before testing were operating on stale state from previous tests. Status, pdh_tracking, tandem flags, xlabels — all carried over between tests, causing false passes and mysterious failures.

---

### 4.7 `_remove_capacity_trackers` — Wrong Import Path

**Before (BROKEN):**
```python
from ...types_setup.track_enums import MISC_C4_CAP, MISC_CAP_BUY
# ↑ Module `types_setup.track_enums` doesn't exist at that path.
```

**After (FIXED):**
```python
from ...types_setup.enums.cycle_enums import MISC_C4_CAP, MISC_CAP_BUY
# ↑ Correct path confirmed by grepping types_setup/enums/cycle_enums.py
```

---

### 4.8 `_handle_c5_magnetic_route_start` — Undefined Variables

**Before (BROKEN — 3 undefined module-level variables):**
```python
MagrouteData['MC'] += 1   # NameError: MagrouteData not imported
Start_Caproute = False     # Only assigns local variable, doesn't affect state
ActiveC5_RR = True         # Same — local only
```

**After (FIXED — use GlobalState):**
```python
from refactor_crypto.cycles.state.global_state import GlobalState
gs = GlobalState()
gs.aq_variables.magroute_data['MC'] += 1
gs.capacity_route.start_caproute = False
gs.capacity_route.active_c5_rr = True
```

---

### 4.9 `crossnum` Field Wiring

**Before:**
```python
# refactor_crypto/tests/harness/refactor_runner.py
"crossnum": None,   # always None
```

**After:**
```python
"crossnum": cross_result if (cross_result is not None and cross_result is not False) else None,
# Populated with raw numeric value: 0.1, 1, -0.1, or -1
```

---

## 5. Testing Report

### 5.1 Test Suite Summary

```bash
cd /Users/nurdin/Documents/SERVER_OASUS/oasus_dev
pytest refactor_crypto/tests/test_parallel_parity.py -v
```

| Test Class | # Tests | Pass | Fail | Skip | Notes |
|-----------|---------|------|------|------|-------|
| TestMainCryptoPipeline | 12 | 0 | 12 | 0 | Pre-existing: pandas C ext broken |
| TestRefactorCapabilities | 12 | 12 | 0 | 0 | ✓ Unchanged |
| TestIndicatorParity | 6 | 6 | 0 | 0 | ✓ Unchanged |
| TestSecondaryIndicatorParity | 24 | 24 | 0 | 0 | ✓ Unchanged |
| TestSRParity | 25 | 25 | 0 | 0 | ✓ Unchanged |
| TestCycleParity | 29 | 22 | 0 | 7 | ✓ Unchanged; 7 skip = pandas env |
| **TestStatusMachine** | **13** | **12** | **0** | **1** | **NEW this session** |
| TestPhase0GapReport | 6 | 6 | 0 | 0 | ✓ Informational |
| **TOTAL** | **127** | **101** | **12** | **8** | |

**Result vs pre-session:** 89 → **101** passing (+12).

### 5.2 New Tests Added — `TestStatusMachine`

| Test | What it Verifies | Result |
|------|----------------|--------|
| `test_status_0_to_1_on_positive_cross` | status 0→1 on cross=1 (sC) | PASS |
| `test_status_0_to_1_on_minor_bullish_cross` | status 0→1 on cross=0.1 (sC) | PASS |
| `test_status_0_no_transition_on_negative_cross` | cross=-1 (fC) stays at 0 | PASS |
| `test_status_0_no_transition_on_no_cross` | no cross stays at 0 | PASS |
| `test_sequential_dispatch_status_0_to_1_then_1_runs_same_candle` | **Critical**: proves sequential if-chain | PASS |
| `test_timeskip_blocks_all_handlers` | timeskip=True stops all processing | PASS |
| `test_status_1_to_2_on_negative_cross` | C1 1st cross logic (status 1→2) | PASS |
| `test_status_1_false_cross_prevention` | C1 reset on false cross | PASS |
| `test_status_2_to_3_on_positive_cross` | C1→C2 transition + PdH tracking | PASS |
| `test_crossnum_populated_when_cross_detected` | crossnum field in rows | SKIP (no data file) |
| `test_tandem_handlers_no_import_error` | Verifies C4/C5 tandem no ImportError | PASS |
| `test_c4_tandem_resets_cycles_correctly` | C3→C1, C4→C2, C3-C6 reset | PASS |
| `test_pdh_tracking_updated_on_cycle_transition` | PdH tracking after C1 completes | PASS |

### 5.3 Parity Score

**Blocked** — `TestMainCryptoPipeline` fails due to `ImportError: C extension: None not built` (pandas broken in this conda env). Cannot generate main_crypto snapshots for diff comparison.

**Workaround needed for Session 8:** Fix pandas installation or use a different environment.

---

## 6. Bugs Found and Fixed

| Bug ID | Description | Root Cause | Fix |
|--------|-------------|-----------|-----|
| BUG-S7-1 | `process_cycle_status` only fires ONE handler per candle | Dict dispatch pattern — misses mid-candle transitions | Replace with sequential `if self.status == N:` chain |
| BUG-S7-2 | `_handle_c4_tandem_transition` raises `ImportError` | `from helpers import global_state` — not exported | Use `GlobalState()` singleton directly |
| BUG-S7-3 | `_handle_c5_tandem_transition` raises `ImportError` + wrong PdH reset | Same import bug + `PdH2nd` not an attribute | `GlobalState()` + correct `pdh_tracking.pdh_2nd` path |
| BUG-S7-4 | `_handle_c6_tandem_transition` raises `ImportError` | Same import bug | `GlobalState()` singleton |
| BUG-S7-5 | `_process_status_12` raises `ImportError` on C6 tandem | Same import bug | `GlobalState()` + `gs.tandem.tandem = True` |
| BUG-S7-6 | `_reset_pdh_tracking_for_tandem` silently does nothing | Local variable reassignment (not GlobalState) | `GlobalState().reset_pdh_2nd()` |
| BUG-S7-7 | `_remove_capacity_trackers` raises `ImportError` | Wrong import path (`types_setup.track_enums`) | `types_setup.enums.cycle_enums` |
| BUG-S7-8 | Status 7 sling validation bypassed, tandem unreachable | `if True:` hardcode | Real `_validate_c4_with_sling()` call |
| BUG-S7-9 | Status 7 else branch: `NameError: sling_result` | Referenced before calling validator | Call validator first, use result in both branches |
| BUG-S7-10 | `_handle_c5_magnetic_route_start` NameError on 3 vars | `MagrouteData`, `Start_Caproute`, `ActiveC5_RR` undefined | Use GlobalState paths |
| BUG-S7-11 | `GlobalState.reset_to_defaults()` silently no-ops | `_initialized` guard blocks `__init__()` | Set `_initialized = False` before calling `__init__()` |
| BUG-S7-12 | `process_cycle_status` logging crashes with `IndexError` | `xlabels(context.i)` before xlabels populated | Guard with try/except, fallback to `"candle_{i}"` |

---

## 7. Non-Obvious Discoveries

1. **`GlobalState.reset_to_defaults()` never worked** — any code relying on this for test isolation was getting stale state. Covered in L-022.

2. **Sequential `if` vs `elif` is fundamental** — any future port from main_crypto MUST use plain `if` blocks, not `elif`. The behavior difference is exactly 1 candle per transition. Covered in L-023.

3. **helpers.py exports ONLY functions, never objects** — The `global_state` variable seen in old code comments is NOT available via import. Always use `GlobalState()` singleton directly. Covered in L-024.

4. **GlobalState dataclass is nested** — the outer GlobalState has sub-objects (`gs.tandem.tandem`, `gs.pdh_tracking.pdh_2nd`), not flat attributes. Covered in L-025.

---

## 8. Known Issues / Deferred Items

| Item | Reason Deferred | Target Phase |
|------|----------------|--------------|
| `crossdetect` field | Requires full tracker integration | Phase 5 |
| `MC_id` field | Requires tracker event → row wiring | Phase 5 |
| `action` field (BUY/SELL/TP/VOID) | Requires route logic | Phase 6 |
| Parity score ≥ 65% | main_crypto runner broken (pandas C ext) | Session 8 (fix env first) |
| C3 capacity route tracker testing | Structurally in place, needs end-to-end test | Phase 5 |
| C5 magnetic route tracker testing | Structurally in place, needs end-to-end test | Phase 5 |
| `tabulate` package missing | Installed during session | Fixed |

---

## 9. Next Phase Preview

**Session 8 / Phase 5 — Pattern Matching & Parity Measurement:**

1. **Fix pandas env** → rebuild conda env or install binary wheel for pandas
2. **Measure actual parity score** → generate main_crypto snapshots, run diff_engine
3. **Phase 5 implementation:**
   - Sling validator: verify `qualify()`, `qualifyC6()` in `refactor_crypto/cycles/validators/sling_validator.py`
   - Wire sling validation result into `formula` field of emitted rows
   - Verify twin1/twin2 pattern detection
   - `crossdetect` field: boolean True/False per candle where cross fires
   - `MC_id` field: tracker UUID wired from Track objects to emitted rows

---

## 10. Checklist Verification

From `REFACTOR-MAIN-LOGIC-PLAN.md` Phase 4 — items completed/updated this session:

**Cross Detection (Session 6 — carried forward as DONE):**
- [x] `cross_pure()` stateless function ✓
- [x] Per-pair cross state isolation ✓
- [x] `cycle_engine.process_cycle()` honours `ctx.cross` ✓
- [x] `cross` field HCLatest encoding ✓
- [x] Bid/ask from `bidaskdata[-1]` ✓
- [x] `status_processor.py` crash fixed (`_point_dict()`) ✓
- [x] `TestCycleParity` class (29 tests) ✓

**Status Machine (Session 7 — completed this session):**
- [x] Sequential dispatch: `process_cycle_status` sequential `if` chain ✓
- [x] C1 state 0→1 trigger on sC ✓ (unit tested)
- [x] C2 state 2→3 confirmation ✓ (unit tested)
- [x] C4→C2 tandem: sling enabled, ImportError fixed, reset verified ✓
- [x] C5→C2 tandem: ImportError fixed, PdH2nd correct ✓
- [x] C6→C2 tandem: ImportError fixed ✓
- [x] Status 12→3: tandem flags correct ✓
- [x] `crossnum` field wired ✓
- [x] PdH tracking at cycle transitions ✓
- [x] `GlobalState.reset_to_defaults()` fixed ✓
- [x] `TestStatusMachine` class (12 pass, 1 skip) ✓
- [ ] `crossdetect` — deferred Phase 5
- [ ] `MC_id` — deferred Phase 5
- [ ] `action` — deferred Phase 6
- [ ] Parity score ≥ 65% — blocked (pandas env)
