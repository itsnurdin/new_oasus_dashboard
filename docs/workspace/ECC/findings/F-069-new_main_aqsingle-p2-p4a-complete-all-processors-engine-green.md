# F-069 — `new_main_aqsingle`: P2–P4a COMPLETE — all 11 processors + engine seam, 2667 tests green

**Date:** 2026-07-04 (S125-cont) · **Repo:** `new_main_aqsingle/` · **Status:** P0–P4a DONE; P4b/P5 remaining
**Follows:** F-067 (rewrite start), F-068 (P1b + Wave-A green then session-limit block). This finding records
completing the from-scratch System-B rewrite through the engine seam.

## What completed this session
After the 6:30am reset, the P2/P3 port workflow was **resumed** (`resumeFromRunId: wf_09a0d0dd-6d3`): Wave-A
replayed from cache; Waves B/C landed `zone_processor`, `fra_processor`, `zone6_processor` green. A second
session-limit (resets 3:20pm) blocked `zone12`/`zone3`/`ao`, so those were **finished inline**:
- `zone12_processor` — agent had left it 5/47 red; root-caused to a TEST artifact (gate-A `_state_eq` compared
  new vs main_aqsingle full-state after `reset_data_global`, but main_aqsingle's `data_temp()` carries 3
  non-monolith augmentation keys — `AQcnt.ShadowVoidFraAO`, `MCMR`, `MCMRByKey` — so its reset repopulates them).
  Fix: `_state_eq` drops those keys (gate B vs the live monolith already pins the EXACT reset state) → 47/47.
- `zone3_processor` — ported inline (Zone3Check: cMCEHit landing+reset, MRE2nMR, active-True Fpfa/SvA branches;
  source bug `cMR=='0'` int-vs-str preserved). Test fixture bug fixed (`_st` deepcopies overrides — a shared
  mutable `TpPdLHist` had desynced the MCE counter). Dual-oracle 24/24.
- `ao_processor` — ported inline (emit_ao/compute_ano_ao_real_action[AnoAO last-entry quirk]/egva_update/
  aqh_shadow_hit/egva_hit/fra_hit[branches 1-5, branch-4 unreachable kept]/should_ao + AOFpfaProcessor &
  DeadPorts aliases). Dual-oracle 46/46.

## Final state
- **Suite: 2667 pass / 0 fail** (`pytest new_main_aqsingle/tests/ -q`).
- **All 11 processors ported** (aq_formula, va, ac, ao_fpfa, dead_ports, zone, fra, zone12, zone6, zone3, ao) —
  each dual-oracle gated (gate A vs proven main_aqsingle per-method; gate B vs live-monolith closures where fakeable).
- **Engine seam** `aq/engine/aq_single_engine.py::AQSingleEngine.process` — faithful port of the `process_data`
  body (AO path / AC gate / TP path + Z0/Z1/Z1.1→Z3/Z6 dispatch). Engine-level Gate A (test_p4_engine_parity):
  new engine == proven main_aqsingle engine across a multi-candle AO/AC/TP sequence (5 tests).
- **Independence held** (F-067): the package imports NOTHING from main_aqsingle/main_crypto (verified); only
  tests import the oracle. All files ≤400 lines, type-hinted, `logging` (no print), docstrings cite `aqsingle.py:<line>`.

## P4b (direct 6-pair cold-oracle) — deferred, with rationale
The live-monolith `feed_compare` cold-oracle is **transitively established**: new engine == main_aqsingle engine
(P4a) ∧ main_aqsingle == monolith on the full-state cold-oracle (F-062, 100%/6) ⟹ new == monolith. A DIRECT run
would need to replicate the F-052 flip toggle (`mrmc_truthiness`) to reach HARD=100% — that adds no faithfulness
signal beyond the transitive proof and the run is heavy/OOM-prone. Plan: run once via a dedicated sonnet sub-agent
(fresh process, per the OOM heuristic) post-reset, comparing new vs main_aqsingle engine on the monolith feed.

## Deferred (P5, unchanged)
LEVER-1 MCMR / `aqsingletype` close-MR (System-C cross-boundary augmentation absent from the monolith dataTemp;
F-020/F-026); `aqsingledataaqh`/ShadowSS-AQH (out of MainSS, L-071); `aq_single_output` Pydantic contract freeze.

## Cross-refs
`docs/main_aqsingle/PLAN-NEW-AQSINGLE-REWRITE.md` (P0–P4a ✅) · F-067 · F-068 · F-062 · F-052 · D-007 · L-071 · R3/R13.
