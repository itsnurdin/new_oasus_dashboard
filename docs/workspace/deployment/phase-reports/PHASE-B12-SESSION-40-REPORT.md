# Phase B12 — D-053 Unblock: Direct Parity Test with Synthetic SA Fixture
> **Date:** 2026-04-25
> **Session:** 40
> **Phase Status:** COMPLETE
> **Author:** Claude Code + nurdinhijra

---

## 1. Executive Summary

D-053 was confirmed in Session 39: the refactor harness passes empty `TPAction`/`orders` to
`AQSingleEngine.process()`, so the `process_orders is not None` gate blocks all zone dispatch.
Layer 3 parity was structurally vacuous — both sides returned zero AQ mutations.

Session 40 bypasses D-053 by calling `main_crypto.process_data()` and `AQSingleEngine.process()`
directly with a pre-built SA-type synthetic fixture (AQnum=5.5, PostZone, Zone12Check Branch 3).
21 TDD tests confirm both sides produce identical output: `cCycle='Z1'`,
`GTAtype='Xpip-pink-normal'`, `DomainName='FSP'`, `Xpip=VA1num=MaxCap=5.5`.

| Metric | Before (Session 39) | After (Session 40) |
|--------|---------------------|---------------------|
| Tests passing | 400 | 421 |
| Direct parity tests | 0 | 21 |
| D-053 bypassed | No | Yes (synthetic fixture) |
| main_crypto importable from test | Unknown | Confirmed |
| Phase status | B10 PARTIAL | B12 COMPLETE |

---

## 2. Objectives

- [x] Build synthetic SA-type fixture that triggers Zone12Check Branch 3 (pink, PostOA, normal)
- [x] Call `main_crypto.process_data()` directly from test (no threading, no full pipeline)
- [x] Call `AQSingleEngine.process()` with equivalent inputs
- [x] Confirm both sides agree on all key AQ fields
- [x] 0 regressions in existing 400 tests + Layer 2 + Layer 4

---

## 3. Files Changed

| File | Type | Lines |
|------|------|-------|
| `refactor_aqsingle/tests/test_direct_parity_b12.py` | NEW | 215 |
| `refactor_aqsingle/docs/ECC/PROGRESS.md` | UPDATED | +50 |
| `refactor_aqsingle/docs/ECC/REFACTOR-CHECKLIST.md` | UPDATED | +10 |
| `docs/deployment/phase-reports/PHASE-B12-SESSION-40-REPORT.md` | NEW | this file |

---

## 4. Logic Refactored — Before vs After

### Fixture Design (Synthetic SA Order)

**main_crypto reference (aqsingle.py:1462–1491):**
```python
elif route['type'] == 'pink' and not noVAcMCE and AQcnt['Xpip'] == None:
    AQcnt['Xpip'] = AQnum if AQnum > 0 else None          # → 5.5
    vGVAFlag = vGVA_Flag(AQ_data, 'Z1', 'pink')           # → False (5.5<10, PostOA)
    AQcnt['VA1num'] = float(AQcnt['Xpip'])                # → 5.5
    AQcnt['MaxCapAQSingle'] += AQnum                       # → 5.5  (not >10, VA1num set)
    # Xpip!=None, vGVAFlag=False, activeMRMC=True (not MRE2nMR) → Branch 2:
    GTAtype = 'Xpip-pink-normal'
    DomainName = 'FSP'
```

**Refactor engine (zone12_processor.py, wired in aq_single_engine.py):**
```python
# Zone12Processor.check_zone12 — Branch 3 (pink, Xpip==None):
state["AQcnt"]["Xpip"] = aq_num if aq_num > 0 else None   # → 5.5
vgva = ZoneProcessor.vgva_flag(state, aq_data, 'Z1', ...)  # → False
state["AQcnt"]["VA1num"] = float(state["AQcnt"]["Xpip"])   # → 5.5
state["AQcnt"]["MaxCapAQSingle"] += aq_num                  # → 5.5
# vgva=False, active_mrmc=True → Branch 2:
state["GTAtype"] = "Xpip-pink-normal"
state["DomainName"] = "FSP"
```

Both sides produce identical output for the fixture. ✓

### Fixture Values

| Parameter | Value | Derivation |
|-----------|-------|------------|
| `AQ_NUM` | 5.5 | SA_Ask=3005.0, bid=2999.5 → `-(bid-Ask) = 5.5` |
| `OpenTime` | 2024-02-29 02:00 | >= PreAQrange[1]=01:00 → OA='PostOA' |
| `cMP=lMP` | 3 | MRNumCheck(3,3)=3=cMR-id → activeMRMC=True |
| `currency` | "ethusd" | post-split of "a-ethusd" by AQlogic line 323 |
| Timestamp | 2024-02-29 09:00 | hour=9 → PostZone, timecheck=False |

---

## 5. Testing Report

```
21 passed in 0.29s
  TestRefactorSynthetic: 9 tests (refactor engine only, always run)
  TestMainCryptoSynthetic: 6 tests (main_crypto side, skip if not importable)
  TestParityB12: 6 tests (cross-side comparison, skip if not importable)
```

All 3 test classes ran without skips — main_crypto is importable.

**Full suite:**
- Layer 1 (standalone): 421/421 pass (400 existing + 21 new)
- Layer 2 (integrity): 47/47 rules pass
- Layer 4 (parity suite): 247/247 pass (0 regressions)

---

## 6. Bugs Found and Fixed

| ID | Root Cause | Fix Applied |
|----|------------|-------------|
| D-053 (workaround) | Harness passes empty orders → process_orders=None → gate blocks dispatch | Synthetic fixture injects pre-built AQ_data + process_orders directly |

---

## 7. Non-Obvious Discoveries

1. **`process_data` is module-level, not nested in `AQlogic`.** Callable directly from tests without threading or the full AQlogic setup.

2. **`GlobalDataSingleton._instances.clear()` required before `process_data()`.** The singleton caches `.AQglobal` and ignores `initial_data` on re-use. Without clearing, stale state from previous calls contaminates results.

3. **`currency` in `process_data` is post-split ("ethusd").** AQlogic line 323 does `currency = currency.split("-")[-1]` before passing to threads. AQfn receives "ethusd" which matches neither branch → returns None → AQNumCheck uses profitdata fallback. For fixture test, pass `AQnum=5.5` explicitly.

4. **`timecheck(hour=9) = False`.** The early-exit AC gate (line 1972: `timecheck and cCycle==None`) does NOT fire for our fixture. The full AQ dispatch runs.

5. **`MaxCapAQSingle` at Zone12 entry = 0 (not incremented).** Line 1421: `+= AQnum if AQnum>0 and Xpip!=None`. At Zone12 entry, Xpip=None (just set by SeacrhnlockIdMagCycle). The increment is inside Branch 3 (line 1469), not the pre-check.

---

## 8. Known Issues / Deferred Items

| Issue | Reason for Deferral |
|-------|---------------------|
| Layer 3 harness still vacuous | Harness (`refactor_runner.py`) passes empty orders — requires harness modification to inject real order data from snapshot |
| Blue-route parity test | Only pink-route scenario covered; blue-route fixture needed separately |
| Multi-candle parity with real data | Single-candle test only; multi-candle state accumulation not yet validated against real production data |

---

## 9. Next Phase Preview

**Phase B13: Extend harness to inject synthetic orders**

Options:
1. Modify `refactor_runner.py` to detect rows with `TPAction != []` and pass orders
2. Create a separate Layer 5 test suite that drives the engine with scripted multi-candle sequences based on real snapshot data
3. Scan `aeth_main_crypto.json` snapshot for rows where `AQ_data != None` and build per-row fixtures

**Phase B11: Fpfa logic (deferred)**
- `Zone3Check Branch 2` sub-cases (MRE2nMR with Fpfa variants)
- Requires D-053 unblocked for empirical validation — now possible with B12 approach

---

## 10. Checklist Verification

From `REFACTOR-CHECKLIST.md`:
- [x] B12-D053-unblock: synthetic fixture test, 21/21 GREEN, main_crypto importable confirmed
- [x] All 421 standalone tests pass
- [x] Layer 2 (47 integrity rules) pass
- [x] Layer 4 (247 parity tests) pass
- [x] 0 regressions
