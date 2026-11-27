# F-003 — Action-String Vocabulary Blocks Triple-Key Alignment (B2)

**Date:** 2026-06-11
**Status:** CONFIRMED
**Repo(s):** main_crypto (System A), main_aqsingle (harness)
**Related:** L-174, F-002

## Claim

When reference and pipeline share the same `(time, crossnum)` but differ in `action`
text, triple-key alignment fails. Across 6 pairs × 300 ref rows, **17 rows** are blocked
solely by action-string mismatch (not timestamp absence).

## Evidence

```bash
python main_aqsingle/tests/baseline_analysis.py --limit 300
# B2 impact=17 rows
```

Representative samples from alignment gap analysis:

| Pair | Time | crossnum | Reference action | Pipeline action |
|------|------|----------|------------------|-----------------|
| aeth | 2025-05-01 08:37:00 | 4xn1stC | `wait RMS` | `MagBuy` |
| pbtc | 2025-05-03 06:35:00 | -2ndC | `RMS,to F02RMS` | `FS` |
| pbtc | 2025-05-03 06:39:00 | -1stC | `ResetInvalid,DoubleHIT,TPRMS` | `ResetInvalid,waitRMS,TPFS` |
| peth | 2025-05-04 12:14:00 | 2xn2ndC | `nothing` | `RMS` |
| peth | 2025-05-04 12:25:00 | 2xn1stC | `MagBuy` | `to F03` |

Relaxing to `(time, crossnum)` alignment adds only 8 extra rows across all pairs
(vs triple-key) — action mismatch is a minor blocker compared to B1 (F-002).

## Consequence

- Triple-key alignment `(time, crossnum, action)` is correct methodology but
  sensitive to A-side action-string vocabulary (Site B closes, PrepCap labels, etc.).
- Fixing action strings is an **A-side tracker emission** issue, not B-side AQ logic.
- Harness should report `action_differs_same_time_crossnum` separately from
  `missing_no_timestamp` to avoid misattributing root cause.

## Action Taken

- Classified as blocker B2 in `baseline_analysis.py`.
- `analyze_alignment_gap()` returns `action_mismatch_samples` for debugging.
- No harness relaxation — triple-key remains canonical per master prompt.
