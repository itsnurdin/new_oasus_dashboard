# 04 — System B: `new_main_aqsingle` (from-scratch rewrite, vs reference_main_crypto)

> **2026-11-22 restructure:** the flat module folders were regrouped by business meaning (A `domain/{signals,vocabulary,state,tracking,cycles}` + `domain/routes/{model,buy,f02_f03,magnetic}`, B `aq/processors/{foundation,aq_math,triggers,zones,label_families,cycle_day}`, C `aqset_story/processors/{rt_candidate,set_egva,rtq,interrupts,lockouts,set_prio,set_accounting,sp_scan}`). Old paths in dated reports below are history; the old-to-new maps are `new_main_crypto/docs/architecture/module-path-map.md`, `new_main_aqsingle/aq/processors/README.md` and `new_main_aqset_story-/aqset_story/processors/README.md`.

> Part of the `docs/Progress/` progress-tracking set (see `00-INDEX.md`). Living document — update on every
> session/deployment/migration/refactor/decision touching this track (see `.claude/rules/progress-docs.md`).
> Status: ACTIVE — Definition-of-Done MET (2026-07-04/05), wired as a selectable production engine ·
> Last updated: 2026-12-04 (P29, D-13; VM reload #28; earlier the same day P27 / P28, D-10 / D-11, reload #27 + 086 / 087)

## Overview

`new_main_aqsingle/` is an **independent, from-scratch** clean-architecture rewrite of the **same** ref1 spec as
`main_aqsingle` — `reference_main_crypto/modules/cycles/misc/aqsingle.py` (2,105 lines). **User decision,
2026-07-03:** build a second, greenfield implementation whose value is that it must independently agree with
BOTH the live monolith AND the already-proven `main_aqsingle` on the cold oracle (a double cross-check), rather
than reuse or patch the existing port.

**Independence (F-067):** imports **nothing** from `main_aqsingle/` or `main_crypto/` — the proven `main_aqsingle`
is used **only** as a read-only test-time cross-check oracle, never as a dependency. This is the defining
architectural property of this track; it is what makes the dual-oracle gate meaningful.

### Gate model — dual-oracle

Every processor method is checked two ways:
- **Gate A** — vs the proven `main_aqsingle` method, per-method (return value + mutated state).
- **Gate B** — vs the live monolith, via source-extracted closures executed in a fake
  `globalvar_instances._FakeGV` environment (fakeable methods only).

**Faithful-first (R5/G6):** monolith quirks are kept verbatim rather than "cleaned up" — e.g. `round_up_two_decimals`
rounds to **1 decimal place** (not 2, matching the spec exactly), the Zone3 `cMR=='0'` int-vs-str dead branch is
preserved as dead code (not removed), and `AnoAO`'s **last-entry-wins** quirk is replicated rather than "fixed."

### Architecture (package layout)

`new_main_aqsingle/new_main_aqsingle/aq/` — **11 processors** + 1 engine, all ≤400 lines:

| Module | Role |
|---|---|
| `state/aq_single_state.py` | verbatim port of `dataTemp()` (`aqsingle.py:41-151`) |
| `processors/aq_formula.py` | pure helpers — `AQfn`, `SingleStory`, `MRNumCheck`, `AQNumCheck`, `MRCEnd_data`, `round_up_two_decimals` |
| `processors/va_processor.py` (223) | `AQSingleCycleCheck`, `CycleChange`, `AQStartValidation`, `VA2Validation`, `checkActiveMRMC`, `setlockIDMRMC` |
| `processors/zone_processor.py` | Z0/Z2 + `resetDataGlobal` |
| `processors/zone12_processor.py` | `Zone12Check` (reset_data_global + check_zone12, 395 lines) |
| `processors/zone3_processor.py` (132) | `Zone3Check` — port of lines 1346-1414 |
| `processors/zone6_processor.py` | `Zone6Check` / eGVA / vGVA |
| `processors/fra_processor.py` | `FrAlogic`, `ValidFrAPreCheck`, `EZregSVAFlag`, `FirstAOFrAHit` |
| `processors/ac_processor.py` (693) | Auto-Close |
| `processors/ao_processor.py` (303) | `AnoAO`, `egva_update`, `aqh_shadow_hit`, `egva_hit`, `fra_hit`, `should_ao` |
| `processors/ao_fpfa_processor.py` (142) | Fpfa + BTSP/ATSP variants |
| `processors/dead_ports.py` (100) | dead-code ports kept for fidelity |
| `engine/aq_single_engine.py` | `AQSingleEngine.process()` — faithful port of `process_data` body |
| `contract/aq_single_output.py` | `AQSingleOutput` Pydantic contract (System-C ready) |

## Timeline & Milestones — the P0→P5 port

| Phase | Scope | Result |
|---|---|---|
| **P0** | Scaffold + `data_temp()` state-parity | ✅ byte-identical to live monolith (3/3 tests) |
| **P1a** | `aq_formula.py` pure helpers | ✅ 122 grid tests vs live monolith |
| **P1b** | `va_processor.py` | ✅ 223 dual-oracle tests (gate A vs main_aqsingle per-method, gate B vs live-monolith closures) |
| **P2** | `zone`, `zone12`, `zone3`, `zone6` processors | ✅ all 4 dual-oracle green |
| **P3** | `ac`, `ao_fpfa`, `dead_ports`, `fra`, `ao` processors (**all 11 processors done**) | ✅ dual-oracle green |
| **P4a** | Engine seam `AQSingleEngine.process` | ✅ engine-level Gate A: new engine == proven `main_aqsingle` engine over a multi-candle AO/AC/TP sequence (5 tests) + wiring smoke — **2667 tests total** at this point |
| **P4b** | Direct 6-pair live-monolith cold-oracle (`feed_compare_new_vs_mainaq.py`) | ✅ **NEW-vs-monolith = 100.00% on the D-007 gate fields, ALL 6 pairs**, 2964 candles/pair, **0 engine errors**, **no flip toggle needed** |
| **P5** | MCMR/`aqsingletype` wiring + `aq_single_output` Pydantic contract | ✅ MCMR wired engine-side (`snapshot().MCMR`/`MCMRByKey`; `data_temp` stays monolith-exact so P0 still holds) + `AQSingleOutput` contract (`from_snapshot`/`to_message`, `extra=allow`, System-C ready). **Suite: 2677 pass / 0 fail.** |

**✅ DEFINITION OF DONE MET (2026-07-04/05, commit `a7eacec` + docs).** All 11 processors + engine ported;
cold-oracle 100% vs the monolith on all 6 pairs; `aq_single_output` contract frozen; 2677/0 tests; F-067→F-070.

### The P4b/P5 finding in detail — why this track is *more* monolith-faithful than the proven port

`new_main_aqsingle` ports the monolith's `check_active_mrmc` **truthiness** directly (rather than
`main_aqsingle`'s production `is not None` gate). The consequence: on the direct cold-oracle,
**NEW-vs-monolith = 100.00%** on every pair with **zero flip toggle**, while **NEW-vs-`main_aqsingle`** is only
**64-90%/pair** — this lower number is *not* a defect in the new rewrite. It exists **because**
`main_aqsingle`'s own production gate diverges from the monolith (the well-documented **F-052** `checkActiveMRMC`
drift on the ref1 track, D-007's "B26.1 version drift"). By transitivity — new≡monolith (F-070) ∧
`main_aqsingle`≡monolith-with-flip (F-062/F-053) — the two ports agree with each other exactly where the flip is
applied, and this rewrite needed **no flip at all** to reach 100%.

### How the port got done — session-limit handling

Initial P2/P3 fan-out (workflow `wf_09a0d0dd-6d3`) hit the account session-limit **twice** (2026-07-04, ~6:30am
and ~3:20pm resets). Resumed once from cache (`resumeFromRunId`), then `zone12` (fixed 5 pre-existing red — a
test-oracle artifact from augmentation keys, not a port bug), `zone3`, `ao`, and the engine seam were finished
**inline**. See F-068 (the block) and F-069 (the P2-P4a completion record).

## Faithful-First Philosophy — concrete examples preserved

- `round_up_two_decimals` rounds to **1 decimal place** (matches the monolith's actual behavior, not the more
  "sensible" 2dp a clean rewrite might default to).
- Zone3's `cMR=='0'` comparison is an **int-vs-str dead branch** in the monolith — kept as dead code rather than
  fixed, per faithful-first (L-071/G6).
- `AnoAO`'s **last-entry-wins** quirk (iterating orders and overwriting rather than short-circuiting) is
  replicated verbatim.
- `ShadowSS-AQH`/`aqsingledataaqh` remain formally **out-of-MainSS** (never wired into the primary state path) —
  matches the monolith's own dead `__init__.py:1834` commented-out capture (L-071).

## Current Status

- **ACTIVE**, DoD met. Wired into the live A→B pipeline as a **selectable engine** via the `AQ_ENGINE` env
  toggle (`AQ_ENGINE=new_main_aqsingle`, commit `57772f9`, in
  `pipeline_runs/may_2025_A_to_B/run_a_to_b_may2025.py` and
  `pipeline_runs/may_2025_A_to_B/tools/replay_A_into_B.py`) — **verified 0 diffs vs the `main_aqsingle` baseline**
  on the live pipe (peth spot-check, all A+B columns).
- Latest cold-oracle parity: **100% / 6 pairs vs the ref1 monolith**, 0 errors (F-070).
- Test suite: **2677 pass / 0 fail**.

### `refactor_aqsingle/` naming confusion — clarified, not a duplicate

`refactor_aqsingle/` is **unrelated** to this rewrite despite the similar processor filenames
(`va_processor.py`, `zone3_processor.py`, etc. appear in both). It is a **4-line re-export shim** —
`refactor_aqsingle/aq/__init__.py` literally documents itself as *"shim package re-exporting from
`main_aqsingle.aq`"*, and every one of its processor files is a 4-line stub
(`from main_aqsingle.aq.processors.X import ...`). Total ≈47 lines across 8 files, zero independent logic — vs
this track's 2,982 lines of real logic across 11 processors. No overlap of effort; safe to ignore when reasoning
about System-B rewrite progress.

## Cross-References

- Findings: F-067 (independence declared) · F-068 (P1b green, P2/P3 session-limit block) · F-069 (P2-P4a
  complete) · F-070 (P4b/P5 complete, 100%/6 + contract) · F-071 (wired into A→B pipe, served on `:3000`)
- Plan: `docs/main_aqsingle/PLAN-NEW-AQSINGLE-REWRITE.md` (full function-inventory map, 46 defs, phase table)
- `docs/REFACTOR-DOCS-AND-REPORTS/02-REFACTOR-TRACKS.md` (Track 3), `05-PARITY-RESULTS.md` (§F1.5)
- Sibling track: `03-SYSTEM-B-main_aqsingle.md` (the proven port this rewrite cross-checks against)
- Pipeline integration + dashboard serving: `06-PIPELINE-INTEGRATION-AND-DASHBOARD.md`

## 2026-10-25 — P8: trading-day reset + IndexError fix (Single Story, Sept 4–5 check)
- Finding (local only, no VM): replay B state latched into `DomainName='SvAFrAZone'` / `GTAtype='regSVA'` from 2026-09-02 04:57 (PETH: 2203/2262 rows) because (a) `ao_processor.py:189` (port of `aqsingle.py:1868-1871`) returns early forever while DomainName==SvAFrAZone and GTAtype!=FrA-Hit, and (b) the only reset (`resetDataGlobal`, `aqsingle.py:1314`) needs cMCEHit in Z3/Z6/Z1.1, never reached. B also started cold with 6 `IndexError` rows (PETH 1 Sep 18:00–18:13; AETH 31, FXETH 30).
- IndexError cause: replay `OrdersAccumulator._open` stored `TpPdLData.time == ''` when the open row's `TpPdLtime` was blank (the TpPdL of a cycle is per-MC; an earlier row of the same MC carried it) → `check_zone02` → `detect_zone_offset('')`. Fix: carry-forward of the last non-empty `TpPdLtime` per `MC_id` (`refactor_crypto/aq/orders/accumulator.py`, tests `refactor_aqsingle/tests/test_orders_accumulator.py::TestTpPdLCarryForward`). Result: 0 B errors on all 6 pairs.
- P8 day reset (user 2026-10-25: "reset every 17:00, except while the cycle is still running / MC has not hit cMCE yet"): `aq/processors/day_reset.py::DayResetTracker` + `AQSingleEngine.process` wrapper (`day_reset=True` default; `False` = monolith-faithful, used by the cold-oracle parity tests because the monolith has no 17:00 reset). Rule: at the first row of a new 17:00-17:00 cycle day the state resets to `data_temp()` unless an MC is running (no MCEND yet); then the reset waits for that MC's MCEND and applies from the next minute (the MCEND minute may hold several rows). Engine-side ledgers (`_mc_first_seen`, `_premce_emitted`, `_mcmr_by_key`) are kept. Tests `tests/test_p8_day_reset.py` (7). Suite 2706 pass.
- Effect on PETH 4–5 Sep: rows 17:03–19:36 (previous-day MC still running at 17:00) keep the previous state; from 21:55 the state is fresh (Z0) and evolves (`Invalid VA0/Xpip-VA0SP` 23:45, `Xpip-VA0/FSP` 00:55, `FrA-N/FHR` from 01:01). PostZone single-action labels (blue-vgva-hit, cmce hit, 1sp cmce, FrA/FSP, VA1/VA2, AQH, #N-postMCE) are still NOT produced — next step.
- Column note: `SingleAction` is the engine snapshot key (new, 2026-10-22/23) written to CSV column `SingleAction`; `AQGTAtype` shows it when set (override), else the engine GTAtype (`AQGTAtype_engine`).

## 2026-10-25 (b) — P9: VA0 init retired, reset merged into new-cycle start, display columns
- **Where the old values came from** (PETH 4–5 Sep): `GVA-ResetPost/GVA-ResetPre` = System-A inline AQ pass (`new_main_crypto/aq/aq_pass.py:228-243`, from `reference_main_crypto2/.../__init__.py:3595-3612`), passed through when B had no GTAtype; `Invalid VA0` / `Xpip-VA0SP` / `Xpip-VA0` = B `zone_processor.check_zone02` Z0 VA0-init branch (port of `aqsingle.py:913-966`, vGVA_Flag Z0 rule: ≥14.5 or PreTotal≥25 → eGVA; 5≤AQ<9 True; 9≤AQ<20 False; AQ<10 Retry).
- **VA0 init retired** (user): `zone_processor.VA0_INIT_ENABLED = False` (code kept, flagged; the monolith-oracle tests turn it ON via `tests/conftest.py`). While OFF the Z0+Xpip None branch returns False and writes nothing. Tests `test_p9_retire_va0_and_display.py`.
- **Reset merged into the start of the new day's cycle** (user): `DayResetTracker` still decides *when* (17:00 boundary, deferred to MCEND), but the state reset is now applied by the engine on the first TP-path row of the new trading day (right where `AQSingleCycleCheck` sets cCycle None→Z0), not on AO rows (`test_p8_day_reset.py`).
- **Display columns** (output layer, `aq/processors/display_columns.py`, used by `gen_full_columns_csv.py`): `DomainName='prezone'` in the PreZone (17:00–00:59); `AQGTAtype` = local label (preAQ / general-preMCE / `preAQ | general-preMCE` …) else `eGVA` else `preZone` in the PreZone else B's own GTAtype in the PostZone. Raw values: `AQGTAtype_engine`, `B_GTAtype`, `B_DomainName`.
- **Open finding**: the replay accumulator keeps the ended MC's last order as "current order" after its MCEND (PETH 21:55–23:42: order of MC e4e776ac, TpPdL 16:37); fix = drop an MC's orders at its MCEND (not done yet). Suite 2719 pass.
- **Correction (user 2026-10-25)**: the P9 columns are B-ENGINE output, not a CSV display layer: snapshot keys `AQGTAtype` (label / eGVA / preZone / B GTAtype) and `DomainNameDisplay` (`prezone` in the PreZone) added to `AQSingleEngine.snapshot()` + contract; `gen_full_columns_csv.py` only copies them. Raw A rows (`rows_sept_nmc`) are never modified; raw B values stay in `B_GTAtype` / `B_DomainName`. Standing workflow: after every B-logic change run `sept_runners/refresh_sept45_check.sh` and republish the PETH artifact. Suite 2722 pass.
- **2026-10-25 (c) GVA-Post retired + 01:42 AQH root cause (PETH 4–5 Sep)**: `GVA-Post` GTAtype label retired for the PostZone (`zone12_processor.GVA_POST_LABEL_ENABLED=False` → GTAtype None; the internal `vGVAFlag=='GVA-Post'` sentinel is untouched; oracle tests turn it ON). Root cause of the wrong `AQHValid/FSP` at 09-05 01:42: with the VA0 init retired no DomainName is ever set in the PreZone, and the monolith gate `cCycle and DomainName not None` (aqsingle.py:1987) kept the cumulative preAQ `PreTotal` at 0 → route became **pink** at 01:01 → pink vGVA rule returned None (eGVA) → cCycle Z6 → `zone6_processor` Z1.1 AQH path → `AQHValid`. Fix: while `VA0_INIT_ENABLED` is False the gate is `cCycle` only (PreTotal now 2.29 → 3.46 → 8.92 = the four preAQ), route stays **blue**, 01:42 → `Xpip-BV1SS`/`VASP-2` (blue rule: PreTotal 8.92 + 2.74 ≥ 9.5 but AQ < 5.5 → vGVA False). Sheet says `blue-vgva-hit` → the sheet's blue vGVA rule differs from the ported `aqsingle.py:1019-1025` (needs AQ ≥ 5.5): rule from the user needed. `cMCEHit` landing (sheet `cmce hit`) not detected at 01:42 either. Suite 2726 pass.
- **2026-10-25 (d) Blue VA1 vGVA rule from Lucid** (user: gsheet/Lucid is the truth; doc "Copy of Horokono" `7d4d5eba-4df4-4540-b1e5-6b31e9859e7c`, page 3 "Stage 4 ::: SingleStory Characters", box "Blue VA1 vGVA convert"): *If |preAQ < 9.5| and |preAQ + VA1 xPip >= 9.5| → Post Blue vGVA convert xPip (enter FrA cMR, else FrA nMR). If |preAQ + VA1 < 9.5| and |VA1 >= 5.5| → eGVA[xPip]. If |preAQ >= 9.5| → needs |VA1 >= 5.5| for vGVA, else void vGVA convert → Shadow Blue VA1 (LockoutVA2SP). If |VA1 < 5.5| and |preAQ + VA1 < 9.5| → Shadow Blue VA1. Blue VA1 >= 89.5 → eGVA.* The ported monolith (`aqsingle.py:1019-1025`) differs only in one case: preAQ < 9.5, preAQ+VA1 ≥ 9.5, VA1 < 5.5 (monolith False, Lucid True). Implemented as `zone_processor.BLUE_VGVA_LUCID_RULE` (default ON; monolith-oracle tests turn it OFF). The 89.5 eGVA branch is NOT implemented yet. Result PETH 09-05 01:42: `Xpip-blue-vGVA` / `FSP`, vGVA True, route blue, PreTotal 8.92 (= 1.14+1.15+1.17+5.46). Still open: `cMCEHit` landing at the MCEND (sheet `cmce hit`) is not detected, so the next MC (09:51) still runs on the previous MC's state. Suite 2733 pass.
- **2026-10-25 (e) P10 OrdersFeed + P11 event labels (PETH 5 Sep 01:42 `cmce hit`)**. Root cause why `cMCEHit` never fired in the replay: the legacy accumulator fed `aq_data.tpaction[0]` = the FIRST TP event with `cMP == lMP == MR`, so `MRNumCheck` never returned 6. MR numbering (monolith hardcode `cMP 3 / lMP 2` ends an MC; `MRNumCheck` delta==1 → lMP+4): MR1END→(1,0)→4, MR2END→(2,1)→5, MCEND→(3,2)→6=cMCEHit. New standalone feed `new_main_aqsingle/aq/feed/orders_feed.py::OrdersFeed` (used by `replay_A_into_B.py` and `gen_full_columns_csv.py` when `AQ_ENGINE=new_main_aqsingle`): MR-end events taken from the CLOSE row (so B sees AQ and the MR-end in one call, newest-first, active MC only); orders opened by every entry row (BA/SA/FSA) and closed by the matching exit row (removed at the next row); ended MC's orders/TPAction dropped after the MCEND minute; TpPdL-time carry-forward per MC. Raw A rows untouched (md5 of `rows_sept_nmc/peth_V5_maincrypto.csv` = 8d02ce12…). Labels (gsheet naming as the standard) from B's own transitions: `aq/processors/event_labels.py` → `blue-vgva-hit` (blue route, vGVA turned True + new VA1 xPip) and `cmce hit` (cMCE landing this candle with positive AQ — provisional); both at the same candle → `blue-vgva-hit | cmce hit`. PETH 4–5: 5 of 6 sheet actions match (4× preAQ + 01:42 both); open: `1sp cmce` (10:22, void MC, AQ 0.0). Regression guard: preAQ vs sheet 71/76 and general-preMCE 11/11 unchanged. Suite 2747 pass.
- **2026-10-25 (f) P12 `1.SP cMCE` (PETH 5 Sep 10:22 `1sp cmce`) — PROVISIONAL.** Lucid (doc `7d4d5eba-…`, read by a subagent) does NOT define "1.SP cMCE": p.3 only defines S.Prio levels ("O S.P [xPip/MCE trigger] req. hit strict post 01:00", "1 S.P [xPip FrA, ISOreg-SVA MR1, Safe-SVAMR1, SVA MR1FA, fpFA, NV, fpFA-FrA]") and p.2 uses "1.SP cMCE" as an undefined Set marker ("Set>=1ct. 1.SP cMCE [from non-eGVA chart]", "include off 0.SP-xPip or 0.SP-pink/BlueMCE"); no time window, no ordering, nothing about a void MC. The monolith `aqsingle.py` has no 1.SP concept (only `MCEPostZone` landing counter). Rule implemented from the gsheet (`aq/processors/mce_labels.py`): the 2nd distinct MC end (`MR=='MCEND'`) of a chart in the strict PostZone of one 17:00–17:00 cycle day, non-eGVA chart; row-driven (a void MC has no order). Sheet check, Sept 4–10: 9/9 listed `1.SP cMCE` rows reproduced (recall 100%) but 15 extra labels (precision 9/24): the extras are mostly MC ends with a NEGATIVE close AQ (−1.4 … −44.6) or late in the day (13:47–15:03); listed ones all have AQ ≥ 0 (0.0/17.0/15.06/2.46) or no close and end before 12:31. Candidate discriminators (AQ ≥ 0 at the MCEND, hour < 13) NOT applied — not supported by Lucid, need the user's rule. Suite 2751 pass; PETH 4–5 now 6/6 sheet actions.
- **2026-10-25 (g) P12b cMCE family** (user: "label cmce ada beberapa tipe — 1sp/0sp, cmce hit, #1postMCE, #2postMCE… cek dan validate"). Sources: sheet (all 6 blocks), WhatsApp chat Adrian (26/03/24: "XPip or postMCE, whichever trigger hits first; if no xPip you will have blue or pink MCE depending on yes/no +preAQ"; 22/09/24: "There is no xPip if pink MCE hits", "postMCE#2 is a 1SP cMCE", "eGVA 0SP detection is taken care of by #1postMCE"; 27/09/24: marker counting is restricted to MCE from eGVA charts, non-eGVA charts play within their own 0SP/1SP; 23/04/26: "1.SP cMCE is not part of flowchart logic. That is in addition", read the single-story tab), Lucid (no definition of these terms). Taxonomy of the strict-PostZone MC end per chart per cycle day (n = ordinal): **eGVA chart** n=1 `#1-postMCE marker`, n=2 `#2-postMCE marker`; **non-eGVA** n=1 `cMCE` when the MC had an xPip (also one at the cMCE minute; block-1 spelling `cmce hit`) else `0.SP Blue MCE` (route blue = +preAQ) / `0.SP pink MCE`; n=2 `1.SP cMCE`; later none. PreZone: `general-preMCE` (done), `#1-preMCE marker` (not yet). Implemented `mce_labels.cmce_family_label` + engine (void MC labelled on its tracker row, MC with an order on its close row, after dispatch, per-MC xPip set). Sheet check 4–10 Sep (complete sheet cells only): `1.SP cMCE` 9/9, `0.SP Blue MCE` 3/3, `cMCE` 13/15 (misses: ABTC 6 Sep 05:28 — A MCEND is 05:57, 29 min off; PBTC 8 Sep 04:48 — B did not see the Blue vGVA xPip), `#postMCE marker` 0/14 (needs eGVA detection). False positives: all but ~7 are eGVA-chart events (labelled by the engine as 0.SP/1.SP/cMCE because eGVA is not detected yet); the rest are late-day MC ends (13:26–16:29) the sheet does not list. Open: eGVA detection (VA2 + eGVA trigger: Lucid "|VA2+VA1+preAQ >= 10 and < 20| → VA2-FrA; >= 20 → void VA2-FrA and Set-eGVA"; ported `validate_va2` cannot reach it), late-day rule, `#1-preMCE marker`. Suite 2752 pass.
- **2026-10-25 (h) P13/P14 eGVA via the Lucid VA2 rule + naming of sheet blocks 2–6.** Labels renamed to the blocks 2–6 spelling: `Blue vGVA xPip` (was `blue-vgva-hit`), `ShadowBlue VA1`, `RT Blue VA2 normal xPip [turn eGVA trigger]`, `pink normal xPip turn eGVA trigger`, `preAQ turn eGVA trigger`, `cMCE`, `0.SP Blue|pink MCE`, `1.SP cMCE`, `#N-postMCE marker`. **Blue VA2 per Lucid (`zone12_processor.LUCID_VA2_RULE`, oracle tests OFF):** after a Shadow Blue VA1 (vGVA False) the chart enters the VA2 search (VA1 kept, its xPip void); the next positive blue close is the VA2 xPip: `preAQ + VA1 + VA2 >= 20` → eGVA trigger (vGVA None, cCycle Z6, `sete_gva_status`); `10 <= sum < 20` → valid normal VA2 (`VA2-Hit`, FSP); `< 10` → void (`VA2-SP`). The ported monolith `validate_va2` voided VA1 immediately and could not reach the ≥ 20 branch. **preAQ eGVA trigger** (Lucid VA0 box "|preAQ >= 15p| or |preAQ Sum >= 25p|"): the first preAQ of a chart in a cycle day with a single AQ ≥ 15 or a cumulative preAQ ≥ 25 (`mce_labels.preaq_egva_trigger`, per-cycle-day sum/flag in the engine). **eGVA stays active for the whole cycle day** (Adrian 22/09/24) via an engine-side flag, because the cMCE landing resets the B state. **`PreTotal` = cumulative labelled preAQ of the day** while the VA0 init is retired (the state's own accumulation missed the first preAQ of a day: PBTC 8 Sep 12.3 → route pink instead of blue → no Blue vGVA). preAQ label no longer depends on `process_orders` (the replay feed has none before the first TP/MR-end event of a new MC). Sheet check 4–10 Sep (complete sheet cells): `#1-postMCE` 8/8, `#2-postMCE` 6/6, `0.SP Blue MCE` 3/3, `1.SP cMCE` 9/9, `Blue vGVA xPip` 5/5, `ShadowBlue VA1` 5/5, `RT Blue VA2 … turn eGVA trigger` 3/3, `pink normal xPip turn eGVA trigger` 1/1, `cMCE` 14/15, `general-preMCE` 11/11, `preAQ` 65/71, `preAQ turn eGVA trigger` 4/5 (ABTC 8 Sep: FXBTC and ABTC both reach sum ≥ 25 at 23:58 — the sheet gives the trigger to FXBTC only, ABTC at 00:31: Set-level SIM rule, not implemented). False positives (`sept_runners/fp_report.py`): `1.SP cMCE` 4 late-day (14:25–16:29), others 1–3 each (mostly sheet omissions of twin charts/ incomplete cells). Open: `RT Blue VA2 normal xPip` valid case (PETH 10 Sep: sheet incomplete), Set-level SIM between charts, late-day `1.SP cMCE`, `#1-preMCE marker`. Suite 2766 pass.

## (i) Audit 4–5 Sep 2026, all 6 charts, local vs gsheet block 1 (2026-10-25; no code change)
Scope: gsheet "sept 2026" block 1 (4 Sep 17:00 → 5 Sep 17:00), left column "Single-Action"; local = `rows_sept_nmc_newaq_full/*_V5_maincrypto.csv` after `refresh_sept45_check.sh`.
- Implemented labels all match (preAQ ×11, general-preMCE, Blue vGVA xPip, cMCE ×4, 1.SP cMCE PETH, ShadowBlue VA1, RT Blue VA2 turn eGVA trigger, #1/#2-postMCE marker); AQ values match to 1 decimal.
- Not yet emitted as SingleAction (engine already holds the state + AQ close values: AQH-SP / FSP / SvAFrAZone / regSVA): pink normal xPip + nonPersonal 0.SP AQH (PBTC 10:38, AETH 01:54), Personal-offPost AQH (FXBTC/ABTC 10:57), FSP range, FrAn-nMR/cMR AO/AC, nMRE/cMRE-Landing, regSVA (PBTC, AETH, FXBTC, ABTC).
- Real gaps: `cMCE` missing next to `#2-postMCE marker` (FXBTC 14:04, ABTC 13:47; sheet also FXETH 8 Sep 05:13 `cMCE | #1-postMCE marker`; criterion unknown — 3 of 14 sheet markers carry it).
- Extras vs sheet: PBTC 00:41 `preAQ` (sheet lists only general-preMCE 1.10), AETH 14:32 `1.SP cMCE`, FXETH 15:25 `cMCE` (sheet FXETH block 1 is empty; local has pink xPip 11:46 + cMCE).

## (j) P15 action-row labels (2026-10-25) — derived from B state, not from the sheet
New `aq/processors/action_labels.py` (`ActionSequenceTracker`, called once per row in `AQSingleEngine.process` after the zone dispatch):
- `pink normal xPip | nonPersonal-<0|1>.SP AQH xPip` = `AQcnt.Xpip` None→value with B GTAtype `Xpip-pink-normal` (n = strict-PostZone MC ends already seen that cycle day).
- `Personal-off<Pre|Post> AQH xPip` = eGVA chart (flag BEFORE the row) whose GTAtype turns `AQHValid`, or whose VA1 xPip would have been `ShadowBlue VA1` (replaced). Pre/Post = zone where the chart turned eGVA (`_egva_origin`).
- An AQH / Blue-vGVA xPip (never on an MCEND row) starts a FrA sequence: `FSP` (range AQH+1min … first FrA AO−1min, emitted on the first AO row; range in `FSPStart`/`FSPEnd`), `FrA<n>-<c|n>MR AO/AC` for every non-FSA order opened/closed afterwards (cMR = same MR as the AQH, nMR = next), `<c|n>MRE-Landing | regSVA` on the MR-end of the FrA MR (sequence ends).
- Feed fix: `OrdersFeed` treats a row as a TP row when ANY comma token of `action` starts with `TP` (was: whole string) — FXBTC/ABTC 6 Sep 01:21 (`HITvSTPiv,TPRMS,toF03Hit`) had no tpaction, so B never saw the xPip.
- Check: `sept_runners/compare_actions_sept.py [block…]`. Blocks 1–6: FSP 11/11, FrA AO 24/27, FrA AC 25/26 (+ cMR 5/5), Landing 15/15, regSVA 15/15, pink/nonPersonal 11/11, Personal 3/3. Old label scoring unchanged. Suite 2773 pass.
- Known deltas: ABTC 5 Sep A rows are 1 min later than the sheet (11:07 vs 11:06); FrA2 AO FXBTC/ABTC 5 Sep sheet 11:10 vs order 11:06/11:07; PBTC 10 Sep FrA1 AO sheet 04:51 vs local 04:52; FXETH 5 Sep block 1 and PETH/ABTC 9 Sep, ABTC/FXBTC 10 Sep not in the (incomplete) sheet.

### (j.2) EZreg (2026-10-25, Lucid "Copy of Horokono" p.2: "on FRA AC 3.5p = EZreg start / {EZreg Range: FRA AC to 1 min before MRE} / MRE landing = regSVA start = EZreg End")
EZreg is not in the raw A data; it is derived: the first FrA AC of the sequence with a positive AQ >= 3.5p (`EZREG_MIN_FRA`, D-61 2026-12-24, same limit as System C; 4p before; Lucid has 3.5p and 4p boxes; sheet: AC 5.7 / 7.1 = EZreg, 1.3 / 1.1 / negative = none) starts EZreg; the MRE-Landing ends it. Label `regSVA {EZreg range = N minutes}`, N = minutes from that AC to 1 min before the landing, clamped at 0. Sheet has only N = 0 (FXBTC/ABTC 7 Sep 06:42, FXETH 8 Sep 02:56) — all 3 reproduced, no EZreg on the other 12 sheet regSVA rows. N > 0 is untested against the sheet (the "-1 min" reading is from Lucid text only).


## 2026-10-28 - laptop-2 verification (no B logic change)
| Item | Result | Scope / command |
|---|---|---|
| B tests | 112 passed, 2663 skipped | `py -3.10 -m pytest tests -q -rs -p no:cacheprovider` in B (`79bbad0`); skips = monolith / `main_aqsingle` oracle absent |
| A -> B replay | 6/6 byte-identical to committed `rows_sept_nmc_newaq_full_B/` | `gen_full_columns_csv.py` in a scratch `OASUS_ROOT` (rows 1857/1700/2262/1922/1819/1714, 99 cols, 0 B errors) |
| Local vs gsheet | 261 / 275 (94.9%) on 2026-10-28; **current: 255 / 275 (92.7%) on 2026-11-13** (after P18 rule 2, see the 2026-11-13 entry) | `compare_all_sept.py`; per chart 2026-10-28 ABTC 44/50, AETH 42/42, FXBTC 46/48, FXETH 29/31, PBTC 55/56, PETH 45/48 (2026-11-13: ABTC 42, FXBTC 44, FXETH 27, others unchanged) |
| Open diffs | 14 (unchanged) | 8 A-timing/sheet-typo, 3 cMCE beside `#N-postMCE marker`, 2 ABTC eGVA-trigger (set-level), 1 PETH 10 Sep 01:29 |
Note: the script lists ABTC 8 Sep 23:58 as kind `preAQ` (not `preAQ turn eGVA trigger`); ABTC 9 Sep 00:31 is the trigger row.

## 2026-11-01 - P16 post-11:00 gate (FXETH 4-5 Sep has no Single Story)
- Trigger: FXETH 5 Sep produced a full local/server story (pink normal xPip 11:46 -> FrA1-7 cMR -> cMRE-Landing 13:33 -> cMCE 15:25) while the gsheet block 1 is empty.
- Rule sources (validated): Lucid "Copy of Horokono" (live, Stage 5 box) "post 11:00: havent enter into True order GVA post 11:00 am. just skip until 17:00."; Stage 4 "Post 11:00 logic" exception (no Set-eGVA 01:00-11:00 + nMC TpPdL on/after 10:59 + MR1+AQ < 10p); Adrian chat 29/04/24 "One whole day's range is from 17:00-11:00, then 11:00-17:00 you have a break" + "in single also until 1100? Yes"; 07/06/24 "all True Order Actions can be made until 11:00, meaning if AO @11:00 then that is still allowed" (barrier = order OPEN).
- User decisions (2026-11-01): barrier on the AO of the xPip order; a negative close is not an xPip; AO at 11:00 allowed (<= 11:00, per Adrian); skip covers every label until 17:00 incl. cMCE.
- Code: `new_main_aqsingle/aq/processors/post_eleven_gate.py` (`PostElevenGate`, flag `POST_ELEVEN_GATE_ENABLED`), wired in `AQSingleEngine.process` after the label assembly; FSPStart/FSPEnd cleared on gated rows. Tests `tests/test_p16_post_eleven_gate.py` (15, incl. 4 from the code review: same-row close+reopen, FIFO opens, repeated exit in one minute, empty MC_id). B suite 127 passed / 2663 skipped (oracle siblings absent).
- Evidence: FXETH 5 Sep xPip order SA(o)-2 opened 11:45 (TpPdL 10:00, MR1 close -1.33, no row 4 Sep 08:31 -> 5 Sep 10:21) -> skipped. PETH 9 Sep xPip order SA(o)-1 opened 10:41, close 11:01 -> kept (sheet lists it).
- Replay (scratch `OASUS_ROOT`, 6 pairs, 99 cols, 0 B errors, raw A md5 unchanged): label changes only on FXETH 5 Sep (16 rows / 19 parts), FXETH + AETH 9 Sep 14:25 `1.SP cMCE` (not in sheet); outside the sheet range FXBTC/ABTC 11 Sep 13:34 story, PETH 15 Sep 12:19 story, PBTC/ABTC/FXBTC 23 Sep 13:42 and FXETH 29 Sep 12:37 `1.SP cMCE`.
- Local vs gsheet (`compare_all_sept.py`): 261 / 275 unchanged (no sheet label lost); the 14 open diffs are the same. Block 1 (4-5 Sep): 62/67 sheet parts match (incl. 3 FSP ranges and spelling variants), 3 A-timing (FXBTC FrA2 AO 11:10 vs 11:06, ABTC FrA1 AC 11:06 vs 11:07, ABTC FrA2 AO 11:10 vs 11:07), 2 missing `cMCE` beside `#2-postMCE marker` (FXBTC 14:04, ABTC 13:47); extras left: PBTC 00:41 `preAQ`, AETH 14:32 `1.SP cMCE`.
- Server: still the 2026-10-25 load (FXETH 5 Sep story present); a reload of `AQGTAtype` needs fresh R16 approval.
- Not implemented: the Lucid "Post 11:00 logic" exception and the "+AQ Hunt reopen after Lockout eSVA cMCE" path (no Sept case meets the modelled conditions; Adrian 06/02/24 "probably don't need post 11:00").

## 2026-11-02 - P17 FSP is a range, not a detection label
- User 2026-11-02: "FSP adalah range ... di dashboard atau table tidak perlu di show karena yang di show hanya saat detection saat cross happen"; "hapus FSP dari single story ... seharusnya show hanya di domain name atau column yang non detection action".
- Code: `action_labels.py` no longer prefixes `FSP | ` to the first FrA AO label (`FrA1-nMR AO`); range unchanged in `FSPStart`/`FSPEnd`; new `ActionSequenceTracker.in_fsp` (row strictly after the AQH/xPip minute and before the first FrA AO); `display_columns.display_domain(..., in_fsp)` -> `DomainName`/`DomainNameDisplay` = `FSP` on those rows (not on post-11:00 gated rows). Tests `tests/test_p17_fsp_is_a_range.py` (4) + P15 expectations updated; B suite 131 passed / 2663 skipped.
- Replay (6 pairs, 0 B errors): only change = the `FSP | ` token removed (aeth 8 / abtc 10 / peth 11 / pbtc 8 / fxeth 9 / fxbtc 10 label rows) and DomainName `FSP` on in-range rows (9 / 13 / 18 / 11 / 18 / 13). Example PBTC 4-5 Sep: 5 Sep 10:58 and 11:00 DomainName `FSP`, 5 Sep 11:07 `FrA1-nMR AO` (FSPStart/End 10:39-11:06).
- Sheet check unchanged: `compare_all_sept.py` 261/275; 4-5 Sep 64 sheet detections (FSP excluded) = 59 same minute + 3 same detection other minute (FXBTC/ABTC FrA rows, sheet ABTC copied from FXBTC) + 2 missing (`cMCE` beside `#2-postMCE marker`); 5-6 Sep 45 = 44 + ABTC `cMCE` sheet 6 Sep 05:28 vs data 05:57 (sheet ABTC block 2 identical to FXBTC). FSP ranges 8/8 equal.
- Server API serves no DomainName column: FSP in DomainName is visible locally only unless the dashboard script is changed (needs approval).

## 2026-11-02 - P18 no VA2 label on a chart that is already eGVA
- Bug: B keeps eGVA twice - engine flag `_egva_flag` (preAQ trigger, cycle day) and zone state `DomainAQ.eGVA.status`. `event_labels` read only the zone state, so a chart turned eGVA by `preAQ turn eGVA trigger` was "triggered" again when its VA2 xPip moved the zone state to eGVA.
- Fix: `event_labels(..., chart_egva=...)`; the engine passes `self._egva_flag` (before this row). When already eGVA: no `RT Blue VA2 normal xPip` and no `... turn eGVA trigger`. Tests `tests/test_p18_va2_on_egva_chart.py` (5); suite 136 passed / 2663 skipped.
- Effect (Sept replay, 6 pairs): exactly 7 labels change, all on days with an earlier preAQ eGVA trigger: AETH/FXETH 22 Sep 03:09, ABTC/FXBTC 27 Sep 02:19, PETH 16 Sep 04:49, PBTC 27 Sep 02:07, FXETH 8 Sep 02:56 (now `FrA1-cMR AC | cMRE-Landing | regSVA {EZreg range = 0 minutes}` = sheet column A-D). No other column changed. Sheet recall (`compare_all_sept.py`) 261/275 before and after.
- Withdrawn the same day: "no landing when EZreg = 0" and "`InV` prefix on FrA" were read from the RIGHT-hand Story-Actions table (Set Story). The Single-Story reference (columns A-D) keeps the landing with `EZreg range = 0 minutes` (FXETH 8 Sep 02:56, FXBTC/ABTC 7 Sep 06:42) and has no `InV`; guard tests lock that.
- VM: reload #5 (AQGTAtype only, 7 cells), backup `rows_backup_pre_aqgta5_20261102`; local vs VM 11,265 x 11, 0 diff.

## 2026-11-02 (b) - P18 rules 2+3 re-applied (user: "USE REAL SCRIPT, jangan terpaku pada sheet untuk single story script B")
- Rule 2: a FrA AC that starts the EZreg (>= 3.5p since D-61) on the MR-end row itself -> no `<c|n>MRE-Landing | regSVA` (was `regSVA {EZreg range = 0 minutes}`).
- Rule 3: FrA orders after an Inversion (sequence started by a Personal-off AQH) -> `InV FrA<n>-<c|n>MR AO/AC`. **Withdrawn 2026-11-03 (B `1de0179`, next entry).**
- These are script rules decided by the user; the sheet columns A-D still show the EZreg-0 landing and no `InV` (expected difference, not a bug).
- Tests: `test_p18_va2_on_egva_chart.py` (8), P15 expectations updated; suite 139 passed / 2663 skipped. Replay: 132 label changes (121 `InV`, 11 EZreg-0 landings removed), 0 other column diffs. Sheet effect (measured 2026-11-13, B `3e10013`): 3 of the 11 removed landings are in the sheet range (FXBTC / ABTC 7 Sep 06:42, trading day 6-7 Sep; FXETH 8 Sep 02:56, trading day 7-8 Sep) = 6 sheet parts (`<c|n>MRE-Landing` + `regSVA`), so `compare_all_sept.py` went 261 -> 255 / 275 by design. VM reload #6 (backup `rows_backup_pre_aqgta6_20261102`), local vs VM 0 diff.

## 2026-11-03 - P18 rule 3 (InV prefix in the Single Story) withdrawn, B commit 1de0179
- User 2026-11-03: the Inversion (`InV`) is Set-Story logic (System C), not a Single-Story label. FrA AO/AC after a Personal-off AQH keep the plain label again (`FrA<n>-<c|n>MR AO/AC`); P18 rules 1 and 2 stay. B `1de0179`, suite 139 passed / 2663 skipped. Standard: `.claude/rules/sst-set-story.md` (update 2026-11-03: the Single Story has no `InV` prefix).
- A output regenerated (`1383ec2`): 124 labels, pure prefix removal, 0 other column diffs.
- VM Single Story: reload #7 (6 files, `AQGTAtype` only, 124 cells, backup `rows_backup_pre_aqgta7_20261103`); `compare_vm_sept.py` 11,265 x 11 = 0 mismatching cells, 0 `InV` left (Progress 11).
- VM `sst`: 112 B-script rows of migration 025 kept the old `InV FrA..` prefix until migration 028 (2026-11-08) renamed them to `FrA..` (Progress 13). `InV` rows now come only from the Set Story engine (C `1d31341`: `InV` only while an Inversion is active).

## 2026-11-08 - P13b/P13c/P19 (Blue VA1/VA2 and Personal-offPost), sheet day 7-8 hardcodes
- B 623a22a / 22ef2e3 / 78b9bb0 + P19 commit: VA1 init is skipped once the VA2 search ran (aeth/fxeth 10 Sep 08:14 now 0.SP Blue MCE); a void VA2 hit (sum < 10) is labelled invalid-RT Blue VA2 normal xPip; VA2 xPip alone >= 10p is the Set-eGVA trigger; Personal-offPost AQH xPip on an MC-end close of a preAQ-trigger eGVA chart, one personal AQH per chart per cycle day (PROPOSED, Lucid OuXLV9PvHB6X).
- Hardcodes (user 2026-11-08, sheet 'sept 2026' day 7-8): `data_source/gsheet_packages_mvp/single_story_hardcodes.csv` - PETH 8 Sep 02:03 AQ -1.4 -> 5 (Personal-offPost AQH xPip | #2-postMCE marker), FXETH 8 Sep 08:14 AQ -6.28 -> 6 (invalid personal off post: marker only). No other hardcode exists in B or in the runner (grep 2026-11-08).


## 2026-11-13 - re-measurement
`py -3.10 pipeline/sept_runners/compare_all_sept.py` (repo A, local B output vs the sheet 'sept 2026' Single-Action list) = **255/275** on the current B (P13-P19, single-story hardcodes). The 261/275 above dates from 2026-10-27/28, before P18 rule 2.
Classification (row-by-row vs the 2026-10-28 list): the 20 misses = the same 14 open diffs as on 2026-10-28 (8 A-timing / sheet-typo:
FXBTC 5 Sep 11:10 FrA AO, ABTC 5 Sep 11:06 FrA AC + 11:10 FrA AO, ABTC 6 Sep 05:28 cMCE, PETH 8 Sep 19:54 + 22:40 preAQ, FXETH 8 Sep
18:29 preAQ, PBTC 10 Sep 04:51 FrA AO; 3 `cMCE` beside a `#N-postMCE marker`: FXBTC 5 Sep 14:04, ABTC 5 Sep 13:47, FXETH 8 Sep 05:13;
2 ABTC set-level eGVA trigger: 8 Sep 23:58 preAQ, 9 Sep 00:31 `preAQ turn eGVA trigger`; 1 PETH 10 Sep 01:29 `RT Blue VA2 normal xPip`)
plus 6 parts dropped by design by P18 rule 2 (B `3e10013`, user 2026-11-02): FXBTC / ABTC 7 Sep 06:42 `nMRE-Landing` + `regSVA`
(trading day 6-7 Sep), FXETH 8 Sep 02:56 `cMRE-Landing` + `regSVA` (trading day 7-8 Sep). No other row moved; P13b/P13c/P19 cost no
sheet label. Baseline for later checks: 255/275 (B `docs/TROUBLESHOOTING.md` TS-07).

## 2026-11-14 - P20 eGVA lock (user rule; B d23f0a9, A eb7841b)
- After the first `... turn eGVA trigger` label of a cycle day (any zone) only `#1/#2-postMCE marker`, the first two pre-MCE markers and AQH
  xPip parts (+ their FrA / landing / regSVA route) keep their label; locked parts go to `SingleActionLocked` (`B_SingleActionLocked`).
  P16 observes the pre-lock label (a locked xPip still opened its order); the preAQ trigger alone stays no true order.
- Sept replay: preAQ 23, Blue vGVA 7, FrA AO/AC 32, landing 4, regSVA 4 dropped; nothing added. Local vs sheet 255 / 275 (unchanged).
  Tests 161 passed, 2663 skipped. Set Story reloaded by migration 052.
- Lucid Stage 4 ::: SingleStory Charcters, green box `tl4vph9AGgpel` (user 2026-11-14: 'ada di kotak hijau'): 'Elif |preAQ >= 15p| or |preAQ Sum >= 25p|, then eGVA' + '*-- allow pre+AQ to hit after eGVA hit to set up Blue VA1 Search' (the AQ keeps counting in the state, only the label is locked).
- VM Pipeline Data still showed the pre-P20 labels (reload #8 of 2026-11-08), e.g. FXBTC / ABTC 8-9 Sep (9 Sep 00:31) `preAQ` after the
  23:58 `preAQ turn eGVA trigger`: reload #9 applied 2026-11-14, VM = local B (0 mismatching cells, `Progress/11`).

## 2026-11-14 - P21 nonPersonal-1.SP AQH xPip (user rule)
- P21 nonPersonal-1.SP AQH xPip (user 2026-11-14: '1sp adalah active cycle berbeda, logic sama dengan 0sp untuk AQH dengan mr 1, AQ <9.3, tapi cycle setelah 0sp'): per cycle day on a non-eGVA chart, in the MC after the first strict-PostZone MC end, the FIRST non-FSA MR1 close decides (AMENDED 2026-12-01, D-7, user "Close positif pertama (Rek.)": the first POSITIVE (aq > 0) non-FSA MR1 close decides; negative / zero closes are skipped, e.g. peth / aeth 25-26 Sep 26 Sep 04:03 -4.64 / -4.56 no longer hide the 04:17 AQH); an AQH when 0.1 <= AQ < 9.3 (monolith `aqhunt_check`) and its order opened by 11:00 (P16 source); it opens the FSP / FrA sequence like the 0.SP one. Lucid Stage 5 d34IiduxcIz9 / oqZN1uldcIeZ, 5x.rtqMa5FUi, k~1iPWvzw~S9. Before, B labelled a nonPersonal AQH only on the pink xPip (once per day: `AQcnt.Xpip` is not reset at the cMCE).
- Sept replay: 8 new AQH (FXBTC / ABTC 10 Sep 08:24 + 23 Sep 08:49, AETH 28 Sep 06:16, PBTC 26 Sep 06:25, FXETH 26 Sep 06:46 + 28 Sep 06:25)
  and their FrA routes, FXBTC / ABTC 23 Sep 13:42 `1.SP cMCE` (P16 now sees the chart entered): 56 label cells, nothing removed. Local vs
  sheet 255 / 275 (unchanged). Tests 177 passed. Set Story migration 054; VM Pipeline Data reload #10 (`Progress/11`).

## 2026-11-16 - single-story HC abtc 10 Sep 08:24 AQ 1.4 -> 1.1 (sheet 9-10 Sep HC2)
- `data_source/gsheet_packages_mvp/single_story_hardcodes.csv` row 3 (user 2026-11-16): sheet M-P / R-W row 369 shows abtc 8:24 AQ 1.1; with it
  fxbtc wins the Set Story {InV-iSP.SIM-1a}. B labels unchanged (only `AQnum` and the running `B_AQcnt.PostTotal` of abtc 10 Sep change).

## 2026-11-16 - 7-8 Sep HC3: single-story HC peth 8 Sep 02:03 AQ -1.4 -> 5 removed
- User 'HC3 jadi produksi' (sheet Y-AB row 181: cyan, empty). B peth 8 Sep 02:03 is again `#2-postMCE marker` (AQ -1.4); fxeth 8 Sep 08:14
  AQ 6 (cyan row 209) stays. Only those peth rows of the B output change.

## 2026-11-16 - single-story LABEL hardcode (new file `single_story_label_hardcodes.csv`)
- User: "kalau ct=0, artinya di single tidak ada (hardcode)". peth 10 Sep 02:25 '#1-postMCE marker' -> empty (sheet 9-10 Sep M-P row 311
  '#1-postMCE Set=1 / HC empty'). The runner (`pipeline/sept_runners/gen_full_columns_csv.py`) applies it after B (guard: the B label must
  equal `raw_label`; all label copies SingleAction / AQGTAtype / B_SingleAction / B_AQGTAtype), B state unchanged; guards run before the
  write. Replay peth: only those 4 cells changed.

## 2026-11-21 - P22 #k-preMCE marker on an eGVA chart (user rule; B 5f2d49c)
- User (dashboard Pipeline Data, PETH 15-16 Sep, 15 Sep 21:46 `general-preMCE` next to `preAQ turn eGVA trigger`): "if you have eGVA trigger
  then this preMCE should be #1-preMCE marker and not general-preMCE ... Once you hit eGVA trigger in preZone you lockout general-preMCE
  allowance access."
- Rule: a preMCE hit (P7) on a chart with a visible PreZone `preAQ turn eGVA trigger` in the cycle day (trigger minute included) is
  `#k-preMCE marker`; before the trigger `general-preMCE`. An MC with an open order is labelled on its MCEND close row (after the trigger).
  P20 keeps #1 / #2 pre and post markers, locks #3+ and `general-preMCE` after the trigger. B's internal zone eGVA state is no trigger.
- Sept replay: only label columns change; 17 marker labels (e.g. peth 15 Sep 21:46 #1, 16 Sep 00:48 #2; fxbtc / abtc 10 Sep 21:44 #1;
  aeth 6 Sep 22:48, fxeth 8 Sep 00:02, pbtc 26 Sep 23:49 in the trigger minute). System C month output byte-identical (C derives PRE_K
  itself); C contract test `test_drv06_smoke_b_general_pre_mce_parts_agree_with_c` now also checks the marker ordinals. Canonical B CSVs
  replaced with the user's approval (A `docs/INCIDENTS.md` OA-INC-03). VM Pipeline Data: reload #14 applied 2026-11-21 (87 cells, 0 mismatching cells after, `Progress/11`).

## 2026-11-21 - P23 Personal AQH only in MR1 (user rule; B 54f1a36)
- User (dashboard, PETH 15-16 Sep 16 Sep 04:46 MR2END 2.63 `Personal-offPre AQH xPip`): "untuk AQH tidak valid XPIP jika bukan di MR1" (Lucid
  wVyJA.Sd9VfJ / AQH-003 'MR1/MR1+0 |0.1p <= AQH < 9.3p|'). A Personal AQH needs an MR1 close (`1` / `MR1END`) with 0.1 <= AQ < 9.3; else no
  AQH, no FrA sequence, no label. 13 of 28 September personal AQHs were in MR2 / MR3 (+ cascade pbtc 27 Sep 15:00 via P16).
- VM Pipeline Data reload #15 (58 cells, `Progress/11`); canonical B CSVs replaced with approval (A `docs/INCIDENTS.md` OA-INC-04); System C
  903 -> 888 rows (VM sst migration 067). Also answered: fxbtc 15-16 Sep 16 Sep 12:48 MR1 7.836 has no label because its order opened after
  11:00 (P16 'true order actions until 11:00'); B also reads it as `Fpfa-sFrA`, and the day's xPip was already the 03:28 Blue vGVA.


## 2026-11-21 - (carry WITHDRAWN, see P24 final) P24 1.SP cycle carries over 17:00 (B 795240c)
- User (AETH / FXETH 16-17 Sep 17 Sep 06:09 MR2 13.83 `pink normal xPip turn eGVA trigger`): "normal dan vGVA xpip hanya bisa di 0sp (next
  cycle), 1sp hanya untuk AQH" + "karena pada chart itu sudah ada CMCE, 2026-09-16 01:59:00 MCEND". An open 1.SP cycle (one MC end) carries
  over 17:00; in 1.SP normal / vGVA / ShadowBlue xPips are dropped (their eGVA trigger voided); the next MC end is `1.SP cMCE`; the
  nonPersonal-1.SP AQH stays a PostZone hit. `RuleConfig.one_sp_carry_enabled` (PROD True); 289 passed.
- Sept replay: 139 SingleAction rows. Sheet days changed (user: "akan cek nanti"): 6-7 Sep fxbtc / abtc 7 Sep 04:20 (pink normal 0.SP ->
  nonPersonal-1.SP AQH), 09:12 / 09:15 cMCE -> 1.SP cMCE, abtc 10:34 1.SP cMCE -> none; 9-10 Sep peth 10 Sep 01:26 ShadowBlue VA1 and 01:29
  RT Blue VA2 turn eGVA trigger -> none, 02:25 -> `1.SP cMCE` (label hardcode keeps it empty). Canonical B A `a2dd3d2` (OA-INC-05);
  VM reload #16, sst migration 068.

## 2026-11-21 - P24 final: 1.SP AQH-only inside the trading day, 17:00 carry withdrawn (user rule; B abe2737)
- User: "wait yang tadi pink normal adalah benar ... 2026-09-16 01:59:00 ... adalah day yang sebelumnya ... my bad!" + "cabut revert, tapi untuk
  1sp tetap allowance hanya AQH. dan (normal dan vgva) hanya di 0sp!". Carry code removed; `RuleConfig.one_sp_xpip_gate_enabled`. vs P23: 8 label
  rows, no sheet day (PBTC 11-12 Sep 12 Sep 03:17 Blue vGVA xPip -> nonPersonal-1.SP AQH xPip; FXETH 22-23 Sep 23 Sep 09:00 pink dropped;
  AETH 23 Sep 09:58-11:09 and FXBTC 28-29 Sep 29 Sep 04:30-07:19 sequences gone). Canonical B A `309a959` (OA-INC-06); reload #17; sst 069.

## 2026-11-21 - S11 gold-prod B-W9..B-W11 (quality only, no output change; B 59922d0 .. c127b89)
- B-W11: `tests/fixtures/sept2026/` = the whole September input (raw A rows of the 6 charts, 11,274 rows) + expected B per row under PROD and
  ORACLE_PARITY; the standalone PROD replay equals the canonical B CSV in every `B_*` cell, so the byte-identical B gate runs without repo A
  (`python3.10 -m tests.scenarios.build_fixture --check` compares with repo A). 247 / 267 sheet 'sept 2026' Single Story labels (4-10 Sep)
  are per-zone test cases; the 20 others are by-design rule differences (P16 / P18 / P20 / P13c, fixture README). `pytest --engine-preset`
  + CI matrix over both presets. Standalone branch coverage 71 % -> 89.5 % (floor 85).
- B-W10: AO path = ordered rule table (`engine/ao_dispatch.py`), full rule matrix AC / TP / AO x cCycle x zone (`engine/rule_matrix.py`,
  `docs/architecture/rule-matrix.md`). Orders dropped in a cell without an AO rule now log WARNING `event=ao_orders_dropped`: September
  205 ticks, all cCycle None (no cycle yet; faithful monolith behaviour, now visible).
- B-W9 (COMPLETE, same day): typed `AQCounters` / `EGVAState` / `RouteState` + `StateDelta` (set / `Append` / `ResetRoot`) / `apply_delta`. First the
  engine PreTotal/PostTotal, AQStartValidation, SeacrhnlockIdMagCycle, FirstAOeGVA, FirstAQHShadowHit, Zone3Check branches 2-3; then five parallel
  migrations (Zone12 75 direct writes, Zone6 + cycle_state 49, Zone02 34, FrA 37, AO / Fpfa / VA / Zone3 landing 44) -> no processor writes into the
  state dict any more (AST guard). Each proven against a frozen copy of the old code; independent review: no CRITICAL / HIGH, fixes in `b34c968`.
  Final: 703 / 704 passed, coverage 94.1 %, ruff debt 905, 6 B CSVs byte-identical.
- Finding: the ORACLE_PARITY preset (retired Z0 VA0-init on) raises IndexError on 11 September rows (aeth 31 Aug 23:08, abtc / fxbtc 27 Sep
  22:00 ...: empty TpPdL time); PROD is not affected.
- Gate after every commit: 6 B CSVs regenerated through repo A byte-identical; tests 289 -> 607 / 608 passed (PROD / ORACLE_PARITY preset); independent review: no CRITICAL / HIGH, 4 fixes in B `f245b73`; phase report `deployment/phase-reports/PHASE-GOLDPROD-S11-B-REPORT.md`; ruff debt 915 -> 912,
  mypy 0.
- 2026-11-22 S16 (B): format debt 53 -> 0 (AST identical), ruff 905 -> 393, `data_temp` / `fra_hit` / `_observe` split under 50 lines; 6 B CSVs byte-identical. Report `PHASE-GOLDPROD-S16-REPORT.md`.
- 2026-11-22 15-16 Sep HC1 (B): Single Story HC peth 16 Sep 03:35 AQ -1.6 -> 0.6 (`single_story_hardcodes.csv`); B natural result `Personal-offPre AQH xPip` + FrA1-3 / landing / regSVA; fixtures rebuilt; B `3e26288`, A `03aa7ca` (OA-INC-07); VM reload #18.

## 2026-12-05 - D-15 (P31) FSP range marker in the Single Story label (operator finding 5 of the Oct 2026 review)
- Operator decision 2026-12-05 (Option A) reverses the LABEL part of the 2026-11-02 P17 entry above (FSP is a range, not a label): the Single Story StoryChar shows an `FSP` pill on the empty-label rows inside an FSP range.
  B `fsp_label_marker.apply_fsp_label_marker` (runner post-pass after the D5 EZreg marker, repo A `gen_full_columns_csv._label_range_markers`): `B_DomainNameDisplay == 'FSP'` and an empty `SingleAction` -> `FSP` in the 4 label copies;
  xPip / FrA1 / landing rows untouched (no suffix); cold-start FSP rows are marked too. C ignores the part (Sept month byte-identical, Oct identical, measured on scratch folders).
- Scratch regen (canonical not touched): Sept 178 rows (abtc 41, aeth 12, fxbtc 47, fxeth 34, pbtc 18, peth 26; pbtc 8 Sep 03:02 stays empty, HC6), Oct 153 rows; label cells only. Open: canonical regen, C rerun, Pipeline Data reload (operator step).
  Repo record: B `docs/DECISIONS.md` D-15, `docs/PROGRESS.md`; mirrors not synced.

## 2026-12-07 - D-19 (P34) the FSP pill only strictly inside a real FSP range (operator 'fix error lagi' item 1)
- Operator 2026-12-07: "fsp harusnya, 1 min after xpip, fsp 1 min before fra." The D-15 post-pass keyed on the display domain `FSP`, whose engine fallback is no range: 331 pills (Sept 178, Oct 153), only 110 inside a published range (`B_FSPStart` = xPip minute + 1, `B_FSPEnd` = FrA1 AO minute - 1, exact for all 70 ranges, unchanged).
  Now B logs the rows with the tracker's `in_fsp` (`AQSingleEngine.fsp_label_rows`) and `fsp_label_marker.apply_fsp_label_marker(rows, fsp_rows)` writes the pill only on empty, shown rows later than the opener minute and earlier than the closing minute (the minute of the first row after the run). Scratch regen: 130 pills stay (Sept 67, Oct 63), 201 lose the pill; label cells only; C and every non-label column byte-identical. Repo record: B `docs/DECISIONS.md` D-19, `docs/PROGRESS.md`; mirrors not synced.

## 2026-12-01 - D-7 / D-8 (user issues 1-6 of 2026-12-01, 24-25 / 25-26 Sep) + reload #26 (applied 2026-12-01/02)
- B `cdb5945`: D-7 P21 amended (user 2026-12-01 "Close positif pertama": the 1.SP AQH is the first POSITIVE (aq > 0) MR1 close after the first PostZone cMCE; zero / negative closes are skipped; an out-of-band positive still ends the search). D-8: a FrA route ends at the EZreg start.
- Canonical B regenerated in A `7d44705` (OA-INC-11; backup `4aba838`); the 6 B CSVs were regenerated through repo A.
- Pipeline Data reload #26 applied (197 rows: abtc 2, aeth 43, fxbtc 35, fxeth 17, pbtc 27, peth 73; only `AQGTAtype` and `DomainName`). Details: `Progress/11-SEPT-2026-LOAD-AND-COMPARE.md`.
- `sst` migrations 083 (Sept month from C, `sst` 1139 -> 1167) and 084 (Max CAP backfill, 40 rows; `sst` 1167) applied: `Progress/13-SERVER-CRYPTO-SET-STORY-SEPT-LOAD.md`. Next migration: 085.

## 2026-12-04 - P27 / D-10 (no AQH after any vGVA) + P28 / D-11 (eGVA does not carry over 17:00); canonical B regenerated (OA-INC-12)
- Cause: user 2026-12-04 questions on peth 26-27 Sep 27 Sep 06:01 ET (`nonPersonal-1.SP AQH xPip` after the 01:49 `Blue vGVA xPip`) and abtc
  28-29 Sep 29 Sep 09:50 ET (`#1-postMCE marker` without an eGVA of that trading day); operator answers (AskUserQuestion 2026-12-04) D-10 / D-11,
  regen approved in the same batch. Records: B `docs/DECISIONS.md` section 2, `Progress/07` Table 4. B uncommitted at the time of writing.
- P27 / D-10 (`RuleConfig.aqh_after_vgva_block_enabled`, True in PROD and ORACLE_PARITY): once a chart had ANY vGVA on an earlier row of the
  trading day (17:00 -> 16:59 ET), no AQH of any kind starts later that day (Personal-off<Pre|Post>, nonPersonal-0.SP, nonPersonal-1.SP). The row
  keeps the label `invalid-<AQH label>` (B D-18 2026-12-06 dropped the former ` (after vGVA)` suffix), starts no FSP / FrA route and is no P16 entry. A vGVA never blocks its own row.
- P28 / D-11 (`RuleConfig.egva_day_carry_block_enabled`, True): a zone eGVA status already "eGVA" when the label day changes (the P8 reset is
  deferred while an MC runs across 17:00) is a carry and does not make the new trading day eGVA; a trigger inside the new day still does.
- Rows changed in the canonical B (95 rows / 345 cells; abtc 2, aeth 16, fxeth 19, pbtc 25, peth 33; fxbtc 0; header and row counts unchanged):

| Rule | Chart | Trading day | Time (ET) | Before -> after |
|---|---|---|---|---|
| P27 | aeth, fxeth, peth | 19-20 Sep | 20 Sep 02:58 | `nonPersonal-1.SP AQH xPip` -> `invalid-nonPersonal-1.SP AQH xPip` (vGVA 01:31; read `... (after vGVA)` until D-18); FrA rows 03:25 / 03:37 and `FrA2-nMR AC \| nMRE-Landing \| regSVA` 03:47 emptied |
| P27 | pbtc | 20-21 Sep | 21 Sep 09:02 | same `invalid-...` label (vGVA 01:17); 09:11 FrA1-cMR AO and 09:40 cMRE-Landing / regSVA emptied |
| P27 | peth | 26-27 Sep | 27 Sep 06:01 | same `invalid-...` label (vGVA 01:49); FrA1..FrA3 rows 06:04-06:47, EZreg 06:48 and nMRE-Landing / regSVA 06:49 emptied |
| P28 | abtc | 28-29 Sep | 29 Sep 09:50 / 13:30 | `#1-postMCE marker` -> `cMCE`; `#2-postMCE marker` -> `1.SP cMCE` |
| P28 | aeth, fxeth | 18-19 Sep | 19 Sep 09:03 / 14:08 | same two changes |
| P28 | pbtc | 27-28 Sep | 28 Sep 05:01 / 10:58 | same two changes |

- Columns: SingleAction, AQGTAtype, B_SingleAction, B_AQGTAtype 35 each; DomainName, B_DomainNameDisplay 67 each; B_DomainAQ.EZregSVA 61;
  B_FSPStart / B_FSPEnd 5 each; B_SingleActionLocked 0. Regenerated in place, byte-identical to a fresh scratch replay; GATE A identical.
- B gates: suite 1013 passed / 2663 skipped (1012 / 2664 with `--engine-preset=prod`); month fixture rebuilt (`tests/fixtures/sept2026/expected_*.csv.gz`),
  `build_fixture --check`: PROD replay vs canonical 0 differing cells, sheet Single Story parts 250 / 267 (unchanged), stale fixture files none;
  P25 month pins: peth 16 -> 14 marked range minutes, total 45 -> 43 (peth 27 Sep 06:47 / 06:48 no longer EZreg-marked).
- System C on the new canonical B: Sept month 897 -> 876 rows (with C AMB-155 / D-12 and the D-10 mirror). Commits (pushed to main): B `a1667b6`,
  A `930bd4b` (canonical B), C `40a1ac4`. VM, applied 2026-12-04 (user "Go, reload VM (Rek.)"): Pipeline Data reload #27 (tag `aqgta27_20261204`, 95 rows:
  abtc 2, aeth 16, fxbtc 0, fxeth 19, pbtc 25, peth 33; md5 verified 6/6) and `sst` migrations 086 (Sept month replace, 897 -> 876, `sst` 1167 -> 1146,
  C 876 = VM 876, 0 differences) / 087 (Max CAP backfill, 36 rows, 9 InV); logs `11`, `13`, `../DEPLOYMENT-PLAN.md`, `10-NEXT-ACTIONS-AND-PENDING.md`.

## 2026-12-04 - P29 / D-13 (every MR<n>+0 of the FrA route is an MR landing); canonical B regenerated (OA-INC-13)
- Cause: user 2026-12-04 on abtc 28-29 Sep, 29 Sep 04:02 ET: "28-29 abtc @04:02 should have a cMRE-Landing... Why does the FHR continue past MR1+0?? It SHould
  have automatically started the regSVA when MR1+0 hit signaling cMRE-Landing @04:02. jadi setiap MR+0 seharusnya mr landing!, tambahkan atau update logic tersebut".
  Operator answers (AskUserQuestion 2026-12-04): scope "yes nmr landing atau cmr landing seperti logic mr landing lainnya!"; same-minute AC "Gabung satu baris"
  (merged row); MR3+0 "nmr landing atau cmr landing" (never cMCE-Landing); MR+0 during the FSP "Pindah ke rute baru". Records: B `docs/DECISIONS.md`, `Progress/07` Table 4.
- P29 / D-13 (`RuleConfig.mr_plus0_landing_enabled`, True in PROD and ORACLE_PARITY; new module `mr_plus0.py`): an MR<n>+0 row is repo A's RRPZ row, a Magnetic
  Route renew at MaxCap +0, after which MR n continues. When that row belongs to the running FrA route's MC and n equals the route target, it lands the route exactly
  like MR<n>END: `<kind>MRE-Landing | regSVA`, and the regSVA display starts there. A `ResetValid` MR+0 row passes its landing to the close row of the same minute, giving
  `FrA2-cMR AC | cMRE-Landing | regSVA`; an `RR Maxcap +0` row lands on itself. Fallback: when no close row takes the landing it goes on the next row of the MC, with a
  WARNING. MR<aq_mr>+0 during the FSP moves the route to the renewed MR. Only the first MR+0 lands; an MR+0 outside a route is a no-op.
- Repo A facts: 95 MR+0 rows in Sept (MR1+0 24, MR2+0 24, MR3+0 47); 58 are `ResetValid,RR` and always have a same-minute close, 37 are `RR Maxcap +0` with no close;
  only 2 fall inside a running B FrA route.
- Rows changed in the canonical B (PROD; abtc + aeth only, 27 rows / 139 cells; fxbtc, fxeth, pbtc, peth unchanged; header and row counts unchanged):

| Rule | Chart | Trading day | Time (ET) | Before -> after |
|---|---|---|---|---|
| P29 | abtc | 28-29 Sep | 29 Sep 04:02 | SA(c)-1 -3.3 `FrA2-cMR AC` -> `FrA2-cMR AC \| cMRE-Landing \| regSVA` |
| P29 | abtc | 28-29 Sep | 29 Sep 04:08, 04:13, 05:08, 06:01 | 04:08 `FrA3-cMR AO`, 04:13 `FrA4-cMR AO` + `FrA3-cMR AC`, 05:08 `FrA4-cMR AC`, 06:01 `FrA5-cMR AO` -> empty |
| P29 | abtc | 28-29 Sep | 29 Sep 06:51 | MR1END `FrA5-cMR AC \| cMRE-Landing \| regSVA {EZreg range = 0 minutes}` -> empty; the display shows regSVA from 04:02 to 06:51; 09:50 `cMCE` unchanged |
| P29 | aeth | 27-28 Sep | 28 Sep 06:53 | SA(c)-1 0.39 `FrA4-cMR AC` -> `FrA4-cMR AC \| cMRE-Landing \| regSVA` |
| P29 | aeth | 27-28 Sep | 28 Sep 07:03 .. 08:17 | FrA5..FrA8 rows emptied, including the 08:17 MR1END `FrA8-cMR AC \| cMRE-Landing \| regSVA {EZreg range = 0 minutes}` |
| P29 (ORACLE_PARITY only) | aeth, peth | 8-9 Sep | 8 Sep 22:44 (aeth), 8 Sep 22:24 (peth) | MR3+0 close rows land the route; as a result the aeth and peth MCEND at 9 Sep 00:25 loses its cMCE-Landing |

- Columns: SingleAction, AQGTAtype, B_SingleAction and B_AQGTAtype 16 each; DomainName, B_DomainNameDisplay and B_DomainAQ.EZregSVA 25 each. Regenerated in place,
  byte-identical to the scratch replay; GATE A identical.
- B gates: commit `d6a1975` (P29, 34 tests in `tests/labels/test_p29_mr_plus0_landing.py`, month fixture rebuilt); suite 1055 passed / 2663 skipped (1054 / 2664 with
  `--engine-preset=prod`); ruff, format, mypy and the ratchet clean; sheet Single Story parts 250 / 267 unchanged (no golden day changes).
- System C unchanged: the Sept month on the new canonical B gives 876 rows, byte-identical to the 2026-12-04 C month (sha256
  `9d71f462889030822181331e8d3f7ba5163d5d56004fd848df1b647ba3ec80bb`). C has no FrA route on those days: abtc 29 Sep 03:18 `nP-0SP AQH` `fail RTQ`, aeth 28 Sep 06:16 `valid void`.
- Commits (pushed to main): B `d6a1975`, A `23cb5ae` (canonical B regen). VM, done under the user's standing rule "always carry an output-changing fix to the VM": Pipeline
  Data reload #28 (tag `aqgta28_20261204`; abtc 13 rows, aeth 14; md5 verified 6/6; no `sst` migration, `sst` stays 1146, next migration 088); log `11`.

## 2026-12-12 - P40 / D-25 (eGVA-chart MR1 vGVA in the AQH band = Personal AQH), operator 'Personal AQH, semua bulan (Rekomendasi)'; OA-INC-25
- B `7245d6e`: `RuleConfig.egva_vgva_personal_aqh_enabled` (PROD True); label / route only (vGVAFlag stays, no P27 block, P19 unchanged). Suite 1522 / 2663 skipped, coverage 95.26 %.
- Rows: 8 direct (aeth + fxeth 21 Sep 01:17, pbtc 8 Oct 01:38, pbtc 9 Oct 04:43, abtc 30 Oct 01:21, pbtc 3 Nov 05:45, pbtc 18 Nov 04:27, peth 18 Nov 01:03) + route cascade; sheet check 255 / 275 unchanged.
- C: Oct 732 -> 749, Nov 799 -> 810; Sept 881 -> 898 HELD (fxeth 21 Sep 02:49 `{MaxCap +7.9}` with max_cap_cum 0.0). C pins `8c551d2`.
- PREPARED, NOT APPLIED: rows patch package + sst migration 105 (DEPLOYMENT-PLAN).

## 2026-12-13 - Gold-prod live program P1 (B; local commits, nothing pushed)
- D-34: typed B row error (`RowError`, `RowOutcome`, `fb3bf96`); repo A's runner marks the failing rows (`B_error`) and exits 1; C (`0d8988d`) and the DB pipeline loader (`4d702e2`) refuse such a file (council DEC-07). Audit B-06 (fail-open) resolved for the batch path; live path (hold the chart + alert) = P3.
- D-32 / D-30: architecture note live finality + cold-start warm-up of B (`dbd9ab2`); no engine change.
- D-38 Python 3.13: hashed lock + CI on 3.13 (`8c02e44`), proof report 18 / 18 canonical CSVs byte-identical (`e23a910`). B suite not rerun by the synthesis lane (counts in the B report).
- Program: `../deployment/PROGRAM-GOLD-PROD-LIVE.md`. Canonical B output unchanged (R13).
