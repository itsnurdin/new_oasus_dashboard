# OASUS End-to-End System Design: A + B + C

**Date:** 2026-04-17  
**Author:** Claude Code + nurdinhijra  
**Version:** 1.0 — Production-grade architecture recommendation

---

## 0. Executive Summary: Current vs Target Deployment State

### System A (Main HLOC Processing) — refactor_crypto
| Layer | Status | Gap |
|-------|--------|-----|
| Business logic (cycle engine, routes, SR, cross) | **COMPLETE** — 100% aeth parity | — |
| Multi-pair isolation | **COMPLETE** — subprocess model in test harness | Must replicate in prod runner |
| WebSocket data source | **PARTIAL** — client exists, `run()` method missing | Need `run()` implementation |
| AQ single story engine | **STUB** — `single_engine.py` = 0 bytes | Phase 12+ work |
| Order execution | **ABSENT** | Not in scope for pure System A |
| Database write | **PARTIAL** — handler.py complete, schema not provisioned | Need migrations |
| Configuration values | **PARTIAL** — YAML files exist, many placeholders | Need real values |

**Verdict:** System A business logic is **production-verified** (parity harness). Full e2e runtime deployment is ~70% complete. WebSocket `run()`, DB schema, and real config values are the blocking gaps. AQ engines are Phase 12+ work (System B scope).

---

## 1. Three-System Architecture Overview

```
┌─────────────────────────────────────────────────────────────────┐
│  SYSTEM A — Main HLOC Processing                                │
│  "Refine raw market data into cycle signals"                    │
│                                                                 │
│  [WSS Feed] ──┬── aeth worker (CycleEngine) ──┐                │
│               ├── abtc worker (CycleEngine) ──┤                │
│               ├── fxeth worker (CycleEngine) ──┤               │
│               ├── fxbtc worker (CycleEngine) ──┼─→ Kafka       │
│               ├── peth worker (CycleEngine) ──┤   topics per   │
│               └── pbtc worker (CycleEngine) ──┘   pair         │
│  (6 processes, fully isolated, no shared state)                 │
└──────────────────────────────┬──────────────────────────────────┘
                               │ processed.{pair}
                               ▼
┌─────────────────────────────────────────────────────────────────┐
│  SYSTEM B — AQ Single Story                                     │
│  "Per-pair AQ variable tracking and story generation"           │
│                                                                 │
│  ┌─ processed.aeth ─→ aeth AQ worker (AQSingleEngine) ─→ aq.single.aeth ─┐ │
│  ├─ processed.abtc ─→ abtc AQ worker (AQSingleEngine) ─→ aq.single.abtc ─┤ │
│  ├─ processed.fxeth→ fxeth AQ worker (AQSingleEngine) ─→ aq.single.fxeth─┤ │
│  ├─ processed.fxbtc→ fxbtc AQ worker (AQSingleEngine) ─→ aq.single.fxbtc─┤ │
│  ├─ processed.peth ─→ peth AQ worker (AQSingleEngine) ─→ aq.single.peth ─┤ │
│  └─ processed.pbtc ─→ pbtc AQ worker (AQSingleEngine) ─→ aq.single.pbtc ─┘ │
│  (6 consumers, each ISOLATED — no cross-pair state leakage)     │
└──────────────────────────────┬──────────────────────────────────┘
                               │ aq.single.{pair} × 6
                               ▼
┌─────────────────────────────────────────────────────────────────┐
│  SYSTEM C — AQ Set Story                                        │
│  "Cross-pair aggregation into unified set story"                │
│                                                                 │
│  aq.single.aeth  ─┐                                            │
│  aq.single.abtc  ─┤                                            │
│  aq.single.fxeth ─┼─→ SetStoryAggregator (TSP_MANAGER) ─→ PostgreSQL │
│  aq.single.fxbtc ─┤   (SINGLE process, owns global state)      │
│  aq.single.peth  ─┤                                            │
│  aq.single.pbtc  ─┘                                            │
└─────────────────────────────────────────────────────────────────┘
```

**Fan-out:** A → B (1 topic per pair → 6 independent consumers)  
**Fan-in:** B → C (6 topics → 1 aggregator)

---

## 2. System A — Main HLOC Processing

### 2.1 Responsibility

Transform raw HLOC candle data from 6 live market feeds into cycle-annotated rows:
- PDH/PDL/MDH/MDL secondary indicators
- MACD + Signal
- SR level mapping (mainSR, nextR, nextS)
- Cycle state machine (C1→C6)
- Cross detection (fC/sC/twin/sling/F02/F03)
- Route (Magnetic / Capacity / MISC_MAGROUTE branches)
- Track lifecycle (Tracker → TrackerProcessor → row emission)

### 2.2 Process Isolation Model

**CRITICAL:** Each pair MUST run in its own process. The main_crypto monolith (the source of truth we are mirroring) has 30+ module-level globals. Phase 11 proved that in-process pair sequencing causes state contamination.

**Pattern: ProcessPoolExecutor, 6 workers**

```
PairWorker(pair="aeth")  ← own Python interpreter
PairWorker(pair="abtc")  ← own Python interpreter
PairWorker(pair="fxeth") ← own Python interpreter
PairWorker(pair="fxbtc") ← own Python interpreter
PairWorker(pair="peth")  ← own Python interpreter
PairWorker(pair="pbtc")  ← own Python interpreter
```

Zero shared memory between workers. Communication only via Kafka.

### 2.3 Data Flow (per pair)

```
WebSocket (Alpaca/FX/Polygon)
         │
         ▼
   WSSClient.receive()
         │ HLOC candle dict
         ▼
   DataService.merge_bidask()    ← secondary indicators (PDH/PDL/MDH/MDL)
         │
         ▼
   IndicatorCalculator            ← MACD, Signal, EMA
         │
         ▼
   SRManager.setlines()           ← mainSR, nextR, nextS
         │
         ▼
   CycleEngine.process_cycle()    ← C1→C6, cross detection, route
         │ list[dict] rows
         ▼
   TrackerProcessor               ← per-track row emission
         │ list[ProcessedRow]
         ▼
   KafkaProducer → topic: processed.{pair}
```

### 2.4 Technology Stack (System A)

| Component | Technology | Rationale |
|-----------|-----------|-----------|
| Data ingestion | WebSocket (asyncio) | Real-time HLOC feed |
| Parallelism | `multiprocessing.Process` or `ProcessPoolExecutor` | Process isolation (not thread — GIL + module state) |
| Inter-system queue | Apache Kafka | Durable, ordered, replayable — decouples A from B |
| State (per worker) | In-memory (Python objects) | Cycle state lives in CycleEngine instance |
| Config | YAML + env vars | `refactor_crypto/config/*.yaml` |
| Monitoring | Prometheus client (push per candle) | Candle rate, row emission rate, lag |
| Deployment | Docker container per pair × 6 | Hard isolation; independent restart |

### 2.5 Kafka Topic Schema: `processed.{pair}`

```json
{
  "pair": "aeth",
  "candle_idx": 1423,
  "time": "2025-01-15T14:30:00",
  "open": 3142.5,
  "high": 3148.2,
  "low": 3139.1,
  "close": 3145.8,
  "cross": "fC",
  "crossnum": "n1stC",
  "EntryType": "BUY",
  "ExitType": null,
  "route": "MAGROUTE",
  "MR": 2,
  "MC_id": "5c084a3b",
  "formula": "F02",
  "AQSingleData": { ... },
  "mainSR": 3100.0,
  "nextR": 3200.0,
  "nextS": 3000.0,
  "pdh": 3160.0,
  "pdl": 3090.0,
  "mdh": 3155.0,
  "mdl": 3095.0,
  "macd": 12.4,
  "signal": 11.8
}
```

**Kafka key:** `{pair}` (ensures all messages for a pair go to same partition → ordering guaranteed)  
**Partitions:** 1 per pair topic (6 topics × 1 partition = simple)  
**Retention:** 7 days (allow B to replay if it falls behind)

### 2.6 Deployment Topology (System A)

```
┌─────────────── Kubernetes Namespace: system-a ────────────────┐
│                                                               │
│  Pod: hloc-aeth    [CycleEngine + KafkaProducer]             │
│  Pod: hloc-abtc    [CycleEngine + KafkaProducer]             │
│  Pod: hloc-fxeth   [CycleEngine + KafkaProducer]             │
│  Pod: hloc-fxbtc   [CycleEngine + KafkaProducer]             │
│  Pod: hloc-peth    [CycleEngine + KafkaProducer]             │
│  Pod: hloc-pbtc    [CycleEngine + KafkaProducer]             │
│                                                               │
│  ConfigMap: pair-config (platform, symbol, SR levels)         │
│  Secret: wss-credentials, kafka-bootstrap-servers            │
└───────────────────────────────────────────────────────────────┘
```

**Restart policy:** `Always` — if a pair worker crashes, only that pair restarts (others unaffected)  
**Resources:** 256MB RAM / 0.5 CPU per pod × 6 = 1.5GB RAM / 3 CPU total

### 2.7 What Is Still Missing for System A Production

| Gap | File | Effort |
|-----|------|--------|
| `WSClient.run()` method | `refactor_crypto/websocket/client.py` | ~2h |
| DB migrations (schema) | New: `refactor_crypto/database/migrations/` | ~3h |
| Real config values (WSS endpoints, Kafka) | `refactor_crypto/config/*.yaml` | ~1h |
| `orchestrator.py` completion | `refactor_crypto/application/services/orchestrator.py` | ~4h |
| Docker entrypoint per pair | New: `docker/Dockerfile.hloc` | ~1h |
| Health endpoint | New: `refactor_crypto/application/health.py` | ~1h |

---

## 3. System B — AQ Single Story

### 3.1 Responsibility

For each pair independently:
- Consume `processed.{pair}` rows from Kafka
- Run AQ Single Story logic: VA0/VA1/VA2 counting, Xpip tracking, zone detection (Z0-Z6)
- Detect AC (Auto-Close) and AO (Auto-Open) events
- Track GTA (single) per-pair
- Emit AQ single story rows to `aq.single.{pair}`
- Write to PostgreSQL `aq_single_{pair}` table

### 3.2 Isolation Requirement

**Each pair's AQ Single Story state is COMPLETELY INDEPENDENT.** There is NO cross-pair state in System B. The 6 pair workers are stateless replicas of the same class, each with separate:
- VA0/VA1/VA2 counters
- Xpip state
- Zone context (Z0-Z6)
- GTA single state
- AQSingleData dict

This mirrors `main_crypto/modules/cycles/misc/aqsingle.py` — one instance per currency.

### 3.3 Data Flow (per pair)

```
Kafka topic: processed.{pair}
         │
         ▼
   KafkaConsumer (group: aq-single-{pair})
         │ ProcessedRow
         ▼
   AQSingleEngine.process()        ← main refactoring target
         │   ├── VA counting (VA0_ct, VA1_ct, VA2_ct)
         │   ├── Xpip tracking
         │   ├── Zone detection (Z0-Z6)
         │   ├── eGVA detection (vGVAFlag || DomainName=='eGVA' || cCycle=='Z6')
         │   ├── PreZone/PostZone gating (17:00-00:59 vs 01:00-16:59)
         │   ├── AC/AO event detection
         │   └── GTA single update
         │ AQSingleRow
         ▼
   KafkaProducer → topic: aq.single.{pair}
         │
         ▼
   PostgreSQL → table: aq_single_{pair}
```

### 3.4 Technology Stack (System B)

| Component | Technology | Rationale |
|-----------|-----------|-----------|
| Input source | Kafka consumer | Reliable, replayable, ordered |
| Processing | Python asyncio (single thread per pair) | AQ state must be sequential — no concurrency within a pair |
| State storage | In-memory (AQSingleEngine instance) | All state fits in RAM; rebuilt from Kafka replay on restart |
| State checkpoint | Redis HASH per pair (snapshot every N rows) | Fast restart without full replay |
| Output queue | Kafka (`aq.single.{pair}`) | Decouples B from C |
| Persistent output | PostgreSQL | Historical AQ single story per pair |
| Deployment | Docker container per pair × 6 | Same isolation as System A |

### 3.5 AQSingleEngine — Refactoring Source

**Source (READ-ONLY):** `main_crypto/modules/cycles/misc/aqsingle.py` (2,105 lines)

Key functions to port:
```
dataTemp()          → AQSingleState.data_temp()  [DONE — Phase 9]
AQlogic()           → AQSingleEngine.process()   [STUB — Phase 12+]
AQcounting()        → AQSingleEngine._count_va()
AQZoneDetect()      → AQSingleEngine._detect_zone()
AQsetGTA()          → AQSingleEngine._update_gta()
```

**Phase 9 completed:** `AQSingleState.data_temp()` — initial state factory, verified against main_crypto.  
**Phase 12+ needed:** Full `AQlogic()` port.

### 3.6 Kafka Topic Schema: `aq.single.{pair}`

```json
{
  "pair": "aeth",
  "time": "2025-01-15T14:30:00",
  "VA0_ct": 3,
  "VA1_ct": 1,
  "VA2_ct": 0,
  "Xpip": 14.5,
  "zone": "Z1",
  "eGVA": false,
  "PreZone": false,
  "AC": null,
  "AO": null,
  "GTA_single": { "type": "F02", "status": "active" },
  "DomainName": "norm",
  "AQSingleData": { "AQcnt": {...}, "route": {...}, ... },
  "route_src": "MAGROUTE",
  "formula_src": "F02",
  "MC_id_src": "5c084a3b"
}
```

---

## 4. System C — AQ Set Story

### 4.1 Responsibility

- Consume ALL 6 `aq.single.{pair}` topics simultaneously
- Run AQ Set Story logic via TSP_MANAGER global
- Compute GTA (set) — multileg aggregation across all pairs
- Write to PostgreSQL `set_story_summary`

### 4.2 CRITICAL: TSP_MANAGER Is a Singleton

**TSP_MANAGER** holds the global state for ALL 6 charts simultaneously. Unlike Systems A and B, System C cannot be parallelized at the top level — it is inherently a single-process aggregator. This is the architectural fan-in point.

```python
# Correct model for System C:
tsp_manager = TSPManager()  # ONE instance, sees all 6 pairs

while True:
    for pair in ["aeth", "abtc", "fxeth", "fxbtc", "peth", "pbtc"]:
        row = consumer[pair].poll()
        if row:
            tsp_manager.update(pair, row)  # Checks BTSP/ATSP across all pairs
    
    set_story = tsp_manager.compute_set_story()
    if set_story:
        db.write(set_story)
```

### 4.3 Data Flow (System C)

```
aq.single.aeth  ─┐
aq.single.abtc  ─┤
aq.single.fxeth ─┼─→ [Consumer Group: set-story] ─→ TSP_MANAGER ─→ SetStoryEngine
aq.single.fxbtc ─┤                                        │
aq.single.peth  ─┤                                        ├── BTSP detection (norm/vGVA/AQH/eGVA/WNV/safe/ghost/isoReg)
aq.single.pbtc  ─┘                                        ├── ATSP detection
                                                           ├── Priority resolution
                                                           ├── Interrupt handling
                                                           ├── Overlap detection (PreZone/PostZone)
                                                           └── GTA set aggregation
                                                                    │
                                                                    ▼
                                                          PostgreSQL: set_story_summary
```

### 4.4 Message Ordering: The Alignment Problem

**Problem:** 6 Kafka consumers deliver messages at different rates. How do we know when we have a complete "snapshot" of all 6 pairs at timestamp T?

**Solution: Watermark-based alignment**

```
Each aq.single.{pair} message carries a timestamp.
SetStoryAggregator buffers until all 6 pairs have emitted for timestamp T.
Then fires SetStoryEngine for timestamp T with aligned 6-row batch.

Timeout: if one pair is silent for > 30s, use last known state.
```

This is exactly what Apache Flink's windowing + watermarks solve natively — which is why `aq_flink_system` chose Flink for the set story layer.

### 4.5 Technology Stack (System C)

| Component | Technology | Rationale |
|-----------|-----------|-----------|
| Input source | Kafka consumer (6 topics, 1 consumer group) | Sequential consumption with ordering |
| Processing | Apache Flink OR Python asyncio | Flink preferred (watermarks, exactly-once) |
| Alignment | Flink CoProcessFunction / tumbling window | Aligns 6 streams by timestamp |
| State | Flink RocksDB backend | Survives restarts, handles large state |
| Output | PostgreSQL `set_story_summary` | Durable results |
| Deployment | Single Flink job (or single Python process) | Cannot distribute — TSP_MANAGER is global |

**Why Flink is recommended for System C:**
- Built-in watermark handling aligns 6 streams cleanly
- Exactly-once semantics prevent duplicate set story rows
- RocksDB state backend survives pod restarts
- Already implemented in `aq_flink_system/` — reuse that work

---

## 5. Complete Integration Architecture

### 5.1 Full Stack Diagram

```
                    ┌─────── EXTERNAL FEEDS ──────┐
                    │ Alpaca WSS  │ FX Broker WSS │ Polygon WSS │
                    └─────┬───────┴───────┬────────┴──────┬──────┘
                          │               │               │
                          ▼               ▼               ▼
               ┌─── SYSTEM A (refactor_crypto) ────────────────────────┐
               │  6 × Docker pods (one per pair, fully isolated)        │
               │                                                         │
               │  hloc-aeth  hloc-abtc  hloc-fxeth  hloc-fxbtc  ...    │
               │  ┌──────────────────────────────────────────────┐      │
               │  │  WSS → DataService → CycleEngine → Tracker   │      │
               │  └──────────────────────────────────────────────┘      │
               └──────────────────────┬────────────────────────────────┘
                                      │ Kafka: processed.{pair}
                                      ▼
               ┌─── SYSTEM B (refactor_crypto AQ) ──────────────────────┐
               │  6 × Docker pods (one per pair, fully isolated)          │
               │                                                           │
               │  aq-aeth  aq-abtc  aq-fxeth  aq-fxbtc  aq-peth  aq-pbtc │
               │  ┌─────────────────────────────────────────────────┐     │
               │  │  Kafka → AQSingleEngine → VA/Xpip/Zone/GTA/AC  │     │
               │  └─────────────────────────────────────────────────┘     │
               └──────────────────────┬─────────────────────────────────┘
                                      │ Kafka: aq.single.{pair}
                                      ▼
               ┌─── SYSTEM C (aq_flink_system) ─────────────────────────┐
               │  Single Flink job (or Python process)                    │
               │                                                           │
               │  ┌───────────────────────────────────────────────────┐  │
               │  │  6 Kafka Consumers → Watermark Align → TSP_MANAGER │  │
               │  │  → SetStoryEngine → PostgreSQL set_story_summary   │  │
               │  └───────────────────────────────────────────────────┘  │
               └────────────────────────────────────────────────────────┘
                                      │
                                      ▼
               ┌────── OBSERVABILITY ───────────────────────────────────┐
               │  Prometheus + Grafana                                   │
               │  • Candles/s per pair (System A lag)                   │
               │  • VA0/VA1/VA2 event rate (System B throughput)         │
               │  • Set story lag (System C alignment gap)              │
               │  • Kafka consumer lag (each pair)                      │
               │  • Pod restarts (alert on > 2 in 5min)                 │
               └────────────────────────────────────────────────────────┘
```

### 5.2 Full Technology Stack

| Layer | Technology | Version | Used By |
|-------|-----------|---------|---------|
| Language | Python | 3.11+ | A, B, C |
| Async I/O | asyncio + uvloop | latest | A, B |
| Stream processing | Apache Flink | 1.18+ | C |
| Message bus | Apache Kafka | 3.6+ | A→B, B→C |
| Kafka client (Python) | confluent-kafka | 2.4+ | A, B |
| State checkpoint | Redis | 7.2+ | B (pair snapshots) |
| Persistent storage | PostgreSQL | 15+ | A (optional), B, C |
| Postgres driver | psycopg3 (asyncpg fallback) | 3.1+ | A, B, C |
| Flink state backend | RocksDB | embedded | C |
| Container runtime | Docker | 25+ | All |
| Orchestration | Kubernetes | 1.28+ | All |
| Service mesh | — (start without) | — | Future |
| Monitoring | Prometheus + Grafana | latest | All |
| Log aggregation | Loki + Grafana | latest | All |
| Config management | Helm charts + ConfigMaps | — | All |
| Secrets management | Kubernetes Secrets / HashiCorp Vault | — | All |
| CI/CD | GitHub Actions | — | All |

---

## 6. Data Contracts Between Systems

### 6.1 System A → B Contract (ProcessedRow)

The Kafka schema in section 2.5 is the contract. Key invariants:
- `pair` is always one of: `{aeth, abtc, fxeth, fxbtc, peth, pbtc}`
- `time` is ISO-8601 UTC
- `cross` is `"fC"`, `"sC"`, or `false`
- `MC_id` matches `^[0-9a-f]{8}$` when present
- `AQSingleData` always present (initial state from `AQSingleState.data_temp()`)
- `route` is one of the defined MR codes or `null`

**Schema validation:** Use `pydantic` `ProcessedRow` model in System B consumer — reject invalid messages to dead-letter topic.

### 6.2 System B → C Contract (AQSingleRow)

The Kafka schema in section 3.6 is the contract. Key invariants:
- One message per pair per candle (strictly sequential within a pair)
- `time` matches the source ProcessedRow time
- `zone` is one of: `Z0, Z1, Z1.1, Z3, Z6`
- `DomainName` is one of BTSP types: `norm, vGVA, AQH, eGVA, WNV, safe, ghost, isoReg`
- `GTA_single` is null when no active GTA

**Schema evolution:** Add fields as new versions — never remove or rename. System C must tolerate unknown fields.

---

## 7. Fault Tolerance and Recovery

### 7.1 System A — Worker Crash

```
Scenario: hloc-aeth pod crashes mid-candle

Recovery:
1. Kubernetes restarts pod (RestartPolicy: Always)
2. WSSClient reconnects to Alpaca WebSocket
3. CycleEngine re-initializes from empty state
4. Processes missed candles (WebSocket replay or skip)
5. Continues emitting to processed.aeth

Impact: aeth rows have a gap; other 5 pairs unaffected
```

**Mitigation:** On startup, bootstrap CycleEngine state from last N rows in `processed.aeth` (read-back from Kafka).

### 7.2 System B — Consumer Crash

```
Scenario: aq-aeth pod crashes mid-processing

Recovery:
1. Kubernetes restarts pod
2. KafkaConsumer resumes from last committed offset
3. AQSingleEngine re-initializes from Redis checkpoint
4. Replays any uncommitted messages from Kafka (max: checkpoint interval)
5. Continues emitting to aq.single.aeth

Impact: At-least-once delivery — exactly-once via idempotent Postgres upsert
```

**Checkpoint interval:** Commit Kafka offset + Redis snapshot every 10 rows.

### 7.3 System C — Aggregator Crash

```
Scenario: Flink job crashes

Recovery:
1. Flink JobManager restarts job from last checkpoint
2. RocksDB state restored (TSP_MANAGER state)
3. Kafka consumers resume from last checkpoint offset
4. Processing continues exactly where it left off (exactly-once)

Impact: Output gap of < checkpoint interval (default: 30s)
```

**Why Flink is critical here:** Python asyncio cannot provide exactly-once semantics for multi-stream aggregation. Flink's checkpointing makes System C the most resilient component.

---

## 8. Database Schema

### 8.1 System A Output (optional — for debugging/replay)

```sql
CREATE TABLE hloc_processed (
    id          BIGSERIAL PRIMARY KEY,
    pair        VARCHAR(8)  NOT NULL,
    time        TIMESTAMPTZ NOT NULL,
    candle_idx  INTEGER     NOT NULL,
    cross       VARCHAR(4),
    crossnum    VARCHAR(16),
    route       VARCHAR(32),
    mr          SMALLINT,
    mc_id       CHAR(8),
    formula     VARCHAR(8),
    entry_type  VARCHAR(8),
    exit_type   VARCHAR(8),
    macd        DOUBLE PRECISION,
    signal      DOUBLE PRECISION,
    main_sr     DOUBLE PRECISION,
    next_r      DOUBLE PRECISION,
    next_s      DOUBLE PRECISION,
    pdh         DOUBLE PRECISION,
    pdl         DOUBLE PRECISION,
    mdh         DOUBLE PRECISION,
    mdl         DOUBLE PRECISION,
    aq_data     JSONB,
    created_at  TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX hloc_processed_pair_time ON hloc_processed(pair, time DESC);
```

### 8.2 System B Output

```sql
CREATE TABLE aq_single (
    id          BIGSERIAL PRIMARY KEY,
    pair        VARCHAR(8)  NOT NULL,
    time        TIMESTAMPTZ NOT NULL,
    va0_ct      SMALLINT    NOT NULL DEFAULT 0,
    va1_ct      SMALLINT    NOT NULL DEFAULT 0,
    va2_ct      SMALLINT    NOT NULL DEFAULT 0,
    xpip        DOUBLE PRECISION,
    zone        VARCHAR(4),
    egva        BOOLEAN     NOT NULL DEFAULT FALSE,
    pre_zone    BOOLEAN     NOT NULL DEFAULT FALSE,
    ac_event    JSONB,
    ao_event    JSONB,
    gta_single  JSONB,
    domain_name VARCHAR(16),
    aq_data     JSONB,
    created_at  TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX aq_single_pair_time ON aq_single(pair, time DESC);
CREATE UNIQUE INDEX aq_single_pair_time_uniq ON aq_single(pair, time);
```

### 8.3 System C Output

```sql
CREATE TABLE set_story_summary (
    id              BIGSERIAL PRIMARY KEY,
    time            TIMESTAMPTZ NOT NULL UNIQUE,
    gta_set         JSONB,
    btsp_type       VARCHAR(16),
    atsp_type       VARCHAR(16),
    priority_pair   VARCHAR(8),
    interrupt_pair  VARCHAR(8),
    overlap_pairs   VARCHAR(8)[],
    zone_snapshot   JSONB,
    all_singles     JSONB,
    created_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX set_story_time ON set_story_summary(time DESC);
```

---

## 9. Deployment: Docker + Kubernetes

### 9.1 Docker Images

```
oasus/hloc-worker:latest    ← System A (refactor_crypto)
oasus/aq-single:latest      ← System B (refactor_crypto AQ)  
oasus/aq-set-flink:latest   ← System C (aq_flink_system)
```

### 9.2 Kubernetes Deployment (System A example)

```yaml
# k8s/system-a/hloc-deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: hloc-aeth
  namespace: oasus
spec:
  replicas: 1  # ALWAYS 1 — no horizontal scaling (stateful cycle engine)
  selector:
    matchLabels:
      app: hloc-aeth
  template:
    metadata:
      labels:
        app: hloc-aeth
    spec:
      containers:
      - name: hloc-aeth
        image: oasus/hloc-worker:latest
        env:
        - name: PAIR
          value: "aeth"
        - name: KAFKA_BOOTSTRAP
          valueFrom:
            secretKeyRef:
              name: kafka-creds
              key: bootstrap-servers
        - name: WSS_API_KEY
          valueFrom:
            secretKeyRef:
              name: alpaca-creds
              key: api-key
        resources:
          requests:
            memory: "256Mi"
            cpu: "250m"
          limits:
            memory: "512Mi"
            cpu: "500m"
        livenessProbe:
          httpGet:
            path: /health
            port: 8080
          initialDelaySeconds: 10
          periodSeconds: 30
        readinessProbe:
          httpGet:
            path: /ready
            port: 8080
          initialDelaySeconds: 5
          periodSeconds: 10
```

Repeat for each of the 6 pairs (aeth, abtc, fxeth, fxbtc, peth, pbtc).

---

## 10. Observability

### 10.1 Key Metrics (Prometheus)

```python
# System A metrics
hloc_candles_total{pair}           # Counter: candles processed
hloc_rows_emitted_total{pair}      # Counter: rows emitted to Kafka
hloc_cycle_state{pair,state}       # Gauge: current C1-C6 state
hloc_wss_lag_seconds{pair}         # Gauge: WebSocket latency
hloc_last_candle_timestamp{pair}   # Gauge: detect stale feeds

# System B metrics
aq_single_rows_total{pair}         # Counter: rows processed
aq_va0_events{pair}                # Counter: VA0 increments
aq_va1_events{pair}                # Counter: VA1 increments
aq_va2_events{pair}                # Counter: VA2 increments
aq_kafka_consumer_lag{pair}        # Gauge: consumer lag

# System C metrics
set_story_rows_total               # Counter: set story rows written
set_story_alignment_gap_ms         # Histogram: watermark alignment delay
set_story_btsp_type{type}          # Counter: by BTSP type
flink_checkpoint_duration_ms       # Histogram: Flink checkpoint latency
```

### 10.2 Alerts

| Alert | Condition | Severity |
|-------|-----------|---------|
| Pair feed stale | `hloc_last_candle_timestamp{pair}` > 5min ago | CRITICAL |
| Consumer lag high | `aq_kafka_consumer_lag{pair}` > 1000 | WARNING |
| Pod restart loop | Pod restarts > 3 in 10min | CRITICAL |
| Set story gap | No set_story row for > 10min | WARNING |
| Flink checkpoint fail | Checkpoint failure count > 0 | CRITICAL |

---

## 11. Implementation Roadmap

### Immediate (unblock System A production)
| Task | Est. | Phase |
|------|------|-------|
| `WSClient.run()` WebSocket method | 2h | 12 |
| DB migrations (hloc_processed, aq_single, set_story_summary) | 3h | 12 |
| `orchestrator.py` complete wiring | 4h | 12 |
| Docker entrypoints + K8s manifests | 4h | 12 |
| Health check endpoint | 1h | 12 |

### Short-term (System B)
| Task | Est. | Phase |
|------|------|-------|
| Port `AQlogic()` from aqsingle.py | 8h | 13 |
| Port `AQcounting()` (VA0/VA1/VA2) | 4h | 13 |
| Port `AQZoneDetect()` (Z0-Z6) | 3h | 13 |
| Port `AQsetGTA()` (GTA single) | 3h | 13 |
| System B Kafka consumer + producer | 2h | 13 |
| Redis checkpoint for System B | 2h | 13 |

### Medium-term (System C + Parity expansion)
| Task | Est. | Phase |
|------|------|-------|
| Wire aq_flink_system to System B Kafka output | 4h | 14 |
| Row timing fix for BTC/poly pairs (abtc/peth/pbtc) | 6h | 12 |
| SetStoryEngine: TSP_MANAGER port | 8h | 14 |
| End-to-end integration test (A → B → C with real data) | 6h | 14 |

---

## 12. Summary: Technology Decision Matrix

| Decision | Choice | Alternative Considered | Reason |
|----------|--------|----------------------|--------|
| A→B transport | Kafka | Direct gRPC | Kafka allows B restart without A knowing; replayable |
| B→C transport | Kafka | Kafka Streams | Same replay benefit; Flink reads Kafka natively |
| System A parallelism | `multiprocessing.Process` | `threading` / `asyncio.gather` | Process isolation is mandatory (module-level globals) |
| System B parallelism | Docker per pair | Single multi-threaded process | Same isolation requirement; independent failure |
| System C engine | Apache Flink | Python asyncio aggregator | Flink watermarks solve stream alignment cleanly |
| State persistence (B) | Redis | PostgreSQL | Redis snapshots are fast; PG is for durable output only |
| State persistence (C) | RocksDB via Flink | Redis | Flink manages it; exactly-once checkpointing |
| Database | PostgreSQL | ClickHouse / TimescaleDB | Already in stack; familiar; TimescaleDB worth adding later |
| Deployment | Kubernetes | Docker Compose | K8s provides restart policies, health probes, secrets |

---

*Document created: 2026-04-17 Session 18. Next update: after Phase 12 (row timing fix + System A e2e).*
