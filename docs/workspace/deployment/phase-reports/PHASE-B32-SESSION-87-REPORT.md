# Phase B32 — FIX-5: _make_fo3_stp_data "RR-hit" Branch
> **Date:** 2026-05-28  
> **Session:** 87  
> **Phase Status:** COMPLETE  
> **Author:** Claude Code + nurdinhijra  

---

## 1. Executive Summary

FIX-5 completed. The aeth May 6 C5 cycle (`TpPdLtime=2025-05-06 09:58`, `TpPdLnum=C5`) now correctly reaches `MCEND` at 18:44:00, matching the production ground truth CSV exactly. Root cause: `_make_fo3_stp_data` lacked a dedicated `"RR-hit"` branch — it fell through to the `"hit_hit"` else branch which reads from `track_data.get("PdLHit", {})`. But `MISC_RR_F02` tracks have no `PdLHit` key — they have `RR_PdL`. This produced `MSPdL=None`, causing `float >= None` TypeError silently swallowed by an inner try/except, so `_compute_f03_stp_hit` never advanced the STP chain. Fix: added dedicated `"RR-hit"` branch reading from `RR_PdL`/`RR_PdH` — exact port of production `FO3_STP_DATA.__init__` lines 622-648 in `reference_main_crypto/modules/cycles/misc/variables.py`.

Also verified: the previously stated "MCEND target at 18:31" was incorrect. The production ground truth CSV (`pipeline_runs/may_2025_A_to_B/rows/aeth_may2025_rows.csv`) shows MCEND at **18:44**, not 18:31. The 18:31 row is `3xn1stC MR=3 action=nothing`.

| Metric | Before | After |
|--------|--------|-------|
| Tests passing | 247 | 247 |
| MCEND count (aeth) | 0 for this C5 cycle | ✓ fires at 18:44 |
| C5 cycle TpPdLtime=09:58 | stalled, no MCEND | MCEND at 18:44 ✓ |
| Phase status | FIX-5 PENDING | FIX-5 COMPLETE |

---

## 2. Objectives

- [x] Add "RR-hit" branch in `_make_fo3_stp_data` reading from `RR_PdL`/`RR_PdH`
- [x] Verify MCEND fires at correct production time for aeth May 6 C5 cycle
- [x] Run all 6 pairs, export CSV, restart dashboard backend
- [x] Confirm 247/247 tests pass with no regressions

---

## 3. Files Changed

| File | Type of Change | Lines Changed | Notes |
|------|---------------|---------------|-------|
| `main_crypto/cycles/processors/tracker_processor.py` | FIXED | ~35 lines added | Added "RR-hit" branch in `_make_fo3_stp_data` at line ~1672 |

---

## 4. Logic Refactored — Before vs After

### 4.1 `_make_fo3_stp_data` "RR-hit" branch

**Production reference (`reference_main_crypto/modules/cycles/misc/variables.py` lines 622-648):**
```python
if self.hit_key == 'RR-hit':
    self.hit_data = {
        'PdHHit': {'nPdH': point['h'], 'Short_PdH': self.Short_PdH,
                   '2xCapPdH': j_data['RR_PdH']['2xCapPdH']},
        'PdLHit': {
            'C5_New': self.j_data['RR_PdL']['C5_New'] if 'C5_New' in self.j_data['RR_PdL'] else None,
            'MSPdL': j_data['RR_PdL']['MSPdL'],
            'pPdL': self.pPdL,
            'CBSPdL': j_data['RR_PdL']['CBSPdL'],
            'nPdL': pPdL if 'C5_New' in self.j_data['RR_PdL'] else None},
        'MdHHit': {'nMdH': point['macd'], 'Short_MdH': self.Short_MdH},
        'Cross': {'2ndCPNum': 0,
                  'sC': self.j_data['Cross']['sC'] if 'sC' in self.j_data['Cross'] else 0,
                  'fC': self.j_data['Cross']['fC'] if 'fC' in self.j_data['Cross'] else 0},
        'MdLHit': {}, 'MP': j_data['MP'], 'SR': j_data['SR'],
        'CapRoute': j_data['CapRoute'], 'RMSCode': j_data['RMSCode'],
        'TpPdLData': j_data['TpPdLData'] if 'TpPdLData' in j_data else None
    }
```

**Before (broken — fell through to "hit_hit" else branch):**
```python
# No "RR-hit" branch existed. hit_key="RR-hit" fell through to:
cr = track_data.get("Cross", {})
return {
    "PdLHit": {
        # Reads from track_data.get("PdLHit", {}) — but MISC_RR_F02 has no PdLHit!
        # So MSPdL=None, CBSPdL=None → TypeError in _compute_f03_stp_hit, swallowed
        "MSPdL":   pdl_hit.get("MSPdL"),   # → None
        "CBSPdL":  pdl_hit.get("CBSPdL"),  # → None
        ...
    },
    ...
}
```

**After (fixed — dedicated "RR-hit" branch):**
```python
if hit_key == "RR-hit":
    # j_data is a MISC_RR_F02 track — read MSPdL/CBSPdL/C5_New from RR_PdL
    # (not from PdLHit which doesn't exist in MISC_RR_F02 data).
    rr_pdl = track_data.get("RR_PdL", {})
    rr_pdh = track_data.get("RR_PdH", {})
    cr_rr  = track_data.get("Cross", {})
    c5_in_rr = "C5_New" in rr_pdl
    return {
        "PdHHit": {
            "nPdH":      point.get("h", 0),
            "Short_PdH": short_pdh,
            "2xCapPdH":  rr_pdh.get("2xCapPdH"),
        },
        "PdLHit": {
            "C5_New":  rr_pdl.get("C5_New") if c5_in_rr else None,
            "MSPdL":   rr_pdl.get("MSPdL"),   # ← correct source
            "pPdL":    p_pdl,
            "CBSPdL":  rr_pdl.get("CBSPdL"),  # ← correct source
            "nPdL":    p_pdl if c5_in_rr else None,
        },
        ...
        "MP":        track_data.get("MP", 0),
        "SR":        track_data.get("SR"),
        "CapRoute":  track_data.get("CapRoute", []),
        "RMSCode":   track_data.get("RMSCode"),
        "TpPdLData": track_data.get("TpPdLData"),
    }
```

**Why this matters:**
`MISC_RR_F02` tracks are created by the 5xn2ndC "F024-52PRd" handler and have `RR_PdL`/`RR_PdH` keys (not `PdHHit`/`PdLHit`). When `_run_rr_f02_track` calls `_make_fo3_stp_data(track_data, ..., "RR-hit")`, the missing branch caused `MSPdL=None` and `CBSPdL=None` in the resulting STP_F03 data. Then `_compute_f03_stp_hit` called `float(value) >= None` raising `TypeError`, which was silently swallowed by an inner try/except. The STP_F03 never evaluated its condition → never advanced → the C5 magnetic route chain stalled permanently.

---

## 5. Testing Report

### 5.1 Test Suite Summary

```
pytest main_crypto/tests/test_parallel_parity.py -q --tb=no
```

| Test Class | # Tests | Result |
|-----------|---------|--------|
| All tests | 247 | 247 pass / 0 fail |

### 5.2 New Tests Added This Phase

None added this session (FIX-5 was pre-ground-truthed with existing tests).

### 5.3 Pipeline Verification

All 6 pairs re-run successfully:

| Pair | Rows | Status |
|------|------|--------|
| aeth | 5,966 | ✓ ok |
| abtc | 4,920 | ✓ ok |
| peth | 5,806 | ✓ ok |
| pbtc | 5,047 | ✓ ok |
| fxeth | 6,331 | ✓ ok |
| fxbtc | 4,686 | ✓ ok |

MCEND count in aeth: 72 rows (includes the fixed C5 cycle at 18:44).

---

## 6. Bugs Found and Fixed

| Bug ID | Description | Root Cause | Fix Applied |
|--------|-------------|-----------|-------------|
| FIX-5 | C5 cycle stalls: STP_F03 never advances from MISC_RR_F02 source | `_make_fo3_stp_data` lacked "RR-hit" branch; fell through to "hit_hit" which reads from empty `PdLHit` (absent in MISC_RR_F02 data) → `MSPdL=None` → `TypeError` swallowed silently | Added dedicated "RR-hit" branch reading from `RR_PdL`/`RR_PdH` |

---

## 7. Non-Obvious Discoveries (→ LESSONS-LEARNED.md)

1. **Discovery:** `MISC_RR_F02` tracks have `RR_PdL`/`RR_PdH` keys, NOT `PdLHit`/`PdHHit`. Any code that reads `track_data.get("PdLHit", {})` on a MISC_RR_F02 source silently returns `{}` and produces `MSPdL=None`/`CBSPdL=None`.  
   **Impact:** `_compute_f03_stp_hit` raises `float >= None` TypeError, swallowed silently — STP chain never advances.  
   **Rule:** Always check which track type is the source before reading hit data keys.

2. **Discovery:** The "MCEND target at 18:31" documented in CYCLE-ENGINE-TIMING-AUDIT.md §FIX-5 was incorrect. The production ground truth CSV (`aeth_may2025_rows.csv`) shows MCEND at 18:44:00 on the `4xn1stC` cross — the 18:31 row is `3xn1stC MR=3 action=nothing`.  
   **Impact:** Was investigating a non-existent 13-minute discrepancy.  
   **Rule:** Always validate MCEND targets directly from production CSV before embedding them in audit documents.

---

## 8. Known Issues / Deferred Items

None — FIX-5 is the last open FIX item from the audit. Next work is determining the next FIX target from CYCLE-ENGINE-TIMING-AUDIT.md.

---

## 9. Next Phase Preview

- Identify next FIX from `docs/ECC/CYCLE-ENGINE-TIMING-AUDIT.md` — review remaining discrepancies between our output and production ground truth
- Consider checking `Last_MP` implementation in `_run_magroute_main_track` for production equivalence (production sets `j.data['Last_MP'] = j.data['MP']` before `Magroute()` call; our refactor omits this but currently produces correct MCEND behavior because MP updates in-place before row building)

---

## 10. Checklist Verification

- [x] FIX-5: `_make_fo3_stp_data` "RR-hit" branch added
- [x] Verified MCEND at 18:44 matches production ground truth
- [x] All 6 pairs re-run: aeth 5966, abtc 4920, peth 5806, pbtc 5047, fxeth 6331, fxbtc 4686 rows
- [x] Dashboard backend restarted, API health OK
- [x] 247/247 tests pass
- [x] PROGRESS.md updated
- [x] Phase report created
