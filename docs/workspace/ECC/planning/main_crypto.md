# Planning — main_crypto (System A, PRIMARY REFACTOR)

**Last updated:** 2026-06-30 (S122-cont-11 ECC reconcile)

---

## ✅ NEW TRACK — `new_main_crypto/` refactor of `reference_main_crypto2` — COMPLETE P0–P12

> **Added 2026-06-30.** This track supersedes the `refactor_crypto` / `reference_main_crypto` 5-col effort
> as the active System-A refactor. The old track content below is retained as prior-track reference.

| Item | Value |
|------|-------|
| **Spec** | `reference_main_crypto2/` — the 4667-line SERVER production engine (`oasusserver:/home/nurdin/main_crypto`, distinct from the 4247-line `reference_main_crypto`). READ-ONLY golden spec. |
| **Parity gate** | **CORE-9** (`score_parity.py --core`): `time, crossnum, MR, EntryType, ExitType, action, route, TpPdLnum, TpPdLtime` on tracker rows; MC_id uuid excluded. |
| **Status** | **COMPLETE P0–P12. CORE-9 = 100% on all 6 pairs (2026-06-27).** Full-CSV byte-diff 0 cell-diff modulo MC_id uuid. |
| **Tests** | 741 tests pass. |
| **Output** | `rows_june_new/` matches golden `rows_june_v2/` on all cols except MC_id uuid. |
| **A+B assembler** | P12 ported the inline AQ pass into `new_main_crypto/aq/` (toggle `aq=True`); required because golden rows are System-B-seeded (F-060 — System-A alone emits 0 AQ rows). |
| **Key decisions** | D-009 · D-012 · D-013 · D-014 (reverted) · D-015 — full text in `docs/main_crypto/new_main_crypto/DECISIONS.md`. |
| **Findings** | F-059 (AQ-pass TPAction filter no-op), F-060 (golden rows System-B-seeded), F-061 (faithful on held-out May data). |
| **Detailed SSOT** | `docs/main_crypto/new_main_crypto/` — CLAUDE.md, PLAN-REFACTOR.md, DECISIONS.md, PROGRESS.md. The ECC layer cross-links only; do NOT duplicate detail here. |
| **Next** | Release tag + localhost:3000 dashboard load (user-initiated per G1 manual-commit rule). |

---

## PRIOR TRACK (superseded for new System-A work) — `main_crypto/` refactor of `reference_main_crypto` (4247-line), 5-col parity gate

> The content below documents the `refactor_crypto`/`reference_main_crypto` 5-column parity effort (Sessions 93–119).
> This track is **no longer the active System-A refactor target** — retained for historical context and because
> `main_crypto/` may still be useful as a mid-fidelity harness. Do not re-open parity work on this track without
> explicit user direction.

## Session 119 status — R-D/R-E knocked out; remaining scoped gaps fully classified

## ⚠️ METRIC CORRECTION (S119) — measure FULL MONTH, not 300 rows

`--limit 300` covers only the first ~300 ref rows/pair (≈ May 1-3). **The standard metric going forward is
full-month (`--limit 5000`).** The "100% in-scope" milestone below is TRUE ONLY for the 300-row window.

**Full-month scoped (`compare_5col_coldstart.py all --limit 5000`), post F-031..F-034:** aeth 95.5 ·
abtc 97.7 · peth 94.2 · pbtc 97.2 · fxeth 94.7 · fxbtc 98.4. **GLOBAL: crossnum 0 · MR 149 · TpPdLtime
269 · TpPdLnum 546; NoTime 104-224/pair.**

**Full-month diff classification (`classify_fullmonth_diffs.py`): in-scope ≈ 2,365 vs OOS (F-026/F-020)
≈ 353 (~13% OOS).** In-scope = ~1,700 missing/divergent ROUTE rows + TpPdLnum value-diff 260 + TpPdLtime
value-diff 256 + MR 149. Root map (F-035, `cluster_earliest_divergence.py`): 294 diverging lineages = 100
at birth (F-006/F-028 creation) + 194 mid-lineage; top cluster = RRPZ 'RR Maxcap +0' (~70, **F-036 RESOLVED**).

- **F-036 (RRPZ 'RR Maxcap +0' action+MR) — ⛔ REVERTED.** Naive fix (+73 rows) broke ~12 ref-'RR' rows:
  RRPZ is gated on AddMaxcap1==False (monolith :282-283), which the pipe does NOT maintain at the Renew
  emission (AddMaxcap1=None for both cases) → can't distinguish 'RR Maxcap +0' from 'RR'. R5 violation →
  reverted to F-035 baseline. Correct fix = port the AddMaxcap1 lifecycle (F-027 family, deferred). See
  F-036, L-192/L-193.

**⚠️ L-192: full-month 100% is a LONG TAIL of small per-row roots — track ABSOLUTE aligned/exact counts,
not the 5col% ratio.** NEXT targets (by leverage): the ~100 birth/creation roots (F-006/F-028) + the
TpPdLnum/TpPdLtime value-diffs (260/256) + the remaining mid-lineage cross-depth drift.

## 🎯 MILESTONE (S119, post F-034) — 300-ROW WINDOW ONLY (see correction above)

**Scoped parity (`compare_5col_coldstart.py all --limit 300`, May 1-3 only) — post F-031..F-034:** aeth
98.6 · abtc 99.5 · peth **100** · pbtc 96.4 · fxeth **97.3** · fxbtc 99.5. GLOBAL: MR 0 · crossnum 0 ·
TpPdLtime 0 · TpPdLnum 19 (all F-026); NoTime=0. Within scope, the May 1-3 window is 100% — but this does
NOT generalize to the full month (see above). The F-032/F-033/F-034 fixes are real but localized to this window.

- **F-034 (fxeth 07:16 RR-41PRc branch missing) — ✅ RESOLVED.** `route_engine` emitted `RR-41PRc` at the
  4xn1stC 'to F03' but `_magroute_main.py` had no consumer branch → MP froze, cross-depth never reset, the
  track laddered (5x,6x) and died, dropping the MR=3 block. Ported ref `__init__.py:1526-1551` (ELSE
  sub-branch: MP+=1, Cross sC/fC reset, reinsert MISC_MAGROUTE_MAIN '3n2nC_NEW'). fxeth 96.8→97.3 (NoTime
  5→0, recovered 07:36-09:09 + 01:28-02:31), global MR 1→0, peth held 100. TDD
  `test_f034_rr_41prc_branch.py`. See F-034, L-191.

### (historical) Scoped parity post F-031 + F-032 + F-033: aeth 98.6 · abtc 99.5 · peth 100 · pbtc 96.4 · fxeth 96.8 · fxbtc 99.5; MR 1 · TpPdLnum 20. (Prior S119 baseline: aeth 98.1 · pbtc 95.9 · fxeth 96.0 · MR 3.)

- **F-033 (aeth/fxeth 16:03 new-leg MR = close-mapping fired on -2ndC) — ✅ RESOLVED.** The MISC_MAGROUTE
  isDone `patch_mr_close` must fire ONLY on a +2ndC (cross==1, the TP/MR-end up-cross), not a -2ndC
  (cross==0.1, route continues). Fix: `and cross == 1` (`_magroute.py`). aeth 98.2→98.6, fxeth 96.3→96.8,
  peth held 100, global MR 3→1. TDD `test_f033_magroute_close_only_plus_2ndc.py`. See F-033, L-190.

**Remaining scoped gaps (post F-034):** ONLY **TpPdLnum 19** — ALL F-026 AQlogicAC companion
(`ref=<X> pipe=None`, AQ-gated, OUT of System-A scope per 2026-06-18). MR / crossnum / TpPdLtime / NoTime
are all 0. (Superseded: the prior "MR 1 fxeth 07:36" and "fxeth NoTime 5" gaps were both closed by F-034.)

- **F-032 (pbtc key-7 over-deletion = to-F03 successor inserted at idx+1, not head) — ✅ RESOLVED.**
  The monolith inserts the to-F03 STP_F03/HITFN_F03 at the HEAD (index 0) (`insert(index+1 if
  maginsert['index']!=0 else 0)`, ref `:3438`; F03() always `"index":0`); the pipe used `idx+1` → reversed
  order at pbtc 11:59 → key-7 dispatched before the older STP's 12:08 magexit → over-deleted. Fix:
  `_magroute_main.py` to-F03 branches set `insert_idx=0`; `_core.py` is_magroute_main honors it. **pbtc
  95.9→96.4 (NoTime 20→0, 14:03-18:01 block recovered, clean), peth held 100, no regression.** TDD
  `test_f032_tof03_head_insert.py`. See `docs/ECC/findings/F-032-*`, L-189.

- **R-D** — moot (peth scoped+full 100%).
- **R-E** — DEFERRED. SA(c)-close TpPdL carry gave 0 scoped gain + regressed full parity everywhere
  (peth 100→95); the carry-vs-null discriminator is in the deferred AQ/history layer (F-026). Reverted.
- **F-029** (cap-reinsert id-time drift) — **LANDED** (cap-id preservation `_cap_handlers.py:230`/`:296` +
  the coupled renew-format fix `:1423`). Faithful (pipe cap idt now constant `0307-5000` = monolith),
  regression-free (peth 100, aeth NoTime 0), but **5-col-NEUTRAL**: the cap-id drift was NOT the missing-
  block cause (cap→CAP_BUY matches at 08:47; the 11:33/11:59 `to F03` chain fires in both). The pbtc
  14:03-18:01 block's TRUE root = the **post-11:59 key-7 F03 track lifecycle** (F-012 family, separate/
  deeper). A read-only workflow + the empirical regression pinned a swallowed-strptime latent bug (L-188).
  See `docs/ECC/findings/F-029-*`. **NEXT: dual-run the key-7 MISC_HITFN_F03 track from 11:59 forward.**

**Every remaining scoped gap is now classified — NO quick isolatable win remains:**

| Gap | Count | Class | Status |
|---|---|---|---|
| pbtc + fxeth missing-track `NoTime` rows | pbtc 20 / fxeth 11 in-scope | cap-lifecycle reconstruction | F-028/F-029 — multi-session, R5-gated |
| scoped TpPdLnum diffs (all `ref=<X> pipe=None`) | 20 | AQlogicAC companion-history (F-026) | AQ-gated / System B — **out of System-A scope** |
| scoped MR diffs | 3 | aeth/fxeth 16:03 new-leg `-2ndC`-TP timing; fxeth 07:36 cross-depth | deep (F-012 family) |

**Next-session cap-lifecycle reconstruction (the highest-leverage remaining root, F-029 §Conclusion):** the
faithful port is the JOINT change — (1) preserve `track.id` on cap reinsert (`_cap_handlers.py:230`/`:296`),
(2) ensure the cap→magroute transition + the `_magroute_del_old_double_cap` call use a fresh current-time
`newid` matching the monolith's `trackActive_delOldDoubleCap(newid)` (`:3409`/`:3462`/`:3511`/`:3614`/`:3819`),
(3) confirm the invalidCap→delete (`_core.py:246`) fires on the preserved-id caps. Map all coupled consumers,
port together, regen+measure after each (per L-188). High regression risk — dedicated session.



> ⛔ **PARITY SCOPE (user, 2026-06-18):** the System-A refactor target is
> `reference_main_crypto/modules/cycles/__init__.py` **EXCLUDING the aqsingle-connected AQ-pass block,
> lines 3847–3874** (`PrePostRange`/`SingletonAQtimeConfig` 3847-48 · `misc.aqsingle.AQlogic` 3851,
> System B · `AQlogicAC` 3865 · `AQlogicAO` 3874). **ALL `aqsingle.py`/System B logic is DEFERRED (done
> later) and must NOT be ported into `main_crypto`** — incl. `MRCEnd_data`/MCMR (the close-MR combine,
> F-020) and the **aqsingletype** column; `MRCEnd_data` already lives in System B
> (`main_aqsingle/aq/processors/aq_formula.py:176-221`). Line 3858 (the `"tracker"` row) stays in scope;
> its AQ-derived inputs (`data_single`/`history` MCMR) are deferred. OUT OF SCOPE: the close-row `mr`
> AQ-MCMR combine (F-020) + the companion-TpPdLnum history-half (F-026, faithful rule
> route-first→history→None, `datacollect.py:622-629`). Parity harness must drop `AQlogicAC`/`AQlogicAO`
> rows + the close-combine before scoring. F-001-analogous (don't measure across the A/B boundary).
> Full rationale: F-020 §S118-cont, F-026, `.claude/rules/main_crypto.md`, PLAN-100PCT §Parity Scope.

## DONE — abtc first-divergence FIXED faithfully (F-014, Session 116)

Removed the non-faithful F03 STP-hit **dual-sentinel** branch in `_stp_hit_c5_valid`
(`_magroute_builders.py`); it fired on abtc 19:01 with inputs IDENTICAL to the reference and flipped
HIT-validity HITivSTPiv→HITvSTPiv, cascading the MAGROUTE_MAIN `n2ndC` seed → 21:05 crossnum. Now
`_stp_hit_c5_valid` == reference `F03(STP-hit)` AND exactly (`__init__.py:790-794`). abtc 19:01–21:27
matches reference candle-for-candle.

**Baseline → after (clean full regen, all 6 fresh):** global MR diffs **157→139** (89.6→90.6%);
abtc triple **88→91.7%** (+11 aligned rows), 5col 95.5→95.6; **pbtc 83→87.3%**; **peth held 100%**;
aeth 74.7 · fxeth 71.9 · fxbtc 90.7 unchanged; crossnum 100%. Suite 416 pass / 2 pre-existing fail.

**NEXT TARGET — peth 20:24 cap-buy running-low MSPdL (F-012/F-014):** the dual-sentinel was masking a
separate input bug — pipe `MSPdL=1809.02` < ref `≥1812.49` at peth 20:24, so faithful F03 STP-hit now
yields `HITiv` (ref golden `HITv`). Action-column only (peth 5-col still 100%). Faithful fix = the
cap-buy `Lowest()` window / creation candle (the documented F-012 hardest root). Steps:
1. Dual-run the peth cap-buy that seeds `PdLHit.MSPdL` for the 20:24 STP (extend `ref_capbuy_shim.py`).
2. Find why the pipe's running-low spans a lower candle window than the monolith; port faithfully.
3. Re-run, re-measure; confirm peth 20:24 action = HITv and no 5-col regression.
Then chase the next first-divergences (MR still 139 diffs), characterized Session 116:
- ~~**fxeth @ 05-01 06:21**~~ ✅ FIXED (F-015): F02 RR `ResetValid,TPFS,RR` now emits MRxEND
  (close_mr_num==0→MR1END). fxeth 71.9→74.0, pbtc 87.3→88.2, aeth 74.7→75.8, peth held 100%;
  global MR 139→131. Suite 416/2 pre-existing.
- **aeth @ 05-01 14:16** (MR) — TRACED Session 116 (hypotheses disproven by dual-run, NOT guessed):
  the MAGROUTE track's own MR is correct — `MRCEnd(Last_MP=0, MP=0, …)` returns MRnum=0 → MR=1 (the
  monolith MRCEnd trace `trace_mrcend_aeth.py` confirms the MAGROUTE row is MR=1, matching the pipe).
  The golden CSV shows **TWO rows at 14:16**: the MagBuy entry (BA(o)-1, MC_id A) AND a **close of a
  DIFFERENT parallel track** (`ExitType=BA(c)-3`, MR=3, MC_id B). The displayed MR=3 on the MagBuy
  row is a **row-combine with that parallel BA(c)-3 close**, which the **pipe never emits** (the pipe
  is missing that parallel track / its close). So this is a **track-population + close row-combine**
  divergence (F-012 deep root), NOT the `mr_end_num` simplification nor a cap-buy MP-seed. Needs the
  parallel-track population + tableTransferCombine close-MR dual-run.
- **abtc @ 05-01 02:09** (crossnum+TpPdLnum+TpPdLtime) — NEW globally-earliest after F-014/F-015.
  Traced: the pipe **over-emits an extra `MISC_HITFN_F03` `+1stC ResetValid,RR,TPFS` (MCEND) row**
  the reference does not emit, and the MAGROUTE `n1stC` row shows MR=1 vs ref `MCEND`. The ref's F03
  HIT track transitions/terminates before 02:09 (MAGROUTE emits the MCEND); the pipe's HIT track
  lives one cross longer. **ROOT PINNED (F-016):** at 02:09 the ref fires a HIT close (MCEND) AND a
  MAGROUTE n1stC at the same candle; the monolith `DataDetailTable`/`tableTransferCombine`
  (`datacollect.py:645` / `dataTransferDetail:578`) COMBINES them → ONE row = route crossnum/action/
  TpPdL + close MR (MCEND). The pipe emits them SEPARATELY (no post-loop assembly). **NEXT UNIT = port
  the DataDetailTable row-combine** (acceptance: abtc 02:09 + aeth 14:16; regression-sensitive, full
  validate). Same mechanism as aeth 14:16.
- **pbtc @ 05-03 02:26** (crossnum+MR), **peth @ 05-02 18:38** (EXTRA pipe row), **peth 20:24 MSPdL** — open.

**Session-116 progress (5 faithful fixes, all validated, zero regression vs start):** abtc 95.5→96.0 ·
fxbtc 90.7→91.3 · pbtc 83.0→86.7 · fxeth 71.9→82.4 · aeth 74.7→80.9 · peth 100; **global MR 157→127**;
suite 416/2 pre-existing. Fixes: F-014 (dual-sentinel), F-015 (MR1END), F-017 (F02-RR n1stC-route
recompute), F-016 (DataDetailTable close⊕route combine, enabled after F-017).

**NEXT (globally earliest) — fxbtc @ 05-01 04:04** (crossnum+TpPdLnum+TpPdLtime): pipe has **837 of
the golden's 838 C5-key rows** — missing exactly the 04:04 `2xn1stC Void_F01 MCEND` (TpPdL=C5@03:37);
pipe shows the F02-RR `-1stC ResetValid,RR` instead. The pipe's C5 track does NOT emit its Void_F01
row at 04:04 (not deferred either — count short by 1). Root family = **C5-track Void_F01 emission /
trackActive gate** (intricate; interacts with F-016). NEXT-3: fxbtc 04:04 · abtc 05:50 (MR) · fxeth
07:16 (MR). Then aeth 14:16, pbtc 02:26, peth 18:38/20:24.

**fxbtc 04:04 ROOT (debugged Session 116, no speculation):** monolith `Magroute` 2xn1stC `Void_F01`
(`__init__.py:1152-1166`) is IMMEDIATE — `MP=3` (→MCEND), `DeleteTrack=True`, EMITS the row (emission
gated only by the main-loop `trackActive`, which is False here since the older F02-RR track is MP=3).
The pipe's 2xn1stC `Void_F01` (`_magroute_main.py:263-271`) instead does `if _prev_active:
delete_track=True` (DELETE, no emit) else a TWO-PHASE defer (`_void_f01_pending_mcend`) → the C5 track's
Void_F01 row is dropped (837/838 C5 rows). **REGRESSION-SENSITIVE:** the two-phase Void_F01 was added
for peth (Session 111, peth currently 100%). **RESOLVED diagnosis (F-018):** peth verification done — peth's Void_F01 IS two-phase in the golden
(21:40 MR=1 warn → 21:42 MCEND), and the pipe matches it via a hack. The two-phase vs fxbtc's
immediate-MCEND difference is **`MRCEnd`'s order/TPAction accounting** (`__init__.py:2200`): MP=3 at
2xn1stC Void_F01, then `MRCEnd` returns pMP (MR=1, unmatched order: peth) vs cMP (MCEND, balanced:
fxbtc). The pipe's `mr_end_num` OMITS this accounting; its `_void_f01_pending_mcend` two-phase +
`_prev_active`-delete are non-faithful compensations. **fxbtc 04:04 + aeth 14:16 + peth two-phase all
unify to the MRCEnd order-ledger port (F-018)** — the faithful fix, but regression-sensitive (MR of
every MAGROUTE row). Do as a dedicated unit: port MRCEnd via `_mgr.get_orders()`+MISC_MAG_TP ledger,
remove the Void_F01 hacks, re-validate all 6 + suite (peth stays two-phase, fxbtc 04:04 single MCEND,
aeth 14:16 MR=3).

**Session-116 BOUNDARY (honest):** F-014 + F-015 fixed the two isolatable logic bugs in this region
(global MR 157→131, 5 pairs up, peth 100%, no regression). Every remaining first-divergence — abtc
02:09 (F03 HIT lifecycle), aeth 14:16 (parallel-track MP-progression + close row-combine), pbtc
02:26, peth 18:38/20:24 — is the **deep F-012 reconstruction**: per-track MP-progression / F03
HIT-STP lifecycle / track-population, each needing its own multi-hop dual-run + full-suite
validation. 100% all-5-col all-6-pairs = that dedicated multi-session effort, NOT further one-shot edits.

**Session 116 net (two faithful fixes F-014 + F-015):** global MR diffs **157→131**; 5col abtc
95.5→95.6 · fxbtc 90.7→91.0 · pbtc 83.0→88.2 · fxeth 71.9→74.0 · aeth 74.7→75.8 · peth 100 held;
no regression (416/2 pre-existing). Remaining first-divergences are all the deep MP-progression /
MSPdL / track-population roots = the F-012 multi-session reconstruction.

**ENV BLOCKER:** this shell leaked multiprocessing semaphores across many regens; all-6 regen now
hangs (~3min+/pair). Run further fix-loop iterations in a FRESH shell (per master-prompt operator
note); regen 1 pair at a time and ALWAYS clear `__pycache__` after editing tracker code (a stale
`.pyc` silently masked the abtc fix once this session — verify with a single-pair trace before measuring).

## Mission

`main_crypto/` is the **primary refactor repo**. Target: **100% match (5-column parity:
time, crossnum, mr, tppdlnum, tppdltime) against `reference_main_crypto/`**, measured by
running both systems on the same cold-start npy input via the parity harness.

**DO NOT compare main_crypto vs `reference_static_data_aqsingle/*.csv`.**
Production CSVs have warm EMA state from live running — cold-start comparison is meaningless (F-001).

## Current Parity State (2026-06-11)

| Comparison | Parity | Harness |
|------------|--------|---------|
| **main_crypto vs reference_main_crypto** (March npy, cold-start) | ✅ **100%** — 277/277 tests | `python -m pytest main_crypto/tests/ -q` |
| **May 2025 5-col** (triple-key, 300 ref rows) | peth **63.7%** · pbtc **62.7%** | `python main_crypto/tests/compare_5col_coldstart.py all --limit 300` |
| **May 2025 strict MC_id** | **0%** all pairs | same harness, payload alignment section |

Source: Sessions 93 (March 100%), 99–100 (May triple-key F-008). Strict align blocked by track identity (F-006).

## Phase Checklist

- [x] FIX-1..FIX-11 — all cycle-engine timing fixes landed
- [x] **FIX-11 companion guard** (Session 112) — suppress spurious AQlogicAC when MISC_MAGROUTE_MAIN deleted with rows=[] (C5_New DoubleTrack capinsert path)
- [x] FIX-5 — MCEND at 18:44:00 — **DONE Session 87**
- [x] **P3 Structural refactor DONE (Session 93)** — `tracker_processor.py` (4,793 LOC) → `tracker/` mixin package (8 files, 277 tests green)
- [x] **Parity goal achieved** — 100% main_crypto vs reference_main_crypto on cold npy
- [ ] Dashboard integration — wire main_crypto output to localhost:3000
- [ ] P3 function-level decomposition — `_run_cap_buy` (753L) and `_run_magroute_main` (819L) exceed 800L per method

## TRUE Parity (2026-06-15, Session 114) — full-output repo-vs-repo, 5 columns

**Comparison tool:** `python3.10 main_crypto/tests/compare_output.py all`
- Filters AQlogicAC rows from pipeline, joins on `time`, compares 5 cols: `MR, crossnum, TpPdLnum, TpPdLtime`
- Replaces the 300-row triple-key harness (misleading — F-013)

**Post F-013 None-guard fix (Session 114):**

| Pair | ref | pipe (excl AQlogicAC) | time-matched | 5-col match | % | missing | extra |
|------|-----|----------------------|-------------|------------|---|---------|-------|
| peth | 4411 | 3630 | 4658 | 1971 | **44.7%** | 370 | 414 |
| pbtc | 3852 | 2911 | 3504 | 1814 | **47.1%** | 442 | 376 |
| fxeth | 4414 | 3504 | 4518 | 2109 | **47.8%** | 392 | 327 |
| aeth | 4444 | 3105 | 4094 | 1719 | **38.7%** | 457 | 278 |
| abtc | 3652 | 2852 | 3450 | 1691 | **46.3%** | 388 | 367 |
| fxbtc | 3586 | 290 | 376 | 208 | **5.8%** | 3223 | 15 |

fxbtc STILL DORMANT (different zombie — None fix didn't help fxbtc). All other pairs recovered from dormancy; abtc went 670→2,852 pipe rows.

Note: pipe_rows < ref_rows even for non-dormant pairs because AQlogicAC rows are excluded (they're added by System B, not in reference). The reference also emits MAGROUTE rows that pipeline doesn't — track-creation divergence (F-012).

## THE #1 blocker — fxbtc STILL DORMANT (different zombie, Session 114)

F-013 None-guard fix (MSPdL/CBSPdL `is None → -inf` in `_stp_hit_c5_valid`) recovered
abtc and aeth from dormancy (abtc: 670→2,852 rows). **fxbtc is NOT recovered** (572 rows
vs 3,586 ref). fxbtc has a different MISC_STP_F03 zombie with a different root cause.
Next step for fxbtc: run `trace_stp_f03_zombie.py fxbtc` to find the surviving zombie and
why it doesn't terminate.

## ARCHITECTURAL CONCERN (Session 114) — tracker/ is another procedural monolith

User correctly identified that the current `tracker/` is a mixin-based procedural split,
NOT OOP. 6,777 lines across 10 files; `TrackerProcessor` inherits 7 mixins. The files
_magroute_main.py (1,291 lines) and _cap_handlers.py (1,439 lines) are just the old
monolith with import seams instead of line seams.

**OOP target design — approved Session 114:**

```
tracker/
├── tracker.py           # TrackerQuery — domain queries (track_active, oldest_mag_mp_not3)
├── routes/
│   ├── base.py          # RouteBase(ABC) + RouteResult dataclass
│   ├── cap_route.py     # CapRoute
│   ├── mag_f01.py       # MagF01 (F01 left/right 2ndC+/−)
│   ├── mag_f02.py       # MagF02 (RR route)
│   └── mag_f03.py       # MagF03 (STP/HITFN route)
```

**Session 114 delivered:** RouteBase + RouteResult dataclass, TrackerQuery, and
CapRoute/MagF01/MagF02/MagF03 stubs (delegate to existing mixin methods — 381/383 tests
pass). This is the bridging layer. Logic extraction is next-sessions work.

## THE #1 blocker — F-013 dormancy = downstream of F-012 (CORRECTED Session 113)

Pipeline track machinery goes DORMANT mid-run (no crash): a self-reinserting MISC_STP_F03
zombie (abtc id 91823551) perpetually classifies as `HITivSTPiv`, reinserts forever, and as
the oldest active MAG track (MP!=3) suppresses ALL emissions via the `trackActive` gate.
abtc/fxbtc/aeth produce only 7–23% of ref rows.

**CORRECTION (Session 113):** Line-by-line comparison proves the F03/STP machinery
(`_compute_f03_stp_hit`, `_make_fo3_stp_data`, `2ndCPNum` accounting, terminal exits,
`trackActive` gate) is a **faithful port** of the monolith — and **the monolith ALSO reinserts
in the `HITivSTPiv` branch** (`__init__.py:723-733`) and ALSO freezes the gate id-time at
`split(":")[1]`. So the prior fix target ("make `_f03_route.py` reinsert terminate") is WRONG —
it would diverge from spec and break the 247 March parity tests. Given identical state the
refactor produces identical routes/termination. The zombie is perpetual ONLY because its
creation-time state (`C5_New/MSPdL/CBSPdL/MP`) differs from the monolith's — i.e. **the same
upstream track-creation divergence as F-012/Phase-4**, NOT a separate F03 bug. **Do NOT patch
`_f03_route.py`.** See F-013 CORRECTION section.

## THE blocker to 100% (F-012)

All remaining diffs on the 5 non-peth pairs collapse to ONE root cause: **MAGROUTE_MAIN
cross-depth counter (fc/sc) off-by-one** caused by track-creation timing/initial-state
divergence (aeth: pipe creates 06:07 TpPdL=8 vs ref 06:47 TpPdL=3). Raw `cross` is
identical → cross detection correct; only the depth-gated crossnum / `to F03` transition /
MP increment cascade. `_mag_cross_def` is a faithful port — fix is upstream in the
cap-buy → MAGROUTE_MAIN creation chain (F-006/F-008 track-identity). See F-012.

## Next 3 Sessions (re-prioritised after F-013)

1. **F-013 dormancy root cause (#1) — UPSTREAM, do NOT patch `_f03_route.py`** (corrected
   Session 113). The F03/STP machinery is a faithful port; the zombie is perpetual only because
   its creation-time state diverges from the monolith. Next step = INSTRUMENT the abtc run: dump
   the STP_F03 zombie's `C5_New/MSPdL/CBSPdL/MP/nPdL/pPdL` at successive isDone events, and run
   `trace_track_creation.py abtc` to classify the lineage as EXTRA (pipe-only) or SHIFTED. Then
   chase the cap-buy → MAGROUTE_MAIN / C5 creation gate that produces the divergent state
   (shared root with F-012/Phase-4). Forcing the reinsert to terminate would break 247 parity.
2. **Over-emission (peth/pbtc/fxeth)** — pipeline emits ~150% of ref rows; trace duplicate
   track emissions once dormancy is fixed.
3. **F-012 (MR/TpPdL)** — only meaningful AFTER the runs complete end-to-end.

(Old Phase-4 notes below retained for reference.)

## Next 3 Sessions — RESIDUAL BLOCKER IS PHASE-4 CYCLE ENGINE

Session 112 verified the C5 route creation code (`status_processor._handle_c5_magnetic_route_start`,
`magnetic_strategies`, `SlingValidator`) is a faithful port of monolith `:4099-4137`. The C5
track is created one cross late because the **C1–C6 cycle state machine reaches `status 9`
(or carries different `C{n}.mdl.macd`) at a different candle** — the divergence is UPSTREAM
of the route code. This is the dominant MR blocker (89.4%) and is Phase-4 work.

**Phase-4 entry map built** (`main_crypto/tests/trace_track_creation.py`, gitignored) — compares
tracks by stable anchor `(TpPdLnum,TpPdLtime)`. Residual blocker splits in two:

1. **FIX 2a — missing tracks** (aeth: C5@16:20 28 rows + key-3@09:16 35 rows; fxeth:
   key-3@10:23 25 + key-7@22:52 15). Reference creates these MAGROUTE tracks; pipe never
   does. Chase the C1–C6 status / route-eligibility at those specific candles (why the C5/
   key-3/key-7 creation gate doesn't fire in the pipe). Biggest coverage lever for the 2
   worst pairs.
2. **FIX 2b — over-emission / MP progression** (pbtc, fxbtc, and within aeth/fxeth tracks).
   Tracks created on time but emit more rows with MR one step behind (fxbtc C5@12:35: 37 vs
   29 rows). The track doesn't advance MP→MCEND / terminate when the monolith does — port
   the MP-increment / termination condition. Dominant MR-field blocker.
3. **After each fix:** re-run FULL pipeline, re-measure 5-col, confirm 247 parity green.

Both are Phase-4 cycle-engine timing (regression-sensitive). peth = 0 missing / 0 shifted
(why it's 100%) — the target shape for all pairs.

**Honest status:** isolatable low-risk wins (FIX-11, FIX 1) are done. 100% on all 6 pairs
requires the Phase-4 C1–C6 reconstruction — a dedicated multi-session effort, not a patch.

## Standing Tests (run every session — see `.claude/rules/testing.md`)

```bash
python3.10 -m pytest main_crypto/tests/ -x -q    # parity vs reference_main_crypto (cold npy)
python3.10 main_crypto/tests/compare_5col_coldstart.py all --limit 300  # May 5-col
python3.10 -m pytest main_crypto/tests/test_5col_coldstart.py -v
```
