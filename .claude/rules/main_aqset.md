# Repo Rules — main_aqset (System C, AQ Set Story / Flink)

> Shared knowledge base (hub canonical, mirrored). Describes the LEGACY Flink design in repo `new_main_aqset` (reference only). The Set Story engine in use is `new_main_aqset_story` (`main_aqset_story.md`). Old paths `docs/ECC/...`, `docs/main_aqset/...` mean `docs/workspace/ECC/...`, `docs/workspace/main_aqset/...` today.

> Knowledge base for `main_aqset/`. Read this before touching anything in that repo.
> Planning: `docs/ECC/planning/main_aqset.md` · Docs mirror: `docs/main_aqset/`

## Role

- Apache Flink stream processing for the AQ Set Story: consumes all 6 AQ Single stories,
  produces GTA (set) aggregation, multileg entry/exit, combined AQ results.
- Replaces legacy Spark batch (`reference_main_crypto/aq_system/`).
- Status: designed & structured, NOT production-ready.

## Hard Rules

- **Composite key `{currency}_{task}_{zone}` is canonical. Never deviate (R6).**
- Pydantic models for all message contracts.
- Input contract = System B `aq_single_output` schema; do not invent fields —
  coordinate schema changes with `main_aqsingle` planning.

## Key Paths

| Path | What |
|------|------|
| `run_aq_system_full.py` | Primary runner (2,543 lines), `--startdate/--enddate` |
| `aq_system/main.py` | CLI: coordinator / zone-job / health-check / local-test |
| `aq_system/business_logic/` | BTSP/ATSP overlap detection, GTA logic |
| `docker-compose-*.yml` | 5 deployment topologies |
| `documentation/COMPLETE_PROJECT_GUIDE.md` | Full system guide |

## Domain Reminders

- BTSP/ATSP variants: norm, vGVA, AQH, eGVA, WNV, safe, ghost, isoReg.
- eGVA detected when `vGVAFlag==True` OR `DomainName=='eGVA'` OR `cCycle=='Z6'`.
- PreZone 17:00–00:59 (eGVA triggers only); PostZone 01:00–16:59 (normal).
- Zones: Z0=SKIP, Z1/Z1.1=allowed, Z3=SKIP, Z6=eGVA.

## Session Requirements

1. Read `docs/ECC/planning/main_aqset.md` + `main_aqset/CLAUDE.md`.
2. Run standing tests before AND after changes (see `.claude/rules/testing.md`).
3. Changes to config/coordination/flink/jobs dirs → review with
   `flink-architecture-reviewer` agent; business_logic → `aq-logic-reviewer`.
