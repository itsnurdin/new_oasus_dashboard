# PHASE-B37-SESSION-99-REPORT — A-Side Cold-Start 5-Col Harness

**Date:** 2026-06-11
**Repo:** main_crypto + pipeline runner
**Phase:** A-side B1 investigation
**Result:** SUCCESS — 57% parity discovered; AQlogicAC fix landed

---

## Deliverables

| # | Item | Status |
|---|------|--------|
| 1 | `compare_5col_coldstart.py` — triple-key 5-col harness | DONE |
| 2 | `test_5col_coldstart.py` — 12 TDD tests | DONE |
| 3 | `aqlogic_ac_row.py` + `test_aqlogic_ac_row.py` — F-009 fix | DONE |
| 4 | F-008, F-009 findings filed | DONE |
| 5 | MR column mapping bug fixed | DONE |

---

## Key Discovery (F-008)

Triple-key alignment `(time, crossnum, action)` reveals **57% 5-col parity**
on peth/pbtc — not the 23% seen with time+crossnum-only matching.

| Pair | Triple align | 5-col exact |
|------|------------:|------------:|
| peth | 41.3% | **57.3%** |
| pbtc | 42.0% | **57.1%** |

Per-field on triple-aligned rows: crossnum 100%, TpPdLtime 96.3%, TpPdLnum 77%,
MR 66.5%. Strict MC_id+MR align = 0% (track identity blocker).

---

## F-009 Fix

`build_synthetic_aqlogic_ac_row()`:
- `MC_id` from `last_real` (was None)
- `TpPdLnum` always None on state-only rows (was copied from last real)

Pending: pipeline re-run to refresh CSV outputs.

---

## Test Gate

```bash
pytest main_crypto/tests/test_5col_coldstart.py -v    # 12 passed
pytest main_crypto/tests/test_aqlogic_ac_row.py -v    # 3 passed
python main_crypto/tests/compare_5col_coldstart.py all --limit 300
```
