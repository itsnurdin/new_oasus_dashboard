# System A — Component Reference

> Detailed reference for all 23 live components. Each entry documents purpose, dependencies, state, and known issues.

---

## 1. CycleEngine

**File:** `refactor_crypto/core/engine/cycle_engine.py` (1,152 lines)
**Purpose:** Top-level orchestrator — receives `ProcessingContext` per candle, dispatches to StatusProcessor and TrackerProcessor, returns emitted rows.

**Imports from:**
- `refactor_crypto.cycles.state.cycle_state.CycleStateManager`
- `refactor_crypto.cycles.state.global_state.GlobalState`
- `refactor_crypto.cycles.state.status_tracker.StatusTracker`
- `refactor_crypto.cycles.processors` (StatusProcessor, CrossProcessor, HardcodeProcessor, TandemProcessor)
- `refactor_crypto.cycles.processors.tracker_processor.TrackerProcessor`
- `refactor_crypto.indicators.cross.cross`

**Imported by:**
- `refactor_crypto.tests.harness.refactor_runner`
- `refactor_crypto.tests.test_parallel_parity` (TestCycleParity, TestStatusMachine)

**Key attributes (after `__init__`):**
| Attribute | Type | Purpose |
|-----------|------|---------|
| `cycle_state` | CycleStateManager | Per-candle C1-C6 state |
| `global_state` | GlobalState | Singleton state container |
| `status_tracker` | StatusTracker | Tracks recent status transitions |
| `status_processor` | StatusProcessor | C1-C6 status machine |
| `cross_processor` | CrossProcessor | Cross dispatch helper |
| `hardcode_processor` | HardcodeProcessor | HC AO/AC event handler |
| `tandem_processor` | TandemProcessor | Tandem transition dispatch |
| `tracker_processor` | TrackerProcessor | Track lifecycle loop |
| `trading_engine` | None | Archived (unused by System A) |
| `data_table_processor` | None | Archived (unused by System A) |
| `current_cross_status` | Any\|None | Transient per-candle cross |

**Three class definitions:** Lines 19, 825, 1070. **Only line 19 is active** — confirmed via `inspect.getsourcelines`. Lines 825 and 1070 are dormant legacy variants awaiting cleanup.

**Known issues:**
- 1,152 lines — exceeds 800-line gold standard; acceptable for core engine
- Two archived dependencies replaced with None — don't access `self.trading_engine` or `self.data_table_processor`

---

## 2. ProcessingContext

**File:** `refactor_crypto/core/engine/processing_context.py` (612 lines)
**Purpose:** Immutable per-candle state carrier. Replaces 30+ module-level globals.

**Imported by:** Nearly every processor/strategy/validator — it's the universal arg type.

**Key fields:**
```python
@dataclass
class ProcessingContext:
    pair: str
    point: dict            # current candle
    lastpoint: dict        # previous candle
    sr: SRManager
    cross: float | bool    # cross_pure() result
    i: int                 # candle index
    cycle_state: CycleStateManager
    global_state: GlobalState
    # ... additional optional fields
```

**Key methods:**
- `create_test_context(...)` — factory for unit tests
- `.advance(new_index)` — create context for next candle
- `.build_output_row()` — assemble row dict from current state

**State it owns:** Read-only within a candle; freshly created per candle.

---

## 3. StatusProcessor

**File:** `refactor_crypto/cycles/processors/status_processor.py` (1,959 lines)
**Purpose:** Implements the C1–C6 state machine plus all tandem transitions.

**Imports from:**
- `refactor_crypto.cycles.state.global_state`
- `refactor_crypto.cycles.state.cycle_state`
- `refactor_crypto.cycles.validators.sling_validator.SlingValidator`
- `refactor_crypto.cycles.validators.twin_validator.TwinValidator`
- `refactor_crypto.trading.tracking.tracker_manager.tracker`

**Key methods:**
| Method | Purpose |
|--------|---------|
| `process_cycle_status(ctx)` | Main entry — sequential if-chain dispatch to `_process_status_N` methods |
| `_process_status_0` through `_process_status_12` | Per-status handlers (13 total) |
| `_point_dict(ctx)` | Helper that extracts dict from `ctx.point` (handles both dict and object) |

**Current formula field:** `self.current_formula` — set at C3 (twin detection via `_detect_formula_at_c3()`) and C4 (sling fallback). NOT the authoritative formula in emitted rows (see L-032).

**Known issues:**
- 1,959 lines — exceeds 800-line gold standard
- Phase 16 refactoring candidate: split into `c1_c3_handler.py`, `c4_c6_handler.py`, `tandem_handler.py`

---

## 4. TrackerProcessor

**File:** `refactor_crypto/cycles/processors/tracker_processor.py` (3,392 lines)
**Purpose:** The central track lifecycle engine — per-candle iteration over active tracks, handler dispatch, batch insert/remove.

**Imports from:**
- `refactor_crypto.trading.tracking.tracker_manager.tracker` (the global singleton)
- `refactor_crypto.cycles.state.global_state.GlobalState`
- `refactor_crypto.cycles.processors.row_builder.RowBuilder`
- `refactor_crypto.cycles.strategies.route_engine.RouteEngine`
- `refactor_crypto.cycles.strategies.capacity_strategies.CapacityStrategy`
- `refactor_crypto.cycles.strategies.magnetic_strategies.MagneticStrategy`
- `refactor_crypto.cycles.strategies.misc_strategies.MiscStrategy`
- `refactor_crypto.cycles.validators.sling_validator.SlingValidator`
- `refactor_crypto.cycles.validators.f02_f03_validator.F02F03Validator`

**Key method:** `process_active_tracks(cross, time, data, mr_num, status, cycle_state, sr) -> list[dict]`

**Internal track-handler methods:**
| Method | Handles Track Type | Source Lines |
|--------|---------------------|--------------|
| `_run_cap_buy` | MISC_CAP_BUY, MISC_C4_CAP, MISC_C4_CAP_BUY | ~200-800 |
| `_run_magroute` | MISC_MAGROUTE | ~800-1100 |
| `_run_magroute_main` | MISC_MAGROUTE_MAIN | ~1100-1800 |
| `_run_stp_f03` | MISC_STP_F03 | ~1800-2200 |
| `_run_rr_f02` | MISC_RR_F02 | ~2200-2600 |
| `_init_cap` | PrepCap (CapC4Start decision) | ~2600-2700 |
| `_compute_f03_mag_hit` | F03 HIT routing logic | ~2700-2900 |
| `_make_fo3_stp_data`, `_make_fo3_hit_data` | F03 data builders | ~2900-3100 |

**Critical fix (L-066 / E-031):**
```python
# Line ~367: Must have key= parameter
for insert_idx, new_track in sorted(tracks_to_insert, key=lambda x: x[0], reverse=True):
    _global_tracker.tracker.insert(insert_idx, new_track)
```

**Known issues:**
- 3,392 lines — 4.2× the 800-line limit; highest priority refactor candidate
- Silent exception pattern: runner's `except Exception as _tp_exc: tracker_rows = []` masks bugs (see L-066)

---

## 5. CrossProcessor

**File:** `refactor_crypto/cycles/processors/cross_processor.py` (33 lines)
**Purpose:** Thin dispatch helper for cross-event actions.

Minimal file — mostly wraps cross detection calls into context updates. Does not own state.

---

## 6. HardcodeProcessor

**File:** `refactor_crypto/cycles/processors/hardcode_processor.py` (200 lines)
**Purpose:** Handles hardcode (HC) AO (Auto-Open) and AC (Auto-Close) events.

**Imports from:** `refactor_crypto.trading.tracking.tracker_manager.tracker`

**Key methods:** HC event dispatchers; uses `RowBuilder.hc_latest()` for row output.

---

## 7. TandemProcessor

**File:** `refactor_crypto/cycles/processors/tandem_processor.py` (112 lines)
**Purpose:** Dispatcher for tandem transitions (C4→C2, C5→C2, C6→C2).

Delegates actual logic to `StatusProcessor` methods.

---

## 8. RowBuilder

**File:** `refactor_crypto/cycles/processors/row_builder.py` (449 lines)
**Purpose:** Pure row-construction utility — exact ports of `HCLatest()`, `tableinfoHC()`, `tableinfo()` from main_crypto.

**All methods are `@staticmethod` or `@classmethod`** — no instance state.

**Key methods:**
| Method | Source | Purpose |
|--------|--------|---------|
| `hc_latest(track, time, data, ...)` | `main_crypto/cycles/__init__.py:2347-2373` | HC AO/AC rows |
| `tableinfo_hc(track, cross, time, data, ...)` | `misc/datacollect.py:356-386` | HC tracker rows |
| `tableinfo(track, cross, time, data, mr_num, ...)` | `misc/datacollect.py:418-533` | Capacity/magnetic/F02/F03 rows |
| `_routecheck(tppdlnum, cross)` | `misc/datacollect.py:535-540` | Route string builder |
| `_mr_field(mp)` | Inline in all 3 builders | MP → MR output |
| `_cross_str(cross)` | Inline | Cross float → string mapping |
| `_bid_ask(data)` | Helper | Extract last tick bid/ask |

**Docstring coverage:** 100% (highest quality file in the codebase).

---

## 9. RouteEngine

**File:** `refactor_crypto/cycles/strategies/route_engine.py` (974 lines)
**Purpose:** Encapsulates magnetic and capacity route determination logic.

**Two inner classes:**
- `CapacityRouteEngine` — capacity route construction (`new_capC52mag` port)
- `MagneticRouteEngine` — magnetic route determination (`magnetic_route` port)

**Key functions:**
- `mr_field_value(mp: int | None) -> int | str | None` — MR output helper
- `compute_route(...)` — route decision logic

---

## 10. MiscStrategy

**File:** `refactor_crypto/cycles/strategies/misc_strategies.py` (69 lines)
**Purpose:** Miscellaneous strategy code — BBB detection, sling wrappers.

**Known issues:**
- 1 `print()` statement on line 30 — should migrate to logging

---

## 11. CapacityStrategy

**File:** `refactor_crypto/cycles/strategies/capacity_strategies.py` (262 lines)
**Purpose:** Capacity-route entry strategy.

**Key methods:**
- `should_start_capacity(ctx)` — entry guard (uses `tracker.tracker` correctly per L-060)
- `create_capacity_data(...)` — construct CAPDATA dict

**Imports:** `from refactor_crypto.trading.tracking.tracker_manager import tracker as _mgr`

**Known issues:**
- 3 `print()` statements (lines 93, 119, 210) — error-path logging; should migrate to logging

---

## 12. MagneticStrategy

**File:** `refactor_crypto/cycles/strategies/magnetic_strategies.py` (243 lines)
**Purpose:** Magnetic-route entry strategy.

**Key methods:**
- `should_start_c5_magnetic(ctx)` — C5 magnetic entry guard (fixed Session 22, was stub)
- `create_c5_magnetic_data(ctx)` — construct MAGDATA dict with C5_Double path
- `_remove_capacity_trackers(ctx)` — cleanup on C5 magnetic start

**Known issues:**
- 3 `print()` statements (lines 132, 197, 256) — error-path logging

---

## 13. C3Strategy / C4Strategy / C5Strategy

**Files:**
- `cycles/strategies/c3_strategies.py` (120 lines)
- `cycles/strategies/c4_strategies.py` (86 lines)
- `cycles/strategies/c5_strategies.py` (104 lines)

**Purpose:** Per-cycle-stage strategy classes — specialization of entry/exit rules.

Each file has a base class + concrete subclasses (where applicable). Minimal at present; Phase 5-7 expansion planned.

---

## 14. SlingValidator

**File:** `refactor_crypto/cycles/validators/sling_validator.py` (136 lines)
**Purpose:** Sling pattern qualification.

**Key methods:**
| Method | Purpose |
|--------|---------|
| `qualify(C3mdl, C4mdl, C5mdl=None)` | Standard sling qualification (uses `>=`, not `>`) |
| `qualify_c6(C3mdl, C4mdl, C5mdl, C6mdl)` | C6 closure variant |
| `qualify_c2(C3mdl, C4mdl)` | C2-level quick check |
| `sling_type(...)` | Classify sling type |

**Test coverage:** 20 parity tests all pass. 100% docstring coverage.

---

## 15. TwinValidator

**File:** `refactor_crypto/cycles/validators/twin_validator.py` (229 lines)
**Purpose:** Twin1 / Twin2 pattern qualification.

**Key methods:** `twin1_qualify()`, `twin2_qualify()`, plus 4 module-level function variants for test symmetry.

**Test coverage:** 22 parity tests pass.

---

## 16. F02F03Validator

**File:** `refactor_crypto/cycles/validators/f02_f03_validator.py` (155 lines)
**Purpose:** F02/F03 pattern qualification.

**Status:** Phase 6 port; has 2 TODO markers for exact logic extraction. Scaffold complete; deep logic lives in `TrackerProcessor._run_stp_f03` and `_run_rr_f02`.

---

## 17. GlobalState

**File:** `refactor_crypto/cycles/state/global_state.py` (700 lines)
**Purpose:** Singleton state container for all cross-candle state.

**Singleton pattern:**
```python
class GlobalState:
    _instance = None
    _lock = threading.Lock()

    def __new__(cls):
        if cls._instance is None:
            with cls._lock:
                if cls._instance is None:
                    cls._instance = super().__new__(cls)
        return cls._instance
```

**Key fields:**
- `xlabels: list[str]` — all candle datetime labels (pre-populated by runner)
- `tandem: TandemState` — tandem flags & preserved fields
- `xcross: list` — cross history
- `countC`, `crossnum`, `last_cross`, `pdh_pn`, `pdh_2nd`, etc.

**Known issues:**
- Line 471: module-level `print()` fires on every import — must migrate to logging
- `reset_to_defaults()` silently does nothing due to `_initialized` guard (L-017 / E-017)

---

## 18. CycleState

**File:** `refactor_crypto/cycles/state/cycle_state.py` (429 lines)
**Purpose:** Per-candle cycle field tracker. Holds `C1`, `C2`, ..., `C6` dicts for the current cycle.

**Example fields:**
- `C1 = {"pdh": {...}, "pdl": {...}, "mdh": {...}, "mdl": {...}}`
- `C2`, `C3`, `C4`, `C5`, `C6` — same structure

**Type:** `CycleStateManager` class (aliased as `CycleState` in imports).

---

## 19. BaseIndicator / writeRequiredProperties

**File:** `refactor_crypto/indicators/base_indicator.py` (338 lines)
**Purpose:** MACD/Signal/EMA computation.

**Key functions:**
| Function | Purpose |
|----------|---------|
| `writeRequiredProperties(data, stremData=True)` | Attach `macd`, `signal`, `ema12`, `ema26` per candle |
| `ema(close, period, prev_ema=None)` | EMA formula |
| `macd(data)` | MACD = EMA12 − EMA26 |
| `signal(current_macd, prev_signal, length=9)` | Signal line |
| `histogram(...)` | Histogram (legacy, has TODO) |
| `reset_indicator_state()` | Reset module-level `_state` between pairs |

**State:** Module-level `_state: IndicatorState` with `initial_sma`, `latest_ema12/26`, `latest_signal`.

---

## 20. cross() / cross_pure()

**File:** `refactor_crypto/indicators/cross.py` (507 lines)
**Purpose:** Cross detection between MACD and Signal.

**Two APIs:**

**`cross(curr, prev)`** — Stateful. Uses module-level `_last_cross`.
```python
def cross(curr_point, prev_point) -> float | bool:
    global _last_cross
    # ... returns -1, -0.1, 0.1, 1, or False
```

**`cross_pure(prev, curr, last_cross)`** — Stateless. Preferred for isolated runs.
```python
def cross_pure(prev, curr, last_cross) -> tuple[float | bool, float | None]:
    # returns (cross_result, new_last_cross)
```

**`cross_raw(curr, prev)`** — Legacy helper (signature returns `signal=0`, used by deprecated paths).

**Known issues:**
- `_last_cross: Optional[float] = None` at line 18 is the last remaining module-level mutable state in `refactor_crypto/`
- 4 TODO markers around `signal = 0` placeholder in `cross_raw()`

---

## 21. SRManager

**File:** `refactor_crypto/types_setup/managers/sr_manager.py` (248 lines)
**Purpose:** Support/Resistance level management.

**Key methods:**
| Method | Purpose |
|--------|---------|
| `__init__(sr_levels, data)` | Load levels + initialize per-candle main/next SR |
| `setlines(sr_levels, data)` | Assign mainSR per candle (last-match, no break) |
| `breach(price)` | Return `MAIN_SR_BREACHED` / `MAIN_SR_BREACHED__NEXTS` / 0 |
| `isbreach(status, flag)` | Check bitmask |
| `_updateLines()` | Populate `o_*` old-reference fields |

**Constants:**
```python
MAIN_SR_BREACHED        = 0x01
MAIN_SR_BREACHED__NEXTS = 0x02
```

---

## 22. TrackerManager

**File:** `refactor_crypto/trading/tracking/tracker_manager.py` (388 lines)
**Purpose:** Singleton holding the active track list.

**Pattern (CRITICAL — L-056 / L-060):**
```python
from refactor_crypto.trading.tracking.tracker_manager import tracker as _mgr
tracks = _mgr.tracker      # the Tracker MutableSequence (iterable)
for t in tracks: ...
tracks.insert(idx, new_track)
tracks.remove(old_track)
```

**DO NOT iterate `_mgr` directly** — it's the TrackerManager instance, not iterable. The bug `for item in _mgr` raises `TypeError: 'TrackerManager' object is not iterable`, silently caught by exception handlers.

**Key attributes:**
- `tracker: Tracker` — the MutableSequence of Track instances
- `track_processor: TrackProcessor` — instance (via `track_processor.py`)
- `track_validator: TrackValidator` — instance
- `track_factory: TrackFactory` — instance

**Key methods:**
- `addCross(cross, fillDouble)` — call on every cross candle
- `insert(idx, track)`, `remove(track)` — delegate to `self.tracker`

---

## 23. AQSingleState

**File:** `refactor_crypto/aq/state/aq_single_state.py` (150 lines)
**Purpose:** Initial `AQSingleData` state factory — the placeholder attached to every row by System A.

**Key method:**
```python
@staticmethod
def data_temp() -> dict:
    """Returns the exact initial state dict from main_crypto aqsingle.dataTemp()."""
    return {
        'AQcnt': {'PostTotal': 0, 'PreTotal': 0, 'VA0num': 0, 'VA1num': 0, 'VA2num': 0,
                  'Xpip': 0, 'FrA': 0, 'SvA': {...}, 'Fpfa': {...}, 'pfa': 0, 'AQ25': 0, ...},
        'MRFlag': {'cMR': None, 'nMR': None},
        'vGVAFlag': False, 'cMC-id': None, 'cMR-id': None, 'noVAcMCE': False,
        'route': {...}, 'VA2Flag': False, 'cCycle': None, ...
    }
```

**Snapshot method:**
```python
def snapshot(self) -> dict:
    return copy.deepcopy(self._state)   # immutable per-row attachment
```

**State:** Instance-level `self._state = self.data_temp()` — not module-level.

**Usage in System A:** Created once per pair run; `.snapshot()` called per emitted row to attach initial state. **System B will mutate this state** (see [prompt-2-refactor-AQ-single.md](../prompt/prompt-2-refactor-AQ-single.md)).

---

## Component Size Summary

| Tier | Files | Total Lines |
|------|-------|-------------|
| Monster (>1000 lines) | tracker_processor, status_processor, cycle_engine, test_parallel_parity, route_engine | 10,741 |
| Large (400-1000 lines) | processing_context, global_state, main_crypto_runner, refactor_runner, cross, cycle_state, row_builder, db_compare, diff_engine | 4,119 |
| Medium (150-400 lines) | ~15 files | ~3,500 |
| Small (<150 lines) | ~25 files | ~1,800 |

**Live system total: ~17,046 lines of production code + 3,264 lines of tests.**

---

*Components doc version: 1.0 — 2026-04-19*
