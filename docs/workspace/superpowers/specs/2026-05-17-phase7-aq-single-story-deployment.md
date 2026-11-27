# Phase 7 — AQ Single Story Full Local Deployment

**Date:** 2026-05-17
**Author:** Claude Code + nurdinhijra
**Status:** Approved — ready for implementation planning
**Scope:** Local-only (Docker Desktop), all 6 pairs, full A→B pipeline

---

## 1. Problem Statement

`refactor_aqsingle` (System B) has correct B4–B10 logic ported (473 tests passing) but produces **0 AQ detections** on any input because `process_orders` is always `None`. Root cause: the runner never collects `orders` (open positions) and `TPAction` (TP events) from the CycleEngine — these are the two mandatory inputs to `AQlogic()`.

The reference output from `main_crypto` (27,168 rows across 6 pairs) shows **83–87% rows should have AQ detections** (`cCycle` set, `Xpip` populated, `DomainName` set). Phase 7 closes this gap completely.

---

## 2. Parity Target

Ground truth lives in:
```
reference_static_data_aqsingle/
  amarkets_ethusd.csv   4,661 rows  87.4% AQ detected   (aeth)
  amarkets_btcusd.csv   4,465 rows  84.0% AQ detected   (abtc)
  fx_ethusd.csv         4,323 rows  86.9% AQ detected   (fxeth)
  fx_btcusd.csv         4,438 rows  83.1% AQ detected   (fxbtc)
  poly_ethusd.csv       4,411 rows  84.3% AQ detected   (peth)
  poly_btcusd.csv       4,871 rows  85.0% AQ detected   (pbtc)
  Total                27,168 rows
```

Phase 7 exit criteria:
- `cCycle` match ≥ 83% per pair
- `route_type` (blue/pink) 100% match on detected rows
- `GTAtype` match ≥ 90% on detected rows
- `Xpip` within ±0.01 tolerance where reference has a non-zero value
- All 473 + new tests green
- Kafka end-to-end latency < 500ms per candle on local Docker

---

## 3. Architecture — Full Local Stack

```
docker-compose.yml (Phase 7 local)
──────────────────────────────────────────────────────────────────
  zookeeper    :2181
  kafka        :9092   (KRaft or classic — single broker)
  redis        :6379   (System B state checkpoint)
  postgres     :5432   (System B output: aq_single_{pair})
  ─────────────────────────────────────────────────────────────
  (no separate containers for A/B workers in Phase 7 —
   they run as Python subprocesses to preserve test harness)
──────────────────────────────────────────────────────────────────

SYSTEM A  (refactor_crypto — subprocess per pair)
──────────────────────────────────────────────────────────────────
  Per-candle loop (existing):
    cross_pure()
    srm.breach()
    tracker_processor.process_active_tracks()
      │
      ├── NEW: OrdersAccumulator.intercept(action_row)
      │         → on MagBuy/BA/SA/FSA: accumulator.open(orderdata)
      │         → on RMS/TP/VOID:      accumulator.close(id_mag)
      │         → on TP prefix:        accumulator.tpaction_append(event)
      │
    cycle_engine.process_cycle()
      │
      ├── EXISTING (Phase 7a):  aq_engine.process(
      │     process_orders = accumulator.build_process_orders(candle),
      │     aq_data        = accumulator.build_aq_data(),
      │     aq_num         = accumulator.compute_aq_num(candle),
      │     timestamp      = current_time_dt,
      │     time_config    = PrePostRange(i),
      │   )
      │
      └── NEW (Phase 7b): KafkaProducer.send(
            topic = f"processed.{pair}",
            key   = pair,
            value = ProcessedMessage(ohlc, cycle_state,
                      orders_snapshot, tpaction_delta, time_config)
          )
──────────────────────────────────────────────────────────────────
              │  Kafka topic: processed.{pair}
              │  1 partition, key={pair}, 7-day retention
              ▼
SYSTEM B  (refactor_aqsingle — 6 KafkaConsumer workers)
──────────────────────────────────────────────────────────────────
  Per-message:
    1. Deserialize ProcessedMessage
    2. Rebuild AQ_data from orders_snapshot + tpaction_delta
    3. aq_engine.process(process_orders, aq_data, aq_num, ...)
    4. AQ state mutates: cCycle, Xpip, VA0/VA1/VA2, DomainName, GTAtype, route_type
    5. Redis HSET aq_state:{pair} (checkpoint every 10 candles)
    6. PostgreSQL INSERT aq_single_{pair}
    7. Kafka offset commit (after PG write success)
──────────────────────────────────────────────────────────────────
              │
              ▼
PARITY VERIFIER  (pytest)
──────────────────────────────────────────────────────────────────
  Compare PostgreSQL aq_single_{pair} vs reference CSV
  Per-row field assertions (cCycle, route_type, GTAtype, Xpip)
──────────────────────────────────────────────────────────────────
```

---

## 4. New Files and Modules

### 4.1 OrdersAccumulator
```
refactor_crypto/aq/orders/accumulator.py
```

Mirrors `main_crypto/modules/dummy.py:orders` + `TPAction` in `cycles/__init__.py`.

```
OrdersAccumulator
  ├── orders: list[dict]          mirrors dummy.py:orders global
  ├── tpaction: list[dict]        mirrors cycles/__init__.py:TPAction global
  ├── idn: int                    order ID counter
  ├── open(action_row, cycle_state) → None
  │     Trigger: action contains MagBuy / BA(o) / SA(o) / FSA(o)
  │     Build orderdata from tracker row fields
  │     Append to self.orders
  ├── close(id_mag) → None
  │     Trigger: action contains RMS / TP / VOID
  │     Remove matching order by orderdata.id_mag
  ├── append_tpaction(action_row, candle_time) → None
  │     Trigger: action starts with "TP"
  │     Append {"orders": f"TP_1x+_{id_mag}", "CloseTime": ts,
  │             "cMP": n, "lMP": n, "id_mag": id_mag}
  ├── build_aq_data(dataindex) → dict | None
  │     Mirrors comparer_part() output shape
  │     Returns None when self.orders is empty
  ├── build_process_orders(aq_data, candle) → dict | None
  │     Mirrors process_order(OAFactory(), ...) output shape
  │     Returns None when aq_data is None
  ├── compute_aq_num(aq_data, candle) → float
  │     Mirrors AQNumCheck(AQfn(...), ...)
  │     Returns 0.0 when no orders
  └── reset() → None
        Called between pair runs to prevent cross-pair contamination
```

### 4.2 PrePostRange helper
```
refactor_crypto/aq/orders/time_config.py
```

Ports `main_crypto/modules/cycles/__init__.py:PrePostRange(i)`.

Returns `SingletonAQtimeConfig`-shaped object with `PreAQrange` and `PostAQrange` tuples, computed from the candle's NY-timezone timestamp.

### 4.3 System B Kafka worker
```
refactor_aqsingle/workers/aq_single_worker.py
```

One file, runs as `python -m refactor_aqsingle.workers.aq_single_worker --pair aeth`.

```
AQSingleWorker(pair)
  ├── kafka_consumer: KafkaConsumer (group=f"aq-single-{pair}")
  ├── kafka_producer: KafkaProducer (topic=f"aq.single.{pair}")
  ├── aq_engine:      AQSingleEngine(pair)
  ├── redis_client:   Redis (checkpoint every N candles)
  ├── pg_writer:      PostgresWriter (table=f"aq_single_{pair}")
  └── run() → None
        while True:
          msg = consumer.poll(timeout=1.0)
          if msg:
            pm = ProcessedMessage.from_json(msg.value)
            aq_data = rebuild_aq_data(pm.orders_snapshot, pm.tpaction_delta)
            process_orders = rebuild_process_orders(aq_data, pm)
            aq_num = compute_aq_num(aq_data, pm)
            snapshot = aq_engine.process(
              row=pm.cycle_state,
              process_orders=process_orders,
              aq_data=aq_data,
              aq_num=aq_num,
              timestamp=pm.time,
              time_config=pm.time_config,
            )
            pg_writer.upsert(pm.candle_idx, pm.time, snapshot)
            if candle_idx % 10 == 0:
              redis_client.hset(f"aq_state:{pair}", ...)
            consumer.commit()
```

### 4.4 ProcessedMessage data class
```
refactor_crypto/aq/orders/message.py
```

Serializable dataclass for Kafka A→B transport. JSON-serializable, schema versioned.

### 4.5 Parity test suite
```
refactor_aqsingle/tests/test_parity_phase7.py
```

Reads reference CSVs, runs per-pair parity assertions against PostgreSQL output.

### 4.6 Docker infrastructure
```
docker/phase7/docker-compose.yml
docker/phase7/init-kafka-topics.sh
docker/phase7/init-postgres.sql
```

---

## 5. Kafka Topics

| Topic | Partitions | Key | Producer | Consumer |
|-------|-----------|-----|----------|----------|
| `processed.aeth` | 1 | `"aeth"` | System A | System B aeth worker |
| `processed.abtc` | 1 | `"abtc"` | System A | System B abtc worker |
| `processed.peth` | 1 | `"peth"` | System A | System B peth worker |
| `processed.pbtc` | 1 | `"pbtc"` | System A | System B pbtc worker |
| `processed.fxeth` | 1 | `"fxeth"` | System A | System B fxeth worker |
| `processed.fxbtc` | 1 | `"fxbtc"` | System A | System B fxbtc worker |
| `aq.single.aeth` | 1 | `"aeth"` | System B aeth | (future: System C) |
| ... × 6 | | | | |

Config: `retention.ms=604800000` (7 days), `compression.type=lz4`.

---

## 6. PostgreSQL Schema

```sql
-- Replicated per pair (6 tables)
CREATE TABLE aq_single_aeth (
    id            BIGSERIAL PRIMARY KEY,
    candle_idx    INTEGER       NOT NULL,
    time          TIMESTAMPTZ   NOT NULL,
    c_cycle       VARCHAR(8),
    gta_type      TEXT,
    domain_name   TEXT,
    v_gva_flag    BOOLEAN,
    xpip          DOUBLE PRECISION,
    va0_num       DOUBLE PRECISION,
    va1_num       DOUBLE PRECISION,
    va2_num       DOUBLE PRECISION,
    pre_total     DOUBLE PRECISION,
    post_total    DOUBLE PRECISION,
    max_cap       DOUBLE PRECISION,
    fra           DOUBLE PRECISION,
    cmr_id        INTEGER,
    cmc_id        TEXT,
    route_type    VARCHAR(8),
    set_prio_ts   DATE,
    mce_pre_zone  INTEGER   DEFAULT 0,
    mce_post_zone INTEGER   DEFAULT 0,
    aq_full_state JSONB,
    action        TEXT,
    mr            TEXT,
    mc_id         TEXT,
    aq_num        DOUBLE PRECISION,
    created_at    TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (candle_idx, time)
);
CREATE INDEX aq_single_aeth_time ON aq_single_aeth(time DESC);
```

---

## 7. Redis Checkpoint Schema

```
Key:   aq_state:{pair}            (e.g. aq_state:aeth)
Type:  HASH
Fields:
  candle_idx     last processed candle index
  time           last processed candle time
  state_json     JSON dump of AQSingleEngine._state
  kafka_offset   last committed Kafka offset
TTL:   none (persistent)
```

On B worker startup: load `state_json` → restore `aq_engine._state` → seek Kafka to `kafka_offset + 1`.

---

## 8. ProcessedMessage JSON Schema

```json
{
  "schema_version": 1,
  "pair": "aeth",
  "candle_idx": 223,
  "time": "2025-05-01 02:27:00",
  "ohlc": {
    "open": 1808.09, "high": 1808.50, "low": 1806.50, "close": 1806.95,
    "bid": null, "ask": null
  },
  "indicators": {
    "macd": -0.55042, "signal": -0.59,
    "pdh": 1819.0, "pdl": 1800.0, "mdh": 1818.0, "mdl": 1805.0,
    "main_sr": 1800.0, "next_r": 1830.0, "next_s": 1795.0
  },
  "cycle_state": {
    "cross": "-1stC", "crossnum": "n2ndC",
    "MR": "1", "MC_id": "f3381b28",
    "EntryType": null, "action": "MagBuy",
    "route": "2ndC:+ route:left", "formula": "-1", "status": 3
  },
  "orders_snapshot": [
    {
      "route": "2ndC:+ route:left",
      "i": 223, "id": 1,
      "cycle": ["C3", false],
      "c": 1806.95,
      "close": false, "void": false, "mC": false,
      "orderdata": {
        "id_mag": "f3381b28-94af-4576-9e2a-5b5cd713c9c9",
        "MRnum": 1, "cMP": 1, "lMP": 0,
        "AQ": {"BA": {"AQnum": 6.4, "type": "pink"}},
        "TpPdLData": {"TpPdL": "2", "time": "2025-05-01 02:27:00"}
      }
    }
  ],
  "tpaction_delta": [],
  "time_config": {
    "PreAQrange": ["2025-05-01 17:00:00", "2025-05-02 01:00:00"],
    "PostAQrange": ["2025-05-01 01:00:00", "2025-05-01 17:00:00"]
  }
}
```

**Invariants:**
- `orders_snapshot` = full current list (idempotent on replay)
- `tpaction_delta` = only NEW TP events this candle
- `time_config` computed per candle from NY-timezone timestamp

---

## 9. TDD Plan — Tests Written BEFORE Code

### Phase 7a tests (write first, run red, implement to green)

```
refactor_aqsingle/tests/test_orders_accumulator.py
  test_open_magbuy_appends_order
  test_close_rms_removes_order_by_id_mag
  test_tpaction_appended_on_tp_prefix
  test_snapshot_none_when_no_orders
  test_snapshot_shape_matches_comparer_part_output
  test_build_process_orders_returns_none_when_no_aq_data
  test_compute_aq_num_returns_float
  test_reset_clears_all_state
  test_cross_pair_no_contamination_after_reset

refactor_aqsingle/tests/test_parity_phase7.py
  class TestAQParityAeth:
    test_detection_rate_above_83pct
    test_route_type_matches_reference_100pct
    test_gtatype_matches_reference_90pct
    test_xpip_within_tolerance_where_set
    test_ccycle_matches_on_z1_rows
    test_ccycle_matches_on_z0_rows
    test_ccycle_matches_on_z3_rows
    test_ccycle_matches_on_z6_rows
  (× 6 pairs)

refactor_aqsingle/tests/test_kafka_integration.py
  test_single_candle_with_magbuy_produces_aq_detection
  test_replay_from_redis_checkpoint_produces_same_state
  test_kafka_offset_commit_after_pg_write
  test_worker_restart_resumes_from_checkpoint
```

### Phase 7b tests (Kafka integration, requires docker-compose up)
```
test_kafka_topic_created_on_startup
test_system_a_produces_processed_message_on_magbuy
test_system_b_consumes_and_writes_to_pg
test_end_to_end_aeth_10_candles_with_order
```

---

## 10. Implementation Phases

### Phase 7a — In-Process Wiring (target: AQ detections firing locally)

| Step | Task | File(s) | Gate |
|------|------|---------|------|
| 7a-1 | Study `dummy.py:open()` + `comparer_part()` output shape | read-only | — |
| 7a-2 | Write `test_orders_accumulator.py` (all red) | new test file | TDD rule |
| 7a-3 | Implement `OrdersAccumulator` | `refactor_crypto/aq/orders/accumulator.py` | tests green |
| 7a-4 | Write `PrePostRange` helper + tests | `refactor_crypto/aq/orders/time_config.py` | tests green |
| 7a-5 | Wire accumulator into `refactor_runner.py` per-candle loop | `refactor_runner.py` | 473 tests still pass |
| 7a-6 | Write `test_parity_phase7.py` Layer 3 tests (all red) | new test file | TDD rule |
| 7a-7 | Run pipeline on May 2025 data → measure AQ detection rate | `run_a_to_b_may2025.py` | ≥83% detected |
| 7a-8 | Tune until parity target met per pair | accumulator.py | 90%+ GTAtype match |
| 7a-9 | Write Phase 7a report | `docs/deployment/phase-reports/PHASE-B4-SESSION-7A-REPORT.md` | R9 rule |

### Phase 7b — Docker + Kafka Transport

| Step | Task | File(s) | Gate |
|------|------|---------|------|
| 7b-1 | Write `ProcessedMessage` dataclass + serialization tests | `message.py` | roundtrip test |
| 7b-2 | Write Kafka topic init script + docker-compose | `docker/phase7/` | `docker compose up` clean |
| 7b-3 | Add `KafkaProducer` to System A runner | `refactor_runner.py` | message arrives in topic |
| 7b-4 | Write `AQSingleWorker` skeleton + unit tests | `aq_single_worker.py` | worker starts cleanly |
| 7b-5 | Wire `AQSingleWorker.run()` — consume + process + pg_write | same | `test_kafka_integration.py` green |
| 7b-6 | Add Redis checkpoint write + restore on startup | `aq_single_worker.py` | restart test green |
| 7b-7 | Run 6-pair end-to-end: A produces → B consumes → PG | all | rows in PG |
| 7b-8 | Run `test_parity_phase7.py` against PG output | test file | ≥83% detection |
| 7b-9 | Write Phase 7b report | `docs/deployment/phase-reports/PHASE-B-SESSION-7B-REPORT.md` | R9 rule |

### Phase 7c — Dashboard + Validation

| Step | Task | File(s) | Gate |
|------|------|---------|------|
| 7c-1 | Add AQ detection rows to pipeline dashboard | `pipeline_dashboard/` | visual confirmed |
| 7c-2 | Add `/api/pair/{pair}/parity` endpoint comparing PG vs reference | backend | endpoint returns score |
| 7c-3 | Add parity score cards to dashboard frontend | frontend | numbers visible |
| 7c-4 | Update `docs/ECC/PROGRESS.md` | PROGRESS.md | R8 rule |
| 7c-5 | Write final Phase 7 session report | phase-reports/ | R9 rule |

---

## 11. Non-Negotiable Rules Applied

| Rule | How it applies in Phase 7 |
|------|--------------------------|
| R1: Never commit | Claude stages only, user commits after each sub-phase |
| R3: Never modify main_crypto | `dummy.py` + `aqsingle.py` — read-only source of truth |
| R5: Behavioral equivalence | All code verified against reference CSV field-by-field |
| R6: Composite key | Not applicable (Phase 7 uses pair + candle_idx as key) |
| R7: No destructive ops | `docker compose down` only, never `docker volume rm` without explicit OK |
| R8: Update PROGRESS.md | After Phase 7a complete + after Phase 7b complete |
| R9: Phase report | One report per sub-phase (7a, 7b) using TEMPLATE.md |

---

## 12. Acceptance Criteria (Exit Gate for Phase 7)

- [ ] `pytest refactor_aqsingle/tests/ refactor_crypto/tests/test_parallel_parity.py` — all pass (473+ tests)
- [ ] AQ detection rate per pair: ≥83% rows with `cCycle` set
- [ ] `route_type` (blue/pink) match vs reference: 100%
- [ ] `GTAtype` match vs reference: ≥90%
- [ ] `Xpip` value within ±0.01 where reference has non-zero value
- [ ] Kafka end-to-end: `processed.{pair}` → `aq.single.{pair}` in < 500ms (local)
- [ ] PostgreSQL `aq_single_{pair}` populated with 6-pair output
- [ ] Redis checkpoint: worker restart resumes without re-processing from candle 0
- [ ] All 247 existing System A parity tests still pass (no regression)
- [ ] `docs/ECC/PROGRESS.md` updated
- [ ] Phase 7a + 7b reports written in `docs/deployment/phase-reports/`

---

*Spec written: 2026-05-17. Implementation plan: see writing-plans output.*
