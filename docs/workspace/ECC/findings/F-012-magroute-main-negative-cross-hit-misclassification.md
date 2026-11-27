# F-012 — MISC_MAGROUTE_MAIN cross-depth off-by-one from track-creation timing

**Status:** PARTIALLY FIXED (TpPdL-anchor half fixed Session 112; cross-depth half open)
**Date:** 2026-06-14 (Session 112)
**Affects:** aeth, abtc, pbtc, fxeth, fxbtc 5-col parity (peth unaffected → 100%)
**Severity:** HIGH — dominant remaining blocker for 100% parity on 5 of 6 pairs

## FIX 1 (Session 112) — TpPdL['8'] restart guard (DONE)

Root cause of the wrong anchor: the CapBuy fC[-1] `CBSPdL<=nPdL` restart branch
(`_cap_handlers.py`) created a MISC_MAGROUTE_MAIN anchored to TpPdL key 8 whenever key 8
was Active. The monolith (`__init__.py:2929`) additionally gates on
`trackActiveTpPdL(...,'8')` — true only when '8' is the SOLE active cap TpPdL key.
Ported as `_track_active_tppdl()`. Now the aeth 06:46 track defers to key 3 @ 06:47,
matching reference exactly on the first rows.

Result (clean full run): 5-col abtc 92.9→**95.5%**, fxeth 68.1→**71.9%**, aeth 72.9→**74.7%**
(3 pairs up); TpPdLnum 92.9→**95.8%**; TpPdLtime 96.7→**99.4%**; crossnum 100%; 247 parity
tests green; no 5-col regressions. (Earlier "fxeth unchanged" was a stale-CSV artifact —
always re-run the full pipeline before measuring; the harness reads all 6 CSVs at once.)

Side effect: aeth `NoTime` rose 20→~42 — suppressing the wrong key-8 creation EXPOSED a
separate missing creation path (the monolith creates those May-1 18:33+ `C5`/key-3
MAGROUTE_MAIN sub-cycles via another route the port doesn't fully replicate). That is the
next gap, not a regression of the guard (which matches spec, R5).

## FIX 2 (open) — cross-depth (fc/sc) off-by-one + missing C5/key-3 creation path

### FIX 2b detail (Session 112 cont.) — C5 track created one cross late

Traced the fxbtc C5 track (Tp=C5, Tptime 12:35): the REFERENCE emits `12:55 n2ndC MR=1`
as the track's FIRST cross; the PIPE's first row is `13:01 n1stC` — it is **missing the
12:55 n2ndC**. The C5 MISC_MAGROUTE track is created one cross late (via `status_processor.py:973`
C5 route), so its entire `sc`/`fc` depth count is off by one from the start. That shifts
every depth-gated transition (`to F03` / HIT close) and the MP increment, cascading into
the dominant `MR ref=3 pipe=2` bucket (fxbtc 15×, pbtc 14×). The negative-cross
`ResetInvalid`/`to F03` actions ARE implemented (`_f02_rr.py`, `_f03_route.py`) — they
just fire at the wrong candle because the upstream depth is off.

So FIX 2b is the SAME family as FIX 1 (track-creation timing) but in the **C5 route**, not
the cap-buy. MR is now the sole dominant blocker (89.4%, 160 diffs); TpPdLnum 95.8%,
TpPdLtime 99.4%, crossnum 100% are largely solved. No single isolatable guard remains —
each track's creation timing must be bisected against the monolith (F-006 territory).

### FIX 2b — ROOT CAUSE IS UPSTREAM (Session 112 cont., verified)

Audited the C5 creation path end-to-end against the monolith:
- `status_processor._handle_c5_magnetic_route_start` + `magnetic_strategies.should_start_c5_magnetic`
  / `create_c5_magnetic_data` are a **faithful port** of monolith `__init__.py:4099-4137`
  (gate: `status==9 and CROSS==-1 and sling.qualify(C3mdl,C4mdl,C5mdl)` then
  `not any(MISC_C4_CAP RestartCap)` then no same-candle MISC_MAGROUTE; anchor `C5_New` =
  `C5.pdl.l`).
- `SlingValidator.qualify` is a faithful port (`C3>=C4>=C5`, chained, `>=`).

Therefore the C5 track being created one cross late is NOT a defect in the C5 route code.
It is **upstream**: the C1–C6 cycle state machine reaches `status 9` (or carries different
`C{n}.mdl.macd` values) at a slightly different candle than the monolith, so the same gate
fires at a different time. This is the **Phase-4 cycle-engine timing** work (the documented
"hardest phase"), and is the true residual blocker to 100% on the 5 non-peth pairs.

### Phase-4 entry map (Session 112 cont.) — `trace_track_creation.py`

Built a read-only diagnostic (`main_crypto/tests/trace_track_creation.py`, gitignored) that
compares tracks across runs by their STABLE anchor `(TpPdLnum, TpPdLtime)` — MC_id is uuid
(F-010) so it can't identify a track cross-run, but the TpPdL key + anchor time can. Output
per pair flags each ref anchor as `ok` / `SHIFTED(Δmin)` / `MISSING`, plus pipe-only `EXTRA`.

Clean result (300 rows):

| Pair | 5col | MISSING (ref has, pipe doesn't) | SHIFTED |
|------|------|----------------------------------|---------|
| peth | 100 | — | — |
| abtc | 95.5 | — | 6a +15m |
| fxbtc | 89.6 | C5@05-01 03:37 (1 row) | — |
| pbtc | 83.0 | — | key-7 −9m |
| aeth | 74.7 | **C5@05-01 16:20 (28 rows), key-3@05-03 09:16 (35 rows)** | — |
| fxeth | 71.9 | **key-3@05-01 10:23 (25), key-7@05-01 22:52 (15)** | C5@16:20 +2m |

This SPLITS the residual blocker into two crisp sub-problems:

- **FIX 2a (missing tracks)** — aeth/fxeth: the reference creates C5/key-3/key-7 MAGROUTE
  tracks the pipeline never creates (63 rows aeth, 40 rows fxeth). Coverage loss. The
  big C5 tracks that ARE created mostly start on the same candle (e.g. fxbtc C5@12:35 first
  emission 12:55 in both) — so this is about *which* tracks get created, a C1–C6 status /
  route-eligibility difference at specific candles.
- **FIX 2b (over-emission / MP progression)** — pbtc/fxbtc: tracks are created on time but
  emit MORE rows than ref (fxbtc C5@12:35: 37 vs 29 rows, runs to 20:26 vs ref 19:40) with
  MR one step behind — the track doesn't advance MP→MCEND / terminate when the monolith does.

Note: the `EXTRA(pipe-only)` count is noisy (anchor-time formatting + over-emission
sub-anchors; peth shows EXTRA=135 yet is 100%). MISSING / SHIFTED are the reliable signals.

### FIX 2a traced to root (Session 112 cont.) — NOT a missing creation

Traced aeth `C5@16:20` (28 ref rows, 0 pipe rows). The pipe DOES create the C5 track
(`154a4385`, MISC_MAGROUTE, born 16:20 when status 9→10, CROSS=-1). It emits **0 rows**
because:
1. an OLDER coexisting track (`d57cea8c`, becomes MISC_RR at 16:53) is active, so the
   `trackActive` row-gate (ref `:3773-3783` — only the oldest active track emits) SUPPRESSES
   `154a4385`'s rows; then
2. `154a4385` is DELETED at 16:56 on `2xn2ndC cross=1 delete=True` — treated as a stale
   duplicate (ref `:1132` stale-delete).

In the monolith the C5 track is the PRIMARY (no competing `d57cea8c`), so it emits all 28
rows. The divergence is therefore the **different coexisting track population** (an extra
`d57cea8c` in the pipe) — the F-006 track-identity blocker — NOT a C5 creation defect.

This closes the investigation: FIX 2a and FIX 2b are BOTH surface symptoms of ONE deep
cause — the pipeline's track POPULATION at any given candle differs from the monolith's
(extra/missing/differently-aged tracks), which then drives `trackActive` gating, stale-delete,
and MP-progression to diverge. There is no isolatable patch; closing it requires
reconstructing the C1–C6 → route track population candle-for-candle (Phase-4, the documented
hardest phase). Speculative edits to `trackActive`/stale-delete/MP code are NOT made (would
break the 247 green parity tests; no confirmed single root cause).

**Conclusion:** the isolatable, low-risk parity wins (FIX-11, F-012 FIX 1) are exhausted.
The remaining MR gap requires reconstructing the C1–C6 state-machine timing to match the
monolith candle-for-candle — a dedicated multi-session Phase-4 effort, highly
regression-sensitive (247 parity tests), not amenable to a single speculative edit.
Speculative changes to the C1–C6 machine are explicitly NOT made here (R5 + no confirmed
single root cause → systematic-debugging discipline forbids guessing).

## Summary

The single root-cause family behind ~all remaining 5-col diffs on the 5 non-peth pairs is
how `MISC_MAGROUTE_MAIN` computes the per-track `crossnum` (Nx depth code) and the MP
counter when a **negative raw cross** (`-2ndC` / `-1stC`) arrives mid-track.

Upstream cross **detection is correct** — the raw `cross` field is identical between
reference and pipeline. The divergence is entirely in the magroute-main cross *classification*
(`_mag_cross_def` / crossnum normalization) and the resulting MP-close path.

## Ground Truth (fxbtc, 2025-05-02)

| time | raw cross (both) | REF crossnum | REF action | PIPE crossnum | PIPE action |
|------|-----------------|--------------|------------|---------------|-------------|
| 16:11 | `-2ndC` | `-2ndC` | Nothing | `3xn2ndC` | FS |
| 16:12 | `-1stC` | `-1stC` | **HITvSTPv,TPRMS** (MR2END) | `3xn1stC` | RR |
| 16:33 | `-2ndC` | `2xn2ndC` (MP=2) | nothing | `2xn2ndC` (MP=1) | nothing |

- **REF**: the `-2ndC`/`-1stC` at 16:11–16:12 are recognized as a HIT/STP reversal →
  raw negative crossnum preserved → `MR2END` close → **MP increments 1→2**. The next
  sub-cycle (16:33) opens at MP=2 → `MR=3`.
- **PIPE**: the same raw crosses are counted as `3xn2ndC`/`3xn1stC` continuation depth →
  FS/RR, no close → MP stays 1. Next sub-cycle stays `MR=2`.

Result: the entire downstream track lineage carries `MR` one step behind reference
(`ref='3' pipe='2'`, the largest MR bucket: fxbtc 15×, pbtc 14×).

## Related downstream symptoms (same root cause)

1. **MR off-by-one** (`ref='3' pipe='2'`, `ref='1' pipe='3'`) — MP counter desync.
2. **MR close markers vs numeric** (`ref='MR1END'/'MR2END'/'MCEND' pipe='1'/'2'/'3'`) —
   the close path that emits the END marker never fires because the cross was
   misclassified as continuation.
3. **TpPdL anchor drift** (`TpPdLnum ref='3' pipe='8'`; `TpPdLtime ref='06:47' pipe='06:07'`,
   aeth+fxeth ~45+38 diffs) — the MAGROUTE_MAIN track is created ~40 min early with a
   different "Active" TpPdL key, then the wrong anchor propagates through the lineage.
   (aeth and fxeth share the same ETH underlying → identical divergence in both feeds.)

## TRUE root cause (deeper trace, fxbtc)

`_mag_cross_def` is a faithful port — the crossnum is a pure function of
`(cross, cross_type, fc, sc, mp)`. The divergence is NOT in the classifier; it is in the
**accumulated cross-depth counter (`fc`/`sc`) being off by one**, which began earlier in
the track's life:

| time | REF | PIPE | note |
|------|-----|------|------|
| 15:48 | `3xn2ndC` (sc=2) | `2xn2ndC` (sc=1) | depth already off by 1 |
| 16:10 | `3xn1stC` **to F03** | `2xn1stC` voidMagBuy | REF transitions to F03; PIPE does not |
| 16:11–12 | `-2ndC`/`-1stC` F03 HIT → MR2END | `3xn2ndC`/`3xn1stC` continuation | cascade |

Because the pipe depth is one less, the depth-gated `to F03` transition fires one cross
later (or not at all), so the track never becomes an F03 HIT/STP track, never takes the
negative-cross close path, and MP never increments. Everything downstream cascades.

The off-by-one in `fc`/`sc` traces back to **MISC_MAGROUTE_MAIN creation timing** — the
track is created earlier (aeth: ~40 min early at 06:07 vs ref 06:47) and/or with a
different initial cross-depth/TpPdL anchor than the monolith. This is the same
"track identity" blocker as F-006 / F-008 / L-178.

## Why deferred

- The defect is in cap-buy → MAGROUTE_MAIN **creation timing + initial cross state**,
  upstream of `_mag_cross_def`. Reproducing the monolith's exact creation point requires
  reconstructing the full DoubleTrack/cap-buy chain that incubates the track (L-161).
- This code path is covered by the 247 green March cold-start parity tests — high
  regression risk; needs the exact monolith condition before editing (R5).

## Next step (proposed)

1. Bisect the cap-buy → MAGROUTE_MAIN creation for the aeth 06:07/06:47 track: why does
   the pipe create at 06:07 with TpPdL key 8, monolith at 06:47 with key 3?
2. Compare initial `fc`/`sc`/`MP`/`TpPdL` at creation vs the monolith spec branch.
3. TDD-reproduce the creation point; port the exact condition; re-run pipeline; re-measure
   5-col; confirm 247 tests stay green.

## Session 115 — foundation PROVEN clean + May full-output corroboration

Independent bottom-up dual-run (new permanent regression tests, all green) confirms the
divergence is NOT below `process()`:

| Layer | Result | Test (main_crypto/tests/, gitignored) |
|-------|--------|----------------------------------------|
| npy input (6 pairs) | byte-identical (sha256) | inline |
| SR lines (6 pairs) | identical incl. nnextR/nnextS + `_lines` | `test_sr_orginal_main_parity.py` (extended) |
| MACD+Signal (6 pairs) | identical per-candle | `test_macd_signal_parity.py` (new) |
| Cross **value** (6 pairs) | identical per-candle | `test_cross_parity.py` (new) |

This upgrades F-012's assertion "cross detection is correct" from a spot-check to a proven
invariant. The entire gap is at/below `process()` — the C1–C6 + route layer.

First-divergence locator (`find_first_divergence.py`, new, tracker-rows-only) on the **May
full-output** independently lands on the SAME root cause for all 3 fresh pairs:
- abtc @ 2025-04-30 21:05 — ref `-1stC` (ResetInvalid, ladder ends) vs pipe `3xn1stC` (ladder continues 4x→5x)
- aeth @ 2025-05-01 14:16 — ref MR=3 on n1stC MagBuy vs pipe MR=1
- peth @ 2025-05-02 18:38 — ref terminated at 4xn1stC MCEND vs pipe over-emits 5x/6x

→ pipeline **over-extends the Nx cross ladder** instead of resetting/terminating on reversal,
exactly F-012's "negative cross counted as continuation depth" — confirmed on May data.

**METRIC DISCREPANCY (action needed):** F-012's numbers below are MARCH cold-start first-300-rows
(`compare_5col_coldstart.py`). The OOP-refactor master prompt + Session 114/115 use MAY
full-month output (`compare_output.py`): abtc 46.3 · aeth 38.7 · fxbtc 5.8 · fxeth 47.8 ·
pbtc 47.1 · peth 44.7. The gap **compounds over the month**, so full-May is far lower than
first-300. Pick ONE canonical parity metric before Phase-4 or progress will look contradictory.

## Session 115 — abtc first-divergence instrumented (H1 disproven, dual-sentinel confirmed non-faithful)

Drilled abtc's first 5-col divergence (@21:05 `-1stC`+ResetInvalid vs `3xn1stC`). Traced the
action/route flow: crossnum/MR match 18:20→20:56, but route flow diverges at **18:51** — pipe
assigns `MISC_RR_F02` while ref's flow differs, and the F03 HIT-validity diverges at 19:01
(ref `HITiv` / pipe `HITv`). Hypothesised the cause was `_stp_hit_c5_valid`'s non-faithful
"dual-sentinel" branch (`_magroute_builders.py:949–963`, absent from ref F03 `:790–795`).

**Temp instrumentation (reverted) on `_compute_f03_stp_hit` proved:**
- `_compute_f03_stp_hit` is **NOT called at 18:51–19:01** → the 19:01 HIT-validity comes from a
  DIFFERENT F03 path. **H1 disproven** for the first divergence. The 19:01/21:05 divergence is the
  **route-type / track-population** issue (the documented F-012 Phase-4 root cause), NOT a single classifier.
- The **dual-sentinel branch IS non-faithful** — it fired and flipped HIT-validity False→True at
  3 abtc candles (04-30 23:01, 05-25 23:04, 06-08 01:18), e.g. MSPdL=93624 CBSPdL=93605 nPdL=94328
  pPdL=94415: faithful=False, actual=True. Real spec deviation (locked by `test_stp_hit_c5_dual_sentinel`,
  added for peth 20:24) — but a SEPARATE issue, not abtc's first divergence.

**Conclusion (reinforces the main F-012 verdict):** the first divergence has NO isolatable single-edit
fix — it is the track-population/route-type reconstruction (Phase-4). The dual-sentinel branch is a
known compensating patch to revisit during a faithful re-derivation, with peth-regression risk.

### Session 115 CORRECTION + experiment result

A clean `_run_stp_f03` entry trace (reverted) on abtc 19:01 supersedes the earlier
"H1 disproven" note (that trace never fired at 19:01 — unreliable):
- abtc 19:01: `is_done=True`, nPdL=94328 pPdL=94415 MSPdL=93624 CBSPdL=93605.
  Faithful F03 condition → **HITiv** (== reference). Dual-sentinel branch (`cbs<ms`,
  `n≤pPdL`) overrides → **HITv** (pipeline's wrong value). **So the dual-sentinel branch
  IS the cause of abtc's 19:01 action divergence — H1 confirmed.**
- The faithful condition is CORRECT for abtc; the branch breaks it. peth 20:24 needs HITv
  but the faithful condition gives HITiv → **peth has an upstream PdL-input bug the branch
  masks** (test_stp_hit_c5_dual_sentinel encodes the masked behavior).
- **Experiment (remove branch, regen):** 5-col parity NEUTRAL (abtc/aeth flat, peth +0.1)
  because the HIT-validity lives in the *action* column, not the 5 parity columns, and does
  not cascade to 5-col for abtc. Reverted (no 5-col gain, breaks the peth test).

**Disciplined fix path (non-speculative):** fix peth 20:24's upstream PdL inputs so the
FAITHFUL condition yields HITv for peth too; THEN remove the dual-sentinel branch → both
abtc and peth faithful. Row-by-row (incl. action column) parity needs this; 5-col alone won't show it.

### Session 115 — FULL trace chain to root (peth 05-05 20:24), end-to-end

Pipeline runtime at peth 05-05 20:24 (traced, reverted): `MSPdL=1809.02 CBSPdL=1798.54
nPdL=1812.49 PdHShrt=1824.4 C5_New=None is_done=True`. Faithful F03 STP-hit condition
(`(PdH≥MS or ≥CBS) and (nPdL≤MS or ≤CBS)`) → `n_ok=False` → **HITiv**. Golden CSV shows
**HITvSTPiv** → reference's actual MSPdL/CBSPdL must differ (need MSPdL≥1812.49 for n_ok).

Origin of MSPdL/CBSPdL (reference monolith):
- `PrepCap` seeds `PdLMag.MSPdL=inf` (`__init__.py:1704`).
- Cap-buy phase updates `MSPdL = C4Buy.Lowest(...)` — the **running lowest low** (`:1774`).
- MAGROUTE_MAIN creation from cap-buy sets `MSPdL = cap.data['MSPdL']` (running low),
  `CBSPdL = cap's TpPdL` (cap-buy fn) (`:2650/2678`) — the "dual-sentinel resolve".

**Root:** MSPdL is a running-lowest over the cap-buy window. Pipeline's 1809.02 < ref's
(≥1812.49) ⇒ **the pipeline's cap-buy track spans a different candle window (lower low)
than the monolith** = the cap-buy → MAGROUTE_MAIN **creation-timing** divergence (F-012's
documented root, L-161). Full chain, no speculation:
`F03 HITv/iv ← MSPdL/CBSPdL ← FO3_STP_DATA ← RR_PdL ← PdLMag@2650 ← cap Lowest@1774 ← cap-buy creation window`.

Confirms there is NO single-edit fix: the fix is reconstructing the cap-buy/DoubleTrack
creation timing to match the monolith candle-for-candle (Phase-4, the hardest phase).

## Session 118 — NEXT R-A target bisected: aeth 07:00 `magnetic_route` F03-vs-continue decision

After F-024, aeth's earliest non-F-020 R-A divergence bisects to the May-3 block. The track
(MC e7c1ad0f ref / 4c72a5ab pipe, TpPdL C5) is byte-identical for 2 crosses (06:49 MR1END, 06:51
2xn2ndC MR=2), then diverges at **07:00 (2xn1stC)**:
```
REF  07:00  2xn1stC  to F03  →  07:11 +2ndC HITvSTPv → 07:16 -1stC HITvSTPv,TPRMS MR2END (MP 2→3) → 07:26 2xn2ndC MR=3
PIPE (no 07:00 to-F03)        →  07:11 3xn2ndC FS    → 07:16 3xn1stC RR (stays MP=2)              → 07:26 2xn2ndC MR=2
```
**Monolith ground truth (`trace_magroute_fxeth.py aeth 2025-05-03 06:48 07:18`):** at 07:00
`MagCrossType=2xn1stC`, **`mag_route='F03'`, `mag_action='to F03'`** (sC=2, fC=1, MP=1) — the
monolith's `magnetic_route` returns `'F03'` so the 2xn1stC transitions to F03 (HIT path → MP→3). The
pipe's `MagneticRouteEngine.determine_route` returns a non-F03 route (continues the magroute ladder →
3xn2ndC at 07:11, MP stays 2) → MR ref=3 pipe=2 from 07:26.

**Class:** this is the **`magnetic_route` route-classification (F03-vs-continue)** decision —
`C4Buy.magnetic_route` (monolith) vs the pipe's `route_engine.determine_route` — a DEEPER function than
F-022 (Lowest typo) / F-023 (missing invalidCap call) / F-024 (missing MP-branch). The pipe HAS a
2xn1stC `route_val=="F03"` branch (`_magroute_main.py:412`), so the divergence is in the **route value**
returned by `determine_route` at 07:00, not the handler. **Next step (fresh session):** trace the pipe's
`determine_route` route + its PdL/MdH/depth inputs at aeth 07:00 (wrap `MagneticRouteEngine.determine_route`
or `_run_magroute_main`'s `magroute`); compare to the monolith `magnetic_route` 'F03' condition in
`C4Buy.py`. If inputs identical → isolatable route-logic fix; if inputs differ → upstream depth/PdL.
Tools: `trace_magroute_fxeth.py <pair> <date> <lo> <hi>` (now parameterized). Likely shares the root with
pbtc's earliest fork (same F03-decision family).

### ⇒ aeth 07:00 RESOLVED to root: trackActive/population divergence (F-006), NOT a route-logic bug

Dual-ran BOTH sides (`trace_magroute_fxeth.py aeth` monolith + `trace_pipe_route_aeth.py` pipe):
- **The route classifier is FAITHFUL** — the pipe's `MagneticRouteEngine.determine_route` at aeth 07:00
  (2xn1stC, sC=2/fC=1/MP=1, nPdL=1822.75, nnPdL=1817.55) returns **`route='F03', action='to F03'`** —
  IDENTICAL to the monolith `magnetic_route`. Not the divergence.
- **The handler gate is FAITHFUL** — monolith 2xn1stC F03 branch (`__init__.py:1199`) =
  `elif trackActive(TrackObj.id) == False and magroute['route'] == "F03":`; the pipe (`_magroute_main.py:412`)
  = `elif not _prev_active and route_val == "F03":`. Same gate (`trackActive==False`).
- **⇒ The ONLY remaining difference is the `trackActive` VALUE.** The monolith's `trackActive(id)==False`
  at 07:00 (so F03 fires); the pipe's `_prev_active = TrackerQuery.track_active(track.id) == True` (so the
  handler takes the `:264 if _prev_active:` branch and never reaches the F03 transition → continues the
  ladder, MP stays 2). The pipe's track is **suppressed** because a DIFFERENT coexisting track makes it
  not-the-oldest-active. **This is the F-006 track-POPULATION divergence** (different/extra coexisting
  tracks → different `trackActive` result) — the documented deepest root — NOT an isolatable route/handler
  fix like F-022/F-023/F-024.
- **`track_active` gate logic VERIFIED FAITHFUL (S118):** `tracker.py:49-87` is a 1:1 port of monolith
  `trackActive` (`:973-999`) — same cycle set (MAGROUTE_MAIN/C4_CAP_BUY/CAP_BUY/MAGROUTE/HITFN_F03/
  STP_F03/RR_F02), `MP != 3`, strict `< check_time` id-time, plus the MISC_MAG_TP clause. So the gate is
  NOT a bug. **⇒ aeth 07:00 reduces IRREDUCIBLY to the track POPULATION** — the pipe has an OLDER active
  track (one of those cycles, MP≠3) that the monolith doesn't, suppressing the pipe's track. Route
  classifier ✓ faithful, handler gate ✓ faithful, `track_active` ✓ faithful — the ONLY variable is which
  tracks coexist. This is the F-006 / Phase-4 C1–C6 creation-timing reconstruction (the documented
  hardest phase), NOT an isolatable edit.
- **Next step (F-006, multi-session):** snapshot ALL active tracks at aeth 07:00 (pipe vs monolith) to
  identify the EXTRA older active track, then trace ITS creation back (recurses into the cap-buy/C5
  creation timing). Tools: extend `trace_capcount_*` to all cycles; `trace_track_creation.py aeth`.

### F-006 investigation (Session 118) — narrowed to the PER-CANDLE DISPATCH, NOT trackActive/route

Started the F-006 reconstruction (user-directed). Population snapshot at aeth 07:00
(`trace_pop_pipe_aeth.py`): the pipe has the **MAGROUTE_MAIN `0303-2400` (MP1, key R5 = the C5 track)**
+ a NEWER `C4 CAP 0307-0000` — i.e. **NO older active track** → `track_active(0303-2400)` should be
False → `_prev_active` False → the `:446` F03 branch *should* fire. **Contradiction** (the pipe does not
transition). Direct instrumentation of `_run_magroute_main` (temporary gated print at the return, since
reverted) showed it fires at **06:51 and 07:11 but NOT at 07:00** — and `_run_magroute_main` has NO early
returns (only `:1308`), `determine_route` is at `:190` inside it. So **`_run_magroute_main` is not entered
for this track at 07:00**, while the monolith's `Magroute` processes the 2xn1stC→`to F03` there.
**⇒ The aeth 07:00 divergence is in the PER-CANDLE DISPATCH / track-iteration** (which track is processed
with which cross at 07:00) — a layer ABOVE `_run_magroute_main`, and above trackActive/route/gate (all
three proven faithful). The track's `fcrosses` does go 0→1 across 06:51→07:11 (the 07:00 1st-cross IS
counted), but the handler isn't invoked at 07:00. **Apparent trace tension to resolve next:** the
`determine_route` trace (`trace_pipe_route_aeth.py`) logged a 07:00 `2xn1stC→'F03'` call (which would
require `_run_magroute_main` at 07:00 to stamp its time), yet the return-debug didn't fire at 07:00.
**Next F-006 step:** combined single-run instrumentation of the per-candle dispatch loop (`_core.py
process_active_tracks` track-iteration + cross assignment) at aeth 07:00 — does the loop iterate the
MAGROUTE_MAIN with the 07:00 cross, or assign that cross elsewhere / skip it? Tools: `trace_pop_pipe_aeth.py`,
`trace_pop_mono_aeth.py` (active-track population, all cycles), `trace_pipe_route_aeth.py`,
`trace_magroute_fxeth.py <pair> <date> <lo> <hi>`. This is the deep cross-dispatch reconstruction
(multi-session) — route classifier, handler gate, and `track_active` logic are ALL ruled out faithful.

#### F-006 dispatch-loop drill (Session 118, cont.) — track NOT in active_tracks at 07:00 start

Drilled the per-candle dispatch (`_core.py process_active_tracks`). **Robustly confirmed via TWO
independent gated debug placements** (both since reverted): (1) the `_run_magroute_main` return-debug
(`:1308`) fired at **06:51 and 07:11** only; (2) a debug at the `_mag_cross_def` early-return (`:171`,
BEFORE any bail), gated to 06:58–07:09, fired **NOWHERE**. ⇒ **`_run_magroute_main` is NOT ENTERED for
this track at 07:00** (nor any candle 06:52–07:10); it is processed at 06:51, gap, then 07:11. The
monolith processes the track's 2xn1stC→`to F03` AT 07:00.

The dispatch (`_core.py:344 elif is_magroute_main: → _run_magroute_main`) is **unconditional** (not
cross-gated) for every track in `active_tracks` (snapshotted at `:131`, call entry). The post-call
population (`trace_pop_pipe_aeth.py`) shows the MAGROUTE_MAIN PRESENT at 07:00. ⇒ **the track is NOT in
`active_tracks` at the START of the 07:00 call — it was removed and re-inserted across ~06:52–07:00**
(the start-of-call snapshot lacks it; it reappears post-call). So the F-006 root is the **track
removal/reinsertion lifecycle / presence timing** (likely the C5/`status_processor.py:973` reinsertion
that fires AFTER `process_active_tracks` — see the [[project-main-crypto-tracker]] memory note), NOT the
per-cross handler. The monolith keeps the track continuously active and processes the 07:00 cross.

**Next F-006 step (deep, multi-session):** instrument the track REMOVE/REINSERT around aeth 06:52–07:00
— why does the pipe remove this MAGROUTE_MAIN (06:52–06:59) and reinsert it at 07:00 (missing the 07:00
cross-processing) while the monolith keeps it active? Trace `tracks_to_remove`/`tracks_to_insert` +
`status_processor` C5 insertion for this track in that window. This is the C1–C6 → track-creation
timing reconstruction (the documented hardest phase). NOTE: a per-candle loop-level debug at
`process_active_tracks` entry did NOT fire at 07:00 — resolve the time-extraction (the method's `time`
arg vs the wrapper's) when re-instrumenting; gate the next debug on TRACK IDENTITY (TpPdL key 'R5'),
not time, to capture the exact remove/reinsert candle sequence.

#### F-006 remove/reinsert drill (Session 118, cont.) — track PRESENT; fc-cross at 07:00 not processed; INSTRUMENTATION BLOCKED

Built a PRE-call presence trace (`trace_presence_aeth.py`, reliable — external `process_active_tracks`
wrapper): the R5 MAGROUTE_MAIN (id-time 0303-2400, MP1) is **present in `active_tracks` at EVERY candle
06:50–07:16, including 07:00** (cross=-1). So the earlier "removed/reinserted" hypothesis is WRONG —
the track is continuously present. At 07:00 the fc-cross IS counted (`addCross` → fcrosses 0→1, visible
at 07:01). The dispatch chain (`_core.py:256-344`) has **NO gate/continue** before `is_magroute_main`
(`:344`) — it's unconditional for `cycle==MISC_MAGROUTE_MAIN`.

Yet THREE body-placed debugs agree `_run_magroute_main` is **entered at 06:51 and 07:11 (the sc-cross
candles, cross=0.1/1) but NOT at 07:00 (the fc-cross, cross=-1)**: the `:1308` return-debug fired only
06:51/07:11; the `:58` entry-debug (before any early return) and the `:171` mag_cross_type debug, gated
to 06:58–07:02, fired NOWHERE. So the pipe processes this MAGROUTE_MAIN on its 2nd-crosses but NOT the
1st-cross at 07:00 — exactly where the monolith does 2xn1stC→`to F03`.

**⚠ INSTRUMENTATION OBSTACLE (blocks the final mechanism):** time-gated `print(file=sys.stderr)` debugs
placed INSIDE the method body did not fire at 06:58–07:02 even though the external `process_active_tracks`
wrapper (presence trace) DID fire at 07:00 (same call, same `time` param). The `:1308` return-debug fired
at 06:51/07:11 (so body-stderr capture works at SOME candles). This inconsistency — body time-gated prints
silent at 07:00 while the external wrapper sees 07:00 — prevented pinning whether the fc-cross is skipped
by an `addCross`/`isDone` interaction, a re-dispatch, or a candle-time mismatch. The lone "07:00"
`determine_route` log is likely a `_NOW`-staleness artifact (determine_route at `:190` is AFTER the `:172`
early return, which the body debugs show isn't reached at 07:00).

**Next F-006 step (cleaner harness REQUIRED):** do NOT use time-gated stderr prints in the body. Instead
append events to a MODULE-LEVEL list UNCONDITIONALLY (`(time_str, track_id, mag_cross_type, cross, event)`)
from inside `process_active_tracks` AND `_run_magroute_main`, and dump the list post-run via an external
wrapper (like `trace_presence_aeth.py`). Then determine, for the R5 track at 07:00: is `_run_magroute_main`
entered? does `_mag_cross_def` return None (early-return `:172`)? what is `mag_cross_type`? That pins the
fc-cross-skip mechanism. Robust findings so far: route classifier ✓, handler gate ✓, `track_active` ✓,
track-presence ✓ — the divergence is in fc-cross HANDLING at 07:00. Tools: `trace_presence_aeth.py`,
`trace_pop_{pipe,mono}_aeth.py`, `trace_magroute_fxeth.py <pair> <date> <lo> <hi>`.

#### ⇒ RESOLVED via clean harness (Session 118) — aeth 07:00 = CROSS-DEPTH off-by-one (F-012 core)

Replaced the unreliable body stderr prints with a clean EXTERNAL wrapper of `_run_magroute_main`
(`trace_call_aeth.py`, records each call to a list, dumps post-run — the harness the obstacle note
prescribed). DEFINITIVE: `_run_magroute_main` is called for the R5 track at **every candle 06:50–07:16
EXCEPT 07:00** (jumps 06:59→07:01; the fc-cross at 07:00 is counted via `addCross`, fc 0→1, visible at
07:01). The DEPTH is the root:
- 06:51 cross=0.1 → pipe **sc 0→1** (its FIRST 2nd-cross). Monolith 06:51 → **sC 1→2** (its SECOND).
- 07:00 → pipe **sc=1** (n1stC). Monolith → **sC=2** (2xn1stC).

**The pipe is ONE 2nd-cross BEHIND (sc=1 vs sC=2), and it ORIGINATES BEFORE 06:51** — the monolith
already had sC=1 entering 06:51 while the pipe had sc=0. That off-by-one makes the 07:00 fc-cross
classify as **n1stC (not 2xn1stC)** → the `2xn1stC→to F03` transition the monolith takes never fires →
pipe continues the ladder → MR ref=3/pipe=2 from 07:26. **This is exactly this finding's headline
cross-depth-off-by-one thesis**, now confirmed candle-for-candle for aeth via clean instrumentation;
route classifier, handler gate, `track_active`, and track-presence are ALL ruled out faithful — the sole
divergence is the accumulated **sc count** (one 2nd-cross missing, from before 06:51).

**Next bisect (recurse EARLIER):** trace this R5 track's sc/fc from its creation (TpPdLtime/anchor)
forward to 06:51 — find the candle where the pipe's sc fails to increment where the monolith's does
(the missing 2nd-cross). That candle is the true earliest aeth R-A root (a cross-counting / cross-depth
divergence on this MAGROUTE_MAIN, upstream of 06:51). Same cross-depth family as fxeth/pbtc. Tool:
`trace_call_aeth.py` (external wrapper, RELIABLE — use this pattern, not body time-gated prints).
(Secondary note: the lone 07:00 `_run_magroute_main` skip is consistent with the off-by-one depth
producing a no-op/early classification at that candle; the root is the sc count, not the skip.)

#### ⇒ RECURSED EARLIER (Session 118) — root is the RR_F02→MAGROUTE_MAIN (MP=1) re-creation seam

Extended `trace_call_aeth.py` to the track's creation (id-time 0303-2400, 03:20→06:52) and ran the
monolith `Magroute` trace over the same window. The id-time-0303-2400 track is ONE physical lineage:
- It begins as a **C5_New MAGROUTE_MAIN (MP=0)** accumulating crosses 03:51→05:42 (fc/sc reach 4/4 pipe,
  4/5 monolith).
- At **05:42 CROSS=1, MagCrossType=5xn2ndC, `magroute['route']=='F024-52PRd'`** (monolith `__init__.py`
  :1599) → **`DeleteTrack:True` + insert `MISC_RR_F02`** (cycle `MISC_RR_F02`, `_for
  TP_ON_NEXT_NEXT_2ND_CROSS`, magdata `FO2_DATA(... 'R4' ...)`, gated `data['MP'] < 3`). Pipe shows the
  same as `del=True ins=True` on the C5_New track at 05:42.
- The `MISC_RR_F02` track is processed by **F02RRTrack** (`__init__.py`:269 / pipe `_f02_rr.py` — the
  SAME module as F-022) across ~05:43–06:48, then transitions to a **MAGROUTE_MAIN with MP=1**.

**Divergence (the root):** the monolith's MP=1 MAGROUTE_MAIN enters its first `Magroute` call at **06:49
with `data['Cross']` sC=1, fC=1** (depth carried); the pipe's R5 MAGROUTE_MAIN enters its first
`_run_magroute_main` at **06:50 with fcrosses=0, scrosses=0** (reset). `MAGROUTE_DATA.__init__`
(`misc/variables.py`:128) seeds `Cross={'TpPdL':CROSS, 'n2ndC':…}` and **never sets fC/sC** — so the
monolith's fC=1/sC=1 is NOT a literal seed; it is **carried/accumulated through the RR_F02→MAGROUTE_MAIN
transition** (the new MP=1 track is "older": it already counted one 1st-cross + one 2nd-cross by 06:49,
and its first Magroute dispatch is one candle EARLIER, 06:49 vs the pipe's 06:50). The pipe re-creates
the MP=1 MAGROUTE_MAIN fresh at 0/0. → monolith 06:51 sC 1→2, 07:00 fC 1→2 = **2xn1stC → to F03**;
pipe 06:51 sc 0→1, 07:00 fc 0→1 = **n1stC → no F03**. MR ref=3/pipe=2 from 07:26.

> ⚠️ **DISPROVED for aeth (Session 118).** The cross-depth-off-by-one / RR_F02-seed hypotheses below
> were artifacts of reading the WRONG counter (`track.fcrosses` instead of `data['Cross'].fC`, which is
> what `MagCrossDef` reads). Clean re-instrumentation (`data['Cross']` + an external `_run_magroute_main`
> wrapper) showed the pipe's cross-depth IS faithful (fC1/sC1 at 06:50, fC1→2 across 07:00) and the
> 07:00 fc-cross IS dispatched and classified `2xn1stC` → route `F03`. **The real aeth-07:00 root is a
> swallowed `TypeError` (CBSPdL=None) in `_compute_f03_mag_hit` — see [[F-025]].** Keep the text below
> only for the fxeth/pbtc cross-depth thread (still open).

**(aeth — SUPERSEDED by F-025)** TRUE EARLIEST aeth R-A ROOT = the RR_F02 → MAGROUTE_MAIN (MP=1) re-creation in `_f02_rr.py`: the
pipe's transition does not carry the prior cross-depth (fC=1/sC=1) into the new MAGROUTE_MAIN; the
monolith's does. NEXT: trace F02RRTrack (monolith :269) vs pipe `_run_rr_f02_track`/`_f02_rr.py` over
aeth 05:42–06:50 — pin the exact candle/branch where the monolith's new MAGROUTE_MAIN inherits fC=1/sC=1
(carried cross state or a transition cross counted) while the pipe starts at 0/0. This is in the F-022
family (same module). Once the carry is ported faithfully, aeth 07:00→to-F03 fires and the 07:26 MR
ref=3/pipe=2 closes. Tools: `trace_call_aeth.py` (pipe, ext wrapper), `trace_magroute_fxeth.py aeth
<date> <lo> <hi>` (monolith Magroute) — both RELIABLE.

## Measurement (Session 112, after FIX-11 companion guard)

| Pair | 5-col % |
|------|---------|
| peth | 100.0 |
| abtc | 92.9 |
| fxbtc | 89.6 |
| pbtc | 83.0 |
| aeth | 72.9 |
| fxeth | 68.1 |

Harness: `python3.10 main_crypto/tests/compare_5col_coldstart.py all --limit 300`
Diff dumper (new): `python3.10 main_crypto/tests/dump_all_diffs.py all`

## Session 118 (2026-06-17) — R-A localized to ONE fork; branch logic PROVEN faithful

An `ra-root-audit` workflow (4 pair-agents → adversarial verify → synthesize) re-confirmed the uniform
R-A fingerprint (1 MISSING ref track + 1 over-living C5 per pair) and **rejected all four candidate
edits as SPECULATIVE** (no confirmed single root; F-012's Phase-4 conclusion stands). It prescribed a
read-only bisect of the **cheapest track — fxbtc C5@05-02 12:35** (born on-time in both). I ran that
bisect candle-for-candle (read-only, CSV-level):

**The track is byte-identical (every crossnum/MR/action) for 8 crosses, 12:55 → 13:48**, then diverges
at **exactly 14:16** on a `-1stC`:
```
REF  14:16  -1stC  MR=1       action=ResetInvalid,to F03STP   (→ MISC_STP_F03)
PIPE 14:16  -1stC  MR=MR1END  action=ResetValid,RR
```
Everything after (15:48–20:26: the 15× `MR 3/2` bucket + the MR2END/MCEND mismatch) is **downstream of
this one flip**.

**Root pinned to one comparison.** The `-1stC` enters `F02RRTrack`'s **nn1stC branch**
(`__init__.py:404`, `CROSS in fC and tFcNum==2 and tScNum==1`); the fork is **`:407`
`if data['RR_PdL']['nnPdL'] > data['RR_PdL']['nPdL']`** → `ResetValid,RR` (`:433`) vs **else**
`ResetInvalid,to F03STP` (`:449`). REF took `nnPdL <= nPdL`; PIPE took `nnPdL > nPdL`.

**The pipe BRANCH LOGIC is a verified-faithful port** (`_f02_rr.py:704-744` ↔ monolith `:383-449`):
n2ndC seeds `nnPdL` (`:722`↔`:395`), nn1stC-range runs the running-low (`:729-733`↔`:402`), nn1stC
reads & forks on `nn_pdl > n_pdl` (`:747`↔`:407`). **So the divergence is NOT a branch bug — it is the
running-low VALUE.** Because the track is byte-identical for 8 prior crosses (identical branches,
identical candle lows — npy/MACD/cross proven identical, S115), the only way `nnPdL > nPdL` flips is a
running-low **seeded during the cap-buy/creation window before the track's first visible row** — i.e.
the **same `Lowest`-window / creation-timing root** this finding already documents (`__init__.py:272`
`nPdL`, `:1774/2650` cap-buy `Lowest`). **Highest-leverage Phase-4 entry: a dual-run of `nPdL`/`nnPdL` at fxbtc 14:16** to identify the exact
candle where the running-low seeds diverge. Tools: `inspect_fxbtc.py` (CSV bisect, /tmp),
`trace_track_creation.py fxbtc`.

### ⇒ RESOLVED for fxbtc (Session 118): NOT creation-timing — a frozen running-low (F-022)

The dual-run of `nPdL`/`nnPdL` (`trace_f02rr_fxbtc.py` monolith vs `trace_pipe_f02rr_fxbtc.py` pipe)
**overturned the "creation-timing / no single edit" verdict for this track.** The seeds are NOT
divergent at creation — the inputs are byte-identical. The pipe's `nnPdL` was **frozen at its n2ndC
seed** because the nn1stC-range `Lowest` branch was gated on `t_fc == 2` (a porting typo; monolith
`__init__.py:401` is `tFcNum == 1`, and `track.fcrosses == 1` during the range). Fixed in one line →
**fxbtc 91.3→97.3, abtc 96.0→97.0, peth 100% held, global MR 125→106, suite 418/2, zero regression.**
See [[F-022-f02rr-nn1stc-range-lowest-tfc-typo]]. **This is the "identical inputs / divergent
transition" case** the Phase-4 framing assumed didn't exist for R-A — it does. **Lesson: bisect the
cheapest track before accepting a multi-session verdict.** aeth/fxeth (ETH) and pbtc remain on
*different* earliest roots (their F02-RR nn1stC fix held at baseline) — bisect each next.

### fxeth earliest R-A bisected (Session 118) — CONFIRMED deep creation-anchor (NOT isolatable)

Per the F-022 discipline (bisect before accepting Phase-4), I bisected fxeth's earliest R-A route
divergence: **2025-05-02 01:10** (`2xn2ndC` MR ref=2/pipe=3, TpPdL ref=7/pipe=3). Its `TpPdLtime` is
**2025-05-01 22:52** — the track is CREATED there. CSV lineage (`inspect_fxeth.py`, both sides) shows
the divergence is **at birth**, not a later transition:

| | REF track `d9648dda` | PIPE track `92a3a704` |
|--|--|--|
| TpPdL anchor key | **7** | **3** |
| 22:52 first row action | `n2ndC :+2ndC & n1stC: left route` (route-defining) | `''` (empty) |
| 23:03 crossnum / depth | **2xn2ndC** (depth carried = 2) | **n2ndC** (fresh = 1) |
| MP by 01:10 | MR=2 | MR=3 |

Both create *a* track at 22:52 (right after the prior C5@16:20 track closes 21:48 MCEND), but the
monolith's is anchored to cap TpPdL **key 7** with a `left route` definition and **carried cross-depth
2x**, while the pipe's is anchored to **key 3**, fresh depth, no route. This is the **F-012 FIX-2
wrong-creation-anchor** family (FIX-1 fixed the key-8 case; this is key-7-vs-3) — the deep cap-buy/C5 →
MAGROUTE_MAIN creation chain, **NOT an isolatable single-edit** (distinct from fxbtc's F-022
frozen-running-low: there the track was correct). aeth's earliest (key-3 @ 05-03 09:16 MISSING, 35
rows) is the same family (missing creation). **No speculative edit made** (R5; 247-test + peth-100
regression risk; the audit's SPECULATIVE-REJECT stands for these).

**Precise Phase-4 entry (next session):** dual-run the cap-buy/C5 → `magnetic_route` creation at fxeth
**2025-05-01 22:52**. Tools: `inspect_fxeth.py` (CSV, /tmp), `trace_track_creation.py fxeth`.

### Creation-anchor audit (Session 118, `ra-creation-anchor-audit` workflow + dual-run) — VERDICT

A 4-agent read-only dual-run audit (with live monolith traces `trace_fxeth_2252_{mono,pipe}.py`)
RESOLVED both remaining R-A creation roots — **neither is isolatable; no speculative edit (R5):**

**fxeth 22:52 — NOT a wrong-anchor bug; it's cap-buy OVER-CREATION (multi-session).** The pipe
**already creates the correct key-7 `MISC_MAGROUTE_MAIN` at 22:52 with byte-identical seeds**
(nPdL=1839.3, CBSPdL=1845.8, MSPdL=1840.9, `3n2nC_NEW`, anchor key 7). The key-8-vs-7 fork is a
faithful port (monolith `__init__.py:2928` `CBSPdL≤nPdL`→key8 / `:2965`→key7, incl. the F-012 FIX-1
sole-active gate `:2929`→ pipe `_cap_handlers.py:818/829/867-870`). The real bug: the pipe spawns
**7 `typeCap=double` C4CAP renew tracks** and runs the C4CAPBUY→CAPBUY chain on **two** caps
(0121-0900@21:09, 0121-3600@21:36) vs the monolith's **one** (0121-2100@21:21). The extra 0121-0900
chain emits a **key-3** MAGROUTE that **wins the `trackActive(j.id)` row-gate** (`:2992`) over the
correct key-7 track. This is the F-006/F-012 FIX-2a "different coexisting track population" blocker —
NOT a single mis-ported condition. The `typeCap=double` over-creates bypass the renew suppressor at
`:2584` (which only governs `typeCap=="init"`). **Phase-4 entry:** dual-run C4CAP `typeCap=double`
creation at fxeth 21:00–21:40; most-likely single lever = the **`Start_Caproute` latch state**
(confirm the `GlobalState()` singleton at `_cap_handlers.py:130-133` is the same mutated instance the
C4CAP renew path reads/writes); then the F-010 duplicate-id family. Monolith: `:2577` PrepCap, `:2584`
renew gate → `:2591` `new_capC52mag`, DoubleTrack `:3404/3452/3499/3609/3814`.

**aeth 09:16 / 14:16 — GATED (F-020), NOT an isolatable route fix (audit misclassification caught).**
The audit's trace agent flagged aeth **14:16** (`n1stC MagBuy`, ref MR 1→3 + a second MC `0ed30d73`,
"original resumes MR=1@14:27") as "the strongest F-022-style one-session candidate." **Cross-check
against this session's F-020 dual-run (`trace_table_combine.py aeth`) REFUTES that:** at 14:16 a
`history` BA-close (`MCMR='2*cccfd23e'`) coincides with the MagBuy route row whose **own MR is 1**; the
displayed **MR=3 = `mr_map(2+1)` from the close-combine**, companion MC = the close's track `cccfd23e`.
"Original resumes MR=1@14:27" is itself the proof the route never jumped to MP=2 — only the combined
DISPLAY shows 3. ⇒ aeth 14:16 is **F-020 (gated on the AQ-close pass), not a route-MP transition.**
aeth 09:16 (missing key-3 track) is downstream of the +1stC@08:34 close, whose END-label depends on the
incoming MR depth (ref MR=3→MCEND spawns the key-3 track; pipe MR=2→MR2END doesn't) — itself a
consequence of the upstream depth deficit. **No isolatable fix at 09:16/14:16.** *(Lesson: an agent's
"isolatable" verdict must be cross-checked against existing dual-run ground truth — the F-020 trace
the creation-anchor agents weren't given. Caught a wasted-session trace.)*

### fxeth invalidCap-deletion hypothesis — DUAL-RUN REFUTED (Session 118, debug-before-fixing win)

I drilled the fxeth 22:52 creation deeper and found a concrete CITABLE gap: the pipe ports
`trackActive_delOldDoubleCap` (monolith `:1028`, which only **marks** older `MISC_C4_CAP`
`invalidCap=True` at `:1051` — the delete lines `:1046-48` are commented out; the next PrepCap pass
removes them at `:2568`) as `_magroute_prepare_cap_route_start` (`_magroute_builders.py:690`), but
**calls it ONLY at `status_processor.py:900`, NOT at the DoubleTrack capinsert** (`_magroute_main.py:1221`,
where the monolith calls it at `:3409`). Hypothesis: the pipe over-accumulates double caps → wrong cap
wins the chain → key-3 vs key-7.

**Dual-run REFUTED it** (`trace_capcount_fxeth.py`, read-only, snapshots the live `MISC_C4_CAP`
population per candle): the pipe maintains **count=1** almost throughout fxeth 20:16–22:07 (correctly
replacing the cap each renew: 0120-1600→0120-3100→0121-0100→0121-0900→0121-3600), only a brief count=2
at 21:21–35. **No over-accumulation** — the audit's "7 typeCap=double tracks" was the *sequence over
time* (7 IDs), not 7 simultaneous. The missing `invalidCap` call at the capinsert changes nothing
(population is already ~1). **No speculative edit made — debug-before-fixing (the F-018 lesson) caught a
fix for a non-problem.** The fxeth divergence is the deeper "which surviving cap runs the chain / which
TpPdL key it anchors" timing = genuine multi-session reconstruction (audit verdict stands). Tool kept:
`trace_capcount_fxeth.py`.

### ⇒ OVERTURNED + FIXED (Session 118, F-023) — the refutation was incomplete

The "REFUTED" note above looked only at the cap **count** (no 7-way accumulation) and **missed** that
the brief **CAP=2 window at 21:21–21:35** (one un-invalidated `0121-0900` cap) is exactly what later
(23:03) promotes to a **spurious key-3 MAGROUTE_MAIN** coexisting with the correct key-7 track (pipe
trace: 22:52 MAGMAIN=[0121-3600/key=7]; 23:03 MAGMAIN=[…key=7, 0121-0900/key=3]; ref CSV has NO key-3).
Tracing the surviving cap **forward to its promotion** (not just counting caps) revealed the real
mechanism. The fix: the pipe's DoubleTrack capinsert (`_magroute_main.py:1217`) omitted the
`invalidCap` marking (`_magroute_prepare_cap_route_start`) the monolith does at `:3409` and the pipe
already does at `status_processor.py:900`. **Added it → fxeth 83.3→86.5 (+3.2), global MR 106→99, peth
100% held, suite 419/2, zero regression.** See [[F-023-doubletrack-capinsert-missing-invalidcap-marking]].
**Lesson: when refuting a population hypothesis, trace each surviving track FORWARD to what it becomes —
a single un-invalidated cap is enough to spawn a spurious track; count alone hides it.**

### Next R-A target bisected (Session 118) — fxeth 07:23 magroute cross-depth / sc-reset (the F-012 core)

After F-023, fxeth's next earliest route divergence (08:58 `MR ref=2 pipe=3`) bisects to **07:23** on the
key-3 track anchored at TpPdLtime 2025-05-02 06:47 (BOTH sides same key/anchor — not a population issue).
The track is byte-identical for 2 crosses (06:56 n2ndC, 07:05 n1stC Magbuy), then diverges:
```
REF  07:23  n2ndC    +2ndC          ->  07:30  n1stC   right route  MR=2   (MP 1->2)
PIPE 07:23  2xn2ndC  RMS            ->  07:30  2xn1stC TPRMS,RR     MR1END  (close)
```
After the 07:05 MagBuy, the ref treats the 07:23 2nd-cross as a **fresh n2ndC (sc reset, +2ndC -> right
route, MP++)**; the pipe **continues the ladder (sc=2 -> 2xn2ndC -> close)**. So the pipe's MP runs one
step ahead from 07:30 (MR ref=2 pipe=3 from 08:58 onward). This is the **central F-012 cross-depth /
sc-reset mechanism** (Magroute `:1086`, dispatched `:3672` with `MagCrossType`; `_mag_cross_def` is a
faithful pure-function classifier, so the divergence is the accumulated sc going into 07:23 — i.e.
whether sc resets after the MagBuy/right-route). **Deferred as a dedicated fresh session:** unlike F-022
(nn1stC-range Lowest typo) and F-023 (capinsert invalidCap call), this is the magroute depth-counter
core — it drives every magroute track across all 6 pairs, so it is the highest-regression-risk surface
(419-test suite + peth-100 + the F-022/F-023 gains as hard gates) and must be isolated candle-for-candle
with its own dual-run, not edited at the tail of a long session. **Entry:** dual-run `Magroute` at fxeth
07:05->07:30 capturing fc/sc/MP + the route decision + MagCrossType in pipe vs monolith; find where sc
diverges (does the ref reset sc after the 07:05 MagBuy / the right-route transition?). Tools:
`inspect_fxeth.py`, a Magroute wrap modeled on `trace_f02rr_fxbtc.py`.

#### ⇒ PINNED to exact lines (Session 118, `trace_magroute_fxeth.py`) — pipe n1stC handler INCOMPLETE port

Ran the Magroute dual-run. At fxeth **07:05 (n1stC MagBuy)** the monolith **MP goes 0→1** (07:23 trace
shows MP=1); the pipe keeps MP=0 (MR=1 through 07:30 → closes MR1END instead of `right route` MR=2).
**Root: the pipe's n1stC handler (`_magroute_main.py:216-221`) is an INCOMPLETE port of monolith
`Magroute` n1stC (`:1091-1114`)** — it ports only the 4 setup lines (`:1092-1096` fC/nnMdH/nnPdH/
n1stC_route) and **OMITS:**
- **`:1099-1104`** — `if trackActive(id)==False and magroute['2ndAction']=="RR": data['MP'] += 1` +
  set `TpPdL['RR']['fn']/magbuy` + insert `MISC_MAGROUTE` (`_for=TP_ON_NEXT_2ND_CROSS`,
  magdata = `MAGROUTE_DATA(status,data,point,cross,'RR','n2nC')`) + `DeleteTrack=True`.
- **`:1105-1106`** — `elif trackActive(id)==True and EntryLogType(magroute['AQ'],MP).split('-')[0]!="":
  DeleteTrack=True`.

So at 07:05 (trackActive False, 2ndAction "RR") the monolith increments MP + spawns a MISC_MAGROUTE(RR,
n2nC) + deletes; the pipe just records `n1stC_route` and continues → MP lags → wrong fork at 07:30.
**Ready-to-implement fix (next session):** port `:1099-1106` into the pipe n1stC handler, mirroring the
EXISTING 2xn1stC RR pattern (`_magroute_main.py:442-445` `not _prev_active and route_val=="RR" → MP+=1
+ insert`) but keyed on `magroute.get("2ndAction")=="RR"` (the 2ndAction field, NOT route) +
`TrackerQuery.track_active(track.id)` + `_make_magroute_data("RR", ...)`. **NOT a one-liner** (multi-line
lifecycle port: MP + insert + delete + EntryLogType branch); touches the n1stC path of every magroute
track → implement with full regen+419-suite validation in a focused session (peth-100 + F-022/F-023 +
the 419 suite as hard gates). Deferred from S118 (pinned at the tail of a long session, not rushed).
Tools: `trace_magroute_fxeth.py` (monolith Magroute Cross/MP wrap), `inspect_fxeth.py`.

#### Complete implementation recipe (S118 — fully de-risked, ready for a fresh session)

Verified the pipe infra so the port is mechanical next session:
- **Condition:** `not _prev_active and magroute.get("2ndAction") == "RR"` — `_prev_active` is already
  computed at `_magroute_main.py:204` (`= TrackerQuery.track_active(track.id)` for non-range+magroute);
  `magroute` dicts carry `"2ndAction"` (used at `:290`). The `:1105-1106` elif = `_prev_active and
  self._magroute_entry_log_has_prefix(magroute.get("AQ"), track_data.get("MP",0))` (pattern at `:243`).
- **magdata variant CONFIRMED:** `self._make_magroute_data("RR", cross, data, track_data)` IS the
  `MAGROUTE_DATA(...,'RR','n2nC')` port (docstring `_magroute_builders.py:248`) — exactly monolith
  `:1103`. Insert `TrackCls(track.id, MISC_MAGROUTE, TP_ON_NEXT_2ND_CROSS, mr_data)` + `delete_track=True`,
  mirroring the EXISTING 2xn1stC RR pattern at `:442-462`. Use `nPdL` (not `nnPdL`) for `TpPdL['RR']['fn']`
  (monolith `:1101` uses `nPdL` for n1stC).
- **⚠ SUBTLETY 1 (row MR must stay pre-increment):** the n1stC Magbuy row must show MR=1 (MP=0), not
  MR=2, even though MP++ to 1 for the inserted track. The row-build (`:1056-1084`) uses
  `mr_val = _track_mp_at_entry` (pre-increment) ONLY when `_is_rr_transition` (`:1079`); else it uses
  post-increment `track_data["MP"]`. So set `_is_rr_transition = True` (as the 2xn1stC RR does at `:463`).
  `action_needs_mr_close("Magbuy")==False`, so no `patch_mr_close` fires (`:1130`) — row stays numeric MR=1. ✓
- **⚠ SUBTLETY 2 (companion side-effect — VERIFY FIRST):** `_is_rr_transition` also flows to the
  lifecycle `"is_mr_close"` (`:1273`), which drives the Site-B AQlogicAC companion in `_core.py`. For a
  Magbuy (OPEN) row the monolith emits NO close companion — confirm the pipe doesn't either (read the
  `_core.py` companion gate; gate it on action-is-close if needed). This interacting flag is why the fix
  is NOT a clean one-liner and needs full regen+419-suite + peth-100 validation.
- **Acceptance:** fxeth 07:30 takes `right route` MR=2 (not MR1END close); fxeth 08:58 MR=2 (= ref);
  fxeth climbs from 86.5; peth 100% held; no spurious companion at 07:05. Validate via the per-fix loop.

> **⇒ IMPLEMENTED + VALIDATED (Session 118, F-024).** Both subtleties handled (`_is_rr_transition=True`
> → pre-increment row MR; `skip_site_b_close=True` → no companion). **fxeth 86.5→92.7 (+6.2), aeth
> 80.9→83.3 (+2.4), pbtc 86.7→87.1 (+0.4), peth 100% held, global MR 99→82, suite 420/2, zero
> regression.** TDD `test_f024_n1stc_rr_branch.py` (RED-probe confirmed). See
> [[F-024-magroute-n1stc-rr-branch-mp-progression]].
