# 11 — Risks & Mitigations

**Question this doc answers:** What can plausibly go wrong with this plan, and what do we do about it?

Risks are ordered roughly by impact × likelihood. Treat the top-half as must-mitigate before P1.

---

## R1 — Parity Drift (CRITICAL)

**Risk:** The Rust port produces *almost* the right answer, but a state-machine corner case differs from `main_crypto` / `main_aqsingle` reference. Trades fire under wrong conditions; downstream P&L is wrong.

**Likelihood:** High (the Python `main_aqsingle/` itself is only at ~30% parity despite 50+ sessions).

**Impact:** Catastrophic. The whole point of OASUS is the trading logic; if logic is wrong, the system is worse than worthless.

**Mitigations:**
1. **Parity gate at every phase boundary** (see [09-MIGRATION-ROADMAP.md](09-MIGRATION-ROADMAP.md) §9). No advance without ≥95% parity.
2. **Field-by-field comparator, not summary stats.** Compare every field of every row; surface first mismatch with full context.
3. **Tolerance only for floats (1e-9).** Strings and enums must match exactly.
4. **Live dual-run for 7 days** before cutting over each pair in P5.
5. **Drift alert in production:** continuous comparator computes parity vs Python (Python kept hot for 30 days post-cutover) and alerts on > 1% drift.
6. **Reproducible fixtures.** All parity reference data checked into git as Parquet (binary stable).
7. **Tests as living spec.** Every parity failure becomes a unit test before fixing.

**When to abort the migration:** if after Phase P2 (System B `aeth`) we cannot reach ≥95% parity in 4 weeks, halt and reassess. The Python port took 50+ weeks; if Rust shows the same trajectory, the spec is unclear (problem with `aqsingle.py`, not our translation).

---

## R2 — Hidden State in `main_crypto` (HIGH)

**Risk:** The legacy `main_crypto/cycles/__init__.py` (4,238 lines) has module-level globals we haven't catalogued. Rust's strict ownership model will *force* us to discover them — but possibly too late, after we've already written code that depends on them being there.

**Likelihood:** Medium-high. The exploration agent found 16 dataclass groups + threading.Lock; there may be more (e.g., `time.time()` based state, `datetime.now()` calls hidden in helpers).

**Impact:** Significant rework if a hidden global is discovered after the engine is written.

**Mitigations:**
1. **Pre-implementation audit (P0):** grep `main_crypto/` for `global `, `__init__`, `_state`, `_global`, `_singleton` and document everything found in a single spreadsheet before P1 begins.
2. **No assumption of statelessness without verification.** Any function ported from `main_crypto/` gets a comment with `# verified-stateless` or `# uses-global: X`.
3. **Daily review of newly-discovered globals during P1.** Add to the catalogue; do not silently absorb.
4. **Property test for state isolation.** Property test: `process_one(input_A); process_one(input_B)` produces same result as `process_one(input_A) ; reset(); process_one(input_B)`. Catches hidden globals.

---

## R3 — Rust Hiring / Onboarding (HIGH)

**Risk:** "We can't find Rust engineers" or "the borrow checker takes 3 months to internalize." Calendar slips into 2027.

**Likelihood:** Medium. Rust hiring is harder than Go.

**Impact:** Significant time cost.

**Mitigations:**
1. **Single senior engineer, not a team.** Plan around one experienced Rust dev. They can ship A+B+C in ~13-19 weeks (per [09](09-MIGRATION-ROADMAP.md) §2).
2. **AI-augmented development.** Rust is one of the strongest languages for LLM pair programming. Borrow-checker friction is ~half what it was in 2023.
3. **Skill ladder:** start with mechanical translation (Python → Rust), let the engineer ramp into idiomatic patterns over P1. Don't demand `Pin<Box<dyn Future>>` mastery on day 1.
4. **Go fallback** is documented ([01](01-LANGUAGE-DECISION-RUST-VS-GO.md) §9). If after 4 weeks of P1 the engineer is stuck on Rust complexity, swap to Go without architecture changes.
5. **Pair-program early.** Don't let the Rust dev work in isolation for the first 2 weeks; pair with the Python author of `main_aqsingle/` so spec interpretation has two eyes.

---

## R4 — Single Engineer Bus Factor (HIGH)

**Risk:** The one Rust engineer leaves / goes on extended leave mid-P2.

**Likelihood:** Low-medium. Standard team risk.

**Impact:** Project freezes; 2-4 weeks to onboard a replacement.

**Mitigations:**
1. **Write the docs *first*.** This entire `docs/REFACTOR-ARCHITECTURE-RUST-GO/` is meant to be ramp material for a replacement.
2. **No clever code.** Every nontrivial pattern is documented. The Rust code reads like a translation of the Python — boring is good.
3. **All commits go through PR review** by at least one second engineer (even if junior, even if just "looks reasonable to me"). Forces knowledge sharing.
4. **Weekly architecture write-up** by the lead engineer: 1-page recap of decisions made that week, decisions deferred, surprises encountered.
5. **Demo at end of each phase.** Forces narrative — what changed, why, what's next.

---

## R5 — System C Singleton Outage (HIGH)

**Risk:** `set-aggregator` is one pod. When it dies, all set-story output stops. No HA in v1.

**Likelihood:** Low (Rust + tokio + good ops practice → 1-2 restarts per year, < 1 min each).

**Impact:** Medium. Downstream consumers see a gap. Recovery is automatic (Kafka retention + RocksDB snapshot).

**Mitigations:**
1. **Anti-affinity scheduling** keeps `set-aggregator` on a node with no other OASUS pods.
2. **RocksDB snapshot every 60s.** Recovery time < 5s on restart.
3. **Kafka retention 14d on `aq.single.*` topics.** Even after a 7-day outage, no data is lost.
4. **Monitoring:** alert if `set_story_rows_total` flat for > 10 min.
5. **Active-passive HA (v2):** spare pod consuming the same topics with a different consumer group, ready to be promoted via gRPC. Add post-v1.
6. **Quarterly DR drill:** kill `set-aggregator` in prod during a planned maintenance window; verify SLOs met.

---

## R6 — Postgres Backpressure (MEDIUM-HIGH)

**Risk:** Postgres slows during autovacuum or under analytics query load; pg_sink falls behind; pods buffer rows; eventually OOM.

**Likelihood:** Medium. Standard Postgres operational hazard.

**Impact:** Medium. Bounded by buffer size (10k rows in-memory before backpressure to Kafka offset commit).

**Mitigations:**
1. **Bounded in-memory buffers** (size 10k) before backpressure propagates to Kafka commits.
2. **Read replica** for analytics queries; primary handles writes only.
3. **TimescaleDB compression policy** keeps active dataset small.
4. **PG monitoring**: alert on `pg_stat_activity` long queries, autovacuum lag, replication lag.
5. **Connection pool sized**: `sqlx` pool max 20; each pod gets one pool. 12 pods × 20 = 240 connections; PG `max_connections = 200`. **Tune carefully.**
6. **Circuit breaker:** if PG write fails 10× in a row, pause Kafka consumer commit until DB returns. No data loss; only freshness suffers.

---

## R7 — Schema Migration Locked Out (MEDIUM)

**Risk:** A Protobuf schema change is forward-compatible in theory but breaks an old consumer in practice (e.g., enum exhaustiveness in Rust `match`).

**Likelihood:** Medium. Rust's exhaustive matching is the prime suspect.

**Impact:** Compile failure or runtime panic during deploy. Rollback needed.

**Mitigations:**
1. **`#[non_exhaustive]` attribute** on all generated proto enums in Rust. Forces consumers to write `_ => ...` arm.
2. **`buf breaking` CI gate.** Catches structural incompatibilities.
3. **Compatibility tests:** in CI, build v(N-1) consumer against v(N) producer fixtures and vice versa.
4. **Staged rollout for schema changes:** consumer first, then producer. Producers writing new fields wait one version after consumers know to read them.
5. **Schema review checklist** in PR template for every `proto/` change.

---

## R8 — Redpanda License Concerns (MEDIUM)

**Risk:** Redpanda is BSL-licensed. If OASUS commercializes past the revenue threshold ($10M ARR currently), commercial licensing fees apply, or migration to Kafka required.

**Likelihood:** Low (revenue is hypothetical at v1); high if successful.

**Impact:** Operational migration (~1 week) — but architecture is Kafka-API-compatible, so it's a deployment swap, not a code change.

**Mitigations:**
1. **Identical Kafka client (`rdkafka`).** No code change to migrate Redpanda → Apache Kafka.
2. **Monthly cost-of-running review** as a regular operational practice once near commercial threshold.
3. **Alternative pre-vetted:** Apache Kafka via Strimzi operator; deployment in [08](08-DEPLOYMENT-TOPOLOGY.md) is symmetric.
4. **Track Redpanda licensing changes** — they may relax BSL in the future.

---

## R9 — Numerical Precision Drift (MEDIUM)

**Risk:** Rust's `f64` accumulation order in EMA may produce ULP-level differences vs Python's `float`. Cascades through MACD → cross detection → cycle FSM → row emission. Tiny differences cause spurious "parity diffs."

**Likelihood:** High (any FP-heavy port hits this).

**Impact:** Low if anticipated (1e-9 tolerance hides it); high if a spurious diff is interpreted as a logic bug.

**Mitigations:**
1. **Match Python's accumulation order exactly** in `EmaState::update` and `MacdState::update`.
2. **Tolerance in parity test:** `(rust - python).abs() < 1e-9 * (1 + python.abs())`.
3. **First parity run is a tolerance calibration**: collect all numerical diffs from a 7-day backfill, plot distribution, set tolerance at p99.9 + headroom.
4. **No `f32` anywhere.** Always `f64`.
5. **Avoid `chrono` arithmetic on subsecond timestamps** (precision is microsecond, not nanosecond).

---

## R10 — Hot-Path Tail Latency From `tokio` Scheduler (MEDIUM)

**Risk:** `tokio::spawn` does not guarantee task latency; under load, P99 can spike to 10s of milliseconds.

**Likelihood:** Low at our cadence; medium during backfill burst.

**Impact:** Mostly cosmetic for live traffic; relevant for backfill efficiency.

**Mitigations:**
1. **`current_thread` runtime for engine tasks** (System B and C). No work-stealing overhead; single-threaded per pod.
2. **Pinning tokio threads to CPU cores** for the runtime-managed pool in System A. `tokio` has built-in pinning via `tokio::runtime::Builder::on_thread_start`.
3. **Profile under load with `tokio-console`** during P4 load tests.
4. **No CPU-bound work on the I/O runtime.** Move any synchronous heavy work to `tokio::task::spawn_blocking`.

---

## R11 — Reference Data Drift (MEDIUM)

**Risk:** The reference CSVs we use for parity testing (`reference_static_data_aqsingle/*.csv`) become stale — the Python implementation evolves, but we don't refresh the fixtures.

**Likelihood:** Medium. Python work is paused, but if someone touches it during the migration, the spec moves.

**Impact:** Parity passes against an outdated reference; live drift surfaces in production.

**Mitigations:**
1. **Freeze main_aqsingle/ during Rust migration** with a `WARNING.md` in the repo root.
2. **Regenerate fixtures only at planned checkpoints.** Tag each regeneration: `parity-fixtures-2026-05`, `parity-fixtures-2026-09`.
3. **Document fixture lineage** in `tests/fixtures/README.md`: which Python commit, which input data, when generated.
4. **CI lints `main_aqsingle/` changes during migration:** any PR touching `main_aqsingle/aq/` requires explicit ack from the Rust lead.

---

## R12 — Kafka Re-Balance Stalls (MEDIUM)

**Risk:** A System B consumer group rebalance (triggered by pod restart, network glitch, broker GC) stalls for 30+ seconds.

**Likelihood:** Medium. Standard Kafka quirk.

**Impact:** 30s lag during rebalance. Recovers automatically.

**Mitigations:**
1. **Static membership** (`group.instance.id` set per pod) avoids rebalance on pod restart.
2. **Cooperative rebalance protocol** (`partition.assignment.strategy=cooperative-sticky`) for any future scale-out.
3. **One consumer per group** means rebalance is moot for System B (the only member always gets all partitions).
4. **Acceptable lag:** 30s is within our SLO worst case.

---

## R13 — Bincode Format Incompatibility (LOW)

**Risk:** `bincode` v2's serialization format is not stable across major versions. A future upgrade breaks reading older snapshots.

**Likelihood:** Low. `bincode` 2.0 is stable; major rewrites are rare.

**Impact:** Brief operational pain on upgrade.

**Mitigations:**
1. **Pin `bincode` version in `Cargo.toml`.**
2. **Snapshot schema versioning:** `AqStateV1` struct has explicit `version: u32` field; bump on incompatible change.
3. **On upgrade, decode old format → re-encode new format** during a startup migration step. Bounded by N pods × 5KB each.

---

## R14 — Operational Inexperience (LOW-MEDIUM)

**Risk:** First production deployment of a system this complex (K8s + Redpanda + Postgres + observability) by a small team. Misconfiguration costs SLO.

**Likelihood:** Medium. Anyone's first time.

**Impact:** Initial weeks of P5 have 5-10% lower SLO than steady state.

**Mitigations:**
1. **Staging cluster equivalence.** Staging is a 1:1 mirror of prod (smaller, but same shape). Two months of staging operation before P5 starts.
2. **Runbooks in `docs/runbooks/`:**
   - `kafka-broker-down.md`
   - `pg-failover.md`
   - `pod-restart-loop.md`
   - `parity-drift-alert.md`
   - `kafka-rebalance-stuck.md`
3. **Game days.** Quarterly chaos engineering exercises (kill pods, partition network, etc.).
4. **Managed services where reasonable.** Postgres on AWS RDS / GCP Cloud SQL is plausible. Redpanda Cloud is plausible for production. Trades cost for ops simplicity.

---

## R15 — Cost Overrun (LOW)

**Risk:** Cloud bill grows faster than expected; team panics; cuts corners on retention or RF.

**Likelihood:** Low at our scale. The architecture is conservative.

**Impact:** Medium if the response is to compromise on RF or retention.

**Mitigations:**
1. **Cost dashboards** alongside SLO dashboards. Track per-component.
2. **Budget alerts** at 80% of monthly cap.
3. **Cost reviews** monthly during P5; quarterly thereafter.
4. **Don't compromise core safety properties** (RF=3, min-ISR=2, daily backup) to save 10%. Cut observability retention or pre-prod cluster sizing first.

---

## R16 — Trade Logic Edge Cases (LOW, but interesting)

**Risk:** Production traffic exposes a cycle state combination never seen in test fixtures. Rust's exhaustive `match` panics.

**Likelihood:** Medium initially, decreasing over time.

**Impact:** Pod crash + K8s restart. Bounded by `restartPolicy: Always`.

**Mitigations:**
1. **Default arm with structured logging**, not `unreachable!()`. E.g.:
   ```rust
   _ => {
       tracing::error!(
           pair = %self.pair, ?self.state.c_cycle, ?self.state.domain_name,
           "unhandled state pair; falling through"
       );
       self.state.clone()
   }
   ```
2. **Production "panic events" alert** routed to engineer pager immediately.
3. **Quick rollback path:** every Helm release tag is retained for 30 days for rollback via Argo CD.
4. **Post-incident: add test case for the discovered combination.** Tests grow with operational experience.

---

## R17 — Time Zone / DST Bugs (LOW)

**Risk:** NY tz daylight saving transition causes off-by-1-hour bugs in PreZone/PostZone detection or 17:00 daily reset.

**Likelihood:** Low. Twice a year.

**Impact:** One day per year of slightly off behavior unless caught.

**Mitigations:**
1. **Always use `chrono_tz::America::New_York`** — never UTC arithmetic for cycle/zone logic.
2. **Specific DST tests:** "2026-03-08 02:00 NY → 2026-03-08 03:00 NY (spring forward)" parity test.
3. **Continuous validation** during the actual DST weekends.

---

## R18 — Kafka Producer Idempotence Setup (LOW)

**Risk:** Misconfigured Kafka producer (no idempotence) leads to duplicate messages on retry. Downstream idempotent upserts paper over it, but offsets drift.

**Likelihood:** Low. Caught by code review.

**Impact:** Low. PG idempotency saves us.

**Mitigations:**
1. **`enable.idempotence=true`** enforced in `crates/oasus-kafka/` producer builder. No way to construct a non-idempotent producer.
2. **Tests** verify retries don't introduce duplicates.

---

## R19 — Backpressure Cascade (LOW-MEDIUM)

**Risk:** Slow PG → pg_sink slow → System B engine task slow → Kafka consumer lag → producer rebalance → System A backpressure → WSS task slow → eventually dropped TCP packets at WSS.

**Likelihood:** Low in practice; possible in pathological scenarios.

**Impact:** Lost candles during the storm; recovery from Kafka replay.

**Mitigations:**
1. **Bounded buffers throughout.** Backpressure flows but never blows up memory.
2. **WSS layer commits an upstream-buffered ring of last N candles** so brief broker stalls don't drop data.
3. **Circuit breakers:** if downstream lag > threshold, prefer dropping the *oldest* (not newest) buffered row at WSS. (Trade-off: stale data over data loss.)
4. **Load test scenario** in P4 verifies cascade behavior.

---

## R20 — Hidden Python Behavior We Don't Know About (UNKNOWN)

**Risk:** "Unknown unknowns" — patterns in `main_crypto/cycles/__init__.py` we haven't read, behaviors that emerge only under specific market conditions (e.g., NFP, market open, holiday weeks).

**Likelihood:** High. 4,238 lines and we've read maybe 30% of them.

**Impact:** Variable. Could be nothing; could be a fundamental missed requirement.

**Mitigations:**
1. **Live dual-run for 7+ days** before each pair cuts over. Run Python + Rust in parallel; compare every minute.
2. **30-day Python warm-keep post-cutover.** Python `main_crypto` kept hot but not active, ready to be re-engaged in < 1 min if a problem emerges.
3. **Logging-as-spec.** Add structured tracing to *Python* during the migration, so when an unexpected behavior emerges we can compare logs.
4. **Reserve 2 weeks of buffer** in the project plan for "things we discover."

---

## 21. Risk Triage Decision Tree

When a risk materializes in production:

```
Did data move correctly?
├── NO  → Stop the producer → roll back to Python → triage offline
└── YES → Did SLO breach?
         ├── YES → Trigger on-call; assess if rollback needed
         └── NO  → File a ticket; continue
```

Bias toward rollback. Cost of running Python a few more days is small; cost of bad trades is large.

---

## 22. Top-3 Concerns to Manage Daily

If we had to summarize on one Post-It:

1. **Parity. Parity. Parity.** Every line we write either matches the reference or doesn't.
2. **One pair at a time.** Don't cut over to Rust globally — pair-by-pair.
3. **Python stays warm for 30 days post-cutover.** Free insurance.

---

*End of plan.*

For navigation back: [00-INDEX.md](00-INDEX.md).
