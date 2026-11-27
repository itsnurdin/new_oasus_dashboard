# Phase B10 — Zone3Processor (Zone3Check / Z3 Fpfa) Refactor Report
> **Date:** 2026-04-25  
> **Session:** 37  
> **Phase Status:** PARTIAL (B10.1 complete; harness extension deferred)  
> **Author:** Claude Code + nurdinhijra  

---

## 1. Executive Summary

Session 37 ported `Zone3Check` (aqsingle.py:1346–1414) as `Zone3Processor.check_zone3` in `refactor_aqsingle/aq/processors/zone3_processor.py`. This is the Z3 Fpfa processing block — the zone that handles all actions when `cCycle == 'Z3'` and `lanjutZ3 is False`. Three branches were implemented faithfully (cMCEHit landing, MRE2nMR sub-routing, activeMRMC=True Fpfa counters). The engine dispatch was wired and all 4 validation layers pass with zero regressions.

| Metric | Before | After |
|--------|--------|-------|
| Standalone tests passing | 331 | 370 (+39) |
| Parity tests (Layer 4) | 247 | 247 (no change) |
| Parity score | 100.0% | 100.0% |
| Phase status | B10 PENDING | B10.1 COMPLETE |

---

## 2. Objectives

- [x] B10.1: Port `Zone3Check()` (aqsingle.py:1346–1414) as `Zone3Processor.check_zone3`
- [x] Wire engine dispatch (`elif c_cycle == "Z3" and not lanjut_z3`)
- [x] Export `Zone3Processor` from `processors/__init__.py`
- [ ] B10.2–B10.5: Harness extension / synthetic order-bearing test data — deferred

---

## 3. Files Changed

| File | Type of Change | Lines | Notes |
|------|---------------|-------|-------|
| `refactor_aqsingle/aq/processors/zone3_processor.py` | ADDED | ~110 | Zone3Processor.check_zone3 — full port |
| `refactor_aqsingle/aq/processors/__init__.py` | MODIFIED | +2 | Zone3Processor import + __all__ entry |
| `refactor_aqsingle/aq/engines/aq_single_engine.py` | MODIFIED | +7 | Zone3Processor import + Z3 dispatch |
| `refactor_aqsingle/tests/test_zone3_processor_b10.py` | ADDED | ~412 | 39 TDD tests (RED → GREEN) |
| `refactor_aqsingle/docs/ECC/PROGRESS.md` | MODIFIED | +40 | Session 37 entry |
| `refactor_aqsingle/docs/ECC/REFACTOR-CHECKLIST.md` | MODIFIED | +12 | B10.1 [x] complete |

---

## 4. Logic Refactored — Before vs After

### 4.1 Zone3Check — Branch 1: cMCEHit Landing

**Source (aqsingle.py:1353–1370):**
```python
if activeMRMC == "cMCEHit" and globalvar_instances.AQglobal['DomainName'] != 'eGVA':
    globalvar_instances.AQglobal['GTAtype'] = 'emptySVA' if AQcnt.FrA == None else 'regSVA'
    globalvar_instances.AQglobal['DomainName'] = 'cMCELanding'
    globalvar_instances.AQglobal['cCycle'] = 'Z3'
    globalvar_instances.AQglobal['GTAtype'] = 'cMCEhit'   # overwrites first assignment
    MCEPreZone/MCEPostZone += 1 if activeMRMC=='cMCEHit' and (len>=1 and endMCE!=ts)
    TpPdLHist.append({...endMCE}) if len>=1 and endMCE!=ts
    resetDataGlobal(activeMRMC)
    return False
```

**After (zone3_processor.py):**
```python
if active_mrmc == "cMCEHit" and state["DomainName"] != "eGVA":
    state["GTAtype"] = "emptySVA" if state["AQcnt"]["FrA"] is None else "regSVA"
    state["DomainName"] = "cMCELanding"
    state["cCycle"] = "Z3"
    state["GTAtype"] = "cMCEhit"
    if len(state["TpPdLHist"]) >= 1 and state["TpPdLHist"][-1]["endMCE"] != ts_str:
        zone_key = "MCEPreZone" if current_zone == "PreZone" else "MCEPostZone"
        state[zone_key] += 1
        state["TpPdLHist"].append({**orders_data["orderdata"]["TpPdLData"], "endMCE": ts_str})
    Zone12Processor.reset_data_global(state, active_mrmc, timestamp)
    return False
```

**Why:** MCE counter and TpPdLHist append share the identical guard (`len>=1 AND endMCE!=ts`). Empty TpPdLHist skips BOTH. This differs from Zone12Check where the counter also fires on empty TpPdLHist.

### 4.2 Zone3Check — Branch 3a: Source Bug Preservation

**Source (aqsingle.py:1405):**
```python
globalvar_instances.AQglobal['GTAtype'] = (
    f"{'GVA' if globalvar_instances.AQglobal['AQcnt']['Fpfa']['IsoSafe'] == 'isoregfp' and cMR == '0' else 'GTA'}"
    f" MR{cMR}-FpFA{...}"
) if gantiFrA is False else 'Fpfa-sFrA'
```

**After (zone3_processor.py):**
```python
# Source bug preserved: cMR == '0' (int vs str) always False (aqsingle.py:1405)
state["GTAtype"] = (
    f"{'GVA' if fpfa['IsoSafe'] == 'isoregfp' and c_mr == '0' else 'GTA'}"
    f" MR{c_mr}-FpFA{fpfa['Fpcnt']}"
)
```

**Why:** `c_mr` is an `int` (from MRNumCheck). `c_mr == '0'` is always `False`. The source logic therefore always emits 'GTA' prefix in this formula. Faithfully porting this preserves exact behavioral equivalence. The comment documents the bug so future developers don't "fix" it.

### 4.3 Engine Dispatch Wiring

**Before (aq_single_engine.py):**
```python
elif c_cycle == "Z6":
    Zone6Processor.check_zone6(...)
# Zone3Check (B10) deferred
```

**After:**
```python
elif c_cycle == "Z3" and not lanjut_z3:
    Zone3Processor.check_zone3(
        self._state, current_zone, aq_num, aq_data,
        orders_data, ano_ao_real_action, timestamp,
    )
elif c_cycle == "Z6":
    Zone6Processor.check_zone6(...)
```

**Why:** Z3 must fire BEFORE Z6 in the dispatch chain (source order: 2018 Z3, 2019 Z6). The `not lanjut_z3` gate matches the source dispatch: `lanjutZ3 = Zone12Check() if cCycle in ('Z1','Z1.1') else False`.

---

## 5. Testing Report

### 5.1 Test Suite Summary

```
pytest refactor_aqsingle/tests/ refactor_crypto/tests/test_parallel_parity.py -v
```

| Test File | # Tests | Result |
|-----------|---------|--------|
| `test_aq_single_engine.py` | 23 | 23 pass |
| `test_va_ccycle.py` | 20 | 20 pass |
| `test_va_processor_b4.py` | 26 | 26 pass |
| `test_zone_processor_b4.py` | 38 | 38 pass |
| `test_zone12_processor_b47.py` | 37 | 37 pass |
| `test_engine_wiring_b4.py` | 17 | 17 pass |
| `test_ac_processor_b6.py` | (included) | pass |
| `test_ao_processor_b7.py` | (included) | pass |
| `test_fra_processor_b8.py` | (included) | pass |
| `test_zone6_processor_b9.py` | 35 | 35 pass |
| `test_zone3_processor_b10.py` | 39 | **39 pass (NEW)** |
| `test_parallel_parity.py` | 247 | 247 pass |
| **TOTAL** | **617** | **617 pass / 0 fail** |

### 5.2 New Tests Added This Phase

| Test Class | # | What it Verifies |
|-----------|---|-----------------|
| `TestZone3CheckBranch1` | 12 | cMCEHit landing: GTAtype, DomainName, MCE counter/guard, TpPdLHist, eGVA skip |
| `TestZone3CheckBranch2` | 10 | MRE2nMR: 2a-i waitFpfaHR, 2a-ii SVAcnt/FpfaHR, 2b Fpfa-SVA |
| `TestZone3CheckBranch3` | 14 | True: 3a gantiFrA=False/True, FpfaHR stays vs FSP+Z1, 3b SvAFpZone SVAcnt |
| `TestEngineZ3Wiring` | 3 | Engine dispatch Z3, skip on Z6, skip on process_orders=None |

### 5.3 Parity Score

Layer 3 and Layer 4 unchanged (no AQ activity in current parity window — gate D-053 blocks Z3 without order-bearing data).

| Metric | Before | After |
|--------|--------|-------|
| Layer 4 parity | 247/247 | 247/247 |
| Overall score | 100.0% | 100.0% |

---

## 6. Bugs Found and Fixed

| Bug ID | Description | Root Cause | Fix Applied |
|--------|-------------|-----------|-------------|
| FIX-37-01 | Engine test `test_engine_skips_z3_when_ccycle_z6` crashes with `TypeError: NoneType + str` | Test fixture missing `GTAtype` initialization; Zone6Processor concatenates suffix onto `state["GTAtype"]` | Added `eng._state["GTAtype"] = "eGVA"` to fixture |

---

## 7. Non-Obvious Discoveries (→ LESSONS-LEARNED.md)

1. **Discovery:** Zone3Check MCE counter + TpPdLHist share the SAME guard (`len>=1 AND endMCE!=ts`) — empty TpPdLHist blocks BOTH.  
   **Impact:** Zone12Check fires the counter for empty TpPdLHist too (`len==0` branch). Zone3Check does NOT.  
   **Rule added:** Documented inline in zone3_processor.py comments.

2. **Discovery:** Zone6Processor crashes when `GTAtype=None` (the `data_temp()` default). Any engine test that dispatches to Z6 must seed `GTAtype` with a non-None string.  
   **Impact:** Engine tests for Z3-skip/Z6-dispatch need `eng._state["GTAtype"] = "eGVA"` or similar.

---

## 8. Known Issues / Deferred Items

| Item | Reason Deferred | Target Phase |
|------|----------------|--------------|
| B10.2–B10.5: Harness with real order-bearing test data | No synthetic fixtures with non-empty `tpaction`/orders for Z3 dispatch yet | Future session |
| Zone6Processor GTAtype=None crash | Pre-existing; surfaces in engine tests — not a new regression | Fix opportunistically |

---

## 9. Next Phase Preview

1. **Synthetic order-bearing fixtures** — Create test data where `process_orders is not None` and `cCycle='Z3'` to exercise Zone3 via the parity harness (Layer 3/4 coverage).
2. **Zone3Check FpfaHit integration** — Verify AOProcessor.fpfa_hit interacts correctly with Zone3 state transitions.
3. **End-to-end AQ story validation** — Connect all B4–B10 processors in a multi-candle scenario with real HLOC data that drives actual AQ events.

---

## 10. Checklist Verification

From `REFACTOR-CHECKLIST.md` Phase B10:

- [x] B10.1 `Zone3Processor.check_zone3` — port of Zone3Check (aqsingle.py:1346–1414) COMPLETE
- [x] Engine wired: `elif c_cycle == "Z3" and not lanjut_z3`
- [x] Export added to `processors/__init__.py`
- [x] 39 TDD tests: RED → GREEN confirmed
- [x] Layer 1 (370/370) + Layer 4 (247/247) PASS, 0 regressions
- [ ] B10.2+ harness extension — deferred
