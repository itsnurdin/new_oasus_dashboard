# C — `new_main_crypto/` Master Prompt

> HISTORICAL / SUPERSEDED (2026-11-12): written for the old Mac oasus_dev layout; current entry points: docs/workspace/START-HERE.md and prompt/NEXT-SESSION-MASTER-PROMPT.md
### Target: System A (HLOC Processing) + Workspace Root

**Architecture mapping:** This repo implements **System A** from [`docs/REFACTOR-ARCHITECTURE-RUST-GO/03-SYSTEM-A-RUST-DESIGN.md`](../REFACTOR-ARCHITECTURE-RUST-GO/03-SYSTEM-A-RUST-DESIGN.md). It is also the **Cargo workspace root** (hosts all shared crates and the `proto/` schema repo per [`SHARED-CONVENTIONS.md`](SHARED-CONVENTIONS.md) §1).

**Source spec being ported (read-only):**
- `/Users/nurdin/Documents/SERVER_OASUS/oasus_dev/main_crypto/cycles/__init__.py` (4,238 lines) — the cycle FSM
- `/Users/nurdin/Documents/SERVER_OASUS/oasus_dev/main_crypto/cycles/state/global_state.py` — 16 dataclass state groups
- `/Users/nurdin/Documents/SERVER_OASUS/oasus_dev/main_crypto/indicators/` — MACD/Signal/SR
- `/Users/nurdin/Documents/SERVER_OASUS/oasus_dev/refactor_crypto/cycles/processors/row_builder.py` — row emission contract

**Output binary:** `hloc-worker` — 6 pods in production (one per pair).

**Output Kafka topic:** `processed.{pair}` × 6 (Redpanda, key=pair, 1 partition each).

**Why this repo is built first:** It is the upstream producer; everything downstream consumes its output. It also owns the workspace root and shared crates that B and C depend on.

---

## 1. Context & Mapping

| Concept | Value |
|---------|-------|
| Repo dir | `/Users/nurdin/Documents/SERVER_OASUS/oasus_dev/new_main_crypto/` |
| Workspace role | **Root** — owns `Cargo.toml [workspace]`, `proto/`, `crates/oasus-*/` shared libs |
| Primary binary crate | `crates/hloc-worker/` |
| Architecture doc | [`../REFACTOR-ARCHITECTURE-RUST-GO/03-SYSTEM-A-RUST-DESIGN.md`](../REFACTOR-ARCHITECTURE-RUST-GO/03-SYSTEM-A-RUST-DESIGN.md) |
| Python spec | `main_crypto/cycles/__init__.py`, `main_crypto/indicators/`, `main_crypto/cycles/state/global_state.py` |
| Refactor reference | `refactor_crypto/cycles/processors/row_builder.py` (Phase-11 verified 100% aeth parity) |
| Parity reference data | `main_crypto/datastatic/output_ohlc_{pair}_march.npy`, `output_bidask_{pair}_march.npy` |
| Parity target | **≥99.9% field-level match** vs Python reference (per pair, 7-day backfill) |
| Per-pod resource | 500m CPU / 256 MB RAM request |
| Performance | p50 1ms, p99 5ms per candle |
| Migration phase mapping | Phase P0 + P1 + P4 (5 more pairs) + P5 (cutover) from [`09-MIGRATION-ROADMAP.md`](../REFACTOR-ARCHITECTURE-RUST-GO/09-MIGRATION-ROADMAP.md) |

---

## 2. Planning Doc + Deployment Checklist

This is the **baked-in plan**. Future Phase 1 prompts re-derive this into formal ECC docs, but the substance is here. Treat each box as a gate.

### 2.1 Pre-flight (one-time, before any Phase 1 work)

- [ ] Confirm `new_main_crypto/` directory exists; if not, `mkdir -p`.
- [ ] Confirm Rust toolchain installed: `rustc --version` ≥ 1.84.
- [ ] Confirm `cargo`, `rustfmt`, `clippy` available.
- [ ] Confirm `buf` CLI installed (`buf --version`).
- [ ] Confirm `docker` + `docker compose` available for local dev stack.
- [ ] Confirm `psql` available for verifying Postgres locally.
- [ ] Read [`SHARED-CONVENTIONS.md`](SHARED-CONVENTIONS.md) end-to-end.
- [ ] Read [`../REFACTOR-ARCHITECTURE-RUST-GO/03-SYSTEM-A-RUST-DESIGN.md`](../REFACTOR-ARCHITECTURE-RUST-GO/03-SYSTEM-A-RUST-DESIGN.md) end-to-end.

### 2.2 Phase 1 — Planning & Documentation

Owner: human pastes the Phase 1 prompt; Claude executes.

- [ ] Create `docs/ECC/PROGRESS.md` with session 0 entry
- [ ] Create `docs/ECC/ARCHITECTURE.md` (repo-specific + mapping to global)
- [ ] Create `docs/ECC/DECISIONS.md` (empty ADR log with first ADR: "Rust over Go")
- [ ] Create `docs/ECC/LESSONS-LEARNED.md` (seed entries from L-034, L-117, L-119, L-120)
- [ ] Create `docs/ECC/TROUBLESHOOTING.md` (empty)
- [ ] Create `docs/ECC/SESSION-PLAN.md` (P0/P1/P4/P5 roadmap for this repo)
- [ ] Create `docs/ECC/PROMPTS.md` (session-start/end templates)
- [ ] Create `docs/deployment/REFACTOR-PLAN.md` (this section copied + expanded)
- [ ] Create `docs/deployment/E2E-FLOW.md` (data flow diagram for hloc-worker)
- [ ] Create `docs/deployment/PARITY-STRATEGY.md` (1e-9 tolerance, fixture lineage)
- [ ] Create `docs/deployment/phase-reports/TEMPLATE.md`
- [ ] First `git add` (no commit — user commits)
- [ ] Stage = "Phase 1 done. Ready for Phase 2."

### 2.3 Phase 2 — Project Setup

- [ ] Create `Cargo.toml` workspace root with member glob + shared dep versions
- [ ] Create `proto/` directory + `buf.yaml`, `buf.gen.yaml`
- [ ] Author all `.proto` files per [`07-DATA-CONTRACTS-SCHEMAS.md`](../REFACTOR-ARCHITECTURE-RUST-GO/07-DATA-CONTRACTS-SCHEMAS.md)
- [ ] Create `crates/oasus-proto/` with `build.rs` invoking `prost-build`
- [ ] Create `crates/oasus-common/` (Pair/CrossKind/CycleZone/DomainName enums)
- [ ] Create `crates/oasus-observability/` (metrics + tracing + health server)
- [ ] Create `crates/oasus-kafka/` (typed producer/consumer wrappers)
- [ ] Create `crates/oasus-pg/` (sqlx pool + idempotent upsert helpers)
- [ ] Create `crates/hloc-worker/` with module skeleton per architecture doc §1
- [ ] Create `CLAUDE.md` (repo-specific rules — workspace root variant)
- [ ] Create `.claude/agents/parity-reviewer.md`
- [ ] Create `.claude/agents/rust-fsm-reviewer.md`
- [ ] Create `.claude/agents/proto-schema-guardian.md` (only this repo owns proto/)
- [ ] Create `.claude/agents/ecc-doc-keeper.md`
- [ ] Create `.claude/skills/parity-harness/SKILL.md`
- [ ] Create `.claude/skills/fsm-port/SKILL.md`
- [ ] Create `.claude/skills/kafka-wiring/SKILL.md`
- [ ] Create `.claude/skills/ecc-checkpoint/SKILL.md`
- [ ] Create `.claude/skills/proto-evolution/SKILL.md`
- [ ] Create `.claude/commands/parity.md`
- [ ] Create `.claude/commands/checkpoint.md`
- [ ] Create `.claude/commands/end-session.md`
- [ ] Create `.claude/commands/phase-report.md`
- [ ] Create `.claude/commands/start-phase.md`
- [ ] Create `.claude/settings.json` (per shared conventions)
- [ ] Create `.claude/hooks/` scripts (4 hooks per shared conventions)
- [ ] Create `Dockerfile` (distroless cc base)
- [ ] Create `docker-compose.dev.yml` (workspace-root only — others reuse it)
- [ ] Create `.github/workflows/ci.yml`
- [ ] Create `.github/workflows/parity.yml`
- [ ] Create `.github/workflows/proto.yml`
- [ ] Create `.github/workflows/build-image.yml`
- [ ] Create `.env.example`
- [ ] Create `.gitignore`
- [ ] Create `tests/fixtures/` (symlinks to reference data)
- [ ] Create `README.md`
- [ ] Verify: `cargo build --workspace` succeeds
- [ ] Verify: `cargo test --workspace --no-run` succeeds
- [ ] Verify: `buf lint` passes
- [ ] First `/checkpoint` ⇒ PROGRESS.md updated
- [ ] Stage = "Phase 2 done. Workspace builds; ready for Phase 3."

### 2.4 Phase 3 — Refactor Execution (Phased)

Phase 3 has sub-phases mirroring the architecture's P1 roadmap.

#### P3.1 — Skeleton + Indicators (Week 1)

- [ ] `crates/hloc-worker/src/main.rs` — tokio runtime, JoinSet, shutdown
- [ ] `crates/hloc-worker/src/config.rs` — config-rs YAML + env overrides
- [ ] `crates/hloc-worker/src/indicators/ema.rs` + unit tests
- [ ] `crates/hloc-worker/src/indicators/macd.rs` + unit tests
- [ ] `crates/hloc-worker/src/indicators/secondary.rs` (PDH/PDL/MDH/MDL) + tests
- [ ] `crates/hloc-worker/src/indicators/sr_manager.rs` (asymmetric L-034!) + tests
- [ ] Parity gate: indicator parity ≥ 99.9% vs Python on 7-day fixture
- [ ] Phase report `docs/deployment/phase-reports/PHASE-P3.1-SESSION-N.md`

#### P3.2 — Cycle FSM + Tracker (Week 2)

- [ ] `crates/hloc-worker/src/cycle/state.rs` — `CycleStage`, `Formula`, `Route`, `CrossKind` enums
- [ ] `crates/hloc-worker/src/cycle/cross.rs` — `cross_pure()` pure function + tests
- [ ] `crates/hloc-worker/src/cycle/tandem.rs` + tests
- [ ] `crates/hloc-worker/src/cycle/status.rs` — C1→C6 transitions + tests
- [ ] `crates/hloc-worker/src/cycle/patterns/{sling,twin,f02,f03}.rs` + tests
- [ ] `crates/hloc-worker/src/cycle/routes/{magnetic,capacity}.rs` + tests
- [ ] `crates/hloc-worker/src/cycle/engine.rs` — exhaustive `match` orchestrator
- [ ] `crates/hloc-worker/src/tracker/{tracker,track,row_builder}.rs` + tests
- [ ] Parity gate: aeth cycle parity ≥ 99.9% (single pair only)
- [ ] Phase report

#### P3.3 — I/O + Sinks (Week 3)

- [ ] `crates/hloc-worker/src/wss/client.rs` (tokio-tungstenite + reconnect)
- [ ] `crates/hloc-worker/src/wss/decoders.rs` (Alpaca/Polygon/FX trait impls)
- [ ] `crates/hloc-worker/src/kafka/producer.rs` (rdkafka, idempotent)
- [ ] `crates/hloc-worker/src/observability/{metrics,tracing,health}.rs`
- [ ] `crates/hloc-worker/src/grpc/orchestrator_client.rs` (tonic — minimal client)
- [ ] Smoke test: feed 100 fixture candles → assert 100 messages on Redpanda topic
- [ ] Phase report

#### P3.4 — Parity & Containerization (Week 4)

- [ ] `crates/hloc-worker/tests/parity/snapshot_compare.rs` — full 7-day aeth parity
- [ ] Iterate fixes until ≥99.9% (most common: float ordering, datetime formatting, MR sentinel)
- [ ] `crates/hloc-worker/tests/integration/end_to_end.rs` (testcontainers + Redpanda)
- [ ] `crates/hloc-worker/tests/integration/latency.rs` (p99 < 5ms)
- [ ] Dockerfile multi-arch build verified
- [ ] Local helm chart `crates/hloc-worker/charts/hloc-worker/`
- [ ] Deploy to dev cluster, 24h soak with zero restarts, no lag
- [ ] Phase report

#### P3.5 — Roll-out for 5 Remaining Pairs (Weeks 5-6, optional in this repo's scope)

This step coincides with migration roadmap Phase P4. Same as P3.4 per pair.

- [ ] aeth ✓ (from P3.4)
- [ ] abtc
- [ ] fxeth
- [ ] fxbtc
- [ ] peth
- [ ] pbtc
- [ ] Phase report

#### P3.6 — Production Cutover Prep (Migration roadmap Phase P5)

- [ ] Staging cluster deploy
- [ ] Live dual-run vs Python `main_crypto` for 7 days
- [ ] Drift < 1% over 1-hour window
- [ ] Operator runbook complete (`docs/runbooks/`)
- [ ] Phase report + final ADR

### 2.5 Definition of Done (Entire Repo)

- [ ] All 6 pairs in dev cluster, zero restarts in 7 days
- [ ] Parity ≥ 99.9% per pair vs Python
- [ ] All ECC docs current (PROGRESS up-to-date, all lessons captured)
- [ ] All phase reports filed
- [ ] CI green on `main`
- [ ] Container images built, signed, pushed
- [ ] Helm chart published
- [ ] Production cutover plan reviewed and approved (separate gate by user)

---

## 3. Phase 1 Prompt — Planning & Documentation

**Copy everything between the fences below into a fresh Claude Code session opened at `/Users/nurdin/Documents/SERVER_OASUS/oasus_dev/new_main_crypto/`.**

````
You are starting work on the OASUS Rust refactor for the new_main_crypto/ repo (System A — HLOC processing, also Cargo workspace root). The workspace root status means you also own the proto/ schemas and shared oasus-* crates that the other two repos (new_main_aqsingle, new_aqset) will depend on.

REQUIRED READING (in this order, read in full):
1. /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/docs/new_deployment/00-MASTER-INDEX.md
2. /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/docs/new_deployment/SHARED-CONVENTIONS.md
3. /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/docs/new_deployment/C-NEW_MAIN_CRYPTO.md (sections 1 + 2)
4. /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/docs/REFACTOR-ARCHITECTURE-RUST-GO/02-TARGET-ARCHITECTURE.md
5. /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/docs/REFACTOR-ARCHITECTURE-RUST-GO/03-SYSTEM-A-RUST-DESIGN.md
6. /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/docs/REFACTOR-ARCHITECTURE-RUST-GO/07-DATA-CONTRACTS-SCHEMAS.md
7. /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/docs/REFACTOR-ARCHITECTURE-RUST-GO/09-MIGRATION-ROADMAP.md
8. /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/main_crypto/CLAUDE.md (Python repo's CLAUDE.md — for context)
9. /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/refactor_crypto/CLAUDE.md
10. /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/docs/ECC/LESSONS-LEARNED.md (for non-obvious discoveries to inherit)

YOUR JOB IN THIS SESSION (Phase 1 — Planning & Documentation):

Create the new_main_crypto/ directory if it doesn't exist, then populate ONLY the documentation tree. NO Rust code in this phase. NO Cargo.toml. NO source files.

Files to create (every one is required):

A. ECC layer — docs/ECC/
   1. PROGRESS.md — start with session 0 entry; format from main_crypto/CLAUDE.md ECC Session Protocol section.
   2. ARCHITECTURE.md — this repo's role (System A + workspace root). Mirror REFACTOR-ARCHITECTURE-RUST-GO/03 §1-4 structure but trimmed to what's relevant. Include component tree, hot-path diagram, state ownership table. Cite line numbers in main_crypto/ for every component you mention.
   3. DECISIONS.md — empty ADR log with first ADR: "ADR-001: Rust over Go" (decision, rationale, consequences, status: accepted; cite REFACTOR-ARCHITECTURE-RUST-GO/01).
   4. LESSONS-LEARNED.md — seed with these confirmed lessons from the Python refactor:
      - L-034: SRManager.getPercentage is ASYMMETRIC. Cite refactor_crypto/types_setup/managers/sr_manager.py:34. State the formula.
      - L-117 / L-119: TP-on-old-order fires BEFORE RMS close on combined rows. Cite SYSTEM-B-DATA-FLOW.md §2.
      - L-120: Reference CSVs start cold (warm-start hypothesis disproved). Cite SYSTEM-B-ARCHITECTURE.md §7.
      - Add cross-references where applicable, even though some belong to System B.
   5. TROUBLESHOOTING.md — empty file with header explaining append-only convention.
   6. SESSION-PLAN.md — copy section 2 of C-NEW_MAIN_CRYPTO.md (this file) into structured roadmap. Phases P3.1 through P3.6.
   7. PROMPTS.md — session-start prompt template + session-end /end-session command template + /checkpoint template. Templates should reference this repo's CLAUDE.md once Phase 2 creates it.

B. Deployment layer — docs/deployment/
   8. REFACTOR-PLAN.md — same as section 2 of C-NEW_MAIN_CRYPTO.md but treat as the authoritative checklist; every box becomes a markdown checkbox; group by phase; expand each item to one sentence of guidance.
   9. E2E-FLOW.md — text-art data flow diagram:
       External WSS feed → WssClient (tokio-tungstenite) → mpsc<Candle> → processor task (Indicators → SRManager → CycleEngine → TrackerProcessor → RowBuilder) → mpsc<ProcessedRow> → KafkaProducer → Redpanda topic processed.{pair}.
       Include the 3-task structure with channel bounds (1024 / 4096).
   10. PARITY-STRATEGY.md — describes how to measure parity for this repo:
       - Reference data location, lineage, regeneration command.
       - Tolerance: 1e-9 relative for f64; exact for strings/enums.
       - Per-field diff reporting; first-mismatch fail-fast.
       - Target: ≥99.9% field-level match per pair on 7-day backfill.
       - Reference CSVs are immutable; regenerate only at named checkpoints.
   11. phase-reports/TEMPLATE.md — full template with sections per main_crypto/.claude/rules/non-negotiables.md R9 (Executive Summary, Files Changed, Logic Refactored Before/After, Testing Report, Bugs Found and Fixed, Non-Obvious Discoveries, Known Issues/Deferred, Next Phase Preview, Checklist Verification).
   12. phase-reports/.gitkeep

CONSTRAINTS:
- Use absolute file paths in all `cat`/`mkdir`/`Write` calls (since this is a fresh repo).
- Cross-link with relative paths inside the new_main_crypto/ tree.
- Cross-link to the architecture docs and to existing main_crypto/, refactor_crypto/ files via absolute paths.
- All cross-references MUST use the [filename.md](path) markdown link syntax (this is a VSCode workspace).
- For each lesson in LESSONS-LEARNED.md, include a precise file:line citation.
- DO NOT add commentary, hedging, or "we should consider..." — write declarative spec text.
- DO NOT create any other files. No CLAUDE.md, no .claude/, no Cargo.toml. That's Phase 2.
- DO NOT git commit. Stage with `git add docs/` only.

OUTPUT PROCESS:
1. Begin with a 1-line text update: "Reading required docs."
2. Read all 10 required docs (Read tool, parallel where possible).
3. State (1 sentence): "Beginning ECC + deployment scaffolding."
4. Create files in declared order. After each file, no commentary. After all created, run:
   - `find docs -type f | sort` to verify.
   - `wc -l docs/**/*.md` for line counts.
5. End with a 5-line summary:
   - Files created (count + list path).
   - Total lines written.
   - First commit-style summary to copy into PR description.
   - "Phase 1 complete. Next: copy Phase 2 prompt from C-NEW_MAIN_CRYPTO.md §4."
6. Then update docs/ECC/PROGRESS.md session 0 entry to record this work, with date 2026-05-23.

DEFINITION OF DONE:
- 12 files created (10 .md + .gitkeep + populated phase-reports dir).
- All cross-references resolve (no broken relative links).
- `git status` shows only untracked docs/ tree.

If anything blocks you, stop and write a 5-line BLOCKED report in docs/ECC/TROUBLESHOOTING.md with: what blocked you, what you tried, what the next session needs.
````

---

## 4. Phase 2 Prompt — Project Setup (CLAUDE.md, skills, agents, Cargo workspace, proto, CI)

**Copy everything between the fences below into a fresh Claude Code session opened at `/Users/nurdin/Documents/SERVER_OASUS/oasus_dev/new_main_crypto/` AFTER Phase 1 is done.**

````
You are continuing work on the OASUS Rust refactor for new_main_crypto/ — System A (HLOC) AND the Cargo workspace root.

PREREQUISITE: Phase 1 must be complete. Verify before doing anything:
- `find docs/ECC -type f | wc -l` ⇒ should be 7
- `find docs/deployment -type f | wc -l` ⇒ should be ≥ 4
- If not, stop and ask the user to run Phase 1 first.

REQUIRED READING (in order, in full):
1. /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/docs/new_deployment/SHARED-CONVENTIONS.md (full)
2. /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/docs/new_deployment/C-NEW_MAIN_CRYPTO.md (this file, sections 1+2)
3. /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/docs/REFACTOR-ARCHITECTURE-RUST-GO/03-SYSTEM-A-RUST-DESIGN.md (full)
4. /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/docs/REFACTOR-ARCHITECTURE-RUST-GO/07-DATA-CONTRACTS-SCHEMAS.md (sections 1-7)
5. /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/docs/REFACTOR-ARCHITECTURE-RUST-GO/08-DEPLOYMENT-TOPOLOGY.md (sections 1-6)
6. ./docs/ECC/ARCHITECTURE.md (the one Phase 1 created — your source of truth for this repo)

YOUR JOB IN THIS SESSION (Phase 2 — Project Setup):

Create the full workspace skeleton, .claude/ configuration, and CI scaffolding. NO BUSINESS LOGIC YET. Just enough that `cargo build --workspace` succeeds and `cargo test --workspace --no-run` succeeds. All function bodies are `todo!()` or `unimplemented!()` placeholders; structure must be complete.

Files to create:

A. Workspace root
   1. Cargo.toml (workspace) — members glob covering all crates/oasus-* and crates/hloc-worker. Workspace dependency versions for: tokio, serde, prost, tonic, sqlx, rdkafka, redis, rocksdb, chrono, chrono-tz, tracing, opentelemetry, prometheus, axum, anyhow, thiserror. Resolver = "2". Edition default 2021.
   2. rust-toolchain.toml — channel = "1.84", components = ["rustfmt", "clippy"].
   3. .gitignore — Rust standard + target/ + .env + dist/ + *.log
   4. .env.example — per SHARED-CONVENTIONS §15 (HLOC variant — PAIR=aeth, WSS_API_KEY).
   5. .cargo/config.toml — fast linker (mold/lld) hints; not required if not installed.

B. Proto repo
   6. proto/buf.yaml
   7. proto/buf.gen.yaml — generates Rust prost types into crates/oasus-proto/src/generated/
   8. proto/oasus/common/v1/pair.proto
   9. proto/oasus/common/v1/cross.proto
   10. proto/oasus/common/v1/zone.proto
   11. proto/oasus/common/v1/route.proto
   12. proto/oasus/processed/v1/processed_row.proto
   13. proto/oasus/aqsingle/v1/aq_single_row.proto
   14. proto/oasus/setstory/v1/set_story_row.proto
   15. proto/oasus/dlq/v1/dead_letter.proto
   16. proto/oasus/orchestrator/v1/orchestrator.proto
   Each proto file must match the schemas in docs/REFACTOR-ARCHITECTURE-RUST-GO/07-DATA-CONTRACTS-SCHEMAS.md exactly (field numbers, types, optionality).

C. Shared crates (skeletons — code stubs that compile)
   17. crates/oasus-proto/Cargo.toml + build.rs + src/lib.rs
       - build.rs invokes prost-build with proto/ as include dir.
       - lib.rs re-exports generated modules: pub mod common; pub mod processed; ...
   18. crates/oasus-common/Cargo.toml + src/lib.rs + src/{pair,cross,zone,domain,sr_levels,time}.rs
       - Pair: enum + as_str() + parse() + all 6 variants
       - CrossKind: enum + as_str() + raw_value()
       - CycleZone, DomainName, RouteType: enums
       - SR_LEVELS_ETH (96 levels) and SR_LEVELS_BTC (30 levels) as &'static [f64]. Hardcode from main_crypto/datastatic/{currency}_sr.json (read those files first).
       - time::{format_iso_ny, parse_iso, NY_TZ}
   19. crates/oasus-observability/Cargo.toml + src/{lib,metrics,tracing,health}.rs
       - init_metrics(prefix: &str) -> Registry
       - init_tracing(service_name: &str) — OTLP exporter init
       - serve_health(addr: SocketAddr, registry: Registry) — axum /healthz, /readyz, /metrics
   20. crates/oasus-kafka/Cargo.toml + src/{lib,producer,consumer,config}.rs
       - ProducerBuilder<M: prost::Message + Default> with idempotence enforced
       - ConsumerStream<M: prost::Message + Default> with manual commit
       - All hot-path-related rdkafka config defaulted per docs/06-INTEGRATION-TOPOLOGY.md §2.3
   21. crates/oasus-pg/Cargo.toml + src/{lib,pool,migrations}.rs
       - pool() -> PgPool via sqlx PgPoolOptions
       - migrations are sqlx::migrate!("./migrations") — but no migrations in this repo (only the binary crate writes to Postgres; hloc-worker writes to optional hloc_processed only).

D. Binary crate — crates/hloc-worker/
   22. Cargo.toml — workspace deps + bin = "hloc-worker"
   23. src/main.rs — tokio::main, JoinSet, signal handling, calls into modules below
   24. src/config.rs — Config struct loaded via config-rs (YAML + env)
   25. src/wss/{mod,client,reconnect,decoders}.rs — all stubs with `pub async fn run(&self) -> anyhow::Result<()> { todo!() }`
   26. src/indicators/{mod,ema,macd,secondary,sr_manager}.rs — pub structs with `update()` methods stubbed
   27. src/cycle/{mod,engine,state,cross,tandem,status}.rs and src/cycle/patterns/{sling,twin,f02,f03}.rs and src/cycle/routes/{magnetic,capacity}.rs — enums fully defined per architecture doc §3; methods stubbed
   28. src/tracker/{mod,tracker,track,row_builder}.rs — stubs
   29. src/kafka/{mod,producer}.rs — uses oasus-kafka
   30. src/observability/{mod,metrics,tracing,health}.rs — uses oasus-observability
   31. src/grpc/orchestrator_client.rs — tonic-generated client stub call
   32. tests/parity/mod.rs — empty integration test scaffold
   33. tests/integration/end_to_end.rs — empty test scaffold
   34. config/local-aeth.yaml — example config (per architecture doc §14)

E. CLAUDE.md and .claude/
   35. CLAUDE.md — full repo-specific Claude Code instructions. Sections required:
       - Project description (1 paragraph)
       - Mapping to architecture (this is System A + workspace root)
       - Stack (Rust, tokio, rdkafka, prost, sqlx, tracing)
       - Non-negotiable rules — list of 10 from SHARED-CONVENTIONS §5
       - Common commands (cargo build/test/run, /parity, /checkpoint, /end-session)
       - File map (workspace structure)
       - ECC session protocol (refer to docs/ECC/)
       - Key domain concepts (HLOC, MACD, SR, C1-C6, MR, MC_id, cross encoding)
       - Current status (refer to docs/ECC/PROGRESS.md)
   36. .claude/settings.json — per SHARED-CONVENTIONS §6 (full content)
   37. .claude/settings.local.json — empty {} (will be machine-specific later)
   38. .claude/hooks/inject-ecc-status.sh — per SHARED-CONVENTIONS §7
   39. .claude/hooks/pre-bash-safety.sh — refuse rm -rf, push, .env reads
   40. .claude/hooks/pre-edit-protect-paths.sh — refuse to write into main_crypto/ or reference_main_crypto/
   41. .claude/hooks/post-edit-rust-format.sh — rustfmt on .rs writes
   42. .claude/hooks/stop-remind-progress.sh — log reminder to update PROGRESS.md
   43. .claude/agents/parity-reviewer.md — per SHARED-CONVENTIONS §9
   44. .claude/agents/rust-fsm-reviewer.md — reviews enum exhaustiveness, no string state comparisons, no String comparisons for cycle/zone/domain
   45. .claude/agents/proto-schema-guardian.md — invoked on any proto/ change; runs `buf breaking` + reviews FieldNumber gaps
   46. .claude/agents/ecc-doc-keeper.md — per SHARED-CONVENTIONS §9
   47. .claude/skills/parity-harness/SKILL.md — per SHARED-CONVENTIONS §8
   48. .claude/skills/fsm-port/SKILL.md — per SHARED-CONVENTIONS §8
   49. .claude/skills/kafka-wiring/SKILL.md — patterns for ProducerBuilder, ConsumerStream, header-based trace context propagation
   50. .claude/skills/ecc-checkpoint/SKILL.md — concrete steps for /checkpoint and /end-session
   51. .claude/skills/proto-evolution/SKILL.md — when adding fields, deprecating, breaking-vs-non-breaking checklist
   52. .claude/commands/parity.md — `/parity` slash command: runs `cargo test --release --test parity -- --nocapture`; reports first mismatch
   53. .claude/commands/checkpoint.md — `/checkpoint` slash: append session entry to docs/ECC/PROGRESS.md
   54. .claude/commands/end-session.md — `/end-session` slash: final PROGRESS.md entry + generate next-session prompt
   55. .claude/commands/phase-report.md — `/phase-report` slash: copies docs/deployment/phase-reports/TEMPLATE.md to a new dated file
   56. .claude/commands/start-phase.md — `/start-phase <N>` slash: updates SESSION-PLAN.md, opens phase-report template

F. CI/CD
   57. .github/workflows/ci.yml — fmt, clippy, test (cargo test --workspace), cargo deny check
   58. .github/workflows/parity.yml — runs cargo test --release --test parity
   59. .github/workflows/proto.yml — runs buf lint / format / breaking
   60. .github/workflows/build-image.yml — on main, build multi-arch, push to ghcr.io, cosign sign

G. Container + dev stack
   61. Dockerfile — multi-stage rust:1.84-bookworm builder + distroless cc-debian12 runtime
   62. docker-compose.dev.yml — Redpanda (KRaft), Postgres+Timescale, Redis, Prometheus, Grafana, Tempo, Loki (all minimal)
   63. docker/init-db.sql — DDL for hloc_processed table (per docs/REFACTOR-ARCHITECTURE-RUST-GO/07 §8.1)
   64. docker/prometheus.yml — scrape job for hloc-worker:8080/metrics

H. Helm chart
   65. crates/hloc-worker/charts/hloc-worker/Chart.yaml
   66. crates/hloc-worker/charts/hloc-worker/values.yaml — image, env, resources, livenessProbe, readinessProbe; defaults per docs/REFACTOR-ARCHITECTURE-RUST-GO/08 §3.2
   67. crates/hloc-worker/charts/hloc-worker/templates/deployment.yaml — verbatim from docs/08 §3.2
   68. crates/hloc-worker/charts/hloc-worker/templates/configmap.yaml
   69. crates/hloc-worker/charts/hloc-worker/templates/secret.yaml (template; values come from K8s Secret)

I. Tests / fixtures
   70. tests/fixtures/README.md — what's here, lineage of each fixture, regen command
   71. tests/fixtures/hloc/.gitkeep + symlink `tests/fixtures/hloc → ../../main_crypto/datastatic/` (run `ln -s` after creating dir)

J. README
   72. README.md — short top-level: what is hloc-worker, quick-start (docker compose up, cargo run -p hloc-worker), where to find docs, link to docs/ECC/PROGRESS.md and CLAUDE.md.

VERIFICATION (must run end-of-session):
- `cargo build --workspace` succeeds
- `cargo test --workspace --no-run` succeeds
- `cargo clippy --workspace --all-targets -- -D warnings` passes (or note any expected warnings explicitly)
- `buf lint` passes
- `find . -name 'Cargo.toml' | wc -l` ≥ 6
- `find .claude -type f | wc -l` ≥ 22

CONSTRAINTS:
- All function bodies are `todo!("phase P3.x")` or `unimplemented!()` with a phase comment.
- Enums in src/cycle/state.rs and oasus-common are FULLY DEFINED (no stubs) — the architecture relies on them being compile-time correct.
- proto/*.proto files are FULLY POPULATED.
- Use workspace inheritance for dependency versions (`feature = true` syntax).
- Cite the source architecture doc section in every CLAUDE.md and SKILL.md.
- Do NOT auto-commit. Stage with `git add` only at the end.
- Maintain immutability discipline: every file you write should be self-consistent.

PROCESS:
1. State: "Verifying Phase 1 completion."
2. Run the verification checks. If Phase 1 not done, stop.
3. State: "Beginning Phase 2 setup."
4. Use TodoWrite to track the 72-item checklist (group by section A-J).
5. Create files in declared order. Cargo.toml first, then proto/, then crates/oasus-*, then crates/hloc-worker, then .claude/, then CI/CD/Docker/Helm.
6. After each major section (A, B, C, D, E, F, G, H, I, J), update TodoWrite.
7. After all files created, run the 6 verification commands. Fix any failures.
8. Append to docs/ECC/PROGRESS.md a new session entry: files created count, total lines, verification status, next phase.
9. Update docs/ECC/SESSION-PLAN.md to mark "Phase 2 complete; Phase 3.1 = next."
10. End with: "Phase 2 complete. Workspace builds. All scaffolding in place. Next: copy Phase 3 prompt from C-NEW_MAIN_CRYPTO.md §5."

DEFINITION OF DONE:
- 72 files created (give or take .gitkeeps).
- `cargo build --workspace` exits 0.
- `cargo clippy --workspace --all-targets` exits 0.
- `buf lint` exits 0.
- ECC PROGRESS.md updated.
- `git status` shows clean structure, all untracked.
````

---

## 5. Phase 3 Prompt — Refactor Execution (Gold-standard, phased)

**Copy everything between the fences below into a fresh Claude Code session opened at `/Users/nurdin/Documents/SERVER_OASUS/oasus_dev/new_main_crypto/` AFTER Phase 2 is done.**

This prompt is **long-running** — it spans 4-6 weeks. Use `/checkpoint` between sub-phases. The prompt is structured so you can re-enter it at any sub-phase.

````
You are executing the Rust refactor of System A (HLOC processing) in /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/new_main_crypto/. The Cargo workspace and all scaffolding from Phase 2 exists; now you implement business logic and reach parity.

PREREQUISITES (verify before starting):
- Phase 1 + Phase 2 done.
- `cargo build --workspace` exits 0.
- Reference data exists at /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/main_crypto/datastatic/ (output_ohlc_*.npy, output_bidask_*.npy).
- Reference parity output (CSV) exists for at least the `aeth` pair under /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/refactor_crypto/tests/harness/ outputs. If missing, run main_crypto/tests/harness/main_crypto_runner.py for aeth first.

REQUIRED READING:
1. ./CLAUDE.md (this repo's rules)
2. ./docs/ECC/PROGRESS.md (where you are)
3. ./docs/ECC/SESSION-PLAN.md (what's next)
4. ./docs/deployment/REFACTOR-PLAN.md (the checklist)
5. ./docs/deployment/PARITY-STRATEGY.md (how parity is measured)
6. /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/docs/REFACTOR-ARCHITECTURE-RUST-GO/03-SYSTEM-A-RUST-DESIGN.md (architecture reference)
7. /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/main_crypto/cycles/__init__.py (source spec, lines 46-167 = perMinute, 130 = cross, 1900-2200 = status FSM)
8. /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/main_crypto/indicators/base_indicator.py (EMA/MACD source spec)
9. /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/refactor_crypto/cycles/processors/row_builder.py (the canonical row-emission port — match field-for-field)
10. /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/refactor_crypto/types_setup/managers/sr_manager.py (L-034 asymmetric formula)

YOUR JOB (Phase 3 — Refactor Execution):

Execute the sub-phases below in order. Each sub-phase has a parity gate; do not advance until it passes.

OVERALL PROCESS:
1. Read ./docs/ECC/PROGRESS.md to determine the next sub-phase.
2. Use TodoWrite with one item per checklist row in that sub-phase.
3. After each file completed, run `cargo build` + `cargo test --no-run` to catch type errors.
4. At sub-phase end:
   a. Run the parity gate (see below).
   b. If gate passes, run /phase-report to generate docs/deployment/phase-reports/PHASE-P3.x-SESSION-N.md.
   c. Run /checkpoint to update docs/ECC/PROGRESS.md.
   d. Stop and report to user.
5. If gate fails: do NOT advance. Log diff details to docs/ECC/TROUBLESHOOTING.md. Fix. Re-run.

============================================================
SUB-PHASE P3.1 — Skeleton + Indicators (target: 1 week)
============================================================

GOAL: Indicator math produces bit-for-bit (within 1e-9) the same values as main_crypto.

TASKS (use TodoWrite):
1. Implement crates/hloc-worker/src/indicators/ema.rs — EmaState with period, smoothing, value. update(price: f64) -> f64.
2. Unit test EMA against fixed inputs (1, 2, 3, 4, 5, ...) for periods 12 and 26 — compare with hand-computed values.
3. Implement crates/hloc-worker/src/indicators/macd.rs — combines two EmaState (12, 26) + signal EmaState (9).
4. Implement crates/hloc-worker/src/indicators/secondary.rs — PDH/PDL/MDH/MDL per main_crypto/indicators/secondary_indicators.py.
5. Implement crates/hloc-worker/src/indicators/sr_manager.rs:
   - breach(open, close) — update mainSR/nextR/nextS
   - get_percentage(pct, next_s) — CRITICAL: ASYMMETRIC per L-034
   - Cite L-034 in a `//` comment with link to LESSONS-LEARNED.md
6. Write crates/hloc-worker/tests/indicators_parity.rs:
   - Load aeth march OHLC (.npy → Vec<Candle> via numpy-readers or hand-parsed)
   - Run Rust indicator stack
   - Compare against reference (a small CSV checked into tests/fixtures/indicators_parity_aeth.csv — generate ONCE from main_crypto, then commit).
   - Field-by-field diff with 1e-9 tolerance.

PARITY GATE:
- `cargo test --release --test indicators_parity` passes.
- For first 100 candles of aeth march data: macd, signal, mainSR, nextR, nextS, pdh, pdl, mdh, mdl all match within 1e-9.

IF BLOCKED ON .npy parsing in Rust:
- Use the `npyz` crate (≈ "load numpy arrays from Rust"). Worst case, write a quick Python script that emits Parquet, then load that.
- Document the choice in docs/ECC/DECISIONS.md as a new ADR.

ON COMPLETION:
- Run /phase-report (uses TEMPLATE.md).
- Run /checkpoint.
- Report to user: parity score, files added, lines added.

============================================================
SUB-PHASE P3.2 — Cycle FSM + Tracker (target: 2 weeks)
============================================================

GOAL: aeth 7-day backfill cycle parity ≥99.9% vs Python reference.

TASKS:
1. Confirm enums in crates/oasus-common/src/{cross,zone,domain}.rs are complete and match proto enums and Python verbatim:
   - CrossKind variants ↔ Python -0.1/-1/0.1/1 raw values ↔ "+1stC"/"-1stC"/"-2ndC"/"+2ndC" strings
   - All transitions tested by parity test.
2. Implement crates/hloc-worker/src/cycle/cross.rs — cross_pure(last_point, point, &mut last_cross) → Option<CrossKind>. Pure function, no globals.
3. Implement crates/hloc-worker/src/cycle/state.rs — CycleStage enum FULLY (Idle, C1, C2, C3, C4, C5, C6 with all payload fields per docs/REFACTOR/03 §3).
4. Implement crates/hloc-worker/src/cycle/tandem.rs — tandem cycle adjustment (subCross/addCross on tracker).
5. Implement crates/hloc-worker/src/cycle/status.rs — C1→C6 transition logic per main_crypto/cycles/__init__.py lines ~1900-2200. State all assumptions in code comments with line refs.
6. Implement crates/hloc-worker/src/cycle/patterns/{sling,twin,f02,f03}.rs — each is a predicate fn (cross, point, state, sr) -> bool. Mirror refactor_crypto/cycles/validators/.
7. Implement crates/hloc-worker/src/cycle/routes/{magnetic,capacity}.rs — `pub fn mr_field_value(mr_num: Option<u8>) -> Option<String>` exactly matching refactor_crypto/cycles/strategies/route_engine.py.
8. Implement crates/hloc-worker/src/tracker/{track,tracker,row_builder}.rs:
   - Track: id (String), data (HashMap or struct), is_done()
   - Tracker: Vec<Track>, add_cross_to_all, snapshot
   - RowBuilder: tableinfo(), tableinfo_hc(), hc_latest() — port of refactor_crypto/cycles/processors/row_builder.py field-for-field
9. Implement crates/hloc-worker/src/cycle/engine.rs:
   - struct CycleEngine { stage, status, tracker, ... }
   - process(candle, state) -> CycleResult
   - All transitions via exhaustive match.
10. Write crates/hloc-worker/tests/parity/cycle_parity.rs:
   - Load aeth march OHLC fixture
   - Drive engine candle-by-candle
   - Compare emitted rows vs reference CSV (generate from refactor_crypto run if not present)
   - Field-by-field with 1e-9 tolerance for floats, exact for strings/enums.

PARITY GATE:
- `cargo test --release --test cycle_parity -- aeth` passes with ≥99.9% match.
- First mismatch report shows row index and field; investigate before advancing.

NUMERICAL FOOTGUNS (anticipate):
- EMA ordering — match Python accumulation exactly.
- `chrono` formatting — use "%Y-%m-%d %H:%M:%S" (NY tz).
- MR sentinel: `n + 1 == 4` → "END" else `n + 1`.
- mc_id: track_id.split('-').next().
- cross_str: match Python's `_cross_str()` exactly via CrossKind::as_str().

ON COMPLETION: /phase-report, /checkpoint, report.

============================================================
SUB-PHASE P3.3 — I/O + Sinks (target: 1 week)
============================================================

GOAL: End-to-end flow: WSS → engine → Kafka topic with running smoke test.

TASKS:
1. Implement crates/hloc-worker/src/wss/decoders.rs — trait CandleDecoder + Alpaca impl (decode JSON to Candle). Future: Polygon + FX broker impls.
2. Implement crates/hloc-worker/src/wss/client.rs — tokio-tungstenite, connect, subscribe, decode, send to mpsc. Reconnect with exponential backoff (1s → 30s).
3. Implement crates/hloc-worker/src/kafka/producer.rs — wraps oasus-kafka::ProducerBuilder; sends ProcessedRow to processed.{pair} keyed by pair.
4. Implement crates/hloc-worker/src/observability/metrics.rs — register prometheus counters per architecture doc §11.
5. Implement crates/hloc-worker/src/observability/tracing.rs — opentelemetry OTLP exporter init.
6. Implement crates/hloc-worker/src/observability/health.rs — axum /healthz, /readyz, /metrics on :8080.
7. Implement crates/hloc-worker/src/grpc/orchestrator_client.rs — minimal tonic client; calls Register on startup.
8. Implement crates/hloc-worker/src/main.rs — full assembly:
   - tokio::main
   - load config
   - init observability
   - spawn wss task, processor task, kafka task, health task
   - JoinSet shutdown on SIGINT
9. Write crates/hloc-worker/tests/integration/smoke.rs — testcontainers-rs Redpanda + fake WSS → assert 100 messages on topic.

GATES:
- `cargo run -p hloc-worker -- --config config/local-aeth.yaml` runs locally against docker-compose stack.
- `cargo test --release --test smoke` passes.
- Metrics visible at http://localhost:8080/metrics.

ON COMPLETION: /phase-report, /checkpoint.

============================================================
SUB-PHASE P3.4 — Full Parity + Containerization (target: 1 week)
============================================================

GOAL: aeth 7-day backfill parity ≥99.9%; image built and signed.

TASKS:
1. Reconcile any remaining parity gaps from P3.2. Common iterations:
   - bidask merge (P2 deferred): merge bidask data into Candle at WSS decoder time.
   - HC (hardcode) processing: Phase 8 of legacy refactor — DEFER if not needed for aeth parity.
   - Track lifecycle on Done events — `Track::is_done()` must mirror main_crypto behavior exactly.
2. Run full 7-day aeth parity: `cargo test --release --test parity -- aeth --full`.
3. Lock fixture: commit reference_csv_aeth_7day.csv to tests/fixtures/ with regen command in README.md.
4. Multi-arch Docker build: `docker buildx build --platform linux/amd64,linux/arm64 -t local/hloc-worker .` succeeds.
5. Helm chart values verified against architecture doc §8 §3.2.
6. Deploy to dev cluster (if accessible): `helm install hloc-aeth crates/hloc-worker/charts/hloc-worker -f values-aeth.yaml`.
7. 24h soak: zero unplanned restarts; Kafka consumer lag stable.

GATES:
- aeth parity ≥99.9% on 7-day fixture.
- Image builds + signs.
- 24h soak passes (or 4h locally if no dev cluster).

ON COMPLETION: /phase-report, /checkpoint, final ADR if any deviations from Python remain.

============================================================
SUB-PHASE P3.5 — Roll-Out for 5 Remaining Pairs (target: 1-2 weeks)
============================================================

For each pair in order: abtc, fxeth, fxbtc, peth, pbtc:
- Generate reference CSV from main_crypto runner.
- Run parity test against the pair.
- Fix pair-specific issues (different decoder for polygon vs alpaca vs FX).
- Phase report after each.

GATES (per pair):
- Parity ≥99.9%.
- 4h soak.

============================================================
SUB-PHASE P3.6 — Production Cutover Prep
============================================================

This is overlap with migration roadmap Phase P5. Out of pure code scope; coordinate with operator/user. Tasks:
- Staging cluster deploy
- Live dual-run for 7 days
- Operator runbook complete in docs/runbooks/
- Phase report + final session summary

============================================================
GENERAL RULES THROUGHOUT PHASE 3
============================================================

- NEVER modify /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/main_crypto/ or /reference_main_crypto/. They are READ-ONLY.
- NEVER write code without a test that pins behavior first (TDD).
- ALWAYS cite Python line numbers in your `// PORT-OF: ...` comments when porting.
- ALWAYS run `cargo build` + `cargo clippy` after each file.
- ALWAYS update docs/ECC/PROGRESS.md at each /checkpoint.
- NEVER use string comparisons for cycle/zone/domain state — use enums.
- NEVER use `unwrap()` in non-test code — use `?` with `anyhow::Result` or `thiserror`.
- NEVER spawn a blocking task on the I/O runtime — use `tokio::task::spawn_blocking` if needed.
- ALWAYS bound channels (default 1024 for ingress, 4096 for egress).
- ALWAYS commit (via git add — NEVER `git commit`) at the end of each /checkpoint. The user commits.

============================================================
DEFINITION OF DONE FOR PHASE 3 ENTIRE
============================================================

- All 6 pair binaries in dev cluster running 7 days zero restarts.
- All 6 pair parity ≥99.9%.
- All phase reports filed under docs/deployment/phase-reports/.
- CI green on main.
- Multi-arch images signed and pushed.
- Helm chart published.
- Production cutover plan reviewed (separate gate).
- Final session entry in docs/ECC/PROGRESS.md marks "System A complete; production-ready."

START NOW. Read PROGRESS.md, determine sub-phase, execute.
````

---

## 6. Cross-Reference Quick Index

| What you need | Where |
|---------------|-------|
| Architecture for System A | [`../REFACTOR-ARCHITECTURE-RUST-GO/03-SYSTEM-A-RUST-DESIGN.md`](../REFACTOR-ARCHITECTURE-RUST-GO/03-SYSTEM-A-RUST-DESIGN.md) |
| Wire schemas | [`../REFACTOR-ARCHITECTURE-RUST-GO/07-DATA-CONTRACTS-SCHEMAS.md`](../REFACTOR-ARCHITECTURE-RUST-GO/07-DATA-CONTRACTS-SCHEMAS.md) |
| Migration phases | [`../REFACTOR-ARCHITECTURE-RUST-GO/09-MIGRATION-ROADMAP.md`](../REFACTOR-ARCHITECTURE-RUST-GO/09-MIGRATION-ROADMAP.md) |
| Performance budgets | [`../REFACTOR-ARCHITECTURE-RUST-GO/10-PERFORMANCE-BUDGETS.md`](../REFACTOR-ARCHITECTURE-RUST-GO/10-PERFORMANCE-BUDGETS.md) |
| Risks | [`../REFACTOR-ARCHITECTURE-RUST-GO/11-RISKS-AND-MITIGATIONS.md`](../REFACTOR-ARCHITECTURE-RUST-GO/11-RISKS-AND-MITIGATIONS.md) |
| Python spec (DO NOT MODIFY) | `/Users/nurdin/Documents/SERVER_OASUS/oasus_dev/main_crypto/` |
| Reference port (for shape, not behavior) | `/Users/nurdin/Documents/SERVER_OASUS/oasus_dev/refactor_crypto/` |
| Reference parity data | `/Users/nurdin/Documents/SERVER_OASUS/oasus_dev/main_crypto/datastatic/` |

---

*End of master prompt for `new_main_crypto/`.*
*Sibling files: [`A-NEW_AQSET.md`](A-NEW_AQSET.md), [`B-NEW_MAIN_AQSINGLE.md`](B-NEW_MAIN_AQSINGLE.md).*
