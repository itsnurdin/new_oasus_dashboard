# main_aqset — Documentation Hub (System C: AQ Set Story / Flink)

> Last verified: 2026-11-12. Part of the OASUS workspace SSOT `docs/workspace/`: canonical in the hub repo `new_main_crypto`,
> mirrored into the other OASUS repos by `tools/workspace/sync_workspace_docs.py` (edit only in the hub). Historical hub of the
> legacy Flink design (old `main_aqset/`, today repo `new_main_aqset`, reference only). The Set Story engine in use is
> `new_main_aqset_story` (its own `docs/spec/`, `.claude/rules/main_aqset_story.md`); "R10 mirror rule" below is the old
> layout's rule, superseded by `.claude/rules/workspace-ssot.md`.

**Last Updated:** 2026-06-10
**Repo:** `main_aqset/` · **Plan:** `../ECC/planning/main_aqset.md` · **Rules:** `.claude/rules/main_aqset.md`

This folder mirrors the repo structure (R10). Every process, script, or config change in
`main_aqset/` must update the matching doc here in the same session.

## What System C Does

Apache Flink stream processing. Consumes all 6 AQ Single stories (System B output) →
BTSP/ATSP overlap detection, GTA (set) aggregation, multileg entry/exit → combined AQ
results (`set_story_summary` table). Multi-zone (zone1/2/3 time offsets) × multi-task,
isolated by composite key `{currency}_{task}_{zone}` (R6 — canonical, never deviate).

## Contents

| Doc | Covers |
|-----|--------|
| [HOW-TO-RUN.md](HOW-TO-RUN.md) | Runners, CLI modes, docker topologies, tests |
| [PROGRESS.md](PROGRESS.md) | Repo-level progress pointer |
| [aq_system/business_logic/](aq_system/business_logic/documentation.md) | BTSP/ATSP, priority, interrupts, state |
| [aq_system/coordination/](aq_system/coordination/documentation.md) | Job coordinator, zone/task managers |
| [aq_system/config/](aq_system/config/documentation.md) | zones.yaml, tasks.yaml, Flink/Kafka/DB configs |
| [aq_system/flink/](aq_system/flink/documentation.md) | Sources, sinks, serialization, environment |
| [aq_system/jobs/](aq_system/jobs/documentation.md) | zone_job, task stream factory, specialized jobs |
| [tests/](tests/documentation.md) | Unit, e2e pipeline, smoke tests |

## In-Repo Legacy Docs

`main_aqset/documentation/` (COMPLETE_PROJECT_GUIDE.md, QUICK_REFERENCE.md, …) predates
the R10 mirror rule. New docs go HERE; migrate legacy content opportunistically.

## Status Snapshot (2026-06-10)

Designed & structured, not production-ready. Blocker: System B output schema freeze.
