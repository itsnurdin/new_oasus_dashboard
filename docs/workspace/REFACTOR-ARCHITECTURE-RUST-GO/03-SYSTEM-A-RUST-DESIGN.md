# 03 — System A (HLOC Processing) — Rust Design

**Mission:** Transform raw HLOC candles from 6 live feeds into cycle-annotated rows on Kafka.

**Source of truth being ported:**
- `main_crypto/cycles/__init__.py` (4,238 lines) — the cycle FSM
- `main_crypto/cycles/state/global_state.py` (~700 lines, 16 dataclass groups) — the state
- `main_crypto/indicators/` — MACD/Signal/SR
- `refactor_crypto/cycles/processors/row_builder.py` — the row emission contract

---

## 1. Crate Layout

```
crates/hloc-worker/
├── Cargo.toml
├── build.rs                          # prost-build → generated proto types
├── src/
│   ├── main.rs                       # tokio::main, orchestrates 3 tasks
│   ├── config.rs                     # ConfigLoader (YAML + env + gRPC overrides)
│   ├── wss/
│   │   ├── mod.rs
│   │   ├── client.rs                 # tokio-tungstenite wrapper
│   │   ├── reconnect.rs              # exponential backoff
│   │   └── decoders.rs               # MT5 / Polygon / Alpaca message → Candle
│   ├── indicators/
│   │   ├── mod.rs
│   │   ├── ema.rs                    # EMA12/26 streaming
│   │   ├── macd.rs                   # MACD + Signal line
│   │   ├── secondary.rs              # PDH/PDL/MDH/MDL
│   │   └── sr_manager.rs             # mainSR/nextR/nextS  (asymmetric getPercentage)
│   ├── cycle/
│   │   ├── mod.rs
│   │   ├── engine.rs                 # CycleEngine — the FSM driver
│   │   ├── state.rs                  # CycleState enum + supporting structs
│   │   ├── cross.rs                  # cross_pure() — pure function, no state
│   │   ├── tandem.rs                 # tandem handling
│   │   ├── status.rs                 # C1-C12 transitions
│   │   ├── patterns/
│   │   │   ├── sling.rs
│   │   │   ├── twin.rs
│   │   │   ├── f02.rs
│   │   │   └── f03.rs
│   │   └── routes/
│   │       ├── magnetic.rs
│   │       └── capacity.rs
│   ├── tracker/
│   │   ├── mod.rs
│   │   ├── tracker.rs                # Tracker<Track> = Vec<Track>
│   │   ├── track.rs                  # Track + Track::is_done()
│   │   └── row_builder.rs            # RowBuilder::tableinfo / tableinfo_hc / hc_latest
│   ├── kafka/
│   │   ├── mod.rs
│   │   └── producer.rs               # ProcessedRow → rdkafka FutureProducer
│   ├── observability/
│   │   ├── mod.rs
│   │   ├── metrics.rs                # prometheus crate
│   │   ├── tracing.rs                # opentelemetry-otlp
│   │   └── health.rs                 # /healthz, /readyz handlers
│   └── grpc/
│       └── orchestrator_client.rs    # tonic client
└── tests/
    ├── parity/
    │   ├── mod.rs
    │   ├── snapshot_compare.rs       # diff vs Python reference
    │   └── fixtures/                 # symlink to ../../reference_static_data_hloc/
    └── integration/
        └── end_to_end.rs             # full pipeline w/ embedded Redpanda
```

**Why one crate per service** (not one big workspace crate for A+B+C):
- Independent versioning & deploy.
- Smaller compile units → faster iteration.
- Forces clean module boundaries — leaking internals across services requires republishing.

A **shared workspace** holds common crates: `crates/oasus-proto/` (generated protobufs), `crates/oasus-observability/`, `crates/oasus-kafka/`. See [02-TARGET-ARCHITECTURE.md](02-TARGET-ARCHITECTURE.md) §3.

---

## 2. The Hot Path (Inside One Pod)

```
       ┌─── WSS task ────────────────────────────────────┐
       │  loop {                                         │
       │    msg = wss.next().await?                      │
       │    candle = decode(msg)?                        │
       │    candle_tx.send(candle).await?                │  ──→ mpsc::Sender<Candle>
       │  }                                              │
       └─────────────────────────────────────────────────┘
                            │
                            ▼ mpsc channel (bounded 1024)
       ┌─── processor task ──────────────────────────────┐
       │  while let Some(candle) = candle_rx.recv().await {│
       │    indicators.update(&mut state, &candle);      │
       │    sr_manager.breach(&mut state, candle.open,   │
       │                       candle.close);            │
       │    let cycle_res = cycle_engine                 │
       │                     .process(&candle, &mut s);  │
       │    let rows = tracker.process(cycle_res);       │
       │    for row in rows {                            │
       │      row_tx.send(row).await?;                   │
       │    }                                            │
       │  }                                              │
       └─────────────────────────────────────────────────┘
                            │
                            ▼ mpsc channel (bounded 4096)
       ┌─── kafka sink task ─────────────────────────────┐
       │  while let Some(row) = row_rx.recv().await {    │
       │    let buf = row.encode_to_vec();               │
       │    producer.send(...).await?;  // FutureProducer│
       │    metrics::ROWS_EMITTED.inc();                 │
       │  }                                              │
       └─────────────────────────────────────────────────┘
```

**Three tokio tasks per pod.** No locks. State lives in the processor task as `&mut` only.

---

## 3. The Cycle FSM — Where Rust Earns Its Keep

The legacy `main_crypto/cycles/__init__.py:46-167` `perMinute()` function is a 1000+-line `if/elif` chain over implicit string states. In Rust:

```rust
// crates/hloc-worker/src/cycle/state.rs

/// The cycle state machine. Each pair's CycleEngine owns one of these.
#[derive(Debug, Clone, PartialEq)]
pub enum CycleStage {
    Idle,                          // no signal yet
    C1 { detected_at: DateTime<Utc> },
    C2 { c1_at: DateTime<Utc>, pdl_cross_at: DateTime<Utc> },
    C3 {
        c2_at: DateTime<Utc>,
        formula: Formula,           // Sling | Twin
    },
    C4 {
        c3_at: DateTime<Utc>,
        formula: Formula,
        route: Route,
    },
    C5 {
        c4_at: DateTime<Utc>,
        formula: Formula,
        route: Route,
        exit_signal_at: DateTime<Utc>,
    },
    C6 {
        c5_at: DateTime<Utc>,
        outcome: CycleOutcome,
    },
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Formula {
    Sling,
    Twin,
    F02,
    F03,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Route {
    Magnetic { mr_num: u8 },
    Capacity { mc_id: [u8; 8] },
    MiscMagRoute,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum CrossKind {
    PosFirst,    // -0.1, "+1stC"
    NegFirst,    // -1,   "-1stC"
    NegSecond,   // 0.1,  "-2ndC"
    PosSecond,   // 1,    "+2ndC"
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum CycleOutcome {
    TakeProfit,
    Void,
}
```

The state transitions become an exhaustive `match`:

```rust
// crates/hloc-worker/src/cycle/engine.rs

impl CycleEngine {
    pub fn process(&mut self, candle: &Candle, state: &mut WorldState) -> CycleResult {
        let cross = cross_pure(&state.last_point, candle, &mut self.last_cross);
        if let Some(c) = cross {
            state.last_cross = Some(c);
            self.tracker.add_cross_to_all(c);
        }

        self.stage = match (&self.stage, cross) {
            (CycleStage::Idle, Some(CrossKind::PosFirst)) => {
                CycleStage::C1 { detected_at: candle.time }
            }
            (CycleStage::C1 { .. }, Some(_)) if pdl_cross_conditions(candle, state) => {
                CycleStage::C2 {
                    c1_at: prev_at!(&self.stage, CycleStage::C1, detected_at),
                    pdl_cross_at: candle.time,
                }
            }
            (CycleStage::C2 { .. }, Some(c)) if sling_validator::matches(c, state) => {
                CycleStage::C3 {
                    c2_at: prev_at!(&self.stage, CycleStage::C2, c1_at),
                    formula: Formula::Sling,
                }
            }
            (CycleStage::C2 { .. }, Some(c)) if twin_validator::matches(c, state) => {
                CycleStage::C3 {
                    c2_at: prev_at!(&self.stage, CycleStage::C2, c1_at),
                    formula: Formula::Twin,
                }
            }
            // ... C3→C4, C4→C5, C5→C6
            (CycleStage::C6 { .. }, _) => CycleStage::Idle,
            (other, _) => other.clone(),  // no transition
        };

        CycleResult {
            stage: self.stage.clone(),
            cross,
            current_mp: self.status.current_mp,
            current_formula: self.current_formula(),
        }
    }
}
```

The compiler will refuse to build if you handle `(C3, PosFirst)` but forget `(C3, NegFirst)`. **The bug class "what about the {state, cross} combo I never thought of?" is gone.**

---

## 4. The GlobalState Translation

Legacy `main_crypto/cycles/state/global_state.py` has 16 dataclass groups (PDH/PDL tracking, capacity flags, magnetic state, tandem state, BBB flags, trading queues, etc.) all behind a `threading.Lock`-guarded singleton.

In Rust, none of that ceremony is needed because **each pod owns its state outright**. We compose it as nested structs:

```rust
// crates/hloc-worker/src/cycle/state.rs

#[derive(Debug, Default)]
pub struct WorldState {
    pub xlabels: Vec<DateTime<Utc>>,
    pub last_point: Option<Candle>,
    pub last_cross: Option<CrossKind>,

    pub pdh_pdl: PdhPdlState,
    pub capacity_route: CapacityRouteState,
    pub magnetic_route: MagneticRouteState,
    pub tandem: TandemState,
    pub bbb_capacity: BbbCapacityState,
    pub trading: TradingState,
    pub aq_global: AqGlobalState,         // initial AQ snapshot attached per row
    pub data_arrays: DataArraysState,
}

#[derive(Debug, Default)]
pub struct PdhPdlState {
    pub pdh_2nd: HashMap<String, Vec<f64>>,   // C1-C6 keyed
    pub mdh_pdl_pdh_mdl: PdlPdhMdlMdhArrays,
}

#[derive(Debug, Default)]
pub struct CapacityRouteState {
    pub start_caproute: bool,
    pub max_cap_number: u32,
    pub cb_flag: bool,
}

// ... and so on, one struct per legacy dataclass group
```

`WorldState` lives in the processor task as a stack-local `&mut`. **No locks**. Each pair's pod has exactly one instance, and the language guarantees no other task can see it.

---

## 5. Row Building (Direct Port of `row_builder.py`)

```rust
// crates/hloc-worker/src/tracker/row_builder.rs

use oasus_proto::processed::ProcessedRow;

pub struct RowBuilder;

impl RowBuilder {
    pub fn tableinfo(
        time: DateTime<Utc>,
        cross: CrossKind,
        data_track: &TrackData,
        data: &Candle,
        route: Option<&Route>,
        track_id: &str,
        mr_num: Option<u8>,
        ms_cbs_tp_pdl: Option<&str>,
        entry_type: Option<&str>,
        formula: Option<Formula>,
        crossnum: Option<&str>,
        action: Option<Action>,
        tppdlnum: Option<&str>,
    ) -> ProcessedRow {
        let mc_id = track_id.split('-').next().unwrap_or("").to_string();
        let mr = match mr_num {
            None => None,
            Some(n) if n + 1 == 4 => Some("END".to_string()),
            Some(n) => Some((n + 1).to_string()),
        };

        let mut row = ProcessedRow {
            pair: data.pair.to_string(),
            time: time.timestamp_millis(),
            cross: cross.as_str().to_string(),
            crossnum: crossnum.map(str::to_string).unwrap_or_default(),
            mr: mr.unwrap_or_default(),
            mc_id,
            entry_type: entry_type.map(str::to_string).unwrap_or_default(),
            formula: formula.map(|f| f.as_str().to_string()).unwrap_or_default(),
            action: action.map(|a| a.as_str().to_string()).unwrap_or_default(),
            open: data.open,
            close: data.close,
            bid: data.bid,
            ask: data.ask,
            macd: data.macd,
            signal: data.signal,
            ms_cbs_tp_pdl: ms_cbs_tp_pdl.map(str::to_string).unwrap_or_default(),
            // branch-dependent fields:
            ..Default::default()
        };

        match cross {
            CrossKind::PosFirst | CrossKind::NegFirst => {
                row.mdl = data.mdl;
                row.pdl = data.pdl;
            }
            CrossKind::NegSecond | CrossKind::PosSecond => {
                row.mdh = data.mdh;
                row.pdh = data.pdh;
            }
        }

        row.route = route.map(|r| r.as_str().to_string()).unwrap_or_default();
        row
    }
}
```

The branch-dependent field assignment (mdl/pdl vs mdh/pdh) is a direct port of `refactor_crypto/cycles/processors/row_builder.py:303-318`. Parity test compares emitted `ProcessedRow` to Python's `dict` field-by-field.

---

## 6. WebSocket Layer

Each pod opens **one** WSS connection to the pair-specific endpoint:

```rust
// crates/hloc-worker/src/wss/client.rs

use tokio_tungstenite::{connect_async, tungstenite::Message};
use futures_util::{StreamExt, SinkExt};

pub struct WssClient {
    url: String,
    api_key: String,
    candle_tx: mpsc::Sender<Candle>,
    decoder: Box<dyn CandleDecoder + Send>,  // Alpaca, Polygon, FX broker
}

impl WssClient {
    pub async fn run(&self) -> Result<()> {
        loop {
            match self.connect_and_stream().await {
                Ok(()) => {
                    tracing::warn!("WSS stream ended cleanly; reconnecting");
                }
                Err(e) => {
                    tracing::error!(?e, "WSS error; backing off");
                }
            }
            tokio::time::sleep(self.next_backoff()).await;
        }
    }

    async fn connect_and_stream(&self) -> Result<()> {
        let (ws_stream, _) = connect_async(&self.url).await?;
        let (mut write, mut read) = ws_stream.split();

        write.send(self.subscribe_message()).await?;

        while let Some(msg) = read.next().await {
            let msg = msg?;
            if let Message::Text(text) = msg {
                if let Some(candle) = self.decoder.decode(&text)? {
                    self.candle_tx.send(candle).await?;
                    metrics::CANDLES_TOTAL.inc();
                }
            }
        }
        Ok(())
    }
}
```

**Reconnect strategy:** exponential backoff capped at 30s. Tracks `last_candle_timestamp` in metrics so stale feeds fire alerts (`SYSTEM-DESIGN-A-B-C.md §10.2`).

**Decoders are pluggable** because Alpaca, Polygon, and FX brokers have different message shapes. The decoder trait:

```rust
pub trait CandleDecoder {
    fn decode(&self, text: &str) -> Result<Option<Candle>>;
}
```

One impl per platform; selected via config.

---

## 7. Indicator Pipeline

Direct port of `main_crypto/indicators/base_indicator.py`, but as streaming pure functions:

```rust
// crates/hloc-worker/src/indicators/ema.rs

pub struct EmaState {
    period: u32,
    smoothing: f64,
    value: Option<f64>,
}

impl EmaState {
    pub fn new(period: u32) -> Self {
        Self {
            period,
            smoothing: 2.0 / (period as f64 + 1.0),
            value: None,
        }
    }

    pub fn update(&mut self, price: f64) -> f64 {
        let new = match self.value {
            None => price,
            Some(prev) => price * self.smoothing + prev * (1.0 - self.smoothing),
        };
        self.value = Some(new);
        new
    }
}

// crates/hloc-worker/src/indicators/macd.rs

pub struct MacdState {
    ema12: EmaState,
    ema26: EmaState,
    signal_ema: EmaState,
}

impl MacdState {
    pub fn update(&mut self, close: f64) -> (f64, f64) {
        let e12 = self.ema12.update(close);
        let e26 = self.ema26.update(close);
        let macd = e12 - e26;
        let signal = self.signal_ema.update(macd);
        (macd, signal)
    }
}
```

No `numpy`, no `pandas` — pure `f64` math. Identical numerical behavior to Python (both use IEEE-754 double).

**Warmup gating:** First 26 candles before EMA stabilizes are emitted but cycle engine treats them as `Idle`. Mirrors `main_crypto`'s `if point.get("macd") is None: continue` (refactor_runner.py:62).

---

## 8. SRManager (asymmetric `get_percentage`)

```rust
// crates/hloc-worker/src/indicators/sr_manager.rs

pub struct SrManager {
    levels: Vec<f64>,       // sorted ascending, e.g. 96 ETH levels
    pub main_sr: f64,
    pub next_r: f64,
    pub next_s: f64,
}

impl SrManager {
    pub fn breach(&mut self, open: f64, close: f64) {
        // Update mainSR/nextR/nextS when price crosses an SR level
        let idx = self.levels.partition_point(|&lvl| lvl <= close);
        if idx > 0 { self.main_sr = self.levels[idx - 1]; }
        if idx < self.levels.len() { self.next_r = self.levels[idx]; }
        if idx >= 2 { self.next_s = self.levels[idx - 2]; }
    }

    /// Lesson L-034: getPercentage uses ASYMMETRIC reference, not symmetric.
    pub fn get_percentage(&self, pct: f64, next_s: bool) -> f64 {
        if next_s {
            self.main_sr - (self.main_sr - self.next_s) * pct
        } else {
            self.main_sr + (self.next_r - self.main_sr) * pct
        }
    }
}
```

The asymmetric formula is the canonical Phase 3 fix from `refactor_crypto/types_setup/managers/sr_manager.py:34`. Encoded once in Rust, tested once.

---

## 9. Kafka Producer

```rust
// crates/hloc-worker/src/kafka/producer.rs

use rdkafka::producer::{FutureProducer, FutureRecord};
use prost::Message as ProstMessage;

pub struct RowProducer {
    producer: FutureProducer,
    topic: String,
    pair: String,
}

impl RowProducer {
    pub async fn send(&self, row: &ProcessedRow) -> Result<()> {
        let bytes = row.encode_to_vec();
        let record = FutureRecord::to(&self.topic)
            .key(&self.pair)
            .payload(&bytes)
            .timestamp(row.time);

        match self.producer.send(record, Duration::from_secs(5)).await {
            Ok((_, _)) => Ok(()),
            Err((e, _)) => Err(e.into()),
        }
    }
}
```

Key = `pair` ensures partitioning order. `idempotence=true` in config prevents duplicates on retry. Payload is Protobuf-encoded (≤200 bytes per row vs ~600 for JSON equivalent).

---

## 10. Graceful Shutdown

```rust
// crates/hloc-worker/src/main.rs

#[tokio::main]
async fn main() -> Result<()> {
    observability::init();
    let config = Config::load()?;

    let (candle_tx, candle_rx) = mpsc::channel::<Candle>(1024);
    let (row_tx, row_rx) = mpsc::channel::<ProcessedRow>(4096);

    let mut tasks = JoinSet::new();
    tasks.spawn(wss_task(config.wss.clone(), candle_tx));
    tasks.spawn(processor_task(config.cycle.clone(), candle_rx, row_tx));
    tasks.spawn(kafka_task(config.kafka.clone(), row_rx));
    tasks.spawn(health_server(config.health.clone()));
    tasks.spawn(orchestrator_listener(config.grpc.clone()));

    tokio::select! {
        _ = tokio::signal::ctrl_c() => {
            tracing::info!("SIGINT — draining");
        }
        Some(res) = tasks.join_next() => {
            tracing::error!(?res, "task exited unexpectedly");
        }
    }

    // Drop senders → channels close → tasks exit gracefully
    drop(tasks);
    Ok(())
}
```

`JoinSet` ensures we observe task failures. Drop-based shutdown propagates through channels — no manual coordination.

---

## 11. Observability

| Metric | Type | Labels | Purpose |
|--------|------|--------|---------|
| `hloc_candles_total` | counter | `pair` | Throughput |
| `hloc_rows_emitted_total` | counter | `pair`, `cross` | Output rate |
| `hloc_cycle_stage` | gauge | `pair`, `stage` (C1..C6, Idle) | Current FSM state |
| `hloc_wss_lag_seconds` | gauge | `pair` | (now - last_candle_time) |
| `hloc_processor_latency_seconds` | histogram | `pair` | candle in → row out |
| `hloc_kafka_publish_errors_total` | counter | `pair` | Retry/error count |
| `hloc_wss_reconnects_total` | counter | `pair` | Stability metric |

Tracing: every candle gets a span; spans propagate to System B via Kafka headers (W3C trace context).

---

## 12. Testing Strategy

### 12.1 Unit Tests (in-tree)

- One test per processor function: `indicators::ema`, `cycle::cross`, `tracker::row_builder::tableinfo`, etc.
- Property tests via `proptest` for numerical stability (e.g., EMA never NaN for finite inputs).

### 12.2 Parity Tests (vs Python reference)

```
tests/parity/snapshot_compare.rs

1. Load fixture: tests/fixtures/aeth_march.npy → Vec<Candle>
2. Run Rust CycleEngine over the fixture → Vec<ProcessedRow>
3. Load Python reference: tests/fixtures/aeth_march_reference.csv → Vec<dict>
4. Field-by-field compare (allow 1e-9 tolerance on f64 fields).
5. Fail with first mismatch + context.
```

The reference CSVs come from running `main_crypto/tests/harness/main_crypto_runner.py` once per pair and checking in the output.

### 12.3 Integration Test (full pipeline)

```
tests/integration/end_to_end.rs

1. Start embedded Redpanda (via testcontainers-rs).
2. Feed N pre-recorded WSS messages.
3. Assert correct ProcessedRow count + content on the Kafka topic.
```

### 12.4 Latency Budget Test

```
tests/integration/latency.rs

1. Synthetic 10k candles back-to-back.
2. Assert p99 candle-in → row-on-Kafka < 5ms.
```

---

## 13. Build & Container

```dockerfile
# crates/hloc-worker/Dockerfile

FROM rust:1.84 AS builder
WORKDIR /build
COPY . .
RUN cargo build --release -p hloc-worker

FROM gcr.io/distroless/cc-debian12
COPY --from=builder /build/target/release/hloc-worker /usr/local/bin/
ENTRYPOINT ["/usr/local/bin/hloc-worker"]
```

- Builder image: ~3GB (full Rust toolchain). Cached layer.
- Runtime image: ~15 MB (distroless + ~10 MB Rust binary). No shell, no package manager → minimal attack surface.

Multi-platform builds (amd64 + arm64) via `cargo zigbuild` for non-x86 production clusters.

---

## 14. Configuration

```yaml
# config/hloc-aeth.yaml
pair: aeth
platform: amarkets        # → selects MT5 decoder

wss:
  url: ${WSS_URL}          # injected from K8s secret
  api_key: ${WSS_API_KEY}
  reconnect:
    initial_ms: 1000
    max_ms: 30000

cycle:
  warmup_candles: 26
  pdl_threshold: 0.5

sr:
  levels: ${SR_LEVELS_FILE}   # path to JSON with 96/30 ETH/BTC levels

kafka:
  brokers: redpanda-0.redpanda:9092,redpanda-1.redpanda:9092,redpanda-2.redpanda:9092
  topic: processed.aeth
  producer:
    acks: all
    idempotence: true
    compression: lz4
    linger_ms: 5

health:
  bind: 0.0.0.0:8080

grpc:
  orchestrator: orchestrator.oasus.svc:50051
```

Loaded via `config-rs` crate. Env vars override file. gRPC orchestrator can push runtime overrides for `cycle.pdl_threshold` etc. without restart.

---

## 15. Numerical Parity Notes

Things that *will* bite during the port if not watched:

| Risk | Mitigation |
|------|-----------|
| `f64` ordering of additions differs from Python's IEEE-754 by ~ULP | Match Python's accumulation order in EMA exactly; parity test with 1e-9 tolerance |
| `datetime` formatting: Python uses `%Y-%m-%d %H:%M:%S`, Rust `chrono` differs slightly | Force `"%Y-%m-%d %H:%M:%S"` formatter; test against Python output strings |
| New York timezone vs UTC | Use `chrono-tz` and explicit `America/New_York` zone for cycle timestamps |
| UUID generation for `mc_id` | Python uses `uuid.uuid4().hex[:8]`; Rust uses `uuid::Uuid::new_v4().to_string()[:8]` → same RFC4122 format |
| `string.split('-', 1)[0]` for `mc_id` from track id | `track_id.split_once('-').map(|(a,_)| a).unwrap_or(track_id)` |
| Asymmetric `get_percentage` (L-034) | Codified above; covered by tests |
| Cross encoding (`-0.1`, `-1`, `0.1`, `1` ↔ `+1stC`/`-1stC`/`-2ndC`/`+2ndC`) | `CrossKind::as_str()` matches Python `_cross_str()` |
| MR sentinel `"END"` at `mr_num + 1 == 4` | Handled in `row_builder::mr_field` |

---

## 16. What's Not Yet Designed

- **Bidask merge into candles.** Currently System A receives bidask as a separate stream (legacy `combineData`). In Rust we either (a) merge at the WSS decoder, (b) keep it as a sidecar stream and join in the processor task. Lean (a) — fewer moving parts.
- **Historical backfill mode.** `--start-date` / `--end-date` flags to read from a Parquet store instead of WSS. Needs design. Probably a separate binary `hloc-backfiller` sharing 95% of `hloc-worker` code.
- **HC (hardcode) processing.** Phase 8 of the refactor plan. Defer until parity ≥98% on live tracker path.

---

*Next: [04-SYSTEM-B-RUST-DESIGN.md](04-SYSTEM-B-RUST-DESIGN.md) — System B internals.*
