# Planning — main_aqset (System C, AQ Set Story / Flink)

**Last updated:** 2026-06-10

## Mission

Apache Flink stream-processing system for the AQ Set Story: consumes all 6 AQ Single
stories, produces the GTA (set) aggregation + multileg entry/exit + combined AQ results.
Replaces the legacy Spark batch approach (`reference_main_crypto/aq_system/`).

**Canonical key:** composite key `{currency}_{task}_{zone}` — never deviate (R6).

## Current State (2026-06-10)

- Designed & structured; not production-ready
- Entry points: `run_aq_system_full.py` (primary, 2,543 lines), `aq_system/main.py` (CLI: coordinator / zone-job / health-check / local-test)
- Docker topologies present (flink, microservice, monolith, simple compose files)
- Input contract depends on System B output schema (not yet frozen)

## Phase Checklist

- [ ] Freeze input contract: System B `aq_single_output` schema
- [ ] BTSP/ATSP overlap detection parity vs legacy Spark output
- [ ] GTA set aggregation across 6 currency-pairs
- [ ] Multileg entry/exit logic port
- [ ] RocksDB state backend configuration for production
- [ ] End-to-end: System A → B → C pipeline test on May 2025 static data
- [ ] Production hardening (checkpointing, restart strategy, monitoring)

## Next 3 Sessions

1. Schema contract doc with main_aqsingle (joint session)
2. local-test mode green on zone1/main with May 2025 data
3. BTSP variant parity audit (norm, vGVA, AQH, eGVA, WNV, safe, ghost, isoReg)

## Standing Tests (run every session — see `.claude/rules/testing.md`)

```bash
cd main_aqset && python -m pytest tests/ -x -q                                  # unit
cd main_aqset && python -m pytest tests/test_end_to_end_pipeline.py -q          # e2e pipeline
cd main_aqset && python -m aq_system.main --mode local-test --zone-id zone1 --task main --limit 50  # smoke
```
