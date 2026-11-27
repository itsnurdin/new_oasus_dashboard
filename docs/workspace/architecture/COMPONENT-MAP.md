# Component Map — OASUS Trading System

**Last updated:** 2026-04-15 (Session 12 / Phase 7)

Full component ownership tree for all three codebases. Each entry describes
what the file/module owns, what it calls, and its current status.

---

## 1. main_crypto/ (Legacy — SOURCE OF TRUTH)

### Entry Points

| File | Lines | Owns | Calls |
|------|-------|------|-------|
| `main1.py` | 455 | WebSocket feed ingestion, message processing, raw HLOC handling | `modules.cycles.process()`, `types.initialize()`, `writeRequiredProperties()` |
| `main2.py` | 355 | Database operations, global variable management | `DatabaseHandler.insert_data()` → PostgreSQL |
| `main3.py` | 116 | Worker process management | `main1.py`, `main2.py` via multiprocessing |
| `main4.py` | 123 | Orchestration layer | `main3.py`, coordinates all workers |

### Core Modules

| File | Lines | Owns | Status |
|------|-------|------|--------|
| `modules/cycles/__init__.py` | **4,238** | ALL cycle processing: C1-C6 state machine, cross detection, track management, sling/twin/F02/F03/magnetic/capacity routes, BBB detection, HCLatest(), tableinfo() | **MONOLITH — DO NOT MODIFY** |
| `modules/cycles/misc/aqsingle.py` | **2,105** | ALL AQ logic: VA0/VA1/VA2 counting, Xpip tracking, zone detection (Z0-Z6), single/collection AQ, AC/AO | **MONOLITH — DO NOT MODIFY** |
| `modules/cycles/misc/aq_service.py` | **223 KB** | AQ service interface | Production |
| `modules/cycles/misc/C4Buy.py` | **81 KB** | C4 cycle buy logic | Production |
| `modules/cycles/misc/datacollect.py` | ~600 | `tableinfoHC()` (ln 356-386), `tableinfo()` (ln 418-533), `routecheck()` (ln 535-540) | **Canonical row builders** |
| `modules/types.py` | **34 KB** | Type definitions, `SRManager` (Support/Resistance), `setlines()` | Production |
| `modules/base_indicator.py` | ~300 | MACD, EMA12/26, SMA, Signal calculations | Production |
| `modules/secondary_indicators.py` | ~200 | MDH, MDL, PDH, PDL calculations | Production |
| `modules/cross.py` | ~100 | Cross detection logic (`cross()` function) | Production |
| `modules/dummy.py` | ~400 | Order management, position tracking | Production |

### Partial Extractions (Work in Progress)

| Directory | Owns | Status |
|-----------|------|--------|
| `modules/cycles/core/main/process.py` | `ProcessManager` class | Partial extraction |
| `modules/cycles/core/patterns/` | F01, F02, F03, magnetic_route, sling, twin | Partial |
| `modules/cycles/core/crossing/` | `cross_detector`, `cross_handlers` | Partial |
| `modules/cycles/core/trackers/` | `Tracker`, `Track` classes | Partial |
| `modules/cycles/core/data/` | `data_table`, `data_processing` | Partial |
| `modules/singgles/` | AQ single story refactor | Partial WIP |

### Sub-Systems

| Directory | Tech | Purpose |
|-----------|------|---------|
| `aq_system/` | PySpark, JDBC | Spark-based batch AQ processing (legacy) |
| `aq_system_2/` | Apache Flink | Early Flink attempt (prototype, abandoned) |
| `dataaq/` | Python | Alternative AQ processing implementations |
| `datastatic/` | JSON, NPY | Static reference data (march/may .npy files) |

---

## 2. refactor_crypto/ (Clean Rewrite — TARGET ARCHITECTURE)

### Entry Point

| File | Lines | Owns |
|------|-------|------|
| `run.py` | 185 | Async launcher with context manager pattern; process cleanup |

### Core Engine Layer (`core/engine/`)

| File | Lines | Owns | Calls | Phase |
|------|-------|------|-------|-------|
| `trading_engine.py` | 74 KB | Main trading orchestrator; `process_active_tracks()`, `coordinate_orders()`, `manage_positions()` | `TrackerManager`, order modules | Phase 4+ |
| `cycle_engine.py` | ~400 | Main cycle coordinator; `process_cycle(ctx)` → `(cycle_state, tracker_rows)`; wires cross→tandem→status→tracker | `StatusProcessor`, `CrossProcessor`, `TandemProcessor`, `TrackerProcessor` | Phase 4-7 |
| `pipeline_engine.py` | ~200 | Data pipeline management | `cycle_engine`, `aq_logic_engine` | Phase 4+ |
| `aq_logic_engine.py` | ~300 | AQ processing extraction | `aq/engines/` | Phase 7+ |
| `processing_context.py` | 612 | `ProcessingContext` dataclass; carries all state through pipeline | `GlobalState`, `SRManager` | Phase 4+ |

### Cycle Layer (`cycles/`)

| File | Owns | Calls | Phase |
|------|------|-------|-------|
| `processors/cycle_processor.py` | Main cycle logic (from monolith ln ~120-400) | `cycle_state`, `global_state` | Phase 4 |
| `processors/status_processor.py` | C1-C12 status handling, `current_mp` counter, `current_formula` | `cycle_state` | Phase 4-6 |
| `processors/cross_processor.py` | Cross-specific state logic | `GlobalState` | Phase 4 |
| `processors/tandem_processor.py` | Tandem cycle logic | `cycle_state` | Phase 4 |
| `processors/tracker_processor.py` | **Phase 7:** Active track iteration → `list[dict]` rows; global tracker singleton; `RowBuilder.tableinfo()` | `tracker_manager.tracker`, `RowBuilder` | Phase 7 |
| `processors/row_builder.py` | **Phase 7:** Pure row builders — `hc_latest()`, `tableinfo_hc()`, `tableinfo()`; exact ports of main_crypto datacollect.py | None (pure functions) | Phase 7 |
| `processors/hardcode_processor.py` | Hardcode AO/AC event processing | `cycle_state`, `global_state` | Phase 4+ |
| `strategies/c3_strategies.py` | C3 cycle strategies | `cycle_state` | Phase 4 |
| `strategies/c4_strategies.py` | C4 cycle strategies | `cycle_state` | Phase 4 |
| `strategies/c5_strategies.py` | C5 cycle strategies | `cycle_state` | Phase 4 |
| `strategies/capacity_strategies.py` | Capacity route strategies | `route_engine` | Phase 6 |
| `strategies/magnetic_strategies.py` | Magnetic route strategies | `route_engine` | Phase 6 |
| `strategies/route_engine.py` | **Phase 6:** `CapacityEngine`, `MagneticEngine`; `mr_field_value()` | `SRManager.getPercentage()` | Phase 6 |
| `validators/cycle_validator.py` | Cycle validation | `cycle_state` | Phase 4 |
| `validators/sling_validator.py` | Sling pattern validation | `cycle_state` | Phase 5 |
| `validators/bbb_validator.py` | BBB detection validation | `cycle_state` | Phase 5 |
| `state/cycle_state.py` | `CycleStateManager` — C1-C6 cycle state storage | None | Phase 1 |
| `state/global_state.py` | `GlobalState` singleton — `xlabels`, `last_cross` | None | Phase 1 |
| `state/status_tracker.py` | Status transition tracking | `cycle_state` | Phase 4 |

### AQ Layer (`aq/`)

| File | Owns | Status |
|------|------|--------|
| `engines/aq_logic_engine.py` | Main AQ processing coordinator | Partial |
| `engines/single_engine.py` | Single AQ logic | **STUB (empty)** |
| `engines/collection_engine.py` | Collection AQ logic | **STUB (empty)** |
| `processors/ac_processor.py` | Auto-Close logic | Partial |
| `processors/ao_processor.py` | Auto-Open logic | Partial |
| `processors/single_processor.py` | Single AQ processor | Partial |
| `processors/tracker_processor.py` | Tracker AQ processor | Partial |
| `services/aq_service.py` | Main AQ service | Partial |
| `services/variable_service.py` | VA0/VA1/VA2 management | Partial |
| `data/storage.py` | Data storage | **STUB (empty)** |
| `data/adapters.py` | List adapters | **STUB (empty)** |
| `orders/c4buy.py` | C4 buy logic | Partial |

### Type System (`types_setup/`)

| File | Owns |
|------|------|
| `enums/action_enums.py` | BUY, SELL, TP, VOID actions and TrackEnum instances |
| `enums/cycle_enums.py` | Cycle constants (C1-C6, MISC_* cycle types) |
| `enums/status_enums.py` | Status constants |
| `enums/track_enums.py` | `TrackEnum`, `Track`, `Tracker` (MutableSequence[Track]) |
| `models/base_models.py` | Base data models |
| `models/cycle_models.py` | `CycleData`, `CycleState` dataclasses |
| `managers/global_manager.py` | Global state management |
| `managers/sr_manager.py` | `SRManager` — `setlines()`, `getPercentage()`, `breach()` |
| `managers/time_config.py` | Time zone configuration |
| `constants.py` | All constants (cross families, time windows, zones) |

### Indicator Layer (`indicators/`)

| File | Owns |
|------|------|
| `base_indicator.py` | `writeRequiredProperties()`, EMA12/26, MACD, Signal, `reset_indicator_state()` |
| `secondary_indicators.py` | MDH, MDL, PDH, PDL calculations |
| `cross.py` | `cross()` (module-global state), `cross_pure()` (stateless per-pair), `reset_cross_state()` |

### Trading Layer (`trading/`)

| File | Owns |
|------|------|
| `tracking/tracker_manager.py` | `TrackerManager` class + **`tracker` global singleton** (line 225) |
| `tracking/track_factory.py` | Track creation patterns |
| `tracking/track_processor.py` | Individual track processing |
| `tracking/track_validator.py` | Track validation |
| `orders/order_manager.py` | Order lifecycle management |
| `routes/magnetic_routes.py` | Magnetic route track processing |
| `routes/capacity_routes.py` | Capacity route track processing |
| `routes/f02_routes.py` | F02 route processing |
| `routes/f03_routes.py` | F03 route processing |

### Application Layer (`application/`)

| File | Owns |
|------|------|
| `main.py` | `TradingSystemApp` — async entry point |
| `services/orchestrator.py` | `MainOrchestrator` — coordinates all services |
| `services/message_processor.py` | WebSocket message processing |
| `services/data_service.py` | Data handling service |
| `services/trading_service.py` | Trading operations service |
| `pipelines/trading_pipeline.py` | End-to-end trading pipeline |
| `pipelines/data_pipeline.py` | Data processing pipeline |
| `pipelines/aq_pipeline.py` | AQ processing pipeline |

### Test Harness (`tests/harness/`)

| File | Owns |
|------|------|
| `main_crypto_runner.py` | Runs main_crypto pipeline for parity comparison |
| `refactor_runner.py` | Runs refactor_crypto pipeline; `run_pair()`, `_stage_cycle_engine()` |
| `diff_engine.py` | Field-by-field comparison of snapshots |

---

## 3. aq_flink_system/ (Next Generation)

### Entry Points

| File | Lines | Owns |
|------|-------|------|
| `run_aq_system_full.py` | **2,543** | Primary entry point; all 4 processing modes |
| `aq_system/main.py` | ~200 | 4 modes: coordinator, zone-job, health-check, local-test |

### Core System (`aq_system/`)

| Directory/File | Owns |
|----------------|------|
| `business_logic/overlaps.py` | BTSP/ATSP overlap detection (norm, vGVA, AQH, eGVA, WNV, safe, ghost, isoReg) |
| `business_logic/priority.py` | Priority scoring across currency-pairs |
| `business_logic/interrupts.py` | PreZone (17:00-00:59) / PostZone (01:00-16:59) logic |
| `business_logic/state_management.py` | `TSP_MANAGER` — global state across all 6 charts |
| `business_logic/counters.py` | VA counting (VA0, VA1, VA2) |
| `business_logic/eGVA_detection.py` | eGVA detection (vGVAFlag OR DomainName=='eGVA' OR cCycle=='Z6') |
| `coordination/job_coordinator.py` | Flink job lifecycle management |
| `coordination/zone_manager.py` | Zone (UTC+0/+3/−3) management |
| `coordination/task_manager.py` | Task (main/aeth/abtc/...) management |
| `coordination/health_monitor.py` | Job health monitoring |
| `config/zones.yaml` | Canonical zone definitions (zone1/2/3 configs) |
| `config/tasks.yaml` | Task behavior definitions |
| `core/models/base.py` | Base Pydantic models |
| `core/models/composite_key.py` | `CompositeKey` — `{currency}_{task}_{zone}` format |
| `core/models/processing.py` | `ProcessingRecord` — per-record state |
| `core/models/state.py` | State management models |
| `flink/sources/` | Kafka sources, PostgreSQL sources |
| `flink/sinks/` | PostgreSQL output sinks |
| `flink/serialization/` | Kafka key/value serializers |
| `flink/environment.py` | Flink environment setup (RocksDB, parallelism) |

---

## 4. Component Ownership Matrix

### Who calls what for row emission (core question of Phase 7)

```
main_crypto path (source of truth):
  modules/cycles/__init__.py:process()
    → tracker loop (lines ~260-1800)
      → for j in tracker:
          → datacollect.HCLatest()          ← HC AO/AC events
          → datacollect.tableinfoHC()       ← HC tracker events
          → datacollect.tableinfo()         ← main tracker events (fC/sC branches)
          → datacollect.routecheck()        ← route string (almost always None)
    → LatestData.append(row)
    → DataDetailTable_new()
    → Transferdata_tablereal.append(row)

refactor_crypto path (Phase 7 bridge):
  refactor_runner._stage_cycle_engine()
    → engine.process_cycle(ctx)             ← CycleEngine
      → StatusProcessor.process_cycle_status()
    → engine.tracker_processor              ← TrackerProcessor (Phase 7)
        .process_active_tracks(cross, time, data, mr_num)
          → RowBuilder.tableinfo()          ← exact port of datacollect.tableinfo()
    → [if tracker empty] → cross_event_fallback row
```

---

*See also:*
- [DATA-FLOW.md](DATA-FLOW.md) — data transformation diagrams
- [PROCESS-FLOW.md](PROCESS-FLOW.md) — step-by-step candle processing
- [REFACTORING-DELTA.md](REFACTORING-DELTA.md) — phase-by-phase changes
