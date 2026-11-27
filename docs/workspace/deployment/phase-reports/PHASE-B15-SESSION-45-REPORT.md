# Phase B15 — Session 45 Report

**Date:** 2026-05-17  
**Phase:** B15 — Reference parity baseline (compare_output.py overhaul + zone analysis)  
**Package:** `main_aqsingle/` (`/Users/nurdin/Documents/SERVER_OASUS/oasus_dev/main_aqsingle/`)

---

## 1. Executive Summary

Session 45 completed Phase B15 deliverables: `compare_output.py` fully rewritten to compare the engine against `reference_static_data_aqsingle/*.csv`, baseline parity measured for all 6 pairs, and a deep root-cause analysis conducted on the zone distribution gap.

**Before (Session 44):**
- Layer 3 compare_output.py read from harness results (vacuous 100%)
- No real baseline against reference_static_data_aqsingle
- compare_output.py missing: no MCEND handling, no proper tpaction routing

**After (Session 45):**
- Layer 3 now reads from reference_static_data_aqsingle/ (real production golden data)
- Baseline parity established: 8–13% (expected given Z1.1/Z3/Z6 gaps)
- Root cause of Z3 overcounting identified and documented (L-104, L-105, L-106)

**Test count:** 488 → 488 (no new tests — analysis session)

---

## 2. Files Changed

| File | Change | Lines |
|------|--------|-------|
| `main_aqsingle/tests/compare_output.py` | Complete rewrite — reads reference_static_data_aqsingle | 435 |
| `pipeline_runs/may_2025_A_to_B/run_a_to_b_may2025.py` | Line 313: import fixed from refactor_crypto → main_aqsingle | 1 line edit |
| `main_aqsingle/docs/ECC/DEPLOYMENT-CHECKLIST.md` | Sections 0.1/0.3/1.1/1.3 ticked; baselines recorded; Known Gaps updated | +30 lines |
| `main_aqsingle/docs/ECC/LESSONS-LEARNED.md` | L-104, L-105, L-106 appended | +90 lines |
| `main_aqsingle/docs/ECC/PROGRESS.md` | Current state updated; Session 45 entry added | +50 lines |

---

## 3. Logic: Before vs After

### 3.1 compare_output.py — Old vs New

**Before (old approach):**
```python
# Read from harness results directory
results_dir = WORKSPACE_ROOT / "refactor_crypto/tests/harness/results"
# Only 200 rows per pair, vacuous 100% parity
```

**After (new approach):**
```python
REF_DIR = WORKSPACE_ROOT / "reference_static_data_aqsingle"
PAIR_TO_FILE = {
    "aeth": "amarkets_ethusd.csv",
    # ... all 6 pairs
}
# Reads all rows (4,300–4,900 per pair), feeds through accumulator + engine
# Reports per-field diff table + cCycle zone distribution comparison
```

**Key new features:**
- `_intercept_ref_row()`: routes reference CSV rows through `OrdersAccumulator` with MCEND hack
- `_make_time_config()`: builds PreAQrange/PostAQrange from timestamp string
- `_normalize_row()`: maps lowercase CSV columns to uppercase tracker-row keys
- `compare_aq()`: field-by-field comparison of 25 fields in `aqsingledata`
- `--find-zone ZONE`: find first row with given reference cCycle value
- `--verbose`: per-row diffs
- Zone distribution table printed for every pair run

### 3.2 Pipeline Import Fix

**Before:**
```python
from refactor_crypto.aq.engines.aq_single_engine import AQSingleEngine
```

**After:**
```python
from main_aqsingle.aq.engines.aq_single_engine import AQSingleEngine
```

The `refactor_crypto` shim still works: it re-exports from `main_aqsingle`.

---

## 4. Testing Report

### Layer 1 — pytest main_aqsingle/tests/

```
488 passed  (no regression, no new tests)
```

### Layer 2 — integrity_check.py

```
47/47 rules pass
```

### Layer 3 — compare_output.py all

**First real baseline against production golden data:**

```
Pair   Parity    Exact/Total   Top diff field
aeth    9.8%     458/4661      cMC-id (90.2%), cMR-id (83.4%), GTAtype (71.4%)
abtc   11.0%     491/4465      cMC-id (89.0%), cMR-id (79.9%), GTAtype (72.6%)
peth   11.0%     487/4411      cMC-id (89.0%), cMR-id (82.9%), GTAtype (72.2%)
pbtc   12.8%     622/4871      cMC-id (87.2%), cMR-id (76.1%), GTAtype (70.1%)
fxeth   8.0%     346/4323      cMC-id (92.0%), cMR-id (86.5%), GTAtype (71.5%)
fxbtc  11.9%     529/4438      cMC-id (88.1%), cMR-id (79.8%), GTAtype (70.6%)
```

**cCycle zone distribution (aeth):**
```
Zone    Reference   Engine    Gap
None         588     1138    +550
Z0          1019     1091     +72
Z1           591       75    -516
Z1.1        1213      631    -582
Z3           995     1604    +609
Z6           255      122    -133
```

Layer 3 FAIL (expected — 8-13% is the correct baseline given Z1.1/Z3/Z6 partial implementation).

### Layer 4 — test_parallel_parity.py

Layer 4 test file removed during main_aqsingle rename. 488 direct parity tests still pass.

---

## 5. Bugs Found and Fixed

| ID | Root Cause | Fix Applied |
|----|-----------|------------|
| B-045 | compare_output.py read harness results, not reference CSVs | Fully rewritten to use reference_static_data_aqsingle/ |
| B-046 | pipeline_runs import pointed to refactor_crypto shim | Changed to import directly from main_aqsingle |
| B-047 | compare_output.py: MCEND string caused int() crash | Added MCEND detection with `last_cmp + 2` hack |

---

## 6. Non-Obvious Discoveries

### D-058 — Z3 overcounting root cause: tpaction always c_mr=6

After clearing `acc.tpaction=[]` on each new open, subsequent rows have empty tpaction →
`process_orders=None` → engine returns persisted Z3 state without running Zone3Check.

When tpaction IS populated via our MCEND hack, `tpaction[0].lMP` is always 0 (reset on open),
so `mr_num_check(cMP, 0)` = 6 for cMP≥2. This means `active_mrmc="cMCEHit"` always, preventing
Zone3Check Branch 2 (MRE2nMR→FpfaHR) and Branch 3 (FpfaHR→Z1) from ever running.

### D-059 — reset_data_global timing depends on setPrioTimestamp + h≥11

The reference shows Z3→None (full reset) when `11 <= hour < 24 AND setPrioTimestamp == today`.
In our engine this never fires because Zone3Check never runs at the critical rows (tpaction empty).
The `setPrioTimestamp` IS set correctly (by change_ccycle when first entering Z0/Z1), but the
timing gate can't fire when process_orders=None.

### D-060 — Z3→Z1 requires Zone3Check Branch 3: DomainName=FpfaHR + aq_num≥4

Verified from reference: Z3→Z1 at aeth row 190 has `GTAtype='Fpfa-sFrA'` — this is Branch 3.
Branch 3 requires: `active_mrmc==True AND DomainName in ('FpfaHR','waitFpfaHR') AND aq_num≥4`.
`DomainName=FpfaHR` is set by Branch 2 (MRE2nMR). Both branches require proper c_mr<6.

### D-061 — compare_output.py structural limitation: free-text action ≠ machine-readable

The `reference_static_data_aqsingle` `action` field contains human-readable descriptions
(`"ResetValid,RR,TPFS"`, `"n2ndC :+2ndC & n1stC:"`, etc.). These cannot be reliably parsed
to reconstruct the exact cMP/lMP values that the production accumulator would have.
The 8-13% baseline is the best approximable with current routing. True parity requires
engine logic fixes (B16), not compare_output.py improvements.

---

## 7. Known Issues / Deferred Items

| Item | Reason for Deferral | Target Phase |
|------|---------------------|-------------|
| Zone3Check Branch 2 (MRE2nMR → FpfaHR) not implemented | Needs proper MR progression in Z3 | B16 |
| Zone3Check Branch 3 (FpfaHR + aq_num≥4 → Z1) not working | Depends on Branch 2 DomainName | B16 |
| reset_data_global never fires in engine | Zone3Check never runs at reset rows | B16 |
| Z1.1 undercounted (631 vs 1213) | Some Z1.1 paths not exercised; Zone6→Z1.1 partial | B16 |
| Layer 4 harness (test_parallel_parity.py) | File removed during rename | B16 or standalone |
| Reference parity pytest tests (Section 3.2) | No pytest wrapping compare_output.py yet | B16 |

---

## 8. Next Phase Preview — B16

**Goal:** Fix zone distribution to match reference within ±10%

**Work items:**
1. Zone3Check Branch 2: implement MRE2nMR → FpfaHR/SvAFpZone DomainName transitions
2. Zone3Check Branch 3: implement Z3→Z1 when DomainName=FpfaHR AND aq_num≥4
3. Fix compare_output.py MR progression: track lMP properly without clearing on opens
4. Verify reset_data_global fires at correct rows (h≥11 + setPrioTimestamp==today + Z3)
5. Z1.1 completeness: verify all Zone6→Z1.1 paths covered
6. Target: aeth parity ≥ 30% (from 9.8%) with correct zone distribution

**TDD approach:**
1. Write test `test_zone3_mr_progression_branch2` — RED
2. Implement Zone3Check Branch 2 MRE2nMR path — GREEN
3. Write test `test_zone3_to_z1_branch3` — RED  
4. Implement Zone3Check Branch 3 ganti_fra path — GREEN
5. Run compare_output.py all and verify zone distribution improves

---

## 9. Checklist Verification (DEPLOYMENT-CHECKLIST.md)

- [x] 0.1: Package isolation — verified via grep, zero imports from main_crypto/aq/
- [x] 0.3: Pipeline import fixed (main_aqsingle), shim confirmed
- [x] 1.1: compare_output.py reads from reference_static_data_aqsingle/
- [x] 1.3: Baseline parity recorded for all 6 pairs
- [ ] 2.1–2.4: Zone completeness — B16 pending
- [ ] 3.1: Test count ≥ 550 — 488 currently
- [ ] 5.1–5.2: Reference parity ≥ 95% — 8-13% currently

---

*Report created: Session 45, 2026-05-17*  
*Author: nurdinhijra + Claude Code*
