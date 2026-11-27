---
name: project_new_main_aqsingle_rewrite
description: new_main_aqsingle — from-scratch clean-arch System-B rewrite; P0-P5 COMPLETE, 100% vs monolith on all 6 pairs (2677 tests)
metadata: 
  node_type: memory
  type: project
  originSessionId: cd3a530d-25ec-4589-aa7b-e660a51f89fe
---

> Status note 2026-11-12: this note is the July-2026 rewrite status. The repo is pushed to `itsnurdin/new_main_aqsingle`
> and is the locked System B; current Single Story status (P13-P19, hardcodes, 14 open sheet diffs):
> `docs/workspace/Progress/04-SYSTEM-B-new_main_aqsingle.md`.

`new_main_aqsingle/` is a from-scratch, INDEPENDENT Python clean-arch rewrite of System B
(`reference_main_crypto/modules/cycles/misc/aqsingle.py`, 2105L — the OLDER reference's standalone AQ single
story). User-chosen (2026-07-03). Imports NOTHING from `main_aqsingle`/`main_crypto` (independence, F-067);
the proven `main_aqsingle` is used ONLY as a read-only test cross-check oracle.

**Gate model = dual-oracle:** every processor method is gated (A) vs the proven `main_aqsingle` method
per-method (return + mutated state) AND (B) vs the live-monolith closure (source-extracted + exec'd in a fake
`globalvar_instances` env) where fakeable. Faithful-first: monolith quirks kept verbatim (e.g.
`round_up_two_decimals` rounds to 1dp; Zone3 `cMR=='0'` int-vs-str dead branch; AnoAO last-entry-wins).

**Status (2026-07-04, S125): P0–P5 COMPLETE — Definition-of-Done MET, 2677 tests / 0 fail.** All 11 processors
(state, aq_formula, va, ac, ao_fpfa, dead_ports, zone, fra, zone12, zone6, zone3, ao) + engine seam
(`aq/engine/aq_single_engine.py`, singular `engine`). **P4b (THE gate):** direct live-monolith cold-oracle
`new_main_aqsingle/tests/harness/feed_compare_new_vs_mainaq.py` → **NEW-vs-monolith = 100.00% on the D-007 gate
fields, ALL 6 pairs** (2964 candles/pair, 0 engine errors), WITHOUT any flip toggle — it ports the monolith's
`check_active_mrmc` truthiness directly, so it's monolith-exact where main_aqsingle needs the F-052 flip.
NEW-vs-main_aqsingle is only 64–90%/pair BECAUSE main_aqsingle runs its PRODUCTION is-not-None gate (flip OFF)
which itself diverges from the monolith (F-052) — so new is MORE monolith-faithful than the proven port's prod
gate; run the harness as `python3.10 <harness> <pair> 3000`. **P5:** MCMR/`aqsingletype` (aqsingle.py:391/398)
wired ENGINE-side (`snapshot().MCMR` + `MCMRByKey`; NOT in data_temp so P0 stays exact) + `aq/contract/
aq_single_output.py::AQSingleOutput` Pydantic contract (from_snapshot/to_message, extra=allow, System-C ready).
See F-070. Built via a 4-wave port Workflow (`wf_09a0d0dd-6d3`) that hit the session-limit twice; resumed from
cache + finished inline. Committed workspace-local (no push). `aqsingledataaqh`/ShadowSS-AQH stay out-of-MainSS (L-071). Key gotcha: main_aqsingle's `data_temp()`
carries 3 non-monolith augmentation keys (`AQcnt.ShadowVoidFraAO`, `MCMR`, `MCMRByKey`) — gate-A state compares
must drop them after any `reset_data_global` (gate B pins the exact monolith state). See F-067/F-068/F-069,
`docs/main_aqsingle/PLAN-NEW-AQSINGLE-REWRITE.md`. Distinct from [[project_new_main_crypto_python_refactor]]
(that ports ref2's INLINE AQ; this ports the OLDER ref's standalone aqsingle.py) and
[[project_system_b_repo_and_parity]] (the proven `main_aqsingle` port = this rewrite's oracle).
