# Shared Conventions — All Three Rust Refactor Repos

> HISTORICAL / SUPERSEDED (2026-11-12): written for the old Mac oasus_dev layout; current entry points: docs/workspace/START-HERE.md and prompt/NEXT-SESSION-MASTER-PROMPT.md

**Read this BEFORE opening any system-specific master prompt.** Conventions here apply to all three repos; system-specific prompts assume you know these.

---

## 1. Workspace Topology

The three repos sit under `oasus_dev/` and share common code via a Cargo workspace. **Workspace root lives in `new_main_crypto/`** (the upstream producer, most stable boundary). The other two are siblings that participate in the workspace via path dependencies.

```
oasus_dev/
├── new_main_crypto/         ← Cargo workspace ROOT (root Cargo.toml here)
│   ├── Cargo.toml           ← [workspace] members = ["crates/*", "../new_main_aqsingle/...", "../new_aqset/..."]
│   ├── crates/
│   │   ├── hloc-worker/                      ← System A binary
│   │   ├── oasus-proto/                      ← generated protobuf types (shared)
│   │   ├── oasus-observability/              ← prometheus + tracing + health (shared)
│   │   ├── oasus-kafka/                      ← typed producer/consumer (shared)
│   │   ├── oasus-pg/                         ← sqlx pool + common queries (shared)
│   │   └── oasus-common/                     ← shared types: Pair, CrossKind, time helpers
│   ├── proto/                                ← .proto source of truth (shared by all repos)
│   ├── .claude/                              ← Claude Code config
│   ├── CLAUDE.md
│   └── docs/
├── new_main_aqsingle/       ← workspace member
│   ├── Cargo.toml           ← [package] only; references workspace via .. or workspace = true
│   ├── crates/
│   │   └── aq-single/                        ← System B binary
│   ├── .claude/
│   ├── CLAUDE.md
│   └── docs/
└── new_aqset/               ← workspace member
    ├── Cargo.toml
    ├── crates/
    │   └── set-aggregator/                   ← System C binary
    ├── .claude/
    ├── CLAUDE.md
    └── docs/
```

**Why `new_main_crypto/` as workspace root:**
- It owns the `proto/` schemas (the most stable interface).
- Hosts all five shared `crates/oasus-*/` libraries.
- The other two repos consume these via workspace path deps; one source-of-truth for shared types.

**Alternative considered:** monorepo under a single `oasus-rs/` directory. Rejected because the user explicitly wants three separate target directories. The workspace dance achieves the same shared-code benefit without merging the repos.

---

## 2. Shared Crates (Live in `new_main_crypto/crates/`)

All three binaries depend on these. Created in Phase 2 of `C-NEW_MAIN_CRYPTO.md`.

| Crate | Purpose | Used by |
|-------|---------|---------|
| `oasus-proto` | Generated Rust types from `proto/*.proto` (prost) | A, B, C |
| `oasus-common` | `Pair`, `CrossKind`, `CycleZone`, `DomainName` enums; time helpers; `&'static SR_LEVELS_*` | A, B, C |
| `oasus-observability` | `init_metrics()`, `init_tracing()`, `serve_health()` — one call per binary | A, B, C |
| `oasus-kafka` | Typed `ProducerBuilder<T: Message>` and `ConsumerStream<T: Message>`; enforces `idempotence=true` | A, B, C |
| `oasus-pg` | sqlx pool with PgPoolOptions defaults; common queries (idempotent upserts) | A, B, C |

These crates **must not** know about specific business logic. They are infrastructure.

---

## 3. Protobuf Repo (`new_main_crypto/proto/`)

Single source of truth for wire schemas. Generated to Rust via `prost-build` in `crates/oasus-proto/build.rs`.

```
proto/
├── buf.yaml
├── buf.gen.yaml
└── oasus/
    ├── common/v1/{pair,cross,zone,route}.proto
    ├── processed/v1/processed_row.proto              ← A → B
    ├── aqsingle/v1/aq_single_row.proto               ← B → C
    ├── setstory/v1/set_story_row.proto               ← C → DB
    ├── dlq/v1/dead_letter.proto
    └── orchestrator/v1/orchestrator.proto            ← gRPC service
```

CI gate: `buf lint` + `buf format --diff --exit-code` + `buf breaking --against '.git#branch=main'`.

Full schemas: [`docs/REFACTOR-ARCHITECTURE-RUST-GO/07-DATA-CONTRACTS-SCHEMAS.md`](../REFACTOR-ARCHITECTURE-RUST-GO/07-DATA-CONTRACTS-SCHEMAS.md).

---

## 4. ECC Document Structure (Per Repo)

Every repo follows the same ECC layout. Created in Phase 1.

```
{repo}/docs/
├── ECC/
│   ├── PROGRESS.md              ← session log, append-only
│   ├── ARCHITECTURE.md          ← repo-specific arch + mapping to global docs
│   ├── DECISIONS.md             ← ADRs
│   ├── LESSONS-LEARNED.md       ← non-obvious discoveries
│   ├── TROUBLESHOOTING.md       ← error catalog
│   ├── SESSION-PLAN.md          ← phase roadmap
│   └── PROMPTS.md               ← session start/end templates
├── deployment/
│   ├── REFACTOR-PLAN.md         ← gold-standard phase checklist
│   ├── E2E-FLOW.md              ← end-to-end dataflow for this repo
│   ├── PARITY-STRATEGY.md       ← parity measurement
│   └── phase-reports/
│       ├── TEMPLATE.md
│       └── PHASE-{N}-SESSION-{M}-REPORT.md  ← created per phase
└── runbooks/                     ← created opportunistically
    ├── kafka-broker-down.md
    ├── parity-drift-alert.md
    └── ...
```

---

## 5. `.claude/` Directory Layout (Per Repo)

```
{repo}/.claude/
├── settings.json            ← hooks, allow/deny tools, env vars
├── settings.local.json      ← .gitignored; per-machine overrides
├── agents/
│   ├── parity-reviewer.md
│   ├── rust-fsm-reviewer.md          ← repo-specific reviewer
│   ├── proto-schema-guardian.md      ← only in new_main_crypto (owns proto/)
│   └── ecc-doc-keeper.md             ← session-end PROGRESS.md updater
├── skills/
│   ├── parity-harness/SKILL.md       ← how to run + interpret parity tests
│   ├── kafka-wiring/SKILL.md         ← producer/consumer patterns
│   ├── fsm-port/SKILL.md             ← Python → Rust state machine port pattern
│   └── ecc-checkpoint/SKILL.md       ← /checkpoint and /end-session workflow
└── commands/
    ├── parity.md            ← /parity → run parity harness, report
    ├── phase-report.md      ← /phase-report → generate report from template
    ├── checkpoint.md        ← /checkpoint → mid-session PROGRESS.md update
    ├── end-session.md       ← /end-session → final PROGRESS.md + next-session prompt
    └── start-phase.md       ← /start-phase → bootstrap a new migration phase
```

---

## 6. Hooks (`.claude/settings.json`)

Same shape per repo (concrete file in each Phase 2 prompt):

```json
{
  "hooks": {
    "UserPromptSubmit": [
      { "command": ".claude/hooks/inject-ecc-status.sh" }
    ],
    "PreToolUse": [
      { "matcher": "Bash", "command": ".claude/hooks/pre-bash-safety.sh" },
      { "matcher": "Edit|Write", "command": ".claude/hooks/pre-edit-protect-paths.sh" }
    ],
    "PostToolUse": [
      { "matcher": "Edit|Write", "command": ".claude/hooks/post-edit-rust-format.sh" }
    ],
    "Stop": [
      { "command": ".claude/hooks/stop-remind-progress.sh" }
    ]
  },
  "permissions": {
    "allow": [
      "Bash(cargo *)", "Bash(rustc *)", "Bash(rustup *)",
      "Bash(buf *)", "Bash(protoc *)",
      "Bash(docker *)", "Bash(kubectl *)", "Bash(helm *)",
      "Bash(git status)", "Bash(git diff)", "Bash(git log *)", "Bash(git show *)",
      "Bash(git add *)", "Bash(rg *)", "Bash(fd *)",
      "Read", "Write", "Edit", "Glob", "Grep"
    ],
    "deny": [
      "Bash(rm -rf *)",
      "Bash(git push *)", "Bash(git commit *)",
      "Bash(cat *.env*)", "Bash(cat */secrets/*)"
    ]
  },
  "env": {
    "RUST_LOG": "info",
    "CARGO_INCREMENTAL": "1"
  },
  "includeCoAuthoredBy": false
}
```

Notes:
- `git push` and `git commit` are denied → Claude can stage but not commit. User commits.
- `rm -rf` denied.
- `cat *.env*` denied (R4: no secrets).

---

## 7. Hook Scripts (`.claude/hooks/`)

Created in Phase 2. Minimal example:

```bash
#!/usr/bin/env bash
# .claude/hooks/inject-ecc-status.sh
# Reads docs/ECC/PROGRESS.md head, emits as additional context.
set -euo pipefail
PROGRESS=docs/ECC/PROGRESS.md
[ -f "$PROGRESS" ] && head -50 "$PROGRESS" | sed 's/^/# ECC-STATUS: /' || true
```

```bash
#!/usr/bin/env bash
# .claude/hooks/pre-edit-protect-paths.sh
# Refuse to write into the reference directories.
set -euo pipefail
TARGET="${1:-}"
case "$TARGET" in
  */reference_main_crypto/*|*/main_crypto/cycles/__init__.py|*/main_crypto/cycles/misc/aqsingle.py)
    echo "REFUSED: reference / monolith path is read-only" >&2
    exit 1
    ;;
esac
```

```bash
#!/usr/bin/env bash
# .claude/hooks/post-edit-rust-format.sh
# After editing .rs files, run rustfmt on them.
set -euo pipefail
FILE="${1:-}"
case "$FILE" in
  *.rs) rustfmt "$FILE" 2>/dev/null || true ;;
esac
```

```bash
#!/usr/bin/env bash
# .claude/hooks/stop-remind-progress.sh
echo "[Session-end reminder] Run /end-session to update docs/ECC/PROGRESS.md." >&2
```

---

## 8. Skills (`.claude/skills/`)

Each skill is a Markdown file in `.claude/skills/{name}/SKILL.md`. Same structure across repos; content adapted per repo. Templates:

### `parity-harness/SKILL.md` (universal)
```
---
name: parity-harness
description: How to run and interpret the parity harness for this repo.
---

# Parity Harness

## Run
```bash
cargo test --release --test parity -- --nocapture
```

## Interpret output
- Each row reports per-field diff count.
- First mismatch fails fast with the row index and field name.
- Tolerance: 1e-9 relative for f64; exact for strings and enums.

## Common failures
- ULP drift in EMA: check accumulation order matches Python exactly.
- Timestamp format: use `%Y-%m-%d %H:%M:%S` (no fractional seconds).
- Enum stringification: check `CrossKind::as_str()` matches Python `_cross_str()`.
```

### `fsm-port/SKILL.md` (universal)
```
---
name: fsm-port
description: Pattern for porting Python state machines to Rust enums.
---

# FSM Port Pattern

When you encounter Python like:
```python
if state == "Z1.1" and domain == "cMCELanding":
    ...
```

Port to:
```rust
match (state.c_cycle, state.domain_name) {
    (CycleZone::Z1_1, Some(DomainName::CMCELanding)) => { ... }
    _ => {}
}
```

Rules:
1. Define `enum` once in `oasus-common::`.
2. Use `match` with exhaustive arms; if you must, `_ => {}` at the bottom.
3. NEVER use string comparisons for state.
4. For stringification (Python parity output), implement `as_str()` matching Python verbatim.
```

Other skills are created in Phase 2 per repo (kafka-wiring, ecc-checkpoint).

---

## 9. Agents (`.claude/agents/`)

### `parity-reviewer.md` (universal)
```
---
name: parity-reviewer
description: Reviews any code change for parity-affecting risk before merge.
tools: Read, Grep, Glob, Bash
---

You are a parity reviewer. Before any PR merges, you check:

1. Any change to state-machine code → must include or extend a parity test.
2. Any change to a Protobuf schema → must run `buf breaking`.
3. Any change to indicators (EMA/MACD/SR) → must show 1e-9 tolerance pass.
4. Any change to enum encoding → must show `as_str()` matches Python verbatim.

Run `cargo test --release --test parity` and report results. Exit nonzero if regression.
```

### `ecc-doc-keeper.md` (universal)
```
---
name: ecc-doc-keeper
description: Maintains docs/ECC/* and ensures session boundaries are documented.
tools: Read, Write, Edit, Bash
---

Triggers:
- Start of session: read docs/ECC/PROGRESS.md and summarize the last session in 5 lines.
- /checkpoint command: append a mid-session entry.
- /end-session command: append a final entry; create the next-session prompt.

Templates in docs/ECC/PROMPTS.md.
```

Repo-specific agents (rust-fsm-reviewer, proto-schema-guardian) are created in each Phase 2 prompt.

---

## 10. Slash Commands

Same set across repos:

| Command | Behavior |
|---------|---------|
| `/parity` | Run parity harness; output passes/fails + first mismatch |
| `/checkpoint` | Mid-session PROGRESS.md append + commit-style summary |
| `/end-session` | Final PROGRESS.md update + generates next-session prompt to clipboard |
| `/phase-report` | Generates `docs/deployment/phase-reports/PHASE-{N}-SESSION-{M}-REPORT.md` from template |
| `/start-phase <N>` | Bootstraps a new phase: branches, updates SESSION-PLAN, opens TEMPLATE for new report |
| `/parity-aeth` | Parity for `aeth` pair only |

Concrete files in each Phase 2 prompt.

---

## 11. CI/CD Conventions

```
.github/workflows/
├── ci.yml                     ← fmt + clippy + test (all repos)
├── parity.yml                 ← parity harness (all repos)
├── proto.yml                  ← buf lint/format/breaking (new_main_crypto only)
└── build-image.yml            ← Docker build + sign + push (on main)
```

Same shape in all three repos. Workspace-aware `cargo test --workspace` runs once at the workspace root (`new_main_crypto/`); the other two repos run their own subset.

---

## 12. Container Image Naming

| Repo | Image | Tag |
|------|-------|-----|
| `new_main_crypto/` | `ghcr.io/<org>/oasus-hloc-worker` | `${{ github.sha }}` + `latest` |
| `new_main_aqsingle/` | `ghcr.io/<org>/oasus-aq-single` | same |
| `new_aqset/` | `ghcr.io/<org>/oasus-set-aggregator` | same |

Multi-arch (amd64 + arm64). Cosign-signed.

---

## 13. Branch & PR Conventions

- `main` is the integration branch.
- Work in branches: `feature/<repo>-<phase>-<short-desc>`, e.g. `feature/aq-single-phase-p2-state-port`.
- PR title: `<scope>: <imperative summary>`, e.g. `aq-single: port VaProcessor + tests`.
- PR description must reference:
  - Phase number from the master prompt.
  - Parity score delta (`+2%` vs prior PR).
  - Updated files list.
- Squash-merge to `main` (linear history).

CLAUDE.md non-negotiable: **Claude never pushes or commits. The user commits.**

---

## 14. Test Fixtures

All three repos symlink to the same fixtures:

```bash
# In each repo:
mkdir -p tests/fixtures
ln -s ../../../reference_static_data_aqsingle tests/fixtures/aqsingle
ln -s ../../../main_crypto/datastatic       tests/fixtures/hloc
# new_aqset additionally:
ln -s ../../../main_aqset/results           tests/fixtures/setstory
```

These are read-only inputs. Never modified.

---

## 15. Environment Variables (`.env.example`)

Each repo ships a `.env.example`:

```bash
# Common
RUST_LOG=info
KAFKA_BROKERS=localhost:9092
OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4317

# Per-repo
PAIR=aeth                              # new_main_crypto, new_main_aqsingle only
POSTGRES_URL=postgresql://oasus:oasus@localhost:5432/oasus
REDIS_URL=redis://localhost:6379       # new_main_aqsingle only
ROCKSDB_PATH=/var/lib/rocksdb          # new_aqset only

# Secrets (never commit)
WSS_API_KEY=<your-api-key>             # new_main_crypto only
```

`.env` itself is `.gitignore`'d. `.env.example` is committed.

---

## 16. Local Dev Stack

Single `docker-compose.dev.yml` at workspace root (`new_main_crypto/`):
- Redpanda (1 broker, KRaft mode)
- Postgres + Timescale (1 instance)
- Redis (1 instance)
- Prometheus + Grafana + Tempo + Loki (light)

Start: `docker compose -f docker-compose.dev.yml up -d` from `new_main_crypto/`.

Each binary is run via `cargo run -p <crate>` from its own repo.

---

## 17. Performance Budgets

From [`docs/REFACTOR-ARCHITECTURE-RUST-GO/10-PERFORMANCE-BUDGETS.md`](../REFACTOR-ARCHITECTURE-RUST-GO/10-PERFORMANCE-BUDGETS.md). All three repos held to these:

| Binary | p50 / p99 per row | Memory | CPU |
|--------|------------------:|-------:|-----:|
| hloc-worker | 1ms / 5ms | < 50 MB | < 5% of 1 vCPU live |
| aq-single | 0.5ms / 3ms | < 30 MB | < 1% of 0.5 vCPU live |
| set-aggregator | 1ms / 5ms | < 200 MB | < 5% of 1 vCPU live |

---

## 18. What Each System Owns / Does Not Own

| Thing | new_main_crypto | new_main_aqsingle | new_aqset |
|-------|:--------------:|:----------------:|:--------:|
| WebSocket client | ✓ | | |
| Cycle FSM (C1-C6) | ✓ | | |
| Tracker / row emission | ✓ | | |
| AQ Single FSM (Z0-Z6) | | ✓ | |
| Orders Accumulator | | ✓ | |
| AC/AO triggers | | ✓ | |
| 6-way fan-in / alignment | | | ✓ |
| TSP\_MANAGER | | | ✓ |
| BTSP/ATSP detection | | | ✓ |
| `processed.{pair}` produce | ✓ | | |
| `processed.{pair}` consume | | ✓ | |
| `aq.single.{pair}` produce | | ✓ | |
| `aq.single.{pair}` consume | | | ✓ |
| `hloc_processed` Postgres write | ✓ (optional) | | |
| `aq_single` Postgres write | | ✓ | |
| `set_story_summary` Postgres write | | | ✓ |
| Redis snapshot | | ✓ | |
| RocksDB snapshot | | | ✓ |
| Owns `proto/` directory | ✓ (workspace root) | | |
| Owns shared `crates/oasus-*/` | ✓ (workspace root) | | |

---

## 19. Common Pitfalls (Read Before Phase 3)

1. **Cloning `AqState` in tight loops** → use `&AqState` references; clone only when emitting.
2. **`Mutex<>` inside a single-threaded engine task** → useless contention; use `&mut`.
3. **`Box<dyn Trait>` in hot path** → cache misses; use concrete types.
4. **JSON serialization per row** → Protobuf only; JSON only at PG sink.
5. **Logging per row at INFO** → DEBUG only; INFO on state transitions.
6. **String matching for state** → enum + match.
7. **Float comparisons with `==`** → always tolerance-based.
8. **`unwrap()` in production code** → use `?` + thiserror; `unwrap` only in tests.
9. **`unreachable!()` in match defaults** → log + fallback; never panic from match arm.
10. **Sync DB calls from engine task** → async; engine writes to channel, sink does DB.

---

## 20. Definition of "Done" for Each Phase

| Phase | Done = |
|-------|--------|
| 1 — Planning | All 9 ECC docs created with content; deployment checklist filled in; first session of PROGRESS.md committed |
| 2 — Setup | Cargo workspace builds; `cargo test --workspace` passes (even if just compile tests); `.claude/` populated; first parity test scaffolded |
| 3 — Execution | All checklist items in REFACTOR-PLAN.md ticked; parity ≥ target per repo; 24h dev-cluster soak passes; phase reports filed |

---

*Reference: [`docs/REFACTOR-ARCHITECTURE-RUST-GO/00-INDEX.md`](../REFACTOR-ARCHITECTURE-RUST-GO/00-INDEX.md) for full architecture.*

*Next: open the system-specific master prompt for the repo you're working on.*
