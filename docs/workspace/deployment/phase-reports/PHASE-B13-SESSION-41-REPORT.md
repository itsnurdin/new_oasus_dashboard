# Phase B13 — Shim Fix + Multi-Scenario Direct Parity Tests
> **Date:** 2026-04-25
> **Session:** 41
> **Phase Status:** COMPLETE
> **Author:** Claude Code + nurdinhijra

---

## 1. Executive Summary

Session 41 completed two deliverables: (1) replaced the stale 102-line scaffold stub in `refactor_crypto/aq/engines/aq_single_engine.py` with a 1-line re-export shim pointing to the full `refactor_aqsingle` implementation, and (2) added 52 direct parity tests covering three previously untested scenarios — AC trigger, VA0 voidVA0 initialization, and multi-candle Z0→Z1 blue vGVA transition. All main_crypto parity tests passed, confirming behavioral equivalence across all three scenarios.

| Metric | Before | After |
|--------|--------|-------|
| Standalone tests passing | 421 | **473** (+52) |
| Layer 2 integrity rules | 47 OK | 47 OK |
| Layer 3 field parity (all 6 pairs) | 100% (vacuous) | 100% (vacuous) |
| Layer 4 parity suite | 247 passed | 247 passed |
| Direct parity scenarios | 1 (pink VA1) | **4** (+ AC, VA0, Z0→Z1 blue) |
| refactor_crypto shim | 102-line scaffold | **1-line re-export** |

---

## 2. Objectives

- [x] Fix `refactor_crypto/aq/engines/aq_single_engine.py` stub to use the full implementation
- [x] Build direct parity tests for AC trigger scenario (B6 gate)
- [x] Build direct parity tests for VA0 voidVA0 initialization (Zone02Check)
- [x] Build direct parity tests for multi-candle Z0→Z1 (blue vGVA, Zone12Check Branch 5)
- [x] Confirm all 4 validation layers pass with no regression

---

## 3. Files Changed

| File | Type of Change | Lines Changed | Notes |
|------|---------------|---------------|-------|
| `refactor_crypto/aq/engines/aq_single_engine.py` | REPLACED | -102 → +16 | 102-line scaffold → 1-line shim + docstring |
| `refactor_aqsingle/tests/test_parity_b13_scenarios.py` | ADDED | +346 | 52 tests, 3 scenarios, 9 test classes |
| `refactor_aqsingle/docs/ECC/PROGRESS.md` | UPDATED | +50 | Session 41 entry + Current State |
| `refactor_aqsingle/docs/ECC/REFACTOR-CHECKLIST.md` | UPDATED | +20 | B13-shim + B13-tests items added |
| `refactor_aqsingle/docs/ECC/LESSONS-LEARNED.md` | UPDATED | +45 | L-099, L-100, L-101 appended |

---

## 4. Logic Refactored — Before vs After

### 4.1 refactor_crypto AQSingleEngine Stub → Shim

**Before (refactor_crypto — 102-line scaffold returning snapshot unchanged):**
```python
# FILE: refactor_crypto/aq/engines/aq_single_engine.py
class AQSingleEngine:
    def __init__(self, pair: str) -> None:
        self.pair: str = pair
        self._state: dict[str, Any] = AQSingleState.data_temp()

    def process(self, row, dataindex, xlabels, time_config):
        _ = (row, dataindex, xlabels, time_config)
        return self.snapshot()  # Scaffold: no B4-B10 logic

    def snapshot(self):
        return copy.deepcopy(self._state)
```

**After (refactor_crypto — 1-line re-export shim):**
```python
# FILE: refactor_crypto/aq/engines/aq_single_engine.py
from refactor_aqsingle.aq.engines.aq_single_engine import AQSingleEngine  # noqa: F401

__all__ = ["AQSingleEngine"]
```

**Behavioral equivalence:** The parity harness calls `process(row, dataindex, xlabels, time_config=None)` with no `process_orders`. The full engine handles this via `process_orders is None` → AO path → `orders=[]` (falsy) → returns `snapshot()` unchanged. Identical to the old scaffold.

### 4.2 B13 Test Scenarios — Expected vs Observed

**Scenario A — AC Trigger (B6 gate)**
```
Input:  cCycle=None, timestamp=12:00 (hour in 11-17), process_orders≠None
Gate:   ACProcessor.should_ac → True (all 3 conditions met)
Output: snapshot returned early; no B4 block runs
Expect: cCycle=None, GTAtype=None, DomainName=None, Xpip=0 (unchanged)
Result: ✓ MATCH (both refactor and main_crypto)
```

**Scenario B — VA0 voidVA0 (Zone02Check)**
```
Input:  cCycle=None, PreZone 20:00, aq_num=10.0, process_orders/aq_data wired
Step 2: cCycle=None → skip PreTotal accumulation
Step 3: init_ccycle(None, PreZone) → cCycle='Z0'; set_route_type('Z0') → blue;
        lock_ids(Z0, flag='New') → cMR-id=3, cMC-id='MAG-SA-1', Xpip=None
Step 4: check_zone02: vgva_flag(Z0, aq_num=10.0) = False (9≤10<20)
        → vGVAFlag=False, Xpip=None, VA0num=None
        → GTAtype='voidVA0', DomainName='Xpip-VA0SP'
Step 5: cCycle='Z0'≠None, DomainName≠None, aq_pre=10.0>0, PreTotal==0
        → PreTotal+=10.0=10.0
Expect: cCycle='Z0', GTAtype='voidVA0', DomainName='Xpip-VA0SP', Xpip=None, PreTotal=10.0
Result: ✓ MATCH (both refactor and main_crypto)
```

**Scenario C — Z0→Z1 Blue vGVA (2-candle)**
```
Candle 1: same as Scenario B → state: cCycle='Z0', Xpip=None, PreTotal=10.0
Candle 2: PostZone 09:00, aq_num=5.5
  Step 2: cCycle='Z0', DomainName='Xpip-VA0SP' → PostTotal+=5.5
  Step 3: init_ccycle('Z0' in GVA_ZONE, PostZone, Xpip=None) → cCycle='Z1'
          set_route_type: PreTotal=10.0>0 → route.type='blue', VAnum=1
          lock_ids(Z1) → Xpip=None, FrA=None, vGVAFlag=None
  Step 4: check_zone12 Branch 5 (blue, VA2Flag=False, Xpip=None):
          vgva_flag(Z1, blue, pre_total=10.0, aq_num=5.5):
            10.0+5.5=15.5≥9.5 AND 5.5≥5.5 → True
          vGVAFlag=True, Xpip=5.5, VA1num=5.5
          GTAtype='Xpip-blue-vGVA', DomainName='FSP'
          route.Xpip2FraTime.start='2024-02-29 09:00:00'
          MaxCapAQSingle+=5.5=5.5
Expect: cCycle='Z1', GTAtype='Xpip-blue-vGVA', DomainName='FSP', Xpip=5.5, VA1num=5.5
Result: ✓ MATCH (both refactor and main_crypto)
```

---

## 5. Testing Report

### Full Test Counts

| Suite | Before | After | Delta |
|-------|--------|-------|-------|
| `refactor_aqsingle/tests/` | 421 | **473** | +52 |
| `refactor_crypto/tests/test_parallel_parity.py` | 247 | **247** | 0 |
| integrity_check.py (Layer 2) | 47 OK | **47 OK** | 0 |
| compare_output.py all (Layer 3) | 100% × 6 | **100% × 6** | 0 |

### New Tests Added

| File | Class | Tests | What |
|------|-------|-------|------|
| `test_parity_b13_scenarios.py` | `TestRefactorAC` | 5 | AC trigger: refactor side |
| | `TestMainCryptoAC` | 3 | AC trigger: main_crypto side |
| | `TestParityAC` | 3 | AC trigger: cross parity |
| | `TestRefactorVA0` | 11 | VA0 voidVA0: refactor side |
| | `TestMainCryptoVA0` | 4 | VA0 voidVA0: main_crypto side |
| | `TestParityVA0` | 5 | VA0 voidVA0: cross parity |
| | `TestRefactorZ01` | 10 | Z0→Z1 blue vGVA: refactor side |
| | `TestMainCryptoZ01` | 5 | Z0→Z1 blue vGVA: main_crypto side |
| | `TestParityZ01` | 6 | Z0→Z1 blue vGVA: cross parity |

---

## 6. Bugs Found and Fixed

| Bug ID | Root Cause | Fix Applied |
|--------|-----------|-------------|
| B13-01 | `refactor_crypto/aq/engines/aq_single_engine.py` was a 102-line scaffold that never exercised real B4-B10 logic; harness used stale stub | Replaced with 1-line re-export shim pointing to `refactor_aqsingle` full implementation |

---

## 7. Non-Obvious Discoveries

1. **L-099 — Shim approach is safe:** The full engine's `process(process_orders=None)` is exactly equivalent to the old stub because the AO path with empty `tmp_orders` immediately returns `snapshot()`. Both `AQSingleState.data_temp()` copies are byte-identical.

2. **L-100 — vgva_flag(Z0, 10.0) → False, not True:** `5 <= aq_num < 9` → True (Xpip-VA0); `9 <= aq_num < 20` → False (voidVA0). `aq_num=10.0` hits the False branch. voidVA0 still sets DomainName and accumulates PreTotal via Step 5.

3. **L-101 — Z0→Z1 requires Xpip=None, not Xpip=0:** `dataTemp()` sets `Xpip=0`. Branch 3 of `init_ccycle` fires only when `Xpip is None` (set by `lock_ids` on a prior candle). Fresh engine with Xpip=0 would NOT trigger the Z0→Z1 transition.

4. **Multi-candle route type derivation:** After voidVA0, `PreTotal=10.0 > 0`. When Z0→Z1 fires on the next candle, `set_route_type` selects **blue** (PreTotal>0 branch), not pink. This is the path to `Xpip-blue-vGVA` rather than `Xpip-pink-normal` (B12 scenario).

---

## 8. Known Issues / Deferred Items

| Item | Reason for Deferral |
|------|---------------------|
| D-053 — harness still passes empty orders | Requires harness modification (B14); out of scope for B13 |
| Acceptance Criteria (all 9 items) | Require 200-candle window with real order-bearing data; deferred to B14 |
| Xpip-VA0 path (vgva_flag=True) | aq_num=5.5 in Z0 zone tests this; B14 will add |

---

## 9. Next Phase Preview

**B14 — Harness enhancement to pass real order-bearing data:**
- Modify `refactor_runner.py` to extract `AQ_data` and `process_orders` from `Transferdata_tablereal` rows
- Re-run Layer 3 on 200-candle windows → expect parity drop revealing divergences
- Fix divergences → iterate until Layer 3 ≥ 99% on all 6 pairs
- At that point, Acceptance Criteria can be formally evaluated

---

## 10. Checklist Verification

From `REFACTOR-CHECKLIST.md`:

- [x] `B13-shim` — refactor_crypto stub replaced with 1-line re-export shim
- [x] `B13-tests` — 52 new direct parity tests across 3 scenarios, all GREEN
- [x] All 4 validation layers passing (473 + 47 + 100% + 247)
- [x] PROGRESS.md updated with Session 41 entry and Current State
- [x] LESSONS-LEARNED.md updated with L-099, L-100, L-101
