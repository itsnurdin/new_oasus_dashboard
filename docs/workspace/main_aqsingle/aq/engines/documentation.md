# aq/engines — AQSingleEngine

**Source:** `main_aqsingle/aq/engines/aq_single_engine.py`
**Spec:** `reference_main_crypto/modules/cycles/misc/aqsingle.py` (line citations in docstrings)

## Responsibility

Single entry point for System B processing. Per tracker row:
1. AC gate check (fires BEFORE zone computation — `cCycle=None` inside 11–17h window with
   non-None process_orders is CORRECT behavior, see D-053)
2. Dispatch to processors (VA → Zone → Xpip → AC → AO)
3. `process()` returns `copy.deepcopy(self._state)` — a snapshot, never a live reference

## Key Facts

- State = `AQSingleState.data_temp()` verbatim port; NO `TpPdLnum` field (L-168)
- Engine is standalone: never imports from `main_crypto/aq/`
- 4xn2ndC (MCEND) resets TpPdL state in adjacent AQlogicAC rows (L-167)
