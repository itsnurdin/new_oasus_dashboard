# OOP Refactor Plan — main_crypto (System A)

**Last updated:** 2026-06-15 (Session 115)  
**Source of truth:** `reference_main_crypto/modules/cycles/__init__.py` (4,238 lines) — READ-ONLY  
**Exception:** `reference_main_crypto/modules/cycles/misc/aqsingle.py` → handled by `main_aqsingle`  
**Gold standard:** OOP · local variables · Polars over Pandas · ≤400 lines/file · no monolith

---

## 0. Core Principle

> **The refactor source IS `reference_main_crypto`, NOT the current `main_crypto` files.**

The existing `main_crypto/` is the work-in-progress target. The existing mixin-based files
(`_cap_handlers.py`, `_magroute_main.py`, etc.) are intermediate artifacts — not the spec.

When extracting any logic:
1. Open the corresponding function in `reference_main_crypto/modules/cycles/__init__.py`
2. Read it completely — every line
3. Port it to the target OOP class
4. Verify with dual-run logging (see §3)
5. Confirm 277+ tests still green

---

## 1. Refactor Source Map

Every function to port, with exact location in the monolith:

### 1.1 CapRoute — 7-phase lifecycle

| Monolith function | Line | Target method |
|-------------------|------|---------------|
| `PrepCap(...)` | 1718 | `CapRoute._prep_cap()` |
| `InitCap(...)` | 1683 | `CapRoute._init_cap()` |
| `DoubleTrack(...)` | 1692 | `CapRoute._double_track()` |
| `process()` cap-buy block | ~2276 | `CapRoute.process()` dispatch |
| `DataDetailTable(...)` | 1828 | `RowEmitter.build_row()` |
| `DataDetailTable_new(...)` | 2007 | `RowEmitter.build_row_new()` |

Cap phases (from PDF):
```
Phase 1: Entry & initialization  →  _init_cap()
Phase 2: BBS Detect sequence     →  _run_bbs_detect()
Phase 3: TP 1x+/2x+/3x+          →  _run_tp_progression()
Phase 4: SPB (Short Protection)  →  _run_spb()
Phase 5: CBP fn validity         →  _check_cbp()
Phase 6: Restart & Pivot Buy     →  _run_restart()
Phase 7: Exit → Mag transition   →  _exit_to_magroute()
```

### 1.2 MagF01 — 4-route architecture

| Monolith function | Line | Target method |
|-------------------|------|---------------|
| `Magroute(...)` | 1086 | `MagF01.process()` (585 lines → split) |
| `magRRF01(...)` | 1671 | `MagF01._mag_rr_f01()` |
| `magObj(...)` | 1676 | `MagF01._mag_obj()` |

4 sub-routes (split into separate files, each ≤200 lines):
```
mag_f01/
├── _left_plus.py    # Left Route 2ndC+  (BBS Detect valid)
├── _right_plus.py   # Right Route 2ndC+ (BBS Detect invalid / Buy Price invalid)
├── _left_minus.py   # Left Route 2ndC-  (CBP fn valid/invalid, Mid Route Buy)
└── _right_minus.py  # Right Route 2ndC- (Magnetic Route entry, TpPdL placement)
```

### 1.3 MagF02 — Reset/Renew

| Monolith function | Line | Target method |
|-------------------|------|---------------|
| `F02RRTrack(...)` | 269 | `MagF02.process()` |

Trigger: `|nPdL > pPdL|` → renew TpPdL on pPdL, add +1 MaxCap, re-enter Magnetic Route.

### 1.4 MagF03 — String TP / HIT-FN

| Monolith function | Line | Target method |
|-------------------|------|---------------|
| `F03HITTrack(...)` | 477 | `MagF03._run_hit()` |
| `F03STPTrack(...)` | 580 | `MagF03._run_stp()` |
| `F03(...)` | 741 | `MagF03.process()` dispatcher |
| `EntryInF03(...)` | 467 | `MagF03._entry_valid()` |

F03 sub-routes:
```
MISC_STP_F03   → _run_stp()   # String TP: |RMS PdH <= M.S and CB.S PdL| tracking
MISC_HITFN_F03 → _run_hit()   # HIT-FN variant
```

### 1.5 TrackerQuery — domain queries

| Monolith function | Line | Target method |
|-------------------|------|---------------|
| `trackActive(checkId)` | 973 | `TrackerQuery.track_active()` |
| `trackActive_delOldDouble(checkId)` | 1001 | `TrackerQuery.track_active_del_old_double()` |
| `trackActive_delOldDoubleCap(checkId)` | 1028 | `TrackerQuery.track_active_del_old_double_cap()` |
| `trackActiveTpPdL(timeTpPdLkey, checkKey)` | 1059 | `TrackerQuery.track_active_tppdl()` |
| `checkTrackInitCapMag(...)` | 1073 | `TrackerQuery.check_track_init_cap_mag()` |

Already scaffolded in Session 114. Needs full body extracted from monolith.

### 1.6 Indicators — replace global functions with class instances

| Monolith / types.py | Target class | File |
|---------------------|-------------|------|
| `base_indicator.py` — `macd()`, `signal()` functions | `HlocProcessor` | `indicators/hloc.py` |
| `types.py` — `SRManager` class | `SRManager` (keep, reuse) | `types_setup/managers/sr_manager.py` |
| `secondary_indicators.py` — `MDH()`, `MDL()`, `PDH()`, `PDL()` | `PdHPdLTracker` | `indicators/pdh_pdl.py` |
| `cross.py` — cross detection | `CrossDetector` | `indicators/cross.py` |

### 1.7 Global state → CycleState dataclass

| Monolith global var | Target field |
|--------------------|-------------|
| `C1, C2, C3, C4, C5, C6` | `CycleState.c1 ... c6: dict` |
| `status` | `CycleState.status: int` |
| `xlabels` | `CycleState.xlabels: list` |
| `MagRouteGlobal` | `CycleState.mag_route: MagRouteState` |
| `AQglobal` | Removed from CycleState; passed to `main_aqsingle` |
| `PdH2nd`, `PdHPN` | `CycleState.pdh_tracking: PdhTracking` |
| `MaxCap_number` | `CycleState.max_cap: int` |
| `C5_RR`, `ActiveC5_RR` | `CycleState.c5_rr: C5RRState` |

---

## 2. File Budget (target)

Every file MUST stay ≤400 lines. Split if over.

```
cycles/processors/tracker/
├── tracker.py              # TrackerQuery (≤150L)
├── _core.py                # TrackerProcessor dispatcher (≤150L)  ← THIN only
├── _row_emitters.py        # RowEmitter (≤300L)
├── _constants.py           # Route-type sets: CAP_CYCLES, MAG_CYCLES, F03_CYCLES (≤30L)
└── routes/
    ├── base.py             # RouteBase(ABC) + RouteResult (≤80L)
    ├── cap_route.py        # CapRoute main (≤400L)
    ├── mag_f01/
    │   ├── __init__.py     # MagF01 dispatcher (≤100L)
    │   ├── _left_plus.py   # Left 2ndC+ route (≤200L)
    │   ├── _right_plus.py  # Right 2ndC+ route (≤200L)
    │   ├── _left_minus.py  # Left 2ndC− route (≤200L)
    │   └── _right_minus.py # Right 2ndC− route (≤200L)
    ├── mag_f02.py          # MagF02 Reset/Renew (≤200L)
    └── mag_f03.py          # MagF03 String TP / HIT-FN (≤300L)

indicators/
├── hloc.py                 # HlocProcessor (≤200L)
├── cross.py                # CrossDetector (≤300L) — refactor existing
├── pdh_pdl.py              # PdHPdLTracker (≤150L)
└── sr.py                   # (alias/re-export of sr_manager — no change)

cycles/
├── engine.py               # CycleEngine orchestrator (≤300L)
└── models/cycle_state.py   # CycleState + sub-dataclasses (≤150L)
```

Files to DELETE after extraction:
```
cycles/processors/tracker/_cap_handlers.py     (1,439L → absorbed by CapRoute)
cycles/processors/tracker/_magroute_main.py    (1,291L → absorbed by MagF01)
cycles/processors/tracker/_magroute_builders.py (1,068L → absorbed into MagF01 sub-files)
cycles/processors/tracker/_magroute.py         (207L → absorbed)
cycles/processors/tracker/_f02_rr.py           (960L → absorbed by MagF02)
cycles/processors/tracker/_f03_route.py        (767L → absorbed by MagF03)
```

---

## 3. Dual-Run Logging (one-by-one verification)

The methodology for verifying each extracted function matches the monolith.

### 3.1 How it works

```
reference_main_crypto        main_crypto (OOP target)
        │                              │
   function A()               CapRoute._prep_cap()
        │                              │
   LOG: args, locals           LOG: args, locals
   LOG: branches taken         LOG: branches taken
   LOG: return value           LOG: return value
        │                              │
        └──────── COMPARE ────────────┘
                  assert identical
```

### 3.2 Trace decorator pattern

Add this to both sides during verification (remove after confirmed):

```python
import functools, logging

_trace_log = logging.getLogger("dual_run")

def trace(fn):
    @functools.wraps(fn)
    def wrapper(*args, **kwargs):
        _trace_log.debug(f"ENTER {fn.__qualname__} args={args!r} kwargs={kwargs!r}")
        result = fn(*args, **kwargs)
        _trace_log.debug(f"EXIT  {fn.__qualname__} result={result!r}")
        return result
    return wrapper

# Usage on reference side (temporary, never commit to reference):
# Wrap in a test harness file, do not touch reference files

# Usage on OOP side:
class CapRoute(RouteBase):
    @trace
    def _prep_cap(self, ...) -> dict:
        ...
```

### 3.3 Per-function verification script

For each ported function, create a throwaway test (gitignored under `tests/`):

```python
# tests/dual_run/test_prep_cap_dual.py (gitignored)
"""Dual-run: reference PrepCap vs CapRoute._prep_cap on same input."""
import logging
logging.basicConfig(level=logging.DEBUG)

from tests.harness.main_crypto_runner import run_reference_prep_cap
from main_crypto.cycles.processors.tracker.routes.cap_route import CapRoute

SAMPLE_INPUT = {
    "track": ...,   # real track snapshot from trace_track_creation.py
    "cross": ...,
    "point": ...,
}

def test_dual_prep_cap():
    ref_result = run_reference_prep_cap(**SAMPLE_INPUT)
    oop_result = CapRoute(**SAMPLE_INPUT)._prep_cap()
    assert ref_result == oop_result, f"\nREF: {ref_result}\nOOP: {oop_result}"
```

### 3.4 Variable-level logging inside ported functions

Inside each ported method, log every significant local variable:

```python
def _prep_cap(self, magroute_data: dict) -> dict:
    track = self._track
    cross = self._cross

    # Log at entry — match reference function's local var set
    _trace_log.debug(f"_prep_cap: track.id={track.id} cycle={track.cycle}")
    _trace_log.debug(f"_prep_cap: cross.type={cross.get('type')} fc={cross.get('fcross')}")

    cap_buy_price = magroute_data.get("CapBuyPrice")
    _trace_log.debug(f"_prep_cap: cap_buy_price={cap_buy_price}")

    bbs_valid = self._check_bbs_detect(magroute_data)
    _trace_log.debug(f"_prep_cap: bbs_valid={bbs_valid}")

    # ... rest of logic
    result = {...}
    _trace_log.debug(f"_prep_cap: result={result}")
    return result
```

### 3.5 Branch coverage logging

At every `if/elif/else` branch in the ported method, log which branch fires:

```python
if bbs_valid:
    _trace_log.debug("_prep_cap: BRANCH → bbs_valid=True, entering BBS sequence")
    ...
else:
    _trace_log.debug("_prep_cap: BRANCH → bbs_valid=False, entering fake cap tracking")
    ...
```

Compare reference trace (from test harness) vs OOP trace. First divergence = root cause.

---

## 4. Migration Steps (ordered, keep 277 tests green at every step)

Each step: (a) write unit test → RED, (b) implement → GREEN, (c) run 277 suite, (d) confirm green.

### Step 1 — Extract TrackerQuery bodies (low risk)

Port `trackActive`, `trackActive_delOldDouble`, `trackActiveTpPdL` from monolith (lines 973–1085) into `TrackerQuery` methods in `tracker.py`.  
The OOP stubs exist from Session 114; only the bodies are missing.

**Dual-run check:** Run `trace_track_creation.py abtc` → compare `trackActive()` calls.  
**Tests to write:** `tests/test_tracker_query.py` — assert same results as direct monolith calls.

### Step 2 — Extract RowEmitter from mixin (low risk)

Move all `_emit_*` methods from `_row_emitters.py` mixin into `RowEmitter` class.  
`RowEmitter` takes `TrackerManager`, no global state.

**Dual-run check:** Feed same `track + cross + point` → assert row dict identical.  
**Tests:** `tests/test_row_emitter.py`

### Step 3 — Extract MagF02 body

Port `F02RRTrack()` (lines 269–466) from monolith into `MagF02.process()`.  
~198 lines → fits in one file with room for helpers.

**Dual-run check:** Run abtc pair → compare every F02 track event.  
**Tests:** `tests/test_mag_f02.py`

### Step 4 — Extract MagF03 body

Port `F03HITTrack()`, `F03STPTrack()`, `F03()` (lines 467–741) into `MagF03.process()`.  
~392 lines → may need `_run_stp()` / `_run_hit()` sub-files.

**Dual-run check:** Critical — F03 zombie (F-013) must produce identical reinsertion path.  
**Tests:** `tests/test_mag_f03.py` — include the STP reinsert scenario.

### Step 5 — Extract CapRoute body

Port `PrepCap()`, `InitCap()`, `DoubleTrack()` + cap-buy dispatch from `process()` into `CapRoute`.  
This is the largest extraction (~350L). Use 7-phase split from §2.

**Dual-run check:** Run peth pair (highest parity). Trace every `_prep_cap` → `_init_cap` call.  
**Tests:** `tests/test_cap_route.py`

### Step 6 — Extract MagF01 (4 sub-routes)

Port `Magroute()` (lines 1086–1671, 585L) into `MagF01` split across 4 sub-files.  
Each sub-file: ≤200L. `MagF01.process()` dispatches to the 4 sub-routes based on track state.

**Dual-run check:** This is the hardest extraction — most of the parity gap lives here.  
Instrument EVERY branch in the 4 routes; compare reference vs OOP trace line-by-line.  
**Tests:** `tests/test_mag_f01.py` — one test per sub-route, one test for full dispatch.

### Step 7 — Delete mixin files

After Steps 3–6, every mixin method is superseded. Delete:
- `_cap_handlers.py`
- `_magroute_main.py`
- `_magroute_builders.py`
- `_magroute.py`
- `_f02_rr.py`
- `_f03_route.py`

Update `_core.py` imports. Run 277 tests — must stay green.

### Step 8 — Extract HlocProcessor

Port `base_indicator.py` functions into `HlocProcessor` class.  
Key: `macd`/`signal` are stateless functions; only `initial_sma`, `latest_ema12/26` reset.

**Tests:** `tests/test_hloc_processor.py` — feed same candle sequence, assert MACD/signal match.

### Step 9 — Extract CycleState / remove GlobalState

Create `CycleState` dataclass with all fields from monolith globals.  
Inject into each processor via constructor. Remove `GlobalState` singleton import from each class.  
This step is done incrementally — one field at a time, with 277 tests running after each field.

### Step 10 — Polars harness

Rewrite `tests/compare_output.py` using Polars (remove Pandas).  
Rewrite any other test harness files that use Pandas — production code must be Pandas-free.

---

## 5. Per-Session Checklist

Before starting any extraction:
- [ ] Read the target monolith function completely (not just the first 20 lines)
- [ ] Identify all local variables in the function
- [ ] Identify all global variables it reads or writes
- [ ] Map global reads → constructor parameters or `ctx` dict
- [ ] Map global writes → `CycleState` field updates returned in `RouteResult.meta`
- [ ] Write the unit test FIRST (TDD — RED)
- [ ] Implement the extraction (GREEN)
- [ ] Run full 277 suite (must stay green)
- [ ] Run `compare_output.py all` — parity should not drop
- [ ] Add dual-run logging if parity drops

---

## 6. Constraints (non-negotiable)

| Rule | Constraint |
|------|-----------|
| R3/R13 | Never modify `reference_main_crypto/`. Wrap calls in test harness shims only. |
| R5 | Every extracted method must produce IDENTICAL output to the monolith function. |
| R12 | Full test ladder (277 tests + compare_output) before ending any session. |
| OOP | Every class ≤400 lines; every method ≤50 lines. No exceptions. |
| Local vars | No `global` keyword; no module-level mutable state in extracted files. |
| Polars | New data-processing code uses `polars`, not `pandas`. |
| TDD | Unit test written before each extracted method (test body from dual-run expected output). |
| Dual-run | When parity drops after extraction → add trace logging, compare branch-by-branch. |

---

## 7. Parity Verification (after every step)

```bash
# 1. Cold-start parity (must stay 277/277)
python3.10 -m pytest main_crypto/tests/ -x -q

# 2. Full-output 5-col parity (should not drop)
python3.10 main_crypto/tests/compare_output.py all

# 3. Dual-run trace (only if parity drops)
# Enable logging in both sides, compare ENTER/EXIT logs for the affected route
LOG_LEVEL=DEBUG python3.10 main_crypto/tests/dual_run/test_{step}_dual.py
```

Target parity milestones:
| After step | Expected |
|------------|---------|
| Steps 1–2 | No change (infrastructure only) |
| Steps 3–4 | F02/F03 accuracy improves; fxbtc dormancy may resolve |
| Steps 5–6 | CapRoute / MagF01 accuracy improves; all pairs should trend up |
| Steps 7–9 | Parity should converge; 100% is the target |
| Step 10 | No behavior change; Polars harness replaces Pandas |
