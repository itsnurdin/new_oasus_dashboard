# Code & Architecture Comparison

**Date:** 2026-06-09  
**Scope:** `reference_main_crypto` vs `main_crypto` (refactor_crypto) vs `new_main_aqsingle`

---

## Quick Summary

| Dimension | reference_main_crypto | main_crypto (refactor_crypto) | new_main_aqsingle |
|-----------|----------------------|-------------------------------|-------------------|
| **Status** | Production (SOURCE OF TRUTH) | In-progress refactor (Phase 4/8) | Empty placeholder |
| **Python files** | 164 | 100 | 0 |
| **Total lines** | ~64,322 | ~28,707 | 0 |
| **Architecture** | Monolithic, synchronous, multi-process | Modular, async, clean architecture | — |
| **Entry points** | main1.py–main4.py | run.py (async) | — |
| **Largest file** | aq_service.py (5,733L) | tracker_processor.py (4,226L) | — |
| **Test coverage** | None | 168 parity test functions | — |
| **Runnable** | Yes (production) | No (stubs, Phase 4/8) | No (no files) |
| **Output parity** | Reference | Phase 4/8 partial | N/A |

---

## 1. reference_main_crypto — The Production System

### 1.1 Directory Structure

```
reference_main_crypto/
├── main1.py             # WebSocket / data ingestion (455L)
├── main2.py             # Database ops / global vars (355L)
├── main3.py             # Worker process management (116L)
├── main4.py             # Orchestration layer (123L)
├── modules/
│   ├── types.py         # Global type defs + SRManager (805L)
│   ├── Indicators/      # MACD, Signal, cross, types
│   ├── cycles/          # CORE TRADING ENGINE
│   │   ├── __init__.py  # THE MONOLITH: C1–C6, cross, tracks, patterns (4,247L)
│   │   ├── hardcode/    # Hard-coded constants & level tables
│   │   ├── misc/
│   │   │   ├── aqsingle.py      # AQ MONOLITH: VA0/VA1/VA2, Xpip, zones (2,105L)
│   │   │   ├── aq_service.py    # AQ service interface (5,733L)
│   │   │   ├── C4Buy.py         # C4 cycle buy logic (1,062L)
│   │   │   ├── C3Buy.py         # C3 buy logic
│   │   │   ├── datacollect.py   # Data collection (726L)
│   │   │   └── variables.py     # State variables (716L)
│   │   ├── core/        # Partially-extracted sub-modules (NOT used in prod)
│   │   │   ├── config/  # Config helpers
│   │   │   ├── crossing/ # Cross detection helpers
│   │   │   ├── data/    # Data models
│   │   │   ├── main/    # Main loop helpers
│   │   │   ├── patterns/ # Pattern detection (f03.py=610L)
│   │   │   ├── trackers/ # Tracker helpers
│   │   │   └── utils/   # Utilities
│   │   ├── sling/       # Sling pattern module
│   │   ├── twin1/       # Twin pattern module
│   │   └── twin2/       # Twin pattern module
│   └── singgles/        # AQ singles service
│       ├── core/
│       ├── services/    # aq_service.py (5,733L), data_processing.py (3,439L)
│       │   └── zone_handlers/ # Zone-specific handlers
│       └── utils/
├── aq_system/           # Spark-based AQ batch processing
├── aq_system_2/         # Flink prototype (NOT production)
├── dataaq/              # AQ process tasks (2,361L)
├── datastatic/          # 28 NPY files — pre-loaded SR levels
├── data/                # Historical data
└── visualization/       # Visualization tools
```

### 1.2 Architecture: Synchronous Monolith + Multi-Process

```
┌──────────────┐   ┌──────────────┐   ┌──────────────┐   ┌──────────────┐
│   main1.py   │   │   main2.py   │   │   main3.py   │   │   main4.py   │
│  WebSocket   │   │  DB / Vars   │   │   Workers    │   │ Orchestration│
│  Data Ingest │   │  Global State│   │   Pool Mgmt  │   │  Coordinator │
└──────┬───────┘   └──────┬───────┘   └──────┬───────┘   └──────┬───────┘
       │                  │                  │                  │
       └──────────────────┴──────────────────┴──────────────────┘
                                    │
                     ┌──────────────▼──────────────┐
                     │  modules/cycles/__init__.py  │
                     │   perMinute() — 4,247 lines  │
                     │                              │
                     │  Global: Transferdata_tablereal│
                     │  State: TSP_MANAGER (global)  │
                     │  Cycles: C1→C2→C3→C4→C5→C6   │
                     │  Cross detection inline       │
                     │  Track management inline      │
                     │  All 6 pairs × all patterns   │
                     └──────────────┬───────────────┘
                                    │
                     ┌──────────────▼──────────────┐
                     │  modules/cycles/misc/aqsingle│
                     │     perMinute2() 2,105L       │
                     │  VA0/VA1/VA2, Xpip, AC/AO    │
                     └─────────────────────────────┘
```

**Execution model:**
- Synchronous per-candle loop (`perMinute()` called once per HLOC tick)
- Global mutable state: `Transferdata_tablereal` list, `TSP_MANAGER` singleton
- Multi-process: main1–main4 run as separate OS processes, communicate via shared state/DB
- No dependency injection — all state is global module-level variables
- No unit tests — validation is purely by pipeline output parity

### 1.3 Core Business Logic Files

| File | Lines | Responsibility |
|------|-------|----------------|
| `modules/cycles/__init__.py` | 4,247 | C1–C6 state machine, cross detection, track lifecycle, all 6 patterns (sling/twin/F02/F03/mag/cap) |
| `modules/cycles/misc/aqsingle.py` | 2,105 | VA0/VA1/VA2 counters, Xpip, zone detection, AC/AO logic, route types |
| `modules/cycles/misc/aq_service.py` | 5,733 | AQ service interface and full implementation |
| `modules/cycles/misc/C4Buy.py` | 1,062 | C4 cycle buy logic (part-extracted from monolith) |
| `modules/cycles/misc/variables.py` | 716 | Per-pair state variables (replicated × 6) |
| `modules/types.py` | 805 | Tracker/Track classes, SRManager, type enums |
| `modules/Indicators/` | ~338 | MACD, Signal, PDL/MDL calculation |

### 1.4 Data Model (Legacy)

```python
# Global output accumulator — a flat list
Transferdata_tablereal = []   # populated in perMinute()

# Global state manager — one instance, holds all 6 pairs
TSP_MANAGER = None   # TSPManager type

# Per-pair state (inline dict/variables, not classes)
# e.g. variables.py: currenttrack_{pair}, cycle_{pair}, MR_{pair}, ...
```

---

## 2. main_crypto (refactor_crypto) — The Clean Architecture Rewrite

### 2.1 Directory Structure

```
main_crypto/   (= oasus_dev/main_crypto = refactor_crypto)
├── run.py                      # Async entry point (~75L)
├── application/                # App bootstrap & DI
├── config/                     # YAML-driven config (676L)
├── core/
│   ├── engine/
│   │   ├── cycle_engine.py     # Orchestrates all 6 pairs (1,152L)
│   │   └── processing_context.py # Per-candle context (612L)
│   └── ...
├── cycles/
│   ├── __init__.py             # Lazy-import facade (38L)
│   ├── hardcode/
│   │   └── hc.py               # Constants (410L)
│   ├── models/                 # Pydantic/dataclass models
│   ├── processors/
│   │   ├── tracker_processor.py  # MAIN LOGIC (4,226L) — ported from __init__.py
│   │   ├── status_processor.py   # Status machine (1,959L)
│   │   └── row_builder.py        # Output row construction (471L)
│   ├── state/
│   │   ├── global_state.py     # Refactored global state (700L)
│   │   └── cycle_state.py      # Per-cycle state object (429L)
│   ├── strategies/
│   │   ├── __init__.py         # Strategy selection (342L)
│   │   ├── route_engine.py     # Magnetic/capacity route logic (1,001L)
│   │   └── capacity_strategies.py # Capacity-specific logic (262L)
│   └── validators/
│       └── cycle_validator.py  # Input/output validation (270L)
├── indicators/
│   ├── base_indicator.py       # MACD/Signal (338L)
│   ├── cross.py                # Cross detection (507L)
│   ├── secondary_indicators.py # PDL/MDL/PDH/MDH (various)
│   └── calculators/            # Calculation helpers
├── aq/
│   ├── engines/
│   │   └── aq_single_engine.py # Thin shim → delegates to external (STUB)
│   ├── orders/
│   │   ├── c4buy.py            # C4 buy logic (533L)
│   │   ├── actions.py          # Order actions
│   │   └── factory.py          # Order factory
│   ├── processors/
│   │   └── va_processor.py     # Zone detection only, VA counting STUB (68L)
│   └── state/
│       └── aq_single_state.py  # AQ state object
├── trading/
│   ├── models/                 # Trade models
│   └── tracking/
│       ├── tracker_manager.py  # Tracker lifecycle (388L)
│       └── track_processor.py  # Track processing (252L)
├── types_setup/                # Replaced monolithic types.py
│   ├── __init__.py             # (309L)
│   ├── enums/
│   │   └── track_enums.py      # Type enums (367L)
│   ├── managers/
│   │   └── sr_manager.py       # SRManager (extracted from types.py)
│   ├── models/
│   │   └── state_models.py     # State dataclasses (339L)
│   └── how_to_use.py           # Documentation (416L)
├── utils/
│   ├── helpers.py              # Utility functions (615L)
│   └── formatters.py           # Output formatters (475L)
├── datastatic/                 # 24 NPY files
└── tests/
    ├── test_parallel_parity.py # 168 parity tests (3,279L)
    ├── test_aq_single_engine.py # AQ engine tests
    └── harness/
        ├── main_crypto_runner.py # Reference runner (555L)
        ├── refactor_runner.py    # Refactor runner (726L)
        ├── diff_engine.py        # Field-by-field diff (380L)
        └── db_compare.py         # DB comparison (393L)
```

### 2.2 Architecture: Async Modular Clean Architecture

```
                        run.py (asyncio.run)
                              │
                    TradingSystemApp.initialize()
                              │
                    ┌─────────▼─────────┐
                    │   CycleEngine     │  core/engine/cycle_engine.py
                    │  (6 pairs async)  │
                    └─────────┬─────────┘
                              │  per candle
               ┌──────────────▼──────────────┐
               │     ProcessingContext        │  (per-candle, per-pair)
               └──────────────┬──────────────┘
                              │
              ┌───────────────┼───────────────┐
              │               │               │
    ┌─────────▼──────┐ ┌──────▼──────┐ ┌─────▼──────────┐
    │TrackerProcessor│ │StatusProcess│ │  RouteEngine   │
    │  (4,226L)      │ │  (1,959L)   │ │  (1,001L)      │
    │  Track C1→C6   │ │  State mach │ │  Mag/Cap routes│
    └────────────────┘ └─────────────┘ └────────────────┘
                              │
                    ┌─────────▼─────────┐
                    │    AQEngine       │  aq/engines/aq_single_engine.py
                    │    (STUB → ext)   │  delegates to external package
                    └───────────────────┘
```

**Execution model:**
- `asyncio.run()` top-level; all pair processing is `async def`
- Dependency injection via `TradingSystemApp` / `ProcessingContext`
- No global mutable state: state is passed through context objects
- YAML configuration replaces hardcoded values
- Explicit type annotations throughout (dataclasses, Pydantic-ready)
- Feature flags control partially-ported logic: `_STP_ROUTE_EXIT_ENABLED`, `_MAGROUTE_MP_PROGRESSION_ENABLED`

### 2.3 Execution Model Comparison

| Aspect | reference_main_crypto | main_crypto (refactor_crypto) |
|--------|----------------------|-------------------------------|
| Entry | `python main1.py` | `python run.py` |
| Async | No | Yes (`asyncio`) |
| State scope | Global module variables | Injected context objects |
| Config | Hardcoded constants | YAML files |
| Error handling | Ad-hoc print/continue | Exception hierarchy |
| Multi-process | 4 separate processes (main1–4) | Single async process |
| Output | `Transferdata_tablereal` global list | `RowBuilder` returns typed rows |
| Types | Implicit dicts/tuples | Typed dataclasses |
| Tests | Zero | 168 parity test functions |

### 2.4 File-by-File Refactoring Map

| reference_main_crypto File | refactor_crypto Equivalent | Status |
|---------------------------|---------------------------|--------|
| `main1.py` (455L) | `run.py` + `application/` | Partial |
| `main2.py` (355L) | `core/engine/` | Partial |
| `main3.py` (116L) | async tasks in `core/engine/` | Partial |
| `main4.py` (123L) | `application/TradingSystemApp` | Partial |
| `modules/types.py` (805L) | `types_setup/` (2,805L total) | **Complete** — expanded |
| `modules/Indicators/` | `indicators/` | **Complete** — parity verified |
| `modules/cycles/__init__.py` (4,247L) | `cycles/processors/tracker_processor.py` (4,226L) | **Phase 4 partial** |
| `modules/cycles/misc/variables.py` (716L) | `cycles/state/global_state.py` (700L) + `cycle_state.py` (429L) | Partial |
| `modules/cycles/misc/datacollect.py` (726L) | `cycles/processors/row_builder.py` (471L) | Partial |
| `modules/cycles/misc/aqsingle.py` (2,105L) | `aq/processors/va_processor.py` (68L) | **Stub** — zone detect only |
| `modules/cycles/misc/aq_service.py` (5,733L) | `aq/engines/aq_single_engine.py` | **Stub** — delegates external |
| `modules/cycles/misc/C4Buy.py` (1,062L) | `aq/orders/c4buy.py` (533L) | Partial |
| `modules/cycles/hardcode/` | `cycles/hardcode/hc.py` (410L) | Partial |
| `modules/cycles/sling/`, `twin1/`, `twin2/` | Inside `tracker_processor.py` | Embedded, Phase 5 pending |
| `modules/singgles/` | `aq/` | **Stub** |
| `aq_system/` | External `aq_flink_system` | Different system |

### 2.5 Porting Completion by Subsystem

| Subsystem | Completion | Notes |
|-----------|------------|-------|
| **MACD/Signal indicators** | ✅ 100% | Phase 2 complete, parity verified |
| **PDL/MDL/PDH/MDH** | ✅ 100% | Phase 2 complete, parity verified |
| **SR Manager (96 ETH + 30 BTC levels)** | ✅ 100% | Phase 3 complete, parity verified |
| **Type system** | ✅ 100% | Expanded and typed |
| **Cross detection (C1–C6 wiring)** | ✅ ~70% | Phase 4 — cross wired, status machine partial |
| **C1–C6 state machine** | ⚠️ ~50% | Phase 4 partial — core logic in tracker_processor |
| **Route engine (mag/cap)** | ⚠️ ~30% | route_engine.py exists, FIX-5 pending |
| **Sling/Twin/F02/F03 patterns** | ❌ ~10% | Phase 5 pending |
| **AQ Single (VA0/VA1/VA2, Xpip)** | ❌ ~5% | Phase 7 pending — only zone detect ported |
| **AQ Set Story** | ❌ 0% | Phase 8 pending |
| **AC/AO logic** | ❌ 0% | Phase 7 pending |

### 2.6 Feature Flags (Phase-Gate Mechanism)

```python
# tracker_processor.py — controls partially-ported routes
_STP_ROUTE_EXIT_ENABLED: bool = True
_MAGROUTE_MP_PROGRESSION_ENABLED: bool = True
```

These flags allow the refactor to produce output even while deep logic is still being ported. When `False`, the code falls back to simpler paths that mirror what is testable at the current phase.

### 2.7 Test Infrastructure

The refactor has a fully-built parity test harness — which the reference system lacks:

```
tests/
├── test_parallel_parity.py   # 168 test functions
│                             # TestRefactorCapabilities: 12 tests
│                             # TestIndicatorParity: 6 tests
│                             # TestSecondaryIndicatorParity: 24 tests
│                             # TestSRParity: 25 tests
│                             # TestCycleParity: 22 pass / 7 skip
│
└── harness/
    ├── main_crypto_runner.py # Runs reference pipeline, saves JSON snapshot
    ├── refactor_runner.py    # Runs refactor pipeline, saves JSON snapshot
    └── diff_engine.py        # Field-by-field comparison: MACD, Signal, SR levels, cycle outputs
```

**Test run command:**
```bash
cd oasus_dev/
pytest main_crypto/tests/test_parallel_parity.py -v
# As of Phase 4: 89 pass + 6 informational, 7 skip
```

---

## 3. new_main_aqsingle — Empty Placeholder

| Property | Value |
|----------|-------|
| Path | `oasus_dev/new_main_aqsingle/` |
| Files | **0** |
| Bytes | **0** |
| Created | 2026-05-23 |
| Status | Directory placeholder, not yet started |

**vs reference_main_crypto:** Nothing to compare. The `new_main_aqsingle` directory was created as a future home for a rewrite of `modules/cycles/misc/aqsingle.py` (2,105L) but no work has begun. 

**Expected future scope** (when work begins):
- VA0, VA1, VA2 counter logic
- Xpip tracking
- Zone detection (PreZone/PostZone)
- AC (Auto-Close) and AO (Auto-Open) logic
- Route type classification (capacity, magnetic, F02, F03)

---

## 4. Side-by-Side: reference_main_crypto vs main_crypto (refactor_crypto)

### 4.1 Code Volume Comparison

| Component | reference_main_crypto | main_crypto (refactor) | Delta |
|-----------|----------------------|------------------------|-------|
| Total Python files | 164 | 100 | −64 files |
| Total lines | ~64,322 | ~28,707 | −55% |
| Largest single file | 5,733L (aq_service.py) | 4,226L (tracker_processor.py) | −26% |
| Monolith concentration | 2 files = 15,000L | 2 files = 6,185L | −59% |
| Test files | 0 | 8 | +8 |
| Test lines | 0 | ~5,200L | +5,200L |

Note: line count reduction reflects clean extraction + stub-over-detail pattern. The refactor is not complete — ~50–60% of business logic still remains as stubs.

### 4.2 Module Naming Comparison

| Concept | reference_main_crypto | main_crypto (refactor_crypto) |
|---------|----------------------|-------------------------------|
| Core cycle logic | `modules/cycles/__init__.py` | `cycles/processors/tracker_processor.py` |
| AQ single | `modules/cycles/misc/aqsingle.py` | `aq/processors/va_processor.py` (stub) |
| AQ service | `modules/cycles/misc/aq_service.py` | `aq/engines/aq_single_engine.py` (stub) |
| C4 buy | `modules/cycles/misc/C4Buy.py` | `aq/orders/c4buy.py` |
| Type system | `modules/types.py` | `types_setup/` (multi-file) |
| SR manager | Inside `modules/types.py` | `types_setup/managers/sr_manager.py` |
| Indicators | `modules/Indicators/` | `indicators/` |
| Cross detection | Inside `modules/cycles/__init__.py` | `indicators/cross.py` |
| Data collection | `modules/cycles/misc/datacollect.py` | `cycles/processors/row_builder.py` |
| State variables | `modules/cycles/misc/variables.py` | `cycles/state/global_state.py` |
| Route logic | Embedded in `__init__.py` | `cycles/strategies/route_engine.py` |
| Hardcoded constants | `modules/cycles/hardcode/` | `cycles/hardcode/hc.py` |

### 4.3 Execution Flow Comparison

**reference_main_crypto (synchronous):**
```python
# main1.py
ws_data → perMinute(hloc_data, pair)
             └─► modules/cycles/__init__.py:perMinute()
                   ├─ cross detection (inline)
                   ├─ C1→C2→C3→C4→C5→C6 state machine (inline)
                   ├─ track management (inline)
                   ├─ route calculation (inline)
                   └─► Transferdata_tablereal.append(row)
                         └─► aqsingle.perMinute2() → VA/Xpip logic
```

**main_crypto / refactor_crypto (async):**
```python
# run.py
asyncio.run(main_async())
  └─► TradingSystemApp.initialize()
        └─► CycleEngine (6 pairs)
              └─► ProcessingContext (per candle, per pair)
                    ├─► TrackerProcessor.process()     # tracker_processor.py
                    ├─► StatusProcessor.process()      # status_processor.py
                    ├─► RouteEngine.calculate()        # route_engine.py
                    └─► AQEngine.process()             # STUB → external
```

### 4.4 State Management Comparison

| Aspect | reference_main_crypto | main_crypto (refactor) |
|--------|----------------------|------------------------|
| Global state holder | `TSP_MANAGER` (module-level global) | `GlobalState` class (injected) |
| Output accumulator | `Transferdata_tablereal` global list | `RowBuilder.build_row()` returns typed dict |
| Per-pair state | Flat variable prefixes (`_aeth`, `_abtc`, etc.) | `CycleState` dataclass per pair |
| SR levels | Loaded in `SRManager` on module init | `SRManager` in `types_setup/managers/` |
| Mutation pattern | Direct global mutation | Returned values / context updates |

### 4.5 Key Architectural Improvements in refactor_crypto

1. **Separation of concerns:** Cross detection, state machine, route logic, AQ logic are separate files instead of one 4,247-line monolith.

2. **Typed data contracts:** All inter-module communication uses dataclasses/typed dicts. The reference uses implicit dict/tuple structures.

3. **Testability:** Parity harness allows field-by-field comparison per candle. Reference has zero tests.

4. **Dependency injection:** Config, SR data, state are passed via `ProcessingContext`, not read from globals.

5. **Async architecture:** Ready for concurrent multi-pair processing without process spawning.

6. **Feature flag gates:** `_STP_ROUTE_EXIT_ENABLED`, `_MAGROUTE_MP_PROGRESSION_ENABLED` — allows incremental rollout of partially-ported logic without breaking existing output.

### 4.6 Current Parity Test Status (Phase 4 Partial)

```
pytest main_crypto/tests/test_parallel_parity.py -v

Phase breakdown:
  TestRefactorCapabilities      12 pass  (imports, instantiation)
  TestIndicatorParity            6 pass  (MACD/Signal match)
  TestSecondaryIndicatorParity  24 pass  (PDL/MDL/PDH/MDH match)
  TestSRParity                  25 pass  (96 ETH + 30 BTC SR levels)
  TestCycleParity               22 pass  (C1–C6 partial)
                                 7 skip  (patterns Phase 5+)

Total: 89 pass, 6 informational, 7 skip
Known open: FIX-5 — C5 cycle stalls at 6xn2ndC (MP progression bug)
```

---

## 5. new_main_aqsingle vs reference_main_crypto/modules/cycles/misc/aqsingle.py

| Property | reference aqsingle.py | new_main_aqsingle |
|----------|----------------------|-------------------|
| Lines | 2,105 | 0 |
| VA0/VA1/VA2 logic | Full implementation | None |
| Xpip tracking | Full implementation | None |
| Zone detection (PreZone/PostZone) | Full implementation | None |
| AC/AO logic | Full implementation | None |
| Route type classification | Full implementation | None |
| Tests | None | None |
| Status | Production | Not started |

**Conclusion:** `new_main_aqsingle` is a directory placeholder created 2026-05-23. There is nothing to compare — it is 100% empty. The planned scope (when work begins) maps 1:1 to `reference_main_crypto/modules/cycles/misc/aqsingle.py` (2,105 lines).

The partial AQ work in `refactor_crypto` lives at `aq/processors/va_processor.py` (68 lines, zone detection only) — that is the closest existing counterpart.

---

## 6. What's Next: Refactoring Roadmap

| Phase | Focus | Status |
|-------|-------|--------|
| Phase 0–3 | Parity harness, indicators, SR levels | ✅ Complete |
| Phase 4 | C1–C6 cycle engine | ⚠️ Partial — FIX-5 open |
| Phase 5 | Cross detection + patterns (sling/twin/F02/F03) | ❌ Pending |
| Phase 6 | Route logic (magnetic + capacity routes) | ❌ Pending |
| Phase 7 | AQ Single Story (VA0/VA1/VA2, Xpip, AC/AO) | ❌ Pending — `new_main_aqsingle` also maps here |
| Phase 8 | AQ Set Story + production hardening | ❌ Pending |

Full plan: `docs/deployment/REFACTOR-MAIN-LOGIC-PLAN.md`

---

## 7. Key Findings

1. **reference_main_crypto is 2.2× larger** by line count (64,322 vs 28,707) but the refactor is incomplete — the final refactored system will likely be 60–80% of the reference by line count due to clean architecture extraction.

2. **The largest refactored files match the largest monolith files** — `tracker_processor.py` (4,226L) is essentially the partially-ported `modules/cycles/__init__.py` (4,247L). When fully ported + split in Phase 5–6, this will fragment into ~5–8 smaller files.

3. **new_main_aqsingle is 100% empty** — it is a directory with no files. No comparison is possible. The AQ work in Phase 7 will populate it.

4. **Test coverage is inverted** — reference has 0 tests; refactor has 168 parity functions. This is a major quality improvement that protects parity during the remaining phases.

5. **The synchronous→async architectural shift is complete** in structure but not in content — all the async scaffolding exists; the business logic being ported into it is ~40% complete.

6. **Both systems share datastatic/ NPY files** — reference has 28, refactor has 24. These are the pre-loaded SR level arrays that both systems read on startup.
