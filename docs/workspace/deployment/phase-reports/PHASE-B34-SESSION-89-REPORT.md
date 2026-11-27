# Phase B34 — FIX-6A Complete + FIX-6B Root Cause Confirmed Report
> **Date:** 2026-06-07
> **Session:** 89
> **Phase Status:** PARTIAL (FIX-6A DONE, FIX-6B root cause confirmed → FIX-7 scope)
> **Author:** Claude Code + nurdinhijra

---

## 1. Executive Summary

Session 89 delivered two objectives: (1) **FIX-6A** — fixed B28 MC_id extraction so
`AQlogicAD_init` rows now carry the correct 8-char track identifier; (2) **FIX-6B root
cause confirmed** — the 4-minute timing gap for MAGROUTE_MAIN `2686a153`-equivalent tracks
stems from missing range-cross detection in `cross.py`. Production fires "4xn2ndC-r" /
"4xn1stC-r" range fC crosses in the 18:33–18:43 window that trigger DoubleTrack; our
`cross.py` produces `cross=None` in that window, so DoubleTrack never fires. Additionally,
comprehensive per-function DEBUG logging was added to `tracker_processor.py` and
`run_a_to_b_may2025.py`, generating a 378MB `aeth_debug.log` with 44,391 candles traced.

| Metric | Before | After |
|--------|--------|-------|
| B28-EMIT MC_id | always `None` | correct `tid[:8]` |
| B28-EMIT event count (aeth May 2025) | 0 useful | 1,682 |
| aeth_debug.log size | 0 | 378 MB |
| Parity score (aeth 6-7.csv) | 4.1% (4/98) | 4.1% (pipeline re-run needed) |
| FIX-6A | OPEN | **DONE** |
| FIX-6B | under investigation | root cause confirmed → FIX-7 |

---

## 2. Objectives

- [x] FIX-6A: B28 MC_id extraction — `tid[:8]` fix
- [x] Add comprehensive DEBUG logging for all functions/logic/iterations
- [x] Run pipeline and generate debug log for aeth
- [x] Confirm FIX-6B root cause with debug log evidence
- [ ] FIX-6B: Range-cross detection in cross.py (deferred → FIX-7)

---

## 3. Files Changed

| File | Type of Change | Notes |
|------|---------------|-------|
| `main_crypto/cycles/processors/tracker_processor.py` | MODIFIED | B28 MC_id `tid[:8]` fix; comprehensive logging (25+ log tags) |
| `pipeline_runs/may_2025_A_to_B/run_a_to_b_may2025.py` | MODIFIED | Per-candle [CANDLE]/[TRACKER-ROW]/[B28-OBSERVED]/[AQ-SNAP] tags; separate debug FileHandler inside subprocess |
| `pipeline_runs/may_2025_A_to_B/logs/aeth_debug.log` | CREATED | 378MB, 44,391 candles, all debug tags |
| `docs/ECC/CYCLE-ENGINE-TIMING-AUDIT.md` | MODIFIED | FIX-6A/6B sections added; Section 10 status tracker updated |
| `docs/ECC/PROGRESS.md` | MODIFIED | Session 89 entry prepended |
| `docs/ECC/LESSONS-LEARNED.md` | MODIFIED | L-162/L-163/L-164 added |

---

## 4. Logic Fixed — Before vs After

### 4.1 FIX-6A — B28 MC_id Extraction

**Before (broken — always None):**
```python
# tracker_processor.py — B28 hook
mc_id = track.data.get("mc_id")   # "mc_id" key does not exist in track.data → None
```

**After (correct — first 8 chars of UUID):**
```python
# tracker_processor.py — B28 hook
mc_id = tid[:8]   # tid is track UUID string e.g. "2e89e617-..."
```

**Why it matters:** Production's AQlogicAD_init identifies tracks by the first 8 chars of
their UUID (same ID used in AQ Single Story `MC_id` column). With `None`, the B28-EMIT log
showed `MC_id=None` for all 1,682 events — impossible to trace track ownership. After fix,
MC_id correctly identifies the track (e.g. `MC_id=2e89e617`) matching the AQ CSV `MC_id` column.

---

### 4.2 Comprehensive DEBUG Logging

**tracker_processor.py** — 25+ log tags added to every logic branch:

| Tag | Location | What it logs |
|-----|----------|-------------|
| `[PAT-ENTRY]` | `process_active_tracks` entry | candle ts, cross, n tracks |
| `[B28]` | new-track detection | current vs prev start_ids |
| `[B28-EMIT]` | B28 emission | MC_id, cycle, route, track_ts |
| `[DISPATCH]` | per-track dispatch | idx, cycle, for, cross, fcrosses, scrosses, isDone |
| `[PREPCAP-ENTRY]` | PrepCap entry | t_final, half, 1xCap, RestartCap |
| `[PREPCAP-GUARD]` | same-candle / half guard | why skip |
| `[PREPCAP-ACCUM]` | accumulation path | no delete |
| `[C4CAPBUY-ENTRY]` | C4CapBuy entry | fcrosses, isDone |
| `[CAPBUY-ENTRY]` | CapBuy entry | state, cross |
| `[CAPBUY-FIRST-SC]` | first sC in CapBuy | cross, action |
| `[MAGROUTE-ENTRY]` | MagRoute entry | mp, cross, status |
| `[DOUBLETRACK-CHECK]` | DoubleTrack guard | cross, cross_in_FC, mp, is_double_route, insert_track, guard_pass |
| `[BATCH-REMOVE]` | deletion batch | count, ids |
| `[BATCH-INSERT]` | insertion batch | count, ids, cycles |
| `[PAT-EXIT]` | end of process_active_tracks | rows emitted |

**run_a_to_b_may2025.py** — per-candle tags:

| Tag | Level | What it logs |
|-----|-------|-------------|
| `[CANDLE]` | DEBUG | candle index, timestamp, cross, tracker_rows count |
| `[TRACKER-ROW]` | DEBUG | per-row MC_id, action, cross, cycle |
| `[B28-OBSERVED]` | WARNING | new MC_id first seen (cross-correlation with B28-EMIT) |
| `[AQ-SNAP]` | DEBUG | AQ engine snapshot summary |

**Logger wiring (subprocess fix):** All sub-module loggers set to DEBUG level with a
dedicated FileHandler inside `run_cycle_engine()` bypassing `run_pair()`'s INFO-floor
override at lines 946-948.

---

### 4.3 FIX-6B Root Cause — Range Crosses in MAGROUTE_MAIN

**Evidence from `aeth_debug.log` — DOUBLETRACK-CHECK for `f8c31344` (18:33–18:43):**
```
[DOUBLETRACK-CHECK][f8c31344] cross=None cross_in_FC=False mp=2 is_double_route=False status=7 insert_track=False → guard_pass=False
[DOUBLETRACK-CHECK][f8c31344] cross=None cross_in_FC=False mp=2 ...  → guard_pass=False
(repeated for all 10 candles in 18:33–18:43 window)
```

**Production cross events (from audit reference CSV):**
```
18:33–18:43:  4xn2ndC-r (range +2ndC cross)
              4xn1stC-r (range +1stC cross)
```

**Root cause:** Range crosses are MACD-oscillator-position-based intermediate crosses
emitted when price oscillates within the `[nR40, nR60]` band between two standard fC
crosses. Our `cross.py` does not compute them → all 10 candles show `cross=None` →
DoubleTrack guard `cross in _FC` fails → no new MISC_C4_CAP created at 18:43 →
equivalent track first created 4 minutes later at 18:47 on a standard +2ndC cross.

---

## 5. Testing Report

No new unit tests added this session (investigation + logging session).
Existing test suite unaffected.

**Pipeline validation (aeth May 2025):**
```
aeth_debug.log tag counts:
  [CANDLE]           = 44,391  (all candles covered)
  [AQ-SNAP]          = 44,391
  [TRACKER-ROW]      = 5,966
  [B28-OBSERVED]     = 1,682
  [PAT-ENTRY]        = 44,391
  [PREPCAP-ENTRY]    = 27,606
  [CAPBUY-ENTRY]     = 7,271
  [MAGROUTE-ENTRY]   = 26,107
  [B28-EMIT]         = 1,682   ← was 0 before FIX-6A
  [DOUBLETRACK-CHECK]= 26,056
```

---

## 6. Bugs Found and Fixed

| ID | Root Cause | Fix Applied |
|----|-----------|-------------|
| BUG-B34-01 | B28 MC_id `track.data.get("mc_id")` → None | `tid[:8]` |
| BUG-B34-02 | Sub-module loggers silenced by INFO-floor in `run_pair()` | Dedicated DEBUG FileHandler inside `run_cycle_engine()` with `propagate=False` |

---

## 7. Non-Obvious Discoveries

1. **`track.data.get("mc_id")` is always None** — the MC_id is the track UUID, NOT a field inside `track.data`. This was not documented anywhere.

2. **ProcessPoolExecutor logger configuration does NOT cross subprocess boundaries.** The `basicConfig(level=INFO)` in `run_pair()` at lines 946-948 flattens ALL loggers for the subprocess. The only workaround is creating a new FileHandler INSIDE the subprocess function before any logger calls.

3. **Range crosses (`-r` suffix) are a production cross type we don't generate.** They appear as `4xn2ndC-r`, `4xn1stC-r` etc. in the reference CSV and ARE treated as fC crosses by the DoubleTrack guard. Missing these crosses causes 4-minute creation delays in MISC_C4_CAP DoubleTrack chains.

4. **Complete track lifecycle for `4ab89a5b`→`2e89e617` verified:** The 2.5-hour incubation (DoubleTrack at 17:39 → MISC_CAP_BUY at 18:31) is production-correct. The PrepCap 1xcap reinsert at 18:14 (cross=1/sC, scrosses=1, tFinal=True, 1xCap=0→1) matches reference `__init__.py:1789-1806` exactly.

---

## 8. Known Issues / Deferred Items

| Item | Reason for Deferral |
|------|---------------------|
| FIX-6B: range-cross detection | Requires understanding production's range-cross computation algorithm (not documented; needs reference monolith deep-read) |
| TpPdLnum discrepancy: our cycle has TpPdLnum=1; production reference has TpPdLnum=3 | Not yet investigated — may be from DoubleTrack's `new_capC52mag` TpPdL key selection |
| Dashboard backend restart | Docker daemon was not running at end of Session 88; needs restart |
| Run all 6 pairs with comprehensive logging | Only aeth run; debug logs for abtc/peth/pbtc/fxeth/fxbtc not yet generated |

---

## 9. Next Phase Preview — FIX-7 (Range Cross Detection)

1. Deep-read `reference_main_crypto/modules/cycles/crossing/` and `cross.py` to understand range-cross computation: what are `nR40`/`nR60`? When does production emit `-r` suffixed crosses?
2. Implement range-cross detection in `main_crypto/cycles/processors/cross_code_mapper.py` or `cross.py`.
3. Re-run pipeline; verify `[DOUBLETRACK-CHECK]` shows `cross_in_FC=True` at 18:43 for `f8c31344`.
4. Verify B28-EMIT fires at 18:43 for new MISC_C4_CAP (equivalent of `2686a153`).
5. Expected parity improvement: 4.1% → TBD (depends on whether the creation-time alignment cascades to downstream cross events matching reference).

---

## 10. Checklist Verification

- [x] B28 MC_id fix confirmed working (1,682 B28-EMIT in debug log)
- [x] Comprehensive logging covers every logic branch
- [x] FIX-6B root cause confirmed with debug log evidence
- [x] CYCLE-ENGINE-TIMING-AUDIT.md updated (FIX-6A/6B sections + Status Tracker)
- [x] PROGRESS.md updated
- [x] LESSONS-LEARNED.md updated (L-162/L-163/L-164)
- [x] Phase report created
