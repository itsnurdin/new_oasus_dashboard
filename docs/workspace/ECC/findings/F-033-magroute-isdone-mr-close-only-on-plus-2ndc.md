# F-033 — MISC_MAGROUTE isDone MR-close mapping must fire ONLY on a +2ndC (not -2ndC)

**Status:** ✅ RESOLVED (Session 119). The aeth/fxeth 16:03 new-leg MR diff (`ref='3' pipe='MR2END'`).
**Repo:** main_crypto (System A) · **Family:** MR-progression / row-MR close mapping · aeth + fxeth.

## Symptom

Scoped 5-col, the residual MR diffs after F-027/F-031/F-032: aeth row 120 + fxeth row 151, both
`MR: ref='3' pipe='MR2END'` at **2025-05-02 16:03**. The 16:00 `4xn1stC 'TPRMS, RR'` closes the MP leg
(MR2END, both agree) and the RR inserts a new MISC_MAGROUTE leg (`_for=TP_ON_NEXT_2ND_CROSS`). At 16:03
an `n2ndC` arrives: the **monolith reports MR=3** (the leg continues at its MP, MR = MP+1 display) but the
**pipe reports MR2END** (it over-closed the leg). The pipe then "catches up" to MR=3 at 16:05.

## Root (dual-run confirmed, pipe-side conclusive)

The pipe's `_run_magroute` (MISC_MAGROUTE isDone, `_magroute.py`) emits the `-2ndC` row with
`mr_num=track_mp`, then applies `row_builder.patch_mr_close(row, track_mp-1)` whenever
`global mr_num < track_mp` (a port of the monolith tableTransferCombine "MISC_MAGROUTE isDone closes an
active MR → MP+1 maps to MRxEND via MCMR"). That close-mapping fired on the 16:03 **-2ndC**, converting the
correct MR=3 (= MP+1; MP=2 displays as 3, confirmed by 16:05's MAGROUTE_MAIN MP=2 → MR=3) into MR2END.

**The close-mapping must fire ONLY on a +2ndC** (the up 2nd cross = `cross==1`, the TP/MR-end trigger),
NOT on a -2ndC (`cross==0.1`, a down 2nd cross where the route CONTINUES). Empirical proof (3 points, all
consistent), pipe `_run_magroute` trace + reference CSVs:

| case | cross | dir | track_mp | global mr_num | ref MR | patch should fire? |
|---|---|---|---|---|---|---|
| peth 05:05 | 1 | +2ndC | 1 | 0 | MR1END | YES (the patch's load-bearing case) |
| aeth 16:03 | 0.1 | -2ndC | 2 | 0 | **3** | NO |
| fxeth 16:03 | 0.1 | -2ndC | 2 | 0 | **3** | NO |

The monolith Magroute trace (aeth 15:55-16:10) corroborates: at 16:03 the re-routed leg sits on
`n2ndC=0.1` (negative) and emits no MR-close; MP is unchanged in the pipe's representation (MP=2 ↔ ref
MR=3). **NOTE:** a Sonnet subagent initially suggested "create the RR leg at MP=old+1" — that is the
monolith's INTERNAL MP numbering and does NOT apply to the pipe (the pipe's MP=2 already displays MR=3;
forcing MP=3 would give MR=4). The fix is purely the close-mapping gate, NOT an MP change.

## Fix

`_magroute.py` — add `and cross == 1` to the `patch_mr_close` condition (fire only on +2ndC).
One-line, additive, faithful. peth 05:05 (+2ndC) still closes → MR1END; aeth/fxeth 16:03 (-2ndC) now
keep MR=3.

## Result (scoped, `compare_5col_coldstart.py all --limit 300`)

aeth 98.2→**98.6** (row120 resolved), fxeth 96.3→**96.8** (row151 resolved), **peth held 100**,
abtc/pbtc/fxbtc held. **Global MR 3→1** — both 16:03 new-leg diffs gone; the single remaining MR diff
is **fxeth 07:36** (cross-depth, F-012, a separate/deeper root). TpPdLnum 20 / crossnum 0 / TpPdLtime 0
unchanged. No regression. TDD `test_f033_magroute_close_only_plus_2ndc.py` GREEN (asserts -2ndC keeps
MR, +2ndC → MR2END).
