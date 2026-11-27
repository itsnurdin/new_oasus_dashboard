# F-034 — MISC_MAGROUTE_MAIN 4xn1stC "to F03" RR-41PRc branch was MISSING in the pipe consumer

**Status:** ✅ RESOLVED (Session 119). The fxeth cross-depth/MP missing-block root (F-012 family).
**Repo:** main_crypto (System A) · **Family:** F-012 cross-depth/MP-reset · fxeth (recovered TWO blocks).

## Symptom

fxeth had a missing MR=3 block 2025-05-01 **07:36→09:09** (6 ref rows: `2xn2ndC RMS`, `2xn1stC
TPRMS,Magbuy`, `3xn2ndC keepBuy`, `3xn1stC nothing`, `4xn2ndC TP2x+,to F02FS`, `+1stC MCEND
ResetValid,TPFS,RR`) plus a 07:36 MR diff (`ref=3 pipe=2`), and a second missing block at 01:28→02:31.
S118 fingerprint: "fxeth 07:36 = 2xn2ndC (ref) vs **5xn2ndC** (pipe)" — the pipe over-counts cross depth.

## Root (workflow-mapped + dual-run confirmed)

At the **07:16 4xn1stC "to F03"** candle, the pipe's `route_engine.determine_route("4xn1stC", ...)`
correctly returns `route_val == 'RR-41PRc'` (it fires when `nnnnPdL > nnnPdL`; distinct from
`F03-41PRb` which fires when `nnnnPdL <= nnnPdL` — both carry `action='to F03'` and the SAME row
formula, so the CSV cannot distinguish them). BUT the pipe consumer `_magroute_main.py`'s 4xn1stC
dispatch handled only `EnterMagbuy4n1stC-41PLc`/`RR-41PRa` and `F03-41PRb` — there was **NO `RR-41PRc`
branch** (grep `41PRc` over `tracker/*.py` = 0 matches). So `RR-41PRc` fell through:
`delete_track=False`, no successor inserted, **MP frozen at 2, `Cross.sC` never reset**. The old
MISC_MAGROUTE_MAIN kept laddering (07:36 5xn2ndC, 08:07 6xn2ndC) until the route engine had no `>6x`
branch and returned `route=None` → the track silently died. The entire ref MR=3 cycle + the 09:09
MCEND were never emitted.

**Dual-run confirms (R5):**
- PIPE (`trace_pipe_route_fxeth_0716.py`): 07:16 4xn1stC → `route='RR-41PRc'`, action='to F03'.
- MONOLITH (Sonnet subagent, `trace_magroute_fxeth.py` adapted): 07:16 4xn1stC → `mag_route='RR-41PRc'`,
  `magroute2['2ndAction']==None` (≠'RR') → the **ELSE** sub-branch (reference `__init__.py:1542-1551`):
  `MP 1→2`, `Cross.update({'sC':1,'fC':1})` (sC 4→1, fC 3→1), reinsert `MISC_MAGROUTE_MAIN` `'3n2nC_NEW'`
  reusing `TrackObj.id` (MC continuity). `magroute2['route']==-1`.

## Fix

`_magroute_main.py` — added the `elif route_val == "RR-41PRc":` branch (after F03-41PRb), porting
monolith `__init__.py:1526-1551`. The ELSE sub-branch (the one fxeth 07:16 takes): preamble
(`Short_sell_price`, `fn=nnnPdL`, `n2ndC=nnnn2ndC`, `magbuy`); then `MP+=1`, `Cross.update(sC=1,fC=1)`,
`typeCap='init'`, build `'3n2nC_NEW'` via `_make_magroute_main_data` with `nPdL←nnnnPdL`/`nPdH←nnnnPdH`/
`nMdH←nnnnMdH` swapped, reinsert `MISC_MAGROUTE_MAIN` reusing `track.id`; `delete_track=True`. The RR
sub-branch (`2ndAction=='RR'` → MP+=2, MISC_MAGROUTE) is ported for faithfulness but is **not exercised**
by the current parity dataset. The 07:16 row's MR2END close is applied at the existing emission site
(`_act=="to F03" and 4xn1stC`, `:1189-1194`), identical to F03-41PRb — so no `close_mr_num` set in the branch.

## Result (scoped, `compare_5col_coldstart.py all --limit 300`)

fxeth 96.8→**97.3** (Time% 98.5→**100**, **NoTime 5→0** — BOTH missing blocks recovered: the 07:36-09:09
MR=3 block AND, downstream, the 01:28-02:31 block), 07:36 MR diff resolved. **peth held 100.** aeth/abtc/
pbtc/fxbtc all held. **Global MR 1→0 · crossnum 0 · TpPdLtime 0.** All 6 pairs now at **Time% 100 /
NoTime 0** (zero missing tracks).

## MILESTONE — 300-ROW WINDOW ONLY (⚠️ see correction below)

On the **first 300 rows (≈ May 1-3)**, the ONLY remaining scoped diffs are 19 TpPdLnum, ALL F-026 class
(`ref=<X> pipe=None`, AQlogicAC companion). In that window System A is at 100% in-scope (MR 0, crossnum 0,
TpPdLtime 0, NoTime 0; peth 100% raw).

## ⚠️ CORRECTION — full month is NOT 100%

The above is the `--limit 300` window only. **Full-month (`--limit 5000`) scoped is ~94-98%**: aeth 95.5 ·
abtc 97.7 · peth 94.2 · pbtc 97.2 · fxeth 94.7 · fxbtc 98.4; global crossnum 0 · MR 149 · TpPdLtime 269 ·
TpPdLnum 546. Classified (`classify_fullmonth_diffs.py`): ~2,365 in-scope vs ~353 OOS (F-026). The
dominant in-scope root is **~1,700 missing/divergent ROUTE rows** (missing-track creation, F-006/F-012/
F-028 family, ~970 timestamp-absent), concentrated in May 4-31 — invisible in the 300-row window. F-034
(and F-032/F-033) are real but localized to May 1-3. Standard metric going forward = full-month.
