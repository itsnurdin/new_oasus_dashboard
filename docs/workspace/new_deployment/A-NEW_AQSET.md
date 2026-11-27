# A — `new_aqset/` Master Prompt

> HISTORICAL / SUPERSEDED (2026-11-12): written for the old Mac oasus_dev layout; current entry points: docs/workspace/START-HERE.md and prompt/NEXT-SESSION-MASTER-PROMPT.md
### Target: System C (AQ Set Story Aggregator — Singleton)

**Architecture mapping:** This repo implements **System C** from [`docs/REFACTOR-ARCHITECTURE-RUST-GO/05-SYSTEM-C-RUST-DESIGN.md`](../REFACTOR-ARCHITECTURE-RUST-GO/05-SYSTEM-C-RUST-DESIGN.md). It is a **workspace member** of `new_main_crypto/` (the workspace root — see [`SHARED-CONVENTIONS.md`](SHARED-CONVENTIONS.md) §1).

**Source spec being ported (read-only):**
- `/Users/nurdin/Documents/SERVER_OASUS/oasus_dev/main_aqset/run_aq_system_full.py` (2,543 lines) — Python polling implementation
- `/Users/nurdin/Documents/SERVER_OASUS/oasus_dev/main_aqset/aq_system/business_logic/overlaps.py` — BTSP/ATSP overlap detection
- `/Users/nurdin/Documents/SERVER_OASUS/oasus_dev/main_aqset/aq_system/business_logic/priority.py` — priority resolution
- `/Users/nurdin/Documents/SERVER_OASUS/oasus_dev/main_aqset/aq_system/business_logic/interrupts.py` — PreZone/PostZone
- `/Users/nurdin/Documents/SERVER_OASUS/oasus_dev/main_aqset/aq_system/business_logic/state_management.py` — TSP_MANAGER reference
- `/Users/nurdin/Documents/SERVER_OASUS/oasus_dev/main_aqset/results/final_results.csv` — parity reference

**Output binary:** `set-aggregator` — **1 pod in production** (singleton — TSP_MANAGER is global state). Cannot scale horizontally.

**Input Kafka topics:** all 6 `aq.single.{pair}` (produced by `new_main_aqsingle/aq-single`).
**Output:** `set_story_summary` Postgres table (idempotent on `time`).
**Snapshot:** Local RocksDB on PV-mounted SSD, every 60s.

**Why this is built third:** C is the consumer end of the pipeline. It needs all 6 `aq.single.*` topics populated (either by Rust B from new_main_aqsingle, or replayed from Python B's outputs as fixture). Build skeleton + parity tests against fixture CSVs first.

**The big architectural decision (already made):** C is **NOT** built on Apache Flink. Survey of `main_aqset/aq_system/jobs/` confirmed the Flink scaffolding is unused; the working code is pure-Python polling. We build a custom ~500-LOC Rust aggregator instead. See [`../REFACTOR-ARCHITECTURE-RUST-GO/05-SYSTEM-C-RUST-DESIGN.md`](../REFACTOR-ARCHITECTURE-RUST-GO/05-SYSTEM-C-RUST-DESIGN.md) §2 for the full decision.

---

## 1. Context & Mapping

| Concept | Value |
|---------|-------|
| Repo dir | `/Users/nurdin/Documents/SERVER_OASUS/oasus_dev/new_aqset/` |
| Workspace role | **Member** (depends on `new_main_crypto/` workspace root for shared crates) |
| Primary binary crate | `crates/set-aggregator/` |
| Architecture doc | [`../REFACTOR-ARCHITECTURE-RUST-GO/05-SYSTEM-C-RUST-DESIGN.md`](../REFACTOR-ARCHITECTURE-RUST-GO/05-SYSTEM-C-RUST-DESIGN.md) |
| Python spec | `main_aqset/run_aq_system_full.py`, `main_aqset/aq_system/business_logic/*.py` |
| Parity reference | `main_aqset/results/final_results.csv` |
| Parity target | **≥95% row-level match** vs Python output on 7-day backfill |
| Per-pod resource | 1000m CPU / 1Gi RAM request; **replicas: 1 hard-coded** (anti-affinity, dedicated node ideal) |
| Performance | p50 1ms, p99 5ms per aligned-tick; alignment grace 30s |
| Migration phase mapping | Phase P0 + P3 + P5 from [`09-MIGRATION-ROADMAP.md`](../REFACTOR-ARCHITECTURE-RUST-GO/09-MIGRATION-ROADMAP.md) |
| Singleton-ness | TSP_MANAGER is cross-pair state — cannot shard |
| Hot path | 10 tokio tasks (6 consumer + alignment + engine + pg-sink + rocksdb-snapshot) |
| Watermark alignment | `BTreeMap<DateTime<Utc>, [Option<AqSingleRow>; 6]>` + 30s grace period |
| Daily reset | 17:00 New York time (PreZone boundary); state reset |
| Recovery | RocksDB snapshot every 60s → restart < 5s |

---

## 2. Planning Doc + Deployment Checklist

### 2.1 Pre-flight

- [ ] Confirm `new_aqset/` directory exists; if not, `mkdir -p`.
- [ ] Confirm `new_main_crypto/` workspace root exists AND has Phase 2 done.
- [ ] Confirm Rust toolchain, buf CLI, docker per [`SHARED-CONVENTIONS.md`](SHARED-CONVENTIONS.md).
- [ ] Confirm Python reference output exists: `ls /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/main_aqset/results/final_results.csv` (if missing, run `python run_aq_system_full.py --startdate 2025-05-01 --enddate 2025-05-07` first).
- [ ] Confirm `rocksdb` system deps installed (libclang for build): `apt install libclang-dev` or `xcode-select --install` on macOS.

### 2.2 Phase 1 — Planning & Documentation

- [ ] Create `docs/ECC/PROGRESS.md` with session 0 entry
- [ ] Create `docs/ECC/ARCHITECTURE.md` (System C specifics — singleton model, 6-way fan-in, TSP_MANAGER)
- [ ] Create `docs/ECC/DECISIONS.md` (ADR-001: workspace member; ADR-002: custom Rust aggregator over Flink; ADR-003: RocksDB local SSD over Redis cluster)
- [ ] Create `docs/ECC/LESSONS-LEARNED.md` (seed: TSP daily reset at 17:00 NY; missing-source handling; watermark vs polling differences)
- [ ] Create `docs/ECC/TROUBLESHOOTING.md`
- [ ] Create `docs/ECC/SESSION-PLAN.md` (P3.1-P3.3 + soak)
- [ ] Create `docs/ECC/PROMPTS.md`
- [ ] Create `docs/deployment/REFACTOR-PLAN.md`
- [ ] Create `docs/deployment/E2E-FLOW.md` (6-way fan-in → alignment → TSP → PG)
- [ ] Create `docs/deployment/PARITY-STRATEGY.md` (row-level vs Python CSV)
- [ ] Create `docs/deployment/HA-AND-FAILOVER.md` (singleton design + recovery)
- [ ] Create `docs/deployment/phase-reports/TEMPLATE.md`
- [ ] First `git add docs/`

### 2.3 Phase 2 — Project Setup

- [ ] Workspace membership: `new_aqset/Cargo.toml` declares itself a member of `new_main_crypto/` workspace
- [ ] Create `crates/set-aggregator/` with full module skeleton per architecture §3
- [ ] Path deps to shared crates in `../new_main_crypto/crates/`
- [ ] Additional crate deps: `rocksdb` (for local SSD snapshot)
- [ ] Create `CLAUDE.md` (System C variant — emphasize singleton invariant)
- [ ] Create `.claude/agents/` (parity-reviewer, rust-fsm-reviewer, ecc-doc-keeper, **singleton-guardian**)
- [ ] Create `.claude/skills/` (parity-harness, fsm-port, kafka-wiring, ecc-checkpoint, **watermark-alignment**, **rocksdb-snapshot**)
- [ ] Create `.claude/commands/` (parity, checkpoint, end-session, phase-report, start-phase, **replay-day**)
- [ ] Create `.claude/settings.json` + `.claude/hooks/`
- [ ] Create `Dockerfile` (multi-stage; runtime image includes RocksDB shared libs)
- [ ] Create `.github/workflows/*.yml`, `.env.example`, `.gitignore`
- [ ] Create `tests/fixtures/setstory/` symlink to `main_aqset/results/`
- [ ] Create `tests/fixtures/aqsingle/` symlink to `reference_static_data_aqsingle/` (input source for 6-way fixtures)
- [ ] Create `crates/set-aggregator/charts/set-aggregator/` Helm chart (StatefulSet, NOT Deployment — needs PV for RocksDB)
- [ ] Create `migrations/001_create_set_story_summary.sql` (per docs/REFACTOR/07 §8.3)
- [ ] Verify: `cargo build -p set-aggregator` succeeds from workspace root
- [ ] First `/checkpoint`

### 2.4 Phase 3 — Refactor Execution (Phased)

#### P3.1 — Watermark Alignment + TspManager (Week 1)

- [ ] `crates/set-aggregator/src/alignment/buffer.rs` — `BTreeMap<DateTime<Utc>, [Option<AqSingleRow>; 6]>` wrapper
- [ ] `crates/set-aggregator/src/alignment/watermark.rs` — WatermarkAligner per architecture §5
- [ ] Unit tests for alignment:
  - All-6-present → pops immediately (fast path)
  - 5-of-6 → waits until grace expires → pops with None slot
  - Out-of-order arrivals → still ordered output
  - Buffer pressure (>1000 entries) → force-eject
- [ ] `crates/set-aggregator/src/tsp/manager.rs` — TspManager struct + cross-pair state per architecture §6
- [ ] 17:00 NY daily reset logic + test (DST transitions tested)
- [ ] `crates/set-aggregator/src/tsp/overlaps.rs` — OverlapDetector per architecture §7
- [ ] Per-overlap-type predicates unit-tested
- [ ] `crates/set-aggregator/src/tsp/priority.rs` — PriorityResolver
- [ ] `crates/set-aggregator/src/tsp/interrupts.rs` — InterruptHandler
- [ ] `crates/set-aggregator/src/tsp/gta_set.rs` — GtaSet aggregator
- [ ] Per-component unit tests (port from main_aqset/tests/)
- [ ] Phase report

#### P3.2 — Engine + I/O (Week 2)

- [ ] `crates/set-aggregator/src/engine/set_story_engine.rs` — `SetStoryEngine::compute(tsp, tuple) -> SetStoryRow`
- [ ] `crates/set-aggregator/src/kafka/multi_consumer.rs` — 6 × ConsumerStream merged via `tokio::select!`
- [ ] `crates/set-aggregator/src/sink/pg_sink.rs` — sqlx idempotent upsert (per architecture §9)
- [ ] `crates/set-aggregator/src/snapshot/rocksdb_writer.rs` — TspSnapshotter with `open()`, `snapshot()`, `latest()`, `prune_old()`
- [ ] `crates/set-aggregator/src/main.rs` — 10 tokio tasks; JoinSet; shutdown
- [ ] Smoke test: 6 synthetic streams → assert SetStoryRow on PG table
- [ ] Phase report

#### P3.3 — Full Parity & Containerization (Week 3)

- [ ] `crates/set-aggregator/tests/parity/compare_against_python.rs`:
  - Load 6 `aq.single.{pair}` reference fixtures (from main_aqsingle reference CSVs)
  - Drive Rust aggregator
  - Compare emitted SetStoryRows vs main_aqset/results/final_results.csv
  - Row-level match: priority_pair, btsp_type, atsp_type, overlap_pairs must match exactly
  - ≥95% row-level match target
- [ ] Iterate fixes until parity met
- [ ] Multi-arch Docker build (verify rocksdb compiles for arm64)
- [ ] Helm chart: StatefulSet with PV-backed `/var/lib/rocksdb`
- [ ] Deploy to dev cluster (with PV provisioned on local SSD storageClass)
- [ ] Kill test: kill pod, restart, verify RocksDB recovery < 5s, no parity drift
- [ ] 24h soak
- [ ] Phase report

### 2.5 Definition of Done

- [ ] Set-aggregator pod running 7 days zero restarts in dev cluster
- [ ] Parity ≥95% vs Python reference
- [ ] RocksDB recovery verified
- [ ] All ECC docs current
- [ ] All phase reports filed
- [ ] CI green
- [ ] Image signed and pushed
- [ ] Replay command works (`/replay-day 2025-05-01` re-processes a day from Kafka)

---

## 3. Phase 1 Prompt — Planning & Documentation

````
You are starting work on the OASUS Rust refactor for the new_aqset/ repo (System C — AQ Set Story aggregator, SINGLETON). This is a Cargo workspace MEMBER of new_main_crypto/.

REQUIRED READING (in order, in full):
1. /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/docs/new_deployment/00-MASTER-INDEX.md
2. /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/docs/new_deployment/SHARED-CONVENTIONS.md
3. /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/docs/new_deployment/A-NEW_AQSET.md (this file, sections 1 + 2)
4. /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/docs/REFACTOR-ARCHITECTURE-RUST-GO/05-SYSTEM-C-RUST-DESIGN.md
5. /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/docs/SYSTEM-DESIGN-A-B-C.md (sections 4 + 5)
6. /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/main_aqset/CLAUDE.md (if exists)
7. /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/main_aqset/README.md

LIGHT SCAN:
8. /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/main_aqset/run_aq_system_full.py (sections around lines 1147-1154 for source list, 1827 for current_state, 1842-1900 for loop)
9. /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/main_aqset/aq_system/business_logic/state_management.py
10. `head -5 /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/main_aqset/results/final_results.csv` (parity reference column layout)

YOUR JOB (Phase 1 — Planning & Documentation):

Create the new_aqset/ directory if it doesn't exist; populate ONLY documentation. No Rust code.

Files to create:

A. ECC layer — docs/ECC/
   1. PROGRESS.md — session 0 entry, date 2026-05-23
   2. ARCHITECTURE.md — System C specifics:
      - Role: singleton aggregator; TSP_MANAGER is global cross-pair state
      - Mapping: workspace member of new_main_crypto, depends on its shared crates
      - Singleton invariant: replicas=1, cannot horizontally scale
      - State: TspManager owns per-pair contexts + overlap matrix + 17:00 NY daily reset
      - Data flow: 6 Kafka topics → WatermarkAligner → TspManager → SetStoryEngine → Postgres
      - Snapshot: RocksDB local SSD, 60s cadence
      - Failure model: kill pod → restart → load RocksDB latest → resume Kafka from checkpoint offset (<5s recovery)
   3. DECISIONS.md — first ADRs:
      - ADR-001: workspace member status
      - ADR-002: Custom Rust aggregator over Apache Flink (cite REFACTOR-ARCHITECTURE/05 §2; survey confirmed Flink scaffolding in main_aqset/aq_system/jobs/ is unused; pure-Python polling is the working code)
      - ADR-003: RocksDB local SSD over Redis for state snapshot (cite §10 for rationale: avoid network hop on recovery path)
      - ADR-004: Singleton design (cite TSP_MANAGER cross-pair semantics); active-passive HA deferred to v2
   4. LESSONS-LEARNED.md — seed:
      - L-tsp-reset: 17:00 NY daily reset clears all per-pair state (cite main_aqset/run_aq_system_full.py:1848)
      - L-watermark: Python current code has NO watermark/alignment — Rust adds it for correctness
      - L-missing-source: Python iterates 6 sources; missing source → empty list, processing continues anyway (cite main_aqset/run_aq_system_full.py:1888). Rust mirrors with Option slots.
      - L-source-order: Python source order = amarkets → metaq → poly (cite line 1147). Rust PAIR_NAMES const MUST match.
      - L-no-flink: Despite the package name "aq_flink_system", the production code is pure Python polling — confirmed by file survey.
   5. TROUBLESHOOTING.md — empty + header
   6. SESSION-PLAN.md — P3.1-P3.3 sub-phases
   7. PROMPTS.md — session-start, /checkpoint, /end-session templates

B. Deployment layer — docs/deployment/
   8. REFACTOR-PLAN.md — section 2 of this file as authoritative checklist
   9. E2E-FLOW.md — text-art:
       aq.single.aeth ─┐
       aq.single.abtc ─┤
       aq.single.fxeth ─┼─→ [6 × KafkaConsumer tasks] ─→ mpsc<(PairIdx, AqSingleRow)>
       aq.single.fxbtc ─┤                                       ↓
       aq.single.peth ─┤                            [Alignment task]
       aq.single.pbtc ─┘                                        ↓
                                          mpsc<AlignedTuple>
                                                  ↓
                                        [SetStory task — owns TspManager]
                                                  ↓
                                          mpsc<SetStoryRow>
                                                  ↓
                                          ┌───────┴───────┐
                                          ↓               ↓
                                     PgSink          RocksDBSnapshot
                                  (set_story_summary)  (every 60s)
   10. PARITY-STRATEGY.md:
       - Row-level match (not field-level — too noisy)
       - Critical fields: time, priority_pair, btsp_type, atsp_type, overlap_pairs (must all match)
       - Target ≥95% row-level
       - Reference: main_aqset/results/final_results.csv
       - Fixture lineage: cite exact Python invocation that generated it
   11. HA-AND-FAILOVER.md:
       - Singleton design = SPOF acknowledged
       - Mitigations: anti-affinity, RocksDB recovery <5s, K8s restart policy
       - Bounded blast radius: Kafka retention 14d, no data loss
       - v2 active-passive design (consumer group + gRPC BecomeActive call) — deferred
   12. phase-reports/TEMPLATE.md
   13. phase-reports/.gitkeep

CONSTRAINTS:
- Use absolute file paths in writes.
- Markdown links in [text](path) form.
- Every lesson includes file:line citation.
- Declarative spec text only.
- No CLAUDE.md, no .claude/, no Cargo.toml — that's Phase 2.
- No git commit. `git add docs/` only.

OUTPUT PROCESS:
1. "Reading required docs."
2. Read 7 full + 3 light scan files (parallel where possible).
3. "Beginning ECC + deployment scaffolding."
4. Create files in declared order.
5. Verify with `find docs -type f | sort` and `wc -l docs/**/*.md`.
6. 5-line summary + update PROGRESS.md session 0.

DEFINITION OF DONE:
- 13 files created.
- Cross-references resolve.
- `git status` shows only untracked docs/.

If blocked, write a 5-line BLOCKED report in docs/ECC/TROUBLESHOOTING.md.
````

---

## 4. Phase 2 Prompt — Project Setup

````
You are continuing work on new_aqset/ — System C (AQ Set aggregator, singleton). Workspace member of new_main_crypto/.

PREREQUISITES (verify before any work):
- Phase 1 of this repo done.
- new_main_crypto/ Phase 2 done (workspace root exists with shared crates).

REQUIRED READING:
1. /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/docs/new_deployment/SHARED-CONVENTIONS.md
2. /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/docs/new_deployment/A-NEW_AQSET.md (this file, sections 1+2)
3. /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/docs/REFACTOR-ARCHITECTURE-RUST-GO/05-SYSTEM-C-RUST-DESIGN.md (FULL)
4. /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/docs/REFACTOR-ARCHITECTURE-RUST-GO/07-DATA-CONTRACTS-SCHEMAS.md (§5 = SetStoryRow, §8.3 = set_story_summary DDL)
5. /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/docs/REFACTOR-ARCHITECTURE-RUST-GO/08-DEPLOYMENT-TOPOLOGY.md (§3.4 = set-aggregator Deployment)
6. ./docs/ECC/ARCHITECTURE.md
7. /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/main_aqset/aq_system/business_logic/overlaps.py (FULL — port spec)
8. /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/main_aqset/aq_system/business_logic/priority.py (FULL)
9. /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/main_aqset/aq_system/business_logic/state_management.py (FULL — TSP_MANAGER)

YOUR JOB (Phase 2):

Create full skeleton; `cargo build -p set-aggregator` must succeed with `todo!()` bodies.

Files to create:

A. Workspace membership
   1. Cargo.toml at repo root — [package] only, workspace = "../new_main_crypto" via path.
   2. rust-toolchain.toml (symlink or copy from workspace root).
   3. .gitignore — Rust std + target ../new_main_crypto/target if sharing cache + .env + /var/lib/rocksdb if local-dev path leaks.
   4. .env.example — C variant: KAFKA_BROKERS, POSTGRES_URL, ROCKSDB_PATH=/var/lib/rocksdb (or ./local-rocksdb for dev).

B. Binary crate — crates/set-aggregator/
   5. crates/set-aggregator/Cargo.toml — workspace deps; path deps to ../../../new_main_crypto/crates/oasus-*; additional deps: `rocksdb = "0.22"`, `bincode = "2"`.
   6. crates/set-aggregator/src/main.rs — tokio runtime, JoinSet, signal handling.
   7. crates/set-aggregator/src/config.rs — Config struct.
   8. crates/set-aggregator/src/kafka/mod.rs + multi_consumer.rs — stub: `pub struct MultiConsumer { consumers: [ConsumerStream<AqSingleRow>; 6] }` + run() stub.
   9. crates/set-aggregator/src/alignment/mod.rs + buffer.rs + watermark.rs — WatermarkAligner struct + insert() + pop_ready() signatures (bodies `todo!()`).
   10. crates/set-aggregator/src/tsp/mod.rs + manager.rs + overlaps.rs + priority.rs + interrupts.rs + gta_set.rs — TspManager struct FULLY DEFINED (per architecture §6); overlap detector predicates stubbed; priority resolver stubbed.
   11. crates/set-aggregator/src/engine/mod.rs + set_story_engine.rs — SetStoryEngine::compute() signature, body stubbed.
   12. crates/set-aggregator/src/snapshot/mod.rs + rocksdb_writer.rs — TspSnapshotter with open(), snapshot(), latest(), prune_old() — all stubs.
   13. crates/set-aggregator/src/sink/mod.rs + pg_sink.rs — SetStoryPgSink with `pub async fn write(&self, row: &SetStoryRow) -> Result<()>` stub.
   14. crates/set-aggregator/src/grpc/orchestrator_client.rs — tonic stub.
   15. crates/set-aggregator/src/observability/mod.rs — re-export oasus-observability.
   16. crates/set-aggregator/tests/parity/mod.rs + compare_against_python.rs — empty test scaffold.
   17. crates/set-aggregator/tests/integration/six_stream_fanin.rs — empty.
   18. crates/set-aggregator/config/local.yaml — example config.

C. CLAUDE.md and .claude/
   19. CLAUDE.md — System C variant. Sections:
       - This is System C (AQ Set Story aggregator) — SINGLETON
       - Maps to docs/REFACTOR-ARCHITECTURE-RUST-GO/05-SYSTEM-C-RUST-DESIGN.md
       - Singleton invariant: replicas=1 in K8s; PV-backed RocksDB; anti-affinity required
       - Non-negotiables (10 from SHARED-CONVENTIONS §5) PLUS:
         - Never add a second pod replica (would break TSP_MANAGER semantics)
         - Never use Redis for state (RocksDB local SSD only)
         - Never set Kafka consumer group to anything but "set-aggregator"
       - File map
       - Domain concepts (TSP_MANAGER, BTSP, ATSP, watermark, 17:00 NY reset)
       - Run commands
       - ECC protocol
   20. .claude/settings.json (per SHARED-CONVENTIONS §6) — additional deny: `Bash(kubectl scale deployment/set-aggregator --replicas=*)`
   21. .claude/settings.local.json (empty {})
   22-26. .claude/hooks/*.sh (5 hooks per SHARED-CONVENTIONS §7)
   27. .claude/agents/parity-reviewer.md
   28. .claude/agents/rust-fsm-reviewer.md
   29. .claude/agents/ecc-doc-keeper.md
   30. .claude/agents/singleton-guardian.md — REPO-SPECIFIC. Reviews any change that could enable horizontal scaling: replica count in Helm, consumer group changes, state-in-process vs state-in-Redis. Refuses to advance if singleton invariant could be violated.
   31. .claude/skills/parity-harness/SKILL.md
   32. .claude/skills/fsm-port/SKILL.md
   33. .claude/skills/kafka-wiring/SKILL.md
   34. .claude/skills/ecc-checkpoint/SKILL.md
   35. .claude/skills/watermark-alignment/SKILL.md — REPO-SPECIFIC. Concrete pattern for `BTreeMap<Ts, [Option<Row>; 6]>` + `pop_ready()` logic; explains grace-period vs watermark trade-off; pitfalls (out-of-order, late arrivals, buffer pressure).
   36. .claude/skills/rocksdb-snapshot/SKILL.md — REPO-SPECIFIC. Pattern for `bincode encode → put(key, bytes)`; restore on startup; prune old keys; recovery time SLO.
   37. .claude/commands/parity.md
   38. .claude/commands/checkpoint.md
   39. .claude/commands/end-session.md
   40. .claude/commands/phase-report.md
   41. .claude/commands/start-phase.md
   42. .claude/commands/replay-day.md — REPO-SPECIFIC. `/replay-day <YYYY-MM-DD>` invokes a `set-aggregator replay --date <date>` subcommand that consumes a Kafka snapshot of all 6 aq.single.* topics for that date and writes to set_story_summary_replay table (separate from prod).

D. CI/CD + Docker + Helm
   43. .github/workflows/ci.yml — fmt + clippy + test scoped to crate
   44. .github/workflows/parity.yml — runs parity vs Python reference
   45. .github/workflows/build-image.yml — multi-arch build + sign + push
   46. Dockerfile — multi-stage; runtime image MUST include librocksdb shared libs (use `gcr.io/distroless/cc-debian12` and copy librocksdb.so from builder)
   47. crates/set-aggregator/charts/set-aggregator/Chart.yaml
   48. crates/set-aggregator/charts/set-aggregator/values.yaml — replicas: 1 (HARDCODED, do NOT make it a value), resources, env, anti-affinity
   49. crates/set-aggregator/charts/set-aggregator/templates/deployment.yaml — per architecture §3.4; replicas: 1
   50. crates/set-aggregator/charts/set-aggregator/templates/pvc.yaml — PersistentVolumeClaim for RocksDB
   51. crates/set-aggregator/charts/set-aggregator/templates/configmap.yaml
   52. crates/set-aggregator/charts/set-aggregator/templates/secret.yaml

E. DB migration
   53. migrations/001_create_set_story_summary.sql — DDL per docs/REFACTOR/07 §8.3 (Timescale hypertable + indexes)

F. Tests fixtures
   54. tests/fixtures/aqsingle → symlink to ../../reference_static_data_aqsingle
   55. tests/fixtures/setstory → symlink to ../../main_aqset/results
   56. tests/fixtures/README.md

G. README
   57. README.md — quick start; emphasize singleton invariant; pointers to docs

VERIFICATION:
- `cd ../new_main_crypto && cargo build -p set-aggregator` exits 0
- `cargo clippy -p set-aggregator --all-targets -- -D warnings` exits 0
- `find .claude -type f | wc -l` ≥ 22
- `find crates -type f | wc -l` ≥ 22

CONSTRAINTS:
- Function bodies are `todo!("P3.x: ...")`.
- TspManager struct + all sub-structs FULLY DEFINED.
- Cite source Python file:line in every stub comment.
- Singleton invariant enforced: replicas hardcoded to 1 in Helm; documented in CLAUDE.md.
- bincode v2 derive on TspManager + sub-types (for RocksDB snapshot).
- No git commit. `git add` only.

PROCESS:
1. Verify Phase 1 + new_main_crypto Phase 2 prereqs.
2. State "Beginning Phase 2 setup."
3. TodoWrite for 57-item list.
4. Create files in order.
5. Run verification commands.
6. Append session entry to docs/ECC/PROGRESS.md.
7. Update SESSION-PLAN.md: "Phase 2 done; Phase 3.1 next."
8. "Phase 2 complete. Crate builds. Next: Phase 3 prompt from A-NEW_AQSET.md §5."

DEFINITION OF DONE:
- 57 files created.
- Builds clean.
- Clippy clean.
- ECC PROGRESS updated.
````

---

## 5. Phase 3 Prompt — Refactor Execution

````
You are executing the Rust refactor of System C (AQ Set Story aggregator, SINGLETON) in /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/new_aqset/. Workspace root at ../new_main_crypto.

PREREQUISITES:
- Phase 1 + Phase 2 done.
- `cd ../new_main_crypto && cargo build -p set-aggregator` exits 0.
- Reference: ls tests/fixtures/setstory/final_results.csv works.
- 6 input fixtures: ls tests/fixtures/aqsingle/{aeth,abtc,fxeth,fxbtc,peth,pbtc}.csv works.

REQUIRED READING:
1. ./CLAUDE.md
2. ./docs/ECC/PROGRESS.md
3. ./docs/ECC/SESSION-PLAN.md
4. ./docs/deployment/REFACTOR-PLAN.md
5. ./docs/deployment/PARITY-STRATEGY.md
6. ./docs/deployment/HA-AND-FAILOVER.md
7. /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/docs/REFACTOR-ARCHITECTURE-RUST-GO/05-SYSTEM-C-RUST-DESIGN.md
8. /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/main_aqset/run_aq_system_full.py (around lines 1147-1900 — the polling loop)
9. /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/main_aqset/aq_system/business_logic/overlaps.py + priority.py + interrupts.py + state_management.py (FULL — port specs)

YOUR JOB (Phase 3 — Refactor Execution):

============================================================
SUB-PHASE P3.1 — Watermark Alignment + TspManager (Week 1)
============================================================

GOAL: Watermark aligner produces correct AlignedTuples; TspManager updates correctly; 17:00 daily reset works.

TASKS:
1. crates/set-aggregator/src/alignment/buffer.rs — newtype wrapping BTreeMap<DateTime<Utc>, [Option<AqSingleRow>; 6]>. Public methods: insert(pair_idx, row), pop_first(), len().
2. crates/set-aggregator/src/alignment/watermark.rs — WatermarkAligner:
   - new(grace_period: Duration)
   - insert(pair_idx, row) — updates last_seen[pair_idx]
   - pop_ready() — emits when complete OR grace expired OR buffer >1000
   - compute_watermark() — min of last_seen
3. Unit tests:
   - test_all_6_present_pops_immediately
   - test_5_of_6_waits_then_pops_with_grace
   - test_out_of_order_arrivals_still_ordered
   - test_buffer_pressure_force_emits
   - test_no_data_holds_indefinitely
4. crates/set-aggregator/src/tsp/manager.rs — TspManager struct FULLY (per architecture §6):
   - per_pair: [PerPairContext; PAIRS] where PAIRS = 6
   - overlaps: OverlapMatrix
   - active_priority, interrupt_history, gta_set, last_daily_reset
5. TspManager methods:
   - update(tuple: &AlignedTuple)
   - crossed_17_00(ts) — uses chrono_tz::America::New_York
   - daily_reset()
   - snapshot() — bincode encode for RocksDB
6. 17:00 reset test:
   - Feed tuples at 16:59 NY → assert state preserved
   - Feed tuple at 17:00 NY → assert state reset (counters zeroed, history cleared)
   - Test across DST boundaries: 2026-03-08 02:00 NY (spring) and 2026-11-01 02:00 NY (fall)
7. crates/set-aggregator/src/tsp/overlaps.rs — OverlapDetector::compute(per_pair) → OverlapMatrix
8. is_X_overlap predicates (8 variants: Norm, VGva, Aqh, EGva, Wnv, Safe, Ghost, IsoReg) — each a pure pair-of-rows predicate, port from main_aqset/aq_system/business_logic/overlaps.py
9. Per-predicate unit tests
10. crates/set-aggregator/src/tsp/priority.rs — PriorityResolver::resolve(matrix, per_pair) → Option<(PairId, BTSPType)>
11. crates/set-aggregator/src/tsp/interrupts.rs — InterruptHandler::handle(&mut tsp, tuple)
12. crates/set-aggregator/src/tsp/gta_set.rs — GtaSet aggregator

PARITY GATE:
- All unit tests pass.
- Spot-check: drive WatermarkAligner + TspManager with 100 synthetic tuples; output stable, no panics.

ON COMPLETION: /phase-report, /checkpoint.

============================================================
SUB-PHASE P3.2 — Engine + I/O (Week 2)
============================================================

GOAL: End-to-end pipeline works; smoke test writes set_story_summary rows.

TASKS:
1. crates/set-aggregator/src/engine/set_story_engine.rs — `SetStoryEngine::compute(tsp: &TspManager, tuple: &AlignedTuple) -> SetStoryRow`. Builds the Protobuf SetStoryRow from TspManager state. Per architecture §8.
2. crates/set-aggregator/src/kafka/multi_consumer.rs — 6 × oasus-kafka::ConsumerStream<AqSingleRow> merged via tokio::select!. Each consumer is in the same group ("set-aggregator") so each topic has one consumer.
3. crates/set-aggregator/src/sink/pg_sink.rs — `SetStoryPgSink::write(&self, row)` via sqlx idempotent INSERT ... ON CONFLICT (time) DO UPDATE per architecture §9.
4. crates/set-aggregator/src/snapshot/rocksdb_writer.rs — TspSnapshotter:
   - open(path) → RocksDB DB instance
   - snapshot(ts, &tsp) — bincode encode + put
   - latest() → Option<(ts, TspManager)>
   - prune_old(now) — delete keys >24h old
5. crates/set-aggregator/src/main.rs — 10 tokio tasks:
   - 6 × consumer (one per topic)
   - alignment task (merges into mpsc<AlignedTuple>)
   - set-story task (consumes AlignedTuple, owns TspManager, emits SetStoryRow)
   - pg-sink task
   - rocksdb-snapshot task (every 60s)
   - JoinSet, signal-based shutdown
6. On startup:
   - Load latest from RocksDB (if any)
   - Set Kafka consumer offsets from RocksDB-stored offsets (or earliest if none)
7. Smoke test (crates/set-aggregator/tests/integration/smoke.rs):
   - testcontainers-rs Redpanda + Postgres
   - 6 producers write synthetic AqSingleRows
   - assert SetStoryRow appears in set_story_summary table

PARITY GATE:
- Smoke test passes.
- Recovery test: start aggregator, write 1000 rows, kill aggregator, restart, verify resumption (next row offset = killed + 1) and no duplicates in DB.

ON COMPLETION: /phase-report, /checkpoint.

============================================================
SUB-PHASE P3.3 — Full Parity + Containerization (Week 3)
============================================================

GOAL: ≥95% row-level parity vs main_aqset/results/final_results.csv.

TASKS:
1. crates/set-aggregator/tests/parity/compare_against_python.rs:
   - Load 6 reference fixtures (reference_static_data_aqsingle/{pair}.csv)
   - Build AqSingleRows from CSV columns
   - Drive the aggregator (no Kafka — feed directly to alignment input)
   - Compare emitted SetStoryRows vs main_aqset/results/final_results.csv
   - Row-level match: time, priority_pair, btsp_type, atsp_type, overlap_pairs
2. Iterate fixes until ≥95%:
   - Common pitfalls: 17:00 reset timing, overlap predicate edge cases, priority tie-breaks, missing-pair handling
3. Document remaining gaps in docs/ECC/LESSONS-LEARNED.md
4. Multi-arch Docker build — important: rocksdb must compile for arm64. Test on actual arm64 emulation or QEMU.
5. Helm chart: replicas: 1 enforced; PV-backed RocksDB at /var/lib/rocksdb; anti-affinity.
6. Deploy to dev cluster:
   - Provision a `local-ssd` storageClass PV (Longhorn local-mode, Topolvm, or hostPath).
   - Apply Helm chart.
7. Kill test:
   - Get pod, write 1000 rows
   - `kubectl delete pod set-aggregator-xxx`
   - Wait for K8s restart
   - Verify recovery time < 5s
   - Verify no duplicate rows in set_story_summary
   - Verify TspManager state continues from snapshot
8. 24h soak: zero unplanned restarts, watermark gap stable, set_story_rows_total growing.

PARITY GATE:
- Parity ≥95%.
- Kill test: recovery <5s.
- 24h soak passes.

ON COMPLETION: /phase-report, /checkpoint, final ADRs.

============================================================
GENERAL RULES THROUGHOUT PHASE 3
============================================================

- NEVER modify main_aqset/, reference_main_crypto/, or reference_static_data_aqsingle/.
- ALWAYS cite Python file:line in `// PORT-OF: ...` comments.
- NEVER add a second replica or share state via Redis — singleton invariant.
- ALWAYS use chrono_tz::America::New_York for time logic — never UTC math.
- ALWAYS `cargo build -p set-aggregator && cargo clippy -p set-aggregator --all-targets -- -D warnings` after each file.
- ALWAYS update PROGRESS.md at /checkpoint.
- ALWAYS test 17:00 NY reset on every PR touching tsp/manager.rs.
- NEVER commit. `git add` only.

============================================================
DEFINITION OF DONE FOR PHASE 3 ENTIRE
============================================================

- set-aggregator pod running 7 days zero unplanned restarts.
- Parity ≥95% vs Python.
- Kill test: <5s recovery, no duplicates.
- /replay-day command works.
- All ECC docs current.
- Phase reports filed.
- CI green.
- Image signed and pushed.

START NOW. Read PROGRESS.md, determine sub-phase, execute.
````

---

## 6. Cross-Reference Quick Index

| What you need | Where |
|---------------|-------|
| Architecture for System C | [`../REFACTOR-ARCHITECTURE-RUST-GO/05-SYSTEM-C-RUST-DESIGN.md`](../REFACTOR-ARCHITECTURE-RUST-GO/05-SYSTEM-C-RUST-DESIGN.md) |
| Wire schema (SetStoryRow) | [`../REFACTOR-ARCHITECTURE-RUST-GO/07-DATA-CONTRACTS-SCHEMAS.md`](../REFACTOR-ARCHITECTURE-RUST-GO/07-DATA-CONTRACTS-SCHEMAS.md) §5 |
| Postgres DDL | [`../REFACTOR-ARCHITECTURE-RUST-GO/07-DATA-CONTRACTS-SCHEMAS.md`](../REFACTOR-ARCHITECTURE-RUST-GO/07-DATA-CONTRACTS-SCHEMAS.md) §8.3 |
| Deployment manifest | [`../REFACTOR-ARCHITECTURE-RUST-GO/08-DEPLOYMENT-TOPOLOGY.md`](../REFACTOR-ARCHITECTURE-RUST-GO/08-DEPLOYMENT-TOPOLOGY.md) §3.4 |
| Decision: Custom over Flink | [`../REFACTOR-ARCHITECTURE-RUST-GO/05-SYSTEM-C-RUST-DESIGN.md`](../REFACTOR-ARCHITECTURE-RUST-GO/05-SYSTEM-C-RUST-DESIGN.md) §2 |
| Risk: Singleton SPOF | [`../REFACTOR-ARCHITECTURE-RUST-GO/11-RISKS-AND-MITIGATIONS.md`](../REFACTOR-ARCHITECTURE-RUST-GO/11-RISKS-AND-MITIGATIONS.md) R5 |
| Performance budget | [`../REFACTOR-ARCHITECTURE-RUST-GO/10-PERFORMANCE-BUDGETS.md`](../REFACTOR-ARCHITECTURE-RUST-GO/10-PERFORMANCE-BUDGETS.md) |
| Python spec (DO NOT MODIFY) | `/Users/nurdin/Documents/SERVER_OASUS/oasus_dev/main_aqset/` |
| Reference parity output | `/Users/nurdin/Documents/SERVER_OASUS/oasus_dev/main_aqset/results/final_results.csv` |

---

*End of master prompt for `new_aqset/`.*
*Sibling files: [`B-NEW_MAIN_AQSINGLE.md`](B-NEW_MAIN_AQSINGLE.md), [`C-NEW_MAIN_CRYPTO.md`](C-NEW_MAIN_CRYPTO.md).*
