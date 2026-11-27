# Phase B16 — compare_output.py Harness Fixes → Parity Doubled 10%→21%
> **Date:** 2026-05-17
> **Session:** 46
> **Phase Status:** PARTIAL (harness fixed; value fields remaining)
> **Author:** Claude Code + nurdinhijra

---

## 1. Executive Summary

Session 46 addressed the root causes of compare_output.py's failure to correctly feed the AQSingleEngine with production-equivalent TPAction data. Four targeted fixes to `compare_output.py` doubled parity from ~10% (Session 45 baseline) to ~21% across all 6 pairs. The engine now produces approximately correct zone distributions for all pairs. The remaining diffs (~79%) are in value fields (GTAtype, MaxCapAQSingle, PostTotal, Xpip, FrA, VA1num) rather than zone membership — these represent deeper engine logic gaps that require B17 work.

| Metric | Before (Session 45) | After (Session 46) |
|--------|---------------------|--------------------|
| Tests passing | 488 | 488 |
| Integrity rules | 47/47 | 47/47 |
| Parity aeth | 9.8% (457/4661) | 21.4% (999/4661) |
| Parity abtc | 11.0% | 21.5% |
| Parity peth | 11.0% | 23.8% |
| Parity pbtc | 12.8% | 21.4% |
| Parity fxeth | 8.0% | 17.4% |
| Parity fxbtc | 11.9% | 23.1% |
| Phase status | B15 COMPLETE | B16 PARTIAL |

---

## 2. Objectives

B16 goal per DEPLOYMENT-CHECKLIST.md: Fix zone distribution to match `reference_static_data_aqsingle` within ±10% per zone.

- [x] Identify why per-candle tpaction reset was insufficient
- [x] Fix combined-row (TPRMS+Open) tpaction loss — TP destroyed before engine call
- [x] Fix MCEND/MRXEND rows that lack "TP" in action text — production always creates tpaction entry
- [x] Fix cMC-id comparison (UUID truncation) — now uses prefix match
- [ ] Fix value fields: GTAtype, MaxCapAQSingle, PostTotal, Xpip, FrA (B17)
- [ ] Achieve ≥95% parity across all 6 pairs (B18+)

---

## 3. Files Changed

| File | Type of Change | Lines Changed | Notes |
|------|---------------|---------------|-------|
| `main_aqsingle/tests/compare_output.py` | FIXED (5 changes) | ~40 | Harness feeding fixes; no engine code changed |
| `main_aqsingle/docs/ECC/PROGRESS.md` | UPDATED | ~35 | Session 46 entry |
| `main_aqsingle/docs/ECC/LESSONS-LEARNED.md` | UPDATED | ~70 | L-107 through L-110 |

---

## 4. Logic Refactored — Before vs After

### 4.1 Per-Candle tpaction Reset (Fix 1)

**Problem (Session 45 code):** `acc.tpaction` was never reset between candles. `build_process_orders` always used `tpactions[0]` = the FIRST TP from the lifetime of the current order, never the CURRENT candle's TP.

**Before:**
```python
for i, csv_row in enumerate(reader):  # per-row, no groupby
    norm = _normalize_row(csv_row, i)
    _intercept_ref_row(acc, norm, ts, ctx)  # TP accumulated forever
    ...
    our_snapshot = engine.process(...)
```

**After:**
```python
for ts_str, group_iter in itertools.groupby(all_rows, key=...):
    group = list(group_iter)
    # Production resets TPAction each engine call
    acc.tpaction = []  # ← per-candle reset before accumulation
    for global_idx, csv_row in group:
        _intercept_ref_row(acc, norm, ts_str, ctx)
    ...
    our_snapshot = engine.process(...)
```

### 4.2 Combined-Row tpaction Preservation (Fix 2)

**Problem:** For combined rows (e.g. `action="TPRMS,Magbuy"`, `entrytype="BA(o)-1"`), the old code appended the TP to tpaction, then immediately cleared tpaction before the engine call. VA1 was never initialized on the combined candle.

**Before (inside `_intercept_ref_row`):**
```python
if has_open:
    if (has_tp or has_2ndc) and acc.orders:
        _append_tp_with_overrides(acc, old_norm, ts)  # append TP
    if has_rms:
        acc._close(norm, ts)
    acc.tpaction = []  # ← DESTROYED the TP just appended!
    acc._open(open_norm, ts)
```

**After:**
```python
if has_open:
    if should_add_tp and acc.orders:
        _append_tp_with_overrides(acc, old_norm, ts)  # append TP
    if has_rms:
        acc._close(norm, ts)
    # No tpaction clear here — per-candle reset handles it next group
    ctx["last_cmp"] = 0
    acc._open(open_norm, ts)
```

### 4.3 MCEND/MRXEND Always Trigger tpaction (Fix 3)

**Problem:** `has_tp` only detected "TP" in the action text. 197 MCEND rows and 326 MRXEND rows had no "TP" in action text → tpaction was never populated → process_orders=None → no Zone12Check → no cMCEHit → no reset_data_global → engine stuck in Z3/Z1.1 forever.

**Before:**
```python
has_tp = "TP" in action_upper
has_2ndc = "+2NDC" in action_upper or "2NDC" in action_upper
# Only these two triggered tpaction append
if has_tp or has_2ndc:
    tp_norm = _build_tp_norm()
    _append_tp_with_overrides(acc, tp_norm, ts)
```

**After:**
```python
has_mcend_mr = (mr_str_upper == "MCEND")
has_mrxend_mr = (mr_str_upper.startswith("MR") and mr_str_upper.endswith("END"))
# MCEND/MRXEND ALWAYS generate tpaction (production track state events)
should_add_tp = has_tp or has_2ndc or has_mcend_mr or has_mrxend_mr
if should_add_tp:
    tp_norm = _build_tp_norm()
    _append_tp_with_overrides(acc, tp_norm, ts)
```

### 4.4 cMC-id UUID Prefix Matching (Fix 4)

**Problem:** CSV `mc_id` column has 8-char UUID prefix; reference aqsingledata has full UUID. Comparison always failed (97.2% rows wrong) causing all exact matches to fail.

**Before:**
```python
if our_val != ref_val:
    diffs.append(...)
```

**After:**
```python
match = our_val == ref_val
if not match and key == "cMC-id":
    if isinstance(our_val, str) and isinstance(ref_val, str):
        match = ref_val.startswith(our_val) or our_val.startswith(ref_val[:8])
if not match:
    diffs.append(...)
```

---

## 5. Testing Report

```
Layer 1 (unit tests): 488 passed, 0 failed
Layer 2 (integrity): 47/47 rules passed
Layer 3 (compare_output all 6 pairs):
  aeth:  21.4% (  999/4661 exact)  was  9.8% (+11.6pp)
  abtc:  21.5% (  958/4465 exact)  was 11.0% (+10.5pp)
  peth:  23.8% ( 1050/4411 exact)  was 11.0% (+12.8pp)
  pbtc:  21.4% ( 1043/4871 exact)  was 12.8% ( +8.6pp)
  fxeth: 17.4% (  753/4323 exact)  was  8.0% ( +9.4pp)
  fxbtc: 23.1% ( 1025/4438 exact)  was 11.9% (+11.2pp)
Layer 4 (parallel parity): 488 passed (no regression)
```

---

## 6. Bugs Found and Fixed

| Bug ID | Root Cause | Fix Applied |
|--------|-----------|-------------|
| B16-01 | Combined-row TP destroyed: `acc.tpaction=[]` after append on `has_open` | Removed per-open tpaction clear from `_intercept_ref_row`; rely on per-candle reset |
| B16-02 | MCEND/MRXEND without "TP" in action text silently skipped | Added `has_mcend_mr` and `has_mrxend_mr` to `should_add_tp` |
| B16-03 | cMC-id comparison always failed due to UUID truncation in CSV | Prefix-match in `compare_aq()` for `cMC-id` field |
| B16-04 | tpaction not reset between candles in Session 45 groupby approach | Added `acc.tpaction = []` before each timestamp group's accumulation |

---

## 7. Non-Obvious Discoveries

- **MCEND in `mr` column ≠ MCEND in action text**: Production TPAction is driven by track state, not action labels. Any row with `mr=MCEND` had a tpaction entry in production regardless of the action description.
- **CSV mc_id is NOT the cMC-id**: The CSV exports only the first 8 hex chars of the UUID. The full UUID is embedded in aqsingledata only.
- **85 MCEND rows → None (reset)**: reset_data_global requires cMCEHit + timecheck(h≥11, prio=today). Without Fix 3, those 85 rows never triggered the reset, keeping engine stuck in Z3/Z1.1 for hundreds of subsequent rows.
- **Zone distribution now closely tracks reference**: After fixes, most zone gaps are ≤±10% relative. Remaining diffs are in VALUE accuracy, not zone membership.

---

## 8. Known Issues / Deferred Items

| Item | Reason Deferred |
|------|----------------|
| GTAtype wrong 52% of rows | Engine logic bug; requires B17 analysis |
| MaxCapAQSingle wrong 52% | Related to wrong VA1/Xpip accumulation |
| PostTotal/PreTotal wrong 47% | Missing or wrong accumulation sequence |
| Xpip wrong 44% | VA1 or Zone12Check value bug |
| FrA wrong 40% | FrA computation depends on correct Zone12Check |
| Z1.1 overcounting in abtc/fxbtc (>+380) | Likely wrong OA type or vGVAFlag |
| Z6 undercounting all pairs (~-85 to -156) | Zone6Check not firing enough |

---

## 9. Next Phase Preview (B17)

B17 focus areas:
1. **Xpip/VA1 value**: understand why engine produces wrong aq_num-derived values
2. **GTAtype**: trace through Zone12Check branch selection vs reference GTAtype
3. **PostTotal/PreTotal**: verify `_single_story()` accumulation logic in compare_output
4. **Z1.1 overcounting (abtc/fxbtc)**: find which rows transition to Z1.1 incorrectly
5. **Z6 undercounting**: verify vGVAFlag computation and Zone02Check eGVA path

Target: ≥40% parity across all pairs after B17.

---

## 10. Checklist Verification

From `DEPLOYMENT-CHECKLIST.md` Section 1 (Zone Distribution):

- [x] 1.1 compare_output.py reads from reference_static_data_aqsingle
- [x] 1.2 Zone distribution per-pair analysis in place
- [ ] 1.3 cCycle zone gaps ≤±10% for all zones (partial — most zones within 10%, Z6 still -85 for aeth)
- [ ] 1.4 ≥95% field parity (21% achieved, 95% target deferred)
