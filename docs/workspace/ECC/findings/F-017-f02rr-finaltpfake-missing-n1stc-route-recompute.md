# F-017 — F02-RR Final_TPFake branch missing the n1stC-route recompute (FIXED)

**Status:** ✅ FIXED (Session 116 cont., 2026-06-17). Faithful port of `F02RRTrack` lines 287-303.
**Affects:** fxeth, aeth, fxbtc, abtc 5-col parity (n1stC_route → magnetic_route ±/left-right cascade).
**Severity:** HIGH — single faithful fix lifted multiple pairs and global alignment.

## Symptom

`find_first_divergence.py fxeth` → first 5-col diff @ 2025-05-01 07:12 (crossnum), root at **07:08**:
ref `3xn1stC TPRMS` (`route:right`) vs pipe `to F03` (`route:left`). The split is
`data['TpPdL'][key]['n1stC_route'] == 1` (right) vs `!= 1` (left). The MR=2 cycle (created at the
06:21 RR `ResetValid,TPFS,RR`) carried a **stale/left** n1stC_route in the pipe vs **right** in ref.

## Root (real reference code, no speculation)

The MR=2 MAGROUTE_MAIN is born from the F02-RR `Final_TPFake` branch (monolith `F02RRTrack`
`__init__.py:278-303`). The monolith, before building the successor mag-data (`RR3n2nC_NEW`),
**recomputes the n1stC route on key R1 and assigns it**:
```python
magroute2 = misc.C4Buy.magnetic_route("n1stC", point, 'R1', {**data, **tDataRR})   # :287
if magroute2['2ndAction'] == "RR":                                                  # :288
    ... MISC_MAGROUTE (RR4n2nC_New), action 'ResetValid,TPFS,MagBuy'
else:                                                                               # :296
    data['RR_TpPdL']['R1']['n1stC_route'] = magroute2['route']                      # :298
    data['Cross'].update({'sC': 1, 'fC': 1})                                        # :299
    ... MISC_MAGROUTE_MAIN (RR3n2nC_NEW), action 'ResetValid,TPFS,RR'
```
The pipe's `_f02_rr.py` Final_TPFake branch **omitted `:287-303` entirely** — it built `RR3n2nC_NEW`
directly, so `_build_rr3n2nc_new_data` read a STALE `RR_TpPdL['R1']['n1stC_route']`. With the wrong
n1stC_route, every downstream `magnetic_route` call on the MR=2 cycle took the left branch
(→ `to F03` at 07:08 instead of `TPRMS`), cascading the crossnum/MR for hours.

## Fix

Ported `:287-303` into the pipe's `_f02_rr.py` Final_TPFake branch: recompute
`magroute2 = MagneticRouteEngine().determine_route("n1stC", data, "R1", merged)` (merged overlays
PdLMag with the RR levels, matching `tDataRR`), branch on `2ndAction`, and in the `else` set
`RR_TpPdL['R1']['n1stC_route'] = magroute2['route']` + `Cross sC=1,fC=1` before `_build_rr3n2nc_new_data`.

## Results (all 6 fresh, `compare_5col_coldstart.py all --limit 300`)

| pair | before → after |
|------|----------------|
| **fxeth** | 74.0 → **82.4%** (07:08 now `route:right TPRMS`, matches ref) |
| **aeth** | 75.8 → **80.9%** |
| **fxbtc** | 91.0 → **91.3%** |
| **abtc** | 95.6 → **95.7%** |
| **peth** | **100% held** |
| pbtc | 88.2 → 86.7% (NoTime 37→29: more rows now align; % on larger denominator) |

Global **MR diffs 131→128**, **total triple-aligned rows 1492→1585 (+93 coverage)**, TpPdLnum
95.5→96.2%, TpPdLtime 99.4→99.6%, crossnum 100%. Suite: see PROGRESS (re-run after this fix).

## Note (unblocks F-016)

This fix cleans fxeth's 07:12 cascade — the upstream that produced the spurious 16:55 close that
blocked the F-016 close⊕route combine. Re-check whether the F-016 combine is now net-positive to enable.
