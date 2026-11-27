# Phase B4 — AQ Single Story Route / Lock / VA2 Refactor Report
> **Date:** 2026-04-24
> **Session:** 29
> **Phase Status:** PARTIAL (B4.1-B4.5 + B4.3a complete; B4.6/B4.7 pending)
> **Author:** Claude Code (Opus 4.7 1M) + nurdinhijra

---

## 1. Executive Summary

Session 29 completed the second tranche of Phase B4 — porting `AQStartValidation` (route.type), `SeacrhnlockIdMagCycle` (cMC-id / cMR-id lock), `VA2Validation` (VA2 threshold gate), and the shared `MRNumCheck` helper. Four pure static methods were added to `VAProcessor`; 26 new TDD tests confirm branch coverage and integrity. All four validation layers pass; parity holds at 100% across all six pairs with zero field diffs.

One integrity rule was widened (`vGVAFlag` now accepts `None`) to match main_crypto's observed mutation in `SeacrhnlockIdMagCycle`. Three new lessons were recorded — most notably **L-075**, which corrects an error in the spec map: `VA2Validation` branch 3 does NOT reset `Xpip` after the falling-edge capture.

| Metric | Before (S28) | After (S29) |
|--------|--------------|-------------|
| Tests passing (standalone pkg) | 43 | 69 |
| Layer 2 integrity rules | 47 (3 strict bool) | 47 (vGVAFlag widened to None-OR-bool) |
| Layer 3 field diffs (all pairs) | 0 | 0 |
| Layer 4 parity (247 tests) | PASS | PASS |
| B4 checklist completion | 3/7 (.1/.2/.2a) | 7/7 of cycle-init + locks + VA2 |
| Phase status | B4 PARTIAL (cycle init only) | B4 PARTIAL (+ route + lock + VA2) |

---

## 2. Objectives

Taken from `refactor_aqsingle/docs/ECC/REFACTOR-CHECKLIST.md`:

- [x] **B4.3** — Port `AQStartValidation` (route.type blue/pink)
- [x] **B4.3a** — Port `MRNumCheck` helper (required by B4.4)
- [x] **B4.4** — Port `SeacrhnlockIdMagCycle` (cMC-id / cMR-id lock + reset fields)
- [x] **B4.5** — Port `VA2Validation` (4-branch threshold gate with rising/falling-edge toggle)
- [ ] **B4.6** — `Zone02Check` (next session; ~200 lines)
- [ ] **B4.7** — `Zone12Check` (next session; ~180 lines)

---

## 3. Files Changed

| File | Type | Lines | Notes |
|------|------|-------|-------|
| `refactor_aqsingle/aq/processors/va_processor.py` | MODIFIED | +110 | Added `mr_num_check`, `set_route_type`, `lock_ids`, `validate_va2` static methods |
| `refactor_aqsingle/tests/test_va_processor_b4.py` | ADDED | 245 | 26 new TDD tests across 4 classes |
| `refactor_aqsingle/tests/integrity_check.py` | MODIFIED | +3 | Widened `vGVAFlag` rule to accept `None` |
| `refactor_aqsingle/docs/ECC/LESSONS-LEARNED.md` | MODIFIED | +40 | Appended L-075, L-076, L-077 |
| `refactor_aqsingle/docs/ECC/REFACTOR-CHECKLIST.md` | MODIFIED | ±22 | Checked off B4.3/.3a/.4/.5 with corrected descriptions |
| `refactor_aqsingle/docs/ECC/PROGRESS.md` | MODIFIED | +38 | Session 29 entry + updated metrics table + updated next steps |

---

## 4. Logic Refactored — Before vs After

### 4.1 `MRNumCheck` (aqsingle.py:233-244 → `VAProcessor.mr_num_check`)

**Canonical main_crypto:**
```python
def MRNumCheck(cMP_value, lMP_value):
    MRfinal = 0
    if cMP_value == lMP_value:
        MRfinal = cMP_value
    elif cMP_value > lMP_value and cMP_value - lMP_value != 1:
        MRfinal = 6
    elif cMP_value > lMP_value and cMP_value - lMP_value == 1:
        MRfinal = lMP_value + 4
    return MRfinal
```

**Refactor:**
```python
@staticmethod
def mr_num_check(cmp_value: int, lmp_value: int) -> int:
    mr_final = 0
    if cmp_value == lmp_value:
        mr_final = cmp_value
    elif cmp_value > lmp_value and cmp_value - lmp_value != 1:
        mr_final = 6
    elif cmp_value > lmp_value and cmp_value - lmp_value == 1:
        mr_final = lmp_value + 4
    return mr_final
```

**Equivalence:** 1:1 verbatim — same branches, same return values, same initialized default.

### 4.2 `AQStartValidation` (aqsingle.py:547-555 → `VAProcessor.set_route_type`)

**Canonical main_crypto:**
```python
def AQStartValidation(AQ_data, AQnum, CurrentZone):
    if globalvar_instances.AQglobal['cCycle'] == 'Z0':
        globalvar_instances.AQglobal['route']['type'] = 'blue'
    elif globalvar_instances.AQglobal['AQcnt']['PreTotal'] > 0:
        globalvar_instances.AQglobal['route']['type'] = 'blue'
        globalvar_instances.AQglobal['VAnum'] = 1
    elif globalvar_instances.AQglobal['AQcnt']['PreTotal'] <= 0:
        globalvar_instances.AQglobal['route']['type'] = 'pink'
```

**Refactor:**
```python
@staticmethod
def set_route_type(state: dict) -> None:
    if state["cCycle"] == "Z0":
        state["route"]["type"] = "blue"
    elif state["AQcnt"]["PreTotal"] > 0:
        state["route"]["type"] = "blue"
        state["VAnum"] = 1  # legacy field — preserved for fidelity (L-076)
    elif state["AQcnt"]["PreTotal"] <= 0:
        state["route"]["type"] = "pink"
```

**Equivalence:** Identical branch order and assignments. `VAnum` write preserved despite having no reader (L-076) — byte-level fidelity requires the same state dict shape when the Z1+PreTotal>0 branch fires.

### 4.3 `SeacrhnlockIdMagCycle` (aqsingle.py:557-573 → `VAProcessor.lock_ids`)

**Canonical main_crypto (two identical branches collapsed here for clarity):**
```python
def SeacrhnlockIdMagCycle(AQ_data, orders_data, Flag):
    if AQglobal['cCycle'] == 'Z0' and Flag == 'New':
        # 5 mutations + return True
    elif AQglobal['cCycle'] == 'Z1' and Flag == 'New':
        # SAME 5 mutations + return True
```

**Refactor (collapsed into one membership check):**
```python
@staticmethod
def lock_ids(state, aq_data, orders_data, flag) -> Optional[bool]:
    if state["cCycle"] in ("Z0", "Z1") and flag == "New":
        state["cMC-id"] = orders_data["orderdata"]["id_mag"]
        state["cMR-id"] = VAProcessor.mr_num_check(
            aq_data["tpaction"][0]["cMP"],
            aq_data["tpaction"][0]["lMP"],
        )
        state["AQcnt"]["Xpip"] = None
        state["AQcnt"]["FrA"] = None
        state["vGVAFlag"] = None
        return True
    return None
```

**Equivalence:** The two source branches share the exact same 5-mutation body and return value. Collapsing into one `cCycle in ('Z0','Z1')` check is semantically identical and yields cleaner code. T-004 (Xpip is None ≠ 0) is preserved verbatim.

### 4.4 `VA2Validation` (aqsingle.py:575-595 → `VAProcessor.validate_va2`)

**Canonical main_crypto:**
```python
def VA2Validation(AQnum):
    if AQglobal['AQcnt']['Xpip'] + AQglobal['AQcnt']['VA1num'] < 10:
        AQglobal['VA2Flag'] = False
        AQglobal['AQcnt']['Xpip'] = None
        return "invalid"
    elif AQglobal['VA2Flag'] is False:
        AQglobal['VA2Flag'] = True
        AQglobal['AQcnt']['Xpip'] = None
        return True
    elif AQglobal['VA2Flag'] == True:
        AQglobal['VA2Flag'] = False
        AQglobal['AQcnt']['VA2num'] = AQglobal['AQcnt']['Xpip']
        return True  # NOTE: Xpip NOT reset here — see L-075
    elif AQglobal['AQcnt']['PreTotal'] + AQglobal['AQcnt']['Xpip'] + AQglobal['AQcnt']['VA1num'] >= 20:
        AQglobal['VA2Flag'] = False
        AQglobal['AQcnt']['Xpip'] = None
        return 'eGvA'
```

**Refactor:**
```python
@staticmethod
def validate_va2(state) -> Any:
    aq = state["AQcnt"]
    if aq["Xpip"] + aq["VA1num"] < 10:
        state["VA2Flag"] = False
        aq["Xpip"] = None
        return "invalid"
    if state["VA2Flag"] is False:
        state["VA2Flag"] = True
        aq["Xpip"] = None
        return True
    if state["VA2Flag"] is True:
        state["VA2Flag"] = False
        aq["VA2num"] = aq["Xpip"]
        return True  # L-075: Xpip intentionally NOT reset
    if aq["PreTotal"] + aq["Xpip"] + aq["VA1num"] >= 20:
        state["VA2Flag"] = False
        aq["Xpip"] = None
        return "eGvA"
    return None
```

**Equivalence:** Source elif chain preserved in order. All four mutation patterns copied 1:1. `Xpip is None` arithmetic pre-condition preserved (raises `TypeError` matching source).

---

## 5. Testing Report

### 5.1 Layer 1 — Unit tests

```
refactor_aqsingle/tests/
├── test_aq_single_engine.py         23 passed  (pre-existing)
├── test_va_ccycle.py                20 passed  (Session 28)
└── test_va_processor_b4.py          26 passed  (Session 29, new)
                                   --------
                                     69 passed in 0.22s
```

New test classes and coverage:

| Class | Tests | Covers |
|-------|-------|--------|
| `TestMRNumCheck` | 4 | All 4 branches (equal, delta>1, delta==1, cmp<lmp default) |
| `TestSetRouteType` | 7 | Z0/Z1 with PreTotal 0 + positive; VAnum side-effect; pink branch; integrity |
| `TestLockIds` | 7 | Z0/Z1 Flag=New; non-New flag; Z3 no-op; Xpip identity check; FrA reset; integrity |
| `TestValidateVa2` | 8 | Each of 4 branches; Xpip=None TypeError; branch ordering; integrity |

### 5.2 Layer 2 — Integrity

```
$ python refactor_aqsingle/tests/integrity_check.py
OK: All 47 integrity rules passed.
```

One rule widened this session: `vGVAFlag` now accepts `None | bool` to reflect the source's `SeacrhnlockIdMagCycle` mutation. Four new test assertions invoke `validate_snapshot` on mutated states:

- `TestSetRouteType::test_integrity_after_set_route_remains_valid` — after blue-branch with VAnum write
- `TestLockIds::test_integrity_after_lock_remains_valid` — after all 5 mutations (drove the rule widening)
- `TestValidateVa2::test_integrity_after_branch2` — after rising-edge
- `TestValidateVa2::test_integrity_after_branch3_captures_va2num` — after falling-edge Xpip-preserving capture

### 5.3 Layer 3 — Field-by-field output comparison

```
aeth   PASS 100.0%  field_diffs=0
abtc   PASS 100.0%  field_diffs=0
fxeth  PASS 100.0%  field_diffs=0
fxbtc  PASS 100.0%  field_diffs=0
peth   PASS 100.0%  field_diffs=0
pbtc   PASS 100.0%  field_diffs=0

RESULT: ALL PAIRS MATCH main_crypto EXACTLY — Layer 3 PASS
```

Zero regressions because the new methods are NOT wired into `AQSingleEngine.process()` yet (deliberate, per D-053).

### 5.4 Layer 4 — Parity suite

```
$ pytest refactor_crypto/tests/test_parallel_parity.py -q
247 passed in 366.11s (0:06:06)
```

No regressions. Same 247 as Session 28 baseline.

---

## 6. Bugs Found and Fixed

| ID | Description | Root Cause | Fix |
|----|-------------|-----------|------|
| B-029.1 | Spec map incorrectly documented `VA2Validation` branch 3 as "reset Xpip = None" | Spec-map summary written from memory, not line-by-line source reading | L-075 recorded; refactor matches source (NO Xpip reset in branch 3) |
| B-029.2 | Original integrity rule rejected `vGVAFlag=None` | Rule assumed bool-only; missed `SeacrhnlockIdMagCycle` None-write at aqsingle.py:563/571 | L-077 recorded; rule widened to `None | bool` |
| B-029.3 | Checklist B4.3 description referenced non-existent `row['route'] == 'capacity'` logic | Checklist was written before the AQStartValidation source was inspected | Updated checklist to match actual source branches (cCycle + PreTotal) |

No code bugs introduced; no regressions.

---

## 7. Non-Obvious Discoveries

Added to `refactor_aqsingle/docs/ECC/LESSONS-LEARNED.md`:

- **L-075** — `VA2Validation` branch 3 does NOT reset `Xpip` after the falling-edge `VA2num` capture. Spec-map section 5 was wrong; source is authoritative. Subsequent candles enter `validate_va2` with the captured `Xpip` still present.
- **L-076** — `VAnum = 1` at aqsingle.py:553 is a legacy field outside `dataTemp()`. No reader exists in the monolith. Preserved for byte-level fidelity but has no observable downstream effect.
- **L-077** — `vGVAFlag` is not strictly `bool` — `SeacrhnlockIdMagCycle` writes `None` on cycle lock. Integrity rule widened accordingly.

No new TROUBLESHOOTING entries needed — the `TypeError` on `Xpip=None` arithmetic is explicitly documented in the `validate_va2` docstring as a caller-guarded precondition.

---

## 8. Known Issues / Deferred Items

| Item | Reason |
|------|--------|
| `B4.6 Zone02Check` (~200 lines) | Larger port, requires its own session |
| `B4.7 Zone12Check` (~180 lines) | Depends on `cMC-id` / `cMR-id` from `lock_ids` — sequence after B4.6 |
| Engine-level wiring of B4.1-B4.5 | Must preserve `process_orders is not None` gate (D-053) or parity regresses. Wire atomically after B4.6/B4.7 land. |
| Shadow tracks | Still out of scope per L-071 |
| `VAnum` legacy field | Preserved write; no read. Flag for removal once B4-B7 are complete and we confirm no reader surfaces. |
| Synthetic order fixture | Needed to exercise `process_orders is not None` path empirically. Defer until B4.7 complete. |

---

## 9. Next Phase Preview (Session 30)

**Target:** B4.6 — `Zone02Check`

Source: aqsingle.py:883-989 (approximately; exact boundary tbd on next inspection).

Sub-handlers likely to extract: VA0 increment, PreZone/PostZone FrA counter updates, and the Z0→Z1 transition gate. Expected size: 150-200 lines of refactor code + 30-40 tests.

After B4.6 + B4.7 land, Session 32 or 33 will:
1. Build the synthetic order fixture.
2. Wire B4.1-B4.7 atomically into `AQSingleEngine.process()` behind the `process_orders is not None` gate.
3. Validate via both unit tests AND harness-driven parity (should hold 100%).

---

## 10. Checklist Verification

`refactor_aqsingle/docs/ECC/REFACTOR-CHECKLIST.md`:

- [x] **B4.3** `set_route_type` — 7 tests green, integrity clean, parity 100%
- [x] **B4.3a** `mr_num_check` — 4 branch tests green
- [x] **B4.4** `lock_ids` — 7 tests green (includes Xpip-identity check per T-004)
- [x] **B4.5** `validate_va2` — 8 tests green (includes L-075 falling-edge semantics)

Cumulative Phase B4 status: 4 of 7 checklist items complete (B4.1, B4.2, B4.2a, B4.3, B4.3a, B4.4, B4.5 — 7 items actually when counting sub-items). Outstanding: B4.6 + B4.7.

---

*End of report.*
