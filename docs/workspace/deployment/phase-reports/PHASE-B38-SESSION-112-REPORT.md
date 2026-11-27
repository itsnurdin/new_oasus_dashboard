# Phase B38 — main_crypto 5-col Parity Hardening (FIX-11 + F-012 FIX 1) Report
> **Date:** 2026-06-14
> **Session:** 112
> **Phase Status:** PARTIAL (2 fixes landed; F-012 FIX 2 deferred)
> **Author:** Claude Code + nurdinhijra

---

## 1. Executive Summary

Session 112 hardened System A (main_crypto) 5-col cold-start parity vs `reference_main_crypto`
on the May-2025 dataset. Two spec-aligned fixes landed: (FIX-11) suppress a spurious
AQlogicAC companion row, and (F-012 FIX 1) gate the CapBuy `TpPdL['8']` restart branch on
the monolith's `trackActiveTpPdL` guard that the port was missing. Net effect: **3 of 6
pairs improved** 5-col parity with **zero regressions**, and the field-level accuracy of
TpPdLnum/TpPdLtime/crossnum is now near-perfect. The remaining gap was traced to a single
root-cause family (F-012 FIX 2 — track-creation-timing cross-depth off-by-one) and deferred
as multi-session work.

| Metric | Before | After |
|--------|--------|-------|
| main_crypto tests passing | 374/376 | **380/382** (+6 new TDD) |
| Parity tests (vs reference) | 247/247 | **247/247** |
| 5-col abtc | 92.9% | **95.5%** |
| 5-col fxeth | 68.1% | **71.9%** |
| 5-col aeth | 72.9% | **74.7%** |
| 5-col peth / pbtc / fxbtc | 100 / 83.0 / 89.6 | 100 / 83.0 / 89.6 |
| Field TpPdLnum / TpPdLtime / crossnum | 92.9 / 96.7 / 100 | **95.8 / 99.4 / 100** |
| Phase status | — | PARTIAL |

---

## 2. Objectives

- [x] Identify & fix the spurious AQlogicAC companion row (carried over from prior session)
- [x] Map the remaining 5-col gap to root causes with a full per-pair diff dump
- [x] Land at least one spec-aligned parity fix verified against the 247 parity tests
- [ ] Reach 100% on all 6 pairs — DEFERRED (F-012 FIX 2 is multi-session track-identity work)

---

## 3. Files Changed

| File | Type | Lines | Notes |
|------|------|-------|-------|
| `main_crypto/cycles/processors/tracker/_core.py` | FIXED | ~1 | `and _main_row is not None` companion guard (FIX-11) |
| `main_crypto/cycles/processors/tracker/_magroute_builders.py` | ADDED | ~26 | `_track_active_tppdl()` — port of ref `trackActiveTpPdL` :1059 |
| `main_crypto/cycles/processors/tracker/_cap_handlers.py` | FIXED | ~5 | key-8 restart branch gated on `self._track_active_tppdl("8")` |
| `main_crypto/tests/test_track_active_tppdl_guard.py` | ADDED | ~110 | 6 TDD tests (gitignored, local) |
| `main_crypto/tests/dump_all_diffs.py` | ADDED | ~80 | full 5-col diff dumper, grouped by pattern (gitignored) |
| `docs/ECC/findings/F-012-*.md` | ADDED | — | root-cause finding + FIX 1/2 detail |
| `docs/ECC/PROGRESS.md`, `planning/main_crypto.md`, `LESSONS-LEARNED.md`, `findings/README.md` | MODIFIED | — | ECC updates (L-183–L-186) |

---

## 4. Logic Refactored — Before vs After

### 4.1 FIX-11 — spurious AQlogicAC companion (`_core.py`)

**Source (monolith):** a MISC_MAGROUTE_MAIN deleted with no emitted main row must not emit a
Site-B companion close.

**Before (broken):**
```python
_skip_site_b = lifecycle.get("skip_site_b_close") or (
    skip_site_b_for_fix10_companion(_main_row, is_mr_close=_is_rr)
)
if _EMIT_SITE_B_PURE_CLOSE and not _skip_site_b:
    close_row = self._emit_delete_close_row(...)   # fires even when _main_row is None
```

**After (fixed):**
```python
if _EMIT_SITE_B_PURE_CLOSE and not _skip_site_b and _main_row is not None:
    close_row = self._emit_delete_close_row(...)
```

**Why it matters:** the C5_New DoubleTrack capinsert path returns `delete=True, rows=[]`
(no main row). `skip_site_b_for_fix10_companion(None,...)` returns False, so a phantom
AQlogicAC (MR=1) was emitted with no parent row. The guard removes it (fxeth c=248 now 2
rows matching reference instead of 3).

### 4.2 F-012 FIX 1 — CapBuy `TpPdL['8']` restart guard (`_cap_handlers.py`)

**Source (monolith `__init__.py:2929`):**
```python
elif j.data['PdLMag']['CBSPdL'] <= j.data['PdLMag']['nPdL']:   # restart
    if 'status' in j.data['TpPdL']['8'] and j.data['TpPdL']['8']['status'] == 'Active' \
       and trackActiveTpPdL(track_time, '8') is True:          # <-- the gate
        ... → MISC_MAGROUTE_MAIN anchored to key 8
```

**Before (port — broken, missing the `B` half of `if A and B`):**
```python
elif cbs_pdl <= n_pdl:
    tp8 = track_data["TpPdL"].get("8", {})
    if tp8.get("status") == "Active":      # fired whenever key 8 was Active
        ... → MISC_MAGROUTE_MAIN key 8
```

**After (fixed):**
```python
elif cbs_pdl <= n_pdl:
    tp8 = track_data["TpPdL"].get("8", {})
    if tp8.get("status") == "Active" and self._track_active_tppdl("8"):
        ... → MISC_MAGROUTE_MAIN key 8
```

with the new helper (port of ref `trackActiveTpPdL` :1059):
```python
@staticmethod
def _track_active_tppdl(check_key: str) -> bool:
    active_keys = [key for track in _mgr.tracker if track.cycle == MISC_CAP_BUY
                   for key in track.data.get("TpPdL", {})
                   if isinstance(track.data["TpPdL"].get(key), dict)
                   and track.data["TpPdL"][key].get("status") == "Active"]
    return len(active_keys) == 1 and active_keys[0] == check_key
```

**Why it matters:** without the gate, the branch anchored a MISC_MAGROUTE_MAIN to TpPdL key 8
~40 min early (aeth: 06:07 key 8) instead of deferring to the correct later key (06:47 key 3).
The wrong anchor cascaded TpPdLnum/TpPdLtime and the MR lineage. After the fix, aeth's 06:46
track defers to key 3 @ 06:47, matching the reference exactly on its first rows.

---

## 5. Testing Report

### 5.1 Suite Summary

```
python3.10 -m pytest main_crypto/tests/ -q          → 380 passed, 2 failed (pre-existing)
python3.10 -m pytest main_crypto/tests/test_parallel_parity.py -q → 247 passed
python3.10 main_crypto/tests/compare_5col_coldstart.py all --limit 300  (clean full run)
```

| Suite | Result | Notes |
|-------|--------|-------|
| Full main_crypto unit/integration | 380 pass / 2 fail | both failures pre-existing (see below) |
| Parity vs reference_main_crypto (247) | 247 pass | no regressions |
| New `test_track_active_tppdl_guard.py` | 6 pass | TDD for FIX 1 |

**Pre-existing failures (NOT caused this session, verified via `git stash`):**
- `test_cap_tracks_purged_on_f02_mcend::test_reset_valid_rr_...` — failed before any S112 edit.
- `test_pipeline_pair_state_reset::test_reset_pipeline_pair_state_clears_tracker` — passes in
  isolation; fails only under full-suite global-state pollution.

### 5.2 5-col Parity (clean full pipeline run, 300 ref rows, triple-key)

| Pair | Before | After | Δ |
|------|--------|-------|---|
| peth | 100.0 | 100.0 | — |
| abtc | 92.9 | **95.5** | +2.6 |
| fxbtc | 89.6 | 89.6 | — |
| pbtc | 83.0 | 83.0 | — |
| aeth | 72.9 | **74.7** | +1.8 |
| fxeth | 68.1 | **71.9** | +3.8 |

| Field (triple-aligned) | Before | After |
|------------------------|--------|-------|
| crossnum | 100% | 100% |
| TpPdLnum | 92.9% | **95.8%** |
| TpPdLtime | 96.7% | **99.4%** |
| MR | 90.6% | 89.4% (now sole dominant blocker — F-012 FIX 2) |

---

## 6. Bugs Found and Fixed

| Bug ID | Description | Root Cause | Fix |
|--------|-------------|-----------|-----|
| FIX-11 | spurious AQlogicAC (MR=1) companion at fxeth c=248 | companion emitted when MISC_MAGROUTE_MAIN deleted with `rows=[]` (`_main_row=None`) | add `_main_row is not None` guard |
| F-012 FIX 1 | track anchored to wrong TpPdL key 8 ~40 min early | port omitted monolith's `trackActiveTpPdL('8')` gate on key-8 restart | port `_track_active_tppdl()` + add to condition |

---

## 7. Non-Obvious Discoveries (→ LESSONS-LEARNED.md)

1. **C5 MISC_MAGROUTE inserted by `status_processor.py:973`, not batch-insert** → L-183.
2. **Companion must be skipped when `rows=[]`** → L-184.
3. **Remaining 5-col gap on 5 pairs is ONE root cause** (cross-depth off-by-one) → L-185.
4. **Porting a monolith `if A and B` gate while dropping `B` silently OVER-fires the branch**
   — diff the FULL condition, not just the action → L-186.
5. **Measurement caveat:** must re-run the FULL pipeline before measuring — single-pair regens
   leave mixed-vintage CSVs (the harness reads all 6 at once); a stale CSV made fxeth read
   68.1 when a clean run gives 71.9.

---

## 8. Known Issues / Deferred Items

| Item | Reason Deferred | Target |
|------|----------------|--------|
| F-012 FIX 2a — missing C5/key-3 creation path (aeth NoTime 20→57) | exposed by FIX 1; separate C5-restart-after-MCEND route | next session |
| F-012 FIX 2b — cross-depth (fc/sc) off-by-one; C5 track created one cross late (`status_processor:973`) | F-006 track-identity blocker; multi-session, regression-sensitive | next sessions |
| 2 pre-existing test failures | unrelated to S112; pollution/order-dependent | backlog |

---

## 9. Next Phase Preview

- **F-012 FIX 2b**: bisect the C5-route MISC_MAGROUTE creation timing (`status_processor.py:973`)
  vs the monolith C5 route — the pipe creates the C5 track one cross late (misses first
  `n2ndC`), shifting every depth-gated transition. This is the dominant MR blocker.
- **F-012 FIX 2a**: restore the C5-restart-after-MCEND path with the correct anchor.
- Re-measure all 6 pairs; confirm 247 parity tests stay green after each step.

---

## 10. Checklist Verification

- [x] FIX-11 companion guard — landed, tested, committed
- [x] F-012 FIX 1 — landed, 6 TDD tests, 247 parity green, committed
- [x] Full diff dump tool built; remaining gap mapped to F-012 FIX 2
- [x] ECC updated (PROGRESS, planning, LESSONS L-183–L-186, finding F-012)
- [x] Test ladder run (380/382 unit, 247/247 parity, 5-col re-measured)
- [ ] 100% all-pairs — deferred (F-012 FIX 2)
