---
name: project-main-crypto-tracker
description: "Key non-obvious facts about main_crypto tracker architecture — track insertion, companion emission, C5 route behavior"
metadata: 
  node_type: memory
  type: project
  originSessionId: 33866639-17ad-48a3-9923-8665b64e44d8
---

> HISTORICAL (archived 2026-11-12): describes the old oasus_dev / main-repo / Mac workspace layout or a finished phase. Not current; see ../MEMORY.md for current notes.

## main_crypto tracker — non-obvious insertion and companion rules

**Why:** These cost multiple sessions to discover; reading code alone doesn't reveal them.

### Track insertion has TWO mechanisms

1. **Batch insert** (`_core.py:633`): `tracks_to_insert` accumulated during the for loop, inserted after it. Logged as `[BATCH-INSERT]`.
2. **Direct insert** (`status_processor.py:973`): `_mgr.tracker.insert(0, Track(new_id, MISC_MAGROUTE, ...))` called during `engine.process_cycle()` AFTER `process_active_tracks()` returns. NOT logged by the batch mechanism.

Do not assume `tracker_count_after = tracker_count_before - removes + batch_inserts`. The cycle engine may have inserted tracks outside the batch.

### C5-route MISC_MAGROUTE tracks come from status_processor

When a C5 magnetic route fires, `status_processor.py:973` directly inserts a new `MISC_MAGROUTE` track at index 0. This track appears at the START of the NEXT candle, and B28 correctly tags it as new. The `[BATCH-INSERT]` log for the trigger candle does NOT show it.

**How to apply:** When debugging "where did track X come from?" check if the track appears at position 0 and has `cycle=MISC_MAGROUTE`. If so, look at `status_processor.py:972-973`.

### Companion emission MUST be guarded by `_main_row is not None`

In `_core.py` `elif is_magroute_main:` block, `_main_row` is the last row with `_source == "MISC_MAGROUTE_MAIN"` from `rows`. When `_run_magroute_main` returns `rows=[]` (e.g., DoubleTrack capinsert path — C5_New at 2xn1stC with `CapRoute[0].Active_status=False`), `_main_row=None`. `skip_site_b_for_fix10_companion(None, ...)` returns `False` (because `companion_tppdlnum(None) → None → not not None → False`). Without `_main_row is not None` guard, a spurious AQlogicAC companion (MR=1) is emitted. Fix is in `_core.py:372`.

### DoubleTrack capinsert path returns rows=[]

When `_run_magroute_main` is called for a C5_New track at 2xn1stC cross (`mag_cross_type="2xn1stC"`, `TpPdL_keys=['C5_New']`, `MP=0`, `CapRoute[0].Active_status=False`), the function returns `delete=True, rows=[], close_mr_num=None, skip_site_b_close=False`. The DoubleTrack fires `capinsert=True` (new MISC_C4_CAP as `double_track`). No main row is emitted. Companion must be suppressed.

**How to apply:** When a MISC_MAGROUTE_MAIN is deleted at 2xn1stC and produces a spurious companion with MR=1, check if it's a C5_New track hitting the DoubleTrack capinsert path.

### THE blocker to 100% 5-col parity (F-012, Session 112)

After FIX-11, peth=100% but the other 5 pairs are 68–93%. ALL remaining diffs collapse to
ONE root cause: the per-track cross-depth counter (`fc`/`sc`) in MISC_MAGROUTE_MAIN is
off-by-one vs the monolith because the track is **created at a different time/initial
state** (aeth: pipe creates 06:07 with TpPdL key 8; monolith 06:47 with key 3). The raw
`cross` field is IDENTICAL between pipe and ref — cross DETECTION is correct. Only the
depth-gated crossnum / `to F03` transition / MP increment cascade diverge. `_mag_cross_def`
(in `_magroute_builders.py:474`) is a faithful port — do NOT edit it. The fix is upstream
in the cap-buy → MAGROUTE_MAIN creation chain (F-006/F-008 track-identity blocker).
Symptoms: `MR ref=3 pipe=2`, `MR ref=MR1END/MCEND pipe=numeric`, `TpPdLnum ref=3 pipe=8`,
`TpPdLtime` 40-min offset.

**How to apply:** To chase 100%, bisect WHY the cap-buy fires/creates MAGROUTE_MAIN ~40 min
early with a different TpPdL key. Use `main_crypto/tests/dump_all_diffs.py` (gitignored
local tool) to dump all 5-col diffs grouped by pattern. See `docs/ECC/findings/F-012-*`.

### Session 112 outcome (2026-06-14) — F-012 FIX 1 LANDED

FIX 1 (the TpPdL anchor half) is DONE: the CapBuy fC[-1] `CBSPdL<=nPdL` key-8 restart
branch now gates on `_track_active_tppdl("8")` (port of ref `trackActiveTpPdL` :1059) in
`_cap_handlers.py` + `_magroute_builders.py`. Result: 3 pairs up — abtc 92.9→95.5, fxeth
68.1→71.9, aeth 72.9→74.7; TpPdLnum 95.8%, TpPdLtime 99.4%, crossnum 100%; 247 parity green.
Also FIX-11 (`_core.py` companion `_main_row is not None` guard).

**Remaining to 100% = F-012 FIX 2 (deferred, multi-session):** MR (89.4%, dominant blocker).
Root: C5 MISC_MAGROUTE created ONE CROSS LATE via `status_processor.py:973` (misses its
first n2ndC) → cross-depth (fc/sc) off-by-one → shifts every depth-gated `to F03`/HIT
transition + MP increment. This is the F-006 track-identity blocker — NO single isolatable
guard remains; each track's creation timing must be bisected vs the monolith. Two parts:
FIX 2a (missing C5-restart-after-MCEND path, exposed by FIX 1, aeth NoTime 20→57) and
FIX 2b (the cross-depth off-by-one itself). Phase report: PHASE-B38-SESSION-112-REPORT.md.

**Measurement caveat:** ALWAYS re-run the FULL pipeline (`run_a_to_b_may2025.py --silent`)
before measuring 5-col — single-pair regens leave mixed-vintage CSVs; the harness reads all
6 at once. A stale CSV made fxeth read 68.1 when a clean run gives 71.9.

**CRITICAL — F-013 (Session 112, user-prompted repo-vs-repo recheck):** The 300-row triple-key
metric (`compare_5col_coldstart.py`) is MISLEADING — it scores only aligned early-window rows.
The VALID parity is full-output `{pair}_orginal_main.csv` (reference_main_crypto via
`PYTHONPATH=. python3.10 pipeline_runs/may_2025_A_to_B/run_orginal_main.py --pairs ...`) vs
`{pair}_may2025_rows.csv` (pipeline). TRUE 5-col parity: aeth 23% · abtc 9% · peth 57% · pbtc 61%
· fxeth 59% · fxbtc 7% — NO pair 100% (old metric said peth 100/fxeth 71.9/abtc 95.5 — overstated).
**#1 blocker = DORMANCY:** pipeline track machinery goes dormant mid-run (abtc stops emitting at
candle 7148/54720 = May 5; fxbtc May 4; aeth May 16) with NO crash. Root cause: a self-reinserting
MISC_STP_F03 zombie (`_for=TP_ON_NEXT_1ST_CROSS 0x42`) perpetually reinserts itself via the
hit_hit else-branch `_f03_route.py:251-263`, never reaches terminal MP=3, and as oldest active
track suppresses ALL emissions via `_magroute_track_active`/`trackActive`. Fix target: `_run_stp_f03`
is_done route-terminal vs monolith F03STPTrack (~674-733). F-013 > F-012 in priority.
peth/pbtc/fxeth OVER-emit (~150% of ref rows). Note: `"(MISC.)STRING TP"` = MISC_STP_F03 (NOT
MISC_MAG_TP, which is "Mag TP").

**Phase-4 entry map (Session 112 final):** built `main_crypto/tests/trace_track_creation.py`
(gitignored, read-only) — compares tracks by stable anchor `(TpPdLnum, TpPdLtime)` since
MC_id is uuid. It splits the residual blocker into TWO: **FIX 2a (missing tracks)** — aeth
(C5@16:20 28 rows, key-3@09:16 35 rows) + fxeth (key-3@10:23, key-7@22:52) — reference
creates MAGROUTE tracks the pipe never does (coverage); **FIX 2b (over-emission / MP
progression)** — pbtc/fxbtc tracks created on time but emit more rows with MR one step
behind (fxbtc C5@12:35: 37 vs 29 rows; doesn't advance MP→MCEND/terminate when monolith
does). Tracks are mostly created ON TIME (not late as first thought). peth = 0 missing / 0
shifted = the 100% target shape. Both are Phase-4 cycle-engine timing, regression-sensitive.
Gitignored local tools this session: `dump_all_diffs.py`, `trace_track_creation.py`,
`test_track_active_tppdl_guard.py`.

### Session 118 (2026-06-17) — F-022: the "fxbtc C5@12:35 over-emission = Phase-4" claim was WRONG

The fxbtc C5@12:35 track (FIX-2b above, "37 vs 29 rows, doesn't advance MP→MCEND") was NOT
creation-timing. A `nPdL`/`nnPdL` dual-run (`trace_f02rr_fxbtc.py` monolith vs
`trace_pipe_f02rr_fxbtc.py` pipe) proved the track is **byte-identical for 8 crosses**, then the
pipe's nn1stC-range `Lowest` on `RR_PdL['nnPdL']` (`_f02_rr.py:726`) was **gated on `t_fc==2`** (a
porting typo — monolith `__init__.py:401` is `tFcNum==1`, and `track.fcrosses==1` during the range),
so `nnPdL` stayed frozen at its n2ndC seed → flipped the `:407` `nnPdL>nPdL` fork (`ResetValid,RR` vs
ref `ResetInvalid,to F03STP`), cascading the whole 14:16→20:26 block. **One-line fix (`t_fc==2`→`1`):
fxbtc 91.3→97.3, abtc 96.0→97.0, peth 100% held, global MR 125→106, suite 418/2, zero regression.**
Filed F-022. **Lesson (how to apply):** the dual-run / bisect of the cheapest track finds isolatable
"identical-inputs / divergent-transition" bugs that the "track-population Phase-4" framing dismisses —
**bisect each pair's earliest route divergence before accepting a multi-session verdict.** Also: the
300-row triple-key metric IS the canonical parity target this mission (`compare_5col_coldstart.py`),
not the full-output metric F-013 used — they measure different windows. Relates to [[feedback-autonomous-no-pause]].
