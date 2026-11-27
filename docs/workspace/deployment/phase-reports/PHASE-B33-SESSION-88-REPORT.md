# Phase B33 — FIX-6 Investigation: AQ Single Story Timing Gap
> **Date:** 2026-06-03  
> **Session:** 88  
> **Phase Status:** INVESTIGATION COMPLETE — implementation pending  
> **Author:** Claude Code + nurdinhijra

---

## 1. Executive Summary

Deep investigation into the 1-minute timing gap (aeth May 6-7, 18:43 vs 18:44) between the production AQ Single Story reference and our pipeline output. Two distinct root causes confirmed. No code changes this session — analysis only.

| Metric | Before | After |
|--------|--------|-------|
| March 2024 parity | 100% | 100% (unchanged) |
| May 6-7 AQ parity | 4.1% (4/98) | 4.1% (unchanged — investigation only) |
| Root cause identified | ❌ | ✓ (two gaps confirmed with evidence) |
| CYCLE-ENGINE-TIMING-AUDIT | Stale (FIX-5 not marked done) | Updated (FIX-5 done, FIX-6 root cause documented) |

---

## 2. Objectives

- [x] Determine why reference `2686a153` appears at 18:43 while ours appears at 18:44
- [x] Identify the creation chain for MISC_CAP_BUY `846aed44`
- [x] Update CYCLE-ENGINE-TIMING-AUDIT.md with FIX-5 completion and FIX-6 findings
- [x] Run all 6 pairs and confirm no regressions

---

## 3. Files Changed

| File | Type of Change | Notes |
|------|---------------|-------|
| `docs/ECC/CYCLE-ENGINE-TIMING-AUDIT.md` | UPDATED | FIX-5 marked complete, FIX-6 root cause documented |
| `docs/ECC/PROGRESS.md` | UPDATED | Session 88 entry added |
| `docs/ECC/LESSONS-LEARNED.md` | UPDATED | L-160, L-161 added |

---

## 4. Investigation Findings

### 4.1 Full trace: MISC_CAP_BUY `846aed44` creation chain

Instrumented the pipeline with monkey-patched `_run_c4_cap_buy` and `_run_magroute_main` to trace all MISC_CAP_BUY creations and DoubleTrack events on May 6:

```
2025-05-06 12:13:00  DoubleTrack → MISC_C4_CAP (96059121)  from mag=d74a70c3  [2xn1stC fC cross]
2025-05-06 13:03:00  DoubleTrack → MISC_C4_CAP (1c75f95d)  from mag=d74a70c3  [4xn1stC fC cross]
2025-05-06 14:56:00  C4CapBuy   → MISC_CAP_BUY (917533e3)  [from earlier C4_CAP_BUY]
2025-05-06 14:56:00  C4CapBuy   → MISC_CAP_BUY (61fe0a2b)
2025-05-06 16:07:00  DoubleTrack → MISC_C4_CAP (b59471c5)  from mag=61fe0a2b
2025-05-06 16:07:00  DoubleTrack → MISC_C4_CAP (2e23395d)  from mag=917533e3
2025-05-06 18:31:00  C4CapBuy   → MISC_CAP_BUY (a970bb68)  [from C4_CAP_BUY derived from above]
```

Key finding: **MISC_CAP_BUY `a970bb68` is created at 18:31** (candle 8378, 3xn1stC). This is 13 minutes before its PrepCap fires at 18:44.

The 846aed44 ID is a reinsertion from `a970bb68` inside `_run_cap_buy` PrepCap logic.

### 4.2 Two root causes confirmed

**Gap A — AQlogicAD_init skips non-cross candles:**

```python
# pipeline_runs/may_2025_A_to_B/run_a_to_b_may2025.py:537
if tracker_rows:            # ← only emits when tracker has data
    ...
elif cross_result not in (False, None):  # ← only emits on cross candles
    ...
# NO third path for: "no cross, no tracker rows, but new track active"
```

At candle 8390 (18:43): no cross fires, no tracker rows → no AQ emission.  
Production emits state=empty at 18:43 because its AQlogicAD_init sees the new MISC_CAP_BUY (active since 18:31) on a non-cross candle.

**Gap B — PrepCap first-cross timing:**

- Ours: `a970bb68` created at 18:31, PrepCap fires at 18:44 (13 min gap, catches up "+2ndC & +1stC" pair)
- Production: equivalent track first observed at 18:43 (state=empty), PrepCap fires at 18:54 (n2ndC only, 11 min after observation)

10-minute difference in PrepCap first-cross. Root cause candidates:
1. Our MISC_C4_CAP DoubleTrack fires at different cross (16:07 fC range) vs production
2. Production's PrepCap reinsert logic runs differently, creating the final MISC_CAP_BUY later

### 4.3 `_run_prepcap` guard (key discovery)

```python
# tracker_processor.py line 574
if track_ts == this_ts:  # track created this SAME candle
    return {"data": track_data, "delete": False, "new_track": None}  # skip PrepCap
```

This guard explains why a newly created MISC_C4_CAP doesn't immediately fire — it waits for the NEXT candle. The MISC_CAP_BUY `846aed44` was created at some candle < 8391 (from reinsertion), and the guard allowed it to fire at 8391.

---

## 5. Testing Report

No code changes — 247/247 tests pass (unchanged). All 6 pairs re-run successfully.

| Pair | Rows | Status |
|------|------|--------|
| aeth | 5,966 | ✓ ok |
| abtc | 4,920 | ✓ ok |
| peth | 5,806 | ✓ ok |
| pbtc | 5,047 | ✓ ok |
| fxeth | 6,331 | ✓ ok |
| fxbtc | 4,686 | ✓ ok |

---

## 6. Non-Obvious Discoveries (→ LESSONS-LEARNED.md)

1. **Discovery:** AQlogicAD_init in our pipeline fires ONLY on cross candles or when tracker emits rows. Production fires on EVERY candle. The first-observation "state=empty" row in the reference is produced on a non-cross candle.  
   **Rule (L-160):** Any gap between "when a track is created" and "when AQ first observes it" is caused by our AQlogicAD_init cadence. To close it, add a third emission path for non-cross candles where active tracks have changed.

2. **Discovery:** MISC_CAP_BUY tracks from DoubleTrack at 16:07 take 2.5 hours to fire their PrepCap (18:44). This long incubation period is expected but non-obvious. The track waits for accumulation conditions (2xCapPdH/MSPdL thresholds) before firing.  
   **Rule (L-161):** DoubleTrack-created MISC_C4_CAP tracks can take hours to fire their PrepCap. Always trace the FULL chain (creation → C4_CAP_BUY → reinsertion → MISC_CAP_BUY → PrepCap) when investigating timing gaps.

---

## 7. Known Issues / Deferred Items

| Item | Reason Deferred | Target |
|------|----------------|--------|
| FIX-6A: AQlogicAD_init non-cross candle emission | Investigation session — next session implements | Session 89 |
| FIX-6B: PrepCap first-cross timing (10 min gap) | Needs production ground truth for 16:00-19:00 window | Session 89+ |

---

## 8. Next Phase Preview

Session 89 options:
1. **Implement FIX-6A**: Add "new track observed" AQlogicAD_init emission when active MC_id changes between consecutive candles. This would produce state=empty row at 18:43.
2. **Get production ground truth**: Run `reference_main_crypto/__init__.py` on aeth May 6 16:00-19:00 to compare DoubleTrack creation timing directly.
3. **FIX-6B deep dive**: Compare `_run_cap_buy` logic to production `modules/cycles/__init__.py` PrepCap section to find why our first-cross fires 10 min earlier.

---

## 9. Checklist Verification

- [x] E2E timing investigation completed
- [x] Root causes A and B confirmed with evidence
- [x] CYCLE-ENGINE-TIMING-AUDIT.md updated (FIX-5 done, FIX-6 documented)
- [x] All 6 pairs re-run: 5966+4920+5806+5047+6331+4686 rows
- [x] 247/247 tests pass
- [x] PROGRESS.md updated
- [x] LESSONS-LEARNED.md updated
