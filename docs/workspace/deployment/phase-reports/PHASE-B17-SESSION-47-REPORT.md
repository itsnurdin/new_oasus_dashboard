# Phase B17 — vgva_flag Threshold Fix + Stale-Orders Removal + Warm-Start Analysis
> **Date:** 2026-05-18
> **Session:** 47
> **Phase Status:** PARTIAL (cCycle distribution improved; exact matches unchanged; warm-start root cause identified)
> **Author:** Claude Code + nurdinhijra

---

## 1. Executive Summary

Session 47 investigated why 602 Z1.1 transitions were missing (ref=1213, engine=611) and attempted to push parity from 30.3% toward ≥40%. Two spec fixes were applied: (1) the vgva_flag PostOA threshold was corrected from 9.5 → 10 (matching aqsingle.py:1011 exactly), and (2) the stale-orders filter in compare_output.py was removed (reference uses `orders[0]` verbatim). The cCycle distribution improved — Z1.1 increased from 611 to 826 (+215) and Z6 from 170 to 199 — but exact row matches stayed at 1413/4661 (30.3%). The improvement in zone classification is real but the value fields (Xpip, VA counters, DomainName) within those rows still diverge due to a systemic warm-start problem: the engine starts from a fresh state while production had accumulated state from before the CSV window, causing it to track a different MC cycle from the first row.

| Metric | Session 46 end | Session 47 end |
|--------|----------------|----------------|
| Tests passing | 488 | **489** |
| Integrity rules | 47/47 | 47/47 |
| Parity aeth | 30.3% (1413/4661)* | 30.3% (1413/4661) |
| Parity abtc | 25.0% | 25.0% |
| Parity peth | 30.2% | 30.2% |
| Parity pbtc | 25.1% | 25.1% |
| Parity fxeth | 21.3% | 21.3% |
| Parity fxbtc | 27.4% | 27.4% |
| Z1.1 (aeth) | 611 | **826** (+215) |
| Z6 (aeth) | 170 | **199** (+29) |
| Phase status | B16 PARTIAL | B17 PARTIAL |

*The 30.3% baseline was achieved in earlier B17 context work before this compacted session.

---

## 2. Objectives

B17 goal: investigate Z1.1 deficit and push parity to ≥40%.

- [x] Identify vgva_flag PostOA threshold discrepancy (9.5 vs 10)
- [x] Fix vgva_flag threshold to match reference spec (aqsingle.py:1011)
- [x] Confirm oaoc_validation logic is correct (no fix needed)
- [x] Confirm PrePostRange / _make_time_config match (no fix needed)
- [x] Remove stale-orders filter (reference uses orders[0] verbatim)
- [x] Investigate warm-start problem root cause
- [ ] Push parity to ≥40% (blocked by warm-start MC-id divergence)
- [ ] Fix 42 spurious Z1.1 (ref=Z1→engine=Z1.1) from accumulator order-list behavior
- [ ] Fix Z3 excess (+125) and Z0 excess (+264)

---

## 3. Files Changed

| File | Type of Change | Lines Changed | Notes |
|------|---------------|---------------|-------|
| `main_aqsingle/aq/processors/zone_processor.py` | FIXED | 2 | PostOA threshold 9.5 → 10 (2 occurrences) |
| `main_aqsingle/tests/test_zone_processor_b4.py` | UPDATED | ~15 | Replaced 1 wrong test with 3 correct tests; 489 total |
| `main_aqsingle/tests/compare_output.py` | FIXED + ENHANCED | ~20 | Removed stale-orders filter; added `--offset N` parameter |
| `main_aqsingle/docs/ECC/PROGRESS.md` | UPDATED | ~40 | Session 47 entry + Current State table |
| `main_aqsingle/docs/ECC/LESSONS-LEARNED.md` | UPDATED | ~55 | L-111, L-112, L-113 prepended |
| `main_aqsingle/docs/ECC/TROUBLESHOOTING.md` | UPDATED | ~25 | T-013 appended |

---

## 4. Logic Refactored — Before vs After

### 4.1 vgva_flag PostOA Threshold

**Source (reference spec — aqsingle.py:1011–1014):**
```python
# FILE: reference_main_crypto/modules/cycles/misc/aqsingle.py  line 1011
elif AQnum >= 10 and OA == 'PostOA' and Zone == 'Z1' and route == "pink":
    return None   # eGVA trigger
elif AQnum < 10 and OA == 'PostOA' and Zone == 'Z1' and route == "pink":
    return False  # no vGVA
```

**Before (main_aqsingle — wrong threshold):**
```python
# FILE: main_aqsingle/aq/processors/zone_processor.py
# Forward-only: Pink PostOA threshold lowered 10p -> 9.5p.
elif aq_num >= 9.5 and OA == "PostOA":
    return None
elif aq_num < 9.5 and OA == "PostOA":
    return False
```

**After (fixed to match reference):**
```python
# FILE: main_aqsingle/aq/processors/zone_processor.py
# aqsingle.py:1011 uses >= 10 for PostOA->None (eGVA).
elif aq_num >= 10 and OA == "PostOA":
    return None
elif aq_num < 10 and OA == "PostOA":
    return False
```

**Why this change matters:** With the 9.5 threshold, any row with 9.5 ≤ aqnum < 10 incorrectly returned None (eGVA path → Z6Check → Z1.1), when the reference returns False (no vGVA → stays in Z1). This was a spec deviation added as a "forward-only" change in a prior session without reference verification.

---

### 4.2 Stale-Orders Filter Removal in compare_output.py

**Before (incorrect filter):**
```python
# compare_output.py — was present between build_aq_data() and engine.process()
if aq_data is not None and acc.tpaction:
    current_id = acc.tpaction[0].get("id_mag", "")
    relevant = [o for o in aq_data.get("orders", []) if o["orderdata"]["id_mag"] == current_id]
    if relevant:
        aq_data = {**aq_data, "orders": relevant}
```

**After (removed entirely):** `aq_data` is passed to the engine as-is from `acc.build_aq_data()`.

**Why this change matters:** `oaoc_validation` (aqsingle.py:661-686) uses `orders[0]` — the OLDEST order in the list. When `orders[0]` has `OpenTime` before 17:00, the result is `OA=None` → `vgva_flag` returns None (no OA context) → Z6Check fires → Zone6Check → AQH → Z1.1. This is the correct production path for orders opened before the PreZone boundary. The filter was preventing this by always producing `OA='PostOA'`, blocking the entire Z1.1 path via OA=None.

**Net effect:** Z1.1 improved from 611 to 826 (+215 correct transitions). 42 new spurious Z1.1 also appeared (ref=Z1→engine=Z1.1); these are a separate accumulator issue where the CSV accumulator keeps older orders longer than production does.

---

### 4.3 --offset Parameter Added to compare_output.py

**Change:** Added `--offset N` CLI argument to skip the first N rows during parity comparison. Useful for analyzing parity in ranges after the warm-start divergence stabilizes.

```python
parser.add_argument("--offset", type=int, default=0,
                    help="Skip first N rows (0=none)")
# And inside run_comparison():
if offset:
    all_rows = all_rows[offset:]
```

---

## 5. Testing Report

### 5.1 Test Suite Summary

```
pytest main_aqsingle/tests/ -v
```

| Test Class | # Tests | Result | Notes |
|-----------|---------|--------|-------|
| TestVGVAFlag (zone_processor) | Updated | 3 new tests replacing 1 wrong test | ✓ |
| All other test classes | 486 | Pass | Unchanged |
| **TOTAL** | **489** | **489 pass / 0 fail** | |

```
python main_aqsingle/tests/integrity_check.py
```
OK — All 47 integrity rules passed.

### 5.2 New Tests Added This Phase

| Test Name | What it Verifies | Result |
|-----------|-----------------|--------|
| `test_z1_pink_postoa_va1_at_9p5_returns_false` | aqnum=9.5 < 10 → PostOA → False (not None) | PASS |
| `test_z1_pink_postoa_va1_at_10_returns_none_egva` | aqnum=10.0 >= 10 → PostOA → None (eGVA) | PASS |
| `test_z1_pink_postoa_va1_just_below_10_returns_false` | aqnum=9.99 < 10 → PostOA → False | PASS |

Replaced: `test_z1_pink_postoa_va1_at_9p5_returns_none_egva` (was asserting wrong behavior)

### 5.3 Parity Score (aeth)

```bash
python main_aqsingle/tests/compare_output.py aeth
```

| Zone | Reference | Engine (before) | Engine (after) | Notes |
|------|-----------|-----------------|----------------|-------|
| None | 588 | 622 | 622 | Unchanged |
| Z0 | 1019 | ~1129 | 1283 | Worsened (+264 vs ref) |
| Z1 | 591 | 488 | 488 | Unchanged |
| Z1.1 | 1213 | 611 | 826 | Improved +215 |
| Z3 | 995 | 1120 | 1120 | Unchanged |
| Z6 | 255 | 170 | 199 | Improved +29 |
| **Exact matches** | — | **1413 (30.3%)** | **1413 (30.3%)** | Distribution improved; values diverge |

---

## 6. Bugs Found and Fixed

| Bug ID | Description | Root Cause | Fix Applied |
|--------|-------------|-----------|-------------|
| BUG-B17-01 | vgva_flag returns None for aqnum=9.5 PostOA; should return False | Threshold 9.5 was a prior session's forward deviation; reference uses 10 | Changed `>= 9.5` → `>= 10` and `< 9.5` → `< 10` in zone_processor.py |
| BUG-B17-02 | Stale-orders filter blocks OA=None path for orders[0] before 17:00 | Reference uses orders[0] verbatim; filter forced OA='PostOA' always | Removed filter entirely from compare_output.py |
| BUG-B17-03 | Warm-start prio patch (tried and reverted) | Engine diverged on MC-id at row 87 before reset fires; patch worsened parity | REVERTED; patch made Z3 jump +281, exact matches dropped -127 |

---

## 7. Non-Obvious Discoveries (→ LESSONS-LEARNED.md)

1. **Discovery (L-111):** vgva_flag PostOA threshold is exactly 10 in the reference (aqsingle.py:1011). Our prior port used 9.5, labelled as a "forward-only" change. The label masked a spec deviation.
   **Rule:** Never deviate from reference thresholds without explicit reference verification. `forward-only` comments do NOT mean "spec-correct."

2. **Discovery (L-112):** Removing the stale-orders filter improved Z1.1 by 215, confirming `oaoc_validation` uses `orders[0]` as intended. The 42 new spurious Z1.1 cases (ref=Z1→engine=Z1.1) reveal a secondary issue: compare_output.py's accumulator retains older orders longer than production does.
   **Rule:** Never filter `orders[0]` in compare_output.py. The path OA=None → Z6Check → Z1.1 depends on orders[0] having an early OpenTime.

3. **Discovery (L-113):** The warm-start problem is deeper than `setPrioTimestamp`. The engine and reference track DIFFERENT MC cycles from the first row (different `id_mag`). Any state-field patch is treating a symptom. The root fix requires either: (a) seeding the engine from the reference's initial state snapshot, or (b) starting the test window at a "clean" point where both systems begin from the same MC entry.
   **Rule:** Always check that `engine._state["id_mag"]` and `ref_row["mc_id"]` match before diagnosing warm-start mismatches. If they differ, state patches will not help.

---

## 8. Known Issues / Deferred Items

| Item | Reason Deferred | Target Phase |
|------|----------------|--------------|
| Exact match count stuck at 30.3% | Warm-start MC-id divergence causes wrong state on all early rows; field values wrong even when cCycle matches | B18 |
| 42 spurious Z1.1 (ref=Z1→engine=Z1.1) | Accumulator retains orders[0] longer than production; orders list grows differently | B18 |
| Z3 excess +125 (engine=1120 vs ref=995) | 305 rows: ref=Z1.1→engine=Z3; requires Z3→Z1.1 Fpfa machinery (Branch 3, DomainName=FpfaHR) | B18 |
| Z0 excess +264 (engine=1283 vs ref=1019) | Overlapping with warm-start; need per-zone root cause analysis | B18 |
| Z6 deficit -56 (engine=199 vs ref=255) | eGVA path partially working; some Z6 classify as Z1.1 or Z3 | B18 |
| 124 remaining ref=Z1.1→engine=Z1 | orders[0] OpenTime doesn't trigger OA=None for these rows; deeper accumulator analysis needed | B18 |

---

## 9. Next Phase Preview

B18 should focus on:
1. **Warm-start seeding** — snapshot reference's initial state (cCycle, id_mag, setPrioTimestamp, Xpip, VA counters) from row 0 of the CSV and seed the engine before processing. This eliminates MC-id divergence and should unlock exact match improvements.
2. **Accumulator order-list alignment** — investigate how production's `orders` list gets updated after an MC closes, specifically why compare_output.py retains orders[0] with early OpenTime when reference would have a newer order there for 42 rows.
3. **Full per-zone diff analysis** — after warm-start seeding, re-run confusion matrix to see remaining mismatches by zone pair.
4. **Target: ≥40% exact matches** — with warm-start seeding, many of the 30.3% rows that have correct cCycle but wrong value fields should convert to exact matches.

---

## 10. Checklist Verification

From B17 objectives:

- [x] Confirm oaoc_validation logic is correct vs reference (aqsingle.py:661-686) — VERIFIED, no change needed
- [x] Confirm _make_time_config matches PrePostRange (cycles/__init__.py:2236-2273) — VERIFIED, identical
- [x] Fix vgva_flag PostOA threshold (9.5 → 10) — DONE
- [x] Remove stale-orders filter from compare_output.py — DONE
- [x] Add --offset parameter to compare_output.py — DONE
- [x] Run all 4 validation layers — Layer 1: 489 pass, Layer 2: 47 pass, Layer 3: 30.3% aeth, Layer 4: 489 pass
- [x] Update ECC docs (PROGRESS.md, LESSONS-LEARNED.md, TROUBLESHOOTING.md) — DONE
- [ ] Achieve ≥40% parity — DEFERRED to B18 (warm-start seeding required)
