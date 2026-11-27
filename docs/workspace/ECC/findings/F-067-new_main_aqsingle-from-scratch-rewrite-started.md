# F-067 — `new_main_aqsingle`: from-scratch clean-arch System-B rewrite STARTED (P0 + P1a green)

**Date:** 2026-07-03 · **Repo:** `new_main_aqsingle/` (NEW, Python clean-arch) · **Status:** Phase 0 + P1a DONE
**Decision:** user chose (S124) a full from-scratch rewrite of System B, sourced from
`reference_main_crypto/modules/cycles/misc/aqsingle.py` (2105 L, READ-ONLY R3/R13), independent of the
proven `main_aqsingle`. Plan: `docs/main_aqsingle/PLAN-NEW-AQSINGLE-REWRITE.md`.

## What was built
- **Package scaffold** `new_main_aqsingle/new_main_aqsingle/aq/{state,processors,engine}/` + README + tests.
  Independent — imports NOTHING from `main_aqsingle`/`main_crypto` (the proven port is only a cross-check oracle).
- **P0 — state:** `aq/state/aq_single_state.py::data_temp()` = verbatim port of `aqsingle.dataTemp()`
  (aqsingle.py:41-151). Gate `test_p0_state_parity.py` loads the LIVE monolith `dataTemp()` (source-exec, no
  heavy imports) and asserts full deep-equality → **3/3 GREEN** (byte-identical, 21 top-level keys).
- **P1a — pure helpers:** `aq/processors/aq_formula.py` = verbatim port of the dependency-free helpers:
  `single_story` (209), `mr_num_check` (233), `aq_num_check` (246), `mrc_end_data` (270),
  `round_up_two_decimals` (300). Gate `test_p1_aq_formula_parity.py` extracts each helper's SOURCE from the
  live monolith and diffs outputs across a grid (MR branch boundaries, inf/None/nan sentinels, Pre/Post/None
  zones, MRCEnd id_mag-mismatch + RRPZ) → **122 tests GREEN**.
- **Suite: 125 pass / 0 fail** (P0 3 + P1a 122).

## Method (gold-standard faithfulness)
Every gate compares against the **live monolith function** (source-extracted + exec'd in an isolated
namespace), not a hand-copied expectation — so the port is proven faithful to the actual spec, and the test
can't silently drift. Faithful-first: kept the monolith's quirks verbatim (round_up name says 'two' but rounds
to 1 decimal; the inf/None/nan sentinel branch order; `.replace(tzinfo=None)` datetime handling).

## Parity model (inherited, D-007)
Gate = cold B-vs-monolith oracle (b), HARD=100%/FLOOR≥floor. Keep `is not None` (never June truthiness, S65).
Bonus **triple oracle**: new_main_aqsingle must match BOTH the monolith AND `main_aqsingle` on the cold gate.

## Roadmap (remaining)
P1b va_processor + engine seam → P2 zones (Z0/Z2/Z1.1/Z3/Z6) → P3 FrA/AO/variants → P4 full wiring +
cold-oracle harness (adapt `feed_compare_clean.py`) + 6-pair full-state gate → P5 MCMR + out-of-scope
(aqsingledataaqh/ShadowSS-AQH) + Pydantic `aq_single_output` contract. Full 49-def→module map in the PLAN.

## Note (workflow)
The initial Sonnet dissection workflow failed on schema brittleness (nested-array StructuredOutput exceeded the
retry cap); the spec-map was authored directly from the grep function inventory + the validated `main_aqsingle`
layout instead — more reliable, no rework.

## Cross-refs
`docs/main_aqsingle/PLAN-NEW-AQSINGLE-REWRITE.md` · `docs/SYSTEM-LINEAGE-MAP.md` · F-062 (main_aqsingle
cold-oracle 100%, the cross-check) · D-007 · R3/R13/G6.
