# 05 — System C: main_aqset (AQ Set Story, Flink)
> Part of the `docs/Progress/` progress-tracking set (see `00-INDEX.md`). Living document — update on every
> session/deployment/migration/refactor/decision touching this track (see `.claude/rules/progress-docs.md`).
> Status: designed/structured, NOT production-ready · Dormant since 2026-06-10 · Last updated: 2026-07-25

## Overview

`main_aqset/` is the Apache Flink stream-processing implementation of the **AQ Set Story** — the third and
final stage of the OASUS pipeline (`HLOC → System A (cycles) → System B (AQ single) → System C (AQ set)`). It
consumes all 6 AQ Single stories (one per currency pair: aeth, abtc, peth, pbtc, fxeth, fxbtc) produced by
System B (`main_aqsingle` / `new_main_aqsingle`) and produces:

- **GTA (set) aggregation** across the 6 pairs
- **Multileg entry/exit** logic
- **Combined AQ results** (BTSP/ATSP overlap detection)

It **replaces the legacy Spark batch approach** found in `reference_main_crypto/aq_system/` (the monolith's own
System-C implementation). There is no "ref1 vs ref2" duality for System C the way there is for A and B — `main_aqset`
is a from-scratch Flink rewrite of the Spark batch job, not a byte-parity refactor target against either monolith.
Confirms why `docs/REFACTOR-DOCS-AND-REPORTS/02-REFACTOR-TRACKS.md` (the July 2026 comprehensive doc set) does
**not** give System C its own numbered "Track" entry — it only appears as a one-line mention under "Supporting
repos", pointing out that `new_aqset` (a placeholder for a *future* System-C rewrite) is an **empty directory**.

## Architecture

- **Composite key `{currency}_{task}_{zone}`** is canonical — never deviate (workspace rule R6).
- **Pydantic models** for all message contracts.
- **Input contract** = System B's `aq_single_output` schema. Do not invent fields — any schema change must be
  coordinated with `main_aqsingle` planning (the schema was, as of 2026-06-10, "not yet frozen"; `new_main_aqsingle`
  has since — 2026-07-04/05 — shipped a P5 Pydantic `aq_single_output` contract, see `04-SYSTEM-B-new_main_aqsingle.md`
  — this is a candidate to finally freeze the System B→C contract, not yet acted on for System C).
- **BTSP/ATSP overlap-detection variants:** norm, vGVA, AQH, eGVA, WNV, safe, ghost, isoReg.
- **eGVA detection:** `vGVAFlag==True` OR `DomainName=='eGVA'` OR `cCycle=='Z6'`.
- **Zone windows:** PreZone 17:00–00:59 (eGVA triggers only); PostZone 01:00–16:59 (normal).
- **Zones:** Z0=SKIP, Z1/Z1.1=allowed, Z3=SKIP, Z6=eGVA.

## Key Paths

| Path | What |
|------|------|
| `run_aq_system_full.py` | Primary runner (2,543 lines), `--startdate/--enddate` |
| `aq_system/main.py` | CLI: `coordinator` / `zone-job` / `health-check` / `local-test` modes |
| `aq_system/business_logic/` | BTSP/ATSP overlap detection, GTA aggregation logic |
| `docker-compose-*.yml` | 5 deployment topologies (flink, microservice, monolith, simple compose variants) |
| `documentation/COMPLETE_PROJECT_GUIDE.md` | Full system guide (in-repo, not mirrored here in full) |
| `docs/main_aqset/` | Docs mirror (README, HOW-TO-RUN, PROGRESS pointer) — last touched 2026-06-10 |

## Status Timeline

- **2026-06-10 (Session 92):** Workspace governance restructure created `docs/ECC/planning/main_aqset.md`,
  `.claude/rules/main_aqset.md`, and the `docs/main_aqset/` mirror (README, HOW-TO-RUN, PROGRESS pointer,
  business_logic/coordination/config/flink/jobs/tests docs), mirroring the `docs/main_crypto/` pattern. This is
  governance/docs-only — no production System-C code was touched in that session.
- **Since 2026-06-10:** No further sessions have touched `main_aqset/`. All subsequent effort (S93 onward through
  the current S125-cont13) has focused entirely on Systems A and B — first closing System-B parity (F-043 cluster,
  F-050 through F-062), then the `new_main_aqsingle` from-scratch rewrite (P0–P5, F-067–F-070), then the
  `new_main_crypto` investigative arc (F-057 through F-079) and dashboard/pipeline integration work. **System C
  remains exactly where it was left on 2026-06-10: designed & structured, not production-ready, input contract
  still not formally frozen.**
- No incidents or findings have been filed against `main_aqset/` in this period (confirmed via
  `grep -n "main_aqset\|System C" docs/ECC/PROGRESS.md` — the only recent hits are historical/background
  references, e.g. line 735/747 describing the Flink architecture choice, not new work).

## Open Phase Checklist (unchanged since 2026-06-10 — `docs/ECC/planning/main_aqset.md`)

- [ ] Freeze input contract: System B `aq_single_output` schema
- [ ] BTSP/ATSP overlap detection parity vs legacy Spark output
- [ ] GTA set aggregation across all 6 currency pairs
- [ ] Multileg entry/exit logic port
- [ ] RocksDB state backend configuration for production
- [ ] End-to-end System A → B → C pipeline test on May 2025 static data
- [ ] Production hardening (checkpointing, restart strategy, monitoring)

## Standing Tests (not run recently — no code changed)

```bash
cd main_aqset && python -m pytest tests/ -x -q                                  # unit
cd main_aqset && python -m pytest tests/test_end_to_end_pipeline.py -q          # e2e pipeline
cd main_aqset && python -m aq_system.main --mode local-test --zone-id zone1 --task main --limit 50  # smoke
```

## Next Steps (from planning doc, still valid)

1. Schema contract doc with `main_aqsingle`/`new_main_aqsingle` (joint session) — now unblocked by
   `new_main_aqsingle`'s P5 `aq_single_output` Pydantic contract (see `04-SYSTEM-B-new_main_aqsingle.md`).
2. `local-test` mode green on `zone1`/`main` with May 2025 data.
3. BTSP variant parity audit (norm, vGVA, AQH, eGVA, WNV, safe, ghost, isoReg).

## Cross-References

- `.claude/rules/main_aqset.md`, `docs/ECC/planning/main_aqset.md`, `docs/main_aqset/`
- `docs/REFACTOR-DOCS-AND-REPORTS/02-REFACTOR-TRACKS.md` (System C noted as out-of-scope for the July 2026 doc set)
- `docs/Progress/04-SYSTEM-B-new_main_aqsingle.md` (candidate B→C contract source)

## UNVERIFIED

- Whether `documentation/COMPLETE_PROJECT_GUIDE.md` inside `main_aqset/` has been updated since 2026-06-10 was
  not checked line-by-line (only the docs mirror and rule/planning files, which are unambiguously stale-since
  2026-06-10, were read in full).
