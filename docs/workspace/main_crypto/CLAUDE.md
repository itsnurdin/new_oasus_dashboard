> HISTORICAL / SUPERSEDED (2026-11-12): written for the old Mac oasus_dev layout; current entry points: docs/workspace/START-HERE.md and prompt/NEXT-SESSION-MASTER-PROMPT.md

# Refactor Crypto - Clean Architecture Rewrite

Clean architecture rewrite of `main_crypto`. This is the **TARGET ARCHITECTURE** for future development. Business logic is being extracted from main_crypto's monoliths into modular, testable packages.

## Entry Point

```bash
python run.py   # Async entry point with context manager pattern (185 lines)
```

## Architecture Packages

```
refactor_crypto/
├── run.py                        # Async launcher with process cleanup
├── core/                         # Engine layer
│   ├── engine/
│   │   ├── trading_engine.py     #   Main trading orchestrator (74KB)
│   │   ├── cycle_engine.py       #   Cycle processing (46KB)
│   │   ├── pipeline_engine.py    #   Data pipeline management
│   │   ├── aq_logic_engine.py    #   AQ processing extraction
│   │   └── processing_context.py #   ProcessingContext dataclass
│   ├── config.py                 #   Configuration management
│   └── exceptions.py             #   Custom exceptions
├── cycles/                       # Extracted from main_crypto cycles/__init__.py (4,238 lines)
│   ├── processors/               #   5 processors
│   │   ├── cycle_processor.py    #     Main cycle logic
│   │   ├── status_processor.py   #     C1-C12 status handling
│   │   ├── cross_processor.py    #     Cross-specific logic
│   │   ├── tandem_processor.py   #     Tandem cycle logic
│   │   └── tracker_processor.py  #     Track processing
│   ├── strategies/               #   6 strategy files
│   │   ├── c3_strategies.py      #     C3 cycle strategies
│   │   ├── c4_strategies.py      #     C4 cycle strategies
│   │   ├── c5_strategies.py      #     C5 cycle strategies
│   │   ├── capacity_strategies.py #    Capacity route strategies
│   │   ├── magnetic_strategies.py #    Magnetic route strategies
│   │   └── misc_strategies.py    #     Misc strategies
│   ├── validators/               #   3 validators
│   │   ├── cycle_validator.py    #     Cycle validation
│   │   ├── sling_validator.py    #     Sling validation
│   │   └── bbb_validator.py      #     BBB detection validation
│   ├── models/cycle_models.py    #   CycleData, CycleState dataclasses
│   └── state/                    #   State management
│       ├── cycle_state.py
│       ├── global_state.py
│       └── status_tracker.py
├── aq/                           # Extracted from main_crypto aqsingle.py (2,105 lines)
│   ├── engines/
│   │   ├── aq_logic_engine.py    #   Main AQ processing
│   │   ├── single_engine.py      #   Single AQ logic (STUB)
│   │   └── collection_engine.py  #   Collection AQ logic (STUB)
│   ├── processors/
│   │   ├── ac_processor.py       #   Auto-Close logic
│   │   ├── ao_processor.py       #   Auto-Open logic
│   │   ├── single_processor.py   #   Single AQ processor
│   │   └── tracker_processor.py  #   Tracker AQ processor
│   ├── services/
│   │   ├── aq_service.py         #   Main AQ service
│   │   ├── single_service.py     #   Single AQ service
│   │   ├── variable_service.py   #   Variable management (VA0, VA1, VA2)
│   │   └── collection_service.py #   Collection service
│   ├── orders/
│   │   ├── factory.py            #   Order creation patterns
│   │   ├── actions.py            #   Order actions
│   │   └── c4buy.py              #   C4 buy logic
│   ├── data/
│   │   ├── storage.py            #   Data storage (STUB)
│   │   ├── adapters.py           #   List adapters (STUB)
│   │   └── global_manager.py     #   Global AQ data management
│   └── models/
│       ├── aq_models.py          #   AQ data models
│       ├── single_models.py      #   Single AQ models
│       └── collection_models.py  #   Collection models
├── types_setup/                  # Comprehensive type system
│   ├── enums/
│   │   ├── action_enums.py       #   BUY, SELL, TP, VOID actions
│   │   ├── cycle_enums.py        #   Cycle constants
│   │   ├── status_enums.py       #   Status constants
│   │   └── track_enums.py        #   TrackEnum, Track, Tracker
│   ├── models/
│   │   ├── base_models.py        #   Base data models
│   │   ├── cycle_models.py       #   Cycle-specific models
│   │   ├── order_models.py       #   Order models
│   │   ├── state_models.py       #   State models
│   │   └── track_models.py       #   Track models
│   ├── managers/
│   │   ├── global_manager.py     #   Global state management
│   │   ├── sr_manager.py         #   Support/Resistance manager
│   │   └── time_config.py        #   Time configuration
│   └── constants.py              #   All constants
├── application/                  # Application layer
│   ├── main.py                   #   TradingSystemApp
│   ├── services/
│   │   ├── orchestrator.py       #   MainOrchestrator
│   │   ├── message_processor.py  #   Message processing
│   │   ├── data_service.py       #   Data handling
│   │   └── trading_service.py    #   Trading operations
│   └── pipelines/
│       ├── trading_pipeline.py   #   End-to-end trading
│       ├── data_pipeline.py      #   Data processing
│       └── aq_pipeline.py        #   AQ processing
├── trading/                      # Trading operations
│   ├── orders/                   #   order_manager, position_manager, order_factory, execution_engine
│   ├── risk/                     #   risk_manager, stop_loss, take_profit
│   └── models/order_models.py
├── indicators/                   # Technical indicators
│   ├── base_indicator.py         #   MACD, EMA, SMA, Signal
│   ├── secondary_indicators.py   #   MDH, MDL, PDH, PDL
│   ├── cross.py                  #   Cross detection
│   └── calculators/              #   macd_calculator, signal_calculator
├── database/                     # Database layer
│   ├── connection.py, handler.py, models.py, processor.py, queries.py
│   └── database_service.py       #   High-level DB service
├── websocket/                    # WebSocket client
│   ├── client.py, handlers.py, router.py, models.py
├── workers/                      # Worker management
│   ├── worker.py, manager.py, queue_manager.py
├── data/                         # Data providers and processors
│   ├── providers/
│   └── processors/               #   validation, data, ohlc, tick processors
├── config/                       # YAML configuration files
│   ├── database.yaml, aq.yaml, trading.yaml, platform.yaml, websocker.yaml
├── utils/                        # Utilities
├── aq_client/                    # AQ API client (HTTP + protobuf)
├── logs/                         # Logging configuration
├── tests/debugs/                 # Debug test files
└── plans/                        # Refactoring plans
    ├── plan_refactor.txt         #   Comprehensive plan (370 lines)
    └── core_refactor_plan.md     #   Core refactoring details
```

## Extraction Status

### From main_crypto cycles/__init__.py (4,238 lines)

| Target Module | Status | Notes |
|--------------|--------|-------|
| `cycles/processors/cycle_processor.py` | Partial | Main cycle logic extracted |
| `cycles/processors/status_processor.py` | Partial | C1-C12 status handling |
| `cycles/processors/cross_processor.py` | Partial | Cross detection logic |
| `cycles/processors/tandem_processor.py` | Partial | Tandem cycle logic |
| `cycles/processors/tracker_processor.py` | Partial | Track processing |
| `cycles/strategies/c3_strategies.py` | Partial | C3 strategies |
| `cycles/strategies/c4_strategies.py` | Partial | C4 strategies |
| `cycles/strategies/c5_strategies.py` | Partial | C5 strategies |
| `cycles/strategies/capacity_strategies.py` | Partial | Capacity routes |
| `cycles/strategies/magnetic_strategies.py` | Partial | Magnetic routes |
| `cycles/validators/cycle_validator.py` | Partial | Validation |
| `cycles/validators/sling_validator.py` | Partial | Sling validation |
| `cycles/validators/bbb_validator.py` | Partial | BBB detection |

### From main_crypto aqsingle.py (2,105 lines)

| Target Module | Status | Notes |
|--------------|--------|-------|
| `aq/engines/aq_logic_engine.py` | Partial | Main AQ engine |
| `aq/engines/single_engine.py` | **STUB (empty)** | Needs extraction |
| `aq/engines/collection_engine.py` | **STUB (empty)** | Needs extraction |
| `aq/processors/ac_processor.py` | Partial | Auto-Close |
| `aq/processors/ao_processor.py` | Partial | Auto-Open |
| `aq/data/storage.py` | **STUB (empty)** | Needs implementation |
| `aq/data/adapters.py` | **STUB (empty)** | Needs implementation |

## Key Improvements Over main_crypto

1. **Modular architecture** - 4,238-line monolith split into 14+ focused files
2. **Type system** - Dataclasses and enums replace raw dicts/strings
3. **Async/await** - run.py uses async context managers
4. **YAML configuration** - Settings in config/ instead of hardcoded
5. **Application layer** - Services and pipelines for clean orchestration
6. **Custom exceptions** - core/exceptions.py for error handling
7. **Dependency injection** - ProcessingContext dataclass

## Refactoring Plans

- `plans/plan_refactor.txt` (370 lines) - Complete 5-phase integration plan
- `plans/core_refactor_plan.md` - Core refactoring documentation

## Critical Rule

When implementing any module: **ALWAYS verify behavior matches main_crypto.** The legacy monolith IS the specification. Test extracted code against the same inputs and verify identical outputs.

---

## Refactoring Plan & Current Status

**Full plan:** `docs/deployment/REFACTOR-MAIN-LOGIC-PLAN.md` (gold-standard, production-grade)

| Phase | Goal | Status |
|-------|------|--------|
| Phase 0 | Parallel-run harness (48 parity tests) | **COMPLETE** |
| Phase 1 | Fix stubs, unblock all imports | **CURRENT** |
| Phase 2 | Secondary indicator parity (PDH/PDL/MDH/MDL + bidask) | PENDING |
| Phase 3 | SR Manager verification | PENDING |
| Phase 4 | C1-C6 cycle engine (core — hardest phase) | PENDING |
| Phase 5 | Cross detection + patterns (sling/twin/F02/F03) | PENDING |
| Phase 6 | Route logic (magnetic + capacity) | PENDING |
| Phase 7 | AQ Single Story (VA0/VA1/VA2, Xpip, zones, AC/AO) | PENDING |
| Phase 8 | AQ Set Story + full integration | PENDING |

**Current parity score:** 39.3% (aeth, Phase 0 baseline)  
**Parity target:** ≥ 98% (Phase 8 production-ready)

### Parity Testing

```bash
# Run all 48 parity tests
cd /path/to/oasus_dev
pytest refactor_crypto/tests/test_parallel_parity.py -v

# Run for one pair only
pytest refactor_crypto/tests/test_parallel_parity.py -v -k aeth

# Run harness manually (view raw diff)
python refactor_crypto/tests/harness/main_crypto_runner.py aeth --rows 3
python refactor_crypto/tests/harness/refactor_runner.py aeth --rows 3
python refactor_crypto/tests/harness/diff_engine.py aeth
```

### Known Stubs (Phase 1 work items)

Files that exist but are empty or have undefined references:
- `aq/engines/single_engine.py` — empty stub
- `aq/engines/collection_engine.py` — empty stub
- `aq/data/storage.py` — empty stub
- `aq/data/adapters.py` — empty stub
- Missing: `tracker_manager` in `cycles/processors/`
- Missing: `add_to_history` in `cycles/processors/cycle_processor.py`
- Missing: `_update_pdh_tracking` in `cycles/processors/status_processor.py`

### Critical Non-Obvious Facts (see also docs/ECC/LESSONS-LEARNED.md)

- **GlobalState singleton must be pre-populated before CycleEngine.**  
  Always: `GlobalState().xlabels = list(xlabels)` BEFORE `CycleEngine(...)`.

- **ProcessingContext is the state carrier** — no module-level globals in refactor_crypto.  
  All state flows through `ProcessingContext`.

- **Behavioral equivalence tests use SAME input slice** for both implementations.  
  Never compare snapshot rows (different candle indices) — compare at same candle index.

### Session Protocol

Every session working on refactor_crypto must read:
1. This file (`refactor_crypto/CLAUDE.md`)
2. `main_crypto/CLAUDE.md` — the spec (understand what you're extracting)
3. `docs/ECC/LESSONS-LEARNED.md` — critical non-obvious facts
4. `docs/ECC/TROUBLESHOOTING.md` — known errors and exact fixes
5. `docs/deployment/REFACTOR-MAIN-LOGIC-PLAN.md` — current phase checklist and function mapping
