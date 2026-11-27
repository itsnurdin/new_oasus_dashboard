# Data Flow — OASUS Trading System

**Last updated:** 2026-04-17 (Session 17 / Phase 10)

This document describes the end-to-end data flow through all three OASUS codebases,
before and after refactoring. For component ownership see COMPONENT-MAP.md; for
step-by-step candle processing see PROCESS-FLOW.md.

---

## 1. System Overview

```
External Data Sources (WebSocket / Kafka / PostgreSQL)
         │
         ▼
┌──────────────────────────────────────────────────────────────┐
│               OASUS Trading System                           │
│                                                              │
│  main_crypto/        ◄─ SOURCE OF TRUTH (legacy, running)   │
│  refactor_crypto/    ◄─ TARGET ARCH   (clean rewrite)       │
│  aq_flink_system/    ◄─ NEXT GEN      (Flink stream proc)   │
└──────────────────────────────────────────────────────────────┘
         │
         ▼
PostgreSQL (Transferdata_tablereal, set_story_summary)
```

---

## 2. Three Business Processes

### 2a. Main HLOC Processing (Primary)

```
Raw HLOC (6 currency-pairs) ──► per-pair pipeline
                                      │
         ┌────────────────────────────┘
         │  (runs in parallel for each pair)
         ▼
  Raw candle dict
  {o, c, h, l, v, t}
         │
         ▼
  bidask merge → {o,c,h,l,v,t, bidaskdata:[...]}
         │
         ▼
  MACD / Signal computation
  EMA12, EMA26, MACD, Signal
  → alldata[i]['macd'], alldata[i]['signal']
         │
         ▼
  SR Manager initialization
  setlines(sr_levels, alldata)
  → mainSR, nextR, nextS set per candle
         │
         ▼
  xlabel construction (NY timezone)
  → xlabels[i] = datetime objects
         │
         ▼
  Cross detection (per-pair stateless)
  cross(lastpoint, point) → -0.1|−1|0.1|1|False
         │
         ▼
  Cycle state machine (C1→C6)
  process() or CycleEngine.process_cycle()
  → cycle transitions, cross counters
         │
         ▼
  Track management (Tracker/Track lifecycle)
  tracker loop → HCLatest() / tableinfo() / tableinfoHC()
         │
         ▼
  Transferdata_tablereal row emission
  {time, crossnum, MR, MC_id, EntryType, formula,
   action, cross, open, close, bid, ask, macd, signal,
   mdl, pdl, mdh, pdh, route, TpPdLtype, TpPdLnum, TpPdLtime}
         │
         ▼
  PostgreSQL → Transferdata_tablereal table
```

### 2b. AQ Single Story (per pair)

```
Transferdata_tablereal
         │
         ▼
  VA counting (VA0, VA1, VA2)
  Xpip tracking
  Zone detection (Z0-Z6)
  AC (Auto-Close) logic
  AO (Auto-Open) logic
         │
         ▼
  AQ Single table per currency-pair (6 total)
  {currency, time, AQnum, AQGTAtype, VA0, VA1, VA2, Xpip, zone}
         │
         ▼
  PostgreSQL → aq_single_{currency} tables
```

### 2c. AQ Set Story (combined)

```
6× AQ Single tables
         │
         ▼
  GTA aggregation across all 6 currency-pairs
  BTSP / ATSP overlap detection
  Multileg entry/exit logic
  TSP_MANAGER global state coordination
         │
         ▼
  set_story_summary table
  {time, currency_set, GTA_type, entry, exit, overlap_type}
         │
         ▼
  PostgreSQL → set_story_summary
```

---

## 3. Data Flow: main_crypto (Legacy)

```
WebSocket feed (MT5 protocol)
         │ main1.py: process_message()
         ▼
alldata[i] = {v, vw, o, c, h, l, t, n}      # raw HLOC dict
         │ combineData() (pandas merge)
         ▼
alldata[i] += {bidaskdata: [[ask,bid,...], ...]}  # tick data merged
         │ writeRequiredProperties()
         ▼
alldata[i] += {macd, signal}                 # EMA12/26 → MACD/Signal
         │ xlabel_set()
         ▼
xlabels[i] = datetime (NY tz)                # candle timestamps
         │ types.initialize() = SRM.setlines()
         ▼
alldata[i] += {mainSR, nextR, nextS, ...}    # SR levels per candle
         │ modules.cycles.process()
         ▼
  ┌─────────────────────────────────────────┐
  │  modules/cycles/__init__.py             │
  │  (4,238 lines — THE MONOLITH)           │
  │                                         │
  │  for each candle:                       │
  │    ccross = cross(lastpoint, point)     │
  │    tandem logic                         │
  │    hardcode processing (hcao/hcac)      │
  │    tracker loop:                        │
  │      for j in tracker:                  │
  │        if j.isDone(): → HCLatest()      │
  │                          tableinfoHC()  │
  │        else:           → tableinfo()    │
  │    cycle status machine (C1→C6)        │
  └─────────────────────────────────────────┘
         │ LatestData → DataDetailTable_new()
         ▼
Transferdata_tablereal.append(row)
         │ main2.py: DatabaseHandler.insert_data()
         ▼
PostgreSQL (via psycopg2)
```

---

## 4. Data Flow: refactor_crypto (Clean Rewrite)

```
.npy data files (same march data as main_crypto)
         │ refactor_runner.load_march_ohlc()
         ▼
alldata[i] = {v, vw, o, c, h, l, t, n}
         │ combine_data_static() (pandas merge)
         ▼
alldata[i] += {bidaskdata}
         │ _stage_macd_signal()
         │ indicators/base_indicator.py
         │ writeRequiredProperties()
         ▼
alldata[i] += {macd, signal}
         │ _stage_sr_init()
         │ types_setup/managers/sr_manager.py
         │ SRManager().setlines()
         ▼
srm.mainSR, srm.nextR, srm.nextS
         │ _stage_cycle_engine()
         │ cross_pure() per candle
         ▼
cross_result = -0.1 | -1 | 0.1 | 1 | False
         │ ProcessingContext(point, lastpoint, srm, ...)
         ▼
ctx = ProcessingContext
         │ CycleEngine.process_cycle(ctx)
         ▼
  ┌─────────────────────────────────────────────────────┐
  │  core/engine/cycle_engine.py (Phase 4-7)            │
  │                                                     │
  │  1. Cross detection (from ctx.cross)                │
  │  2. Tandem logic                                    │
  │  3. [Hardcode processing — deferred Phase 8]        │
  │  4. [Cap/Mag track processing — deferred Phase 8]   │
  │  5. StatusProcessor.process_cycle_status()          │
  │     → C1→C6 transitions                            │
  │     → current_mp (MR counter)                      │
  │     → current_formula (twin/sling at C3/C4)        │
  │  6. Return cycle state dict                         │
  └─────────────────────────────────────────────────────┘
         │
         ▼
  ┌─────────────────────────────────────────────────────┐
  │  Phase 7 bridge (refactor_runner)                   │
  │                                                     │
  │  tracker_rows = engine.tracker_processor            │
  │      .process_active_tracks(cross, time, data, mr)  │
  │                                                     │
  │  if tracker_rows:  ← tracker-driven (target)        │
  │      rows_produced.extend(tracker_rows)             │
  │  elif cross_result:  ← fallback (current Phase 7)   │
  │      row = {cross-event row}                        │
  │      rows_produced.append(row)                      │
  └─────────────────────────────────────────────────────┘
         │
         ▼
snapshot = [_make_json_safe(row) for row in rows_produced]
         │ [future] DatabaseHandler
         ▼
PostgreSQL (Transferdata_tablereal)
```

---

## 5. Data Flow: aq_flink_system (Next Generation)

```
Kafka topics (6 currency-pairs, real-time)
  OR PostgreSQL tables (historical replay)
         │ aq_system/flink/sources/
         │ KafkaSource / PostgreSQLSource
         ▼
ProcessingRecord (Pydantic model)
  {currency, task, zone, timestamp, value, ...}
         │ Composite key routing: {currency}_{task}_{zone}
         ▼
  ┌────────────────────────────────────────────┐
  │  Zone-isolated Flink job                   │
  │  zone1 (UTC+0), zone2 (UTC+3), zone3(−3)  │
  │                                            │
  │  business_logic/                           │
  │    overlaps.py: BTSP/ATSP detection        │
  │    priority.py: norm/vGVA/AQH/eGVA/...    │
  │    interrupts.py: PreZone/PostZone         │
  │    state_management.py: TSP_MANAGER        │
  │    counters.py: VA counting               │
  │    eGVA_detection.py                       │
  └────────────────────────────────────────────┘
         │ aq_system/flink/sinks/
         ▼
  set_story_summary rows
         │ PostgreSQL sink
         ▼
PostgreSQL → set_story_summary table
```

---

## 6. Data Transformation: Key Fields

### HLOC candle dict evolution (main_crypto/refactor_crypto)

| Stage | Fields added |
|-------|-------------|
| Raw OHLC load | `o, c, h, l, v, vw, t, n` |
| Bidask merge | `bidaskdata: [[ask,bid,...],...]` |
| MACD/Signal | `macd, signal` (EMA12/26 based) |
| SR init | `mainSR, nextR, nextS` (per-candle SR levels) |
| Cross detection | `cross: -0.1/-1/0.1/1` (inferred from MACD/Signal crossover) |

### Transferdata_tablereal row format

| Field | Source | Phase available |
|-------|--------|----------------|
| `time` | `xlabels[i]` | Phase 0 |
| `open`, `close` | `point['o']`, `point['c']` | Phase 0 |
| `macd`, `signal` | `point['macd']`, `point['signal']` | Phase 0 |
| `bid`, `ask` | `bidaskdata[-1][1]`, `[0]` | Phase 2 |
| `mdl`, `pdl` | data (fC cross branch) | Phase 6+ tracker |
| `mdh`, `pdh` | data (sC cross branch) | Phase 6+ tracker |
| `cross` | `_cross_str(cross_result)` | Phase 4 |
| `crossnum` | raw cross float | Phase 4 |
| `MR` | `mr_field_value(current_mp)` | Phase 6 |
| `MC_id` | `track.id.split('-',1)[0]` | Phase 7 tracker |
| `formula` | `status_processor.current_formula` | Phase 5 |
| `EntryType`, `action` | track.data | Phase 7 tracker |
| `TpPdLtype/num/time` | track.data.TpPdLData | Phase 7 tracker |
| `route` | `_routecheck()` (almost always None) | Phase 7+ |

---

## 7. Cross Detection Detail

```
lastpoint['macd'] < lastpoint['signal']  AND
point['macd']    >=  point['signal']        → cross = -0.1  ("+1stC")

lastpoint['macd'] > lastpoint['signal']  AND
point['macd']    <=  point['signal']        → cross = 0.1   ("-2ndC")

... extended cross variants (-1, +1) based on MACD magnitude thresholds
```

Cross string encoding (all row builders):
| Raw float | Row string | Meaning |
|-----------|------------|---------|
| -0.1 | `"+1stC"` | Positive 1st cross (fC family) |
| -1 | `"-1stC"` | Negative 1st cross (fC family) |
| 0.1 | `"-2ndC"` | Negative 2nd cross (sC family) |
| 1 | `"+2ndC"` | Positive 2nd cross (sC family) |

---

## 8. SR Manager Data Flow

```
sr_levels = [1495.25, 1530.25, ..., 5012.27]   # 96 ETH levels

SRManager.setlines(sr_levels, alldata):
  for each candle → find closest SR level below close price
  alldata[i]['mainSR'] = closest level
  alldata[i]['nextR']  = next level up
  alldata[i]['nextS']  = next level down

SRManager.getPercentage(pct, nextS=False):
  nextS=False → mainSR + (nextR - mainSR) * pct   (upward reference)
  nextS=True  → mainSR - (mainSR - nextS) * pct   (downward reference)
  # Asymmetric! (L-034)
```

---

*See also:*
- [COMPONENT-MAP.md](COMPONENT-MAP.md) — what each file owns
- [PROCESS-FLOW.md](PROCESS-FLOW.md) — step-by-step per-candle processing
- [REFACTORING-DELTA.md](REFACTORING-DELTA.md) — phase-by-phase changes
