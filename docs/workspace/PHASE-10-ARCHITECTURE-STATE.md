# Architecture State — Phase 10 (Session 17)

**Date:** 2026-04-17  
**Parity Score:** 96.1% (aeth)  
**Test Suite:** 237 pass / 10 fail / 247 total  
**Scope:** Complete current-state reference for the refactor_crypto parallel-run system.

---

## 1. Row Emission Data Flow (Current State — Phase 10)

The core pipeline that the parity harness exercises:

```
main_crypto/modules/cycles/__init__.py
  └── run_loop() → processes each OHLC candle
        ├── HLOC indicator calculations (MACD, Signal, PDH/PDL/MDH/MDL)
        ├── Cross detection (crossnum, cross string)
        ├── Cycle state machine (C1→C6 transitions)
        ├── MagneticRouteEngine → route + action
        ├── TrackerProcessor → tracker_rows[]
        │     └── Each tracker_row contains:
        │           ├── open, high, low, close (OHLC)
        │           ├── macd, signal, secondary_indicators
        │           ├── cross, crossnum (string label or None)
        │           ├── cyclenum, C1–C6 fields
        │           ├── route, action, MR
        │           ├── AQSingleData (dataTemp() initial state dict)
        │           └── MC_id (legacy ID format in main_crypto)
        └── AQlogic() gate — LINE 3842 ← PHASE 8 BOUNDARY
              └── AQ Single Story processing (OUT OF SCOPE for refactor_crypto)
```

**refactor_crypto parallel path:**

```
refactor_crypto/tests/harness/refactor_runner.py
  └── processes same OHLC candle slice
        ├── CycleEngine → same indicator/cross/cycle logic
        ├── MagneticRouteEngine → same route + action
        ├── TrackerProcessor → tracker_rows[]
        │     └── Each tracker_row now contains:
        │           ├── open, high, low, close (OHLC) ✓ MATCH
        │           ├── macd, signal, indicators ✓ MATCH
        │           ├── cross, crossnum ✓ MATCH (string labels)
        │           ├── cyclenum, C1–C6 ✓ MATCH
        │           ├── route, action, MR ✓ MATCH
        │           ├── AQSingleData ✓ MATCH (Phase 9 — AQSingleState.snapshot())
        │           └── MC_id ✗ MISMATCH (UUID vs legacy format — non-critical)
        └── AQlogic() NOT called — correct per Rule 0
```

---

## 2. crossnum Field Semantics (Critical — Phase 8 Change)

**Before Phase 8 (fallback rows only):**
- `crossnum` was numeric: `{0.1, 1, -0.1, -1}` encoded cross direction/order
- `cross` was a string: `"+1stC"`, `"-1stC"`, `"+2ndC"`, `"-2ndC"`

**After Phase 8 (tracker-driven rows dominate):**
- `crossnum` is a string label from TrackerProcessor: `"2xn2ndC"`, `"2xn1stC"`, `"n1stC"`, or `None`
- `cross` is set from the tracker row directly
- The numeric→string mapping `{-0.1: "+1stC", ...}` applies ONLY to legacy fallback rows

**Test assertions must use:**
```python
assert cn is None or isinstance(cn, str)
# NOT: assert cn in {0.1, 1, -0.1, -1}
```

---

## 3. AQSingleData Field (Phase 9)

**Location:** `refactor_crypto/aq/state/aq_single_state.py`  
**Class:** `AQSingleState`

Every emitted row now has `AQSingleData` set to the initial state dict from `dataTemp()`:

```python
aq_single_state = AQSingleState()  # once before loop
# per row:
t_row["AQSingleData"] = aq_single_state.snapshot()  # deep copy each time
```

**Key design:** `snapshot()` returns `copy.deepcopy(self._state)` — each row gets an independent dict. Shallow copy would cause all rows to share nested dicts (mutation bug).

**Boundary rule (Rule 0):** `AQSingleData` is the INITIAL STATE ONLY. The `AQlogic()` gate at line 3842 (excluded from refactor scope) is where AQ Single Story PROCESSING begins. refactor_crypto provides the initial state structure; downstream processing is out of scope.

---

## 4. Component Ownership Map (Phase 10 State)

| Component | File | Status | Phase |
|-----------|------|--------|-------|
| OHLC indicators | `core/engine/cycle_engine.py` | COMPLETE | Phase 2 |
| SR levels | `types_setup/managers/sr_manager.py` | COMPLETE | Phase 3 |
| Cross detection | `cycles/processors/cross_processor.py` | COMPLETE | Phase 5 |
| Sling/Twin patterns | `cycles/validators/sling_validator.py` | COMPLETE | Phase 5 |
| Capacity route | `core/engine/route_engine.py::CapacityRouteEngine` | COMPLETE | Phase 6 |
| Magnetic route | `core/engine/route_engine.py::MagneticRouteEngine` | PARTIAL (missing rare branches) | Phase 6-8 |
| `_2xn2ndc_branch()` | `core/engine/route_engine.py` | COMPLETE | Phase 8 |
| `_3xn1stc_branch()` | `core/engine/route_engine.py` | COMPLETE | Phase 8 |
| `_4xn2ndc_branch()` | `core/engine/route_engine.py` | COMPLETE | Phase 8 |
| `_5xn1stc_branch()` | `core/engine/route_engine.py` | COMPLETE | Phase 8 |
| RowBuilder | `core/engine/cycle_engine.py::RowBuilder` | COMPLETE | Phase 7 |
| TrackerProcessor | `cycles/processors/tracker_processor.py` | COMPLETE | Phase 7-8 |
| AQSingleState | `aq/state/aq_single_state.py` | COMPLETE | Phase 9 |
| AQ Single Story | `aq/engines/single_engine.py` | STUB (out of scope) | Post-Phase 8 |
| AQ Collection | `aq/engines/collection_engine.py` | STUB (out of scope) | Post-Phase 8 |

---

## 5. Parity Score History

| Session | Phase | Aeth Parity | Key Achievement |
|---------|-------|-------------|-----------------|
| 1-3 | 0-1 | 39.3% | Harness + stubs fixed |
| 4-6 | 2-3 | ~65% | Indicators + SR levels |
| 7-9 | 4-5 | ~75% | Cycle state + cross detection |
| 10-11 | 6-7 | ~85% | Routes + row emission infra |
| 14-15 | 8 | 92.2% | MISC_MAGROUTE branches |
| 16 | 9 | **96.1%** | AQSingleData initial state |
| 17 | 10 | **96.1%** | Test correctness (no logic change) |

**Remaining gap to 100%:** MC_id format (UUID vs legacy format) — 10/10 rows affected, classified as infrastructure-level, non-critical for business logic parity.

---

## 6. Test Suite Breakdown (Phase 10)

| Test Class | Count | Status | Coverage Area |
|-----------|-------|--------|---------------|
| TestMainCryptoPipeline | 12 | 2 pass / 10 fail | Pipeline execution for 6 pairs (non-aeth runner issue) |
| TestRefactorCapabilities | 12 | 12 pass | Import and initialization |
| TestIndicatorParity | 6 | 6 pass | MACD, Signal, EMA |
| TestSecondaryIndicatorParity | 24 | 24 pass | PDH/PDL/MDH/MDL |
| TestSRParity | 25 | 25 pass | SR manager levels |
| TestCycleParity | 22+7 skip | 22 pass | Cycle state machine |
| TestStatusMachine | 28+ | all pass | Cross/route/status |
| TestPhase0GapReport | 6 | 6 pass (info) | Parity score measurement |
| Other | remaining | all pass | Validators, misc |
| **TOTAL** | **247** | **237 pass / 10 fail** | |

---

## 7. Known Remaining Issues

| Issue | Rows Affected | Severity | Plan |
|-------|--------------|---------|------|
| MC_id format (UUID vs legacy) | 10/10 | Low (non-critical) | Investigate in Phase 11 |
| Non-aeth pair runners fail | 5 pairs | Medium | Investigate in Phase 11 |

---

## 8. Refactoring Boundary — AQlogic() Gate

```
main_crypto/__init__.py line 3842:
  misc.aqsingle.AQlogic(...)
          ▲
          │ ← REFACTOR_CRYPTO SCOPE ENDS HERE
          │
  refactor_crypto provides:
    - All data UP TO this gate
    - Including: OHLC, indicators, cross, cycle, route, action, AQSingleData (initial state)
  
  AQ Single Story logic (VA0/VA1/VA2, Xpip, AC/AO):
    - Handled downstream by AQlogic()
    - OUT OF SCOPE for refactor_crypto parallel run
    - Will be ported separately in Phase 7-8 of AQ Single Story refactor
```

This boundary is enforced by Rule 0 in CLAUDE.md and is the foundational design constraint for the entire Phase 0-10 work.
