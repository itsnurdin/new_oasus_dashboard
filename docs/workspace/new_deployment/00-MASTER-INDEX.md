# OASUS Rust Refactor — Master Prompts Index

> HISTORICAL / SUPERSEDED (2026-11-12): written for the old Mac oasus_dev layout; current entry points: docs/workspace/START-HERE.md and prompt/NEXT-SESSION-MASTER-PROMPT.md

**Purpose:** This directory contains **ultimate master prompts** for executing the Rust rewrite of OASUS, one prompt-set per target repo. Each prompt-set is fully self-contained — copy-paste any phase into a fresh Claude Code session and it will execute without needing prior context.

**Authoritative source of truth:** [`docs/REFACTOR-ARCHITECTURE-RUST-GO/`](../REFACTOR-ARCHITECTURE-RUST-GO/00-INDEX.md). All prompts below reference that architecture without restating it.

---

## 1. The Three Target Repos

| File label | Target directory | Architecture system | Mission |
|------------|------------------|---------------------|---------|
| **A** | [`new_aqset/`](../../new_aqset/) | **System C** — AQ Set Story | 6-way fan-in aggregator, TSP\_MANAGER singleton, set\_story\_summary sink |
| **B** | [`new_main_aqsingle/`](../../new_main_aqsingle/) | **System B** — AQ Single Story | Per-pair AQ state machine, Z0-Z6 dispatch, AC/AO triggers |
| **C** | [`new_main_crypto/`](../../new_main_crypto/) | **System A** — HLOC Processing | Per-pair WSS ingest, cycle FSM (C1-C6), tracker row emission |

**Important — the letter labels A/B/C in filenames here are *not* the same as System A/B/C in the architecture docs.** They are ordinal labels for the prompts in this folder. The data flow is:

```
C (new_main_crypto, System A) → B (new_main_aqsingle, System B) → A (new_aqset, System C)
```

So the natural **execution order** is **C → B → A** (build the producer before the consumer).

---

## 2. Master Prompt Files

| File | Use when |
|------|----------|
| [`00-MASTER-INDEX.md`](00-MASTER-INDEX.md) | This file — start here every session |
| [`SHARED-CONVENTIONS.md`](SHARED-CONVENTIONS.md) | Cross-system rules: Cargo workspace, `proto/` repo, CI/CD, observability stack |
| [`A-NEW_AQSET.md`](A-NEW_AQSET.md) | Refactoring `new_aqset/` (Set Story aggregator) |
| [`B-NEW_MAIN_AQSINGLE.md`](B-NEW_MAIN_AQSINGLE.md) | Refactoring `new_main_aqsingle/` (per-pair AQ Single) |
| [`C-NEW_MAIN_CRYPTO.md`](C-NEW_MAIN_CRYPTO.md) | Refactoring `new_main_crypto/` (HLOC + cycle engine) |

Each master prompt file contains the same five sections:

1. **Context & Mapping** — what this repo is, how it maps to the architecture docs, what Python code it replaces.
2. **Planning Doc + Deployment Checklist** — a baked-in plan (no need to re-derive); checklist items grouped by phase.
3. **Phase 1 Prompt — Planning & Documentation** — produces in-repo ECC docs (`docs/ECC/PROGRESS.md`, `docs/ECC/ARCHITECTURE.md`, …).
4. **Phase 2 Prompt — Project Setup** — creates `CLAUDE.md`, `.claude/agents/`, `.claude/skills/`, `.claude/settings.json`, Cargo workspace, crate skeleton, proto bindings, CI workflows.
5. **Phase 3 Prompt — Refactor Execution** — phased Rust implementation gated by parity tests.

---

## 3. How to Use

### Scenario: starting work on a repo for the first time

```
1. Open the matching master prompt file (A/B/C).
2. Read sections 1 + 2 yourself (Context + Plan).
3. Copy section 3 (Phase 1 prompt) into a fresh Claude Code session pointed at the repo dir.
4. After Phase 1 completes, review the generated ECC docs.
5. Copy section 4 (Phase 2 prompt) into the same or a fresh session.
6. After Phase 2 completes, you have a working Cargo workspace with all scaffolding.
7. Copy section 5 (Phase 3 prompt) and let it run phased migration with parity gates.
```

### Scenario: resuming work mid-refactor

```
1. Open the matching master prompt file.
2. Read the in-repo `docs/ECC/PROGRESS.md` (created by Phase 1).
3. Continue from the next unchecked checklist item in section 2.
```

### Scenario: working on all three in parallel (advanced)

```
1. Three separate Claude Code sessions, one per repo.
2. Run Phase 1+2 in all three first (they don't depend on each other for scaffolding).
3. Run Phase 3 in dependency order: C (new_main_crypto) first, then B, then A.
4. Or use git worktrees to keep parity tests against a stable upstream branch.
```

---

## 4. Recommended Execution Order

```
WEEK 0:  Read all three master prompts + REFACTOR-ARCHITECTURE-RUST-GO docs.
WEEK 1:  C (new_main_crypto) Phase 1 + 2  ← scaffolding for HLOC worker
WEEK 2-5: C Phase 3 (System A in Rust, aeth pair only, full parity)

WEEK 1:  B (new_main_aqsingle) Phase 1 + 2 in parallel
WEEK 6-9: B Phase 3 (System B in Rust, aeth pair only)

WEEK 1:  A (new_aqset) Phase 1 + 2 in parallel
WEEK 10-12: A Phase 3 (System C aggregator)

WEEK 13-15: Roll out 5 remaining pairs (per REFACTOR roadmap Phase P4)
WEEK 16-18: Production cutover (per REFACTOR roadmap Phase P5)
```

Total: ~18 weeks, 1 senior Rust engineer. Aligned with the strangler-fig migration in `docs/REFACTOR-ARCHITECTURE-RUST-GO/09-MIGRATION-ROADMAP.md`.

---

## 5. Non-Negotiable Cross-Cutting Rules

All three repos MUST follow these. They are also enumerated in [`SHARED-CONVENTIONS.md`](SHARED-CONVENTIONS.md):

1. **Behavioral equivalence is the spec.** Legacy Python (`main_crypto/`, `main_aqsingle/`, `main_aqset/`) is the source of truth. Parity harness gates every PR.
2. **Workspace cohesion.** All three repos share `crates/oasus-proto/`, `crates/oasus-observability/`, `crates/oasus-kafka/`, `crates/oasus-pg/`. These live in `new_main_crypto/` as the workspace root (chosen because it's the upstream-most producer).
3. **One pair = one pod = one Kafka partition.** Hard isolation enforced by OS, not language.
4. **Protobuf for wire schemas; bincode for opaque internal blobs.** No JSON on hot path.
5. **Redpanda (Kafka API) for data plane; gRPC for control plane.** No direct service-to-service streams.
6. **Idempotent sinks.** Postgres `ON CONFLICT (...) DO UPDATE`; Redis last-write-wins.
7. **Claude NEVER commits or pushes.** Stage only; user commits.
8. **Update `docs/ECC/PROGRESS.md` at session end.** Every session.
9. **Phase reports at the end of each migration phase** (`docs/deployment/phase-reports/PHASE-{N}-SESSION-{M}-REPORT.md`).
10. **Tests first.** Parity harness + unit tests gate every code change.

---

## 6. What Each Prompt Produces

### Phase 1 output (per repo)
- `docs/ECC/PROGRESS.md` — initialized with session 0
- `docs/ECC/ARCHITECTURE.md` — repo-specific architecture + mapping to global docs
- `docs/ECC/DECISIONS.md` — empty ADR log
- `docs/ECC/LESSONS-LEARNED.md` — seed entries from Python migration
- `docs/ECC/TROUBLESHOOTING.md` — empty
- `docs/ECC/SESSION-PLAN.md` — phase roadmap for this repo
- `docs/deployment/REFACTOR-PLAN.md` — phase-by-phase checklist (gold-standard)
- `docs/deployment/E2E-FLOW.md` — end-to-end dataflow diagram for this repo
- `docs/deployment/PARITY-STRATEGY.md` — how parity is measured for this repo
- `docs/deployment/phase-reports/TEMPLATE.md` — phase report template

### Phase 2 output (per repo)
- `CLAUDE.md` — repo-specific Claude Code instructions (rules, domain concepts, file map, run commands)
- `.claude/agents/*.md` — repo-specific agents (parity-reviewer, rust-build-resolver, etc.)
- `.claude/skills/*/SKILL.md` — repo-specific skills (parity-harness, kafka-wiring, etc.)
- `.claude/settings.json` — hooks, allowed tools, env vars
- `.claude/commands/*.md` — slash commands (`/parity`, `/phase-report`, `/checkpoint`)
- `Cargo.toml` (workspace or crate) + member crate directories
- `proto/` (only in `new_main_crypto/` as workspace root)
- `Dockerfile` + `Helmfile.yaml` per crate
- `.github/workflows/ci.yml` — fmt, clippy, test, parity, buf
- `tests/fixtures/` — symlink to reference data
- `README.md` — quick-start

### Phase 3 output (per repo)
- Actual Rust code in `src/` directories
- All parity tests green
- Container image built and pushed (manual step at the end; not auto-pushed)
- All ECC docs updated continuously

---

## 7. Reading Plan for the Implementer

Before running any prompt, read in order:
1. This file (`00-MASTER-INDEX.md`)
2. [`SHARED-CONVENTIONS.md`](SHARED-CONVENTIONS.md)
3. [`../REFACTOR-ARCHITECTURE-RUST-GO/00-INDEX.md`](../REFACTOR-ARCHITECTURE-RUST-GO/00-INDEX.md) → skim the rest
4. The specific master prompt for the repo you'll work on (`A`/`B`/`C`)

The master prompts assume you have read sections 1-3 above; they reference but do not re-derive that material.

---

*Last updated: 2026-05-23. Next update: after first Phase 1 dry-run.*
