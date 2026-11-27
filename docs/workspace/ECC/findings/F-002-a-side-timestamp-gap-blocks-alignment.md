# F-002 — A-Side Timestamp Gap Blocks Row Alignment (B1)

**Date:** 2026-06-11
**Status:** CONFIRMED
**Repo(s):** main_crypto (System A), main_aqsingle (System B harness)
**Related:** L-155, L-173, F-001

## Claim

In cold-start comparison (300 reference rows × 6 pairs), **93.5%** of unaligned reference
rows (1407/1503 missing) have **no pipeline row at the reference timestamp at all** —
the primary parity blocker is System A emitting tracker rows at different candles than
`reference_main_crypto`, not AQSingleEngine logic.

## Evidence

```bash
cd /Users/nurdin/Documents/SERVER_OASUS/oasus_dev
python main_aqsingle/tests/baseline_analysis.py --limit 300
```

Output (Session 96, 2026-06-11):

```
  PAIR SUMMARY
  Pair     Align%   Parity%   NoTime   ActDiff   Exact
  aeth       3.0%      0.0%      272         1       0
  abtc       0.3%      0.0%      293         2       0
  peth      41.3%     19.4%      132         8      24
  pbtc      42.0%      0.0%      141         5       0
  fxeth      2.0%      0.0%      284         0       0
  fxbtc      1.0%      0.0%      285         1       0

  #1 B1 A-side timestamp gap [alignment]
      impact=1407 rows
```

Additional: first-row timestamp offsets confirm different emission windows:

| Pair | Reference first row | Pipeline first row |
|------|--------------------|--------------------|
| aeth | 2025-05-01 03:39:00 | 2025-05-01 00:38:00 |
| abtc | 2025-04-30 13:25:00 | 2025-05-01 00:25:00 |
| peth | 2025-05-02 11:34:00 | 2025-05-02 05:08:00 |

Relaxing alignment to `(time, crossnum)` or `(time,)` does not recover row parity
for aeth/abtc/fxeth/fxbtc (0% exact even with 28 aligned time-only rows on aeth).

## Consequence

- System B parity work is **capped by System A row emission timing** until A emits rows
  at the same timestamps as reference on May 2025 cold-start data.
- Chasing B-side field fixes (cCycle, GTAtype) on unaligned rows is meaningless.
- P2 work must prioritize either: (a) A-side track-creation timing fixes, or
  (b) relaxed alignment with explicit scope statement (not triple-key 100%).

## Action Taken

- Filed as blocker B1 in P1 baseline report.
- `baseline_analysis.py` classifies `missing_no_timestamp` per pair.
- P2 deferred until A-side alignment improves or scope explicitly widened.
