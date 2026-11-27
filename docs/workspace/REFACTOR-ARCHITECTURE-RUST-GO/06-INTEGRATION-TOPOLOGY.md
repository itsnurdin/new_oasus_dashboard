# 06 — Integration Topology

**Question this doc answers:** How do A, B, and C talk to each other? Kafka? gRPC? Aeron? Shared memory? UDS? **Pick one per channel; justify each.**

---

## 1. Decision Summary

| Channel | Decision | Wire | Rationale |
|---------|----------|------|-----------|
| **A → B** (data plane) | **Redpanda (Kafka API)** | Protobuf | Decouples failure domains; replayable; ordered per-pair |
| **B → C** (data plane) | **Redpanda** | Protobuf | Same — uniform topology, one client library |
| **A/B/C → PostgreSQL** (durable sink) | `sqlx`/`tokio-postgres` over TCP | SQL | Standard; pooled connections |
| **A/B/C ← Orchestrator** (control plane) | **gRPC over HTTP/2** | Protobuf | Type-safe RPCs; bidirectional streaming for live events |
| **B → Redis** (warm snapshot) | RESP3 over TCP | bincode bytes | Fast K/V; native TTL |
| **C → RocksDB** (durable snapshot) | Embedded library | bincode bytes | Local SSD; no network hop |
| **Pod → Prometheus** | HTTP scrape on `/metrics` | text/plain | Industry default |
| **Pod → Tempo** (traces) | OTLP/HTTP | Protobuf | Standard OpenTelemetry |
| **Pod → Loki** (logs) | HTTP push | JSON | Centralized log query |

**The big choice — Redpanda over Apache Kafka:**
- Kafka API-compatible (same `rdkafka` client; zero code change to switch).
- Single Go binary, no JVM, no ZooKeeper.
- ~10× lower P99 produce latency (microseconds vs milliseconds at small payloads).
- Lower operational cost: ~25% the RAM, no GC tuning.
- License: BSL (Business Source License) — free for our self-host use; revenue threshold beyond what OASUS will hit pre-revenue.

**If you'd rather use Apache Kafka:** every diagram and decision below holds. Replace the broker; everything else is identical.

---

## 2. Kafka Topology

```
                  ┌──────────────────────────────────┐
                  │     Redpanda Cluster (3 brokers) │
                  │     RF=3, min-insync-replicas=2  │
                  └──────────────────────────────────┘
                              ▲             │
        ┌─────────────────────┘             └─────────────────────┐
        │                                                         │
        │  produces                                       consumes│
        │                                                         │
  ┌─────┴──────┐                                            ┌─────┴───────┐
  │ System A   │  ────► processed.{pair} × 6  ────►         │ System B    │
  │ (6 pods)   │                                            │ (6 pods)    │
  └────────────┘                                            └─────────────┘
                                                                  │
                                                                  │ produces
                                                                  ▼
                                                          aq.single.{pair} × 6
                                                                  │
                                                                  │ consumes (all 6)
                                                                  ▼
                                                            ┌──────────────┐
                                                            │ System C     │
                                                            │ (1 pod)      │
                                                            └──────────────┘
```

### 2.1 Topic Catalog

| Topic | Partitions | RF | min-ISR | Retention | Cleanup policy | Key | Value |
|-------|-----------:|---:|--------:|----------:|---------------|-----|-------|
| `processed.aeth` | 1 | 3 | 2 | 7d | delete | `aeth` | `ProcessedRow` |
| `processed.abtc` | 1 | 3 | 2 | 7d | delete | `abtc` | `ProcessedRow` |
| `processed.fxeth` | 1 | 3 | 2 | 7d | delete | `fxeth` | `ProcessedRow` |
| `processed.fxbtc` | 1 | 3 | 2 | 7d | delete | `fxbtc` | `ProcessedRow` |
| `processed.peth` | 1 | 3 | 2 | 7d | delete | `peth` | `ProcessedRow` |
| `processed.pbtc` | 1 | 3 | 2 | 7d | delete | `pbtc` | `ProcessedRow` |
| `aq.single.aeth` | 1 | 3 | 2 | 14d | delete | `aeth` | `AqSingleRow` |
| `aq.single.abtc` | 1 | 3 | 2 | 14d | delete | `abtc` | `AqSingleRow` |
| `aq.single.fxeth` | 1 | 3 | 2 | 14d | delete | `fxeth` | `AqSingleRow` |
| `aq.single.fxbtc` | 1 | 3 | 2 | 14d | delete | `fxbtc` | `AqSingleRow` |
| `aq.single.peth` | 1 | 3 | 2 | 14d | delete | `peth` | `AqSingleRow` |
| `aq.single.pbtc` | 1 | 3 | 2 | 14d | delete | `pbtc` | `AqSingleRow` |
| `dlq.processed` | 3 | 3 | 2 | 30d | delete | random | `DeadLetter` |
| `dlq.aq.single` | 3 | 3 | 2 | 30d | delete | random | `DeadLetter` |
| `orchestrator.events` | 3 | 3 | 2 | 24h | delete | event id | `OrchestratorEvent` |

**Why 1 partition per pair topic?** Per-pair message ordering is mandatory (cycle FSM depends on it). More partitions would split a pair across consumers, breaking order. Throughput per pair is far below a single partition's capacity.

**Why RF=3 / min-ISR=2?** Survives 1 broker loss without data loss; survives 2 broker loss with read-only degradation. Standard for production Kafka.

**Why 14d retention on B→C topics?** Lets System C catch up after a long outage (e.g., weekend incident) without falling off the back of the log.

### 2.2 Consumer Groups

| Group | Topics | Behavior |
|-------|--------|---------|
| `aq-aeth` | `processed.aeth` | Manual commit after PG write; lag-monitored |
| `aq-abtc` | `processed.abtc` | Same |
| `aq-fxeth` | `processed.fxeth` | Same |
| `aq-fxbtc` | `processed.fxbtc` | Same |
| `aq-peth` | `processed.peth` | Same |
| `aq-pbtc` | `processed.pbtc` | Same |
| `set-aggregator` | All 6 `aq.single.*` | Single consumer in group → all 6 topics → single pod |

### 2.3 Client Configuration (Rust `rdkafka`)

**Producer (System A and B):**
```rust
let producer: FutureProducer = ClientConfig::new()
    .set("bootstrap.servers", &brokers)
    .set("client.id", &format!("hloc-{pair}"))
    .set("acks", "all")
    .set("enable.idempotence", "true")
    .set("max.in.flight.requests.per.connection", "5")
    .set("retries", "10")
    .set("compression.type", "lz4")
    .set("linger.ms", "5")
    .set("batch.size", "16384")
    .set("queue.buffering.max.kbytes", "32768")    // 32 MB queue
    .set("message.timeout.ms", "30000")
    .create()?;
```

**Consumer (System B and C):**
```rust
let consumer: StreamConsumer = ClientConfig::new()
    .set("bootstrap.servers", &brokers)
    .set("group.id", &group_id)
    .set("enable.auto.commit", "false")
    .set("auto.offset.reset", "earliest")
    .set("max.poll.interval.ms", "300000")
    .set("session.timeout.ms", "10000")
    .set("isolation.level", "read_committed")
    .create()?;
```

**Manual commit** = exactly-once write to downstream sink (Kafka + Postgres). Commit after the sink confirms.

### 2.4 Backpressure

**Producer queue full** → `producer.send(...).await` blocks → upstream task blocks → WSS task stops reading → TCP backpressure all the way back to the broker. No drops.

**Consumer lag** → if PG writer falls behind, we don't commit offsets → on restart, replay from last commit. Bounded duplication (at-most one commit interval = 10 rows) is absorbed by idempotent upsert.

**Cluster overload** → Redpanda's hierarchical priority quotas; we configure modest CPU/throughput quotas per client so a runaway pod cannot starve others.

---

## 3. gRPC Control Plane

```
              ┌────────────────────────┐
              │  Orchestrator pod      │
              │  (gRPC server, tonic)  │
              └─────────┬──────────────┘
                        │ gRPC, mTLS, HTTP/2
                        │
    ┌───────────────────┼───────────────────┐
    │                   │                   │
    ▼                   ▼                   ▼
┌─────────┐       ┌─────────┐       ┌──────────────┐
│ hloc-X  │       │  aq-X   │       │set-aggregator│
│ (6 pods)│       │ (6 pods)│       │  (1 pod)     │
└─────────┘       └─────────┘       └──────────────┘
```

### 3.1 Orchestrator Service Definition

```protobuf
// proto/orchestrator/v1/orchestrator.proto
syntax = "proto3";
package oasus.orchestrator.v1;

import "google/protobuf/timestamp.proto";
import "google/protobuf/empty.proto";

service Orchestrator {
  // Worker registers with orchestrator at startup.
  rpc Register(RegisterRequest) returns (RegisterResponse);

  // Orchestrator pushes config updates (no restart needed for many fields).
  rpc PushConfig(PushConfigRequest) returns (PushConfigResponse);

  // Pause / resume worker (drains pipeline, holds Kafka commit).
  rpc PauseWorker(WorkerControlRequest) returns (WorkerControlResponse);
  rpc ResumeWorker(WorkerControlRequest) returns (WorkerControlResponse);

  // Request a Kafka replay from a specific offset.
  rpc Replay(ReplayRequest) returns (stream ReplayProgress);

  // Worker streams health updates.
  rpc StreamHealth(stream HealthUpdate) returns (google.protobuf.Empty);

  // Operator-facing summary.
  rpc HealthSummary(google.protobuf.Empty) returns (HealthSummaryResponse);
}

message RegisterRequest {
  string worker_id = 1;       // e.g. "hloc-aeth"
  string worker_type = 2;     // "hloc" | "aq" | "set"
  string pair = 3;            // "aeth" or empty for set-aggregator
  string version = 4;         // semver
  google.protobuf.Timestamp started_at = 5;
}

message PushConfigRequest {
  string worker_id = 1;
  map<string, string> overrides = 2;  // dotted-path overrides for YAML config
}

message WorkerControlRequest {
  string worker_id = 1;
  string reason = 2;
}

message ReplayRequest {
  string worker_id = 1;
  string topic = 2;
  int64 from_offset = 3;
  int64 to_offset = 4;       // -1 = up-to-latest
}

message ReplayProgress {
  int64 processed = 1;
  int64 total = 2;
  optional string error = 3;
}

message HealthUpdate {
  string worker_id = 1;
  google.protobuf.Timestamp at = 2;
  HealthStatus status = 3;
  map<string, double> metrics = 4;   // last_kafka_lag, last_candle_age, etc.
}

enum HealthStatus {
  HEALTH_UNKNOWN = 0;
  HEALTH_HEALTHY = 1;
  HEALTH_DEGRADED = 2;
  HEALTH_UNHEALTHY = 3;
}

message HealthSummaryResponse {
  repeated WorkerHealth workers = 1;
}

message WorkerHealth {
  string worker_id = 1;
  HealthStatus status = 2;
  google.protobuf.Timestamp last_seen = 3;
  string version = 4;
}
```

### 3.2 Why gRPC and Not REST

- **Type safety**: same `.proto` toolchain as Kafka payloads; one schema source.
- **Bidirectional streaming**: `StreamHealth` lets workers push health continuously without HTTP polling.
- **HTTP/2 multiplexing**: one connection per worker; ~50 streams per connection budget.
- **Cancellation**: client-side timeout cleanly cancels long-running replay calls.

### 3.3 Why Not Use Kafka for Control

We considered using `orchestrator.events` Kafka topic for everything:

| Concern | gRPC | Kafka |
|---------|------|-------|
| Request/response (e.g., `PauseWorker` ack) | Native | Awkward (publish + listen for reply topic) |
| Synchronous backpressure | Native | Async only |
| Per-client targeting | Native | Awkward (filter on worker_id) |
| Stream cancellation | Native | None (Kafka client must keep consuming) |
| Audit log of control commands | Add Kafka sink | Built-in |

**Hybrid: gRPC for commands, Kafka topic for audit log.** Every gRPC call is also published to `orchestrator.events` for replay/audit.

### 3.4 mTLS

- Orchestrator and workers all have client certs issued by an internal CA (cert-manager + Vault PKI).
- Workers verify orchestrator cert via SAN check.
- Orchestrator verifies worker certs and uses CN as `worker_id`.
- Rotation: 24h cert lifetime, auto-rotation via cert-manager.

---

## 4. Latency Budget (End-to-End)

Per-candle, end-to-end (WSS message → Postgres `set_story_summary` row):

| Stage | Median | P99 | Source |
|-------|-------:|----:|--------|
| WSS → System A processor | 1 ms | 5 ms | Network + decode |
| System A processing | 0.5 ms | 2 ms | CycleEngine + RowBuilder |
| System A → Redpanda produce | 2 ms | 10 ms | TCP + LZ4 + flush |
| Redpanda → System B consume | 5 ms | 20 ms | Poll interval |
| System B AqSingleEngine | 0.5 ms | 2 ms | State mutation + clone |
| System B → Redpanda produce | 2 ms | 10 ms | TCP + LZ4 + flush |
| Redpanda → System C consume | 5 ms | 20 ms | Poll interval |
| System C alignment buffer | 0 ms (fast path) / 30 s (worst case) | — | Watermark grace |
| System C TSP update + compute | 1 ms | 5 ms | Cross-pair work |
| System C → Postgres write | 5 ms | 30 ms | TCP + insert |
| **Total (fast path)** | **22 ms** | **104 ms** | — |
| **Total (worst case)** | **— ** | **~30 s** | Alignment grace + lag |

For minute-bar candles, 100 ms P99 end-to-end is **massively** within budget. The watermark grace period of 30s dominates worst-case latency; this is by design (alignment over latency).

---

## 5. Alternatives We Considered

### 5.1 Direct in-process or shared memory (skip Kafka)

```
hloc → mpsc::channel → aq → mpsc::channel → set
```

**Rejected because:**
- Failure of one component crashes the chain.
- No replay without re-running everything from source.
- Cannot deploy components independently.
- Latency saving (~10 ms) doesn't matter at minute cadence.

**When to revisit:** Never for OASUS. Reasonable for HFT where microseconds matter.

### 5.2 Aeron (UDP messaging)

**Rejected because:**
- Designed for microsecond-latency multicast; overkill at minute cadence.
- Loses replayability (in-memory log).
- Smaller community vs Kafka tooling ecosystem.

**When to revisit:** If you ever build a sub-millisecond order execution layer.

### 5.3 gRPC streaming between A → B → C

**Rejected because:**
- Tight coupling: B must be up for A to produce.
- No replay: A can't help B catch up after restart.
- Kafka's at-least-once + idempotent sinks gives us exactly-once for free.

### 5.4 Apache Pulsar

**Rejected because:**
- Operational complexity (BookKeeper + ZooKeeper + brokers).
- No clear win over Redpanda for our throughput.
- Smaller Rust client ecosystem.

### 5.5 NATS / NATS JetStream

**Considered** for control plane.

**Rejected because:**
- We have one orchestrator and 13 workers — gRPC is simpler.
- JetStream adds another infrastructure component to operate.
- The audit-trail benefit is handled by the `orchestrator.events` Kafka topic.

**When to revisit:** If we get to multi-region / multi-cluster — NATS clustering is very good there.

---

## 6. Network Topology in Kubernetes

```
┌────────────────────── Kubernetes Cluster ─────────────────────────────────┐
│                                                                            │
│  Namespace: oasus                                                          │
│                                                                            │
│  ┌────────── Egress ──────────┐                                            │
│  │  alpaca.markets:443        │ ← hloc-aeth, hloc-fxeth, hloc-peth         │
│  │  polygon.io:443            │ ← hloc-peth, hloc-pbtc                     │
│  │  fx-broker.com:443         │ ← hloc-fxeth, hloc-fxbtc                   │
│  └────────────────────────────┘                                            │
│                                                                            │
│  Services (ClusterIP):                                                     │
│    redpanda-bootstrap:9092         (Kafka API to internal pods)            │
│    redpanda-admin:9644             (admin API)                             │
│    orchestrator:50051              (gRPC)                                  │
│    postgres-primary:5432           (write)                                 │
│    postgres-replica:5432           (read)                                  │
│    redis:6379                      (snapshots)                             │
│    prometheus:9090                                                         │
│    grafana:3000                                                            │
│    tempo:3200, loki:3100                                                   │
│                                                                            │
│  StatefulSets:                                                             │
│    redpanda (3 replicas, PV-backed)                                        │
│    postgres-primary (1 + replica)                                          │
│    redis (1)                                                               │
│                                                                            │
│  Deployments (with replica=1 unless noted):                                │
│    hloc-aeth, hloc-abtc, hloc-fxeth, hloc-fxbtc, hloc-peth, hloc-pbtc      │
│    aq-aeth, aq-abtc, aq-fxeth, aq-fxbtc, aq-peth, aq-pbtc                  │
│    set-aggregator                                                          │
│    orchestrator (replica=2 active-passive when mature)                     │
│                                                                            │
│  NetworkPolicies:                                                          │
│    hloc-* → egress: WSS endpoints, redpanda                                │
│    aq-*   → egress: redpanda, postgres-primary, redis                      │
│    set-aggregator → egress: redpanda, postgres-primary                     │
│    orchestrator → egress: all pods (gRPC fan-out)                          │
│                                                                            │
└────────────────────────────────────────────────────────────────────────────┘
```

---

## 7. Dead Letter Topics

When a message can't be processed:
- **Bad payload (schema mismatch, decode error)** → publish to `dlq.{topic}` with original bytes + reason header.
- **Persistent DB failure** → keep in Kafka (no DLQ — replay when DB returns).
- **Logic error / panic** → log + commit + DLQ (skip the bad row, don't block the stream).

DLQ retention: 30 days. Operator reviews `dlq.*` topics during weekly ops review; either reprocesses, or marks as data quality issue and discards.

---

## 8. Schema Compatibility

| Compat mode | Forward | Backward | Full |
|-------------|:-------:|:--------:|:----:|
| Add optional field | ✓ | ✓ | ✓ |
| Remove optional field | ✗ | ✓ | ✗ |
| Rename field | ✗ | ✗ | ✗ |
| Change field type | ✗ | ✗ | ✗ |
| Add enum value | ✓ | ✗ | ✗ |

**OASUS policy: full compatibility for all data plane schemas.** Means:
- Adding fields is non-breaking.
- Removing fields requires a deprecation cycle (3 versions).
- Renames are forbidden; use new field + deprecation cycle.

Enforced via Buf Schema Registry + CI lint (`buf breaking`).

---

## 9. Schema Registry

**Choice: Buf Schema Registry** (self-hosted or BSR cloud).

Why Buf over Confluent Schema Registry:
- Native `.proto` (Confluent SR is Avro-first; Protobuf support is grafted on).
- `buf breaking` CLI for CI breaking-change detection.
- `buf format` / `buf lint` for schema quality.
- Better workflow with Rust (`prost-build` ↔ Buf integrate).

Confluent SR works too if your team already runs Confluent Platform.

---

## 10. Idempotency End-to-End

The data plane is **at-least-once** (Kafka guarantee). To get exactly-once at the durable sinks:

| Sink | Idempotency key | Strategy |
|------|-----------------|----------|
| Postgres `aq_single` | `(pair, time)` | `ON CONFLICT (pair, time) DO UPDATE` |
| Postgres `set_story_summary` | `(time)` | `ON CONFLICT (time) DO UPDATE` |
| Redis snapshot | `aq:single:{pair}:state` | Last write wins (state is monotonic + ts) |
| RocksDB snapshot | `tsp:{epoch_min}` | Last write wins per minute |
| Kafka downstream produce | producer `idempotence=true` | Broker dedupes by `producer_id + sequence` |

**Net effect: each row appears exactly once in each durable store**, regardless of retries.

---

## 11. Cost Sketch (Day 1)

| Component | Footprint | Monthly cost (rough, self-hosted) |
|-----------|-----------|----------------------------------:|
| 14 pods × 0.5 CPU avg × 256 MB avg | ~7 CPU / 4 GB | $50 if on cheap VPS / $200 on managed K8s |
| Redpanda (3 brokers × 2 CPU × 8 GB × 100 GB SSD) | 6 CPU / 24 GB / 300 GB | $300 |
| PostgreSQL (1 primary + 1 replica, 2 CPU × 4 GB × 100 GB) | 4 CPU / 8 GB / 200 GB | $150 |
| Redis (1 × 1 CPU × 2 GB) | 1 / 2 | $20 |
| Observability stack (Prometheus + Grafana + Tempo + Loki) | 4 CPU / 8 GB / 100 GB | $100 |
| Total | ~20 CPU / 50 GB / 600 GB | **~$700/mo** |

On a managed cloud (AWS/GCP/Azure) double-to-quadruple this. Affordable for what you get.

---

## 12. Open Operational Questions

1. **Single Redpanda cluster for all data and audit?** Likely yes for v1; split if `orchestrator.events` ever interferes with data plane throughput.
2. **Postgres on-cluster or managed?** Start on-cluster (StatefulSet + Longhorn or local PV). Move to managed (RDS / Cloud SQL) when ops burden exceeds value.
3. **TimescaleDB or vanilla Postgres?** Timescale for the time-series tables (`hloc_processed`, `aq_single`, `set_story_summary`); vanilla for ops tables. Single instance hosts both.
4. **Backup cadence?** WAL archiving + daily base backup to object storage. Disaster recovery target: RPO 5 min, RTO 30 min.

---

*Next: [07-DATA-CONTRACTS-SCHEMAS.md](07-DATA-CONTRACTS-SCHEMAS.md) — the actual `.proto` files.*
