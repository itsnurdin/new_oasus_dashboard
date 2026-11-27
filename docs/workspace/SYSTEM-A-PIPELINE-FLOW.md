# System A — HLOC Pipeline: Complete Data Flow & Architecture

**Created:** 2026-04-17 (Session 19)  
**Status:** E2E VERIFIED — 6/6 pairs, 5599 rows, zero errors  
**Mode documented:** Static .npy data (WebSocket deferred to Phase 13)

---

## 1. High-Level Overview

```
[.npy files]  →  [refactor_runner.py]  →  [refactor_runner subprocess]
                        │
                        ├── load OHLC + bidask
                        ├── MACD / Signal indicators
                        ├── SR Manager (support/resistance levels)
                        ├── CycleEngine (C1-C6 state machine)
                        └── TrackerProcessor (row emission)
                                │
                        [JSON result file]
                                │
                 [static_runner.py] (ProcessPoolExecutor)
                                │
                        [DatabaseHandler]
                                │
                        [PostgreSQL: forex DB]
                        6 tables × 3 timezone variants = 18 tables
```

---

## 2. Component Map

### Entry Point Layer

| Component | File | Role |
|-----------|------|------|
| `static_runner.py` | `refactor_crypto/runners/static_runner.py` | CLI orchestrator — runs 6 pairs concurrently via ProcessPoolExecutor |
| `refactor_runner.py` | `refactor_crypto/tests/harness/refactor_runner.py` | Per-pair subprocess pipeline (data load → indicators → engine → emit) |

### Data Loading Layer

| Component | File | Input | Output |
|-----------|------|-------|--------|
| `load_march_ohlc(pair)` | `refactor_runner.py` | `main_crypto/datastatic/output_ohlc_{pair}_march.npy` | pandas DataFrame (OHLCV) |
| `load_march_bidask(pair)` | `refactor_runner.py` | `main_crypto/datastatic/output_bidask_{pair}_march.npy` | pandas DataFrame (bid/ask) |
| `combine_data_static()` | `refactor_runner.py` | OHLC + bidask DataFrames | merged alldata DataFrame |

**Pair-to-data-format mapping:**
- `aeth`, `abtc`, `fxeth`, `fxbtc` → MT5 raw format (timestamp in col 0)
- `peth`, `pbtc` → Polygon format (datetime index, different column order)

### Indicator Layer

| Component | File | Output |
|-----------|------|--------|
| `writeRequiredProperties(alldata)` | `refactor_crypto/indicators/base_indicator.py` | MACD + Signal filled into alldata in-place |
| `reset_indicator_state()` | same | Clears per-pair EMA accumulators |

### SR Manager Layer

| Component | File | Output |
|-----------|------|--------|
| `SRManager.setlines(sr_levels, alldata)` | `refactor_crypto/types_setup/managers/sr_manager.py` | Sets `mainSR`, `nextR`, `nextS` from config |
| `SRManager.breach(open, close)` | same | Per-candle SR update — mirrors main_crypto's `perMinute()` |
| ETH SR: 96 levels, BTC SR: 30 levels | `refactor_runner.py` (hardcoded) | Source of truth for level counts |

### Business Logic Layer (Core)

| Component | File | Description |
|-----------|------|-------------|
| `CycleEngine` | `refactor_crypto/core/engine/cycle_engine.py` | C1→C6 state machine — 100% aeth parity verified |
| `cross_pure()` | `refactor_crypto/indicators/cross.py` | Stateless cross detection (no cross-pair contamination) |
| `TrackerProcessor` | `refactor_crypto/cycles/processors/tracker_processor.py` | Converts active tracks to row dicts |
| `RowBuilder` | `refactor_crypto/cycles/processors/tracker_processor.py` | `hc_latest()`, `tableinfo_hc()`, `tableinfo()` — port of main_crypto's output methods |
| `AQSingleState` | `refactor_crypto/aq/state/aq_single_state.py` | Attaches initial AQ state to every row (`snapshot()` = deep copy) |

### Row Emission Schema

Each row emitted by `TrackerProcessor` has these keys:

```python
{
    'time':           str,         # ISO timestamp (New York tz: UTC-5)
    'crossnum':       str | None,  # e.g. "2xn2ndC", "n1stC", None
    'MR':             str,         # Magnetic Route ID or "END" sentinel
    'MC_id':          str,         # 8-char lowercase hex (uuid4 segment)
    'EntryType':      str | None,  # e.g. "C3(sling)", "C4(twin)"
    'ExitType':       str | None,  # e.g. "TP", "VOID"
    'AQnum':          float | None,
    'AQGTAtype':      str | None,
    'formula':        str | None,
    'action':         str | None,  # "BUY", "SELL", "TP", "VOID"
    'MS/CBS/TP-PdL':  str | None,
    'cross':          str | None,  # raw cross dict serialized
    'open':           float,
    'close':          float,
    'bid':            float,
    'ask':            float,
    'macd':           float,
    'signal':         float,
    'mdl':            int,
    'pdl':            int,
    'mdh':            int,
    'pdh':            int,
    'route':          str | None,  # "Mag", "Cap", "F02", "F03"
    'TpPdLnum':       str | None,
    'TpPdLtime':      str | None,  # ISO timestamp
    'AQSingleData':   dict,        # deep copy of AQSingleState.data_temp()
    'AQSingleS-AQH':  None,        # reserved for AQ Single AQH data (Phase 7+)
}
```

### Database Layer

| Component | File | Description |
|-----------|------|-------------|
| `DatabaseHandler` | `refactor_crypto/database/handler.py` (v2, lines 20-232) | All DB write operations |
| `batch_insert(table, data, city_tz)` | same | `psycopg2.extras.execute_values`, page_size=100 |
| `truncate_table(table)` | same | `TRUNCATE … RESTART IDENTITY CASCADE` (fresh write per run) |
| `_process_row(row, city_tz, dt)` | same | Dict → 28-column insert tuple |
| `_get_insert_query(table)` | same | 28-column INSERT statement (unquoted lowercase names) |

### Migration Layer

| File | Applied | Purpose |
|------|---------|---------|
| `001_create_result_tables.sql` | ✅ | Initial 18-table DDL (had quoted column bug — superseded by 002) |
| `002_fix_column_case.sql` | ✅ | Drop/recreate all 18 tables with lowercase unquoted column names |
| `003_fix_mr_column_type.sql` | ✅ | ALTER mr column SMALLINT → TEXT (carries "END" sentinel) |
| `run_migrations.py` | ✅ | Idempotent CLI runner with `schema_migrations` tracking table |

---

## 3. Subprocess Isolation Architecture

Each pair runs in a **fresh Python interpreter** via `subprocess.run()`. This is non-negotiable.

```
static_runner.py
│
├── ProcessPoolExecutor(max_workers=3)
│   │
│   ├── subprocess: refactor_runner.py aeth  → aeth_refactor.json
│   ├── subprocess: refactor_runner.py abtc  → abtc_refactor.json
│   ├── subprocess: refactor_runner.py peth  → peth_refactor.json
│   ├── subprocess: refactor_runner.py pbtc  → pbtc_refactor.json
│   ├── subprocess: refactor_runner.py fxeth → fxeth_refactor.json
│   └── subprocess: refactor_runner.py fxbtc → fxbtc_refactor.json
│
├── [read all JSON results]
│
└── DB write (sequential, per pair):
    ├── truncate_table(table)
    └── batch_insert(table, rows, city_tz)
```

**Why subprocess isolation:**  
`refactor_crypto` uses module-level global patterns (GlobalState, SRManager, cross state) inherited from main_crypto's architecture. Running pairs in-process causes state leakage between pairs even with manual reset. Each subprocess starts with a clean Python interpreter — zero bleed guaranteed. Proven in Phase 11 for multi-pair parity harness.

---

## 4. Data Flow: Per-Candle Processing

```
alldata[i] (one candle)
│
├── SR breach check: SRManager.breach(open, close)
│   → updates mainSR, nextR, nextS
│
├── Cross detection: cross_pure(alldata, i)
│   → detects MACD/Signal cross events
│   → stateless: no shared state between candles
│
├── CycleEngine.process_candle(candle_data)
│   │
│   ├── C1: detect entry signal
│   ├── C2: confirm signal
│   ├── C3: execute entry (sling/twin pattern)
│   ├── C4: manage position
│   ├── C5: detect exit signal
│   └── C6: close position
│   │
│   └── → updates Tracker/Track state
│
└── TrackerProcessor.process_active_tracks()
    → emits row dict for each closed/updated track
    → attaches AQSingleData initial state
    → appends to snapshot[]
```

---

## 5. Database Schema (verified)

All 6 base tables share the same schema. Timezone variants (`_utcmin3`, `_utcmin6`) are identical copies.

```sql
CREATE TABLE {pair}_result (
    pk              TEXT PRIMARY KEY,      -- composite: time_runts_MR_MCid_action_uuid8
    time            TIMESTAMP,             -- New York tz (UTC-5) by default
    crossnum        TEXT,                  -- e.g. "2xn2ndC", "n1stC", NULL
    mr              TEXT,                  -- Magnetic Route ID or "END" sentinel
    mc_id           CHAR(8),               -- 8-char lowercase hex UUID segment
    entrytype       TEXT,                  -- e.g. "C3(sling)"
    exittype        TEXT,                  -- e.g. "TP", "VOID"
    aqnum           NUMERIC,
    aqgtatype       TEXT,
    formula         TEXT,
    action          TEXT,                  -- "BUY", "SELL", "TP", "VOID"
    ms_cbs_tppdl    TEXT,
    cross_data      TEXT,
    open            DOUBLE PRECISION,
    close           DOUBLE PRECISION,
    bid             DOUBLE PRECISION,
    ask             DOUBLE PRECISION,
    macd            DOUBLE PRECISION,
    signal          DOUBLE PRECISION,
    mdl             INTEGER,
    pdl             INTEGER,
    mdh             INTEGER,
    pdh             INTEGER,
    route           TEXT,                  -- "Mag", "Cap", "F02", "F03"
    tppdlnum        TEXT,
    tppdltime       TIMESTAMP,
    aqsingledata    JSONB,                 -- deep copy of initial AQ state
    aqsingledataaqh JSONB,                 -- reserved (NULL in static mode)
    created_at      TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX ... ON ...(time DESC);
```

**Table → pair mapping:**
| Table | Pair | Platform | Currency |
|-------|------|----------|----------|
| `amarkets_eurusd_result` | aeth | amarkets | ETH-USD |
| `amarkets_usdcad_result` | abtc | amarkets | BTC-USD |
| `poly_eurusd_result`     | peth | poly     | ETH-USD |
| `poly_usdcad_result`     | pbtc | poly     | BTC-USD |
| `metaq_eurusd_result`    | fxeth | fx      | ETH-USD |
| `metaq_usdcad_result`    | fxbtc | fx      | BTC-USD |

---

## 6. Before vs After Refactoring

### Before (main_crypto — legacy monolith)

```
main1.py (WebSocket) → main2.py (DB globals) → main3.py (workers) → main4.py (orchestration)
     │                        │                        │
     ↓                        ↓                        ↓
modules/cycles/__init__.py (4,238 lines — ALL cycle logic in one file)
     │
     ├── Cross detection (hardcoded, global state)
     ├── C1-C6 state machine (if/elif chain, 1000+ lines)
     ├── Pattern matching: sling/twin/F02/F03
     ├── Route logic: Magnetic/Capacity
     ├── Track management: Tracker/Track classes
     └── Row emission: tableinfo(), tableinfoHC(), HCLatest()

modules/cycles/misc/aqsingle.py (2,105 lines — ALL AQ logic in one file)
     ├── dataTemp() — initial state factory (nested dict, 110 lines)
     ├── AQlogic() — AQ processing dispatch (600+ lines)
     └── VA0/VA1/VA2 counters, Xpip tracking, zone detection
```

**Problems:**
- Zero testability (4,238-line file cannot be unit tested meaningfully)
- Module-level global state requires subprocess isolation for multi-pair
- No type system — everything is raw dicts and string keys
- Zero documentation
- Impossible to refactor without full behavioral equivalence testing

### After (refactor_crypto — clean architecture)

```
runners/static_runner.py  (CLI, ProcessPoolExecutor, DB write)
        │
        └── subprocess: refactor_runner.py (per pair)
                │
                ├── indicators/base_indicator.py     (MACD/Signal — 1 file)
                ├── types_setup/managers/sr_manager.py (SR Manager — 1 file)
                ├── core/engine/cycle_engine.py      (C1-C6 engine — 1 file)
                │     ├── cycles/processors/         (5 processor files)
                │     ├── cycles/strategies/         (6 strategy files)
                │     └── cycles/validators/         (3 validator files)
                ├── aq/state/aq_single_state.py      (AQ initial state)
                └── database/handler.py              (DB write)

Modularity:  4,238-line monolith → 14+ focused files
Type system: Raw dicts → dataclasses + Pydantic models
Config:      Hardcoded → YAML-driven
Testing:     0 tests → 245 passing parity tests
```

---

## 7. Parity Status (Session 19)

| Metric | Value |
|--------|-------|
| Aeth parity | **100%** (Phase 11) |
| Test suite | **245 pass / 2 fail** (fxbtc only — main_crypto Magroute bug) |
| Pairs verified | 5/6 full parity; fxbtc refactor pipeline works independently |
| e2e DB write | **6/6 ✓, 5599 rows, 0 errors** |

---

## 8. Known Limitations (Static Mode)

| Item | Status | Phase |
|------|--------|-------|
| WebSocket live data feed | ❌ DEFERRED | Phase 13 |
| Kafka output (System B input) | ❌ DEFERRED | Phase 13 |
| AQ Single Story processing | ❌ DEFERRED | Phase 14 (System B) |
| AQ Set Story processing | ❌ DEFERRED | Phase 15 (System C) |
| Pipeline engine wiring | ❌ DEFERRED | Phase 13 |
| `fxbtc` main_crypto parity | ⚠️ BLOCKED | Cannot fix without modifying main_crypto monolith |

---

## 9. Quick Reference Commands

```bash
# Dry run — all 6 pairs, no DB
python -m refactor_crypto.runners.static_runner

# Smoke test — aeth only, 500 candles
python -m refactor_crypto.runners.static_runner --pairs aeth --max-candles 500

# Full run with DB write
db_user=<user> db_pass='' python -m refactor_crypto.runners.static_runner --db

# Apply migrations
db_user=<user> db_pass='' python -m refactor_crypto.database.migrations.run_migrations

# Check migration status
db_user=<user> db_pass='' python -m refactor_crypto.database.migrations.run_migrations --status

# Parity tests
pytest refactor_crypto/tests/test_parallel_parity.py --tb=no -q

# Aeth parity score
python refactor_crypto/tests/harness/diff_engine.py aeth
```
