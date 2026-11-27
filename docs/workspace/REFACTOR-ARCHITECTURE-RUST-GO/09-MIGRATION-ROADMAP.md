# 09 — Migration Roadmap (Python → Rust)

**Question this doc answers:** How do we get from "Python prototypes in `main_crypto/`, `main_aqsingle/`, `main_aqset/`" to "Rust services in production" without a freeze week, without losing battle-tested business behavior, and without a Big Bang rewrite?

**Strategy: strangler fig.** Each pair, each system, each phase: replace one component at a time behind a stable interface (Kafka topic boundaries). Old and new run side-by-side; we cut over per-pair once parity is proven.

---

## 1. Strangler Fig Principles

1. **Kafka topic = the migration boundary.** A consumer doesn't care if the producer is Python or Rust. We can replace the producer for one pair at a time.
2. **One pair at a time.** Cut over `aeth` first; the other 5 pairs keep running Python. When `aeth` Rust runs clean for 7 days, cut over the next one.
3. **Parity gate before every cut-over.** ≥99.9% field-by-field match against the Python reference output on a 7-day backfill window.
4. **Dual-run window.** Once Rust is producing, Python keeps running alongside (writing to a parallel topic) for 7 days. If we detect parity drift in live data, we revert.
5. **Reference is the Python spec, not main_crypto monolith.** `main_aqsingle/` (currently being parity-tested against `reference_main_crypto/`) is the working ground truth.

---

## 2. The Six Phases

| Phase | Title | Duration | Outcome |
|-------|-------|---------:|---------|
| **P0** | Infrastructure foundation | 2 weeks | Redpanda, Postgres, Redis, observability, schema repo ready |
| **P1** | Single-pair System A in Rust (aeth) | 4 weeks | `hloc-aeth` Rust pod in dev with full parity vs Python on 7-day backfill |
| **P2** | Single-pair System B in Rust (aeth) | 4 weeks | `aq-aeth` Rust pod consuming `processed.aeth` with parity vs reference CSV |
| **P3** | System C custom aggregator (Rust) | 3 weeks | `set-aggregator` Rust pod parity vs `main_aqset/results/final_results.csv` |
| **P4** | Roll-out for remaining 5 pairs | 3 weeks | All 12 pair pods + 1 aggregator running Rust in dev |
| **P5** | Production cutover (staging → prod) | 3 weeks | Live production traffic on Rust; Python decommissioned |

**Total: ~19 weeks** for a single engineer working full-time. Two engineers cut to ~13 weeks (parallelizable in P1+P2).

---

## 3. Phase P0 — Infrastructure Foundation (2 weeks)

**Goal:** the *substrate* for the Rust services is ready and tested *before* the Rust code arrives.

### P0.1 — Repos & tooling
- [ ] Create `oasus-rs/` monorepo (Cargo workspace).
- [ ] Create `proto/` directory; bootstrap Buf (`buf.yaml`, `buf.gen.yaml`).
- [ ] Set up CI: rustfmt, clippy, cargo deny, buf lint/breaking, cargo test.
- [ ] Create `oasus-config/` GitOps repo for Argo CD.

### P0.2 — Cluster infrastructure
- [ ] K8s cluster (any provider) with 4 worker nodes.
- [ ] Argo CD installed and bootstrapped.
- [ ] CloudNativePG operator installed; create `oasus-pg` Cluster (1 primary + 1 standby).
- [ ] Redpanda Helm release (3 brokers, RF=3, min-ISR=2).
- [ ] Redis StatefulSet (single instance, persistence enabled).
- [ ] Prometheus + Grafana + Tempo + Loki installed.

### P0.3 — Schemas & migrations
- [ ] Author all `.proto` files per [07-DATA-CONTRACTS-SCHEMAS.md](07-DATA-CONTRACTS-SCHEMAS.md).
- [ ] Generate Rust types via `prost-build` into `crates/oasus-proto/`.
- [ ] Author PG migrations (DDL for `hloc_processed`, `aq_single`, `set_story_summary` + Timescale hypertables).
- [ ] Apply migrations to dev DB; smoke test schema.

### P0.4 — Common crates
- [ ] `crates/oasus-proto/` — generated types.
- [ ] `crates/oasus-observability/` — metrics, tracing, health server initialization.
- [ ] `crates/oasus-kafka/` — typed producer/consumer wrappers.
- [ ] `crates/oasus-pg/` — sqlx pool setup, common queries.

### P0.5 — Parity test infrastructure
- [ ] Copy reference CSVs (`reference_static_data_aqsingle/*.csv`) into the Rust repo as fixtures.
- [ ] Generate parity reference for System A from `main_crypto/tests/harness/main_crypto_runner.py`.
- [ ] Generate parity reference for System C from `main_aqset/run_aq_system_full.py --startdate 2025-05-01 --enddate 2025-05-07`.
- [ ] All references stored as Parquet (smaller, typed) in `tests/fixtures/`.

### P0 Definition of Done
- One-command `make dev-up` brings up the full local stack.
- One PR to `proto/` triggers a successful regeneration of Rust types and a green CI.
- Parity test scaffolding compiles and runs against a stub Rust binary.

---

## 4. Phase P1 — System A: hloc-aeth in Rust (4 weeks)

**Goal:** A single pair (`aeth`) of System A is implemented in Rust, achieves ≥99.9% field-level parity vs Python on a 7-day backfill window, runs in dev.

### P1.1 — Week 1: Skeleton + indicators
- [ ] `crates/hloc-worker/` scaffolding (per [03](03-SYSTEM-A-RUST-DESIGN.md) §1).
- [ ] Port `EmaState`, `MacdState`, `SrManager` (1:1 from `main_crypto/indicators/`).
- [ ] Unit-test each indicator against fixed inputs from the Python reference (1e-9 tolerance).
- [ ] Wire up tokio runtime, mpsc channels, JoinSet shutdown.

### P1.2 — Week 2: Cycle FSM + tracker
- [ ] Port `CycleStage` enum + `Formula` + `Route` + `CrossKind` (per [03](03-SYSTEM-A-RUST-DESIGN.md) §3).
- [ ] Port `cross_pure()` + `tandem` logic.
- [ ] Port `StatusProcessor` C1→C6 transitions.
- [ ] Port `SlingValidator`, `TwinValidator`, `F02`, `F03` predicates.
- [ ] Port `Tracker`, `Track`, `TrackerProcessor`, `RowBuilder` (per [03](03-SYSTEM-A-RUST-DESIGN.md) §5).
- [ ] Wire engine task with stateless processors over `&mut WorldState`.

### P1.3 — Week 3: I/O + sinks
- [ ] WSS client with reconnect (`tokio-tungstenite`).
- [ ] Pluggable decoder trait + Alpaca decoder impl.
- [ ] Kafka producer (`rdkafka` FutureProducer) → `processed.aeth`.
- [ ] Optional: Postgres sink for `hloc_processed` (debug only, off by default).
- [ ] Health server (axum) on `:8080` (`/healthz`, `/readyz`, `/metrics`).
- [ ] OTLP traces wired through tokio task instrumentation.

### P1.4 — Week 4: Parity & containerization
- [ ] Parity harness: load 7 days of `aeth` `.npy` data → run Rust → diff vs Python reference CSV.
- [ ] Fix any deviations (most likely: ULP-level FP differences in EMA ordering, datetime format, MR sentinel logic).
- [ ] Achieve ≥99.9% field-level match.
- [ ] Dockerfile + signed image push to registry.
- [ ] Helm chart for `hloc-aeth`; deploy to dev cluster.
- [ ] Smoke test: leave running for 24h, monitor metrics, validate no crashes / lag.

### P1 Definition of Done
- Rust `hloc-aeth` pod runs continuously for 7 days in dev with zero restarts.
- 7-day backfill parity ≥99.9% per field vs Python reference.
- All metrics, traces, logs visible in Grafana.
- Documentation: ADR for any deviation from Python (with rationale).

---

## 5. Phase P2 — System B: aq-aeth in Rust (4 weeks)

**Goal:** `aq-aeth` Rust pod consumes `processed.aeth` (from P1's Rust producer), achieves ≥95% parity vs reference CSV.

### P2.1 — Week 1: State + scaffolding
- [ ] `crates/aq-single/` scaffolding (per [04](04-SYSTEM-B-RUST-DESIGN.md) §1).
- [ ] Port `AqState` + all nested sub-structs (per [04](04-SYSTEM-B-RUST-DESIGN.md) §3).
- [ ] Port `OrdersAccumulator` (per [04](04-SYSTEM-B-RUST-DESIGN.md) §6).
- [ ] Unit-test each sub-struct's `Default` matches `data_temp()` initial state.

### P2.2 — Week 2: Processors
- [ ] Port `VaProcessor`, `ZoneProcessor`, `Zone12Processor`, `Zone3Processor`, `Zone6Processor`.
- [ ] Port `AcProcessor`, `AoProcessor`, `AoFpfaProcessor`.
- [ ] Port `FraProcessor`, `AqFormulaProcessor`.
- [ ] Per-processor unit tests with synthetic state inputs.

### P2.3 — Week 3: Engine + sinks
- [ ] Wire `AqSingleEngine::process()` end-to-end.
- [ ] Kafka consumer (`rdkafka` StreamConsumer) → engine task.
- [ ] Kafka producer → `aq.single.aeth`.
- [ ] Postgres sink (`sqlx` idempotent upsert).
- [ ] Redis checkpointer (every 10 rows).
- [ ] Restore-from-Redis on startup.

### P2.4 — Week 4: Parity & containerization
- [ ] Parity harness: feed reference CSV row-by-row → run Rust engine → diff vs `aqsingledata` column.
- [ ] Iterate until ≥95% field match (target: match Python's current 30% + identify the next 65% of state).
- [ ] Dockerfile, image push, Helm chart, dev deploy.
- [ ] 24h soak test.

### P2 Definition of Done
- Rust `aq-aeth` consumes `processed.aeth` continuously for 7 days in dev.
- 7-day parity ≥95% vs reference (better than current Python 30%).
- Restart recovery from Redis snapshot works.
- Documentation: list of state fields where parity is <100% with root cause.

---

## 6. Phase P3 — System C: set-aggregator in Rust (3 weeks)

**Goal:** Singleton Rust aggregator consumes all 6 `aq.single.*` topics (currently 1 Rust + 5 Python sources), produces `set_story_summary` rows with parity vs `main_aqset` Python output.

### P3.1 — Week 1: Alignment + state
- [ ] `crates/set-aggregator/` scaffolding (per [05](05-SYSTEM-C-RUST-DESIGN.md) §3).
- [ ] `WatermarkAligner` implementation + unit tests (per [05](05-SYSTEM-C-RUST-DESIGN.md) §5).
- [ ] `TspManager` struct + cross-pair state (per [05](05-SYSTEM-C-RUST-DESIGN.md) §6).
- [ ] 17:00 daily reset boundary logic + test.

### P3.2 — Week 2: BTSP/ATSP/Priority
- [ ] Port overlap detection from `aq_flink_system/aq_system/business_logic/overlaps.py`.
- [ ] Port priority resolution from `aq_flink_system/aq_system/business_logic/priority.py`.
- [ ] Port PreZone/PostZone interrupt handling.
- [ ] Per-function unit tests vs Python output on synthetic 6-pair tuples.

### P3.3 — Week 3: I/O, RocksDB, parity
- [ ] 6 Kafka consumer tasks with `tokio::select!` over their streams.
- [ ] PG sink (`set_story_summary` idempotent upsert).
- [ ] RocksDB snapshotter (every 60s) + restore on startup.
- [ ] Parity harness: replay 7 days of all 6 `aq.single.*` topics → diff `SetStoryRow` vs `main_aqset/results/final_results.csv`.
- [ ] Achieve ≥95% row-level parity.
- [ ] Dockerfile, image, Helm, deploy.

### P3 Definition of Done
- Rust `set-aggregator` runs continuously for 7 days in dev.
- 7-day parity ≥95% vs Python `main_aqset` output.
- RocksDB recovery time < 5s on simulated pod kill.
- Documentation: parity report with field-level breakdown.

---

## 7. Phase P4 — Roll-out for Remaining 5 Pairs (3 weeks)

**Goal:** All 6 pairs running Rust in dev (12 pair pods + 1 aggregator).

### P4.1 — Week 1: System A for 5 remaining pairs
- [ ] Generalize `hloc-worker` config; one Helm release per pair.
- [ ] Per-pair parity tests against Python reference CSVs.
- [ ] Pair-specific tunings (Polygon decoder for `peth`/`pbtc`, FX broker decoder for `fxeth`/`fxbtc`).

### P4.2 — Week 2: System B for 5 remaining pairs
- [ ] Per-pair parity tests.
- [ ] All 6 `aq.single.*` topics populated by Rust.

### P4.3 — Week 3: End-to-end soak
- [ ] System C consuming all 6 Rust producers (no Python in chain).
- [ ] 7-day soak test: zero data loss, zero unplanned restarts, parity ≥95%.
- [ ] Load test: simulated 10× normal traffic to validate P99 latency budget.
- [ ] Game day: kill random pods, validate recovery times match SLOs.

### P4 Definition of Done
- Full Rust stack runs in dev cluster for 7 continuous days.
- All parity gates green for all 6 pairs.
- Game day passed: 6 random pod kills, full recovery in < 1 min.
- Documentation: load test report, game day report.

---

## 8. Phase P5 — Production Cutover (3 weeks)

**Goal:** Production traffic migrates from Python to Rust, one pair at a time, with rollback capability.

### P5.1 — Week 1: Staging environment
- [ ] Provision staging K8s cluster (same shape as prod).
- [ ] Deploy full Rust stack.
- [ ] Run live data through staging in parallel with prod Python (dual produce: Python writes to `processed.*` in prod, Rust writes to `processed.*` in staging).
- [ ] Compare staging Rust output to prod Python output continuously.
- [ ] Drift detection: alert on any field deviation > 1% over a 1-hour window.

### P5.2 — Week 2: Canary cutover (per pair)

For each pair (start with `aeth`):

1. **Day 1:** Deploy Rust `hloc-{pair}` in prod, producing to `processed.{pair}.rust`. Python keeps producing to `processed.{pair}`. Compare via `kafka-consumer-perf-test` + custom comparator.
2. **Day 2:** Deploy Rust `aq-{pair}` consuming `processed.{pair}.rust`, producing to `aq.single.{pair}.rust`. Compare.
3. **Day 3:** Update System C consumer group to consume `aq.single.{pair}.rust` instead of `aq.single.{pair}`.
4. **Day 4-7:** Monitor production with one pair on Rust, five on Python. Watch SLO dashboards.
5. **Day 8:** Decommission Python `hloc-{pair}` and `aq-{pair}` if SLOs met. Topic alias `processed.{pair}` → `processed.{pair}.rust`.

Repeat for each remaining pair.

### P5.3 — Week 3: System C cutover + finalize
- [ ] Deploy Rust `set-aggregator` in prod, writing to `set_story_summary_rust`.
- [ ] Compare against Python `main_aqset` for 48 hours.
- [ ] Switch downstream consumers (dashboards, reports) to read `set_story_summary_rust`.
- [ ] Rename: `set_story_summary` (drop Python) → `set_story_summary_v1` (Python archive) → `set_story_summary` (Rust live).
- [ ] Decommission Python `main_aqset` job.

### P5 Definition of Done
- All production traffic on Rust.
- Python `main_crypto`, `main_aqsingle`, `main_aqset` archived (read-only).
- Post-mortem: any incidents during cutover documented with mitigations.
- Cost report: actual vs estimated infrastructure cost.

---

## 9. Parity Gates Per Phase

| Phase | Parity target | Measurement |
|-------|--------------|-------------|
| P0 | — | Infrastructure smoke tests pass |
| P1 | ≥99.9% field match (System A `aeth`, 7d backfill) | Per-field tolerance: 1e-9 for floats, exact for strings |
| P2 | ≥95% field match (System B `aeth`, reference CSV) | Same |
| P3 | ≥95% row match (System C, 7d backfill) | Row included if all critical fields match (priority_pair, btsp_type, atsp_type) |
| P4 | ≥95% across all 6 pairs | Per-pair report |
| P5 | < 1% drift over 1h (live data) | Continuous comparator |

**Why 99.9% for System A but 95% for B and C?** System A's cycle FSM logic is deterministic and well-specified. System B has known gaps in the current Python port (30% baseline); pushing Rust to 95% is *progress*, not parity. System C inherits B's noise.

---

## 10. Rollback Plan

At every cutover point, rollback is:

1. Update K8s ConfigMap to point consumer group at the old topic.
2. Scale up the Python deployment.
3. Investigate Rust failure; fix; re-deploy.

Rollback cost: ~5 minutes of operator work + ~30 seconds of consumer rebalance. Acceptable.

**Hard rollback (Phase P5):** revert the entire prod cluster to a tagged Git commit via Argo CD `rollout`. Maximum disruption: ~10 minutes.

---

## 11. Don't Touch List

Things we do *not* migrate (intentional debt):

- **`main_crypto/`** — kept as the canonical reference; never edited.
- **`reference_main_crypto/`** — frozen, read-only spec.
- **`reference_static_data_aqsingle/`** — golden fixtures, never regenerated.
- **`refactor_crypto/`** — Python intermediate refactor; superseded by Rust. Kept until P5 complete, then archived.
- **`refactor_aqsingle/`** — same; archive at end.

These remain in the repo as audit trail and emergency reference.

---

## 12. Team & Skills

| Role | Headcount | Notes |
|------|----------:|-------|
| Senior Rust engineer | 1 (minimum) | Drives P1-P3 core implementation |
| Backend engineer (Python or Rust) | 1 | Parity harness, Python decomm, tooling |
| Platform/DevOps engineer | 0.5 (shared) | P0 infra, P5 cutover |
| QA engineer / parity test author | 0.5 (shared) | Reference data generation, parity dashboards |

**Calendar with 1.5 FTE engineering:** 19-22 weeks total. With 3+ FTE: 12-15 weeks.

---

## 13. Communication Cadence

- **Daily:** Standup, async if needed.
- **Weekly:** Phase progress, parity dashboard review.
- **End of phase:** Demo + parity report + ADR for any deviations.
- **Production cutover:** Hourly check-ins during cutover windows; on-call rotation.

---

## 14. Decision Log

Maintain an `docs/REFACTOR-ARCHITECTURE-RUST-GO/decisions/` directory with ADRs:

```
decisions/
  001-rust-over-go.md
  002-redpanda-over-kafka.md
  003-bincode-for-internal-blobs.md
  004-protobuf-for-wire.md
  005-tsp-manager-singleton.md
  006-rocksdb-not-redis-for-c.md
  ...
```

Each ADR: Context, Decision, Consequences, Status (proposed/accepted/superseded), Date.

---

## 15. Critical Path Diagram

```
P0 ──┬─ P1 (System A: aeth) ──┐
     │                         ├─ P4 (5 more pairs) ──┐
     ├─ P2 (System B: aeth) ──┘                        ├─ P5 (Prod cutover) ──► DONE
     │                                                  │
     └─ P3 (System C) ────────────────────────────────┘
```

P1 and P2 can run in parallel after P0. P3 starts after P2 (needs B's output topic). P4 sequential after all three. P5 sequential after P4.

---

*Next: [10-PERFORMANCE-BUDGETS.md](10-PERFORMANCE-BUDGETS.md) — what "fast" actually means.*
