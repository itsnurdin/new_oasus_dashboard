# B — `new_main_aqsingle/` Master Prompt

> HISTORICAL / SUPERSEDED (2026-11-12): written for the old Mac oasus_dev layout; current entry points: docs/workspace/START-HERE.md and prompt/NEXT-SESSION-MASTER-PROMPT.md
### Target: System B (AQ Single Story)

**Architecture mapping:** This repo implements **System B** from [`docs/REFACTOR-ARCHITECTURE-RUST-GO/04-SYSTEM-B-RUST-DESIGN.md`](../REFACTOR-ARCHITECTURE-RUST-GO/04-SYSTEM-B-RUST-DESIGN.md). It is a **workspace member** that consumes shared crates and the `proto/` repo from `new_main_crypto/` (the workspace root — see [`SHARED-CONVENTIONS.md`](SHARED-CONVENTIONS.md) §1).

**Source spec being ported (read-only):**
- `/Users/nurdin/Documents/SERVER_OASUS/oasus_dev/reference_main_crypto/modules/cycles/misc/aqsingle.py` (2,105 lines) — read-only canonical spec
- `/Users/nurdin/Documents/SERVER_OASUS/oasus_dev/main_aqsingle/aq/engines/aq_single_engine.py` — current Python port (~30% parity, 552 tests green)
- `/Users/nurdin/Documents/SERVER_OASUS/oasus_dev/main_aqsingle/aq/processors/*` — 11 stateless processor classes
- `/Users/nurdin/Documents/SERVER_OASUS/oasus_dev/main_aqsingle/aq/state/aq_single_state.py` — `data_temp()` initial state
- `/Users/nurdin/Documents/SERVER_OASUS/oasus_dev/refactor_crypto/aq/orders/accumulator.py` — OrdersAccumulator reference
- `/Users/nurdin/Documents/SERVER_OASUS/oasus_dev/reference_static_data_aqsingle/*.csv` — golden parity fixtures (6 pairs)

**Output binary:** `aq-single` — 6 pods in production (one per pair).

**Input Kafka topic:** `processed.{pair}` (produced by `new_main_crypto/hloc-worker`).
**Output Kafka topic:** `aq.single.{pair}` (consumed by `new_aqset/set-aggregator`).
**Postgres sink:** `aq_single` (idempotent `(pair, time)` upsert).
**Snapshot:** Redis K/V every 10 rows.

**Why this is built second:** B is the middle of the pipeline. It needs System A's `processed.{pair}` topic to exist (either real from new_main_crypto, or replayed from a fixture). Build skeleton + parity tests against the fixture CSVs first; wire to Kafka once System A is producing.

---

## 1. Context & Mapping

| Concept | Value |
|---------|-------|
| Repo dir | `/Users/nurdin/Documents/SERVER_OASUS/oasus_dev/new_main_aqsingle/` |
| Workspace role | **Member** (depends on `new_main_crypto/` workspace root for shared crates) |
| Primary binary crate | `crates/aq-single/` |
| Architecture doc | [`../REFACTOR-ARCHITECTURE-RUST-GO/04-SYSTEM-B-RUST-DESIGN.md`](../REFACTOR-ARCHITECTURE-RUST-GO/04-SYSTEM-B-RUST-DESIGN.md) |
| Python spec | `reference_main_crypto/modules/cycles/misc/aqsingle.py`, `main_aqsingle/aq/` |
| Reference fixtures | `reference_static_data_aqsingle/{aeth,abtc,fxeth,fxbtc,peth,pbtc}.csv` |
| Parity target | **≥95% field-level match** vs reference CSV per pair (better than Python's ~30%) |
| Per-pod resource | 250m CPU / 256 MB RAM request |
| Performance | p50 0.5ms, p99 3ms per row |
| Migration phase mapping | Phase P0 + P2 + P4 + P5 from [`09-MIGRATION-ROADMAP.md`](../REFACTOR-ARCHITECTURE-RUST-GO/09-MIGRATION-ROADMAP.md) |
| State shape | Single `AqState` struct, 40+ top-level fields, 4-5 levels deep nesting; mutated in-place |
| State machine | `cCycle ∈ {None,Z0,Z1,Z1.1,Z3,Z6}` + `DomainName ∈ {11 variants}` — exhaustive `match` |
| Processors | 11 stateless utilities (port from `@staticmethod` Python classes) |
| External deps (Python) | stdlib only (no pandas, numpy, pydantic) — easy port |

---

## 2. Planning Doc + Deployment Checklist

### 2.1 Pre-flight

- [ ] Confirm `new_main_aqsingle/` directory exists; if not, `mkdir -p`.
- [ ] Confirm `new_main_crypto/` exists AND has its Phase 2 completed (workspace root + proto/ + shared crates).
- [ ] Confirm Rust toolchain, buf CLI, docker per [`SHARED-CONVENTIONS.md`](SHARED-CONVENTIONS.md).
- [ ] Confirm reference fixtures exist: `ls /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/reference_static_data_aqsingle/*.csv` shows 6 files.
- [ ] Read this file and SHARED-CONVENTIONS.md end-to-end.

### 2.2 Phase 1 — Planning & Documentation

- [ ] Create `docs/ECC/PROGRESS.md` with session 0 entry
- [ ] Create `docs/ECC/ARCHITECTURE.md` (System B specifics, deep state structure)
- [ ] Create `docs/ECC/DECISIONS.md` (ADR-001: workspace-member status; ADR-002: bincode for state blob)
- [ ] Create `docs/ECC/LESSONS-LEARNED.md` (seed L-117, L-119, L-120, B20.2 split, D-053 gate)
- [ ] Create `docs/ECC/TROUBLESHOOTING.md`
- [ ] Create `docs/ECC/SESSION-PLAN.md` (P3.1-P3.4 sub-phases)
- [ ] Create `docs/ECC/PROMPTS.md`
- [ ] Create `docs/deployment/REFACTOR-PLAN.md`
- [ ] Create `docs/deployment/E2E-FLOW.md` (Kafka → engine → snapshot → Kafka + PG + Redis)
- [ ] Create `docs/deployment/PARITY-STRATEGY.md` (CSV diff, B20.4 root causes table)
- [ ] Create `docs/deployment/phase-reports/TEMPLATE.md`
- [ ] First `git add docs/` (no commit)

### 2.3 Phase 2 — Project Setup

- [ ] Workspace membership: `new_main_aqsingle/Cargo.toml` declares itself a member of `new_main_crypto/` workspace via relative path.
- [ ] Create `crates/aq-single/` with full module skeleton per architecture §1
- [ ] Path deps to `../new_main_crypto/crates/oasus-proto`, `oasus-common`, `oasus-observability`, `oasus-kafka`, `oasus-pg`
- [ ] Create `CLAUDE.md` (repo-specific, member variant)
- [ ] Create `.claude/agents/` (parity-reviewer, rust-fsm-reviewer, ecc-doc-keeper, **state-shape-reviewer**)
- [ ] Create `.claude/skills/` (parity-harness, fsm-port, kafka-wiring, ecc-checkpoint, **aq-state-port**, **redis-checkpoint**)
- [ ] Create `.claude/commands/` (parity, checkpoint, end-session, phase-report, start-phase, **parity-aeth**)
- [ ] Create `.claude/settings.json` + `.claude/hooks/`
- [ ] Create `Dockerfile`, `.github/workflows/*.yml`, `.env.example`, `.gitignore`
- [ ] Create `tests/fixtures/aqsingle/` symlink to `/Users/nurdin/Documents/SERVER_OASUS/oasus_dev/reference_static_data_aqsingle`
- [ ] Create `crates/aq-single/charts/aq-single/` Helm chart
- [ ] Create `migrations/001_create_aq_single.sql` (per docs/REFACTOR/07 §8.2)
- [ ] Verify: `cargo build -p aq-single` succeeds from new_main_crypto/ (workspace root) or new_main_aqsingle/
- [ ] First `/checkpoint`

### 2.4 Phase 3 — Refactor Execution (Phased)

#### P3.1 — State Struct + OrdersAccumulator (Week 1)

- [ ] `crates/aq-single/src/state/aq_state.rs` — AqState struct (FULL per architecture §3)
- [ ] `crates/aq-single/src/state/{aq_counters,domain_aq,fra}.rs` — sub-structs
- [ ] `Default` impl matches Python `data_temp()` initial state — verify field-by-field
- [ ] `bincode::Encode + Decode` derive on AqState — versioned via `version: u32` field
- [ ] `crates/aq-single/src/orders/accumulator.rs` — OrdersAccumulator port + tests
- [ ] Parity gate: AqState::default() snapshot equals data_temp() output via comparator script
- [ ] Phase report

#### P3.2 — Processors (Week 2)

- [ ] `crates/aq-single/src/processors/va.rs` — VaProcessor (zone detect, init_ccycle, set_route_type, lock_ids, va2_check)
- [ ] `crates/aq-single/src/processors/zone.rs` — Zone02Check + activeMRMC
- [ ] `crates/aq-single/src/processors/zone12.rs` — Zone12Check
- [ ] `crates/aq-single/src/processors/zone3.rs` — Zone3Check
- [ ] `crates/aq-single/src/processors/zone6.rs` — Zone6Check
- [ ] `crates/aq-single/src/processors/ac.rs` — ACProcessor (should_ac, fra_reach, ac_exit, emit_ac)
- [ ] `crates/aq-single/src/processors/ao.rs` — AOProcessor (aqh_shadow_hit, egva_update, egva_hit, fra_hit)
- [ ] `crates/aq-single/src/processors/ao_fpfa.rs` — AOFpfaProcessor (fpfa_hit, classifications)
- [ ] `crates/aq-single/src/processors/fra.rs` — FrAProcessor
- [ ] `crates/aq-single/src/processors/aq_formula.rs` — AQFormulaProcessor
- [ ] Per-processor unit tests (input state → mutation → expected state)
- [ ] Parity gate: each processor's mutations match Python's per `main_aqsingle/tests/test_*.py` shape
- [ ] Phase report

#### P3.3 — Engine + I/O (Week 3)

- [ ] `crates/aq-single/src/engine/aq_engine.rs` — AqSingleEngine struct + process() method
- [ ] `crates/aq-single/src/engine/dispatch.rs` — zone dispatch (Z0/Z1 → Zone02 → Zone12, etc.)
- [ ] Exhaustive `match` on `state.c_cycle` and `(c_cycle, domain_name)` pairs
- [ ] `crates/aq-single/src/kafka/{consumer,producer}.rs` — uses oasus-kafka shared crate
- [ ] `crates/aq-single/src/snapshot/redis_writer.rs` — Redis checkpoint every 10 rows + restore
- [ ] `crates/aq-single/src/snapshot/pg_sink.rs` — sqlx idempotent upsert
- [ ] `crates/aq-single/src/main.rs` — tokio runtime, 5 tasks (consumer, engine, kafka-producer, pg-sink, redis-checkpoint)
- [ ] Smoke test: drive 100 ProcessedRow synthetic inputs → assert 100 AqSingleRow outputs on aq.single.{pair} topic
- [ ] Phase report

#### P3.4 — Parity & Containerization (Week 4)

- [ ] `crates/aq-single/tests/parity/snapshot_compare.rs` — CSV → engine → diff vs aqsingledata column
- [ ] Iterate until ≥95% per pair (start with aeth)
- [ ] Document known parity gaps with root cause in docs/ECC/LESSONS-LEARNED.md
- [ ] Multi-arch Docker build
- [ ] Helm chart values verified
- [ ] Deploy to dev cluster
- [ ] 24h soak: zero restarts, parity drift < 1%
- [ ] Phase report

### 2.5 Definition of Done

- [ ] All 6 pair pods in dev cluster, 7 days zero restarts
- [ ] Parity ≥95% per pair
- [ ] Restart-from-Redis works (kill pod, restart, no data loss)
- [ ] Restart-from-Kafka-replay works (delete Redis snapshot, restart, restores from earliest offset)
- [ ] All ECC docs current
- [ ] All phase reports filed
- [ ] CI green
- [ ] Image signed and pushed

---

## 3. Phase 1 Prompt — Planning & Documentation

````
You are starting work on the OASUS Rust refactor for the new_main_aqsingle/ repo (System B — AQ Single Story). This repo is a Cargo workspace MEMBER of new_main_crypto/ (the workspace root).

REQUIRED READING (in this order, in full):
1. /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/docs/new_deployment/00-MASTER-INDEX.md
2. /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/docs/new_deployment/SHARED-CONVENTIONS.md
3. /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/docs/new_deployment/B-NEW_MAIN_AQSINGLE.md (this file, sections 1 + 2)
4. /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/docs/REFACTOR-ARCHITECTURE-RUST-GO/04-SYSTEM-B-RUST-DESIGN.md
5. /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/docs/SYSTEM-B-DATA-FLOW.md (existing OASUS docs)
6. /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/docs/SYSTEM-B-ARCHITECTURE.md
7. /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/main_aqsingle/CLAUDE.md (Python repo's CLAUDE.md)
8. /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/main_aqsingle/docs/ECC/LESSONS-LEARNED.md (inherit lessons)

LIGHT SCAN (read briefly, you'll reference details later):
9. /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/main_aqsingle/aq/engines/aq_single_engine.py (entry signature)
10. /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/main_aqsingle/aq/state/aq_single_state.py (state shape)
11. /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/reference_static_data_aqsingle/aeth.csv (first 20 lines via `head` — see field shape)

YOUR JOB (Phase 1 — Planning & Documentation):

Create the new_main_aqsingle/ directory if it doesn't exist; populate ONLY the documentation tree. No Rust code, no Cargo.toml.

Files to create:

A. ECC layer — docs/ECC/
   1. PROGRESS.md — session 0 entry
   2. ARCHITECTURE.md — System B specifics:
      - Role: per-pair AQ Single Story (one pod per pair)
      - Mapping: workspace member of new_main_crypto, depends on its shared crates and proto/
      - State shape: AqState struct (cite line numbers in main_aqsingle/aq/state/aq_single_state.py for the data_temp() field list)
      - Processors: 11 stateless utilities (cite main_aqsingle/aq/processors/)
      - Engine flow: zone dispatch on cCycle
      - Sinks: aq.single.{pair} Kafka + aq_single Postgres + Redis snapshot
      - Hot path: 5 tokio tasks per pod (consumer, engine, kafka-producer, pg-sink, redis)
   3. DECISIONS.md — ADRs:
      - ADR-001: workspace-member status (rationale: shared proto/, shared infra crates)
      - ADR-002: bincode for AqState blob in Kafka payloads (rationale: nested deep structure too verbose for Protobuf inline)
      - ADR-003: parity target 95% (rationale: Python is currently ~30%; 95% is realistic stretch goal)
   4. LESSONS-LEARNED.md — seed with:
      - L-117 / L-119 (TP-before-RMS combined row ordering — cite SYSTEM-B-DATA-FLOW §2)
      - L-120 (reference CSVs start cold)
      - L-B20.2 (ao_processor.py 570L split into ao_processor + ao_fpfa_processor — cite SYSTEM-B-ARCHITECTURE.md §4)
      - D-053 (AO dispatch gate: process_orders is None → AO path; else → TP path)
      - Inherit applicable lessons from main_aqsingle/docs/ECC/LESSONS-LEARNED.md (read it)
   5. TROUBLESHOOTING.md — empty + header
   6. SESSION-PLAN.md — P3.1-P3.4 sub-phases (from section 2.4 of this file)
   7. PROMPTS.md — session-start + /checkpoint + /end-session templates

B. Deployment layer — docs/deployment/
   8. REFACTOR-PLAN.md — section 2 of this file as checklist
   9. E2E-FLOW.md — text-art:
       Kafka processed.{pair} → KafkaConsumer (rdkafka) → mpsc<ProcessedRow>
       → OrdersAccumulator.intercept() → build_aq_data() → build_process_orders()
       → AqSingleEngine.process() (mutates AqState)
       → snapshot (Vec<u8> via bincode)
       → mpsc<AqSingleRow>
       → fan-out: KafkaProducer (aq.single.{pair}) + PgSink (aq_single upsert) + RedisCheckpointer (every 10 rows)
   10. PARITY-STRATEGY.md:
       - Tolerance: 1e-9 relative for f64; exact for strings/enums
       - Per-field diff via compare_aq() pattern from main_aqsingle/tests/compare_output.py
       - Known parity gaps (from B20.4): PreTotal/PostTotal ~61%, GTAtype ~52%, Xpip/FrA ~29%, DomainName transitions ~12%
       - Target ≥95% means we close most gaps; track remaining in ECC LESSONS-LEARNED
   11. phase-reports/TEMPLATE.md (per non-negotiables R9)
   12. phase-reports/.gitkeep

CONSTRAINTS:
- Use absolute file paths in writes (fresh repo).
- Markdown links in [text](path) form.
- For each lesson, include precise file:line citation.
- Declarative spec text only.
- Do not create any other files. No CLAUDE.md, no .claude/, no Cargo.toml.
- Do not git commit. `git add docs/` only.

OUTPUT PROCESS:
1. "Reading required docs."
2. Read all 8 full + 3 light scan files (parallel where possible).
3. "Beginning ECC + deployment scaffolding."
4. Create files in declared order.
5. Verify with `find docs -type f | sort` and `wc -l docs/**/*.md`.
6. 5-line summary + update PROGRESS.md session 0 with date 2026-05-23.

DEFINITION OF DONE:
- 12 files created in docs/.
- Cross-references resolve.
- `git status` shows only untracked docs/.

If blocked, write a 5-line BLOCKED report in docs/ECC/TROUBLESHOOTING.md.
````

---

## 4. Phase 2 Prompt — Project Setup

````
You are continuing work on new_main_aqsingle/ — System B (AQ Single). This repo is a workspace MEMBER of new_main_crypto/.

PREREQUISITES (verify before any work):
- Phase 1 of this repo done: `find docs/ECC -type f | wc -l` ⇒ 7.
- Workspace root in new_main_crypto/ exists AND has Phase 2 done: `test -f /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/new_main_crypto/Cargo.toml` AND `test -d /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/new_main_crypto/crates/oasus-proto`. If not, stop and tell user to complete new_main_crypto Phase 2 first.

REQUIRED READING:
1. /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/docs/new_deployment/SHARED-CONVENTIONS.md
2. /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/docs/new_deployment/B-NEW_MAIN_AQSINGLE.md (this file, sections 1+2)
3. /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/docs/REFACTOR-ARCHITECTURE-RUST-GO/04-SYSTEM-B-RUST-DESIGN.md (FULL)
4. /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/docs/REFACTOR-ARCHITECTURE-RUST-GO/07-DATA-CONTRACTS-SCHEMAS.md (§4 = AqSingleRow, §8.2 = aq_single DDL)
5. /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/docs/REFACTOR-ARCHITECTURE-RUST-GO/08-DEPLOYMENT-TOPOLOGY.md (§3.3 = aq-single Deployment)
6. ./docs/ECC/ARCHITECTURE.md (this repo, Phase 1 output)
7. /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/main_aqsingle/aq/engines/aq_single_engine.py (FULL — port target)
8. /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/main_aqsingle/aq/state/aq_single_state.py (FULL — state shape)
9. /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/refactor_crypto/aq/orders/accumulator.py (FULL — OrdersAccumulator port target)

YOUR JOB (Phase 2 — Project Setup):

Create the full member-crate skeleton, .claude/ config, CI. No business logic yet — `cargo build -p aq-single` must succeed with `todo!()` bodies.

Files to create:

A. Workspace membership
   1. Cargo.toml at repo root — [package] only, NOT [workspace]. References workspace via `workspace = "../new_main_crypto"`.
   2. rust-toolchain.toml symlink or copy of new_main_crypto/rust-toolchain.toml.
   3. .gitignore (Rust std + .env + target/ pointing to ../new_main_crypto/target if you want shared cache).
   4. .env.example (B variant: PAIR=aeth, KAFKA_BROKERS, POSTGRES_URL, REDIS_URL).

B. Binary crate — crates/aq-single/
   5. crates/aq-single/Cargo.toml — `[package]` only, depends on workspace via `workspace = true` for tokio, rdkafka, etc. Path deps: `oasus-proto = { path = "../../../new_main_crypto/crates/oasus-proto" }` plus oasus-common, oasus-observability, oasus-kafka, oasus-pg. Also: `redis = "0.27"`, `bincode = { version = "2", features = ["serde"] }`.
   6. crates/aq-single/src/main.rs — tokio::main, JoinSet, signal handling, calls into modules.
   7. crates/aq-single/src/config.rs — Config struct loaded via config-rs.
   8. crates/aq-single/src/kafka/mod.rs + consumer.rs + producer.rs (using oasus-kafka).
   9. crates/aq-single/src/orders/mod.rs + accumulator.rs — OrdersAccumulator struct fully defined, methods stubbed.
   10. crates/aq-single/src/state/mod.rs + aq_state.rs + aq_counters.rs + domain_aq.rs + fra.rs — AqState struct FULLY DEFINED with all sub-structs and Default impls per architecture doc §3. Add `#[derive(Encode, Decode)]` from bincode v2.
   11. crates/aq-single/src/engine/mod.rs + aq_engine.rs + dispatch.rs — AqSingleEngine struct, process() method signature complete (body = todo!()), dispatch match scaffolding (Z0/Z1/Z1.1/Z3/Z6 arms).
   12. crates/aq-single/src/processors/mod.rs + va.rs + zone.rs + zone12.rs + zone3.rs + zone6.rs + fra.rs + ac.rs + ao.rs + ao_fpfa.rs + aq_formula.rs — All stubs `pub fn name(state: &mut AqState, ...) { todo!("P3.2") }` with full signatures. Each method documented with the aqsingle.py line number it ports.
   13. crates/aq-single/src/snapshot/mod.rs + redis_writer.rs + pg_sink.rs — Stub structs + method signatures.
   14. crates/aq-single/src/grpc/orchestrator_client.rs — tonic client stub.
   15. crates/aq-single/src/observability/mod.rs (re-export oasus-observability).
   16. crates/aq-single/tests/parity/mod.rs + snapshot_compare.rs — empty parity scaffold.
   17. crates/aq-single/tests/integration/kafka_loop.rs — empty.
   18. crates/aq-single/config/local-aeth.yaml — example config.

C. CLAUDE.md and .claude/
   19. CLAUDE.md — System B variant. Sections:
       - This is System B (AQ Single Story), workspace member.
       - Maps to docs/REFACTOR-ARCHITECTURE-RUST-GO/04-SYSTEM-B-RUST-DESIGN.md.
       - Non-negotiables (10 from SHARED-CONVENTIONS §5) — emphasize "deep state must be immutable copy on snapshot; mutate in-place during process()".
       - File map.
       - Domain concepts (AqState, OrdersAccumulator, D-053 gate, AC, AO, VA0/1/2, Xpip, GTA, FRA, Fpfa, FpfaHR, eGVA, FpSP, SvA, etc.).
       - Run commands (cargo run from repo root: `cargo run -p aq-single --manifest-path ../new_main_crypto/Cargo.toml` OR `cd ../new_main_crypto && cargo run -p aq-single`).
       - ECC protocol reference.
   20. .claude/settings.json (per SHARED-CONVENTIONS §6)
   21. .claude/settings.local.json (empty {})
   22. .claude/hooks/inject-ecc-status.sh
   23. .claude/hooks/pre-bash-safety.sh
   24. .claude/hooks/pre-edit-protect-paths.sh — refuse to write into main_aqsingle/ or reference_main_crypto/aqsingle.py
   25. .claude/hooks/post-edit-rust-format.sh
   26. .claude/hooks/stop-remind-progress.sh
   27. .claude/agents/parity-reviewer.md
   28. .claude/agents/rust-fsm-reviewer.md (enums for state, no String comparisons)
   29. .claude/agents/state-shape-reviewer.md — REPO-SPECIFIC. Reviews any change to crates/aq-single/src/state/ to ensure: new fields are Optional or have Default; bincode Encode/Decode derive present; no breaking-removal of existing fields without version bump.
   30. .claude/agents/ecc-doc-keeper.md
   31. .claude/skills/parity-harness/SKILL.md
   32. .claude/skills/fsm-port/SKILL.md
   33. .claude/skills/kafka-wiring/SKILL.md
   34. .claude/skills/ecc-checkpoint/SKILL.md
   35. .claude/skills/aq-state-port/SKILL.md — REPO-SPECIFIC. Concrete pattern for porting Python nested dict mutations to Rust nested struct field mutations. Include the L-B20.2 ao_processor 570L split rule, and the D-053 gate pattern (Some/None on process_orders).
   36. .claude/skills/redis-checkpoint/SKILL.md — bincode encode + SET EX 3600 + offset key; restore flow.
   37. .claude/commands/parity.md
   38. .claude/commands/parity-aeth.md — `/parity-aeth` shortcut
   39. .claude/commands/checkpoint.md
   40. .claude/commands/end-session.md
   41. .claude/commands/phase-report.md
   42. .claude/commands/start-phase.md

D. CI/CD + Docker + Helm
   43. .github/workflows/ci.yml — fmt + clippy + test (scoped to this crate; full workspace runs in new_main_crypto)
   44. .github/workflows/parity.yml — runs parity per pair as matrix
   45. .github/workflows/build-image.yml — build, sign, push
   46. Dockerfile — multi-stage rust:1.84 → distroless cc; binary = aq-single
   47. crates/aq-single/charts/aq-single/Chart.yaml
   48. crates/aq-single/charts/aq-single/values.yaml — image, env (PAIR, KAFKA_BROKERS, POSTGRES_URL, REDIS_URL), resources, probes
   49. crates/aq-single/charts/aq-single/templates/deployment.yaml — per architecture §3.3
   50. crates/aq-single/charts/aq-single/templates/configmap.yaml
   51. crates/aq-single/charts/aq-single/templates/secret.yaml

E. DB migration
   52. migrations/001_create_aq_single.sql — DDL per docs/REFACTOR/07 §8.2 (Timescale hypertable + indexes).

F. Tests fixtures
   53. tests/fixtures/aqsingle/ → symlink to ../../../reference_static_data_aqsingle
   54. tests/fixtures/README.md — fixture lineage, regen command.

G. README
   55. README.md — short top-level (what is aq-single, quick start: `cd ../new_main_crypto && docker compose -f docker-compose.dev.yml up -d && cargo run -p aq-single`, link to docs).

VERIFICATION:
- `cd ../new_main_crypto && cargo build -p aq-single` exits 0
- `cargo clippy -p aq-single --all-targets -- -D warnings` exits 0
- `find .claude -type f | wc -l` ≥ 22
- `find crates -type f | wc -l` ≥ 25

CONSTRAINTS:
- Function bodies are `todo!("P3.x: ...")` with phase tag.
- AqState struct + ALL sub-structs are FULLY DEFINED (no stubs).
- Cite aqsingle.py line numbers in every processor stub docstring.
- Use `#[derive(Debug, Clone, Default, bincode::Encode, bincode::Decode)]` on AqState and all sub-structs.
- Reference SHARED-CONVENTIONS for skill/agent boilerplate.
- Do NOT `git commit`. `git add` only.

PROCESS:
1. Verify Phase 1 + new_main_crypto Phase 2 prereqs.
2. State "Beginning Phase 2 setup."
3. TodoWrite with 55-item list grouped by section.
4. Create files in declared order.
5. Run 4 verification commands. Fix any failures.
6. Append session entry to docs/ECC/PROGRESS.md.
7. Update SESSION-PLAN.md: "Phase 2 done; Phase 3.1 next."
8. "Phase 2 complete. Crate builds. Next: Phase 3 prompt from B-NEW_MAIN_AQSINGLE.md §5."

DEFINITION OF DONE:
- 55 files created.
- Builds clean.
- Clippy clean.
- ECC PROGRESS updated.
````

---

## 5. Phase 3 Prompt — Refactor Execution

````
You are executing the Rust refactor of System B (AQ Single Story) in /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/new_main_aqsingle/. Workspace root is at ../new_main_crypto.

PREREQUISITES:
- Phase 1 + Phase 2 of this repo done.
- `cd ../new_main_crypto && cargo build -p aq-single` exits 0.
- Reference fixtures at tests/fixtures/aqsingle/{aeth,abtc,fxeth,fxbtc,peth,pbtc}.csv accessible.

REQUIRED READING:
1. ./CLAUDE.md
2. ./docs/ECC/PROGRESS.md
3. ./docs/ECC/SESSION-PLAN.md
4. ./docs/deployment/REFACTOR-PLAN.md
5. ./docs/deployment/PARITY-STRATEGY.md
6. /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/docs/REFACTOR-ARCHITECTURE-RUST-GO/04-SYSTEM-B-RUST-DESIGN.md
7. /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/docs/SYSTEM-B-DATA-FLOW.md
8. /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/reference_main_crypto/modules/cycles/misc/aqsingle.py (the canonical 2,105-line spec — keep it open)
9. /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/main_aqsingle/aq/engines/aq_single_engine.py + aq/processors/* (current Python port — useful for structure)
10. /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/main_aqsingle/docs/ECC/LESSONS-LEARNED.md (inherit lessons)

YOUR JOB (Phase 3):

Execute sub-phases in order, each with a parity gate.

PROCESS:
1. Read PROGRESS.md to find next sub-phase.
2. TodoWrite with one item per task in that sub-phase.
3. After each file, `cd ../new_main_crypto && cargo build -p aq-single` (catches type errors).
4. At sub-phase end: parity gate → /phase-report → /checkpoint → stop.
5. If gate fails: log to TROUBLESHOOTING.md, fix, re-run.

============================================================
SUB-PHASE P3.1 — State + OrdersAccumulator (Week 1)
============================================================

GOAL: AqState struct + OrdersAccumulator port pass unit tests; default state matches Python data_temp().

TASKS:
1. Read main_aqsingle/aq/state/aq_single_state.py FULLY. Map each nested dict key to a Rust field. Note types: u32 for counters, f64 for xpip, Option<String> for ids, Option<DateTime<Utc>> for timestamps, custom enums for cCycle/DomainName.
2. Fill in crates/aq-single/src/state/aq_state.rs (and sub-files) — every field, every Default impl. Compare with data_temp() output via:
   - Write a small Python script: `import json; from main_aqsingle.aq.state.aq_single_state import AQSingleState; print(json.dumps(AQSingleState().data_temp(), default=str, indent=2))`.
   - Write a Rust test: serialize AqState::default() to JSON via serde_json (add serde derive temporarily); compare structure.
3. Implement bincode encode/decode tests: `let bytes = bincode::encode_to_vec(&state, config::standard())?; let (back, _) = bincode::decode_from_slice(&bytes, config::standard())?; assert_eq!(state, back);` for `state == AqState::default()`.
4. Port OrdersAccumulator from refactor_crypto/aq/orders/accumulator.py:
   - Fields: orders: Vec<Order>, tpaction: Vec<TpAction>, next_id: u64
   - Methods: intercept(row), build_aq_data(idx), build_process_orders(aq_data, row, idx), compute_aq_num(aq_data, row), reset()
   - Internal helpers: _open, _close_by_norm, _tpaction_append; handle Combined rows (L-117/L-119 ordering)
5. Unit tests:
   - test_open_creates_order
   - test_close_removes_order
   - test_combined_row_fires_tp_before_close (L-117/L-119)
   - test_build_aq_data_returns_none_when_empty (D-053)
   - test_next_id_monotonic_across_resets

PARITY GATE:
- AqState::default() field-by-field matches data_temp() output (write a parity test: load both, walk via JSON, no diffs).
- OrdersAccumulator unit tests pass.

ON COMPLETION: /phase-report, /checkpoint.

============================================================
SUB-PHASE P3.2 — Processors (Week 2)
============================================================

GOAL: 11 processors implemented with per-processor parity vs Python.

TASKS (one task per processor in this order):

1. VaProcessor:
   - detect_zone_offset(ts, cfg) → Zone (Pre 17-00, Post 01-16)
   - init_ccycle(state, zone, ts) — sets cCycle=Z0 first time
   - set_route_type(state) — sets route.type based on domain
   - lock_ids(state, aq_data, orders, reason) — captures cMC-id, cMR-id
   - va2_check(state) — sets va2_flag if va2_num ≥ 2
   - Unit test each. Cite aqsingle.py lines 146-490 in module docstring.

2. ZoneProcessor:
   - zone02_check(state, process_orders, aq_data, tmp_orders, zone, ts) → returns activeMRMC result
   - check_active_mrmc(state, oa, ca, kind) → None | "cMCEHit" | "MRE2nMR" | True
   - pre_fra_update(state, ...)
   - Cite aqsingle.py 491-700.

3. Zone12Processor: zone12_check (5 branches per data flow §6)
4. Zone3Processor: zone3_check (3 branches)
5. Zone6Processor: zone6_check (PreZone case, PostZone case, Z1.1 path)
6. ACProcessor: should_ac, fra_reach_check, ac_exit, emit_ac
7. AOProcessor: should_ao, aqh_shadow_hit, egva_update, egva_hit, fra_hit, emit_ao
8. AOFpfaProcessor: iso_safe_validation, ghost_validation, nv_validation, match_ao_ts, ghost_check, fpfa_hit (matrix logic per data flow §7)
9. FrAProcessor: valid_fra_pre_check, set fra_setup, advance counters
10. AQFormulaProcessor: aq_num computation, decimal rounding

For EACH processor:
- Cite source aqsingle.py line range in a `// PORT-OF: aqsingle.py lines X-Y` comment.
- Write a test for each public function: synthesize input state → call → assert mutations.
- The test inputs come from main_aqsingle/tests/test_*_processor.py — port those tests.

PARITY GATE:
- `cargo test -p aq-single processors::` passes.
- Optional: spot-check by running a single CSV row through aeth fixture; engine.process() runs without panics (parity not yet measured here — that's P3.4).

ON COMPLETION: /phase-report, /checkpoint.

============================================================
SUB-PHASE P3.3 — Engine + I/O (Week 3)
============================================================

GOAL: End-to-end flow works on synthetic input; engine.process() returns plausible snapshots.

TASKS:
1. AqSingleEngine::new(pair, time_config) + state field.
2. AqSingleEngine::process() — implement FULL body per architecture §4:
   - AO dispatch gate (D-053)
   - AC trigger
   - PreTotal/PostTotal accumulation
   - VaProcessor::init_ccycle
   - Zone dispatch (exhaustive match on cCycle)
3. Test-harness double-engine-call pattern (per data flow §8): handle row groups where TP+RMS+new_open + AO row in same candle.
4. Kafka consumer task: stream ProcessedRow from `processed.{pair}`. Use oasus-kafka::ConsumerStream<ProcessedRow>.
5. Kafka producer task: produce AqSingleRow to `aq.single.{pair}`. AqSingleRow carries bincode-encoded AqState in `aq_state_bincode` field.
6. Redis checkpointer: every 10 rows, bincode-encode state + offset, write to Redis with SET EX 3600.
7. PG sink: idempotent upsert into `aq_single` table via sqlx.
8. main.rs: 5 tasks via JoinSet (consumer, engine, kafka-producer, pg-sink, redis-checkpoint).
9. Smoke test: synthetic 100 ProcessedRow → assert 100 AqSingleRow on output topic.

PARITY GATE:
- Smoke test passes.
- No panics on aeth fixture row drive.

ON COMPLETION: /phase-report, /checkpoint.

============================================================
SUB-PHASE P3.4 — Full Parity & Containerization (Week 4)
============================================================

GOAL: ≥95% parity per pair vs reference CSV.

TASKS:
1. crates/aq-single/tests/parity/snapshot_compare.rs:
   - Load reference CSV row-by-row.
   - Drive engine.process() with synthetic process_orders + aq_data + tmp_orders constructed from each row's columns (per main_aqsingle/tests/compare_output.py logic).
   - Compare snapshot to row's aqsingledata column (parsed via Python-dict-literal-eval equivalent in Rust — use the `pyo3` crate OR a small JSON-translation layer; safest: convert reference CSVs to JSON once via a Python pre-step).
   - Field-by-field diff with 1e-9 tolerance.
   - First mismatch fails fast.

2. Iterate until ≥95% per pair:
   - Start with aeth.
   - Each diff: investigate root cause; fix processor.
   - Likely culprits per B20.4: PreTotal/PostTotal logic, GTAtype string format, Xpip/FrA accumulation, DomainName transitions.

3. Document remaining parity gaps in docs/ECC/LESSONS-LEARNED.md with root cause.

4. Multi-arch Docker build: `docker buildx build --platform linux/amd64,linux/arm64 -t local/aq-single .`.
5. Helm chart values: verify deployment.yaml renders correctly.
6. Deploy to dev cluster (if accessible).
7. 24h soak: zero restarts; parity stable.

PARITY GATE:
- aeth ≥95%, all 5 other pairs ≥90% (or document why lower).
- Image builds.
- 24h soak passes.

ON COMPLETION: /phase-report, /checkpoint, final ADRs.

============================================================
SUB-PHASE P3.5 — Pair roll-out (parallel to P3.4 ideally)
============================================================

After aeth parity ≥95%:
- abtc, fxeth, fxbtc, peth, pbtc — each gets a parity run.
- Pair-specific quirks logged in LESSONS-LEARNED.

============================================================
GENERAL RULES THROUGHOUT PHASE 3
============================================================

- NEVER modify main_aqsingle/, reference_main_crypto/, or reference_static_data_aqsingle/.
- ALWAYS cite aqsingle.py line numbers in your `// PORT-OF: aqsingle.py lines X-Y` comments.
- NEVER use Python's nested dict pattern. Always nested structs.
- For Optional state, use `Option<T>` — never sentinel values like -1 or "".
- ALWAYS test before fixing: TDD discipline.
- ALWAYS `cargo build -p aq-single && cargo clippy -p aq-single --all-targets -- -D warnings` after each file.
- ALWAYS update PROGRESS.md at /checkpoint.
- NEVER commit. `git add` only.

============================================================
DEFINITION OF DONE FOR PHASE 3 ENTIRE
============================================================

- All 6 pair pods running in dev cluster 7 days zero restarts.
- All 6 pairs parity ≥95%.
- Restart-from-Redis works (kill pod, restart, no data loss).
- Restart-from-Kafka-replay works (delete Redis, restart from earliest).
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
| Architecture for System B | [`../REFACTOR-ARCHITECTURE-RUST-GO/04-SYSTEM-B-RUST-DESIGN.md`](../REFACTOR-ARCHITECTURE-RUST-GO/04-SYSTEM-B-RUST-DESIGN.md) |
| Wire schema (AqSingleRow) | [`../REFACTOR-ARCHITECTURE-RUST-GO/07-DATA-CONTRACTS-SCHEMAS.md`](../REFACTOR-ARCHITECTURE-RUST-GO/07-DATA-CONTRACTS-SCHEMAS.md) §4 |
| Postgres DDL | [`../REFACTOR-ARCHITECTURE-RUST-GO/07-DATA-CONTRACTS-SCHEMAS.md`](../REFACTOR-ARCHITECTURE-RUST-GO/07-DATA-CONTRACTS-SCHEMAS.md) §8.2 |
| Deployment manifest | [`../REFACTOR-ARCHITECTURE-RUST-GO/08-DEPLOYMENT-TOPOLOGY.md`](../REFACTOR-ARCHITECTURE-RUST-GO/08-DEPLOYMENT-TOPOLOGY.md) §3.3 |
| Migration phases | [`../REFACTOR-ARCHITECTURE-RUST-GO/09-MIGRATION-ROADMAP.md`](../REFACTOR-ARCHITECTURE-RUST-GO/09-MIGRATION-ROADMAP.md) §5 |
| Performance budgets | [`../REFACTOR-ARCHITECTURE-RUST-GO/10-PERFORMANCE-BUDGETS.md`](../REFACTOR-ARCHITECTURE-RUST-GO/10-PERFORMANCE-BUDGETS.md) |
| Existing data flow doc | [`../SYSTEM-B-DATA-FLOW.md`](../SYSTEM-B-DATA-FLOW.md) |
| Existing architecture doc | [`../SYSTEM-B-ARCHITECTURE.md`](../SYSTEM-B-ARCHITECTURE.md) |
| Python spec (DO NOT MODIFY) | `/Users/nurdin/Documents/SERVER_OASUS/oasus_dev/main_aqsingle/` |
| Canonical aqsingle.py spec | `/Users/nurdin/Documents/SERVER_OASUS/oasus_dev/reference_main_crypto/modules/cycles/misc/aqsingle.py` |
| Reference parity CSVs | `/Users/nurdin/Documents/SERVER_OASUS/oasus_dev/reference_static_data_aqsingle/` |

---

*End of master prompt for `new_main_aqsingle/`.*
*Sibling files: [`A-NEW_AQSET.md`](A-NEW_AQSET.md), [`C-NEW_MAIN_CRYPTO.md`](C-NEW_MAIN_CRYPTO.md).*
