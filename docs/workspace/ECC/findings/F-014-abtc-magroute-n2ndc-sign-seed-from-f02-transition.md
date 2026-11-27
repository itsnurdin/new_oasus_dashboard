# F-014 — abtc MAGROUTE_MAIN `Cross['n2ndC']` mis-seed ← non-faithful F03 STP-hit "dual-sentinel" (FIXED)

**Status:** ✅ ROOT FOUND + FIXED (Session 116). Root = non-faithful `_stp_hit_c5_valid` dual-sentinel
branch; removed it to match reference `F03(key='STP-hit')` exactly. abtc 19:01→21:27 now matches
reference candle-for-candle.
**Date:** 2026-06-16

## RESOLUTION (Session 116) — the n2ndC seed was a DOWNSTREAM symptom; true root is the dual-sentinel

The `Cross['n2ndC']` divergence (below) is real but DOWNSTREAM. Full dual-run pinned the true root:

- The abtc MP=2 MAGROUTE_MAIN (emits 20:38) is born from an **F03 STP track** at 20:26
  (`F03STPTrack` → `MAGROUTE_DATA('R5','HIT3n2nC_NEW')`), seeding `n2ndC = data['Cross']['n2ndC']`.
- The reference STP track preserves `n2ndC=0.1` (set once at its first n2ndC 18:55, carried through
  every `HITivSTPiv → hit_hit` STP reinsertion; `setdefault('n2ndC')` is a no-op thereafter, so the
  20:22 `CROSS=1` does NOT overwrite it).
- The pipe instead resets `n2ndC→None` because at **19:01 the F03 STP-hit route diverges**:
  **ref `HITivSTPiv` vs pipe `HITvSTPiv`** — so the pipe goes STP→HIT→F02→fresh STP (n2ndC=None),
  then 20:22 `CROSS=1` sets `n2ndC=1` → mag seeded `n2ndC=1` → `+n2ndC` branch → 21:05 `3xn1stC`.

**Dual-run proof the route classifier — not the inputs — was wrong:** at abtc 19:01 the pipe's F03
STP-hit inputs are **byte-identical to the reference** (`MSPdL=93624, CBSPdL=93605, nPdL=94328,
PdHShrt=94648, C5_New=None, MP=1`). Faithful `F03(key='STP-hit')` (ref `__init__.py:790-794`):
`pdh_ok=True, n_ok=(94328≤93624 or ≤93605)=False → HITivSTPiv`. The pipe returned `HITvSTPiv`
because `_stp_hit_c5_valid` (`_magroute_builders.py`) carried a **non-faithful "dual-sentinel"
branch** that returned `True` when `cbs_pdl < ms_pdl and n_pdl≤p_pdl and not n_ok` — absent from the
reference F03. It fired on these identical inputs and flipped HIT-validity False→True.

**Fix:** removed the dual-sentinel branch; `_stp_hit_c5_valid` is now exactly the reference AND
`(PdHShrt≥MSPdL or ≥CBSPdL) and (nPdL≤MSPdL or ≤CBSPdL)`. Verified abtc 19:01–21:27 now matches
reference EXACTLY (19:01 HITivSTPiv · 20:38 "TP 1/2x+" · 20:56 "TPMagBuy,FS"→F02 · 21:05 RR_F02
`-1stC` ResetInvalid · 21:27 `+1stC` MCEND ResetValid,RR).

**Results (all 6 CSVs post-fix, consistent vintage, `compare_5col_coldstart.py all --limit 300`):**
- Global **MR diffs 157→139** (89.6→90.7%); crossnum 100%; TpPdLtime 99.4%.
- **abtc** triple 88.0→**91.7%** (+11 aligned rows), 5col 95.5→95.6%.
- **fxbtc** triple 90.0→**93.0%**, 5col 90.7→**91.0%** (same dual-sentinel HIT-validity flip at 19:56; now HITivSTPiv = reference, 20:56 MAGROUTE 3xn2ndC TPMagBuy,FS, 21:05 RR_F02 -1stC ResetInvalid).
- **pbtc** 5col 83.0→**87.3%** (healthy, 2885 rows, no dormancy).
- **peth held 100%** 5col (triple 100→99.7: the masked peth 20:24 HITv→HITiv is **action-column only**).
- aeth/fxeth 5col unchanged (different first-divergence roots: fxeth @05-01 06:21 MR, aeth @05-01 14:16 MR).
- Suite **416 pass / 2 pre-existing fail** (global-tracker isolation). 3 pairs improved, none regressed.
- **Env note:** this shell leaked multiprocessing semaphores across many regens (~3min/pair, all-6
  runs hang); regen 1 pair at a time or use a fresh shell (per master-prompt operator note).

**Side-effect / known gap (action-column, not 5-col):** the dual-sentinel was *masking* a SEPARATE
peth 20:24 input bug — the pipe's cap-buy running-low `MSPdL=1809.02` is too low (ref ≥1812.49,
F-012). With the faithful condition peth 20:24 now yields `HITiv` (ref golden = `HITv`). This needs
the upstream cap-buy MSPdL window fix (F-012), and is the next target. `test_stp_hit_c5_dual_sentinel`
updated to assert the faithful behavior + document this gap.

**Code:** `main_crypto/cycles/processors/tracker/_magroute_builders.py` `_stp_hit_c5_valid` (on disk;
not committed — abtc not yet 100%, per the no-commit-until-100% directive).

---

## (original investigation — n2ndC seed, the downstream symptom)
**Affects:** abtc 5-col parity (first divergence). Likely the same family on aeth/fxeth/fxbtc/pbtc.
**Severity:** HIGH — this is the abtc first 5-col divergence; an **isolated single-variable** root (not the broad "track population" verdict of F-012).

## Summary (what changed vs F-012)

F-012 concluded the remaining MR gap was a cross-depth (`fc`/`sc`) off-by-one driven by
**track-creation timing / track population**, with "no isolatable single-edit fix". For the
**abtc first divergence** that conclusion is **too broad**. A full dual-run (reference monolith
wrapped read-only + pipeline gated trace) shows the diverging track has **byte-identical seed
levels** on both sides — only one scalar differs: **`Cross['n2ndC']`** (the recorded sign of
the first sC cross), `0.1` in the reference vs `1` in the pipeline. That single value flips the
`magnetic_route` `+n2ndC`/`−n2ndC` branch for the whole track and cascades to the first 5-col diff.

## The divergence (abtc, 2025-04-30)

`find_first_divergence.py abtc` → first 5-col diff @ **2025-04-30 21:05** (`crossnum`:
ref `-1stC` vs pipe `3xn1stC`). But the **action** diverges earlier, from the track's first
emitted row (20:38), while crossnum still matches — the tell that `fc`/`sc` are NOT the cause here.

Dual-run of the MAGROUTE_MAIN track (anchor `TpPdLnum=6a @ 13:17`, internal tp-key `R5`, `MP=2`):

| @20:38 | tp | MP | fC | sC | 2xn2ndC | n1stC_route | magbuy | fn | nPdL | **Cross['n2ndC']** | → route | → action |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| **REF** | R5 | 2 | 1 | 1 | 1 | 1 | 1 | 94011 | 94116 | **0.1** | 1 | **TP 1/2x+** |
| **PIPE** | R5 | 2 | 1 | 1 | 1 | 1 | 1 | 94011 | 94116 | **1** | −1 | **RMS** |

Everything except `Cross['n2ndC']` is identical. `magnetic_route` (`C4Buy.py:632` `route=="2xn2ndC"`)
branches first on `data['Cross']['n2ndC'] == .1` ("negative n2ndC", line 633) vs `else` ("+n2ndC",
line 647). REF takes the `−n2ndC` branch → (n1stC_route==1, magbuy==1, 2xn2ndC==1) → **"TP 1/2x+"**.
PIPE takes the `+n2ndC` branch → (n1stC_route==1, nnPdH<=nPdH) → **"RMS"**.

## Cascade (why it becomes the 21:05 crossnum diff)

- REF stays on the `−n2ndC` actions and at **20:56** (`3xn2ndC`) takes `F021` → **"TPMagBuy,FS"**,
  `DeleteTrack=True` → the MAGROUTE_MAIN **transitions to an F02 RR track**. The F02 then emits the
  raw signed codes `-1stC` (21:05 ResetInvalid), `+2ndC` (21:18 RMS), `+1stC` (21:27 MCEND). →
  reference's 21:05 row is `-1stC`.
- PIPE stays on `+n2ndC` actions, never transitions to F02 at 20:56 (`TPMagBuy,RMS`, keeps the
  track), so the Nx ladder keeps counting: `3xn1stC` (21:05), `4xn2ndC`, `4xn1stC` (21:27 MCEND
  via "to F03"), `5x...`. → pipe's 21:05 row is `3xn1stC`. **First 5-col crossnum diff.**

## Where `n2ndC` comes from (lineage)

The MP=2 R5 track is **re-created from an F02 RR track**:
`MP=1 mag (n2ndC=1)` → at **18:29** `5xn2ndC F024-52PRd "to F02"` (`DeleteTrack=True`) → `MISC_RR_F02`
→ (F02 resolves ~18:29–20:30) → **`MP=2` MAGROUTE_MAIN seeded with `n2ndC=0.1` (REF) / `1` (PIPE)**.

So the bug is in the **F02-RR → MAGROUTE_MAIN (MP=2) transition's `Cross['n2ndC']` seed**
(`_f02_rr.py` in the pipeline; monolith `F02RRTrack` @ `__init__.py:269` + the main-loop F02
handler). The pipeline seeds the new mag track's `n2ndC` with the wrong sentinel (`1` instead of `0.1`).
The seed levels (`fn`, `nPdL`, `fC`, `sC`, `MP`, `2xn2ndC`) are reproduced exactly — only the
`n2ndC` sentinel is wrong — so this is **not** a creation-timing problem.

## Next step (non-speculative — required before a fix, R5)

1. Trace the **F02 RR resolution** that creates the MP=2 MAGROUTE_MAIN on both sides (wrap
   monolith `F02RRTrack` / the F02 main-loop handler; gate pipe `_f02_rr.py` to the
   18:29–20:30 abtc window). Capture the exact assignment that sets the successor mag-data's
   `Cross['n2ndC']`.
2. The reference value is `0.1`; identify which cross/value it copies from (candidate: the F02's
   own recorded n2ndC, or `nn2ndC` at resolution). Port that assignment faithfully into the
   pipeline F02→mag data builder.
3. Re-run abtc (`run_a_to_b_may2025.py --pairs abtc --workers 1 --silent`), re-measure
   `compare_5col_coldstart.py abtc --limit 300` (expect crossnum/MR lift), confirm foundation
   tests + the 247 parity tests stay green. Do **not** edit the seed speculatively before step 2.

## Tooling (new this session, gitignored under main_crypto/tests/)

- `trace_magroute_abtc.py` — read-only monolith driver for abtc (BTC-USD/amarkets); wraps
  `misc.C4Buy.magnetic_route` + `Magroute`, follows one RR lineage by uuid across its whole life,
  prints cross_num / Cross{fC,sC,n2ndC,nn2ndC,2xn2ndC} / TpPdL{n1stC_route,magbuy,fn} / nPdL /
  route / action / DeleteTrack. Extend the post-filter time/anchor to trace other lineages.
- Pipe side: a print-only gated trace inside `_run_magroute_main` (added + reverted this session;
  re-add the same `[PIPE-N2NDC]` block to reproduce). Print-only → no behavioral change; abtc
  stayed 95.5%, foundation 30/30 green after revert.

## Verification scope

Dataset `pipeline_runs/may_2025_A_to_B`; abtc cold-start. Reference internals via read-only
monolith wrap (R3/R13 honored — no monolith edit). Pipeline internals via gated print trace.
abtc 5-col first-300 = **95.5%** unchanged (no fix applied yet).
