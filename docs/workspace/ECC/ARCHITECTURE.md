# ARCHITECTURE -- OASUS Trading System

> System architecture, data flows, and refactoring map for the three-repo trading workspace.

## 30-Second Summary

OASUS is a cryptocurrency trading system that processes real-time market data through three business processes (Main HLOC, AQ Single Story, AQ Set Story) across 6 currency-pair sources. The codebase exists in three forms: a battle-tested monolith (`main_crypto`), a clean-architecture rewrite (`refactor_crypto`), and a next-gen Flink stream processor (`aq_flink_system`).

## Component Map

```
                         OASUS Trading System
                         ====================

    ┌─────────────────────────────────────────────────────────┐
    │                    DATA SOURCES                         │
    │  6 Currency-Pair Feeds:                                 │
    │  aeth(ETHUSD) abtc(USDCAD) fxeth(ETHUSD)              │
    │  fxbtc(USDCAD) peth(ETHUSD) pbtc(USDCAD)             │
    └────────┬────────────────┬────────────────┬─────────────┘
             │                │                │
             v                v                v
    ┌────────────────┐ ┌──────────────┐ ┌──────────────────┐
    │  main_crypto   │ │refactor_crypto│ │ aq_flink_system  │
    │   (LEGACY)     │ │  (MODERN)    │ │  (NEXT GEN)      │
    │                │ │              │ │                    │
    │ main1-4.py     │ │ run.py       │ │ run_aq_system_    │
    │ cycles/        │ │ core/engine/ │ │   full.py         │
    │  __init__.py   │ │ cycles/      │ │ aq_system/        │
    │  (4,238 lines) │ │  processors/ │ │  business_logic/  │
    │ aqsingle.py    │ │  strategies/ │ │  coordination/    │
    │  (2,105 lines) │ │ aq/          │ │  flink/           │
    │                │ │  engines/    │ │  config/           │
    │ SOURCE OF      │ │  services/   │ │                    │
    │ TRUTH          │ │ TARGET ARCH  │ │ 3 Zones x N Tasks │
    └────────┬───────┘ └──────┬───────┘ └────────┬──────────┘
             │                │                   │
             v                v                   v
    ┌─────────────────────────────────────────────────────────┐
    │                     PostgreSQL                          │
    │  Tables: main, _utcmin3, _utcmin6, set_story_summary   │
    └─────────────────────────────────────────────────────────┘
```

## Data Flow: Three Business Processes

### Process A: Main HLOC Processing

```
WebSocket / Kafka Feed (6 currency-pairs, parallel)
    │
    ├── Raw HLOC Data (High, Low, Open, Close)
    │
    v
PDL/MDL Calculation (Previous Day Low, Mid Day Low)
    │
    v
MACD Calculation: EMA(12) - EMA(26)
    │
    v
Signal Calculation: EMA(9) of MACD
    │
    v
Cross Detection (price vs indicator crossover/crossunder)
    │
    v
Cycle State Machine (C1 -> C2 -> C3 -> C4 -> C5 -> C6)
    │
    ├── Pattern Matching
    │   ├── Sling patterns
    │   ├── Twin patterns
    │   ├── F02/F03 patterns
    │   ├── Magnetic routes
    │   └── Capacity routes
    │
    v
Track Management (Tracker/Track lifecycle)
    │
    v
Orders/Trades -> PostgreSQL
```

### Process B: AQ Single Story

```
Processed AQ Data (from Main HLOC)
    │
    v
AQ Logic Engine
    ├── VA Counting (VA0, VA1, VA2)
    ├── Xpip Tracking
    ├── Zone Detection
    ├── AC (Auto-Close) Logic
    └── AO (Auto-Open) Logic
    │
    v
Single Story Table (per currency-pair, 6 total)
    │
    v
Route Classification: capacity | magnetic | F02 | F03
```

### Process C: AQ Set Story

```
6 AQ Single Stories (all currency-pairs)
    │
    v
Collection Engine
    ├── GTA (set) Aggregation
    ├── Multileg Entry/Exit Logic
    └── Cross-Pair Analysis
    │
    v
Set Story Table (combined results)
```

## Refactoring Map

### cycles/__init__.py (4,238 lines) -> refactor_crypto/cycles/

| main_crypto Section | refactor_crypto Target | Status |
|---------------------|----------------------|--------|
| C1-C6 cycle state management | `cycles/state/cycle_state.py` | Partial |
| C1-C12 status handling | `cycles/processors/status_processor.py` | Partial |
| Cross detection & processing | `cycles/processors/cross_processor.py` | Partial |
| Main cycle processing loop | `cycles/processors/cycle_processor.py` | Partial |
| Tandem cycle logic | `cycles/processors/tandem_processor.py` | Partial |
| Track processing (active tracks) | `cycles/processors/tracker_processor.py` | Partial |
| C3 buy strategies | `cycles/strategies/c3_strategies.py` | Partial |
| C4 buy strategies | `cycles/strategies/c4_strategies.py` | Partial |
| C5 strategies | `cycles/strategies/c5_strategies.py` | Partial |
| Capacity route logic | `cycles/strategies/capacity_strategies.py` | Partial |
| Magnetic route logic | `cycles/strategies/magnetic_strategies.py` | Partial |
| Misc strategies | `cycles/strategies/misc_strategies.py` | Partial |
| Cycle validation | `cycles/validators/cycle_validator.py` | Partial |
| Sling validation | `cycles/validators/sling_validator.py` | Partial |
| BBB detection | `cycles/validators/bbb_validator.py` | Partial |
| Hardcoded rules | `cycles/processors/hardcode_processor.py` | Partial |
| DEFAULT_DATA structure | `cycles/models/cycle_models.py` | Partial |
| Global state variables | `cycles/state/global_state.py` | Partial |
| Status tracking | `cycles/state/status_tracker.py` | Partial |

### aqsingle.py (2,105 lines) -> refactor_crypto/aq/

| main_crypto Section | refactor_crypto Target | Status |
|---------------------|----------------------|--------|
| Main AQlogic() function | `aq/engines/aq_logic_engine.py` | Partial |
| Single AQ processing | `aq/engines/single_engine.py` | **STUB (empty)** |
| Collection AQ processing | `aq/engines/collection_engine.py` | **STUB (empty)** |
| AC (Auto-Close) logic | `aq/processors/ac_processor.py` | Partial |
| AO (Auto-Open) logic | `aq/processors/ao_processor.py` | Partial |
| Single AQ processor | `aq/processors/single_processor.py` | Partial |
| Tracker AQ processor | `aq/processors/tracker_processor.py` | Partial |
| AQ service interface | `aq/services/aq_service.py` | Partial |
| Single service | `aq/services/single_service.py` | Partial |
| VA variable management | `aq/services/variable_service.py` | Partial |
| Collection service | `aq/services/collection_service.py` | Partial |
| Order factory | `aq/orders/factory.py` | Partial |
| Order actions | `aq/orders/actions.py` | Partial |
| C4 buy logic | `aq/orders/c4buy.py` | Partial |
| Data storage/memento | `aq/data/storage.py` | **STUB (empty)** |
| List adapters | `aq/data/adapters.py` | **STUB (empty)** |
| dataTemp() template | `aq/models/aq_models.py` | Partial |

### Other Modules

| main_crypto | refactor_crypto | Status |
|-------------|----------------|--------|
| `modules/base_indicator.py` | `indicators/base_indicator.py` + `indicators/calculators/` | Partial |
| `modules/secondary_indicators.py` | `indicators/secondary_indicators.py` | Partial |
| `modules/cross.py` | `indicators/cross.py` | Partial |
| `modules/dummy.py` | `trading/orders/` + `trading/risk/` | Partial |
| `modules/types.py` | `types_setup/` (enums, models, managers) | Partial |
| `main1.py` (message processing) | `application/services/message_processor.py` | Partial |
| `main2.py` (database) | `database/` package | Partial |
| `main3.py` (workers) | `workers/` package | Partial |
| `main4.py` (orchestration) | `application/services/orchestrator.py` | Partial |

## Technology Stack

| Component | main_crypto | refactor_crypto | aq_flink_system |
|-----------|------------|-----------------|-----------------|
| Entry point | main1-4.py (sync) | run.py (async) | run_aq_system_full.py |
| Processing | Multiprocessing | async/await | Apache Flink |
| Data source | WebSocket | WebSocket | Kafka / PostgreSQL |
| Batch processing | PySpark/JDBC | N/A | Flink streaming |
| Config | Hardcoded | YAML files | YAML + Pydantic |
| Types | Raw dicts/strings | Dataclasses + Enums | Pydantic models |
| State | Global variables | State classes | RocksDB + Flink state |
| Database | psycopg2 + JDBC | DatabaseHandler class | Multi-zone DB sink |
| Error handling | try/except | Custom exceptions | Custom exceptions |

## Key Domain Concepts Glossary

| Term | Definition |
|------|-----------|
| **BTSP** | Business Time Series Priority - primary overlap detection with 8 variants |
| **ATSP** | Advanced Time Series Priority - secondary overlap detection (same 8 variants) |
| **TSP_MANAGER** | Global state holder for all 6 currency charts (NOT per-currency) |
| **eGVA** | Exception GVA - special handling zone triggered by vGVAFlag, DomainName, or cCycle |
| **PreZone** | 17:00-00:59 time window - only eGVA triggers allowed |
| **PostZone** | 01:00-16:59 time window - normal processing |
| **Zone Z0** | Always SKIPPED |
| **Zone Z1/Z1.1** | Always ALLOWED for processing |
| **Zone Z3** | Always SKIPPED |
| **Zone Z6** | Triggers eGVA logic |
| **Cycles C1-C6** | Trade lifecycle state machine (detection -> confirmation -> execution) |
| **Cross** | Price crossing an indicator level (crossover/crossunder) |
| **Sling** | Trade pattern type based on price momentum |
| **Twin** | Trade pattern type based on dual price action |
| **F02/F03** | Specific trade formation patterns |
| **Magnetic Route** | Trade route based on magnetic price level attraction |
| **Capacity Route** | Trade route based on capacity analysis |
| **PDL/MDL** | Previous Day Low / Mid Day Low |
| **PDH/MDH** | Previous Day High / Mid Day High |
| **MACD** | EMA(12) - EMA(26) |
| **Signal** | EMA(9) of MACD |
| **Composite Key** | `{currency}_{task}_{zone}` - Flink state isolation pattern |
| **VA0/VA1/VA2** | AQ variable counters for story construction |
| **Xpip** | AQ pip tracking metric |
| **AC** | Auto-Close - automatic position closing logic |
| **AO** | Auto-Open - automatic position opening logic |
| **GTA** | Set-level aggregation across all currency-pairs |

---

## Track Lifecycle Flow — TrackerProcessor (refactor_crypto)

The `TrackerProcessor` manages a global tracker singleton and processes tracks on every candle. The full lifecycle for a single trade is:

```
Status machine (status_processor.py)
    │
    ├─ C3/C4 active → new PrepCap track created
    │                   Track type: MISC_C4_CAP (_for=BUY_CAPACITY_ROUTE=52)
    │
    ▼
PrepCap accumulation loop (candle-by-candle):
    - Accumulates 2xCapPdH (highest H) on sC crosses
    - Accumulates MSPdL (lowest L) on non-cross candles
    - At +2ndC with 2xcap condition (2xCapPdH > nR50/nS50) → transition
    │
    ▼
MISC_C4_CAP_BUY (_for=BUY_ON_1ST_CROSS=1)
    - Accumulates TpPdL (lowest L) until isDone (first fC cross)
    │
    ├─ Same-candle processing: immediately runs MISC_CAP_BUY handler
    ▼
MISC_CAP_BUY (_for=TP_ON_NEXT_NEXT_NEXT_NEXT_2ND_CROSS=83)
    - Complex state machine: 1x/2x/4x/5x cap conditions
    - At 4n1stC or 5n1stC with qualifying route → creates MISC_MAGROUTE_MAIN
    │
    ▼
MISC_MAGROUTE_MAIN (_for=TP_ON_NEXT_NEXT_NEXT_NEXT_NEXT_2ND_CROSS=84)
    - Main row emitter: emits rows on every cross (n1stC, n2ndC, etc.)
    - Tracks accumulated PdH/MdH values
    - On every fC cross: checks DoubleTrack condition (if status==9 and C5 sling)
    │
    ├─ DoubleTrack: if status==9 and cross==-1 → creates MISC_MAGROUTE (C5_Double)
    │
    ▼
MISC_MAGROUTE (_for=TP_ON_NEXT_2ND_CROSS=64)  [from DoubleTrack only]
    - Accumulates nMdH (macd) and nPdH (h) until isDone (first sC cross)
    - At isDone: emits n2ndC row + creates new MISC_MAGROUTE_MAIN with C5_Double TpPdL
    - TpPdLnum of output rows = 'C5' (from TpPdLData)
```

**Key identifiers for each track type:**

| Track Type | cycle value | _for value | isDone when |
|-----------|-------------|-----------|-------------|
| PrepCap | `MISC_C4_CAP` | 52 | manual (scrosses>=1 sets t_final) |
| C4CapBuy | `MISC_C4_CAP_BUY` | 1 | fcrosses >= 1 |
| CapBuy | `MISC_CAP_BUY` | 83 | sC count >= 4 or 5 |
| MagrouteMain | `MISC_MAGROUTE_MAIN` | 84 | track.isDone() |
| Magroute (C5_Double) | `MISC_MAGROUTE` | 64 | scrosses >= 1 |

---

## peth/pbtc Cycle Timing Divergence (Session 21 Discovery)

**Symptom:** Refactor creates `MISC_MAGROUTE_MAIN` at candle ~07:04, main_crypto creates at ~12:19. All rows mismatched.

**Root cause:** `status_processor.py` C3→C4→C5 transition fires at different candle indices, causing PrepCap to start ~5 hours earlier in refactor.

**Impact on DoubleTrack:** When MISC_MAGROUTE_MAIN is in wrong time window (07:00-07:05), the cycle is status=9 but cross is only `-0.1` (+1stC). DoubleTrack requires `cross==-1` (-1stC). So C5_Double never fires.

**Fix needed (Phase 13):** Align `status_processor.py` transition conditions to match main_crypto exactly. See `PHASE-12-SESSION-21-REPORT.md` for full diagnosis.
