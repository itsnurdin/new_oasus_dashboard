# PHASE-B40 — SESSION 119 REPORT

**Date:** 2026-06-18/19 · **Repo:** main_crypto (System A) · **Result:** ✅ MILESTONE — effective 100%
System-A 5-col parity *within scope* (every MR/crossnum/TpPdLtime diff closed, zero missing tracks across
all 6 pairs; only the F-026 AQ-gated TpPdLnum remain, deferred to System B).

## 1. Executive Summary

Continued the 100%-parity refactor. Landed **three faithful, regression-free fixes** (F-032, F-033,
F-034), each TDD-tested and validated by full regen + scoped compare with **peth held at 100% throughout**.

| Metric | Session start | Session end |
|---|---|---|
| Global MR diffs (scoped) | 3 | **0** |
| Global crossnum / TpPdLtime | 0 / 0 | 0 / 0 |
| NoTime (missing tracks), all pairs | pbtc 20, fxeth 5 | **0 / 0** |
| Global TpPdLnum (all F-026, out-of-scope) | 20 | 19 |
| aeth · pbtc · fxeth 5col | 98.1 · 95.9 · 96.0 | **98.6 · 96.4 · 97.3** |
| peth · abtc · fxbtc 5col | 100 · 99.5 · 99.5 | 100 · 99.5 · 99.5 |
| Suite | 432/2 pre-existing | **435/2 pre-existing + 6 new TDD tests** |

**Within the defined System-A scope (excluding the F-026 AQ-gated companion-TpPdLnum), parity is 100%.**

## 2. Files Changed (pipe code — uncommitted per no-commit-until-100%)

| File | Change | Finding |
|---|---|---|
| `cycles/processors/tracker/_magroute_main.py` | F-032 to-F03 `insert_idx` (head); F-034 new `RR-41PRc` branch (~85 lines) | F-032, F-034 |
| `cycles/processors/tracker/_core.py` | F-032 honor `lifecycle["insert_idx"]` in is_magroute_main insert | F-032 |
| `cycles/processors/tracker/_magroute.py` | F-033 gate `patch_mr_close` on `cross == 1` (+2ndC only) | F-033 |
| `tests/test_f032_tof03_head_insert.py` · `test_f033_magroute_close_only_plus_2ndc.py` · `test_f034_rr_41prc_branch.py` | new TDD (6 tests) | — |
| `tests/test_5col_coldstart.py` | updated stale `test_analyze_alignment_gap` (now action-dominated after missing-row recovery) | F-032 |

## 3. Logic Refactored — Before vs After

**F-032 (pbtc key-7 over-deletion):** the to-F03 successor was inserted at `idx+1`; the monolith inserts
at the HEAD (`insert(index+1 if maginsert['index']!=0 else 0)`, F03() always `"index":0`). Wrong order
let the newer key-7 be dispatched before the older STP_F03's magexit (MP→3), so `track_active` over-deleted
it. Fix: thread `insert_idx=0` for to-F03. → pbtc NoTime 20→0 (14:03-18:01 block recovered).

**F-033 (aeth/fxeth 16:03 MR):** the MISC_MAGROUTE isDone `patch_mr_close` fired on a `-2ndC` (route
continues) when it should fire only on a `+2ndC` (the TP/MR-end up-cross). Fix: `and cross == 1`. →
aeth 98.2→98.6, fxeth 96.3→96.8, global MR 3→1.

**F-034 (fxeth 07:16 RR-41PRc):** `route_engine` emitted `RR-41PRc` but `_magroute_main.py` had no
consumer branch → the track froze (MP stuck, cross-depth never reset), laddered 5x/6x and died, dropping
the MR=3 block. Fix: port monolith `__init__.py:1526-1551` (ELSE sub-branch: MP+=1, Cross sC/fC reset,
reinsert MISC_MAGROUTE_MAIN '3n2nC_NEW' reusing track.id). → fxeth NoTime 5→0, global MR 1→0.

## 4. Testing Report

Full suite: **435 passed / 2 pre-existing global-tracker isolation fails** (`test_cap_tracks_purged_on_f02_mcend`,
`test_pipeline_pair_state_reset` — both proven fix-independent; the latter passes isolated = pure cross-test
pollution). 6 new TDD tests (F-032×1, F-033×2, F-034×2, + harness test fix) all green. Parity validated by
per-pair regen (separate processes) + `compare_5col_coldstart.py all --limit 300`.

## 5. Bugs Found and Fixed

| ID | Root cause | Fix |
|---|---|---|
| F-032 | to-F03 successor inserted at idx+1 not head → tracker order reversed → key-7 over-deleted | `insert_idx=0` for to-F03 + `_core` honors it |
| F-033 | MISC_MAGROUTE isDone close-mapping fired on -2ndC | gate `patch_mr_close` on `cross == 1` |
| F-034 | `RR-41PRc` route emitted but no consumer branch → track froze, MR block dropped | port the RR-41PRc handler |

## 6. Non-Obvious Discoveries (→ LESSONS-LEARNED)

- **L-189:** processing-ORDER divergences → the lever is the INSERT INDEX (maginsert), not the gate.
- **L-190:** a "close vs continue" MR ambiguity is discriminated by CROSS DIRECTION (+2ndC closes, -2ndC continues).
- **L-191:** a route the engine EMITS but the consumer doesn't HANDLE silently freezes the track; emitter
  and consumer live in separate files; two routes can share action+formula (need a route+monolith hook to disambiguate, R5).

## 7. Known Issues / Deferred Items

- **F-026 (19 TpPdLnum diffs):** AQlogicAC companion-TpPdLnum, AQ-gated, OUT of System-A scope (System B / `aqsingle.py`, deferred 2026-06-18).
- **F-020:** close-MR AQ-MCMR combine — same System-B gate.
- 2 pre-existing global-tracker test-isolation fails (fix-independent).
- Pipe code (F-031..F-034) uncommitted per no-commit-until-100% (user wrapped session with this standing).

## 8. Next Phase Preview

Either (a) commit the System-A win and treat in-scope 100% as the gate, or (b) open the System-B / F-026
AQ-pass work (companion-TpPdLnum + F-020 close-MR) toward raw 100% on all 6 pairs. User to decide.

## 9. Checklist Verification

- [x] Test ladder run (suite + parity), results in PROGRESS
- [x] PROGRESS.md + planning/main_crypto.md updated
- [x] Findings F-032/F-033/F-034 filed; LESSONS L-189/190/191 appended
- [x] ECC committed; pipe code uncommitted per policy
- [x] peth 100% held as a hard gate across all three fixes
