# 04 — System B (AQ Single Story) — Rust Design

**Mission:** For each pair, consume `processed.{pair}` from Kafka, run the AQ Single Story FSM, emit `aq.single.{pair}` rows + persist to PostgreSQL.

**Source of truth being ported:**
- `reference_main_crypto/modules/cycles/misc/aqsingle.py` (2,105 lines) — read-only spec
- `main_aqsingle/aq/engines/aq_single_engine.py` — current Python port (~30% parity, 552 tests green)
- `main_aqsingle/aq/processors/*` — 11 stateless processor classes
- `main_aqsingle/aq/state/aq_single_state.py` — `data_temp()` state initializer
- `reference_static_data_aqsingle/*.csv` — golden parity fixtures

---

## 1. Crate Layout

```
crates/aq-single/
├── Cargo.toml
├── build.rs
├── src/
│   ├── main.rs
│   ├── config.rs
│   ├── kafka/
│   │   ├── consumer.rs               # rdkafka stream of ProcessedRow
│   │   └── producer.rs               # AqSingleRow → aq.single.{pair}
│   ├── orders/
│   │   ├── mod.rs
│   │   └── accumulator.rs            # OrdersAccumulator port
│   ├── state/
│   │   ├── mod.rs
│   │   ├── aq_state.rs               # AqState struct (was data_temp() dict)
│   │   ├── aq_counters.rs            # AqCnt sub-struct
│   │   ├── domain_aq.rs              # DomainAq sub-struct
│   │   └── fra.rs                    # FrA Pre/Post sub-struct
│   ├── engine/
│   │   ├── mod.rs
│   │   ├── aq_engine.rs              # AqSingleEngine — main entry
│   │   └── dispatch.rs               # Zone dispatch
│   ├── processors/
│   │   ├── mod.rs
│   │   ├── va.rs                     # VAProcessor — VA0/VA1/VA2
│   │   ├── zone.rs                   # Zone02Check + activeMRMC
│   │   ├── zone12.rs                 # Zone12Check + eGVA path
│   │   ├── zone3.rs                  # Zone3Check
│   │   ├── zone6.rs                  # Zone6Check + eGVA counters
│   │   ├── fra.rs                    # FrA accumulation
│   │   ├── ac.rs                     # ACProcessor
│   │   ├── ao.rs                     # AOProcessor
│   │   ├── ao_fpfa.rs                # AOFpfaProcessor
│   │   └── aq_formula.rs             # AQFormulaProcessor
│   ├── snapshot/
│   │   ├── mod.rs
│   │   ├── redis_writer.rs           # checkpoint every N rows
│   │   └── pg_sink.rs                # idempotent upsert to aq_single
│   ├── grpc/
│   │   └── orchestrator_client.rs
│   └── observability/
│       ├── metrics.rs
│       ├── tracing.rs
│       └── health.rs
└── tests/
    ├── parity/
    │   ├── snapshot_compare.rs
    │   └── fixtures/                 # symlink to reference_static_data_aqsingle/
    └── integration/
        └── kafka_loop.rs
```

---

## 2. The Hot Path (Inside One Pod)

```
       ┌─── kafka consumer task ─────────────────────────┐
       │  loop {                                         │
       │    msg = consumer.recv().await?                 │
       │    row: ProcessedRow = decode(msg.payload());   │
       │    in_tx.send(row).await?                       │  ──→ mpsc::Sender<ProcessedRow>
       │  }                                              │
       └─────────────────────────────────────────────────┘
                            │
                            ▼ mpsc channel (bounded 1024)
       ┌─── engine task ─────────────────────────────────┐
       │  while let Some(row) = in_rx.recv().await {     │
       │    accumulator.intercept(&row);                 │
       │    let aq_data = accumulator.build_aq_data();   │
       │    let process_orders = accumulator             │
       │                           .build_process_orders(│
       │                              &aq_data, &row);   │
       │    let snapshot = engine.process(               │
       │      &row, &process_orders, &aq_data,           │
       │      row.timestamp, &accumulator.orders);       │
       │                                                 │
       │    out_tx.send(AqSingleRow {                    │
       │      pair, time, aq_data: snapshot, ...         │
       │    }).await?;                                   │
       │                                                 │
       │    if row_count % 10 == 0 {                     │
       │      checkpoint_tx.send(engine.snapshot())      │
       │        .await?;                                 │
       │      consumer.commit().await?;                  │
       │    }                                            │
       │  }                                              │
       └─────────────────────────────────────────────────┘
                            │
                            ▼ mpsc channels (bounded 4096 each)
              ┌─────────────┴────────────┬───────────────┐
              ▼                          ▼               ▼
       ┌─ Kafka sink ──┐         ┌─ PG sink ───┐  ┌─ Redis sink ──┐
       │ AqSingleRow → │         │ upsert into │  │ SET state with│
       │ aq.single.X   │         │ aq_single   │  │ EX 3600       │
       └───────────────┘         └─────────────┘  └───────────────┘
```

**Five tokio tasks per pod**: consumer, engine, kafka-producer, pg-sink, redis-checkpoint. The engine task is the only state holder.

---

## 3. State Struct (The Heart of System B)

Direct translation of `main_aqsingle/aq/state/aq_single_state.py`'s 40+ top-level keys into nested structs:

```rust
// crates/aq-single/src/state/aq_state.rs

#[derive(Debug, Clone, Default)]
pub struct AqState {
    pub aq_cnt: AqCnt,
    pub mr_flag: MrFlag,
    pub v_gva_flag: bool,
    pub c_mc_id: Option<String>,
    pub c_mr_id: Option<String>,
    pub no_va_c_mce: bool,
    pub set_prio_timestamp: Option<DateTime<Utc>>,
    pub route: RouteState,
    pub va2_flag: bool,
    pub c_cycle: CycleZone,             // enum, not stringly-typed
    pub single_type: Option<SingleType>,
    pub gta_type: Option<String>,
    pub lockout_single: bool,
    pub gta: Gta,
    pub domain_name: Option<DomainName>,  // enum
    pub domain_aq: DomainAq,
    pub fra: FraState,
    pub mce_pre_zone: bool,
    pub mce_post_zone: bool,
    pub tp_pdl_hist: Vec<TpPdLEntry>,
    pub prev_cycle_data: Option<PrevCycleData>,
}

#[derive(Debug, Clone, Default)]
pub struct AqCnt {
    pub post_total: u32,
    pub pre_total: u32,
    pub max_cap_aq_single: u32,
    pub shadow_void_fra_ao: u32,
    pub va0_num: u32,
    pub va1_num: u32,
    pub va2_num: u32,
    pub xpip: f64,
    pub pre_fra_counting: u32,
    pub fra: u32,
    pub sva: SvaCounters,
    pub fpfa: FpfaCounters,
    pub pfa: u32,
    pub aq25: u32,
}

#[derive(Debug, Clone, Default)]
pub struct SvaCounters {
    pub va: u32,
}

#[derive(Debug, Clone, Default)]
pub struct FpfaCounters {
    pub fp_cnt: u32,
    pub sva_cnt: u32,
    pub aq_num: u32,
    pub nv: Option<NvClassification>,
    pub iso_safe: Option<IsoSafeClassification>,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum CycleZone {
    None,
    Z0,
    Z1,
    Z1_1,
    Z3,
    Z6,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum DomainName {
    FSP,
    FHR,
    FHREZreg,
    SvAFrAZone,
    CMCELanding,
    SvAFpZone,
    FpfaHR,
    WaitFpfaHR,
    AqhSp,
    EGVA,
    SVA,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum NvClassification {
    Weak,
    Strong,
    Ghost,
    NoNv,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum IsoSafeClassification {
    SafeFp,
    IsoRegFp,
}

#[derive(Debug, Clone, Default)]
pub struct DomainAq {
    pub ez_reg_fra: u32,
    pub xpip_reg_sva: u32,
    pub ez_reg_sva: u32,
    pub v_gva_flag: bool,
    pub e_gva: EGvaState,
    pub fsp: FspState,
    pub fp_sp: FpSpState,
    pub pf_sp: PfSpState,
    pub aqh_flg: bool,
    pub ghost_flg: bool,
    pub cycle_ct: u32,
}

#[derive(Debug, Clone, Default)]
pub struct EGvaState {
    pub c_mce_ct: CMceCounters,
    pub start: Option<DateTime<Utc>>,
    pub end: Option<DateTime<Utc>>,
    pub cid: Option<String>,
    pub cmr: Option<String>,
    pub status: EGvaStatus,
}

#[derive(Debug, Clone, Copy, PartialEq, Default)]
pub enum EGvaStatus {
    #[default]
    Inactive,
    Triggered,
    Confirmed,
    Exited,
}

#[derive(Debug, Clone, Default)]
pub struct CMceCounters {
    pub num: CMceNumByZone,   // {Post: u32, Pre: u32}
}

#[derive(Debug, Clone, Default)]
pub struct CMceNumByZone {
    pub post: u32,
    pub pre: u32,
}

#[derive(Debug, Clone, Default)]
pub struct FraState {
    pub pre: FraBranch,
    pub post: FraBranch,
}

#[derive(Debug, Clone, Default)]
pub struct FraBranch {
    pub va0_ct: u32,
    pub xpip_ct: f64,
    pub fpfa_ct: u32,
}

// ... and so on for the remaining sub-structs
```

**Why this is a *win* over Python:**
- Field name typos are caught at compile time.
- Adding `va3_num` to `AqCnt` updates all callers via the compiler.
- `derive(Clone, Default)` gives us zero-boilerplate `snapshot = state.clone()` (the Python `deepcopy` equivalent).
- `enum` payloads (NvClassification, EGvaStatus) replace stringly-typed sentinels — no more typo bugs.

---

## 4. The Engine — `process()` Method

Mirrors `main_aqsingle/aq/engines/aq_single_engine.py:127-152` but with typed inputs:

```rust
// crates/aq-single/src/engine/aq_engine.rs

pub struct AqSingleEngine {
    pair: String,
    state: AqState,
    time_config: AqTimeConfig,
    sr: &'static SrLevels,
}

impl AqSingleEngine {
    pub fn new(pair: String, time_config: AqTimeConfig, sr: &'static SrLevels) -> Self {
        Self {
            pair,
            state: AqState::default(),
            time_config,
            sr,
        }
    }

    /// One processed row in → one snapshot out.
    /// MUTATES self.state in-place. Returns a clone for downstream consumption.
    pub fn process(
        &mut self,
        row: &ProcessedRow,
        process_orders: Option<&ProcessOrders>,
        aq_data: Option<&AqData>,
        timestamp: DateTime<Utc>,
        tmp_orders: &[Order],
    ) -> AqState {
        let zone = VaProcessor::detect_zone_offset(timestamp, &self.time_config);

        // (1) AO dispatch gate (aqsingle.py:2069-2073)
        if AoProcessor::should_ao(&self.state, process_orders, tmp_orders) {
            if self.state.c_cycle == CycleZone::Z1_1 {
                AoProcessor::aqh_shadow_hit(&mut self.state, tmp_orders, zone);
            }
            AoProcessor::egva_update(&mut self.state, tmp_orders);
            AoFpfaProcessor::fpfa_hit(&mut self.state, tmp_orders, timestamp);
            AoProcessor::egva_hit(&mut self.state, tmp_orders, zone, timestamp);
            AoProcessor::fra_hit(
                &mut self.state, tmp_orders, zone, timestamp,
                &self.time_config.pre_aq_range, &self.time_config.post_aq_range,
            );
        }

        // (2) AC trigger
        let ac_emit = if AcProcessor::should_ac(&self.state, process_orders) {
            AcProcessor::fra_reach_check(&mut self.state, process_orders, timestamp);
            AcProcessor::ac_exit(&mut self.state, aq_data, timestamp);
            Some(AcProcessor::emit_ac(&self.state))
        } else {
            None
        };

        // (3) Pre/Post total accumulation
        if self.state.c_cycle != CycleZone::None && self.state.domain_name.is_some() {
            match zone {
                Zone::Pre  => self.state.aq_cnt.pre_total  += compute_aq_pre(aq_data),
                Zone::Post => self.state.aq_cnt.post_total += compute_aq_post(aq_data),
            }
        }

        // (4) Init cCycle on first candle
        if needs_cycle_init(&self.state, process_orders) {
            VaProcessor::init_ccycle(&mut self.state, zone, timestamp);
            VaProcessor::set_route_type(&mut self.state);
            VaProcessor::lock_ids(&mut self.state, aq_data, tmp_orders, "New");
        }

        // (5) Zone dispatch — the heart
        match self.state.c_cycle {
            CycleZone::Z0 | CycleZone::Z1 => {
                let res = ZoneProcessor::zone02_check(
                    &mut self.state, process_orders, aq_data, tmp_orders, zone, timestamp,
                );
                Zone12Processor::zone12_check(
                    &mut self.state, process_orders, tmp_orders, zone, timestamp, res,
                );
            }
            CycleZone::Z1_1 => {
                Zone12Processor::zone12_check(
                    &mut self.state, process_orders, tmp_orders, zone, timestamp, None,
                );
            }
            CycleZone::Z3 => {
                Zone3Processor::zone3_check(
                    &mut self.state, process_orders, tmp_orders, zone, timestamp,
                );
            }
            CycleZone::Z6 => {
                Zone6Processor::zone6_check(
                    &mut self.state, process_orders, tmp_orders, zone, timestamp,
                );
            }
            CycleZone::None => {}  // no dispatch until init_ccycle fires
        }

        self.state.clone()
    }
}
```

**Key Rust-isms:**
- `&mut self.state` is passed to every processor, which mutates it in place. Identical to Python's `state` dict mutation.
- Processors are free functions (`impl`-blocks of `Self`-less `pub fn`) — they hold no state themselves. Mirrors Python's `@staticmethod` processors.
- The `match self.state.c_cycle` is exhaustive — compiler enforces that every cycle value has a dispatch path.

---

## 5. A Sample Processor (VaProcessor)

```rust
// crates/aq-single/src/processors/va.rs

pub struct VaProcessor;

impl VaProcessor {
    pub fn detect_zone_offset(ts: DateTime<Utc>, cfg: &AqTimeConfig) -> Zone {
        let hour = ts.hour();
        if (17..24).contains(&hour) || hour == 0 {
            Zone::Pre
        } else {
            Zone::Post
        }
    }

    pub fn init_ccycle(state: &mut AqState, zone: Zone, ts: DateTime<Utc>) {
        if state.c_cycle != CycleZone::None {
            return;
        }
        state.c_cycle = CycleZone::Z0;
        state.set_prio_timestamp = Some(ts);
        match zone {
            Zone::Pre => state.mce_pre_zone = true,
            Zone::Post => state.mce_post_zone = true,
        }
        sstrace::log_module(SSTraceModule::InitCCycle, state);
    }

    pub fn set_route_type(state: &mut AqState) {
        if let Some(domain) = state.domain_name {
            state.route.type_ = match domain {
                DomainName::FSP | DomainName::FHR => Some(RouteType::Magnetic),
                DomainName::SvAFrAZone | DomainName::FpfaHR => Some(RouteType::Capacity),
                _ => state.route.type_,  // keep prior
            };
        }
    }

    pub fn lock_ids(
        state: &mut AqState,
        aq_data: Option<&AqData>,
        orders: &[Order],
        reason: &str,
    ) {
        if let Some(first_order) = orders.first() {
            state.c_mc_id = Some(first_order.id_mag.clone());
            state.c_mr_id = Some(first_order.mr_num.clone());
        }
        sstrace::log_branch(SSTraceBranch::LockIds(reason.into()), state);
    }

    pub fn va2_check(state: &mut AqState) {
        if state.aq_cnt.va2_num >= 2 {
            state.va2_flag = true;
        }
    }
}
```

All processor methods are **associated functions** (no `self`), matching Python's `@staticmethod`. State threading is explicit via `&mut state`.

---

## 6. OrdersAccumulator (Port of `refactor_crypto/aq/orders/accumulator.py`)

```rust
// crates/aq-single/src/orders/accumulator.rs

#[derive(Debug, Default)]
pub struct OrdersAccumulator {
    pub orders: Vec<Order>,
    pub tpaction: Vec<TpAction>,
    next_id: u64,
}

impl OrdersAccumulator {
    pub fn intercept(&mut self, row: &ProcessedRow) -> Result<()> {
        let classification = classify_row(row);
        let ts = parse_iso(&row.time)?;

        match classification {
            RowClass::Open => self.open(row, ts)?,
            RowClass::Tp => self.tpaction.push(TpAction::from_row(row, ts)?),
            RowClass::Rms => self.close_by_norm(row.norm())?,
            RowClass::McEnd => {
                self.tpaction.push(TpAction::mc_end(row, ts)?);
                self.close_by_norm(row.norm())?;
            }
            RowClass::MrxEnd => self.tpaction.push(TpAction::mrx_end(row, ts)?),
            RowClass::Combined(parts) => {
                // L-117/L-119: TP must fire BEFORE RMS close
                for sub in parts {
                    self.intercept_sub(sub, ts)?;
                }
            }
            RowClass::Skip => {}
        }
        Ok(())
    }

    pub fn build_aq_data(&self, dataindex: usize) -> Option<AqData> {
        if self.orders.is_empty() && self.tpaction.is_empty() {
            return None;
        }
        Some(AqData {
            orders: self.orders.clone(),
            tpaction: self.tpaction.clone(),
        })
    }

    pub fn build_process_orders(
        &self,
        aq_data: &AqData,
        row: &ProcessedRow,
        dataindex: usize,
    ) -> Option<ProcessOrders> {
        if aq_data.tpaction.is_empty() {
            return None;  // D-053: AO path
        }
        // ... assemble OA/CA dict
    }

    fn open(&mut self, row: &ProcessedRow, ts: DateTime<Utc>) -> Result<()> {
        self.next_id += 1;
        self.orders.push(Order {
            id_mag: row.mc_id.clone(),
            mr_num: row.mr.clone(),
            route: row.route.clone(),
            open_time: ts,
            tp_pdl_data: row.tp_pdl_data.clone(),
            internal_id: self.next_id,
        });
        Ok(())
    }

    fn close_by_norm(&mut self, norm: &str) -> Result<()> {
        if let Some(idx) = self.orders.iter().position(|o| o.matches_norm(norm)) {
            self.orders.swap_remove(idx);
        }
        Ok(())
    }

    pub fn reset(&mut self) {
        self.orders.clear();
        self.tpaction.clear();
        // next_id intentionally NOT reset — preserves uniqueness across runs
    }
}
```

`Vec::swap_remove` for O(1) removal where order doesn't matter; `Vec::remove(i)` if we need to preserve insertion order (it does — `orders[0]` is the locked order). Use the slower one and add a comment.

---

## 7. Snapshot to Redis (Warm Restart)

```rust
// crates/aq-single/src/snapshot/redis_writer.rs

use redis::AsyncCommands;
use bincode::Encode;

pub struct RedisSnapshotter {
    client: redis::aio::ConnectionManager,
    pair: String,
}

impl RedisSnapshotter {
    pub async fn checkpoint(
        &mut self,
        state: &AqState,
        offset: i64,
    ) -> Result<()> {
        let key = format!("aq:single:{}:state", self.pair);
        let bytes = bincode::encode_to_vec(state, bincode::config::standard())?;
        let _: () = self.client.set_ex(key, &bytes[..], 3600).await?;

        let offset_key = format!("aq:single:{}:offset", self.pair);
        let _: () = self.client.set_ex(offset_key, offset, 3600).await?;
        Ok(())
    }

    pub async fn restore(&mut self) -> Result<Option<(AqState, i64)>> {
        let key = format!("aq:single:{}:state", self.pair);
        let bytes: Option<Vec<u8>> = self.client.get(&key).await?;

        let offset_key = format!("aq:single:{}:offset", self.pair);
        let offset: Option<i64> = self.client.get(&offset_key).await?;

        match (bytes, offset) {
            (Some(b), Some(o)) => {
                let (state, _) = bincode::decode_from_slice(&b, bincode::config::standard())?;
                Ok(Some((state, o)))
            }
            _ => Ok(None),
        }
    }
}
```

`bincode` is ~5× faster than `serde_json` and produces ~1/4 the bytes. We control both ends — schema evolution is via version field in the struct.

**Checkpoint cadence:** every 10 rows. At ~1 row/minute live this is once every 10 minutes — Redis writes are not the bottleneck. Backfill (10k rows/sec) hits once every ~10ms; still fine.

**Restore flow on pod startup:**
1. Try Redis. If present and offset < 1h old → use it. Resume from `offset`.
2. Else: start with `AqState::default()`. Replay from earliest Kafka offset.
3. Once caught up, resume live.

---

## 8. Postgres Sink (Idempotent Upsert)

```rust
// crates/aq-single/src/snapshot/pg_sink.rs

use sqlx::PgPool;

pub struct AqSinglePgSink {
    pool: PgPool,
    pair: String,
}

impl AqSinglePgSink {
    pub async fn write(&self, row: &AqSingleRow) -> Result<()> {
        sqlx::query!(
            r#"
            INSERT INTO aq_single
              (pair, time, va0_ct, va1_ct, va2_ct, xpip, zone,
               egva, pre_zone, ac_event, ao_event, gta_single,
               domain_name, aq_data)
            VALUES ($1, $2, $3, $4, $5, $6, $7,
                    $8, $9, $10, $11, $12, $13, $14)
            ON CONFLICT (pair, time) DO UPDATE
              SET va0_ct      = EXCLUDED.va0_ct,
                  va1_ct      = EXCLUDED.va1_ct,
                  va2_ct      = EXCLUDED.va2_ct,
                  xpip        = EXCLUDED.xpip,
                  zone        = EXCLUDED.zone,
                  egva        = EXCLUDED.egva,
                  pre_zone    = EXCLUDED.pre_zone,
                  ac_event    = EXCLUDED.ac_event,
                  ao_event    = EXCLUDED.ao_event,
                  gta_single  = EXCLUDED.gta_single,
                  domain_name = EXCLUDED.domain_name,
                  aq_data     = EXCLUDED.aq_data
            "#,
            self.pair,
            row.time,
            row.va0_ct as i16,
            row.va1_ct as i16,
            row.va2_ct as i16,
            row.xpip,
            row.zone.as_str(),
            row.egva,
            row.pre_zone,
            row.ac_event,
            row.ao_event,
            row.gta_single,
            row.domain_name.map(|d| d.as_str()),
            sqlx::types::Json(&row.aq_data) as _,
        )
        .execute(&self.pool)
        .await?;
        Ok(())
    }
}
```

**Idempotent by `(pair, time)`** — Kafka at-least-once → DB exactly-once. No client-side dedup needed.

**Batching:** Wrap N rows in a single transaction for backfill. Live (1 row/min) doesn't need it.

---

## 9. Parity Strategy

The Python `main_aqsingle/` parity is currently ~30% per pair (large gap). The Rust port has two options:

### Option A — Match Python's current behavior exactly (lock-step port)
- Pro: parity tests can compare Rust output to Python output 1:1.
- Con: we inherit Python's 70% gap to reference.

### Option B — Match reference directly, treat Python as a guide
- Pro: deliver actual ≥95% reference parity in Rust without re-fixing Python.
- Con: we don't have a "Rust matches Python" gate — only "Rust matches reference."

**Recommendation: Option B.** The Python port is a guide for *structure*, not for *correctness*. Use the reference CSVs as the ground truth.

### Parity Harness

```rust
// crates/aq-single/tests/parity/snapshot_compare.rs

#[tokio::test]
async fn parity_aeth() -> Result<()> {
    let fixtures_dir = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("tests/fixtures/aeth");
    let rows = load_processed_csv(&fixtures_dir.join("processed.csv"))?;
    let reference = load_reference_csv(&fixtures_dir.join("reference.csv"))?;

    let mut engine = AqSingleEngine::new(
        "aeth".into(),
        AqTimeConfig::default(),
        &SR_LEVELS_ETH,
    );
    let mut accumulator = OrdersAccumulator::default();

    let mut emitted = Vec::with_capacity(rows.len());
    for (i, row) in rows.iter().enumerate() {
        accumulator.intercept(row)?;
        let aq_data = accumulator.build_aq_data(i);
        let po = accumulator.build_process_orders(aq_data.as_ref(), row, i);
        let snapshot = engine.process(
            row, po.as_ref(), aq_data.as_ref(),
            row.time, &accumulator.orders,
        );
        emitted.push(snapshot);
    }

    let diffs = compare_against_reference(&emitted, &reference)?;
    assert_eq!(diffs.first_mismatch(), None,
        "parity diff at row {:?}: {:?}",
        diffs.first_mismatch_index(), diffs.first());

    Ok(())
}
```

Run on every PR. Per-pair target: **≥95% field-by-field match** by end of phase.

---

## 10. The Test-Harness Double-Engine-Call Pattern

From `SYSTEM-B-DATA-FLOW.md §8`, the Python test harness fires a second engine call for "AO row" cases. Direct port:

```rust
// In the engine task:
async fn engine_loop(mut in_rx: mpsc::Receiver<RowGroup>, ...) {
    while let Some(group) = in_rx.recv().await {
        // 1st call — TP path
        let snapshot = engine.process(
            &group.lead_row,
            group.process_orders.as_ref(),
            group.aq_data.as_ref(),
            group.timestamp,
            &accumulator.orders,
        );

        // 2nd call — AO path, if eligible
        if engine.state.c_cycle == CycleZone::Z3
           && matches!(engine.state.domain_name,
                       Some(DomainName::CMCELanding | DomainName::WaitFpfaHR))
           && group.has_ao_rows
        {
            engine.process(
                &group.lead_row,
                None,  // → AO dispatch gate
                group.aq_data.as_ref(),
                group.timestamp,
                &accumulator.orders,
            );
        }

        out_tx.send(snapshot).await?;
    }
}
```

---

## 11. Observability

| Metric | Type | Labels |
|--------|------|--------|
| `aq_rows_processed_total` | counter | `pair` |
| `aq_va0_events_total` | counter | `pair` |
| `aq_va1_events_total` | counter | `pair` |
| `aq_va2_events_total` | counter | `pair` |
| `aq_xpip_value` | gauge | `pair` |
| `aq_cycle_zone` | gauge | `pair`, `zone` (Z0..Z6) |
| `aq_domain_name` | gauge | `pair`, `domain` |
| `aq_kafka_consumer_lag` | gauge | `pair`, `topic` |
| `aq_engine_latency_seconds` | histogram | `pair` |
| `aq_pg_write_errors_total` | counter | `pair` |
| `aq_redis_checkpoint_errors_total` | counter | `pair` |

Traces: each `process()` call is a span; W3C trace context propagated from upstream Kafka headers.

---

## 12. Why This Will Be *Easier* Than the Python Port

The Python `main_aqsingle/` took ~50 sessions to reach 30% parity. The Rust rewrite should reach ≥95% in 1/3 the time. Reasons:

1. **No deep-copy hot path.** Rust `state.clone()` is one stack copy; Python `copy.deepcopy(state)` was a recursive walk that masked logic bugs as "snapshot bugs."
2. **Type-checked field accesses.** Python `state["DomainAQ"]["eGVA"]["cMCEct"]["num"]["Post"]` is a 5-level dict-keyed dive prone to typos. Rust: `state.domain_aq.e_gva.c_mce_ct.num.post`.
3. **Exhaustive `match` on `cCycle`.** Python `if/elif` chains routinely missed Z1.1 — Rust enum prevents this.
4. **Tests are property-checkable.** `proptest` can fuzz the state transitions; impossible in Python without complex generators.
5. **The Python port already mapped the logic.** We're translating, not designing.

---

## 13. Open Design Questions

| Q | Lean | Decide before |
|---|------|---------------|
| Should `AqState::clone()` be elided when downstream just reads fields? | Yes — return `&AqState` and force the consumer to clone only what they emit | implementation start |
| Bincode v1 (`serde_compat`) vs v2 (`Encode`/`Decode` derive)? | v2 — faster, no serde dep | implementation start |
| Single Tokio runtime or `current_thread` runtime per engine task? | `current_thread` — engine is single-threaded by design, no work-stealing needed | spike phase |
| Redis cluster mode or single instance? | Single instance per env; cluster only if we add 30+ pairs | post-prod |

---

*Next: [05-SYSTEM-C-RUST-DESIGN.md](05-SYSTEM-C-RUST-DESIGN.md) — System C internals.*
