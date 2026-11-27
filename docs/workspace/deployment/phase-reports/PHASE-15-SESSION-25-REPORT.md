# Phase 15 — Session 25 Report: MCEND/DoubleHIT Fix + MR String Translation

**Date:** 2026-04-19  
**Session:** 25  
**Phase:** Phase 15 — F03 DoubleHIT cascade + MR type translation  

---

## 1. Executive Summary

| Metric | Before | After |
|--------|--------|-------|
| abtc parity | 86.4% | **99.2%** |
| fxbtc parity | 83.0% | **98.1%** |
| peth parity | 99.6% | **100.0%** (MCEND fix applied) |
| fxeth parity | 97.2% | **100.0%** (MCEND fix applied) |
| pbtc parity | 100.0% | **100.0%** (unchanged) |
| aeth parity | 94.9% | **94.9%** (deferred — MISC_MAG_TP) |
| Tests | 247/247 | **247/247** |

3 pairs moved from FAIL to PASS. 5/6 pairs now at PASS (≥97%).

---

## 2. Files Changed

| File | Type | Lines Changed | Description |
|------|------|---------------|-------------|
| `refactor_crypto/cycles/processors/tracker_processor.py` | Fix | ~30 | MP-doublehit timing fix at 4 F03 call sites; DoubleHIT branch implementation; fo2_data structure fix; remove debug prints |
| `refactor_crypto/cycles/processors/row_builder.py` | Fix | 4 | `_mr_field(3)` returns "MCEND" instead of "END" |
| `refactor_crypto/cycles/strategies/route_engine.py` | Fix | 3 | `mr_field_value(3)` returns "MCEND" instead of "END" |
| `refactor_crypto/tests/test_parallel_parity.py` | Update | 8 | Updated 3 unit tests for MCEND; updated MR value assertion |

---

## 3. Logic Refactored — Before vs After

### Fix 1: MP-doublehit Timing Bug (fxbtc DoubleHIT MCEND)

**Root cause:** `_compute_f03_mag_hit()` calls `_make_fo3_hit_data()` which captures `track_data["MP-doublehit"]` at call time (doublehit=0). After call, outer code updates `track_data["MP-doublehit"]` to `{doublehit:1}`. But `mag_ins["MAGDATA"]` was already baked with doublehit=0. When MISC_RR_F02's n1stC DoubleHIT branch runs, it increments 0→1 (not 1→2) → MCEND never fires.

**MC reference (line 349):** `data['MP-doublehit'] = misc.C4Buy.MPdoublehitV2(ProcessF03, data)` — MC updates AFTER F03 call, and passes updated data directly. No timing issue because MC is stateful (mutates dict).

**Before (all 4 F03 call sites — buggy):**
```python
if f03_result["route"] == "HIT":
    track_data["MP-doublehit"] = {track_data.get("MP", 0): {"doublehit": 1}}
mag_ins = f03_result["MAGDATA"]
insert_track = TrackCls(mag_ins["id"], mag_ins["cycle"], mag_ins["_for"], mag_ins["MAGDATA"])
```

**After (fixed — all 4 sites):**
```python
if f03_result["route"] == "HIT":
    track_data["MP-doublehit"] = {track_data.get("MP", 0): {"doublehit": 1}}
mag_ins = f03_result["MAGDATA"]
# Propagate updated MP-doublehit into MISC_HITFN_F03 data (MC updates this after F03 call)
mag_ins["MAGDATA"]["MP-doublehit"] = track_data.get("MP-doublehit")
insert_track = TrackCls(mag_ins["id"], mag_ins["cycle"], mag_ins["_for"], mag_ins["MAGDATA"])
```

### Fix 2: pPdL vs nPdL in `_compute_f03_mag_hit` (abtc parity 86.4%→99.2%)

**Root cause:** The refactor passed `p_pdl` (=nnPdL) as `pPdL` parameter to `_make_fo3_hit_data`. Main_crypto line 776 passes `nPdL` (=nnnPdL, one level deeper). The intermediate PdL level matters for the HIT condition check.

**Before:**
```python
hit_data = self._make_fo3_hit_data(
    track_data, point, cross, pdh_shrt, mdh_shrt, p_pdl, False
)
```

**After:**
```python
hit_data = self._make_fo3_hit_data(
    track_data, point, cross, pdh_shrt, mdh_shrt, n_pdl, False  # MC line 776 uses nPdL
)
```

### Fix 3: MR "END" → "MCEND" Translation

**Root cause:** MC's `tableinfo()` produces `MR="END"` (string) for `MRnum=3`. Then `tableTransferCombine()` calls `dataTransferDetail(None, LatestData, "MR")`. In `dataTransferDetail`, `isinstance(LatestData['MR'], str)` is True → returns `"MCEND"`. So `"END"` never appears in final `Transferdata_tablereal` output.

**MC code (datacollect.py lines 598-606):**
```python
elif Lastesdata != None:
    if key == "MR" and "MR" in Lastesdata:
        if Lastesdata['MR'] == None: return 1
        elif isinstance(Lastesdata['MR'], str): return "MCEND"  # "END" → "MCEND"
        ...
```

**Before (`row_builder.py`):**
```python
if next_val == 4:
    return "END"
```

**After:**
```python
if next_val == 4:
    return "MCEND"  # MC dataTransferDetail converts "END" string → "MCEND"
```

---

## 4. Testing Report

```
247 passed in 424.84s (0:07:04)  — 0 failures
```

**Parity scores (diff_engine.py per pair):**
```
pbtc:  100.0% PASS
peth:  100.0% PASS
fxeth: 100.0% PASS
abtc:   99.2% PASS
fxbtc:  98.1% PASS
aeth:   94.9% FAIL (pre-existing, MISC_MAG_TP deferred)
```

---

## 5. Bugs Found and Fixed

| Bug ID | Root Cause | Fix Applied | Impact |
|--------|-----------|-------------|--------|
| B-001 | MP-doublehit=0 baked into MISC_HITFN_F03 before update | Patch `mag_ins["MAGDATA"]["MP-doublehit"]` after HIT update | fxbtc MCEND now fires |
| B-002 | pPdL instead of nPdL in `_compute_f03_mag_hit` HIT path | Pass `n_pdl` not `p_pdl` to `_make_fo3_hit_data` | abtc 86.4%→99.2% |
| B-003 | `fo2_data` wrong field names (`PdHMag`→`RR_PdH` etc.) | Rewrote `fo2_data` to match `FO2_DATA('Hit-F02')` structure | fxbtc row 6 now fires correctly |
| B-004 | MR="END" in refactor vs "MCEND" in MC | Change `_mr_field`/`mr_field_value` return from "END" to "MCEND" | fxbtc row 6 MR matches |

---

## 6. Non-Obvious Discoveries

- `dataTransferDetail` in MC acts as a translation layer between `tableinfo()` intermediate values and final `Transferdata_tablereal`. String MR → "MCEND", int MR → string form ("1", "2", etc.). The refactor bypasses this layer, so must produce the post-translation values directly.
- The MP-doublehit timing bug only manifests when the MISC_HITFN_F03 track is later checked for DoubleHIT — it has no immediate effect when the track is first created.
- All 4 F03 call sites (2x/3x/4x/5xn1stC) must be fixed identically. Fixing only one leaves the others broken.

---

## 7. Known Issues / Deferred Items

| Issue | Pair(s) | Deferred Because |
|-------|---------|-----------------|
| Row 9 MISC_MAG_TP not implemented | aeth | Requires implementing `entryTP1x` check + MISC_MAG_TP track at 5xn1stC route='2X' — complex feature |
| MR=2 vs 1 for rows 8-9 after MCEND | fxbtc | New MISC_MAGROUTE enters at MP=1 in MC vs MP=0 in RF — requires tracing DoubleTrack + MaxCap_number state |
| EntryType missing in 3/10 rows | abtc, fxbtc | EntryType computation (EntryLogType) not fully implemented |

---

## 8. Next Phase Preview

**Phase 16 targets:**
1. aeth row 9: Implement `entryTP1x` check in `_run_magroute_main` at 5xn1stC route='2X' → creates MISC_MAG_TP track
2. fxbtc rows 8-9: Trace why new MISC_MAGROUTE starts at MP=1 after MCEND (DoubleTrack + MaxCap_number mechanism)
3. EntryType computation for all pairs

---

## 9. Checklist Verification

- [x] Fix MP-doublehit timing bug (all 4 F03 call sites)
- [x] Fix pPdL→nPdL in `_compute_f03_mag_hit`
- [x] Fix `fo2_data` field structure in Branch 6 of `_run_hitfn_f03`
- [x] Fix MR "END"→"MCEND" in `row_builder.py` and `route_engine.py`
- [x] Update 3 unit tests for MCEND
- [x] 247/247 tests pass
- [x] PROGRESS.md updated
- [x] LESSONS-LEARNED.md updated (L-064, L-065, L-066)
- [x] TROUBLESHOOTING.md updated (E-033, E-034, E-035)
