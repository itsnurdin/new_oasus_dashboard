# F-005 — peth Positive Control Proves B Logic Correct in Pre-Zone State

**Date:** 2026-06-11
**Status:** CONFIRMED
**Repo(s):** main_aqsingle (System B)
**Related:** F-002, F-004, L-175

## Claim

`peth` achieves **19.4% row-exact parity** (24/124 aligned rows) on cold-start
comparison — all exact rows have `cCycle=None`. This proves `AQSingleEngine` produces
reference-identical `AQSingleData` when System A emits matching tracker rows before
zone transitions activate.

## Evidence

```bash
python main_aqsingle/tests/compare_vs_reference.py peth --limit 300
# Row parity: 19.4% (24/124 exact rows)

python -m pytest main_aqsingle/tests/test_baseline_report.py::test_peth_has_exact_matches_in_baseline -v
# PASSED
```

Exact-match row sample (all `cCycle=None`):

```
row=0  time=2025-05-02 11:34:00  action='n2ndC :+2ndC & n1stC: left route'
row=1  time=2025-05-02 12:22:00  crossnum='2xn2ndC'  action='RMS'
row=2  time=2025-05-02 13:16:00  crossnum='2xn1stC'  action='TPRMS,Magbuy'
...
(24 total, all cCycle=None)
```

pbtc contrast: 126 aligned rows, **0 exact** — zones fire immediately on aligned subset.

## Consequence

- B-side refactor is **not fundamentally broken** — parity failure is dominated by
  A-side alignment (F-002) and post-zone state divergence (F-004).
- Regression tests for B logic should use peth-style pre-zone rows as fixtures.
- 100% parity requires A alignment first; B-only fixes cannot close the gap alone.

## Action Taken

- Documented as positive control in `PARITY-RESULTS-VS-REFERENCE.md`.
- `test_peth_has_exact_matches_in_baseline` locks this invariant in CI.
- P2 bisection starts from first peth row where `cCycle` diverges (row > 29).
