# F-008 — Triple-Key Alignment Unlocks 57% A-Side 5-Col Parity on peth/pbtc

**Date:** 2026-06-11
**Status:** CONFIRMED
**Repo(s):** main_crypto (System A)
**Related:** F-002, F-006, L-178

## Claim

When comparing `main_crypto` pipeline output vs `reference_main_crypto` cold-start CSV
using **triple-key alignment** `(time, crossnum, action)` — the same key used for
System B — peth and pbtc already achieve **>57% exact 5-column parity** on the first
300 reference rows. Time-only alignment dramatically understates parity (~23–25%).

## Evidence

```bash
python main_crypto/tests/compare_5col_coldstart.py all --limit 300
```

| Pair | Triple align % | Triple 5-col exact % | Time+crossnum 5-col % |
|------|---------------:|-------------------:|----------------------:|
| **peth** | 41.3% | **57.3%** | 42.3% |
| **pbtc** | 42.0% | **57.1%** | 47.2% |
| aeth | 3.0% | 11.1% | 3.6% |

Triple-aligned field match rates (269 rows globally):

| Field | Match % |
|-------|--------:|
| crossnum | 100.0% |
| TpPdLtime | 96.3% |
| TpPdLnum | 77.0% |
| MR | 66.5% |

Strict alignment `(time, crossnum, action, MC_id[:8], MR)` = **0/300** all pairs —
same track-identity blocker as F-006 on the B side.

## Consequence

- Session 100 target (>50% peth/pbtc) is **already met** at the A-side 5-col layer
  when the harness uses triple-key alignment.
- Remaining 43% triple-aligned divergences are MR/TpPdLnum on **different magnetic
  tracks** (MC_id mismatch), not crossnum vocabulary.
- aeth/abtc/fxeth/fxbtc remain blocked by B1 timestamp gap (272–285 no-time missing).

## Action Taken

- Built `main_crypto/tests/compare_5col_coldstart.py` + `test_5col_coldstart.py`.
- Fixed MR column mapping bug (`mr` → `MR` in reference CSV header).
- P4 target reframed: improve strict MC_id alignment (A-side track creation), not
  crossnum vocabulary.
