# Phase B4 — AQ Single Story VA Counter Logic — Session 31 Report
> **Date:** 2026-04-24
> **Session:** 31
> **Phase Status:** B4 COMPLETE (B4.1–B4.7 all checked off)
> **Author:** Claude Code + nurdinhijra

---

## 1. Executive Summary

Session 31 completed the final B4 item: porting `Zone12Check` (aqsingle.py:1416-1603) and its dependency `resetDataGlobal` (aqsingle.py:1314-1344) into `Zone12Processor.check_zone12` and `Zone12Processor.reset_data_global`. This covers all Z1/Z1.1 VA1 increment paths (pink route, blue route, AQH hunt), the VA2 capture continuation, and the cMCEHit landing that transitions cCycle to Z3 and resets global state when prio-timestamp conditions are met.

Phase B4 is now fully ported as standalone static methods across `VAProcessor`, `ZoneProcessor`, and `Zone12Processor`. The functions are unit-tested but NOT yet wired into `AQSingleEngine.process()` (deferred per D-053 — wiring requires the `process_orders is not None` gate).

| Metric | Before | After |
|--------|--------|-------|
| Tests passing | 107 | **144** (+37) |
| Layer 2 integrity rules | 47 pass | 47 pass |
| Layer 3 parity (all 6 pairs) | 100.0%, 0 field diffs | 100.0%, 0 field diffs |
| Layer 4 parity suite | 247 passed | **247 passed**, 0 regressions |
| B4 checklist items | B4.1–B4.6 done | **B4.1–B4.7 done** |

---

## 2. Objectives

- [x] **B4.7** Port `Zone12Check()` (aqsingle.py:1416-1603) — Z1 VA1 increment, cMCEHit landing
- [x] **B4.7** Port `resetDataGlobal()` (aqsingle.py:1314-1344) — state reset on cMCEHit + prio gate

---

## 3. Files Changed

| File | Type of Change | Lines | Notes |
|------|---------------|-------|-------|
| `refactor_aqsingle/aq/processors/zone12_processor.py` | ADDED | ~230 | `Zone12Processor` class with `check_zone12` + `reset_data_global` |
| `refactor_aqsingle/aq/processors/__init__.py` | MODIFIED | +3 | Export `ZoneProcessor`, `Zone12Processor` |
| `refactor_aqsingle/tests/test_zone12_processor_b47.py` | ADDED | ~250 | 37 TDD tests; RED → GREEN confirmed |
| `refactor_aqsingle/docs/ECC/LESSONS-LEARNED.md` | MODIFIED | +35 | Appended L-081, L-082, L-083 |
| `refactor_aqsingle/docs/ECC/REFACTOR-CHECKLIST.md` | MODIFIED | +12 | Checked off B4.7 with full notes |
| `refactor_aqsingle/docs/ECC/PROGRESS.md` | MODIFIED | +45 | Session 31 entry + updated Next Steps |

---

## 4. Logic Refactored — Before vs After

### 4.1 Zone12Check — Main branches

**Source (aqsingle.py:1416-1603):**
```python
def Zone12Check(AQnum, AQ_data_TPOrder, AnoAORealAction, orders_data):
    activeMRMC = checkActiveMRMC(orders_data, 'postFrA', globalvar_instances.AQglobal['vGVAFlag'])
    cMR = MRNumCheck(AQ_data['tpaction'][0]['cMP'], AQ_data['tpaction'][0]['lMP'])
    globalvar_instances.AQglobal['AQcnt']['MaxCapAQSingle'] += AQnum if AQnum > 0 and Xpip != None else 0

    if (Xpip != None or noVAcMCE) and DomainName in ('FSP','EZreg','FHR-EZreg','SvAFrAZone'):
        FrAlogic(cMR, AQ_data_TPOrder, activeMRMC, orders_data)   # deferred B8
    elif cCycle == 'Z1.1':
        aqhcheck = AQhuntCheck(cMR, AQnum)
        ...
    elif route.type == 'pink' and not noVAcMCE and Xpip == None:
        Xpip = AQnum if AQnum > 0 else None
        vGVAFlag = vGVA_Flag(...)
        VA1num = float(Xpip) if Xpip != None else None
        ...
    elif route.type == 'blue' and not noVAcMCE and Xpip == None:
        if VA2Flag is False:
            vGVAFlag = vGVA_Flag(...)
            Xpip = AQnum if AQnum > 0 and vGVAFlag != None else None
            ...
        elif VA2Flag is True:
            ...
    # cMCEHit landing (line 1556)
    if task in ('MainSS','ShadowSS-VA0') and activeMRMC == 'cMCEHit' and DomainName != 'eGVA':
        cCycle = 'Z3' if cCycle != 'Z1.1' else cCycle
        noVAcMCE = True if Xpip == None else False
        resetDataGlobal(activeMRMC)
        return False
    return True
```

**After (Zone12Processor.check_zone12):**
```python
@staticmethod
def check_zone12(state, current_zone, aq_num, aq_data, aq_data_tporder,
                 orders_data, ano_ao_real_action, timestamp, pre_time, post_time):
    active_mrmc = ZoneProcessor.check_active_mrmc(state, orders_data, aq_data, "postFrA")
    c_mr = VAProcessor.mr_num_check(aq_data["tpaction"][0]["cMP"], aq_data["tpaction"][0]["lMP"])
    if aq_num > 0 and state["AQcnt"]["Xpip"] is not None:
        state["AQcnt"]["MaxCapAQSingle"] += aq_num
    # Branch 1: FrA (deferred B8) → Branch 2: Z1.1 → Branch 3: pink → Branch 4: pink Xpip!=None
    # Branch 5: blue → cMCEHit landing → return False / True
```

**Key behavioral notes:**
- Source line 1552 uses `==` (comparison, not assignment) for cCycle — faithfully preserved as a no-op comment. The cMCEHit landing at line 1559 is the authoritative Z3 setter.
- `math.inf` used for `Xpip = inf` in Z1.1 AQH valid path (line 1450). Passes integrity rule `isinstance(v, (int, float)) and v >= 0`.
- `validate_va2` called inside blue VA2Flag=False path and VA2Flag=True path — reads from `state` which already has Xpip set, so no TypeError.

### 4.2 resetDataGlobal

**Source (aqsingle.py:1314-1344):**
```python
def resetDataGlobal(activeMRMC):
    def timecheck_reset(datadate):
        hour = int(...)
        if setPrioTimestamp is None: return False
        elif 11 <= hour < 24 and setPrioTimestamp == today: return True
        elif 0 <= hour <= 1 and setPrioTimestamp < today: return True
        else: return False
    if timecheck_reset(...) and activeMRMC == 'cMCEHit' and cCycle in ('Z3','Z6','Z1.1'):
        globalvar_instances.reset(dataTemp())
        globalvar_instances.AQglobal['DomainAQ']['eGVA']['cMCEct'] = {...}
        return True
    return False
```

**After (Zone12Processor.reset_data_global):**
```python
@staticmethod
def reset_data_global(state, active_mrmc, timestamp):
    """In-place state reset via state.clear(); state.update(AQSingleState.data_temp())."""
    if _timecheck() and active_mrmc == "cMCEHit" and state["cCycle"] in ("Z3", "Z6", "Z1.1"):
        fresh = AQSingleState.data_temp()
        state.clear()
        state.update(fresh)
        state["DomainAQ"]["eGVA"]["cMCEct"] = {"num": {"Post": 0, "Pre": 0}, ...}
        return True
    return False
```

---

## 5. Testing Report

### 5.1 Test Suite Summary

```
pytest refactor_aqsingle/tests/ -q        → 144 passed in 0.10s
python refactor_aqsingle/tests/integrity_check.py  → OK: All 47 integrity rules passed
python refactor_aqsingle/tests/compare_output.py all  → ALL PAIRS MATCH — Layer 3 PASS
pytest refactor_crypto/tests/test_parallel_parity.py  → 247 passed in 7:05
```

### 5.2 New Tests Added This Phase

| Test Class | Tests | What Verified |
|-----------|-------|--------------|
| `TestResetDataGlobal` | 7 | prio=None/False, hour windows, ccycle gates, in-place reset, cMCEct restore |
| `TestCheckZone12` | 30 | MaxCap accumulation, FrA path NotImplementedError, Z1.1 AQH paths, pink VA1 init (5 sub-branches), pink Xpip!=None, blue VA1 (vGVA True/False/None), blue VA2Flag=True, cMCEHit landing (6 assertions), integrity |

### 5.3 Parity

Layer 3 output comparison (all 6 pairs, 10 candles each): **100.0%, 0 field diffs**
Layer 4 parity suite: **247/247 passed, 0 regressions**

---

## 6. Bugs Found and Fixed

| Bug ID | Description | Root Cause | Fix Applied |
|--------|-------------|-----------|-------------|
| — | None found — source ported faithfully | — | — |

---

## 7. Non-Obvious Discoveries

1. **Source line 1552 `==` bug** — `cCycle == 'Z3'` is a comparison expression whose result is discarded. cCycle is not changed here.
   **Rule added:** L-081

2. **File split required** — `zone_processor.py` at 370 lines; adding check_zone12 would exceed 400-line limit.
   **Rule added:** L-082

3. **reset_data_global in-place pattern** — Must use `state.clear(); state.update(...)` on the same dict object, not create a new dict, so callers retain their reference.
   **Rule added:** L-083

---

## 8. Known Issues / Deferred Items

| Item | Reason Deferred | Target Phase |
|------|----------------|--------------|
| B4 wiring into `AQSingleEngine.process()` | Requires `process_orders is not None` gate (D-053); no order-bearing test data yet | Next session |
| FrA continuation path (`fra_logic`) | ~60 lines of complex FrA logic; out of scope for B4 | B8 |
| ShadowSS-AQH cMCEHit branch (lines 1579-1595) | Shadow tracks not observable in output; skipped per L-071 | Optional |
| B5 Xpip accumulation | Depends on B4 complete | Next |
| Synthetic order fixture | Needed for integration testing through AQSingleEngine.process() | Next |

---

## 9. Next Phase Preview

- **Engine wiring**: Wire B4 block (init_ccycle → change_ccycle → set_route_type → lock_ids → check_zone02 / check_zone12) into `AQSingleEngine.process()` behind the `process_orders is not None` gate.
- **B5**: `XpipProcessor` — Xpip reset sites (lines 716, 724) and increment sites inside Zone02/Zone12.
- **B6**: `ACProcessor` — `timecheck()` (line 1937) and AC emit (line 1972).

---

## 10. Checklist Verification

- [x] B4.1 `VAProcessor.init_ccycle` (Session 28)
- [x] B4.2 `VAProcessor.change_ccycle` (Session 28)
- [x] B4.2a `VAProcessor.compute_prio_timestamp` (Session 28)
- [x] B4.3 `VAProcessor.set_route_type` (Session 29)
- [x] B4.3a `VAProcessor.mr_num_check` (Session 29)
- [x] B4.4 `VAProcessor.lock_ids` (Session 29)
- [x] B4.5 `VAProcessor.validate_va2` (Session 29)
- [x] B4.6 `ZoneProcessor.check_zone02` (Session 30)
- [x] **B4.7 `Zone12Processor.check_zone12` + `reset_data_global` (Session 31)**
