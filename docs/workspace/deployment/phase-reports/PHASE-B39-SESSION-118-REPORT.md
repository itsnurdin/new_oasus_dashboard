# Phase B39 — 100% 5-Col Parity: F-020 Gating + Two R-A Fixes (F-022, F-023) Report
> **Date:** 2026-06-17
> **Session:** 118
> **Phase Status:** PARTIAL (two faithful R-A fixes landed; remaining work scoped to 2 blockers)
> **Author:** Claude Code + nurdinhijra
>
> **UPDATE (F-023, same session):** a SECOND faithful R-A fix landed after the user directed "take R-A
> FIX-2 as a fresh session." DoubleTrack capinsert (`_magroute_main.py:1217`) omitted the `invalidCap`
> marking (ref `:3409`) → a stale fxeth cap survived and promoted to a spurious key-3 MAGROUTE_MAIN.
> Fix → **fxeth 83.3→86.5 (+3.2)**, global MR 106→**99**, peth 100% held, suite **419/2**, zero
> regression. TDD `test_f023_doubletrack_capinsert_invalidcap.py`. See finding F-023; details below
> are F-022-centric — the F-023 mechanism is fully documented in `docs/ECC/findings/F-023-*.md`.
> **Session R-A tally: 2 fixes (F-022 fxbtc+6.0/abtc+1.0, F-023 fxeth+3.2), global MR 125→99 (−26),
> peth 100% held, zero regression.** Next R-A target bisected: fxeth 07:23 cross-depth/sc-reset core
> (deferred — highest regression risk; F-012 §S118).

---

## 1. Executive Summary

Session 118 executed the 100%-parity master prompt (`docs/PROMPT-MASTER-100PCT-PARITY-WORKFLOW.md`)
as a dynamic workflow. It (a) **audited F-020 and correctly GATED it** — proving its headline MR fixes
require an AQ-position close pass (`MRCEnd_data`) the pipe does not run (saved a ~500-LOC wasted build),
(b) **landed F-022**, the first faithful R-A fix (a one-line nn1stC-range `Lowest` porting typo), and
(c) **rigorously mapped the entire remaining diff space** to two blockers, refuting two tempting
isolatable hypotheses via dual-run before any edit. Zero regression; zero speculative edits (R5).

| Metric | Before (S117) | After (S118) |
|--------|--------|-------|
| Tests passing (`main_crypto/tests/`) | 416 | **418** (+2 new TDD) |
| Tests failing (pre-existing isolation) | 2 | 2 (proven fix-independent) |
| 5-col parity fxbtc | 91.3% | **97.3%** |
| 5-col parity abtc | 96.0% | **97.0%** |
| 5-col parity peth | 100.0% | 100.0% (held) |
| 5-col parity pbtc / fxeth / aeth | 86.7 / 83.3 / 80.9 | unchanged (held) |
| Global MR diffs | 125 | **106** |
| Phase status | — | PARTIAL |

Harness: `python main_crypto/tests/compare_5col_coldstart.py all --limit 300` (dataset
`pipeline_runs/may_2025_A_to_B`, 300 ref rows/pair, vs `reference_main_crypto`).

---

## 2. Objectives

From `docs/ECC/planning/PLAN-100PCT-5COL-PARITY.md`:

- [~] Phase 1 — F-020 history close-combine port → **GATED** (AQ-close pass required)
- [x] Phase 2 — R-C STP-hit faithfulness → **RESOLVED** (already faithful)
- [~] Phase 3 — R-A upstream MC/MR-progression → **1 of N fixed (F-022); rest scoped**
- [ ] Phase 4 — R-B/R-D/R-E cleanup (deferred — gated or 5-col-neutral)
- [ ] Phase 5 — 100% confirmation (blocked by the 2 blockers below)

---

## 3. Files Changed

| File | Type | Lines | Notes |
|------|------|------:|-------|
| `main_crypto/cycles/processors/tracker/_f02_rr.py` | FIXED | 1 (+7 comment) | F-022: nn1stC-range branch `t_fc == 2` → `t_fc == 1` (`:726`) |
| `main_crypto/tests/test_f02rr_nn1stc_range_lowest.py` | ADDED | ~95 | TDD: nnPdL Lowest must run on the range candle |
| `main_crypto/tests/trace_f02rr_fxbtc.py` | ADDED | ~120 | read-only monolith F02RRTrack running-low trace |
| `main_crypto/tests/trace_pipe_f02rr_fxbtc.py` | ADDED | ~70 | read-only pipe F02RRMixin running-low trace |
| `main_crypto/tests/trace_capcount_fxeth.py` | ADDED | ~70 | read-only pipe MISC_C4_CAP population trace |
| `docs/ECC/findings/F-022-*.md` | ADDED | — | the fix finding |
| `docs/ECC/findings/F-012-*`, `F-020-*` | MODIFIED | — | §S118 verdicts |
| `docs/ECC/planning/PLAN-100PCT-5COL-PARITY.md`, `PROGRESS.md` | MODIFIED | — | session state |

Pipe code (`_f02_rr.py`) on disk **uncommitted** (no-commit-until-100%); ECC committed (8 commits).

---

## 4. Logic Refactored — Before vs After

### 4.1 F-022 — F02 RR nn1stC-range `Lowest` (the one fix)

**Source (monolith canonical):**
```python
# reference_main_crypto/modules/cycles/__init__.py:401-403  (F02RRTrack)
elif CROSS not in fC and tFcNum == 1 and tScNum == 1:  # nn1stC range
    data['RR_PdL']['nnPdL'], data['RR_PdL']['time_nnPdL'] = misc.C4Buy.Lowest(...)  # running low
```

**Before (pipe — broken):**
```python
# main_crypto/cycles/processors/tracker/_f02_rr.py:726
elif cross not in _fC and t_fc == 2 and t_sc == 1:   # never reached: fcrosses==1 during the range
    rr_pdl["nnPdL"] = l_v if l_v < cur_nn else ...   # nnPdL stayed FROZEN at its n2ndC seed
```

**After (pipe — fixed):**
```python
elif cross not in _fC and t_fc == 1 and t_sc == 1:   # == monolith tFcNum == 1
    rr_pdl["nnPdL"] = l_v if l_v < cur_nn else ...
```

**Why it matters:** the frozen `nnPdL` flipped the nn1stC fork (`:407 nnPdL > nPdL`): pipe took
`ResetValid,RR` (MR→MR1END) where the monolith took `ResetInvalid,to F03STP` (MR stays 1, → F03 STP).
On fxbtc this cascaded the entire 14:16→20:26 block (the 15× `MR 3/2` bucket + the terminal mismatch).
Dual-run proof: pipe `nnPdL` 97488.66 (frozen) vs monolith 96988.46 (Lowest); post-fix pipe matches.

---

## 5. Testing Report

### 5.1 Suite Summary
`PYTHONPATH=. python -m pytest main_crypto/tests/ -q` → **418 passed / 2 failed** (528s).
The 2 failures (`test_cap_tracks_purged_on_f02_mcend::test_reset_valid_rr_sets_magexit`,
`test_pipeline_pair_state_reset::test_reset_pipeline_pair_state_clears_tracker`) are the documented
**pre-existing global-tracker isolation** fails, **proven fix-independent** (both fail identically with
the fix reverted via a `t_fc==99` probe; the first fails even file-alone — intra-file pollution; and the
failing test runs `cross=-0.1 ∈ _fC`, never entering F-022's `cross not in _fC` branch). 418 = 416
baseline + 2 new → zero new failures.

### 5.2 New Tests
| Test | Verifies | Result |
|------|----------|--------|
| `test_nn1stc_range_lowest_updates_nnpdl` | range candle lowers nnPdL | PASS (RED pre-fix) |
| `test_nn1stc_range_lowest_keeps_lower_existing` | Lowest only lowers | PASS |

### 5.3 Parity (all 6 regen as separate processes, then `compare_5col_coldstart all --limit 300`)
fxbtc 91.3→**97.3** · abtc 96.0→**97.0** · peth **100** held · pbtc 86.7 · fxeth 83.3 · aeth 80.9.
Global: MR 125→**106**, TpPdLnum 60, TpPdLtime 6, crossnum 0; triple-aligned 1585→1612.

---

## 6. Bugs Found and Fixed

| Bug | Description | Root Cause | Fix |
|-----|-------------|-----------|-----|
| F-022 | fxbtc nn1stC fork flipped (ResetValid,RR vs ResetInvalid,to F03STP) | nn1stC-range Lowest branch gated on `t_fc==2` (porting typo; monolith `:401` = `tFcNum==1`, `fcrosses==1` during range) → nnPdL frozen at seed | `_f02_rr.py:726` `t_fc==2`→`t_fc==1` |

---

## 7. Non-Obvious Discoveries (→ LESSONS-LEARNED)

1. **`mr_map` is the universal MR-display function** (datacollect `_process_mr_data`): raw =
   history-first `int(MCMR.split('*')[0])+1` else `latest['MR']`, then mapped
   (`5→MR1END,6→MR2END,7→MCEND,-2→MR2+0,'END'→MCEND,else str(n)`). MCMR prefix 2 → `'3'` (numeric, NOT 'END').
2. **A live monolith re-run DRIFTS from the ref CSV after early candles** (verified aeth 08:34) — trust
   the ref CSV / `compare_5col_coldstart.py` as the parity target; use traces only for early-candle mechanism.
3. **`trackActive_delOldDoubleCap` does NOT delete** — it only marks older caps `invalidCap=True`
   (`:1051`; delete lines `:1046-48` commented out); removal happens on the next PrepCap pass (`:2568`).
4. **An agent's "isolatable" verdict must be cross-checked against existing dual-run ground truth** — the
   creation-anchor audit mislabeled aeth 14:16 (it's the F-020 close-combine, gated); caught via the F-020 trace.
5. **rtk proxy mis-summarizes bare `ls`/`pytest` output** — use `find`/`git`/Read + explicit file redirects.

---

## 8. Known Issues / Deferred Items

| Item | Reason Deferred | Target |
|------|----------------|--------|
| **F-020 (~41% of diffs)** — close-combine MR/TpPdL family | Needs the AQ-position close pass `MRCEnd_data`; the pipe computes close-MR from route-track MP (wrong scale, no faithful recovery). Architecture decision: share from System B `main_aqsingle`. | Next session (decision) |
| **R-A FIX-2 (~35–50 diffs)** — fxeth/aeth/pbtc creation-timing | Deep cap-buy/DoubleTrack population reconstruction (which surviving cap runs the chain / which TpPdL key it anchors). NOT isolatable: 2 hypotheses dual-run-refuted. | Multi-session |
| 2 pre-existing isolation test fails | Global-tracker state leak across tests; unrelated to parity | Test-infra cleanup |

---

## 9. Next Phase Preview

The two blockers to 100% (each a human/architecture decision per the master prompt's carve-out):
- **(A) F-020:** port/share `MRCEnd_data` from System B into System A's tracker loop → unlock the
  close-combine MR/TpPdL family across abtc/pbtc/fxbtc/aeth/fxeth. Spec ready (F-020 §S118).
- **(B) R-A FIX-2:** dual-run fxeth 21:00–22:52 cap-buy/DoubleTrack creation — why the key-3 (not key-7)
  cap survives and runs the chain (trackActive gate / cap survival). Precise entry in F-012 §S118.

---

## 10. Checklist Verification

- [x] F-020 audited + gated (saved a wasted build) — F-020 §S118
- [x] R-C confirmed faithful — no action
- [x] F-022 landed + validated (TDD, dual-run, regen, suite, zero regression)
- [x] All remaining R-A roots bisected + classified; 2 isolatable hypotheses refuted via dual-run
- [x] ECC updated + committed (8 commits); memory updated; this phase report (R9)
- [ ] 100% on all 6 — blocked by F-020 (decision) + R-A FIX-2 (multi-session)
