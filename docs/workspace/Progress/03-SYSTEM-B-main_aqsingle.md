# 03 — System B: `main_aqsingle` (proven port, vs reference_main_crypto)

> Part of the `docs/Progress/` progress-tracking set (see `00-INDEX.md`). Living document — update on every
> session/deployment/migration/refactor/decision touching this track (see `.claude/rules/progress-docs.md`).
> Status: ACTIVE (proven port, production default) · Last updated: 2026-07-25

## Overview

`main_aqsingle/` is the standalone, proven Python port of `reference_main_crypto/modules/cycles/misc/aqsingle.py`
(2,105 lines) — the **ref1** (older monolith) System-B module. It consumes System-A tracker rows (Kafka
`aq_single_input` in production, CSV in testing) and produces the **AQ Single Story**: `cCycle`, `VA0`/`VA1`/`VA2`,
`Xpip`, zones (Z0/Z1/Z1.1/Z3/Z6), Auto-Close/Auto-Open logic, `GTAtype`, `DomainName`, `FrA`, eGVA.

**Hard rule (unchanged since inception):** must NOT import from `main_crypto/aq/`. The only permitted external
references are the read-only spec (`reference_main_crypto/.../aqsingle.py`) and the golden reference
(`reference_static_data_aqsingle/`).

### Architecture

| Path | Role |
|---|---|
| `main_aqsingle/aq/engines/aq_single_engine.py` (461 lines) | Core orchestrator — `AQSingleEngine.process()` returns a **deepcopy** of state (immutability) |
| `main_aqsingle/aq/processors/zone_processor.py` (574) | Z0/Z2 + reset |
| `main_aqsingle/aq/processors/zone12_processor.py` (482) | Zone 1/1.1 |
| `main_aqsingle/aq/processors/fra_processor.py` (431) | FrA / SvA |
| `main_aqsingle/aq/processors/ao_processor.py` (382) | Auto-Open |
| `main_aqsingle/aq/processors/va_processor.py` (299) | VA0/VA1/VA2 counters, cCycle, MR/MC lock |
| `main_aqsingle/aq/state/aq_single_state.py` | verbatim port of `dataTemp()` (`aqsingle.py:41-151`) |
| `main_aqsingle/tests/` | 838+ tests, `conftest.py`, `integrity_check.py` (47 rules) |

Total processors + engine ≈ 4,330 lines — no file decomposition needed (all under the 800-line ceiling).

## Timeline & Milestones

- **B1–B14** — core engine (VA counting, Xpip, zones, AC/AO).
- **B15** — infrastructure (git remotes, import repair, parity suite paths).
- **B16–B27** — integration tests, emission sites, Nx cross codes.
- **B28** — Site B wiring in 6 dispatch branches + track-creation hook.
- **B29–B36** — cycle-timing chase + FIX-10/FIX-11.
- **B33 / Session 120 — LEVER-1 RESOLVED.** `mrc_end_data` (the AQ-position close counter / MCMR, prefixes
  0/2/4/5/6; port of `aqsingle.py:270-297` at `aq/processors/aq_formula.py:176-221`) wired into
  `AQSingleEngine.process()`: computed in the `process_orders is not None` branch (port of `aqsingle.py:391/398`)
  as `MCMR = f"{mrc_end_data(aq_data, rrpz=None)}*{aq_data['tpaction'][0]['id_mag'].split('-')[0]}"`. Exposed in
  `snapshot()` via `state["MCMR"]` (per-candle transient, reset at `process()` entry) and
  `state["MCMRByKey"]` (ledger keyed `f"{candle}|{cMC-id}"`). TDD: `test_b33_lever1_mcmr_wiring.py` (6 tests);
  suite 838/0, integrity 47/47. This makes `main_aqsingle` the **System-B owner of the close-MR / "aqsingletype"
  column** that System A intentionally defers (F-020/F-026 — see `.claude/rules/main_crypto.md` §Parity Scope).
  Not yet consumed by a downstream A+B row-assembler (System-C cross-boundary join; field is ready for it).
- **Session 94–98 (P0–P3)** — new cold-start parity harness built (`compare_vs_reference.py`), baseline measured
  (300 rows × 6 pairs: 269 aligned/14.9%, 24 exact/1.3%; positive control peth 19.4% exact at `cCycle=None`,
  F-005), top blockers ranked (B1 A-side row alignment, B2 action-string vocabulary, B3 state init/VA counting —
  **CLOSED** via F-007 fresh-engine replay), test-collection errors fixed (P3, 839 passed/0 errors).
- **2026-06-23 — D-007 decision (parity-target redefinition, THE pivotal decision for this track).** Council
  process (F-047 "fixture-replay fragile, live harness is the oracle") redefined the gate: **cold B-vs-monolith
  is THE gate**; the warm-CSV `compare_output.py` route (~46-68%) is a **diagnostic only**, never blended into a
  headline number. Keep the April-faithful `is not None` gate — **do NOT adopt the June `checkActiveMRMC`
  truthiness** (a regression, S65). Report THREE non-fungible numbers: (a) warm-CSV diagnostic, (b) cold
  B-vs-monolith faithfulness (the real target), (c) live A→B (capped by System-A parity).
- **2026-06-24/25 (S121, cont-7→23) — the F-043 "coupled lock-state cluster" investigative arc.** See "Key
  Investigative Arcs" below for the full blow-by-blow; this is the longest and most important debugging arc for
  this track. Concludes with **F-053/F-054 landmark**: 100% faithful to the monolith on ALL 6 pairs.
- **2026-07-02 (S123) — F-062, MISSION #1 CLOSED.** Full-state cold gate widened from peth-only/12-field to
  **all 6 pairs × ~71 leaf state fields** at full row count — **100% on every pair** (see Current Parity Status).
  Test ladder: L2 47/47, L3 peth prod gate 14/14, L1 890/7-failed (the 7 reds were pre-existing out-of-scope
  System-A TDD-RED scaffolds, later dispositioned via `@pytest.mark.skip`, F-063 — not a System-B regression).

## Key Investigative Arcs

### The F-043 cluster (S121, Phases A→E) — the central debugging saga for this track

Five-phase investigation into a cluster of interrelated System-B divergences, run against the **cold oracle**
(authentic TPAction, per the D-007 reframe) rather than the warm-CSV ceiling. Each phase avoided a "wrong fix"
before landing the real answer:

1. **F-050 (Phase A/B)** — keystone pinned to ONE candle (peth idx 2531, Z0/TP): `checkActiveMRMC` engine
   `is not None` (April-faithful, correct per D-007/S65 history) vs June-monolith **truthiness** on `cMR-id=0`.
   Z3/Z1 Xpip/VA1 gaps are **documented FLOOR drift**, not bugs. **4th wrong-fix avoided** (do NOT adopt June
   truthiness — it regressed −71 points when tried, S65).
2. **F-051 (Phase D/E)** — cold-oracle gap fully decomposed via a reverted truthiness-flip experiment: Z1/Z1.1/
   Z3/Z6 = 100% **B26.1 version drift** (System B is faithful to the April golden; the cold-oracle runs
   themselves drifted in June). Z0 residual = `cMR-id` lock-lifecycle only (~892, non-cascading) — the sole
   remaining non-drift candidate. **5th and 6th wrong-fixes avoided.**
3. **F-052 (Phase D coverage)** — extended to ALL 6 pairs / 3 platforms: `checkActiveMRMC` drift is
   **universal** (cluster + SVAcnt; flip-proven on peth/pbtc/fxeth). System B faithful to April; gate 14/14
   throughout, no production code changed.
4. **F-053 (flip-corrected multi-pair gate)** — built `test_feed_compare_multipair.py` with the B26.1 drift
   neutralized (test-only `_MRMC_GATE_TRUTHINESS` toggle; **production keeps `is not None`**, D-007) +
   authentic-OA feed: **all 6 pairs = 100.00% exact-row** (9964/9964 each). The fxeth "catch" and the Z0
   `cMR-id` residual were **both** the same harness OA-reconstruction artifact (`proc[OA]` always non-None vs
   monolith's `order.OA()`-can-be-None) — **not System-B bugs**. **7th wrong-fix avoided.**
5. **F-054 (landmark) — System B 100% faithful to monolith on ALL 6 pairs.** Full-state cold-compare extended
   to **every common leaf state field** (~71 paths, not just the 12 output fields): peth 698177/698177 = 100%,
   all 6 pairs PASS. Only engine-only fields are `MCMR`/`MCMRByKey` (LEVER-1) + `ShadowVoidFraAO`; **zero
   mono-only fields**. Gate strengthened to 18 passed (6 pairs × 3 tests).
6. **F-055 — output-row / `aq_single_output` contract VERIFIED by equivalence.** Monolith trace shows the
   emitted `aqsingledata` column = `deepcopy(MainSS.AQglobal)` verbatim, no projection. VALUES (F-054) +
   EMISSION (no projection) + SCHEMA (`test_output_contract.py`, 3 pass) ⇒ emitted output-row payload ==
   System-B snapshot, all 6 pairs.

**Net for the whole F-043 arc:** 7 wrong-fixes avoided across the investigation; production engine code was
**never changed** during the entire multi-session chase — the answer was "the port is already correct, the
test harness / golden data had drifted," not "fix the code."

### F-062 — MISSION #1 CLOSED (S123, 2026-07-02)

Widened the cold gate from peth-only to **all 6 pairs × ~71 leaf state fields at full row count** (memory-safe
per-pair on 16GB):

| Pair | exact-row | all-state leaf | below100 | HARD | b_errors |
|------|-----------|----------------|----------|------|----------|
| aeth | 9964/9964 | 697480/697480 | `{}` | 100% | 0 |
| abtc | 9964/9964 | 697480/697480 | `{}` | 100% | 0 |
| peth | 9964/9964 | 698177/698177 | `{}` | 100% | 0 |
| pbtc | 9964/9964 | 697480/697480 | `{}` | 100% | 0 |
| fxeth | 9964/9964 | 698095/698095 | `{}` | 100% | 0 |
| fxbtc | 9964/9964 | 699732/699732 | `{}` | 100% | 0 |

Committed gate = 18 passed (3 tests × 6 pairs). The D-007 (a) warm-CSV diagnostic remained unchanged at
aeth 68.4 · abtc 53.1 · peth 55.1 · pbtc 47.8 · fxeth 46.4 · fxbtc 54.2 (structurally capped by F-001/F-010/
F-047 — never expected to reach 100%, see `09-PARITY-RESULTS-CURRENT.md`).

## Current Parity Status

- **Cold B-vs-monolith oracle (D-007 gate, THE number):** **100% / 6 pairs** on HARD fields, holding across
  ~71 leaf state fields (F-062). Harness: `python -m pytest main_aqsingle/tests/test_feed_compare_multipair.py -q`.
- **Warm-CSV diagnostic** (`compare_output.py` vs `reference_static_data_aqsingle`): ~46-68%/pair — **not a
  gate**, structurally capped by warm-EMA (F-001) + uuid MC_id (F-010) + lossy feed reconstruction (F-047).
- **Live A→B** (informational, System-A-capped, F-035): tracks whatever `main_crypto`'s current 5-col parity is.
- System-B parity is **capped by System-A track-creation timing** — always chase System-A divergences first
  (L-155/L-156) when a live A→B number looks wrong.

## Non-Obvious Facts

- AC gate (`aqsingle.py:1972`) fires **BEFORE** `_single_story()` computes zone: `cCycle=None` during the
  11-17h window with non-None `process_orders` is **correct**, not a bug (L-167).
- `4xn2ndC` always clears `TpPdLnum` in the adjacent AQlogicAC row (MCEND reset, L-167).
- `aq_snapshot` has **no** `TpPdLnum` field — cannot derive TpPdL state from it alone (L-168).
- Site-B close rows come from `_emit_close_row()` — check `_has_site_b_ac` before debugging AQlogicAC
  mr/tppdlnum issues (L-169).
- `aqsingledataaqh` = **ALWAYS NULL** (source commented out at `reference_main_crypto/__init__.py:1834`).
- `aqsingledata` = the `ShadowSS-AQH` instance feeds the `MainSS` slot (**SWAPPED** at that same line) —
  `main_aqsingle` replicates this per-row via `AQSingleEngine.process(tracker_row)`.

## Cross-References

- `.claude/rules/main_aqsingle.md`, `docs/ECC/planning/main_aqsingle.md`
- Findings: F-020, F-026 (System-B boundary with main_crypto) · F-039..F-058 (F-043 cluster + predecessors) ·
  F-062 (100% cold gate) · F-001/F-010/F-041/F-047 (why the warm-CSV diagnostic is capped)
- Decision: D-007 (`docs/ECC/DECISIONS.md`)
- `docs/REFACTOR-DOCS-AND-REPORTS/02-REFACTOR-TRACKS.md` (Track 2), `05-PARITY-RESULTS.md` (§F1.5, §F2)
- Sibling track: `04-SYSTEM-B-new_main_aqsingle.md` (the independent from-scratch rewrite that cross-checks
  this port)
