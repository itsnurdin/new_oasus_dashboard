# F-011 — F-009 Pipeline Re-Run Improves 5-Col Parity to 63%

**Date:** 2026-06-11
**Status:** CONFIRMED
**Repo(s):** main_crypto pipeline
**Related:** F-009, F-008

## Claim

After re-running `run_a_to_b_may2025.py --pairs peth pbtc` with the F-009
`build_synthetic_aqlogic_ac_row()` fix, triple-key 5-column parity improves
by ~6 percentage points on both poly pairs.

## Evidence

```bash
python pipeline_runs/may_2025_A_to_B/run_a_to_b_may2025.py --pairs peth pbtc --silent
python main_crypto/tests/compare_5col_coldstart.py all --limit 300
```

| Pair | Before F-009 | After re-run | Delta |
|------|-------------:|-------------:|------:|
| peth | 57.3% | **63.7%** | +6.4% |
| pbtc | 57.1% | **62.7%** | +5.6% |

TpPdLnum field match on triple-aligned rows: 77.0% → **87.0%**.

AQlogicAC row verification (`2025-05-02 13:16:00`):
```
Before: MC_id=None  TpPdLnum=6a
After:  MC_id=0e508e73  TpPdLnum=None  _source=AQlogicAC
```

## Consequence

- F-009 fix is validated in production pipeline output.
- Remaining ~36% triple-aligned divergence is MR (66.5% match) from different
  track lifecycles at same triple key (F-010).
- Next target: 100% triple-key 5-col — chase MR/TpPdL lifecycle timing.

## Action Taken

- Pipeline CSV + JSON refreshed for peth (8358 rows) and pbtc (7664 rows).
- `test_5col_coldstart.py` threshold raised to ≥60% for peth/pbtc.
