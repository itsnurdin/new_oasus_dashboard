# OASUS Trading System — Main Logic Refactoring Plan
## Gold Standard · Production Grade · Modern Architecture

> **Document Status:** Living document — updated every session  
> **Version:** 1.5 (2026-04-16)  
> **Scope:** Refactoring `main_crypto` main trading logic → `refactor_crypto` clean architecture  
> **Owner:** OASUS Trading Team  
> **Phase 0 Status:** COMPLETE (parallel-run harness operational)  
> **Phase 1 Status:** COMPLETE (all imports unblocked, 12/12 TestRefactorCapabilities pass)
> **Phase 2 Status:** PARTIAL (secondary indicators fixed, bidask merge deferred — pandas/numpy blocked)
> **Phase 3 Status:** COMPLETE (SR Manager parity verified, 25/25 TestSRParity pass, 55 total passing)
> **Phase 4 Status:** PARTIAL (Session 7) — Sequential dispatch fixed, tandem bugs resolved, 12 new TestStatusMachine tests pass. 101 tests total passing. Parity score measurement blocked by pandas env issue.
> **Phase 5 Status:** PARTIAL (Session 10) — Formula field wired (twin@C3, sling@C4), F02/F03 stubs in place, 172 passing.
> **Phase 6 Status:** PARTIAL (Session 11) — route_engine.py extracted (CapacityRouteEngine + MagneticRouteEngine), MR field wired, 202 passing / 10 fail (pre-existing). Tracker-driven row emission deferred.
> **Phase 7 Status:** PARTIAL (Session 12) — RowBuilder OOP class (exact ports HCLatest/tableinfo/tableinfoHC), TrackerProcessor rewritten (global singleton), CycleEngine wired. 237 passing.
> **Phase 8 Status:** PARTIAL (Session 15) — MISC_MAGROUTE_MAIN branches 3xn1stC–5xn1stC ported + MISC_MAGROUTE isDone row emission. Aeth parity 92.2% (was 87.8%). Remaining: MC_id format (10/10, non-critical), AQSingleData (Phase 9 work).
> **Phase 9 Status:** COMPLETE (Session 16) — AQSingleData initial state port. `AQSingleState` class created, `dataTemp()` factory ported, wired into row emission. Aeth parity **96.1%** (was 92.2%). Only MC_id UUID format mismatch remains (pre-existing, non-critical).
> **Phase 10 Status:** COMPLETE (Session 17) — Test correctness audit. Fixed 3 outdated tests from Phase 4/5 era (crossnum type change, implemented route). Suite: 234 → **237 pass**, 13 → **10 fail**. No regressions. Parity remains 96.1%.
> **Phase 11 Status:** COMPLETE (Session 18) — MC_id structural parity + multi-pair runner isolation. Aeth parity **100%**. Suite: 237 → **245 pass**, 10 → **2 fail**. 5 of 6 pairs fully functional. fxbtc remains (main_crypto Magroute bug).
> **Phase 12 Status:** COMPLETE (Session 20) — Fixed `_init_cap` sling.qualify bug (false CapC4Start renewals delayed abtc MISC_C4_CAP_BUY by 8h). Fixed `['5','6a','10']` loop in `_run_cap_buy`. abtc parity 0% → **100%**. aeth/fxeth remain 100%. peth/pbtc blocked on DoubleTrack C5_Double + sling.qualify (Phase 13). Suite: 245 pass / 2 fail (unchanged).  
> **Phase 12 Session 21 Update (2026-04-17):** Typo fix `c4_mdl_maac`→`c4_mdl_macd` in `_init_cap`. Root cause of peth/pbtc confirmed: **cycle timing divergence** — MISC_MAGROUTE_MAIN at 07:04 vs 12:19 in main_crypto (5h offset). DoubleTrack code correct but cannot fire. Phase 13 must fix `status_processor.py` C4→C5 transition timing. Archive: `backup__init__.py`, `old_refactor.py`, `app_aq_microservice/` moved to `archive/`.
> **Phase 13 Status:** COMPLETE (Session 22, 2026-04-17) — C5 magnetic route implemented (`should_start_c5_magnetic` + `create_c5_magnetic_data` in `magnetic_strategies.py`). TrackerManager iterator bug fixed across all strategy files. `_remove_capacity_trackers` and `_handle_c5_magnetic_route_start` fixed. peth 56.2%→**100%**, pbtc 55.4%→**100%**. All 5 working pairs at 100%. Suite: 245 pass / 2 fail. Report: `docs/deployment/phase-reports/PHASE-13-SESSION-22-REPORT.md`.
> **Phase 14 Status:** PARTIAL (Session 24, 2026-04-19) — Fixed 4 None-comparison TypeErrors in `_run_stp_f03` (chained MISC_STP_F03 rows 8-9 for peth). Discovered GlobalState contamination in multi-pair runs; established true isolated baseline. True scores: pbtc 100%, peth 99.6%, fxeth 97.2%, aeth 94.9%, abtc 86.4%, fxbtc 83.0%. Suite: 247 pass / 0 fail. Remaining: MCEND rows, track action fields, crossnum reset, 6xn routes. Report: `docs/deployment/phase-reports/PHASE-14-SESSION-24-REPORT.md`.
> **Phase 15 Status:** PARTIAL (Session 25, 2026-04-19) — Fixed MCEND/DoubleHIT cascade (MP-doublehit timing bug at 4 F03 sites, pPdL→nPdL fix, fo2_data structure). Fixed MR "END"→"MCEND" translation (dataTransferDetail mechanism). abtc 86.4%→**99.2%**, fxbtc 83.0%→**98.1%**, peth 99.6%→**100%**, fxeth 97.2%→**100%**. 5/6 PASS. Suite: 247 pass / 0 fail. Remaining: aeth MISC_MAG_TP (row 9), fxbtc MR=2 post-MCEND. Report: `docs/deployment/phase-reports/PHASE-15-SESSION-25-REPORT.md`.

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Current State — main_crypto Analysis](#2-current-state--main_crypto-analysis)
3. [Target Architecture — Gold Standard Design](#3-target-architecture--gold-standard-design)
4. [Data Flow & Process Architecture](#4-data-flow--process-architecture)
5. [Phase-by-Phase Refactoring Roadmap](#5-phase-by-phase-refactoring-roadmap)
6. [Component Function Mapping](#6-component-function-mapping)
7. [State Management Strategy](#7-state-management-strategy)
8. [Testing Strategy & Parity Verification](#8-testing-strategy--parity-verification)
9. [Code Quality & Best Practices](#9-code-quality--best-practices)
10. [Deployment & Rollout Strategy](#10-deployment--rollout-strategy)
11. [Risk Register](#11-risk-register)
12. [Acceptance Criteria](#12-acceptance-criteria)

---

## 1. Executive Summary

The OASUS trading system has three components:

| Component | Role | Refactoring Priority |
|-----------|------|----------------------|
| `main_crypto` | **SOURCE OF TRUTH** — battle-tested production logic, monolithic, unmaintainable | READ-ONLY (never modify) |
| `refactor_crypto` | **TARGET** — clean architecture rewrite, architecture complete, stubs need implementation | ACTIVE DEVELOPMENT |
| `aq_flink_system` | **NEXT GEN** — Flink stream processing (post-refactor goal) | DEFERRED |

### The Refactoring Problem

`main_crypto` has two monolithic files that are impossible to safely modify or extend:
- `modules/cycles/__init__.py` — **4,238 lines**, ALL cycle processing in one file
- `modules/cycles/misc/aqsingle.py` — **2,105 lines**, ALL AQ logic in one file

These files are the result of years of trading-domain-specific accumulation. They work correctly but are:
- Untestable in isolation (no unit tests exist)
- Impossible to extend without risking regressions
- Difficult to understand without full context
- Dependent on global module-level state throughout

### The Goal

Extract ALL business logic into `refactor_crypto` with:
1. **Exact behavioral parity** — every output field must match main_crypto for the same inputs
2. **Clean separation of concerns** — indicators, state machine, patterns, routes each in their own module
3. **Full test coverage** — unit + integration + parity tests for every component
4. **Zero global state** — all state passed explicitly via `ProcessingContext`
5. **Production observability** — structured logging, metrics, error tracking

### Phase 0 Completed (2026-04-12)

Parallel-run harness is operational. It can:
- Run both pipelines on identical static data
- Capture the first N rows of `Transferdata_tablereal` output
- Compare field-by-field with parity scoring
- Run 48 pytest tests across 6 currency pairs

**Current parity score:** 39.3% (expected — cycle/route/AQ fields not yet implemented)

---

## 2. Current State — main_crypto Analysis

### 2.1 Business Processes

The system implements three distinct business processes:

#### Process A: Main HLOC Processing
```
6 Currency Pairs (parallel, independent)
├── aeth  (ETHUSD — Alpaca Markets)
├── abtc  (USDCAD — Alpaca Markets)
├── fxeth (ETHUSD — FX broker)
├── fxbtc (USDCAD — FX broker)
├── peth  (ETHUSD — Polygon)
└── pbtc  (USDCAD — Polygon)

Each pair pipeline:
Raw HLOC → indicators → SR init → cycle detection → patterns → route logic → Transferdata_tablereal
```

#### Process B: AQ Single Story
```
Per-pair processing:
Transferdata_tablereal → VA counting (VA0/VA1/VA2) → Xpip tracking
    → zone detection → AC/AO logic → Single AQ table
```

#### Process C: AQ Set Story
```
All 6 AQ Singles → GTA aggregation → Set story summary
```

### 2.2 Module Inventory

```
main_crypto/
├── modules/base_indicator.py          [~200 lines]  MACD, EMA12, EMA26, SMA, Signal
├── modules/secondary_indicators.py    [~150 lines]  MDH, MDL, PDH, PDL calculations
├── modules/cross.py                   [~100 lines]  Cross detection (bid/ask vs indicator)
├── modules/types.py                   [34 KB]       SRManager, type definitions
├── modules/dummy.py                   [~300 lines]  Order tracker, position management
└── modules/cycles/
    ├── __init__.py                    [4,238 lines] THE MONOLITH
    └── misc/
        ├── aqsingle.py                [2,105 lines] AQ MONOLITH
        ├── aq_service.py              [223 KB]      AQ service interface
        ├── C3Buy.py                   [~400 lines]  C3 buy logic
        └── C4Buy.py                   [81 KB]       C4 buy logic
```

### 2.3 Global State (Module-Level Variables)

The monolith uses **module-level global state** — variables live on Python module objects:

#### base_indicator.py globals
```python
intial_sma: bool = True       # EMA initialization flag
latest_ema12: float | None    # Last EMA12 value
latest_ema26: float | None    # Last EMA26 value
# Note: macd() and signal() are FUNCTIONS, not state — do NOT reset them
```

#### cycles/__init__.py globals (partial list — ~30+ variables)
```python
Transferdata_tablereal: list   # Output rows (the main output)
allTrackData: list             # All active tracks
allcycledata: list             # All cycle data
crossdetect: bool              # Cross detection state
cross_val: float               # Cross value
countC: int                    # Cycle count
# ... 25+ more module-level variables
```

#### dummy.py globals
```python
allOrders: list                # Active orders
allTracker: list               # Active trackers
allData: list                  # Position data
```

### 2.4 The main_crypto Pipeline (Detailed)

```python
# Step 1: Load static data (march .npy files)
ohlc_data = np.load(f"datastatic/output_ohlc_{pair}_march.npy", allow_pickle=True)
bidask_data = np.load(f"datastatic/bidask_{pair}_march.npy", allow_pickle=True)

# Step 2: Convert OHLC (non-poly pairs need MT5 tuple → dict conversion)
candles = convert_mt5_tuples(ohlc_data)  # aeth, abtc, fxeth, fxbtc only

# Step 3: Merge OHLC + bidask (timestamp alignment)
combined = combineData(candles, bidask_data.tolist())

# Step 4: Initialize SR Manager
types.initialize(all_sr_levels, combined)   # sets SRManager on combined data

# Step 5: Calculate indicators (MACD/Signal)
modules.base_indicator.writeRequiredProperties(combined, stremData=True)

# Step 6: Set xlabels (x-axis labels for cycle engine)
xlabel_set(combined)

# Step 7: Process each candle
for i, candle in enumerate(combined):
    modules.cycles.runMain(candle, combined, all_sr_levels, ...)
    modules.cycles.perMinute(candle, combined)
    modules.cycles.process(candle, combined)
    # → Transferdata_tablereal appended when trading conditions met (first at ~candle 322)
```

### 2.5 Transferdata_tablereal Schema

The output table. Each row is a dict with these fields:

| Field | Type | Source | Phase |
|-------|------|---------|-------|
| `macd` | float | base_indicator.macd() | Phase 2 |
| `signal` | float | base_indicator.signal() | Phase 2 |
| `bid` | float | bidask merge | Phase 2 |
| `ask` | float | bidask merge | Phase 2 |
| `AQSingleData` | dict | AQ single story | Phase 7 |
| `MC_id` | str | cycle ID | Phase 4 |
| `MR` | dict | magnetic route result | Phase 6 |
| `action` | str | BUY/SELL/TP/VOID | Phase 4 |
| `formula` | str | pattern type (sling/twin/F02/F03) | Phase 5 |
| `cross` | bool | cross detection result | Phase 4 |
| `crossnum` | int | cross count | Phase 4 |
| `route` | str | capacity/magnetic | Phase 6 |
| `EntryType` | str | entry classification | Phase 7 |
| `ExitType` | str | exit classification | Phase 7 |
| `TpPdLnum` | int | TP PDL number | Phase 7 |
| `TpPdLtime` | str | TP PDL time | Phase 7 |

---

## 3. Target Architecture — Gold Standard Design

### 3.1 Architecture Principles

| Principle | Implementation |
|-----------|----------------|
| **Single Responsibility** | Each module handles one and only one concern |
| **Dependency Inversion** | All engines receive dependencies via `ProcessingContext` |
| **Immutable Data Flow** | Candle dicts are read, result dicts are created fresh |
| **Explicit State** | Zero module-level globals; all state in `ProcessingContext` or dataclasses |
| **Behavioral Equivalence** | Every refactored function must produce identical outputs to main_crypto |
| **Full Observability** | Structured logging at every decision point; metrics for performance |
| **Test-First** | Every extracted function has a unit test before implementation |
| **Type Safety** | All functions annotated with Python type hints |

### 3.2 Clean Architecture Layers

```
┌─────────────────────────────────────────────────────────────────┐
│                       APPLICATION LAYER                         │
│   TradingSystemApp · MainOrchestrator · TradingPipeline        │
├─────────────────────────────────────────────────────────────────┤
│                         DOMAIN LAYER                            │
│   CycleEngine · CrossDetector · PatternMatcher · RouteEngine   │
│   AQSingleEngine · AQSetEngine · IndicatorEngine               │
├─────────────────────────────────────────────────────────────────┤
│                      INFRASTRUCTURE LAYER                       │
│   SRManager · GlobalState · ProcessingContext                  │
│   OrderManager · PositionTracker                               │
├─────────────────────────────────────────────────────────────────┤
│                         DATA LAYER                              │
│   DataLoader · DataCombiner · WebSocketClient · DBHandler      │
└─────────────────────────────────────────────────────────────────┘
```

### 3.3 ProcessingContext — The State Container

ALL state passes through `ProcessingContext`. No module-level globals:

```python
@dataclass
class ProcessingContext:
    # Market data
    pair: str
    candle: dict
    all_candles: list[dict]
    candle_index: int

    # Indicator state (replaces base_indicator module globals)
    ema_state: EMAState

    # SR levels (replaces types.initialize global setup)
    sr_manager: SRManager

    # Cycle state (replaces 30+ cycle globals)
    cycle_state: CycleState

    # Order/position state (replaces dummy.py globals)
    order_state: OrderState

    # Output accumulator (replaces Transferdata_tablereal global)
    output_rows: list[dict]

    # Per-candle result (filled in by each engine stage)
    current_result: dict = field(default_factory=dict)
```

### 3.4 Engine Pipeline Architecture

```python
class TradingPipeline:
    def __init__(self, ctx: ProcessingContext):
        self.indicator_engine = IndicatorEngine(ctx)
        self.sr_engine = SREngine(ctx)
        self.cycle_engine = CycleEngine(ctx)
        self.cross_engine = CrossDetectionEngine(ctx)
        self.pattern_engine = PatternEngine(ctx)
        self.route_engine = RouteEngine(ctx)
        self.aq_engine = AQSingleEngine(ctx)

    def process_candle(self, candle_index: int) -> dict | None:
        """Process one candle through the full pipeline. Returns output row or None."""
        ctx = self.ctx.advance(candle_index)

        # Stage 1: Indicators
        self.indicator_engine.compute(ctx)      # Adds macd, signal, pdl, mdl

        # Stage 2: SR levels
        self.sr_engine.check_levels(ctx)        # Checks price vs SR levels

        # Stage 3: Cross detection
        self.cross_engine.detect(ctx)           # Detects indicator crossings

        # Stage 4: Cycle processing
        self.cycle_engine.process(ctx)          # C1-C6 state transitions

        # Stage 5: Pattern matching
        self.pattern_engine.match(ctx)          # sling, twin, F02, F03

        # Stage 6: Route determination
        self.route_engine.determine(ctx)        # magnetic or capacity route

        # Stage 7: AQ Single
        self.aq_engine.process(ctx)             # VA counting, Xpip, zones

        # Stage 8: Emit result
        if ctx.should_emit_row():
            row = ctx.build_output_row()
            ctx.output_rows.append(row)
            return row
        return None
```

### 3.5 Target Package Structure

```
refactor_crypto/
├── core/
│   ├── engine/
│   │   ├── trading_engine.py         # Top-level orchestrator
│   │   ├── cycle_engine.py           # C1-C6 state machine (PRIORITY)
│   │   ├── indicator_engine.py       # MACD, Signal, PDL, MDL computation
│   │   ├── cross_engine.py           # Cross detection
│   │   ├── pattern_engine.py         # Sling, twin, F02, F03
│   │   ├── route_engine.py           # Magnetic + capacity routes
│   │   ├── aq_logic_engine.py        # AQ single + set story
│   │   └── processing_context.py     # ProcessingContext dataclass
│   ├── config.py
│   └── exceptions.py
├── indicators/
│   ├── base_indicator.py             # MACD, EMA, Signal — COMPLETE (parity verified)
│   ├── secondary_indicators.py       # PDH, PDL, MDH, MDL
│   ├── cross.py                      # Cross detection helpers
│   └── calculators/
│       ├── ema_calculator.py
│       ├── macd_calculator.py
│       └── signal_calculator.py
├── cycles/
│   ├── processors/
│   │   ├── cycle_processor.py        # Main C1-C6 dispatch
│   │   ├── status_processor.py       # Status transitions (C1→C2→...→C6)
│   │   ├── cross_processor.py        # Cross-triggered transitions
│   │   ├── tandem_processor.py       # Tandem cycle handling
│   │   └── tracker_processor.py      # Tracker/Track lifecycle
│   ├── strategies/
│   │   ├── c3_strategies.py          # C3 entry/exit rules
│   │   ├── c4_strategies.py          # C4 entry/exit rules
│   │   ├── c5_strategies.py          # C5 entry/exit rules
│   │   ├── capacity_strategies.py    # Capacity route logic
│   │   ├── magnetic_strategies.py    # Magnetic route logic
│   │   └── misc_strategies.py        # BBB and other patterns
│   ├── validators/
│   │   ├── cycle_validator.py
│   │   ├── sling_validator.py
│   │   └── bbb_validator.py
│   ├── models/
│   │   └── cycle_models.py           # CycleData, CycleState dataclasses
│   └── state/
│       ├── cycle_state.py            # Stateful C1-C6 transitions
│       ├── global_state.py           # GlobalState singleton (xlabels etc.)
│       └── status_tracker.py
├── aq/
│   ├── engines/
│   │   ├── aq_logic_engine.py        # AQ orchestrator
│   │   ├── single_engine.py          # Single AQ story [STUB → Phase 7]
│   │   └── collection_engine.py      # Collection AQ story [STUB → Phase 8]
│   ├── processors/
│   │   ├── ac_processor.py           # Auto-Close
│   │   ├── ao_processor.py           # Auto-Open
│   │   ├── single_processor.py       # Single processing
│   │   └── tracker_processor.py
│   ├── services/
│   │   ├── variable_service.py       # VA0, VA1, VA2 management
│   │   └── collection_service.py
│   └── models/
│       ├── aq_models.py
│       └── single_models.py
├── types_setup/
│   ├── enums/                        # action, cycle, status, track enums
│   ├── models/                       # dataclasses for all domain objects
│   ├── managers/
│   │   ├── sr_manager.py             # SR level management — IMPORTABLE (Phase 0 verified)
│   │   ├── global_manager.py
│   │   └── time_config.py
│   └── constants.py
├── application/
│   ├── main.py                       # TradingSystemApp
│   └── services/
│       ├── orchestrator.py
│       ├── message_processor.py
│       ├── data_service.py
│       └── trading_service.py
├── trading/
│   ├── orders/                       # order_manager, position_manager
│   └── risk/                         # stop_loss, take_profit
├── database/
│   └── ...                           # DB layer (Phase 8)
├── websocket/
│   └── ...                           # WS client (Phase 8)
├── config/
│   ├── database.yaml
│   ├── trading.yaml
│   └── platform.yaml
└── tests/
    ├── harness/                       # Phase 0 parallel-run harness (COMPLETE)
    │   ├── main_crypto_runner.py
    │   ├── refactor_runner.py
    │   ├── diff_engine.py
    │   ├── run_comparison.sh
    │   └── results/                   # JSON snapshots
    ├── unit/                           # Unit tests per module (Phase 1+)
    ├── integration/                    # Integration tests (Phase 4+)
    └── test_parallel_parity.py        # 48 pytest parity tests
```

---

## 4. Data Flow & Process Architecture

### 4.1 Main HLOC Pipeline (Process A)

```
Static Data (.npy files)
│
├─ OHLC file: output_ohlc_{pair}_march.npy
│   ├── Non-poly pairs (aeth, abtc, fxeth, fxbtc):
│   │   Raw: [timestamp_sec, open, high, low, close, volume, count, vwap]
│   │   → Convert to dict: {t:ms, o, h, l, c, v, n, vw}
│   └── Poly pairs (peth, pbtc):
│       Already dicts: {t:ms, o, h, l, c, v, n, vw} (use as-is)
│
└─ Bidask file: bidask_{pair}_march.npy
    → .tolist() → list of [timestamp_ms, bid, ask] entries

         ↓
[Data Combiner — pandas merge on timestamp]
Combined candles: {t, o, h, l, c, v, n, vw, bid, ask}

         ↓
[SR Manager — types.initialize()]
Combined candles now enriched with SR level references.
ETH pairs: 95 hardcoded SR levels ($1495–$5012)
BTC pairs: 30 hardcoded SR levels ($40k–$83.5k, $1500 spacing)

         ↓
[Indicator Engine — writeRequiredProperties(stremData=True)]
Per-candle additions:
  EMA12 (12-period EMA), EMA26 (26-period EMA)
  macd = EMA12 - EMA26  [starts at candle ~26]
  signal = 9-period EMA of macd  [starts at candle ~35]
  PDH, PDL (previous day high/low)
  MDH, MDL (mid-day high/low)

         ↓
[xlabel_set()]
Adds x-axis label strings to each candle for cycle engine reference.

         ↓
[Per-Candle Processing Loop — candle 0 to N]
│
├── runMain(candle, all_candles, sr_levels)
│   ├── Evaluates current price vs SR levels
│   ├── Detects whether price is at/near a key SR level
│   └── Updates level state (above/below/crossing)
│
├── perMinute(candle, all_candles)
│   ├── Time-based processing (1-minute bar close logic)
│   ├── PDL/MDL level updates
│   └── Cross detection between price and MACD/Signal
│
└── process(candle, all_candles)
    ├── C1-C6 State Machine
    │   ├── C1: Initial cross detection → begin tracking
    │   ├── C2: Confirmation cross → track open
    │   ├── C3: Entry signal → position entry rules
    │   ├── C4: Position management → stop/TP management
    │   ├── C5: Exit signal → position exit rules
    │   └── C6: Closure → track closed, reset
    │
    ├── Cross Detection
    │   ├── detect_cross(bid, ask, macd, signal, ...)
    │   └── → crossdetect=True/False, cross_val=float
    │
    ├── Track Management
    │   ├── Tracker: collection of Tracks for one currency pair
    │   ├── Track: one trade lifecycle (open → active → closed)
    │   └── allTrackData: active tracks across all pairs
    │
    ├── Pattern Matching
    │   ├── Sling: rapid reversal pattern
    │   ├── Twin: parallel track pattern
    │   ├── F02: specific formation pattern
    │   └── F03: specific formation pattern
    │
    ├── Route Determination
    │   ├── Magnetic Route: price attracted to magnetic level
    │   └── Capacity Route: volume/capacity-based route
    │
    └── Output → Transferdata_tablereal.append(row)
        (Only when trading conditions are met — first at ~candle 322)
```

### 4.2 AQ Single Story Pipeline (Process B)

```
Transferdata_tablereal (row)
│
├── VA0 Counter: Basic value action count
├── VA1 Counter: Enhanced value action with zone context
├── VA2 Counter: Full value action with route context
│
├── Xpip: Pip-distance tracking metric
│   ├── Increments on each qualifying candle
│   └── Resets on AQ events
│
├── Zone Detection
│   ├── PreZone (17:00–00:59): Only eGVA triggers allowed
│   └── PostZone (01:00–16:59): Normal processing
│
├── AC Logic (Auto-Close)
│   ├── Triggers when VA thresholds are exceeded
│   ├── Generates AQ exit signals
│   └── Resets VA counters
│
└── AO Logic (Auto-Open)
    ├── Triggers when zone/pattern conditions met
    ├── Generates AQ entry signals
    └── → Single AQ table row appended
```

### 4.3 AQ Set Story Pipeline (Process C)

```
All 6 AQ Single Tables (aeth, abtc, fxeth, fxbtc, peth, pbtc)
│
├── GTA Aggregation
│   ├── Combines signals across all 6 pairs
│   ├── Multileg entry detection (2+ pairs signaling together)
│   └── Conflict resolution (opposing signals)
│
└── → Set Story Summary Table
```

### 4.4 Sequence Diagram: Single Candle Processing

```
TradingPipeline        IndicatorEngine      CycleEngine         AQEngine
      │                      │                   │                   │
      │─ process_candle(i) ─►│                   │                   │
      │                      │─ compute_macd() ─►│                   │
      │                      │─ compute_pdl() ──►│                   │
      │◄─ indicators done ───│                   │                   │
      │                                          │                   │
      │─ detect_cross() ────────────────────────►│                   │
      │◄─ crossdetect=True/False ────────────────│                   │
      │                                          │                   │
      │─ process_cycle() ───────────────────────►│                   │
      │    (C1→C2→C3→C4→C5→C6)                  │                   │
      │◄─ cycle_result ─────────────────────────│                   │
      │                                          │                   │
      │─ match_pattern() ───────────────────────►│                   │
      │◄─ pattern (sling/twin/F02/F03) ─────────│                   │
      │                                          │                   │
      │─ determine_route() ─────────────────────►│                   │
      │◄─ route (magnetic/capacity) ────────────│                   │
      │                                          │                   │
      │─ process_aq() ──────────────────────────────────────────────►│
      │◄─ aq_result ────────────────────────────────────────────────│
      │                                          │                   │
      │─ should_emit_row?                        │                   │
      │  → Yes: build_output_row() → append to output_rows          │
      │  → No: continue                          │                   │
```

---

## 5. Phase-by-Phase Refactoring Roadmap

### Phase 0 — Parallel-Run Harness [COMPLETE ✓]

**Goal:** Establish the testing infrastructure before touching any code.

**Deliverables (all complete):**
- [x] `refactor_crypto/tests/harness/main_crypto_runner.py` — full pipeline runner
- [x] `refactor_crypto/tests/harness/refactor_runner.py` — refactor runner with graceful failure
- [x] `refactor_crypto/tests/harness/diff_engine.py` — field-by-field comparison
- [x] `refactor_crypto/tests/harness/run_comparison.sh` — bash launcher
- [x] `refactor_crypto/tests/test_parallel_parity.py` — 48 pytest tests
- [x] MACD/Signal formula parity: 6/6 pairs PASS
- [x] Smoke test: aeth main_crypto → status=ok, rows=3, candles=322

**Parity score at phase 0 completion:** 39.3% (expected; gaps are all unimplemented fields)

---

### Phase 1 — Unblock refactor_crypto [COMPLETE — 2026-04-13]

**Goal:** Fix 46 stubs, undefined references, and broken debug code so refactor_crypto can import cleanly.

**Duration actual:** 2 sessions (Sessions 3 + 4)

**Key problems fixed:**
- [x] `data/processors/__init__.py` — removed eager pandas-dependent imports (RawDataProcessor, DataCombiner)
- [x] `cycle_engine.py` — uncommented `self.current_cross_status = None` (was causing AttributeError)
- [x] `core/engine/__init__.py` — wraps import in try/except (swallows the ImportError gracefully)
- [x] Empty stub files filled: 24 files in aq/, trading/, websocket/ (all raise NotImplementedError)
- [x] **WORKSPACE_ROOT path bug fixed** — harness runners had `parents[4]` instead of `parents[3]`; was silently loading wrong (old) copy of refactor_crypto from parent directory
- [x] Lazy `import pandas` / `import pytz` in harness runners — allows probe_capabilities() to run without pandas available

**Checklist:**
- [x] All 5 `probe_capabilities()` checks return True for all 6 pairs ✓
- [x] `refactor_runner.py` runs without ImportError for all 6 pairs ✓
- [x] `TestRefactorCapabilities` — **12/12 tests pass** ✓ (2026-04-13)
- [x] All missing stub files have `NotImplementedError` (not silent returns) ✓
- [x] Run: `pytest refactor_crypto/tests/test_parallel_parity.py::TestRefactorCapabilities -v` ✓

**Phase 1 exit confirmed:** 2026-04-13 — `12 passed in 0.12s`

**Pattern for stub fixes:**
```python
# Instead of an empty file:
def add_to_history(data: dict, history: list) -> list:
    """Add data entry to history list. (Phase 1 stub — implement in Phase 4)"""
    raise NotImplementedError("add_to_history: implement in Phase 4")
```

---

### Phase 2 — Indicator Parity [PDH/PDL/MDH/MDL + bidask merge] [IN PROGRESS — 2026-04-13]

**Goal:** Ensure ALL indicator fields match main_crypto exactly (MACD/Signal already complete).

**Duration estimate:** 1-2 sessions

**⚠️ CRITICAL DISCOVERY (2026-04-13):** `secondary_indicators.py` functions (`mdl`, `mdh`, `pdl`, `pdh`) are **dead code** in main_crypto production. They call `signal(data[:slice], key)` but the active `signal()` function has signature `(current_macd, prev_signal, length=9)` — calling it with a list and string raises `TypeError`. The cycle-level PDH/PDL/MDH/MDL values in the output table come from **incremental cycle-state tracking** (`C1['pdl']`, `C2['mdl']`, etc.) within the C1-C6 state machine, NOT from these functions. Cross-comparison with main_crypto's secondary_indicators is deferred to Phase 4.

**Components:**
1. **PDH/PDL/MDH/MDL (via under_signal/over_signal)**
   - ~~Cross-compare with main_crypto~~ — main_crypto's under_signal/over_signal are broken
   - ✅ Fixed `_signal = 0` placeholder → correct incremental signal computation in refactor_crypto
   - ✅ Verified: under_signal/over_signal return valid rows where macd < signal / macd > signal
   - Real parity verification deferred to Phase 4 (cycle engine accumulates these values)

2. **MDH/MDL (Mid-Day High/Low)**
   - Same as PDH/PDL above

3. **Bidask timestamp alignment**
   - Problem: `bid`/`ask` fields are None because `combine_data_static()` requires pandas (unavailable in aq-api-ss env due to numpy version)
   - Source: `main_crypto/main1.py combineData()` (pandas merge)
   - Target: `refactor_crypto/data/processors/` (data combiner) — needs pure-Python fallback
   - **Deferred**: pandas merge blocked by numpy 1.21.4 < 1.22.4 requirement; will implement pure-Python timestamp merge in Phase 3 prep

**Checklist:**
- [x] Fix `under_signal`/`over_signal` in refactor_crypto (was using `_signal = 0`) ✓
- [x] Add `TestSecondaryIndicatorParity` class (24 tests — 12 under_signal validity + 12 numeric) ✓
- [x] All 24 `TestSecondaryIndicatorParity` tests pass ✓
- [ ] PDH/PDL/MDH/MDL per-candle comparison → deferred to Phase 4 (cycle-level tracking)
- [ ] bid/ask fields populated → deferred (requires pandas or pure-Python reimplementation)
- [x] `under_signal` MACD constraint verified: all returned rows have macd < signal ✓
- [x] `over_signal` validated: all returned rows have macd > signal ✓
- [ ] Parity score target: ≥ 50% (bidask fields blocking this; current ~39.3%)

**Phase 2 partial exit (what's done):**
- Secondary indicator logic: FIXED and TESTED ✓
- Dead code discovery documented in LESSONS-LEARNED.md ✓
- 24 new parity tests added and passing ✓

---

### Phase 3 — SR Manager & State System [COMPLETE — 2026-04-13]

**Goal:** Verify SR Manager produces identical level assignments to main_crypto.

**Duration actual:** 1 session (Session 5)

**Key discoveries:**
- `MAIN_SR_BREACHED = 0x01` / `MAIN_SR_BREACHED__NEXTS = 0x02` were undefined constants in refactor_crypto sr_manager.py — added (L-015)
- `setlines()` inner loop had `break` in refactor_crypto but NOT in main_crypto — removed (L-014)
- `breach()` returned string literals instead of integer constants — fixed
- `o_*` SR fields (`o_nextR`, `o_nextS`, etc.) only populated after `_updateLines()` call (L-016)
- ETH SR levels: **96** (not 95 as previously stated in plan)

**Components:**
1. **SRManager verification** ✓
   - Source: `main_crypto/modules/types.py SRManager`
   - Target: `refactor_crypto/types_setup/managers/sr_manager.py`
   - Fixed: constants, `break` removed, `breach()` return types

2. **SR level set validation** ✓
   - `_ETH_SR`: **96** levels covering $1495–$5012
   - `_BTC_SR`: 30 levels at $1500 spacing, $40k–$83.5k
   - Both verified against matching runner

3. **ProcessingContext wiring** ✓
   - `ProcessingContext.create_test_context()` returns SRManager instance

**Checklist:**
- [x] SRManager returns same level for ETH test prices (all 3 ETH pairs) ✓
- [x] SRManager returns same level for BTC test prices (all 3 BTC pairs) ✓
- [x] All 96 ETH SR levels verified against main_crypto `_ETH_SR` ✓
- [x] All 30 BTC SR levels verified against main_crypto `_BTC_SR` ✓
- [x] Add `TestSRParity` to parity test suite ✓ (25 tests — ALL PASSING)
- [x] ProcessingContext properly holds and passes SRManager ✓
- [x] `MAIN_SR_BREACHED` constants defined in refactor_crypto ✓
- [x] `setlines()` break removed — last-match behavior matches main_crypto ✓

**Phase 3 exit confirmed:** 2026-04-13 — `55 passed` (30 prior + 25 new SR tests)

---

### Phase 4 — Cycle Engine (C1-C6 State Machine) [CORE WORK]

**Goal:** Implement the full C1-C6 state machine with exact behavioral parity to main_crypto.

**Duration estimate:** 3-4 sessions (this is the bulk of the refactoring work)

**Source:** `main_crypto/modules/cycles/__init__.py` lines 1–2000 (approximately)

**C1-C6 State Transitions:**

```
C1: Waiting for initial cross
    trigger: crossdetect=True AND MACD crosses Signal
    action: Create new Track, set state=C2

C2: Confirmation phase
    trigger: second cross confirmation
    action: Validate pattern, set state=C3

C3: Entry signal evaluation
    trigger: pattern conditions met (sling/twin/F02/F03)
    action: Evaluate entry rules, optionally set state=C4

C4: Position management
    trigger: position is open
    action: Monitor TP/SL, update track stats, set state=C5 on exit signal

C5: Exit evaluation
    trigger: exit conditions met
    action: Close position, compute P&L, set state=C6

C6: Closure
    trigger: position closed
    action: Archive track, reset cycle counters, return to C1
```

**Implementation approach:**
```python
# Phase 4 target: cycle_processor.py
class CycleProcessor:
    """Handles C1-C6 state machine dispatch."""

    HANDLERS = {
        "C1": handle_c1,
        "C2": handle_c2,
        "C3": handle_c3,
        "C4": handle_c4,
        "C5": handle_c5,
        "C6": handle_c6,
    }

    def process(self, ctx: ProcessingContext) -> dict:
        cycle_state = ctx.cycle_state
        handler = self.HANDLERS.get(cycle_state.current_cycle)
        if handler:
            return handler(ctx, cycle_state)
        return {}
```

**Checklist:**

**Cross Detection (Session 6 — DONE):**
- [x] `cross_pure()` stateless function added to `indicators/cross.py` (exact port of main_crypto)
- [x] Per-pair cross state isolation: `reset_cross_state()` + `_pair_last_cross` per pair in runner
- [x] `cycle_engine.process_cycle()` honours runner-supplied `ctx.cross` (no override)
- [x] `cross` field in emitted rows uses HCLatest encoding (`+1stC`, `-1stC`, `-2ndC`, `+2ndC`)
- [x] Bid/ask uses `bidaskdata[-1]` (last tick) — matches main_crypto HCLatest() behavior
- [x] `status_processor.py` crash on dict `context.point` fixed (`_point_dict()` helper)
- [x] Add `TestCycleParity` class to parity suite — 29 tests, 22 pass, 7 skip (env only)

**Status Machine (Session 7 — PARTIAL):**
- [x] Sequential dispatch fixed: `process_cycle_status` now uses sequential `if` chain (not dict dispatch)
- [x] C1 state: status 0→1 trigger when cross in sC — VERIFIED by unit tests
- [x] C2 state: status 2→3 confirmation — VERIFIED by unit tests
- [x] C4→C2 tandem: sling validation enabled (status 7), ImportError fixed, cycle reset verified
- [x] C5→C2 tandem: ImportError fixed, PdH2nd properly reset via GlobalState
- [x] C6→C2 tandem: ImportError fixed
- [x] Status 12→3 (C6 tandem reset): GlobalState tandem flags set correctly
- [x] `crossnum` field wired in emitted rows (raw numeric cross value)
- [x] PdH tracking updated at each cycle transition (pdh_pn + pdh_2nd)
- [x] `GlobalState.reset_to_defaults()` fixed (_initialized guard bypassed)
- [x] Added `TestStatusMachine` class: 12 tests pass, 1 skip
- [ ] C3 capacity route start (status 5) — structurally in place, needs tracker integration test
- [ ] C5 magnetic route start (status 9) — structurally in place, needs end-to-end test
- [ ] `crossdetect` field populated (Phase 5+ — requires full tracker wiring)
- [ ] `MC_id` field populated (Phase 5+ — requires tracker events in emitted rows)
- [ ] `action` field (BUY/SELL/TP/VOID) populated (Phase 6+ — route logic)
- [ ] Parity score ≥ 65% (BLOCKED — main_crypto runner broken: pandas C ext not built in env)

---

### Phase 5 — Cross Detection & Pattern Matching

**Goal:** Implement cross detection and all patterns (sling, twin, F02, F03).

**Duration estimate:** 2 sessions

**Source:**
- Cross detection: `main_crypto/modules/cross.py` + `cycles/__init__.py` cross sections
- Sling: `main_crypto/modules/cycles/sling/` + sling sections of monolith
- Twin: `main_crypto/modules/cycles/twin1/`, `twin2/`
- F02/F03: sections within `modules/cycles/__init__.py`

**Cross Detection:**
```python
class CrossDetectionEngine:
    """Detects when price crosses MACD/Signal indicator levels."""

    def detect(self, ctx: ProcessingContext) -> CrossResult:
        bid = ctx.candle['bid']
        ask = ctx.candle['ask']
        macd_val = ctx.candle['macd']
        signal_val = ctx.candle['signal']

        # Replicate exact logic from main_crypto/modules/cross.py
        cross_up = bid > macd_val and ask > signal_val  # (simplified)
        cross_down = bid < macd_val and ask < signal_val

        return CrossResult(
            detected=cross_up or cross_down,
            direction="up" if cross_up else "down",
            cross_value=macd_val,
        )
```

**Pattern Matching (extracted from 4,238-line monolith):**

| Pattern | Source Lines (approx) | Description |
|---------|----------------------|-------------|
| Sling | ~500 lines across monolith | Rapid reversal — C1→C3 without C2 confirmation |
| Twin | ~400 lines | Two parallel tracks running simultaneously |
| F02 | ~300 lines | Formation pattern type 2 (specific price structure) |
| F03 | ~250 lines | Formation pattern type 3 (continuation pattern) |

**Checklist:**
- [x] Cross detection: `cross_pure()` stateless function produces identical events as main_crypto `cross()` (Session 8 — TestCrossDetectionParity PASS)
- [x] Cross detection: module-level state contamination resolved via `sys.modules.get("modules.cross")` (Session 8 — BUG-S8-5 fixed)
- [x] Sling validator: `qualify()`, `qualify_c6()`, `qualify_c2()`, `sling_type()` ported with correct `>=` semantics (Session 8 — BUG-S8-1/S8-2/S8-3 fixed)
- [x] TandemState corruption fix: `global_state.tandem.tandem = False` not `global_state.tandem = False` (Session 8 — BUG-S8-4 fixed)
- [ ] Cross detection: identical `crossdetect` True/False field populated in emitted rows (requires tracker wiring)
- [ ] Cross detection: identical `crossnum` counts in emitted rows (requires tracker wiring)
- [ ] Sling pattern: detected on same candles as main_crypto (end-to-end parity measurement)
- [x] Twin pattern: twin1_qualify() and twin2_qualify() exact ports — 24 unit tests all pass (Session 9)
- [ ] Twin pattern: end-to-end detected on same candles as main_crypto (requires tracker wiring)
- [x] F02/F03 stubs in place: `f02_f03_validator.py` with production OOP interface (Session 10)
- [ ] F02 pattern: end-to-end detected on same candles as main_crypto (Phase 6 — tracker loop)
- [ ] F03 pattern: end-to-end detected on same candles as main_crypto (Phase 6 — tracker loop)
- [x] `formula` field wired: twin at C3 1st cross, sling at C4 1st cross, F02/F03 stubs (Session 10)
- [ ] `formula` field populated at tracker-driven milestones (same as main_crypto — Phase 6)
- [ ] Parity score target: ≥ 75%

**Session 8 progress:** Cross detection logic verified correct; sling validator complete; core bugs (S8-1 to S8-5) fixed. Full suite now 134 passing / 10 failing (all pre-existing missing .npy data for non-aeth pairs). Tracker wiring remains for meaningful pattern parity measurement.

**Session 9 progress:** Twin pattern validators complete (twin1_qualify + twin2_qualify + TwinValidator class, all exact ports). 24 new TestTwinValidatorParity tests all pass. Full suite now 158 passing / 10 failing (same pre-existing). F02/F03 and tracker wiring deferred.

**Session 10 progress:** Formula wiring complete. `StatusProcessor.current_formula` set at C3 (twin detection via `_detect_formula_at_c3()`) and C4 (sling fallback). F02/F03 stub validators created. `refactor_runner.py` reads formula from status_processor. 14 new TestFormulaDetectionParity tests all pass. Full suite now 172 passing / 10 failing. KEY DISCOVERY: twin1/twin2 calls are commented out in main_crypto — formula in actual output comes from tracker loop, not status processor (L-032).

---

### Phase 6 — Route Logic (Magnetic & Capacity)

**Goal:** Implement the two route types that determine trade direction/targets.

**Duration estimate:** 1-2 sessions

**Source:** Magnetic/capacity sections of `modules/cycles/__init__.py` + `misc/C4Buy.py`

**Magnetic Route:**
```
Concept: Price is "attracted" to magnetic SR levels.
Trigger: Price within magnetic distance of a key SR level.
Output: MR dict containing:
  - magnetic_level: the target SR price
  - direction: "up" or "down"
  - strength: float (how magnetic)
  - distance_pips: float (current distance from level)
```

**Capacity Route:**
```
Concept: Route based on volume/capacity analysis.
Trigger: Specific volume conditions met at SR level.
Output: route="capacity" with capacity-specific data
```

**Checklist (Session 11 progress):**
- [x] `MR` field = MP+1 or "END" — `mr_field_value()` exact port of tableinfo() formula (Session 11)
- [x] `CapacityRouteEngine.create_track_data()` — exact port of `new_capC52mag()` (C4Buy.py lines 522-564) (Session 11)
- [x] `MagneticRouteEngine.determine_route()` — n1stC branch exact port of `magnetic_route()` (lines 608-631) (Session 11)
- [x] `current_mp` counter added to `StatusProcessor`, reset at cycle start (Session 11)
- [x] `MR` field wired through `refactor_runner.py` via `mr_field_value()` (Session 11)
- [x] `TestRouteParity` added to parity suite — 30 tests, all pass (Session 11)
- [ ] `route` field populated (almost always None in main_crypto — rare path, deferred Phase 8)
- [ ] `current_mp` counter incremented by tracker loop events (Phase 8)
- [ ] `magnetic_route()` branches beyond n1stC (2xn2ndC, 3n2nC, …) (Phase 8)
- [x] `RowBuilder` class — exact ports of HCLatest/tableinfo/tableinfoHC (Session 12)
- [x] `TrackerProcessor` rewritten — global singleton + list[dict] return (Session 12)
- [x] `CycleEngine.tracker_processor` activated (Session 12)
- [x] `refactor_runner.py` bridge: tracker rows → use; empty → cross-event fallback (Session 12)
- [x] `TestRowBuilder` — 35 tests added, all pass (Session 12)
- [x] Tracker-driven row emission with real tracks — MISC_CAP_BUY emits rows at sC crosses (Session 14)
- [x] `SRManager.breach()` called per-candle in refactor_runner.py — fixes frozen mainSR (Session 14)
- [x] `track.addCross()` called in `_run_c4_cap_buy` + `_run_cap_buy` — fixes isDone() never firing (Session 14)
- [ ] Parity score target: ≥ 85% (further row field alignment needed)
- [ ] `current_mp` counter incremented by tracker loop events (Phase 8 continuation)
- [ ] `magnetic_route()` branches beyond n1stC (2xn2ndC, 3n2nC, …) (Phase 8 continuation)
- [ ] Row field comparison: verify time/cross/MS-CBS-TP-PdL/formula match main_crypto output exactly

---

### Phase 7 — AQ Single Story

**Goal:** Implement VA counting, Xpip tracking, zone detection, and AC/AO logic.

**Duration estimate:** 2-3 sessions

**Source:** `main_crypto/modules/cycles/misc/aqsingle.py` (2,105 lines)

**Key Components:**

1. **VA Counters (Variable Accumulation)**
   ```python
   class VACounter:
       va0: int = 0  # Basic value action count
       va1: int = 0  # Enhanced (with zone context)
       va2: int = 0  # Full (with route context)

       def increment(self, zone: str, route: str) -> None: ...
       def reset(self) -> None: ...
       def should_trigger_ac(self) -> bool: ...
   ```

2. **Xpip Tracker**
   ```python
   class XpipTracker:
       value: float = 0.0

       def update(self, candle: dict, ctx: ProcessingContext) -> None: ...
       def reset(self) -> None: ...
   ```

3. **Zone Detection**
   ```python
   def detect_zone(timestamp_ms: int) -> Literal["PreZone", "PostZone"]:
       hour = datetime.utcfromtimestamp(timestamp_ms / 1000).hour
       if 17 <= hour or hour < 1:
           return "PreZone"   # Only eGVA triggers allowed
       return "PostZone"      # Normal processing
   ```

4. **AC Logic (Auto-Close)**
   - Triggers when VA thresholds exceeded
   - Generates AQ exit signals
   - Resets VA counters

5. **AO Logic (Auto-Open)**
   - Triggers when zone/pattern conditions met
   - Generates AQ entry signals

**Checklist:**
- [ ] VA0 counter matches main_crypto for same input sequence
- [ ] VA1 counter matches main_crypto for same input sequence
- [ ] VA2 counter matches main_crypto for same input sequence
- [ ] Xpip values match main_crypto at same candle indices
- [ ] Zone detection: PreZone/PostZone correctly classified for all test timestamps
- [ ] AC trigger conditions: identical to main_crypto
- [ ] AO trigger conditions: identical to main_crypto
- [ ] `AQSingleData` dict structure matches main_crypto format
- [ ] `EntryType`, `ExitType`, `TpPdLnum`, `TpPdLtime` fields populated correctly
- [ ] Add `TestAQSingleParity` to parity suite
- [ ] Parity score target: ≥ 93%

---

### Phase 8 — AQ Set Story & Full Integration

**Goal:** Complete AQ set story and verify 100% end-to-end parity.

**Duration estimate:** 2-3 sessions

**Components:**
1. **AQ Set Story (collection_engine.py)**
   - Aggregate all 6 AQ Single results
   - GTA computation across currency pairs
   - Multileg detection

2. **Full Integration**
   - Wire all engines through `TradingPipeline`
   - Remove all `ProcessingContext.current_result = None` stubs
   - Connect to WebSocket data source (replace static harness)
   - Connect to PostgreSQL output

3. **Performance Profiling**
   - Profile against main_crypto runtime
   - Target: refactor_crypto ≤ 110% of main_crypto latency

4. **Production Hardening**
   - Structured logging at all decision points
   - Metrics: candles/second, rows/minute, parity score
   - Health check endpoint
   - Graceful shutdown

**Checklist:**
- [ ] AQ set story output matches main_crypto for same 6-pair input
- [ ] Full pipeline parity score: ≥ 98% (allowing rounding differences only)
- [ ] All 48 parity tests pass
- [ ] Unit test coverage ≥ 80%
- [ ] Integration tests pass for all 6 pairs
- [ ] Performance: latency within 10% of main_crypto
- [ ] Structured logging operational
- [ ] Health check endpoint responds correctly
- [ ] Database handler verified

---

## 6. Component Function Mapping

### 6.1 base_indicator.py — MACD/Signal

| main_crypto function | Signature | refactor_crypto target | Status |
|----------------------|-----------|------------------------|--------|
| `writeRequiredProperties(data, stremData)` | `(list[dict], bool) → None` | `indicators/base_indicator.py::writeRequiredProperties(candles, stream_data)` | **COMPLETE** |
| `macd(data)` | `(list[dict]) → float` | `indicators/calculators/macd_calculator.py::compute_macd()` | **COMPLETE** |
| `signal(data)` | `(list[dict]) → float` | `indicators/calculators/signal_calculator.py::compute_signal()` | **COMPLETE** |
| `ema(data, period)` | `(list[dict], int) → float` | `indicators/calculators/ema_calculator.py::compute_ema()` | **COMPLETE** |
| `reset_indicator_state()` | `() → None` | `indicators/base_indicator.py::reset_indicator_state()` | **COMPLETE** |

### 6.2 secondary_indicators.py — PDH/PDL/MDH/MDL

| main_crypto function | Signature | refactor_crypto target | Status |
|----------------------|-----------|------------------------|--------|
| `setPDH(data, i)` | `(list, int) → None` | `indicators/secondary_indicators.py::set_pdh()` | Phase 2 |
| `setPDL(data, i)` | `(list, int) → None` | `indicators/secondary_indicators.py::set_pdl()` | Phase 2 |
| `setMDH(data, i)` | `(list, int) → None` | `indicators/secondary_indicators.py::set_mdh()` | Phase 2 |
| `setMDL(data, i)` | `(list, int) → None` | `indicators/secondary_indicators.py::set_mdl()` | Phase 2 |

### 6.3 types.py — SRManager

| main_crypto function | Signature | refactor_crypto target | Status |
|----------------------|-----------|------------------------|--------|
| `SRManager.__init__(sr_levels, data)` | `(list, list) → None` | `types_setup/managers/sr_manager.py::SRManager.__init__()` | Phase 3 |
| `SRManager.setlines(sr_levels, data)` | `(list, list) → None` | `types_setup/managers/sr_manager.py::SRManager.setlines()` | Phase 3 |
| `SRManager.get_level(price)` | `(float) → int` | `types_setup/managers/sr_manager.py::SRManager.get_level()` | Phase 3 |

### 6.4 cycles/__init__.py — C1-C6 State Machine (selected functions)

| main_crypto function | Lines (approx) | refactor_crypto target | Phase |
|----------------------|----------------|------------------------|-------|
| `runMain(candle, data, sr, ...)` | 1–200 | `core/engine/cycle_engine.py::run_main()` | 4 |
| `perMinute(candle, data)` | 200–400 | `core/engine/cycle_engine.py::per_minute()` | 4 |
| `process(candle, data)` | 400–600 | `core/engine/cycle_engine.py::process()` | 4 |
| `handle_c1(...)` | 600–800 | `cycles/processors/status_processor.py::handle_c1()` | 4 |
| `handle_c2(...)` | 800–1000 | `cycles/processors/status_processor.py::handle_c2()` | 4 |
| `handle_c3(...)` | 1000–1400 | `cycles/processors/status_processor.py::handle_c3()` | 4 |
| `handle_c4(...)` | 1400–2000 | `cycles/processors/status_processor.py::handle_c4()` | 4 |
| `handle_c5(...)` | 2000–2500 | `cycles/processors/status_processor.py::handle_c5()` | 4 |
| `handle_c6(...)` | 2500–2800 | `cycles/processors/status_processor.py::handle_c6()` | 4 |
| `detect_sling(...)` | 2800–3100 | `cycles/strategies/misc_strategies.py::detect_sling()` | 5 |
| `detect_twin(...)` | 3100–3400 | `cycles/strategies/misc_strategies.py::detect_twin()` | 5 |
| `magnetic_route(...)` | 3400–3700 | `cycles/strategies/magnetic_strategies.py::compute_route()` | 6 |
| `capacity_route(...)` | 3700–4000 | `cycles/strategies/capacity_strategies.py::compute_route()` | 6 |
| `detect_bbb(...)` | 4000–4238 | `cycles/validators/bbb_validator.py::validate()` | 6 |

### 6.5 aqsingle.py — AQ Logic (selected functions)

| main_crypto function | Lines (approx) | refactor_crypto target | Phase |
|----------------------|----------------|------------------------|-------|
| `process_single(data)` | 1–200 | `aq/engines/single_engine.py::process()` | 7 |
| `update_va_counters(data)` | 200–500 | `aq/services/variable_service.py::update_counters()` | 7 |
| `compute_xpip(data)` | 500–700 | `aq/processors/tracker_processor.py::compute_xpip()` | 7 |
| `detect_zone(timestamp)` | 700–900 | `aq/services/variable_service.py::detect_zone()` | 7 |
| `handle_ac(data)` | 900–1400 | `aq/processors/ac_processor.py::process()` | 7 |
| `handle_ao(data)` | 1400–1900 | `aq/processors/ao_processor.py::process()` | 7 |
| `process_collection(data)` | 1900–2105 | `aq/engines/collection_engine.py::process()` | 8 |

---

## 7. State Management Strategy

### 7.1 Replacing Module-Level Globals

The most dangerous aspect of main_crypto is its module-level state. The refactoring strategy:

```python
# BEFORE (main_crypto — module-level globals)
# modules/cycles/__init__.py
Transferdata_tablereal = []
allTrackData = []
crossdetect = False
cross_val = 0.0
countC = 0
# ... 25 more

# AFTER (refactor_crypto — explicit state in dataclasses)
@dataclass
class CycleState:
    output_rows: list[dict] = field(default_factory=list)
    all_track_data: list = field(default_factory=list)
    cross_detected: bool = False
    cross_value: float = 0.0
    cycle_count: int = 0
    # ... all 25+ fields

@dataclass
class ProcessingContext:
    pair: str
    candle: dict
    all_candles: list[dict]
    candle_index: int
    ema_state: EMAState
    sr_manager: SRManager
    cycle_state: CycleState
    order_state: OrderState
```

### 7.2 State Reset Protocol

For the parallel harness (running multiple pairs), state must be cleanly reset between pairs.

```python
def create_fresh_context(pair: str, candles: list[dict]) -> ProcessingContext:
    """Create a new, clean ProcessingContext for a pair run. No shared state."""
    return ProcessingContext(
        pair=pair,
        candle=candles[0],
        all_candles=candles,
        candle_index=0,
        ema_state=EMAState(),           # fresh EMA state
        sr_manager=SRManager(pair),     # fresh SR manager
        cycle_state=CycleState(),       # fresh cycle state (all globals reset)
        order_state=OrderState(),       # fresh order state
    )
```

### 7.3 Thread Safety

When running 6 pairs in parallel (production mode):

```python
# Each pair gets its own ProcessingContext — no shared state
# Thread-safe by design: no global variables

async def run_all_pairs(candles_by_pair: dict) -> dict:
    tasks = [
        asyncio.create_task(run_pair(pair, candles))
        for pair, candles in candles_by_pair.items()
    ]
    results = await asyncio.gather(*tasks)
    return dict(zip(candles_by_pair.keys(), results))
```

---

## 8. Testing Strategy & Parity Verification

### 8.1 Test Pyramid

```
                    ┌─────────────────┐
                    │   E2E Tests     │  ← Full pipeline, live-like data
                    │   (few, slow)   │
                ┌───┴─────────────────┴───┐
                │   Integration Tests     │  ← Multi-component, real data
                │   (moderate, medium)    │
            ┌───┴─────────────────────────┴───┐
            │         Unit Tests              │  ← Per-function, fast
            │   (many, fast, 80%+ coverage)   │
        ┌───┴─────────────────────────────────┴───┐
        │         Parity Tests (unique to this project)  │
        │  Run both implementations on same input        │
        │  Assert identical outputs within tolerance     │
        └─────────────────────────────────────────────────┘
```

### 8.2 Parity Test Pattern (The Gold Standard)

```python
@pytest.mark.parametrize("pair", ALL_PAIRS)
def test_component_parity(self, pair: str) -> None:
    """
    Feed SAME input through main_crypto AND refactor_crypto.
    Assert outputs match within tolerance.

    This is the SINGLE SOURCE OF TRUTH for behavioral equivalence.
    """
    # Load shared data (same .npy, same 60 candles)
    candles = load_march_ohlc(pair)[:60]

    # Run main_crypto
    main_result = run_main_crypto_component(candles)

    # Run refactor_crypto
    refactor_result = run_refactor_component(candles)

    # Assert equivalence
    assert_numeric_close(main_result['macd'], refactor_result['macd'], abs_tol=0.01)
    assert main_result['formula'] == refactor_result['formula']
    assert main_result['route'] == refactor_result['route']
```

### 8.3 Unit Test Pattern

```python
class TestCycleProcessor:
    """Unit tests for cycle_processor.py — no main_crypto dependency."""

    def test_c1_triggers_on_valid_cross(self):
        """C1 state transitions when cross is detected."""
        ctx = make_test_context(cycle_state=CycleState(current_cycle="C1"))
        ctx.candle['crossdetect'] = True
        ctx.candle['cross_val'] = 0.5

        result = CycleProcessor().process(ctx)

        assert result['new_cycle'] == "C2"
        assert len(ctx.cycle_state.all_track_data) == 1

    def test_c1_does_not_trigger_without_cross(self):
        """C1 stays in C1 when no cross detected."""
        ctx = make_test_context(cycle_state=CycleState(current_cycle="C1"))
        ctx.candle['crossdetect'] = False

        result = CycleProcessor().process(ctx)

        assert result.get('new_cycle') is None
```

### 8.4 Coverage Requirements

| Component | Unit Test Coverage | Parity Test | Integration Test |
|-----------|-------------------|-------------|-----------------|
| base_indicator | ≥ 90% | ✓ COMPLETE | ✓ COMPLETE |
| secondary_indicators | ≥ 85% | Phase 2 | Phase 2 |
| sr_manager | ≥ 85% | Phase 3 | Phase 3 |
| cycle_processor | ≥ 80% | Phase 4 | Phase 4 |
| cross_engine | ≥ 85% | Phase 5 | Phase 5 |
| pattern matching | ≥ 80% | Phase 5 | Phase 5 |
| route logic | ≥ 80% | Phase 6 | Phase 6 |
| aq_single | ≥ 80% | Phase 7 | Phase 7 |
| full pipeline | ≥ 75% | Phase 8 | Phase 8 |

---

## 9. Code Quality & Best Practices

### 9.1 Type Annotations (Mandatory)

ALL functions in refactor_crypto must have complete type annotations:

```python
from typing import Literal
from dataclasses import dataclass

def compute_macd(
    candles: list[dict],
    ema_state: EMAState,
    *,
    stream_data: bool = True,
) -> tuple[float | None, EMAState]:
    """
    Compute MACD for the latest candle.

    Args:
        candles: List of OHLC candle dicts (need 'c' close price)
        ema_state: Current EMA state (ema12, ema26, initialized)
        stream_data: If True, use streaming EMA algorithm

    Returns:
        (macd_value, updated_ema_state) — macd_value is None until enough data
    """
    ...
```

### 9.2 Immutability

Follow immutable data patterns — never mutate candle dicts in-place:

```python
# WRONG (mutates input):
def add_macd_to_candle(candle: dict, macd: float) -> None:
    candle['macd'] = macd  # Mutation!

# CORRECT (creates new):
def add_macd_to_candle(candle: dict, macd: float) -> dict:
    return {**candle, 'macd': macd}  # New dict
```

*Exception:* The parallel-run harness mutates candle dicts to match main_crypto behavior
(which also mutates). This is a deliberate parity decision, documented in the harness.

### 9.3 Error Handling

```python
class CycleProcessingError(Exception):
    """Raised when cycle processing encounters an unrecoverable error."""
    def __init__(self, pair: str, candle_index: int, cycle: str, msg: str):
        super().__init__(f"[{pair}] candle {candle_index} cycle {cycle}: {msg}")
        self.pair = pair
        self.candle_index = candle_index
        self.cycle = cycle

# Usage:
try:
    result = cycle_engine.process(ctx)
except CycleProcessingError as e:
    logger.error("Cycle processing failed", extra={
        "pair": e.pair, "candle": e.candle_index, "cycle": e.cycle
    })
    # In production: gracefully skip candle, increment error counter, continue
    raise
```

### 9.4 Structured Logging

```python
import logging
import json

logger = logging.getLogger(__name__)

def process_cycle(ctx: ProcessingContext) -> dict:
    logger.debug("Processing cycle", extra={
        "pair": ctx.pair,
        "candle_index": ctx.candle_index,
        "current_cycle": ctx.cycle_state.current_cycle,
        "cross_detected": ctx.candle.get("crossdetect"),
        "macd": ctx.candle.get("macd"),
    })
    ...
    logger.info("Cycle transition", extra={
        "pair": ctx.pair,
        "from_cycle": ctx.cycle_state.current_cycle,
        "to_cycle": new_cycle,
        "trigger": trigger_type,
    })
```

### 9.5 File Organization Guidelines

- One class or closely related functions per file
- Max 400 lines per file (target), 800 absolute max
- Group by domain concept, not by layer:
  ```
  cycles/processors/c1_processor.py      ← one cycle per file is acceptable
  cycles/processors/c2_processor.py
  cycles/processors/c3_processor.py
  ```
- All `__init__.py` files are empty (no re-exports that create circular imports)

### 9.6 Configuration

Never hardcode trading parameters. Use `config/trading.yaml`:

```yaml
# config/trading.yaml
indicators:
  ema_fast_period: 12
  ema_slow_period: 26
  signal_period: 9
  macd_warmup_candles: 35

cycles:
  c1_cross_threshold: 0.0
  c3_entry_min_signal: 0.1
  c4_max_position_candles: 100

sr_levels:
  eth_levels_count: 95
  eth_min_price: 1495.0
  eth_max_price: 5012.0
  btc_levels_count: 30
  btc_min_price: 40000.0
  btc_spacing: 1500.0
```

---

## 10. Deployment & Rollout Strategy

### 10.1 Shadow Mode (Recommended Pre-Production Approach)

Run both `main_crypto` and `refactor_crypto` simultaneously in production for the same data:

```
WebSocket Feed
     │
     ├──────────────────────────────────────┐
     │                                      │
     ▼                                      ▼
main_crypto                          refactor_crypto
(active, writes to DB)              (shadow, writes to comparison log)
     │                                      │
     └──────────┬───────────────────────────┘
                │
                ▼
         Parity Monitor
         (alerts if output diverges > threshold)
```

### 10.2 Cutover Plan

```
Week 1: Shadow mode — 6 pairs, all candles
  → Monitor parity score daily (target ≥ 98%)
  → Alert on any divergence > 1%

Week 2: Shadow mode with manual review
  → Review ALL cases where outputs differ
  → Fix any bugs found in refactor_crypto

Week 3: Canary — 1 pair (aeth) routed to refactor_crypto
  → Monitor trading outcomes vs main_crypto baseline
  → Verify DB writes are identical

Week 4+: Gradual rollout
  → Add 1 pair per day if parity holds
  → Full cutover after all 6 pairs validated
```

### 10.3 Rollback Plan

At any phase, if parity drops below threshold:
1. Switch refactor_crypto to shadow mode immediately
2. Investigate divergence using diff_engine.py report
3. Fix root cause in refactor_crypto
4. Re-verify parity before re-enabling

---

## 11. Risk Register

| Risk | Likelihood | Impact | Mitigation |
|------|-----------|--------|-----------|
| Hidden global state dependency missed during extraction | HIGH | HIGH | Parity tests catch this — run after every component |
| main_crypto behavior is undocumented / emergent | HIGH | MEDIUM | Side-by-side execution is the specification |
| EMA numerical drift (floating point order of ops) | MEDIUM | LOW | Absolute tolerance 0.01 in parity tests |
| C4 cycle (81KB) has subtle timing dependencies | HIGH | HIGH | Dedicated Phase 4 sprint, 100+ test cases for C4 |
| AQ logic has timestamp zone sensitivity | MEDIUM | HIGH | Use fixed timestamps in tests, parameterize zone |
| SR level set differs (env-loaded vs hardcoded) | LOW | HIGH | Verify all 95 ETH + 30 BTC levels explicitly in Phase 3 |
| Tandem cycle logic is undocumented | HIGH | MEDIUM | Read both tandem files + pair-run validation |
| Parity test false positive (wrong tolerance) | LOW | HIGH | Keep ABS_TOL=0.01, REL_TOL=0.001 — do not loosen |

---

## 12. Acceptance Criteria

### Phase-Level Gates (must pass before advancing)

| Gate | Criterion | Test |
|------|-----------|------|
| Phase 0 → Phase 1 | Parallel harness runs all 6 pairs | `run_comparison.sh` exits 0 |
| Phase 1 → Phase 2 | All 5 capabilities importable | `TestRefactorCapabilities` 12/12 |
| Phase 2 → Phase 3 | Indicator parity on 60-candle dataset | `TestIndicatorParity` 6/6 |
| Phase 3 → Phase 4 | SR levels match for ETH + BTC prices | `TestSRParity` |
| Phase 4 → Phase 5 | Parity score ≥ 65% on first 50 rows | `diff_engine.py` |
| Phase 5 → Phase 6 | Parity score ≥ 75% on first 50 rows | `diff_engine.py` |
| Phase 6 → Phase 7 | Parity score ≥ 85% on first 50 rows | `diff_engine.py` |
| Phase 7 → Phase 8 | Parity score ≥ 93% on first 100 rows | `diff_engine.py` |
| Phase 8 → Production | Parity score ≥ 98% on full dataset | `diff_engine.py` |

### Final Acceptance Criteria

- [ ] All 48 original parity tests pass
- [ ] ≥ 200 unit tests, ≥ 80% coverage across all modules
- [ ] Full end-to-end run for all 6 pairs completes without error
- [ ] Parity score ≥ 98% for all 6 pairs on full march dataset
- [ ] Performance: latency ≤ 110% of main_crypto
- [ ] No module-level global state in any refactor_crypto module
- [ ] All functions have type annotations
- [ ] Structured logging at all decision points
- [ ] `docs/ECC/PROGRESS.md` updated with final session entry

---

*Document last updated: 2026-04-12 — Session 3*  
*Next update due: Next session start*
