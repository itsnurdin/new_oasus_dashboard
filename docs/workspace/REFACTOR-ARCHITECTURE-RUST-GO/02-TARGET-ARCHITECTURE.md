# 02 — Target Architecture (Gold Standard)

**End state:** Three Rust services (A, B, C) connected by Redpanda (Kafka-compatible), orchestrated by Kubernetes, observed by Prometheus + Tempo + Loki, persisted to PostgreSQL+Timescale.

This document is the **destination**. The migration path is in [09-MIGRATION-ROADMAP.md](09-MIGRATION-ROADMAP.md).

---

## 1. Five Architectural Principles

1. **Data plane is dumb, control plane is smart.** Hot path = Kafka + Rust loop. Anything dynamic (config push, kill switches, rebalances) goes over gRPC, off the hot path.
2. **One pair = one process = one Kafka partition.** Isolation is enforced by the OS, not by the language. A crash in `hloc-aeth` cannot harm `hloc-abtc`.
3. **State is local; durability is via Kafka replay.** No shared databases on the hot path. Per-pair Redis snapshots are an optimization, not the source of truth.
4. **Backpressure is a first-class signal.** Producers stall if consumers fall behind; the system never silently drops or buffers unbounded.
5. **Schema evolution is forward+backward compatible.** Adding a field never breaks a downstream service. Removing one requires a deprecation cycle.

---

## 2. The Big Picture

```
┌──────────────────────────────────────────────────────────────────────────┐
│                            EXTERNAL WORLD                                │
├──────────────────────────────────────────────────────────────────────────┤
│  Alpaca WSS  │ Polygon WSS │ FX Broker WSS │ ...                          │
└────┬──────────────┬──────────────┬────────────────────────────────────────┘
     │              │              │
     │   (one TCP connection per pair × pod)
     ▼              ▼              ▼
┌──────────────────────────────────────────────────────────────────────────┐
│                           DATA PLANE                                     │
├──────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│  ┌─────── SYSTEM A — hloc workers (Rust, tokio) ──────┐                  │
│  │                                                    │                  │
│  │  Pod hloc-aeth   ──┐                              │                  │
│  │  Pod hloc-abtc   ──┤                              │                  │
│  │  Pod hloc-fxeth  ──┤                              │                  │
│  │  Pod hloc-fxbtc  ──┼─→ Redpanda topic              │                  │
│  │  Pod hloc-peth   ──┤    processed.{pair}            │                  │
│  │  Pod hloc-pbtc   ──┘    (6 topics × 1 partition)    │                  │
│  │                                                    │                  │
│  │  Each pod:                                         │                  │
│  │    WSS client (tokio-tungstenite)                  │                  │
│  │    → IndicatorEngine (MACD/Signal/SR)              │                  │
│  │    → CycleEngine (FSM in enum, C1→C6)              │                  │
│  │    → TrackerProcessor (row builder)                │                  │
│  │    → KafkaProducer (rdkafka)                       │                  │
│  └────────────────────────────────────────────────────┘                  │
│                            │                                             │
│                            ▼ (Redpanda cluster, 3 brokers)               │
│                                                                          │
│  ┌─────── SYSTEM B — aq-single workers (Rust, tokio) ─┐                  │
│  │                                                    │                  │
│  │  Pod aq-aeth     ──→ aq.single.aeth                │                  │
│  │  Pod aq-abtc     ──→ aq.single.abtc                │                  │
│  │  Pod aq-fxeth    ──→ aq.single.fxeth               │                  │
│  │  Pod aq-fxbtc    ──→ aq.single.fxbtc               │                  │
│  │  Pod aq-peth     ──→ aq.single.peth                │                  │
│  │  Pod aq-pbtc     ──→ aq.single.pbtc                │                  │
│  │                                                    │                  │
│  │  Each pod:                                         │                  │
│  │    KafkaConsumer(group=aq-{pair})                  │                  │
│  │    → AQSingleEngine (state struct, Z0-Z6 dispatch) │                  │
│  │    → snapshot per row                              │                  │
│  │    → KafkaProducer + Redis checkpoint              │                  │
│  └────────────────────────────────────────────────────┘                  │
│                            │                                             │
│                            ▼                                             │
│                                                                          │
│  ┌─────── SYSTEM C — set-aggregator (Rust, tokio) ────┐                  │
│  │                                                    │                  │
│  │  Pod set-aggregator (singleton)                    │                  │
│  │    6 × KafkaConsumer (one per aq.single.{pair})   │                  │
│  │    → WatermarkAligner (BTreeMap<ts, [Option;6]>)  │                  │
│  │    → SetStoryEngine (TSP_MANAGER as &mut self)    │                  │
│  │    → PostgresSink (sqlx, tokio-postgres)          │                  │
│  │    → RocksDB snapshot (every 60s)                 │                  │
│  └────────────────────────────────────────────────────┘                  │
│                            │                                             │
│                            ▼                                             │
│                   ┌────────────────────┐                                 │
│                   │  PostgreSQL 15+    │                                 │
│                   │  + TimescaleDB     │                                 │
│                   │                    │                                 │
│                   │  hloc_processed    │  ← optional debug sink          │
│                   │  aq_single         │  ← System B sink                │
│                   │  set_story_summary │  ← System C sink                │
│                   └────────────────────┘                                 │
└──────────────────────────────────────────────────────────────────────────┘

┌──────────────────────────────────────────────────────────────────────────┐
│                           CONTROL PLANE                                  │
├──────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│  ┌─── orchestrator (Rust, tonic gRPC) ────┐                              │
│  │  Config push: SR levels, time windows  │                              │
│  │  Kill switch: pause/resume per pair    │                              │
│  │  Replay request: rewind Kafka offset   │                              │
│  │  Health aggregation                    │                              │
│  └─┬──────────────────────────────────────┘                              │
│    │                                                                     │
│    │  gRPC (HTTP/2) — bidirectional streaming                            │
│    ▼                                                                     │
│  Every pod exposes:                                                      │
│    /healthz · /readyz · /metrics  (Prometheus)                           │
│    OrchestratorService (tonic)    (gRPC)                                 │
└──────────────────────────────────────────────────────────────────────────┘

┌──────────────────────────────────────────────────────────────────────────┐
│                           OBSERVABILITY                                  │
├──────────────────────────────────────────────────────────────────────────┤
│  Prometheus ◄── /metrics scrape ◄── all 14 pods (A:6, B:6, C:1, orch:1)  │
│  Grafana    ◄── dashboards over Prometheus + Loki + Tempo                │
│  Tempo      ◄── OTLP traces                ◄── all pods (W3C trace ctx)  │
│  Loki       ◄── structured logs (JSON)     ◄── all pods                  │
│  AlertManager ◄── Prometheus rules                                       │
└──────────────────────────────────────────────────────────────────────────┘
```

---

## 3. Component Inventory (Pod Count: 14)

| Pod | System | Replicas | CPU/Mem request | Image |
|-----|--------|---------:|-----------------|-------|
| `hloc-aeth` | A | 1 | 500m / 256Mi | `oasus/hloc-worker:vN` |
| `hloc-abtc` | A | 1 | 500m / 256Mi | `oasus/hloc-worker:vN` |
| `hloc-fxeth` | A | 1 | 500m / 256Mi | `oasus/hloc-worker:vN` |
| `hloc-fxbtc` | A | 1 | 500m / 256Mi | `oasus/hloc-worker:vN` |
| `hloc-peth` | A | 1 | 500m / 256Mi | `oasus/hloc-worker:vN` |
| `hloc-pbtc` | A | 1 | 500m / 256Mi | `oasus/hloc-worker:vN` |
| `aq-aeth` | B | 1 | 250m / 256Mi | `oasus/aq-single:vN` |
| `aq-abtc` | B | 1 | 250m / 256Mi | `oasus/aq-single:vN` |
| `aq-fxeth` | B | 1 | 250m / 256Mi | `oasus/aq-single:vN` |
| `aq-fxbtc` | B | 1 | 250m / 256Mi | `oasus/aq-single:vN` |
| `aq-peth` | B | 1 | 250m / 256Mi | `oasus/aq-single:vN` |
| `aq-pbtc` | B | 1 | 250m / 256Mi | `oasus/aq-single:vN` |
| `set-aggregator` | C | **1** (singleton — must not scale) | 1000m / 1Gi | `oasus/set-aggregator:vN` |
| `orchestrator` | control | 1 (HA pair when mature) | 250m / 256Mi | `oasus/orchestrator:vN` |

**Total day-1 footprint:** 14 pods, ~5 CPU cores, ~4 GiB RAM. Fits in a single 4-node Kubernetes cluster with substantial headroom.

---

## 4. The Data Plane

### 4.1 Topics

| Topic | Partitions | Replication | Retention | Key | Value schema |
|-------|-----------:|-----------:|----------:|-----|--------------|
| `processed.aeth` | 1 | 3 | 7d | `aeth` | `ProcessedRow` (Protobuf) |
| `processed.abtc` | 1 | 3 | 7d | `abtc` | `ProcessedRow` |
| `processed.fxeth` | 1 | 3 | 7d | `fxeth` | `ProcessedRow` |
| `processed.fxbtc` | 1 | 3 | 7d | `fxbtc` | `ProcessedRow` |
| `processed.peth` | 1 | 3 | 7d | `peth` | `ProcessedRow` |
| `processed.pbtc` | 1 | 3 | 7d | `pbtc` | `ProcessedRow` |
| `aq.single.aeth` | 1 | 3 | 14d | `aeth` | `AqSingleRow` (Protobuf) |
| `aq.single.abtc` | 1 | 3 | 14d | `abtc` | `AqSingleRow` |
| `aq.single.fxeth` | 1 | 3 | 14d | `fxeth` | `AqSingleRow` |
| `aq.single.fxbtc` | 1 | 3 | 14d | `fxbtc` | `AqSingleRow` |
| `aq.single.peth` | 1 | 3 | 14d | `peth` | `AqSingleRow` |
| `aq.single.pbtc` | 1 | 3 | 14d | `pbtc` | `AqSingleRow` |
| `dlq.processed` | 3 | 3 | 30d | any | `DeadLetter` (raw bytes + reason) |
| `dlq.aq.single` | 3 | 3 | 30d | any | `DeadLetter` |

**Why 1 partition per pair?** Per-pair ordering is mandatory (cycle state machine must see candles in order). Adding partitions would break ordering. The throughput per pair is ~1 message/minute live, ~10k/sec for backfill — well within a single partition's capacity (~100k msg/s on Redpanda).

**Why retention 7d / 14d?** Lets a downstream service rebuild state from scratch by replay without going back to DB. 14d on AQ Single because System C consumes those — longer buffer for C downtime.

### 4.2 Consumer Groups

| Group | Topics | Members |
|-------|--------|---------|
| `aq-aeth` | `processed.aeth` | `aq-aeth` pod |
| `aq-abtc` | `processed.abtc` | `aq-abtc` pod |
| `aq-fxeth` | `processed.fxeth` | `aq-fxeth` pod |
| `aq-fxbtc` | `processed.fxbtc` | `aq-fxbtc` pod |
| `aq-peth` | `processed.peth` | `aq-peth` pod |
| `aq-pbtc` | `processed.pbtc` | `aq-pbtc` pod |
| `set-aggregator` | `aq.single.aeth`, `.abtc`, `.fxeth`, `.fxbtc`, `.peth`, `.pbtc` | `set-aggregator` pod |

Each System B pod is in its own consumer group → independent offset tracking → restart of one pair doesn't affect others.

### 4.3 Backpressure & Flow Control

Producer config (`rdkafka`):
- `acks = all` (durability)
- `enable.idempotence = true` (no duplicates on retry)
- `compression.type = lz4` (best speed/ratio)
- `linger.ms = 5` (small batch, low latency)
- `batch.size = 16KB`
- `queue.buffering.max.messages = 10_000`
- On queue full → producer task `.await`s, upstream stalls naturally

Consumer config:
- `enable.auto.commit = false` (manual commit after sink confirms)
- `max.poll.records = 100`
- Commit cadence: every 10 successfully processed records
- On lag > 1000 messages → Prometheus alert

---

## 5. The Control Plane

### 5.1 Orchestrator Service (gRPC)

```protobuf
// proto/orchestrator/v1/orchestrator.proto
service Orchestrator {
  rpc PushConfig(PushConfigRequest) returns (PushConfigResponse);
  rpc PauseWorker(PauseWorkerRequest) returns (PauseWorkerResponse);
  rpc ResumeWorker(ResumeWorkerRequest) returns (ResumeWorkerResponse);
  rpc Replay(ReplayRequest) returns (stream ReplayProgress);
  rpc HealthSummary(google.protobuf.Empty) returns (HealthSummary);
  rpc StreamEvents(StreamEventsRequest) returns (stream Event);
}
```

### 5.2 Why gRPC and Not REST?

- HTTP/2 multiplexing + bidirectional streaming for live event push.
- Type-safe wire format via shared `.proto` schemas — same toolchain as Kafka payloads.
- `tonic` (Rust gRPC server) is mature; ~50 LOC per RPC handler.

### 5.3 Why Not Kafka for Control?

- Kafka has at-least-once delivery; control commands need exactly-once with response.
- "Pause worker" requires synchronous ack; Kafka is async by design.
- Kafka is for *event* streams; control plane is a *request/response* surface.

---

## 6. The State Plane

### 6.1 Hot State (in-process)

- **System A CycleEngine state**: ~200 bytes of `enum` + tracker `Vec<Track>` per pod. In-process.
- **System B AQSingleEngine state**: ~5KB of nested struct per pod. In-process.
- **System C TSP_MANAGER state**: ~50KB (6× per-pair contexts + cross-pair overlap matrix). In-process.

### 6.2 Warm State (Redis)

- System B snapshot per pair, written every 10 rows via `SET aq:single:{pair}:state <bincode-serialized-struct>`.
- TTL = 1 hour (must be refreshed by live system; if pod down >1h, falls back to Kafka replay).
- ~5KB × 6 = 30KB total Redis usage.

### 6.3 Durable State (RocksDB on local SSD)

- System C TSP_MANAGER snapshot every 60s, written via `rocksdb` crate to PV-mounted SSD.
- Survives pod restart without Kafka replay (fast recovery).
- Snapshot key: `tsp:{epoch_minute}`; retains last 24h.

### 6.4 Cold State (PostgreSQL + TimescaleDB)

- `hloc_processed` — optional, for query/dashboard purposes
- `aq_single` — durable AQ output per pair
- `set_story_summary` — durable Set Story output

TimescaleDB hypertables on `time` column. Compression policy: data >7d old is compressed (~10× size reduction).

---

## 7. Failure Domains

| Failure | Blast radius | Recovery |
|---------|--------------|----------|
| One System A pod (e.g., `hloc-aeth`) crashes | 1 pair stalls | K8s restarts; WSS reconnects; CycleEngine bootstraps from Kafka replay (~30s) |
| One System B pod crashes | 1 pair stalls | K8s restarts; AQ engine reloads from Redis snapshot; replays Kafka from snapshot offset (~1s) |
| System C pod crashes | **All set-story output stops** | K8s restarts; loads RocksDB snapshot; replays from snapshot offset (~5s of Kafka data) |
| Redpanda broker crashes | Tolerated (3-broker cluster, RF=3) | Brokers self-heal; clients reconnect transparently |
| Postgres unavailable | Set Story writes buffer in memory (bounded) | When DB returns, drain buffer; if buffer fills, pause C and alert |
| Orchestrator crashes | Data plane unaffected | K8s restarts; missed control commands must be re-issued |

**Critical SPOF:** System C. It is *by design* a singleton because TSP_MANAGER is cross-pair global state. Mitigation: fast restart (RocksDB), aggressive readiness probe, run on dedicated node with anti-affinity.

---

## 8. Security Posture

- **Secrets in K8s Secrets** (later: HashiCorp Vault). WSS API keys, DB creds, Redis creds.
- **mTLS between pods** for gRPC (control plane). Optional for Kafka (Redpanda supports SASL/SCRAM).
- **Network policies:** System A pods can only egress to WSS endpoints + Redpanda. No inter-System-A traffic.
- **No public ingress** to data plane. Orchestrator gRPC is cluster-internal; admin access via `kubectl port-forward`.
- **Image signing**: Cosign + Sigstore. Reject unsigned images via Kyverno admission policy.

---

## 9. Capacity Planning (Day 1)

Per-pod headroom assumes peak load × 3 (NFP, market open):

| System | Per-pod load (peak) | Headroom |
|--------|---------------------|----------|
| System A | 1 candle/min + bidask ~50 ticks/sec → ~5ms CPU/candle, ~50µs/tick | 99% idle |
| System B | 1 row/min (post-System-A) → ~500µs/row | 99.9% idle |
| System C | 6 rows/min → ~1ms/aligned-tick | 99.9% idle |

OASUS is wildly over-provisioned at minute-bar cadence. **Real concern:** historical backfill, which can push throughput to 10k rows/sec per pair. The numbers still work — Rust handles it without breaking a sweat — but System C's watermark aligner needs to be tested at this rate.

---

## 10. What's *Not* In This Architecture

Things we explicitly chose not to add — and when we'd reconsider:

| Component | Why not now | When to add |
|-----------|------------|-------------|
| **Apache Flink** | Watermark alignment in System C is ~300 LOC of Rust; Flink is JVM + ops burden | If System C needs distributed state >100 GB |
| **Service mesh (Istio/Linkerd)** | 14 pods, mTLS via tonic is sufficient | At >30 pods or multi-cluster |
| **GraphQL gateway** | No external API yet | When you build the dashboard |
| **Multi-region** | Single-region is fine for now; latency to brokers is the constraint | When you add a second exchange in another region |
| **Stream-stream joins** | Set aggregator is the only join; it's bounded 6-way | If A→B fans out to 20+ topics |
| **Schema registry GUI** | Buf CLI or Confluent CLI is enough | When the team grows past 5 |
| **Auto-scaling (HPA)** | Pair workers are 1-replica by design (per-pair partition order) | Never for data plane; maybe for orchestrator |

---

## 11. Why This Will Survive 5 Years

- **Kafka API at the boundaries.** If Redpanda goes away, switch to Apache Kafka with a config change.
- **Protobuf schemas in a versioned repo.** Adding fields is non-breaking; removing follows a deprecation cycle.
- **Rust 2021/2024 edition** plus minimal deps (tokio, rdkafka, prost, tonic, sqlx, rocksdb, redis). All mature, all governed by responsive maintainers.
- **One pair per pod.** Adding currency pair #7 is a single Helm value flip plus a Kafka topic create.
- **Stateless processors in System B.** Logic changes deploy without state migration.

---

*Next: [03-SYSTEM-A-RUST-DESIGN.md](03-SYSTEM-A-RUST-DESIGN.md) — System A internals.*
