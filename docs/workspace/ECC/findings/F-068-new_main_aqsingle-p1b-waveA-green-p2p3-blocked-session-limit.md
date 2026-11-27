# F-068 — `new_main_aqsingle`: P1b + Wave-A green (1283 tests); P2/P3 remainder blocked by session limit

**Date:** 2026-07-04 (S125) · **Repo:** `new_main_aqsingle/` · **Status:** PARTIAL — foundation + 5 processors green, 6 remaining
**Trigger:** user asked to (1) measure `main_crypto` System-A parity now, (2) author a complete lineage-mapping
document, and (3) continue the from-scratch System-B rewrite "from `reference_main_crypto`". This finding covers (3).

## What landed (dual-oracle green)
Full suite: **1283 passed / 0 failed** (`python3.10 -m pytest new_main_aqsingle/tests/ -q`). Modules done:

| Module | Ported (aqsingle.py) | Tests | Gate |
|--------|----------------------|-------|------|
| `state/aq_single_state.py` | dataTemp (41-151) | 3 (P0) | vs live monolith deep-eq |
| `processors/aq_formula.py` | SingleStory/MRNumCheck/AQNumCheck/MRCEnd_data/round_up (209-301) | 122 (P1a) | vs live monolith grid |
| `processors/va_processor.py` | determine_zone_set/determine_zone/setPrioTmstamp/CycleChange/AQSingleCycleCheck/AQStartValidation/SeacrhnlockIdMagCycle/VA2Validation/checkActiveMRMC/checkActiveAO | 223 (P1b) | **dual**: A vs main_aqsingle per-method + B vs live-monolith closures |
| `processors/ac_processor.py` | timecheck (1937) + AC gate (1972) | 693 | dual (A + B) |
| `processors/ao_fpfa_processor.py` | IsoSafevalidation/NVValidation/ghostValidation/matchAOTS/GhostCheck/FirstAOFpfaHit (1624-1839) | 142 | dual (A + B) |
| `processors/dead_ports.py` | Zone0A2Check/checkActiveAO/EZregSVAFlag/Fpfa2FrA/setlockIDMRMC (dead, 0-caller) | 100 | dual (A + B) |

Every gate compares against the **live monolith** (source-extracted closures exec'd in an isolated fake-closure
namespace) AND the **proven `main_aqsingle`** (cold-oracle 100%, F-062). Package imports NOTHING from
`main_aqsingle`/`main_crypto` (independence, F-067); only tests import the oracle. Faithful-first quirks preserved
& asserted (e.g. `round_up_two_decimals` rounds to 1 dp; `Fpfa2FrA`→None vs proven-port→False recorded, not gated-equal;
`GhostFlg` dict-default so `is False` fails on first hit).

## What remains (6 modules + P4/P5)
`zone_processor`, `fra_processor`, `zone12_processor`, `zone6_processor`, `zone3_processor`, `ao_processor` — then
**P4** (engine seam mirroring `main_aqsingle.AQSingleEngine.process()` + adapt `feed_compare_clean.py` cold-oracle
harness → 6-pair full-state gate) and **P5** (MCMR + `aq_single_output` Pydantic contract).

## Why it stopped — external session limit (not a defect)
The P2/P3 fan-out Workflow (`wf_09a0d0dd-6d3`, 9 agents / 4 dependency waves) completed **Wave A green** but
Waves B/C/D (the 6 remaining) all errored: *"You've hit your session limit · resets 6:30am (Asia/Jakarta)."*
This is an account usage limit, not a code/gate failure. State on disk is clean and fully green.

## Resume path (after 6:30am Asia/Jakarta reset)
`Workflow({scriptPath: '<session>/workflows/scripts/new-main-aqsingle-p2p3-port-wf_09a0d0dd-6d3.js', resumeFromRunId: 'wf_09a0d0dd-6d3'})`
— Wave-A agents replay from cache (unchanged prompts); Waves B/C/D run live. Then build the engine + cold-oracle (P4).
The port recipe is proven: each agent mirrors the `main_aqsingle` module method-for-method, faithful to the monolith,
with a dual-oracle parity test (template = `tests/test_p1b_va_processor_parity.py`).

## Method note (workflow de-confliction)
A `fork` initially dispatched for the lineage docs overstepped into code (wrote `va_processor` + its test); it was
stopped, its (correct, dual-oracle-verified) `va_processor` salvaged, and single ownership restored. Lesson: a fork
inherits full context and may execute beyond its prompt — scope forks to non-overlapping files or expect overlap.

## Cross-refs
`docs/main_aqsingle/PLAN-NEW-AQSINGLE-REWRITE.md` (P0-P5 roadmap, updated) · `docs/SYSTEM-LINEAGE-MAP.md` §2.5 ·
`docs/SYSTEM-LINEAGE-MAP-REPORT.md` §2 (lineage 1c) · F-062 (main_aqsingle cold-oracle oracle) · F-067 (rewrite start) · D-007 · R3/R13.
