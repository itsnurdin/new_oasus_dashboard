# OASUS — Rust/Go Refactor Architecture Plan

**Status:** PROPOSAL (v1.0)
**Author:** Architecture review session — 2026-05-23
**Audience:** nurdinhijra (owner), future implementers
**Source systems being replaced:**
- **A** = `main_crypto/` (Python — HLOC processing, cycle engine, tracker rows)
- **B** = `main_aqsingle/` (Python — AQ Single Story, per-pair state machine)
- **C** = `main_aqset/` (Python — AQ Set Story, 6-way fan-in aggregator)

---

## 0. TL;DR — The Three Decisions

1. **Language: Rust everywhere.** Go is a viable fallback for System C, but Rust wins on state-machine type safety (sum types) and zero-GC determinism. Mixed Rust+Go costs you a shared schema toolchain and two build pipelines for marginal gain. Pick one — pick Rust. (Full decision: [01-LANGUAGE-DECISION-RUST-VS-GO.md](01-LANGUAGE-DECISION-RUST-VS-GO.md))

2. **Transport: Redpanda (Kafka API) for A→B→C; gRPC for control plane; in-process channels inside each service.** Apache Kafka is the safe choice; Redpanda is the *fast* choice — Kafka-wire-compatible, no JVM, single binary, ~10× lower tail latency. Same client libraries (`rdkafka` for Rust). (Full design: [06-INTEGRATION-TOPOLOGY.md](06-INTEGRATION-TOPOLOGY.md))

3. **Schema: Protobuf + Confluent Schema Registry (Redpanda flavor).** Forward/backward compatible by default, native gRPC use, smaller wire than JSON. Avro is the alternative if you go Kafka-heavy with Schema Registry; rkyv/Cap'n Proto only if profiling shows wire-format CPU is the bottleneck. (Full design: [07-DATA-CONTRACTS-SCHEMAS.md](07-DATA-CONTRACTS-SCHEMAS.md))

---

## 1. Document Map

| # | Document | Purpose |
|---|----------|---------|
| **00** | [00-INDEX.md](00-INDEX.md) | This file — TL;DR + navigation |
| **01** | [01-LANGUAGE-DECISION-RUST-VS-GO.md](01-LANGUAGE-DECISION-RUST-VS-GO.md) | Rust vs Go scoring per layer; final pick with rationale |
| **02** | [02-TARGET-ARCHITECTURE.md](02-TARGET-ARCHITECTURE.md) | End-state A→B→C deployment diagram; data plane vs control plane |
| **03** | [03-SYSTEM-A-RUST-DESIGN.md](03-SYSTEM-A-RUST-DESIGN.md) | System A in Rust — crate layout, hot-path types, cycle FSM in `enum` |
| **04** | [04-SYSTEM-B-RUST-DESIGN.md](04-SYSTEM-B-RUST-DESIGN.md) | System B in Rust — processor pipeline, state struct, zone dispatch |
| **05** | [05-SYSTEM-C-RUST-DESIGN.md](05-SYSTEM-C-RUST-DESIGN.md) | System C in Rust — 6-way fan-in, watermark alignment, TSP\_MANAGER as `Arc<RwLock<>>` |
| **06** | [06-INTEGRATION-TOPOLOGY.md](06-INTEGRATION-TOPOLOGY.md) | Kafka topics, partitioning, gRPC control plane, latency budget |
| **07** | [07-DATA-CONTRACTS-SCHEMAS.md](07-DATA-CONTRACTS-SCHEMAS.md) | `.proto` files for `ProcessedRow`, `AqSingleRow`, `SetStoryRow`; schema evolution rules |
| **08** | [08-DEPLOYMENT-TOPOLOGY.md](08-DEPLOYMENT-TOPOLOGY.md) | K8s manifests, Docker images, observability stack (Prometheus+Grafana+Tempo) |
| **09** | [09-MIGRATION-ROADMAP.md](09-MIGRATION-ROADMAP.md) | Strangler-fig migration from Python → Rust; parity gates per phase |
| **10** | [10-PERFORMANCE-BUDGETS.md](10-PERFORMANCE-BUDGETS.md) | p50/p99/p99.9 latency targets, throughput SLOs, scaling math |
| **11** | [11-RISKS-AND-MITIGATIONS.md](11-RISKS-AND-MITIGATIONS.md) | What can go wrong, watch-fors, fallback strategies |

---

## 2. The 30-Second Picture

```
┌─────────────────────────────────────────────────────────────────┐
│                    OASUS — Target State (Rust)                  │
└─────────────────────────────────────────────────────────────────┘

  EXTERNAL FEEDS (WebSocket, 6 sources)
     │
     ▼
  ┌────────────────── SYSTEM A (Rust) ──────────────────┐
  │  6 × pod (one per pair, hard process isolation)     │
  │  hloc-aeth · hloc-abtc · hloc-fxeth · hloc-fxbtc   │
  │  hloc-peth · hloc-pbtc                             │
  │                                                    │
  │  WSS → Indicators → CycleEngine (FSM in enum)      │
  │       → TrackerProcessor → row emission            │
  └────────────────────────┬───────────────────────────┘
                           │ Redpanda: processed.{pair}
                           │ key = pair (1 partition each)
                           ▼
  ┌────────────────── SYSTEM B (Rust) ──────────────────┐
  │  6 × pod (one per pair, hard process isolation)     │
  │  aq-aeth · aq-abtc · aq-fxeth · aq-fxbtc           │
  │  aq-peth · aq-pbtc                                 │
  │                                                    │
  │  Kafka → AQSingleEngine (Z0-Z6 dispatch)           │
  │       → VA/Xpip/GTA/AC/AO → snapshot               │
  │  ↘ Redis checkpoint every 10 rows                  │
  └────────────────────────┬───────────────────────────┘
                           │ Redpanda: aq.single.{pair}
                           │ 6 topics × 1 partition
                           ▼
  ┌────────────────── SYSTEM C (Rust) ──────────────────┐
  │  1 × pod (singleton — TSP_MANAGER is global)       │
  │  set-aggregator                                    │
  │                                                    │
  │  6 consumers → WatermarkAligner → SetStoryEngine   │
  │              → BTSP/ATSP/Priority → set_story DB   │
  │  ↘ snapshot to RocksDB every 60s                   │
  └─────────────────────────┬──────────────────────────┘
                            ▼
                     ┌──────────────┐
                     │  PostgreSQL  │
                     │  + Timescale │
                     └──────────────┘

  CONTROL PLANE (orthogonal):
    orchestrator (Rust) ──gRPC──► all 13 pods
    Prometheus ◄── scrape ── all pods
    Tempo ◄── OTLP traces ── all pods
```

---

## 3. Why This Shape (Hard Constraints From Source Code)

These are **non-negotiable** and come from reading the source code, not from architectural preference:

| Constraint | Source | Implication |
|-----------|--------|-------------|
| **Process isolation per pair in A and B** | `main_crypto/cycles/state/global_state.py` — 16 dataclass groups, 100+ mutated fields per candle; `GlobalState` is a `threading.Lock`-guarded singleton | Cannot run pairs in one process. Subprocess in the parity harness proved this. Rust gives us safer in-process isolation via ownership, but for failure isolation we still want one pod per pair. |
| **Single-process aggregator for C** | `main_aqset/run_aq_system_full.py:1827` — `current_state = {}` global; 17:00 daily reset; cross-pair TSP_MANAGER | C cannot be sharded. Either we keep it Python or rewrite it in Rust as one binary. We pick Rust. |
| **Per-pair sequential ordering** | `main_aqsingle/aq/engines/aq_single_engine.py:127` — `process()` mutates `_state` in-place, returns `deepcopy` | Single-threaded per pair. Within a pair, no concurrency. Across pairs, full isolation. Maps cleanly to Rust `!Send` engine + Kafka per-pair partitioning. |
| **All processors are stateless utilities** | `main_aqsingle/aq/processors/*` — every method is `@staticmethod` | These port to Rust `impl` blocks of free-functions trivially. No `&mut self` indirection needed. |
| **No SIMD / no pandas in hot path** | `main_crypto/indicators/base_indicator.py:36-120` — scalar `float` math, EMA loops, MACD scalar diff | Rust `f64` works; no vectorization complexity. |
| **State is dict-shaped, not relational** | `main_aqsingle/aq/state/aq_single_state.py` — 40+ top-level keys, 4-5 levels nested | Maps to Rust `struct` with nested `struct` fields. Field-level type safety is a *gain* over Python. |
| **Reference behavior is the spec** | `reference_main_crypto/modules/cycles/misc/aqsingle.py` (2,105 lines) | Cannot deviate. Parity harness must run in CI against the Rust binary, comparing each emitted row field-by-field. |

---

## 4. What This Plan Does *Not* Do

- **Does not rewrite Python first.** The Python `main_aqsingle/` is currently the working spec (~30% parity vs reference per pair, 552 tests green). We freeze it as the reference and rewrite in Rust against the same CSV fixtures. (See [09-MIGRATION-ROADMAP.md](09-MIGRATION-ROADMAP.md).)
- **Does not adopt Apache Flink.** [System C survey](#) shows the existing `aq_flink_system/` has Flink scaffolding but never used it — the working code is pure Python polling. We don't need watermarks-as-a-service; we need a single Rust process that aligns 6 streams. Building that ourselves is ~500 LOC and avoids JVM ops burden.
- **Does not introduce a service mesh or sidecars on day one.** 13 pods (6+6+1) is small enough for raw K8s. Add Istio/Linkerd only when you cross ~30 pods.
- **Does not promise a one-shot rewrite.** Strangler fig: each pair migrates independently, Kafka topic boundaries let Rust and Python coexist mid-flight.

---

## 5. Reading Order

If you're new to this proposal:
1. Start here (this file).
2. [01-LANGUAGE-DECISION-RUST-VS-GO.md](01-LANGUAGE-DECISION-RUST-VS-GO.md) — to challenge or accept the language pick.
3. [02-TARGET-ARCHITECTURE.md](02-TARGET-ARCHITECTURE.md) — the end-state picture.
4. [10-PERFORMANCE-BUDGETS.md](10-PERFORMANCE-BUDGETS.md) — what "fast" actually means here.
5. [09-MIGRATION-ROADMAP.md](09-MIGRATION-ROADMAP.md) — how we get there without a freeze week.

Implementation order (when work starts):
- Read [03](03-SYSTEM-A-RUST-DESIGN.md) → [04](04-SYSTEM-B-RUST-DESIGN.md) → [05](05-SYSTEM-C-RUST-DESIGN.md) end-to-end.
- Then [06](06-INTEGRATION-TOPOLOGY.md), [07](07-DATA-CONTRACTS-SCHEMAS.md), [08](08-DEPLOYMENT-TOPOLOGY.md) in any order.
- [11-RISKS-AND-MITIGATIONS.md](11-RISKS-AND-MITIGATIONS.md) before merging to `main`.

---

## 6. Open Questions (Not Yet Decided)

These need a human call before implementation kicks off:

1. **Postgres vs ClickHouse for analytics tables.** Postgres+Timescale is the safe choice and matches the existing schema. ClickHouse buys you 10-100× query speed for time-series analytics if you ever build a dashboard. Suggest: start Postgres, plan ClickHouse as a downstream replica.
2. **WebSocket vs Kafka as System A's input.** Currently feeds are live WebSocket. A defensible alternative: a dedicated ingest layer that writes raw ticks to Kafka, and System A reads Kafka. Buys you replay-from-anywhere at the cost of one more service. Suggest: ingest-to-Kafka in Phase 3.
3. **In-process vs out-of-process for tracker → row builder.** Currently in System A. If row emission becomes the hot path, we could split it to a dedicated pod and stream via shared memory. Suggest: keep in-process until profiling says otherwise.
4. **Confluent Schema Registry vs Buf Schema Registry.** Both work. Buf is nicer for `.proto`-native workflows; Confluent has more Kafka tooling. Suggest: Buf if your team is grpc-first, Confluent if Kafka-first.

---

*Last updated: 2026-05-23. Next revision: after first Rust spike on System A WSS client.*
