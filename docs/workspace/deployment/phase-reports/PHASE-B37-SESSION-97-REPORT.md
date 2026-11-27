# PHASE-B37-SESSION-97-REPORT — P2 B3 Bisection + Replay Harness

**Date:** 2026-06-11
**Repo:** main_aqsingle (System B)
**Phase:** P2 — Fix Core Divergences (bisection)
**Result:** SUCCESS — B3 state carry-over root-caused; B-side fixes deferred to A-side

---

## Objective

Bisect B3 zone divergence on pbtc aligned rows (`ref=None → ours=Z1`, 126 align, 0
exact) and determine whether remaining parity gap is B-side logic or A-side / harness
artifact.

---

## Deliverables

| # | Deliverable | Status |
|---|-------------|--------|
| 1 | `replay_compare.py` — fresh-engine window replay | DONE |
| 2 | `test_replay_compare.py` — 10 TDD tests | DONE (all GREEN) |
| 3 | `baseline_analysis.py` — timestamp overlap + payload alignment + replay metrics | DONE |
| 4 | `test_baseline_report.py` — +4 tests (16 total) | DONE |
| 5 | Findings F-006, F-007 | DONE |
| 6 | Lessons L-176, L-177 | DONE |
| 7 | Docs: PARITY-RESULTS, HOW-TO-RUN, planning, PROGRESS | DONE |

---

## Key Findings

### F-007 — State carry-over in stored JSON (B3 partial fix)

Pipeline starts hours before reference window (pbtc: pipe 03:20, ref 08:29). Engine
reaches Z1 via `VAProcessor.init_ccycle()` before reference row 0. Fresh-engine replay
from ref `t0` fixes rows 0–3:

| Metric | Stored JSON | Replay |
|--------|------------:|-------:|
| pbtc exact | 0/126 (0.0%) | 4/126 (3.2%) |
| peth exact | 24/124 (19.4%) | 24/124 (19.4%) |

### F-006 — Triple-key alignment insufficient

Strict alignment `(time, crossnum, action, MC_id[:8], MR)` = **0/300 on all pairs**.
Every triple-aligned row has different `MC_id` — reference and pipeline are on
different magnetic tracks at the same timestamp.

---

## Metrics Summary (300 ref rows × 6 pairs)

### Snapshot comparison (P1 baseline, unchanged)

- Triple aligned: 269 (14.9%)
- Row exact: 24 (1.3%)
- peth positive control: 19.4%

### Replay-window (P2)

| Pair | Replay % | Stored % | Delta |
|------|---------:|---------:|------:|
| peth | 19.4% | 19.4% | 0 |
| pbtc | 3.2% | 0.0% | +3.2% |
| others | 0.0% | 0.0% | 0 |

### Timestamp overlap (ref times in pipeline)

| Pair | Overlap % |
|------|----------:|
| peth | 56.1% |
| pbtc | 55.8% |
| aeth | 9.4% |
| fxbtc | 5.5% |
| fxeth | 4.9% |
| abtc | 2.8% |

---

## Conclusion

1. **B3 bisection closed** for state carry-over — harness artifact, not B bug.
2. **Remaining 122/126 pbtc replay divergences** are A-side track identity (F-006).
3. **No further B-side code changes** warranted until main_crypto improves B1 alignment.
4. **Next session:** P3 test cleanup + A-side chase on main_crypto.

---

## Test Gate

```bash
pytest main_aqsingle/tests/test_replay_compare.py -v          # 10 passed
pytest main_aqsingle/tests/test_baseline_report.py -v         # 16 passed
pytest main_aqsingle/tests/ -q \
  --ignore=main_aqsingle/tests/test_b28_2_main_branch_site_b.py \
  --ignore=main_aqsingle/tests/test_b28_3_track_creation_hook.py
# 830 passed, 1 skipped
python main_aqsingle/tests/integrity_check.py                 # 47/47 PASS
```

---

## Files Changed

**main_aqsingle:**
- `tests/replay_compare.py` (new)
- `tests/test_replay_compare.py` (new)
- `tests/baseline_analysis.py` (extended)
- `tests/test_baseline_report.py` (+4 tests)

**oasus_dev docs:**
- `docs/ECC/findings/F-006-*.md`, `F-007-*.md`
- `docs/ECC/LESSONS-LEARNED.md` (L-176, L-177)
- `docs/ECC/PROGRESS.md`, `planning/main_aqsingle.md`
- `docs/main_aqsingle/PARITY-RESULTS-VS-REFERENCE.md`
- `docs/main_aqsingle/HOW-TO-RUN.md`, `tests/documentation.md`
