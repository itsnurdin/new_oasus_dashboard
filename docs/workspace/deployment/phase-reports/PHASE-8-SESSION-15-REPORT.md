# Phase 8 — Session 15 Report
**Date:** 2026-04-15  
**Phase:** 8 (Tracker Row Emission — MISC_MAGROUTE_MAIN + MISC_MAGROUTE)  
**Session:** 15  

---

## 1. Executive Summary

Continued the MISC_MAGROUTE_MAIN row emission implementation. This session implemented 5 new route branches in `MagneticRouteEngine` (3xn1stC through 5xn1stC) and their corresponding state-update blocks in `_run_magroute_main()`. Also implemented `_run_magroute()` (was a stub that emitted nothing). Aeth parity improved from **87.8% → 92.2%**.

| Metric | Before | After |
|--------|--------|-------|
| Aeth parity score | 87.8% | **92.2%** |
| All-rows time match | 9/10 | **10/10** |
| All-rows crossnum match | 9/10 | **10/10** |
| All-rows action match | 8/10 | **10/10** |
| All-rows EntryType match | 9/10 | **10/10** |
| All-rows MR match | 10/10 | **10/10** |
| Remaining mismatches | MC_id (10/10), AQSingleData (10/10) | MC_id (10/10), AQSingleData (10/10) |
| Test suite | 234 pass / 13 fail | **234 pass / 13 fail** (unchanged — no regressions) |

---

## 2. Files Changed

| File | Change Type | Lines Changed |
|------|-------------|---------------|
| `refactor_crypto/cycles/strategies/route_engine.py` | ADD | ~120 lines (5 new branch methods) |
| `refactor_crypto/cycles/processors/tracker_processor.py` | ADD + FIX | ~200 lines (state blocks + `_run_magroute()` impl) |
| `docs/ECC/PROGRESS.md` | UPDATE | Session 15 entry |
| `docs/ECC/LESSONS-LEARNED.md` | UPDATE | L-040 through L-044 |
| `docs/deployment/REFACTOR-MAIN-LOGIC-PLAN.md` | UPDATE | Phase 8 status line |

---

## 3. Logic Refactored — Before vs After

### 3a. `_3xn1stc_branch()` — Missing from MagneticRouteEngine

**main_crypto C4Buy.py lines 782-829:**
```python
# 3xn1stC (positive n2ndC/right side):
if cross in sC or data.get('nnn2ndC_route') in right_routes:
    if data['nnn2ndC_route'] in ('FS', 'keepmagbuy', 'orangebox'):
        return {'route': None, 'action': 'wait Magbuy', 'formula': ''}
    elif data['PdLMag']['nnnPdL'] > data['PdLMag']['nnPdL']:
        # nnnPdL rising → TPRMS MagBuy signal
        return {'route': None, 'action': 'TPRMS, MagBuy', ...}
```

**Before (refactor):** Fell through to `{"route": None, "action": None, "formula": ""}` — no action emitted.

**After (refactor):** Full port in `_3xn1stc_branch()`:
```python
def _3xn1stc_branch(self, point, tp_pdl_key, data):
    nnn2ndc_route = data.get("TpPdL", {}).get(tp_pdl_key, {}).get("nnn2ndC_route", "")
    if nnn2ndc_route in ("FS", "keepmagbuy", "orangebox"):
        return {"route": None, "action": "wait Magbuy", "formula": ""}
    # ... nnnPdL vs nnPdL comparison → TPRMS, MagBuy
```

### 3b. `3xn1stC-r` range block — Completely missing

**main_crypto lines 1303-1316:** Lowest() on nnnPdL during range.

**Before (refactor):** Generic `is_range=True` fallbacks both check `not is_range` → `3xn1stC-r` hit ZERO state updates. nnnPdL was never tracked.

**After (refactor):** Explicit `elif mag_cross_type == "3xn1stC-r"` block:
```python
elif mag_cross_type == "3xn1stC-r":
    cur = track_data["PdLMag"].get("nnnPdL", inf)
    l_v = data.get("l", inf)
    if isinstance(l_v, (int, float)) and l_v < cur:
        track_data["PdLMag"]["nnnPdL"] = l_v
        track_data["PdLMag"]["time_nnnPdL"] = time_str
```

### 3c. `3xn1stC` missing `close['nnnnPdH']` init

**main_crypto line 1326:**
```python
data.setdefault('close', {}).setdefault('nnnnPdH', point['c'])
```

**Before (refactor):** Missing → `_4xn2ndc_branch()` reads `close['nnnnPdH']` as `-inf`, breaks condition.

**After (refactor):** Added to `3xn1stC` block:
```python
track_data.setdefault("close", {}).setdefault("nnnnPdH", data.get("c", 0))
```

### 3d. `_run_magroute()` — Stub → Full implementation

**main_crypto lines 3527-3586 (MISC_MAGROUTE handler):**
- Range: `Highest(macd)` on `nMdH`, `Highest(h)` on `nPdH`
- isDone: emit row with `crossnum="n2ndC"`, `action=cross_dir_label(cross)`, `MRnum=MP`
- isDone: state updates (n2ndC, nPdL, sC, NT.PrevTrackerFlag, CapRoute entry)
- isDone: create MISC_MAGROUTE_MAIN via `4n2nC_NEW` template; `tracker.append(...)`

**Before (refactor — stub):**
```python
def _run_magroute(...):
    if cross is not None and cross is not False:
        track.addCross(cross, False)  # BUG: double-addCross
    if track.isDone():
        return [], {"delete": True}
    return [], {"delete": False}
```

**After (refactor):**
- Removed double-addCross (global dispatcher handles it)
- Added range Highest on nMdH/nPdH
- Added isDone row emission: `crossnum="n2ndC"`, `action="-2ndC"` when `cross==0.1`
- Added state updates at isDone
- Added new MISC_MAGROUTE_MAIN track creation (appended at `len(active_tracks)`)

---

## 4. Testing Report

```
pytest refactor_crypto/tests/test_parallel_parity.py -v -k "aeth"

20 passed, 227 deselected, 4 warnings in 51.68s
```

Full suite:
```
234 passed, 13 failed (same pre-existing failures as Session 14)
```

### Row-level parity (aeth pair):
```
Row 0-9: All 10 rows now match on time, crossnum, action, formula, EntryType, MR (value)
Remaining: MC_id mismatch (10/10) — format difference (non-critical pre-existing)
           AQSingleData missing (10/10) — Phase 9 work
```

---

## 5. Bugs Found and Fixed

| ID | Bug | Root Cause | Fix |
|----|-----|------------|-----|
| B-040 | `3xn1stC-r` had zero state updates | Generic range fallbacks check `not is_range` — so `is_range=True` blocks fell through | Added explicit `elif mag_cross_type == "3xn1stC-r"` block |
| B-041 | `close['nnnnPdH']` uninitialized at 3xn1stC | Missing `setdefault` call from main_crypto line 1326 | Added init in `3xn1stC` block |
| B-042 | `_run_magroute()` emitted no rows | Stub had `return [], {}` on isDone | Full implementation porting main_crypto lines 3553-3586 |
| B-043 | Double-addCross in `_run_magroute()` stub | Stub called `track.addCross()` internally despite global dispatcher already doing it | Removed internal `addCross` call |

---

## 6. Non-Obvious Discoveries

- **3xn1stC-r generic fallback gap:** Every named `-r` suffix `mag_cross_type` needs its own explicit `elif` block. The two generic fallbacks (`if is_range` / `if not is_range`) do NOT cover named types with `is_range=True`.
- **4n2nC_NEW vs 3n2nC_NEW:** The MISC_MAGROUTE_MAIN track created from MISC_MAGROUTE's isDone uses `4n2nC_NEW` template — no `fC` key in Cross dict (unlike `3n2nC_NEW` which has `fC=1`). Must inline this template rather than reusing `_make_magroute_main_data()`.
- **MP increment order at 5xn1stC:** `data['MP'] += 1` happens inside the state machine block, BEFORE the row builder reads `mp`. The row builder reads the already-incremented value.

→ See LESSONS-LEARNED.md L-040 through L-044 for full detail.

---

## 7. Known Issues / Deferred Items

| Item | Reason Deferred |
|------|-----------------|
| AQSingleData field (10/10 rows) | Phase 9 work — AQ Single Story extraction |
| MC_id format (`'903d6d8b'` vs `'12997aeb'`) | Pre-existing issue — UUID vs legacy ID format, non-critical |
| `6xn2ndC` and beyond | Not triggered in aeth test data — defer until parity test data shows them |
| MISC_MAGROUTE_MAIN created from MISC_MAGROUTE isDone (4n2nC_NEW) processing | Created correctly but subsequent crosses not yet tested |

---

## 8. Next Phase Preview

**Next session targets (Phase 8 continuation or Phase 9):**
1. Investigate if `6xn2ndC` branches need implementing for other pairs
2. Verify parity on abtc/pbtc/fxbtc pairs (once data is available)
3. Begin Phase 9: AQSingleData extraction (VA0/VA1/VA2, Xpip, AC/AO logic) to push from 92.2% → 98%

---

## 9. Checklist Verification (from REFACTOR-MAIN-LOGIC-PLAN.md)

- [x] `magnetic_route()` branches beyond n1stC: 3xn1stC, 4xn2ndC, 4xn1stC, 5xn2ndC, 5xn1stC ported
- [x] MISC_MAGROUTE isDone row emission implemented
- [x] MISC_MAGROUTE → MISC_MAGROUTE_MAIN transition at isDone
- [x] 3xn1stC-r range state update (Lowest on nnnPdL)
- [x] `close['nnnnPdH']` initialization at 3xn1stC
- [ ] 6xn2ndC, 6xn1stC branches (not triggered in aeth test data)
- [ ] AQSingleData (Phase 9)
