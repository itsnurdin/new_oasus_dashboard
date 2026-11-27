# PHASE-B37 Session 96 Report — P1 Baseline Measurement

**Date:** 2026-06-11
**Phase:** B37 / P1
**Repo:** main_aqsingle (System B)
**Status:** SUCCESS

---

## Objective

Quantify cold-start AQSingleData parity baseline across all 6 pairs; categorize
root causes; rank top blockers; file findings.

## Delivered

1. **`baseline_analysis.py`** — P1 analysis engine:
   - `analyze_alignment_gap()` — classifies missing rows (no-time / action-diff)
   - `analyze_field_divergences()` — per-field + category breakdown
   - `build_baseline_report()` — full 6-pair JSON report + top-3 blockers
   - CLI: `python main_aqsingle/tests/baseline_analysis.py --limit 300`

2. **`compare_vs_reference.py --report`** — integrated P1 report flag

3. **`test_baseline_report.py`** — 12 TDD tests (all GREEN)

4. **Findings filed:** F-002, F-003, F-004, F-005

5. **Lessons:** L-173, L-174, L-175

6. **`PARITY-RESULTS-VS-REFERENCE.md`** — comprehensive baseline document

## Baseline Numbers (scope: 300 ref rows × 6 pairs, triple-key align)

| Pair | Align% | Parity% | Exact |
|------|-------:|--------:|------:|
| aeth | 3.0% | 0.0% | 0 |
| abtc | 0.3% | 0.0% | 0 |
| peth | 41.3% | 19.4% | 24 |
| pbtc | 42.0% | 0.0% | 0 |
| fxeth | 2.0% | 0.0% | 0 |
| fxbtc | 1.0% | 0.0% | 0 |

**Global:** 269/1800 aligned (14.9%), 24 exact (1.3%).

## Top-3 Blockers

| Rank | ID | Impact | Category |
|------|-----|-------:|----------|
| 1 | B1 | 1,407 rows | A-side timestamp gap (F-002) |
| 2 | B2 | 17 rows | Action-string mismatch (F-003) |
| 3 | B3 | 949 field-diffs | Zone/state init on aligned rows (F-004) |

## Key Discovery

**peth positive control (F-005):** 24 exact rows at `cCycle=None` prove B logic is
correct when A emits matching tracker rows. pbtc (126 aligned, 0 exact) shows zone
divergence once cycles activate.

## Test Gate

```
pytest main_aqsingle/tests/test_baseline_report.py -v     → 12 passed
pytest main_aqsingle/tests/test_parity_vs_reference.py -v   → 7 passed
pytest main_aqsingle/tests/ -q (excl. b28 collection err)  → 815 passed
```

## Next Session (P2)

1. Chase A-side alignment on aeth (B1 — 272 no-time rows)
2. TDD bisect pbtc first `ref=None → ours=Z1` divergence (B3)
3. Re-run baseline after A improvements
