# Phase 12 — peth/pbtc Deep Investigation + Cycle Timing Root Cause
> **Date:** 2026-04-17  
> **Session:** 21  
> **Phase Status:** PARTIAL (root cause found, fix deferred to Phase 13)  
> **Author:** Claude Code + nurdinhijra  

---

## 1. Executive Summary

Session 21 performed a deep investigation into why peth/pbtc remain at ~56% parity after Session 20's DoubleTrack port. The investigation discovered that the root cause is **cycle timing divergence**: `MISC_MAGROUTE_MAIN` is created at candle time 07:04 in refactor but 12:19 in main_crypto — completely different trade instances. DoubleTrack (already ported) cannot fire because the MISC_MAGROUTE_MAIN is in the wrong time window with the wrong cross values.

Secondary work: fixed a typo bug in `_init_cap` (`c4_mdl_maac` → `c4_mdl_macd`), completed archive audit (moved 3 deprecated items), and added tracker debug instrumentation that revealed the timing divergence.

| Metric | Before | After |
|--------|--------|-------|
| Tests passing | 245 | 245 |
| Tests failing | 2 | 2 |
| aeth parity | 100% | 100% |
| abtc parity | 100% | 100% |
| peth parity | 56.2% | 56.2% |
| pbtc parity | 55.4% | 55.4% |
| fxeth parity | 100% | 100% |

---

## 2. Objectives

What this session aimed to achieve:

- [x] Fix `_init_cap` typo (`c4_mdl_maac` → `c4_mdl_macd`)
- [x] Run parity tests — confirm no regressions from Session 20 changes
- [x] Investigate peth/pbtc root cause beyond "missing DoubleTrack"
- [x] Audit `refactor_crypto/` for unused/deprecated files
- [ ] Improve peth/pbtc parity ≥ 90% — **BLOCKED** (cycle timing divergence)

---

## 3. Files Changed

| File | Type | Change |
|------|------|--------|
| `refactor_crypto/cycles/processors/tracker_processor.py` | BUG FIX | Fixed typo `c4_mdl_maac` → `c4_mdl_macd` (2 places in `_init_cap`, 1 in comment) |
| `refactor_crypto/archive/misc/backup__init__.py` | ARCHIVE | Moved from `refactor_crypto/` root |
| `refactor_crypto/archive/misc/old_refactor.py` | ARCHIVE | Moved 1519-line deprecated draft from `refactor_crypto/` root |
| `refactor_crypto/archive/app_aq_microservice/` | ARCHIVE | Moved 90-file standalone microservice experiment |
| `docs/ECC/PROGRESS.md` | DOCS | Session 21 entry prepended |
| `docs/ECC/LESSONS-LEARNED.md` | DOCS | L-054, L-055 appended |
| `docs/deployment/phase-reports/PHASE-12-SESSION-21-REPORT.md` | DOCS | This report created |

---

## 4. Logic Investigated — Before vs After

### Investigation: Why peth/pbtc MISC_MAGROUTE_MAIN appears at wrong time

**Symptom:** `TpPdLnum: main='C5' refactor='7'` — refactor rows from different trade than main_crypto.

**Method:** Added debug prints to `process_active_tracks` and `_run_magroute_main`:
1. `[TRACKER]` debug showed tracker only has `MISC_C4_CAP` initially (0-300 candles)
2. `[TRACKER-MRM]` debug showed MISC_MAGROUTE_MAIN first appears at `time=2024-04-01 07:04:00`
3. `[DT_CHECK]` debug showed all status=9 calls have `cross=-0.1` (+1stC), never `cross=-1` (-1stC)

**Main_crypto comparison:** From main_crypto runner output:
- Track ID: `0c1ca037:202404-0112-1900` → created at 2024-04-01 12:19:00
- Rows emitted at: 11:18, 11:19, 11:20, 11:32, 11:53 (5+ hours before track creation, because data is processed newest-first)
- `TpPdLnum: 'C5'` + `TpPdLData: {'TpPdL': 'C5', 'type': 'Double'}` → confirms C5_Double path

**Root cause:** Refactor's PrepCap → C4CapBuy → CapBuy → MagrouteMain chain completes 5+ hours earlier than main_crypto's, placing the MISC_MAGROUTE_MAIN in the wrong time window. This is a pre-existing Phase 4 (cycle state machine) issue.

**DoubleTrack condition met?**
```
main_crypto:  status==9 + CROSS==-1 → DoubleTrack fires → C5_Double MISC_MAGROUTE created
refactor:     status==9 + cross==-0.1 → DoubleTrack outer guard passes but inner check fails
```

The `cross==-1` condition is never met in refactor for this time window.

---

## 5. Testing Report

```
pytest refactor_crypto/tests/test_parallel_parity.py -v
245 passed, 2 failed in 396.26s
```

**Failed tests (pre-existing, not regressions):**
- `TestMainCryptoPipeline::test_main_crypto_runs[fxbtc]` — main_crypto crashes for fxbtc
- `TestMainCryptoPipeline::test_main_crypto_produces_output[fxbtc]` — 0 rows from fxbtc crash

**No new failures introduced.**

---

## 6. Bugs Found and Fixed

| ID | Description | Root Cause | Fix |
|----|-------------|-----------|-----|
| BUG-021 | NameError `c4_mdl_maac` in `_init_cap` | Typo: missing 'd' in variable name | Changed `c4_mdl_maac` → `c4_mdl_macd` (3 occurrences: 2 in logic, 1 in comment) |

---

## 7. Archive Audit Results

| Item | Type | Reason Archived |
|------|------|----------------|
| `backup__init__.py` | Backup file | Explicit backup of `__init__.py`, not imported anywhere |
| `old_refactor.py` | Old draft | 1519-line pre-architecture plan, not imported, superseded by current structure |
| `app_aq_microservice/` | Abandoned experiment | 90-file standalone FastAPI microservice with its own `plan.md`, not connected to main codebase |

---

## 8. Non-Obvious Discoveries

1. **Data order**: peth/pbtc `.npy` files are in REVERSE chronological order (newest first, index 0 = April 2024, index N = March 2024). Both runners process data from index 0 to N (newest-to-oldest). This means track creation timestamps are LATER in clock time than row emission timestamps.

2. **DoubleTrack is a 3-layer chain**: DoubleTrack creates a MISC_MAGROUTE (not MISC_MAGROUTE_MAIN). That MISC_MAGROUTE must run to isDone (sC cross) before creating the MISC_MAGROUTE_MAIN that shows TpPdLnum='C5'. The C5 in output comes from `TpPdLData['TpPdL']='C5'` set at DoubleTrack creation, not from the TpPdL dict key 'C5_Double'.

3. **Silent exception handling**: The try/except in `refactor_runner.py` around `process_active_tracks` hides all runtime errors. A NameError like `c4_mdl_maac` causes `tracker_rows = []` with only a `log.warning` — no test failure.

4. **Full PrepCap chain works for peth/pbtc**: Counter to Session 20's assumption, peth DOES produce `MISC_MAGROUTE_MAIN` tracks. The chain `PrepCap → C4CapBuy → CapBuy → MagrouteMain` completes at 07:04 for peth. The issue is wrong timing, not missing implementation.

---

## 9. Known Issues / Deferred Items

| Item | Status | Phase |
|------|--------|-------|
| peth/pbtc cycle timing divergence | DEFERRED | Phase 13 |
| DoubleTrack cannot fire (wrong time window) | BLOCKED on timing | Phase 13 |
| fxbtc main_crypto crash (0 rows) | PRE-EXISTING | Unknown |
| `_init_cap` CapC4Start re-enable with sling.qualify | DEFERRED | Phase 5/13 |
| bidask parity | DEFERRED | Phase 2 |

---

## 10. Next Phase Preview

**Phase 13 goal:** Align `status_processor.py` C3→C4→C5 cycle state machine transitions to match main_crypto's exact conditions. Once cycle timing is correct:
1. MISC_MAGROUTE_MAIN will appear at the right candle time
2. DoubleTrack will encounter `cross==-1` at the correct time
3. C5_Double MISC_MAGROUTE will be created
4. peth/pbtc parity should jump from ~56% to near 100%

**Specific investigation starting point:**
- Compare `status_processor.py` C4→C5 transition conditions vs `main_crypto/modules/cycles/__init__.py` around lines 550-650
- The divergence appears around April 1 07:00 (refactor transitions to C5 here but main_crypto doesn't until later)

---

## 11. Checklist Verification

From `REFACTOR-MAIN-LOGIC-PLAN.md`:

- [x] `_init_cap` typo bug fixed
- [x] Archive audit complete (3 items moved)
- [x] peth/pbtc root cause documented
- [x] No regressions in aeth/abtc/fxeth (still 100%)
- [x] Test suite: 245 pass / 2 fail (unchanged)
- [ ] peth/pbtc parity ≥ 90% — BLOCKED, deferred to Phase 13
