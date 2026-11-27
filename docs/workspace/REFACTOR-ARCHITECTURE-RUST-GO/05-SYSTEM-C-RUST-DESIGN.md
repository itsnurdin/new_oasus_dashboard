# 05 — System C (AQ Set Story) — Rust Design

**Mission:** Aggregate 6 `aq.single.{pair}` streams into a unified Set Story; manage cross-pair `TSP_MANAGER` state; emit `set_story_summary` rows to PostgreSQL.

**Source of truth being ported:**
- `main_aqset/run_aq_system_full.py` (2,543 lines) — Python polling implementation
- `aq_flink_system/aq_system/business_logic/` — BTSP/ATSP detection logic
- `aq_flink_system/aq_system/business_logic/state_management.py` — TSP_MANAGER reference

---

## 1. Why This Is Different From A and B

System C is the **architectural opposite** of A and B:

| | A & B | C |
|---|---|---|
| Process count | 6 (one per pair) | **1** (singleton — TSP_MANAGER is global) |
| Inputs | 1 stream | **6 streams**, watermark-aligned |
| Outputs | 1 stream | 1 stream + 1 DB sink |
| State | Per-pair, isolated | **Cross-pair**, shared, mutable |
| Failure | Local (1 pair down) | **Global** (set story stops) |
| Scale-out | Add pods | Cannot scale horizontally |

Everything in System C's design is shaped by these facts.

---

## 2. Big Decision: Custom Aggregator vs Keep Flink

The current Python `main_aqset/` is a **synchronous minute-by-minute polling loop**. The `aq_flink_system/` has Flink scaffolding but **does not use it** — confirmed by survey of the code (Flink jobs in `aq_system/jobs/` are scaffolds, the working code is `run_aq_system_full.py` pure Python).

**Decision: build a custom Rust aggregator.** Rationale:

1. **The Flink we'd lean on doesn't exist yet.** We'd be writing the Flink job from scratch *and* operating a JVM + RocksDB state backend. That's two new things.
2. **Watermark alignment in Rust is ~300 LOC.** A `BTreeMap<Timestamp, [Option<Row>; 6]>` buffer + an eviction loop. Less code than the Flink boilerplate.
3. **Exactly-once semantics** come from idempotent DB upserts keyed on timestamp, not from Flink's checkpoint protocol. We get that with PostgreSQL `ON CONFLICT (time)`.
4. **Single-process design** matches TSP_MANAGER's nature. Flink would force us to either pin the operator to one slot (defeating Flink's value) or shard the state (impossible given cross-pair semantics).

When we *would* revisit:
- If TSP_MANAGER state exceeds ~1 GB (currently ~50 KB).
- If the input stream count grows past 20 (currently 6).
- If exactly-once semantics across stateful joins become required and idempotent upserts no longer suffice.

---

## 3. Crate Layout

```
crates/set-aggregator/
├── Cargo.toml
├── build.rs
├── src/
│   ├── main.rs
│   ├── config.rs
│   ├── kafka/
│   │   ├── mod.rs
│   │   └── multi_consumer.rs         # 6 × consumer streams merged
│   ├── alignment/
│   │   ├── mod.rs
│   │   ├── watermark.rs              # WatermarkAligner
│   │   └── buffer.rs                 # BTreeMap<Ts, [Option<Row>; 6]>
│   ├── tsp/
│   │   ├── mod.rs
│   │   ├── manager.rs                # TspManager — owns cross-pair state
│   │   ├── overlaps.rs               # BTSP/ATSP detection
│   │   ├── priority.rs               # Priority resolution
│   │   ├── interrupts.rs             # PreZone/PostZone handling
│   │   └── gta_set.rs                # GTA set aggregation
│   ├── engine/
│   │   ├── mod.rs
│   │   └── set_story_engine.rs       # Pulls aligned 6-tuple, calls TSP, emits row
│   ├── snapshot/
│   │   ├── mod.rs
│   │   └── rocksdb_writer.rs         # Local SSD checkpoint every 60s
│   ├── sink/
│   │   ├── mod.rs
│   │   └── pg_sink.rs                # idempotent upsert to set_story_summary
│   ├── grpc/
│   │   └── orchestrator_client.rs
│   └── observability/
│       ├── metrics.rs
│       ├── tracing.rs
│       └── health.rs
└── tests/
    ├── parity/
    │   └── compare_against_python.rs # diff vs main_aqset/results/final_results.csv
    └── integration/
        └── six_stream_fanin.rs       # Embedded Redpanda + 6 producers
```

---

## 4. Hot Path

```
                    Kafka topics × 6
              aq.single.aeth   aq.single.abtc   aq.single.fxeth
              aq.single.fxbtc  aq.single.peth   aq.single.pbtc
                    │              │                    │
                    └──────┬───────┴────────────────────┘
                           ▼
       ┌─── 6 × consumer tasks ──────────────────────────┐
       │ for pair in PAIRS:                              │
       │   loop {                                        │
       │     msg = consumer[pair].recv().await?          │
       │     row = decode(msg.payload());                │
       │     align_tx.send((pair, row)).await?           │
       │   }                                             │
       └─────────────────────┬───────────────────────────┘
                             │ mpsc<(Pair, AqSingleRow)>
                             ▼
       ┌─── alignment task ──────────────────────────────┐
       │ let mut aligner = WatermarkAligner::new();      │
       │ while let Some((pair, row)) = align_rx.recv()  │
       │                                  .await {       │
       │   aligner.insert(pair, row);                    │
       │   while let Some(tuple) = aligner.pop_ready() { │
       │     tuple_tx.send(tuple).await?                 │
       │   }                                             │
       │ }                                               │
       └─────────────────────┬───────────────────────────┘
                             │ mpsc<AlignedTuple>
                             ▼
       ┌─── set story task ──────────────────────────────┐
       │ let mut tsp = TspManager::new();                │
       │ while let Some(tuple) = tuple_rx.recv().await { │
       │   tsp.update(&tuple);                           │
       │   let set_row = set_story_engine.compute(&tsp,  │
       │                                  &tuple);       │
       │   out_tx.send(set_row).await?                   │
       │   if (ts - last_snap) > 60s {                   │
       │     snap_tx.send(tsp.snapshot()).await?         │
       │     last_snap = ts;                             │
       │   }                                             │
       │ }                                               │
       └─────────────────────┬───────────────────────────┘
                             │
                             ▼ (split)
              ┌─────────────────────────────┐
              ▼                              ▼
       ┌─ PG sink ──┐                ┌─ RocksDB snapshot ──┐
       │ upsert     │                │ key=ts (epoch min)  │
       │ on (time)  │                │ value=bincode(TSP)  │
       └────────────┘                └─────────────────────┘
```

Five tokio tasks total: 6 consumer tasks + 1 alignment + 1 set-story + 1 pg-sink + 1 rocksdb-snapshot = 10 tasks, but most are bounded I/O.

---

## 5. WatermarkAligner — The Heart of System C

The alignment problem: 6 Kafka consumers deliver messages at different rates and possibly out of order. When can we say "we have a complete snapshot for timestamp T"?

**Strategy: timestamped buffer + grace period**

```rust
// crates/set-aggregator/src/alignment/watermark.rs

use std::collections::BTreeMap;

const PAIRS: usize = 6;
const PAIR_NAMES: [&str; PAIRS] = ["aeth", "abtc", "fxeth", "fxbtc", "peth", "pbtc"];

#[derive(Debug)]
pub struct WatermarkAligner {
    buffer: BTreeMap<DateTime<Utc>, [Option<AqSingleRow>; PAIRS]>,
    grace_period: Duration,            // e.g., 30 seconds
    last_seen: [Option<DateTime<Utc>>; PAIRS],
}

#[derive(Debug)]
pub struct AlignedTuple {
    pub time: DateTime<Utc>,
    pub rows: [Option<AqSingleRow>; PAIRS],
}

impl WatermarkAligner {
    pub fn new(grace_period: Duration) -> Self {
        Self {
            buffer: BTreeMap::new(),
            grace_period,
            last_seen: Default::default(),
        }
    }

    pub fn insert(&mut self, pair_idx: usize, row: AqSingleRow) {
        let time = row.time;
        self.last_seen[pair_idx] = Some(time);
        let slot = self.buffer.entry(time).or_default();
        slot[pair_idx] = Some(row);
    }

    /// Pop the earliest aligned (or grace-expired) tuple from the buffer.
    pub fn pop_ready(&mut self) -> Option<AlignedTuple> {
        let now = Utc::now();
        let watermark = self.compute_watermark();

        if let Some((&ts, slot)) = self.buffer.iter().next() {
            let is_complete = slot.iter().all(Option::is_some);
            let is_grace_expired = (now - ts) > self.grace_period;
            let is_past_watermark = ts <= watermark;

            if is_complete || (is_grace_expired && is_past_watermark) {
                let rows = self.buffer.remove(&ts).unwrap();
                return Some(AlignedTuple { time: ts, rows });
            }
        }
        None
    }

    /// Watermark = min of last_seen across all 6 pairs.
    /// Anything older than watermark is safe to emit even if incomplete.
    fn compute_watermark(&self) -> DateTime<Utc> {
        self.last_seen
            .iter()
            .filter_map(|t| *t)
            .min()
            .unwrap_or_else(|| DateTime::<Utc>::MIN_UTC)
    }
}
```

**Three completion conditions** for emitting a tuple:
1. **All 6 pairs reported** → emit immediately (fast path).
2. **Watermark passed AND grace period elapsed** → emit with `None` slots for missing pairs.
3. **Buffer pressure (size > 1000 tuples)** → force-emit oldest (avoids OOM during long pair outage).

**Grace period:** 30 seconds default. Configurable. Trade-off: longer = more aligned data; shorter = lower latency.

This is ~150 LOC of Rust and replaces the Flink watermark+window operator we'd otherwise need.

---

## 6. TspManager — Cross-Pair State

```rust
// crates/set-aggregator/src/tsp/manager.rs

#[derive(Debug, Default)]
pub struct TspManager {
    pub per_pair: [PerPairContext; PAIRS],   // last seen state per pair
    pub overlaps: OverlapMatrix,              // pairwise overlap detection
    pub active_priority: Option<(PairId, BTSPType)>,
    pub interrupt_history: VecDeque<InterruptEvent>,
    pub gta_set: GtaSetState,
    pub last_daily_reset: DateTime<Utc>,      // 17:00 daily reset boundary
}

#[derive(Debug, Default, Clone)]
pub struct PerPairContext {
    pub last_row: Option<AqSingleRow>,
    pub last_seen: Option<DateTime<Utc>>,
    pub current_zone: CycleZone,
    pub domain: Option<DomainName>,
    pub xpip: f64,
}

#[derive(Debug, Default)]
pub struct OverlapMatrix {
    // [pair_a][pair_b] = Some(OverlapType) when both are in overlap state
    pub matrix: [[Option<OverlapType>; PAIRS]; PAIRS],
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum BTSPType {
    Norm,
    VGva,
    Aqh,
    EGva,
    Wnv,
    Safe,
    Ghost,
    IsoReg,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum OverlapType {
    Norm,
    VGva,
    Aqh,
    EGva,
    Wnv,
    Safe,
    Ghost,
    IsoReg,
}

impl TspManager {
    pub fn update(&mut self, tuple: &AlignedTuple) {
        // 17:00 daily reset (PreZone boundary)
        if self.crossed_17_00(tuple.time) {
            self.daily_reset();
        }

        // Refresh per_pair contexts
        for (i, maybe_row) in tuple.rows.iter().enumerate() {
            if let Some(row) = maybe_row {
                self.per_pair[i].last_row = Some(row.clone());
                self.per_pair[i].last_seen = Some(tuple.time);
                self.per_pair[i].current_zone = row.zone;
                self.per_pair[i].domain = row.domain_name;
                self.per_pair[i].xpip = row.xpip;
            }
            // None slot → keep stale state; overlap detection handles freshness
        }

        // Recompute overlaps
        self.overlaps = OverlapDetector::compute(&self.per_pair);
        self.active_priority = PriorityResolver::resolve(&self.overlaps, &self.per_pair);
        InterruptHandler::handle(&mut self, tuple);
    }

    fn crossed_17_00(&self, ts: DateTime<Utc>) -> bool {
        let ny = ts.with_timezone(&chrono_tz::America::New_York);
        ny.hour() == 17 && ny.minute() == 0
            && ts.signed_duration_since(self.last_daily_reset) > Duration::minutes(2)
    }

    fn daily_reset(&mut self) {
        self.per_pair = Default::default();
        self.overlaps = Default::default();
        self.active_priority = None;
        self.interrupt_history.clear();
        self.last_daily_reset = Utc::now();
    }
}
```

**TspManager owns *all* cross-pair state.** It is not `Sync` and not shared — it lives in exactly one tokio task. No locks anywhere.

---

## 7. Overlap Detection

This is the heart of the BTSP/ATSP logic. Direct port of `aq_flink_system/aq_system/business_logic/overlaps.py`:

```rust
// crates/set-aggregator/src/tsp/overlaps.rs

pub struct OverlapDetector;

impl OverlapDetector {
    pub fn compute(per_pair: &[PerPairContext; PAIRS]) -> OverlapMatrix {
        let mut matrix = OverlapMatrix::default();

        for i in 0..PAIRS {
            for j in (i + 1)..PAIRS {
                let overlap = Self::detect_pair_overlap(&per_pair[i], &per_pair[j]);
                matrix.matrix[i][j] = overlap;
                matrix.matrix[j][i] = overlap;
            }
        }

        matrix
    }

    fn detect_pair_overlap(a: &PerPairContext, b: &PerPairContext) -> Option<OverlapType> {
        let (Some(ra), Some(rb)) = (&a.last_row, &b.last_row) else {
            return None;
        };

        if Self::is_norm_overlap(ra, rb) {
            return Some(OverlapType::Norm);
        }
        if Self::is_v_gva_overlap(ra, rb) {
            return Some(OverlapType::VGva);
        }
        if Self::is_aqh_overlap(ra, rb) {
            return Some(OverlapType::Aqh);
        }
        if Self::is_e_gva_overlap(ra, rb) {
            return Some(OverlapType::EGva);
        }
        if Self::is_wnv_overlap(ra, rb) {
            return Some(OverlapType::Wnv);
        }
        if Self::is_safe_overlap(ra, rb) {
            return Some(OverlapType::Safe);
        }
        if Self::is_ghost_overlap(ra, rb) {
            return Some(OverlapType::Ghost);
        }
        if Self::is_iso_reg_overlap(ra, rb) {
            return Some(OverlapType::IsoReg);
        }
        None
    }

    fn is_e_gva_overlap(a: &AqSingleRow, b: &AqSingleRow) -> bool {
        // From SYSTEM-DESIGN-A-B-C.md §4.2:
        // eGVA = vGVAFlag || DomainName=='eGVA' || cCycle=='Z6'
        let a_is_e_gva = a.v_gva_flag
            || a.domain_name == Some(DomainName::EGVA)
            || a.zone == CycleZone::Z6;
        let b_is_e_gva = b.v_gva_flag
            || b.domain_name == Some(DomainName::EGVA)
            || b.zone == CycleZone::Z6;
        a_is_e_gva && b_is_e_gva
    }

    // ... 7 more detection functions, one per OverlapType variant
}
```

Each `is_X_overlap` function is a pure predicate on two `AqSingleRow`s — easy to unit-test exhaustively.

---

## 8. SetStoryEngine — Per-Tuple Output

```rust
// crates/set-aggregator/src/engine/set_story_engine.rs

pub struct SetStoryEngine;

impl SetStoryEngine {
    pub fn compute(tsp: &TspManager, tuple: &AlignedTuple) -> SetStoryRow {
        let (priority_pair, btsp_type) = tsp.active_priority
            .map(|(p, t)| (Some(p.as_str().to_string()), Some(t.as_str().to_string())))
            .unwrap_or((None, None));

        let overlap_pairs: Vec<String> = tsp.overlaps.flat_iter()
            .filter_map(|(i, j, ov)| ov.map(|_| (PAIR_NAMES[i], PAIR_NAMES[j])))
            .flat_map(|(a, b)| vec![a.to_string(), b.to_string()])
            .collect();

        SetStoryRow {
            time: tuple.time,
            gta_set: serde_json::to_value(&tsp.gta_set).unwrap_or_default(),
            btsp_type,
            atsp_type: tsp.compute_atsp().map(|t| t.as_str().to_string()),
            priority_pair,
            interrupt_pair: tsp.last_interrupt_pair().map(|p| p.to_string()),
            overlap_pairs,
            zone_snapshot: tsp.zone_snapshot_json(),
            all_singles: tsp.all_singles_json(&tuple.rows),
        }
    }
}
```

---

## 9. PostgreSQL Sink

```rust
// crates/set-aggregator/src/sink/pg_sink.rs

pub struct SetStoryPgSink {
    pool: PgPool,
}

impl SetStoryPgSink {
    pub async fn write(&self, row: &SetStoryRow) -> Result<()> {
        sqlx::query!(
            r#"
            INSERT INTO set_story_summary
              (time, gta_set, btsp_type, atsp_type, priority_pair,
               interrupt_pair, overlap_pairs, zone_snapshot, all_singles)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
            ON CONFLICT (time) DO UPDATE
              SET gta_set        = EXCLUDED.gta_set,
                  btsp_type      = EXCLUDED.btsp_type,
                  atsp_type      = EXCLUDED.atsp_type,
                  priority_pair  = EXCLUDED.priority_pair,
                  interrupt_pair = EXCLUDED.interrupt_pair,
                  overlap_pairs  = EXCLUDED.overlap_pairs,
                  zone_snapshot  = EXCLUDED.zone_snapshot,
                  all_singles    = EXCLUDED.all_singles
            "#,
            row.time,
            sqlx::types::Json(&row.gta_set) as _,
            row.btsp_type,
            row.atsp_type,
            row.priority_pair,
            row.interrupt_pair,
            &row.overlap_pairs as &[String],
            sqlx::types::Json(&row.zone_snapshot) as _,
            sqlx::types::Json(&row.all_singles) as _,
        )
        .execute(&self.pool)
        .await?;
        Ok(())
    }
}
```

Idempotent on `(time)`. TimescaleDB hypertable for fast time-range queries downstream.

---

## 10. RocksDB Snapshot (Local SSD)

Why RocksDB and not Redis here?
- TSP state is ~50 KB — small enough for either.
- We want **fast restart without Kafka replay** for the singleton — RocksDB on PV-mounted local SSD gives < 1s recovery.
- Redis here would be a network hop on the recovery path; RocksDB is in-process.
- The pod is a singleton; no cluster Redis benefit applies.

```rust
// crates/set-aggregator/src/snapshot/rocksdb_writer.rs

use rocksdb::{DB, Options, IteratorMode};

pub struct TspSnapshotter {
    db: DB,
}

impl TspSnapshotter {
    pub fn open(path: &Path) -> Result<Self> {
        let mut opts = Options::default();
        opts.create_if_missing(true);
        opts.set_compression_type(rocksdb::DBCompressionType::Lz4);
        let db = DB::open(&opts, path)?;
        Ok(Self { db })
    }

    pub fn snapshot(&self, ts: DateTime<Utc>, tsp: &TspManager) -> Result<()> {
        let key = format!("tsp:{}", ts.timestamp());
        let bytes = bincode::encode_to_vec(tsp, bincode::config::standard())?;
        self.db.put(key.as_bytes(), &bytes)?;
        self.prune_old(ts)?;
        Ok(())
    }

    pub fn latest(&self) -> Result<Option<(DateTime<Utc>, TspManager)>> {
        let mut iter = self.db.iterator(IteratorMode::End);
        if let Some(Ok((key, value))) = iter.next() {
            let ts_str = std::str::from_utf8(&key)?.trim_start_matches("tsp:");
            let ts = DateTime::from_timestamp(ts_str.parse()?, 0).unwrap_or_default();
            let (tsp, _) = bincode::decode_from_slice(&value, bincode::config::standard())?;
            Ok(Some((ts, tsp)))
        } else {
            Ok(None)
        }
    }

    fn prune_old(&self, ts: DateTime<Utc>) -> Result<()> {
        // Keep last 24h
        let cutoff = ts - Duration::hours(24);
        // ... iterate and delete keys older than cutoff
        Ok(())
    }
}
```

Snapshot every 60s. On restart:
1. Load latest snapshot from RocksDB → TspManager state restored.
2. Resume Kafka consumers from snapshot's offset metadata.
3. Replay any in-flight messages (max: 60s of data).
4. Resume live processing.

Recovery time: < 5s.

---

## 11. Failure Modes

| Scenario | Behavior | Mitigation |
|----------|----------|------------|
| One pair stops producing | Watermark stalls; grace period (30s) eventually emits `None` for that pair | Alert: `aq_kafka_consumer_lag{topic=X} > 5min` |
| One pair produces out-of-order | BTreeMap inserts in order; tuples emit when watermark passes | Watermark logic handles this |
| Pod crashes | RocksDB snapshot reload; max 60s data replay | K8s `restartPolicy: Always` |
| Postgres unavailable | Sink task buffers in memory; bounded at 10k rows | Alert + circuit-break: pause if buffer > 80% |
| Redpanda unavailable | Consumer reconnects with backoff; producer (only for emit downstream) tolerates lag | No data loss; latency spike |
| Buffer pressure (long pair outage) | After grace period, emit incomplete tuples; mark `interrupt_pair` | Set-story consumers must handle `None` slots |

---

## 12. Observability

| Metric | Type | Labels |
|--------|------|--------|
| `set_story_rows_total` | counter | (none) |
| `set_story_alignment_gap_ms` | histogram | (none) |
| `set_story_btsp_type_total` | counter | `type` |
| `set_story_pair_freshness_seconds` | gauge | `pair` |
| `set_story_overlap_events_total` | counter | `overlap_type` |
| `set_story_pg_write_errors_total` | counter | (none) |
| `set_story_rocksdb_snapshot_duration_ms` | histogram | (none) |
| `set_story_buffer_depth` | gauge | (none) |

Key alert: `set_story_buffer_depth > 1000 for > 1min` — means alignment is stalled.

---

## 13. Parity Strategy

The Python `main_aqset/run_aq_system_full.py` writes to `results/final_results.csv`. We use that as the parity reference:

```rust
#[tokio::test]
async fn parity_set_story_oneday() -> Result<()> {
    let date = "2025-05-01";
    let fixtures = load_six_pair_fixtures(date)?;     // 6 × Vec<AqSingleRow>
    let reference = load_python_set_story(date)?;     // Vec<SetStoryRow>

    let mut tsp = TspManager::default();
    let mut aligner = WatermarkAligner::new(Duration::seconds(30));

    let merged = merge_six_streams(fixtures);         // (pair, row) pairs in time order
    let mut emitted = Vec::new();
    for (pair_idx, row) in merged {
        aligner.insert(pair_idx, row);
        while let Some(tuple) = aligner.pop_ready() {
            tsp.update(&tuple);
            let set_row = SetStoryEngine::compute(&tsp, &tuple);
            emitted.push(set_row);
        }
    }

    compare_set_story_rows(&emitted, &reference)?;
    Ok(())
}
```

Target: ≥95% row-by-row match. Mismatches go to a structured diff report (CSV).

---

## 14. Why a Singleton Is Safe Operationally

The "C is a SPOF" concern is real but bounded:

1. **Stateless layer above (Postgres + Timescale).** Even with C down, A and B continue writing to Kafka; data is preserved.
2. **Bounded recovery time** (< 5s) means a crash is a small dent, not an outage.
3. **Anti-affinity scheduling**: K8s places C on its own node (not co-located with A/B pods). Node failure for C ≠ node failure for A.
4. **Active-passive HA available later**: We can run a hot-spare C pod that consumes the same topics with a different consumer group and *doesn't* write to DB. If primary fails, secondary is promoted via gRPC `BecomeActive` call. Out of scope for v1.

---

## 15. Numerical / Behavioral Footguns

| Risk | Mitigation |
|------|-----------|
| The Python `current_state = {}` dict is one *current* state, not history | Rust `TspManager.per_pair[i].last_row: Option<AqSingleRow>` — only latest is kept; matches Python |
| 17:00 daily reset uses NY tz | Use `chrono_tz::America::New_York` always; never UTC |
| Missing pair = empty list in Python (not absent) | Rust `Option<AqSingleRow>` mirrors this; `None` means "no data this tick" |
| Python order of source iteration: amarkets → metaq → poly | Rust order = `PAIR_NAMES` const; must match for parity |
| Python sleep/poll latency was ~minutes | Rust will emit much faster; downstream consumers must not assume minute cadence |

---

## 16. What's *Not* Yet Designed

- **Replay endpoint.** Operator wants to re-run a historical day with current TSP logic — needs a CLI subcommand `set-aggregator replay --date 2025-05-01` that consumes a snapshot of `aq.single.*` from Kafka and writes to a parallel `set_story_summary_replay` table.
- **A/B testing mode.** Run two `TspManager`s side-by-side (current logic vs proposed change), emit to separate sinks, compare. Defer until v2.
- **Cross-zone (multi-timezone) support.** Current Python (`aq_flink_system`) had `zone1/2/3` (UTC+0/+3/-3); we drop this in v1 (NY tz only) per simplification.

---

*Next: [06-INTEGRATION-TOPOLOGY.md](06-INTEGRATION-TOPOLOGY.md) — connectivity, Kafka topics, gRPC contracts.*
