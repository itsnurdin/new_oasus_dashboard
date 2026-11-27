# F-036 — RRPZ ('RR Maxcap +0') Renew route: keep action + render MR as 'MRx+0'

**Status:** ⛔ REVERTED (Session 119) — the naive fix traded ~12 correct rows for ~73; the correct fix
needs the **AddMaxcap1 lifecycle ported** (the pipe lacks the discriminator). Root mapped; deferred.
**Repo:** main_crypto (System A) · **Family:** F-027 RR-Maxcap / AddMaxcap1 · all pairs · full-month.

## ⛔ REVERT (why the naive fix is wrong)

The monolith gates RRPZ on **`AddMaxcap1`** (`__init__.py:282-283`/`:319-320`):
`MP += 1 if AddMaxcap1==True else 0` and `RRPZ = (AddMaxcap1==False)`. So `'RR Maxcap +0'` (RRPZ, MP+0,
MR=MP-4 → MRx+0) fires ONLY when **AddMaxcap1==False**; when **AddMaxcap1==True** it is plain `'RR'` +
MP+1 + normal MR (e.g. ref peth 2025-05-04 14:05 = `'RR'`/MR=3; fxeth 2025-06-01 06:43 = `'RR'`).

The pipe's `route_engine` sets `RRPZ:True` **unconditionally** (route_engine.py:650, keyed on
cross/FS/nnnPdL only — NOT AddMaxcap1), and **the pipe does NOT maintain AddMaxcap1 at the Renew
emission** (`trace_addmaxcap1_rrpz.py`: AddMaxcap1 is **None** for BOTH the genuine RRPZ case (fxeth
00:31, ref 'RR Maxcap +0') AND the plain-'RR' case (fxeth 06-01 06:43)). So keying on `magroute['RRPZ']`
keeps `'RR Maxcap +0'` for BOTH → it fixed ~73 ref-'RR Maxcap +0' rows but **broke ~12 ref-'RR' rows**
(2/pair: aeth 06-01 12:44 / 06-03 22:50, abtc/fxbtc 05-25 08:41 / 21:53, peth 05-21 04:02 / 05-27 06:18,
pbtc 05-06 01:57 / 06-01 17:58, fxeth 06-01 06:43 / 07:54). Net +61 but with 12 NEW divergences = an R5
violation. **REVERTED** to exact F-035 baseline (aeth 95.5 · peth 94.2 · fxeth 94.7; MR 149; triple 16,331).

**Correct fix (deferred):** port the AddMaxcap1 lifecycle into the pipe (set/clear AddMaxcap1 across the
Maxcap candles as the monolith does), gate the route_engine `'RR Maxcap +0'`+RRPZ on `AddMaxcap1==False`
(else `'RR'`+MP+1), then the F-036 consumer change (action passthrough + mr_val=MP-4 when RRPZ) becomes
faithful with no regression. This is a multi-site Maxcap-lifecycle change (F-027 family), not a row-emit tweak.

---

## (Original mapping — kept for reference; the consumer change was reverted)

## Symptom

Full-month, the single largest earliest-divergence cluster (F-035): the `3xn2ndC [FS] → 3xn1stC
[RR Maxcap +0]` transition, ~70 lineages. Example fxeth 2025-05-05 00:31 (MP=1):
- ref: `3xn1stC MR=MR2+0 action='RR Maxcap +0'`
- pipe: `3xn1stC MR=2 action='RR'` → triple-align fails on the action ⇒ counted as a miss.

## Root (monolith-confirmed, R5)

The route engine emits `{route:'Renew', action:'RR Maxcap +0', RRPZ:True}` (route_engine.py:650 — the
positive-n2ndC / right-route / nnn2ndc_route=='FS' / nnnPdL>nnPdL arm). The pipe's `_run_magroute_main`
row emission then (a) mapped `'RR Maxcap +0' → 'RR'`, and (b) computed a plain numeric MR. Both wrong:
- Monolith emit (`__init__.py:3777`): `action = magroute['action']` (kept verbatim).
- Monolith MRnum: `MRCEnd(Last_MP, MP, …, RRPZ)`; `MRCEnd` with `RRPZ != None` **returns `cMP-4`**
  (`__init__.py:2208-2209`; the fC-row variant `:3400` is `MP-4 if RRPZ` too). The negative MRnum →
  `RowBuilder._process_mr_data` (`mr_num < 0 → f"MR{5+mr_num}+0"`) renders `MRx+0` (MP=1 → -3 → `MR2+0`).
- `RRPZ` itself is `magroute['RRPZ']` (`:3670`; the pipe route_engine already sets `"RRPZ": True`).

## Fix

`_magroute_main.py` row emission:
1. `mr_val`: add `elif _rrpz: mr_val = track_data["MP"] - 4` (where `_rrpz = magroute.get("RRPZ") is True`).
2. `action`: `action=magroute.get("action")` (drop the `'RR Maxcap +0'→'RR'` map).

## Result (the naive consumer fix — REVERTED)

The naive consumer fix gave +73 triple-aligned (16,331→16,404) BUT broke ~12 ref-'RR' rows (see REVERT
above). REVERTED to baseline (16,331). TDD test removed. No net code change from F-036 this session.

## Key learning (→ LESSONS)

The "~70-lineage" cluster was **70 INDEPENDENT single-row display diffs** (action+MR on one row each),
NOT a cascading root — downstream was already aligned (verified). So the fix recovers ~1 row/lineage
(~73 total), and the 5col% (exact/aligned) barely moves because the recovered rows are exact. **Full-month
100% is a LONG TAIL of many small display/route roots, not a few big cascading ones** — the headline % will
move slowly; track absolute aligned/exact-row counts, not just the ratio.
