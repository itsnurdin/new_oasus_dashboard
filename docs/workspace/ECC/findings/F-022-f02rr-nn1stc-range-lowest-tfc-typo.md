# F-022 — F02 RR nn1stC-range `Lowest` never ran (t_fc==2 porting typo) — first faithful R-A fix

**Status:** ✅ FIXED + VALIDATED (Session 118). One-line faithful port; net-positive, zero regression.
**Date:** 2026-06-17 (Session 118)
**Affects:** fxbtc (+6.0), abtc (+1.0) 5-col; the F02-RR nn1stC fork family broadly.
**Severity:** HIGH win — first isolatable R-A fix (the audit had ruled R-A "Phase-4, no single edit";
the fxbtc-12:35 bisect found the "identical inputs / divergent transition" case that justifies one).

## The bug (dual-run proven)

`F02RRTrack` (`_f02_rr.py:_run_rr_f02_track`) has an **nn1stC-range** branch that runs the running-low
`Lowest` on `RR_PdL['nnPdL']` (monolith `__init__.py:401-403`,
`elif CROSS not in fC and tFcNum == 1 and tScNum == 1:`). The pipe gated it on **`t_fc == 2`**
(`:726`) — but during the nn1stC range `track.fcrosses == 1` (the fC that opens nn1stC fires later,
bumping it to 2 at the `:735` fork). So the branch was **structurally unreachable**: `nnPdL` was
seeded once at the n2ndC (`:722`) and then **frozen** — the running-low never ran.

### Dual-run (fxbtc C5@05-02 12:35 track; `trace_f02rr_fxbtc.py` vs `trace_pipe_f02rr_fxbtc.py`)

The track is byte-identical for 8 crosses (12:55→13:48), then the running-low diverges in the
**range candles** (invisible in the CSV):

| candle | low | monolith `nnPdL` | pipe `nnPdL` (pre-fix) |
|--------|----:|-----------------:|-----------------------:|
| 13:48 seed | 97488.66 | 97488.66 | 97488.66 |
| 14:11 | 96988.46 | **96988.46** (Lowest) | **97488.66 (frozen)** |
| 14:16 fork | — | nnPdL 96988 **< nPdL 97441** | nnPdL 97488 **> nPdL 97441** |

The nn1stC fork (`:407` `if nnPdL > nPdL`): monolith → **FALSE** → `ResetInvalid,to F03STP`
(`:449`, MR stays 1, → MISC_STP_F03); pipe → **TRUE** → `ResetValid,RR` (`:433`, MR→MR1END). The
entire downstream fxbtc 14:16→20:26 block (the 15× `MR 3/2` + the MR2END/MCEND terminal mismatch)
cascades from this one flip. Every fork **input** (lows, pPdL, nPdL seed, MP, Final_TPFake) is
byte-identical between pipe and monolith — only the frozen `nnPdL` differs.

## The fix (faithful, R5)

`_f02_rr.py:726` — gate the nn1stC-range branch on **`t_fc == 1`** (== monolith `tFcNum == 1`), not
`t_fc == 2`. The pipe's own comment already cited `:401-403`; the `2` was a porting typo. The branch is
guarded by `cross not in _fC`, so it only fires on range candles (cross None) — it cannot affect the
nn1stC fork (`:735`, `cross in _fC`) nor any close/`ResetValid` path (e.g. `test_cap_tracks` runs with
`cross=-0.1 ∈ _fC` → unaffected, proven).

## Validation

- **TDD:** `main_crypto/tests/test_f02rr_nn1stc_range_lowest.py` — RED on `t_fc==2` (nnPdL frozen at
  seed 97488.66), GREEN after fix (nnPdL → 96988.46). 2 tests, both pass.
- **Candle dual-run (post-fix):** pipe `nnPdL` falls to 96988.46 = monolith; 14:16 fork now matches.
- **Parity (all 6 regen, separate processes, `compare_5col_coldstart all --limit 300`):**
  fxbtc **91.3→97.3** (+6.0), abtc **96.0→97.0** (+1.0), **peth 100% held**, aeth 80.9 / pbtc 86.7 /
  fxeth 83.3 (held). Global **MR diffs 125→106** (−19); triple-aligned 1585→1612 (+27); TpPdLnum 60 /
  TpPdLtime 6 / crossnum 0 (held).
- **Suite:** `PYTHONPATH=. pytest main_crypto/tests/ -q` → **418 passed / 2 failed**. The 2 failures
  (`test_cap_tracks_purged_on_f02_mcend::test_reset_valid_rr_sets_magexit`,
  `test_pipeline_pair_state_reset::test_reset_pipeline_pair_state_clears_tracker`) are the documented
  **pre-existing global-tracker isolation** fails — **proven fix-independent** (both fail identically
  with the fix reverted; the first fails even file-alone = intra-file global-state pollution). 418 =
  416 baseline-pass + 2 new tests → **zero new failures, zero regression.**

## Why the audit missed it

The `ra-root-audit` workflow leaned on F-012's prior conclusion ("track-population / creation-timing,
no isolatable edit") and classified all R-A as Phase-4. The audit's own prescription — bisect the
cheapest track for an "identical-inputs / divergent-transition" candle — is exactly what surfaced this:
the divergence was NOT creation-timing but a frozen running-low from a branch-condition typo. **Lesson:
run the prescribed bisect before accepting a multi-session verdict.**

## Next (same family / sequence)

- Re-measure confirmed fxbtc/abtc only. **pbtc** (BTC, C5@05-04 12:52) is the same mechanism — re-check
  whether this fix already moved it (it held at 86.7, so pbtc's earliest divergence is a *different*
  root — bisect it next). **aeth/fxeth** (ETH) unchanged → their earliest roots are upstream of F02-RR
  (the C5/key-3 creation-population divergence, still F-012 Phase-4).
- Tools (read-only, kept): `main_crypto/tests/trace_f02rr_fxbtc.py` (monolith),
  `trace_pipe_f02rr_fxbtc.py` (pipe), `inspect_fxbtc.py` (CSV bisect, /tmp).
