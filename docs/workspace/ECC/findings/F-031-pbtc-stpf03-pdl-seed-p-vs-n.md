# F-031 — pbtc 14:03 block: STP_F03 seeded PdLHit.pPdL with the mag's nPdL (p_pdl) instead of nnPdL (n_pdl)

**Status:** FIX LANDED (Session 119), dual-run confirmed. NET-POSITIVE (aeth/fxeth/fxbtc recovered, peth/abtc
held, no 5-col regression); pbtc residual = a separate deeper key-7-takeover issue (F-032).
**Repo:** main_crypto (System A) · **Family:** F03 STP-hit seed (F-030's true successor; F-013/F-014 lineage).
**Resolves F-030's open question** (candidate B-vs-C → it's an INPUT seed, neither magexit nor cross-seed).

## Symptom

pbtc 14:03-18:01 block (20 in-scope NoTime rows) missing. F-030 pinned: the pipe's `0307-5000` STPF03
over-lives — at 12:08 it evaluates `HITivSTPiv` (stays) so it's an older MP≠3 track that makes
`track_active(key-7)=True` → the faithful `:502` delete kills the key-7. The monolith retires its STPF03.

## Dual-run (decisive)

MONOLITH `F03()` route-decider (`trace_mono_f03route_pbtc.py`, early `os._exit` @ 12:27):
```
11:59 F03[0307-5000] key=mag_hit  cross=-1 route=STPivHITiv magexit=False | nPdL=96333.33 pPdL=96447.25
12:08 F03[0307-5000] key=STP-hit  cross=-1 route=HITivSTPv  magexit=True  | nPdL=96353.61 pPdL=96333.33
```
PIPE `_compute_f03_stp_hit` (`trace_pipe_stphit_pbtc.py`):
```
12:08 STPhit[0307-5000] cross=-1 route=HITivSTPiv | n_pdl=96353.61 p_pdl=96447.25  (n>p=False)
```
**`n_pdl` matches exactly (96353.61); only `pPdL` diverges — monolith 96333.33 vs pipe 96447.25.** At
12:08 the monolith has `nPdL(96353.61) > pPdL(96333.33)` → **HITivSTPv, magexit=True → the STPF03 closes/
exits** (MP++ → MAGROUTE_MAIN, the faithful `_f03_route.py:155` handler) → leaves the tracker → key-7 is
NOT suppressed → survives → emits 14:03-18:01. The pipe's `pPdL=96447.25` ⇒ `n_pdl ≤ pPdL` → HITivSTPiv
(reinsert/stay) → over-lives → suppresses.

## Root

The STPF03 is born at the 11:59 `to F03`. The monolith F03(`mag_hit`) STPivHITiv/STPivHITv branches
(`__init__.py:771`, `:782`) build it with `FO3_STP_DATA(..., nPdL)` where `nPdL` = the 7th F03 arg =
`PdLMag.nnPdL` (96333.33). FO3_STP_DATA stores that as the new STP's `PdLHit.pPdL`. The pipe's
`_compute_f03_mag_hit` (`_magroute_builders.py:889` STPivHITv, `:915` STPivHITiv) instead passed **`p_pdl`**
(= `PdLMag.nPdL` = 96447.25) to `_make_fo3_stp_data` (which stores arg→`PdLHit.pPdL`, line 41). So the
pipe seeded `pPdL` with the mag's `nPdL` instead of its `nnPdL`. (The HIT branch `:902` already correctly
passes `n_pdl`, matching monolith `:776` `FO3_HIT_DATA(..., nPdL)`.)

## Fix (faithful)

`_magroute_builders.py:889` and `:915`: `_make_fo3_stp_data(..., p_pdl, "mag_hit")` → `(..., n_pdl, "mag_hit")`
— mirror the monolith's `FO3_STP_DATA(..., nPdL)`. Now the STPF03's `PdLHit.pPdL = nnPdL` (96333.33), so its
n1stC evaluates `HITivSTPv` (close) like the monolith → it retires before 12:08 → no key-7 suppression.

## Results (per-pair regen + measure)

| pair | scoped Triple% (base→F031) | scoped NoTime | scoped 5col | verdict |
|---|---|---|---|---|
| **fxeth** | 87.6 → **95.6** | 16 → **5** | 96.0 → 96.3 | ✅ shared-root recovery |
| **aeth** | 93.3 → **99.1** | 0 | 98.1 → 98.2 | ✅ block recovered |
| **fxbtc** | 96.8 → **99.1** | 0 | 99.5 | ✅ |
| peth | 99.6 | 0 | **100** | ✅ held |
| abtc | 98.6 | 0 | 99.5 | ✅ held |
| pbtc | 85.0 | 20 → **25** in-scope | 95.9 (same) | ⚠️ Time/NoTime worse, 5col neutral |

**Global FULL MR diffs 38 → 24 (−14); scoped MR 3, TpPdLnum 20 unchanged; no pair's 5-col regressed.** Net
strongly positive — the faithful STP-seed fix recovered the aeth/fxeth/fxbtc missing blocks (the shared
F03 STP-hit-lifetime root) and held peth/abtc.

**pbtc residual (→ F-032):** the fix correctly closes pbtc's STPF03 at 12:08 (`HITivSTPv`) and **recovers
14:03**, but the key-7 (`0310-5200`) still doesn't fully take over — the **12:09-13:17 + 14:15-18:01** rows
remain `NoTime` (the old over-living STPF03 was coincidentally emitting some aligned rows). So F-031 is
necessary-but-insufficient for pbtc; the key-7-takeover after the STPF03 exit is a separate, deeper root.
KEPT (faithful + net-positive; pbtc 5col-neutral). Suite + TDD pending.
