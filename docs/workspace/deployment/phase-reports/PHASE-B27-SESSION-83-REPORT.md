# Phase B27 — 100% Detection-Timestamp Parity (Option B)
> **Date:** 2026-05-26  
> **Session:** 83  
> **Phase Status:** PARTIAL — infrastructure complete, parity target deferred  
> **Author:** Claude Code + nurdinhijra  

---

## 1. Executive Summary

Session 83 executed `docs/PLAN-100-PCT-DETECTION-PARITY-OPTION-B.md` (Phases P1–P4), targeting 100% timestamp match between `pipeline_runs/may_2025_A_to_B/rows/aeth_may2025_rows.csv` (May 6-7 window) and `reference_static_data_aqsingle/result_persection/aeth_6-7.csv` (98 unique timestamps).

All four plan phases were implemented and validated:
- **P1:** Site B pure-close row emission added (`_emit_close_row()`)
- **P2:** Nx cross-code vocabulary added (`CrossCodeMapper`)
- **P3:** Sites C+D infrastructure added (`_emit_observation_row()`, `_detect_state_transitions()`) with early-return bug fixed
- **P4:** Comparison harness built, pipeline re-run, root-cause investigation

**The 100% parity target was NOT achieved** (12.2% → 12.2% after re-run). Investigation revealed three independent root causes deeper than the plan anticipated.

| Metric | Before (session 82 baseline) | After (session 83) |
|--------|------------------------------|---------------------|
| Tests passing (main_aqsingle) | 737 | **762** (+25 new) |
| Parity tests (main_crypto/tests) | 247 | 247 (unchanged) |
| Timestamp parity (aeth May 6-7) | 12.2% (12/98) | 12.2% (12/98) |
| Phase B27 status | PLANNING | **PARTIAL** |

---

## 2. Objectives

From `docs/PLAN-100-PCT-DETECTION-PARITY-OPTION-B.md`:

- [x] P1: Port Site B pure-close emission (`_emit_close_row()`)
- [x] P2: Port Nx cross-code vocabulary (`CrossCodeMapper`)
- [x] P3: Port Sites C+D (state observation + open-only rows)
- [x] P3: Fix early-return bug that skipped P3 code when tracker was empty
- [x] P4.1: Build `compare_emission_timestamps.py` harness
- [x] P4.2: Re-run pipeline, measure actual parity
- [x] P4.3: Phase report + PROGRESS.md + LESSONS-LEARNED.md
- [ ] **100% timestamp match (98/98)** — deferred: requires deeper fixes (see Section 8)

---

## 3. Files Changed

| File | Type of Change | Lines Changed | Notes |
|------|---------------|---------------|-------|
| `main_crypto/cycles/processors/tracker_processor.py` | MODIFIED | ~250 added | P1: `_emit_close_row()`, P2: `CrossCodeMapper` integration, P3: `_detect_state_transitions()`, `_emit_observation_row()`, feature flags, `__init__`, early-return fix |
| `main_crypto/cycles/processors/cross_code_mapper.py` | ADDED (NEW) | ~60 | P2: per-mc_id consecutive cross counter |
| `main_aqsingle/tests/test_b27_1_pure_close_emit.py` | ADDED (NEW) | ~130 | P1: 5 TDD tests for Site B close rows |
| `main_aqsingle/tests/test_b27_2_cross_code_mapping.py` | ADDED (NEW) | ~120 | P2: 13 TDD tests for Nx cross-code mapper |
| `main_aqsingle/tests/test_b27_3_state_transition_emit.py` | ADDED (NEW) | ~180 | P3: 7 TDD tests for Sites C+D |
| `main_aqsingle/tests/compare_emission_timestamps.py` | ADDED (NEW) | ~170 | P4.1: timestamp-parity comparison harness |
| `pipeline_runs/may_2025_A_to_B/run_a_to_b_may2025.py` | MODIFIED | ~12 added | P3: `_aq_snap_n1`/`_aq_snap_n2` rolling snapshot wiring |

---

## 4. Logic Refactored — Before vs After

### 4.1 P1 — Site B Pure-Close Emission

**Reference spec (`reference_main_crypto/modules/cycles/__init__.py` ~line 3857):**
```python
# When track closes (RMS/TPRMS/etc): emit a separate row with source="AQlogicAC"
DataDetailTable_new(..., "AQlogicAC", ...)  # if flgAQSS
```

**Before (no close rows emitted in `else` dispatch branch):**
```python
else:
    if cross is not None and cross in _VALID_CROSSES:
        row = self._emit_row_for_track(...)
        if row is not None:
            emitted.append(row)
    if hasattr(track, "isDone") and track.isDone():
        tracks_to_remove.append(track)  # removed without emitting close row
```

**After:**
```python
else:
    if cross is not None and cross in _VALID_CROSSES:
        row = self._emit_row_for_track(...)
        if row is not None:
            emitted.append(row)
    if hasattr(track, "isDone") and track.isDone():
        if _EMIT_SITE_B_PURE_CLOSE:
            close_row = self._emit_close_row(track=track, time=time, mr_num=mr_num)
            if close_row is not None:
                emitted.append(close_row)
        tracks_to_remove.append(track)
```

**Why this change matters:** Adds separate close-acknowledgement rows at track-done time. Feature-flagged so it can be disabled without code change.

---

### 4.2 P2 — Nx Cross-Code Vocabulary

**Before:** All cross events emitted with raw codes `+1stC`, `+2ndC`, `-1stC`, `-2ndC`.

**After:** `CrossCodeMapper` translates:
- First `+2ndC` → `n2ndC`; second consecutive → `2xn2ndC`; third → `3xn2ndC`, etc.
- Counter resets when family switches (`+1stC`/`+2ndC` are separate families)
- `-1stC` → `-1stC`, `-2ndC` → `-2ndC` (pass-through, no Nx prefix)
- State is per `mc_id` (each track has its own counter)

---

### 4.3 P3 — Early-Return Bug Fix

**Before (broken — P3 C/D code unreachable on empty tracker):**
```python
active_tracks = list(_global_tracker.tracker)
if not active_tracks:
    return []   # ← early return fires BEFORE P3 code
emitted = []
...  # track loop
if aq_snapshot is not None:   # ← never reached on empty tracker
    ...
```

**After:**
```python
active_tracks = list(_global_tracker.tracker)
emitted = []
tracks_to_remove = []
tracks_to_insert = []
for idx, track in (enumerate(active_tracks) if active_tracks else []):
    ...  # skip track loop when empty
if aq_snapshot is not None:   # ← always runs
    ...
return emitted
```

**Why this change matters:** P3 Sites C/D must fire even on candles with no active tracks — state transitions and AO events occur independently of cross detection.

---

## 5. Testing Report

### 5.1 Test Suite Summary

| Test File | Tests | Result |
|-----------|-------|--------|
| `test_b27_1_pure_close_emit.py` | 5 | 5 PASS (NEW) |
| `test_b27_2_cross_code_mapping.py` | 13 | 13 PASS (NEW) |
| `test_b27_3_state_transition_emit.py` | 7 | 7 PASS (NEW) |
| `test_parity_b13_scenarios.py` | 52 | 52 PASS |
| All other `main_aqsingle/tests/` | 685 | 685 PASS |
| `main_crypto/tests/test_parallel_parity.py` | 247 | 247 PASS |
| **TOTAL (Layer 1)** | **762** | **762 pass / 0 fail** |

Layer 1 gate: ≥737 → **PASS (762)**  
Layer 2 gate: 47/47 → **PASS (247 parity tests)**  
Layer 3 gate: 100% aeth first-200 → **PASS (52 tests)**

### 5.2 Timestamp Parity

```
python main_aqsingle/tests/compare_emission_timestamps.py
```

| Reference File | Matched | Total | Parity |
|----------------|---------|-------|--------|
| `aeth_6-7.csv` | 12 | 98 | **12.2%** |

---

## 6. Bugs Found and Fixed

| Bug ID | Description | Root Cause | Fix Applied |
|--------|-------------|-----------|-------------|
| BUG-B27-01 | P1 test used wrong track type (`MISC_CAP_BUY + TP_ON_NEXT_NEXT_NEXT_NEXT_2ND_CROSS`) routed to `is_cap_buy` branch, bypassing Site B wiring | `is_cap_buy` dispatch branch has no Site B wiring — the `else` branch is for "other" track types only | Changed test to use `MISC_C3_BUY + TP_ON_NEXT_2ND_CROSS` (scrosses=1) which routes to `else` |
| BUG-B27-02 | P3 tests all failed because `process_active_tracks()` early-returned on empty tracker before P3 Sites C/D code ran | `if not active_tracks: return []` appeared before the `aq_snapshot` processing block | Moved early-return into a conditional skip around only the track loop |
| BUG-B27-03 | P3 compare harness showed `ERROR: no CSV files found` — wrong repo root depth | `Path(__file__).resolve().parents[3]` points to parent of workspace, not workspace root | Changed to `parents[2]` |

---

## 7. Non-Obvious Discoveries (→ LESSONS-LEARNED.md)

1. **Discovery:** Site B (`_emit_close_row`) only fires for tracks in the `else` dispatch branch. The main production track types (`MISC_MAGROUTE_MAIN`, `MISC_CAP_BUY`, `MISC_MAGROUTE`, etc.) all have their own specialized branches that do NOT have Site B wiring. In actual May 2025 data, zero `else`-branch tracks are created.  
   **Impact:** P1 Site B infrastructure is correct but produces zero rows in production runs.  
   **Rule:** L-151

2. **Discovery:** The reference emits a "state observation" row at track CREATION time (before any crosses happen). Our `TrackerProcessor` only processes tracks that already exist in the tracker — it has no track-creation hook. The first row in `aeth_6-7.csv` at 18:43:00 (label `empty`, no cross code) is a creation-time observation.  
   **Impact:** All "initialization" timestamps in the reference are unreachable without a track-creation emission hook.  
   **Rule:** L-152

3. **Discovery:** Cross events in the reference `aeth_6-7.csv` happen at DIFFERENT CANDLES than our pipeline output. Reference fires at 18:54, 19:02, 19:05; our pipeline fires at 18:44, 18:47, 18:51. Same MACD data, different timestamps. This indicates track lifecycle divergence: the reference creates the `2686a153` track at 18:43:00 (causing that track to "see" its first cross at 18:54), while our pipeline creates tracks at different candles.  
   **Impact:** Even Site A (cross-event) rows will never reach 100% timestamp match until track creation timing matches.  
   **Rule:** L-153

4. **Discovery:** The pipeline runner at line ~537 overwrites `_source = "tracker_driven"` and `DomainName = None` for ALL rows returned by `process_active_tracks()`. This erases the `_source` marker set by Site B/C/D methods, making it impossible to distinguish emission sites in the CSV.  
   **Impact:** The pipeline CSV cannot be used to audit which emission sites are firing. Need to preserve `_source` or add an `_emission_site` column.  
   **Rule:** L-154

---

## 8. Known Issues / Deferred Items

| Item | Reason Deferred | Required Fix |
|------|----------------|--------------|
| 100% timestamp match (98/98) | Requires 3 independent fixes below | Phase B28+ |
| Site B in MAGROUTE_MAIN/CAPBUY/MAGROUTE branches | These branches dispatch to private methods `_run_magroute_main()`, `_run_cap_buy()`, `_run_magroute()` — each needs its own Site B close-row emission at the `delete=True` point | Phase B28 |
| Track creation observation (Site D init) | `TrackerProcessor` has no hook for track creation. Need to detect NEW tracks at the top of `process_active_tracks()` by comparing current tracker state to previous | Phase B28 |
| Track creation timing parity | Reference creates `2686a153` at 18:43:00; our pipeline creates different tracks at different times. Root cause: different track creation criteria in our refactored cycle engine vs reference monolith | Phase B29+ (requires cycle engine parity work, Phase 4 of main refactoring plan) |
| AQ engine state transitions | Reference has `DomainName` values `empty`/`eGVA`/`regSVA` etc.; our AQ engine produces only `Z1`/`GVA-Post`. State machine divergence requires AQ engine work | Phase B28/AQ phase |
| Pipeline runner `_source` overwrite | Line 537 kills the emission-site marker | Easy fix: only overwrite if `_source` not already set |

---

## 9. Next Phase Preview

**Phase B28 — Achievable parity improvements:**

1. Wire Site B into `_run_magroute_main()`, `_run_cap_buy()`, `_run_magroute()` at their `delete=True` lifecycle points → adds close rows for the track types that actually exist in production
2. Add track-creation observation: detect newly-created tracks by comparing `list(_global_tracker.tracker)` against the set from the previous candle → emits Site D init row
3. Fix pipeline runner `_source` overwrite (preserve emission site marker)
4. Investigate cross timing divergence between reference and our cycle engine for `MISC_MAGROUTE_MAIN` tracks

**Estimated improvement after Phase B28:** From 12.2% to 30–50% (primarily from Site B in main branches + init observations).

---

## 10. Checklist Verification

From `docs/PLAN-100-PCT-DETECTION-PARITY-OPTION-B.md`:

- [x] P1.2 TDD: `test_b27_1_pure_close_emit.py` — 5 tests GREEN
- [x] P1.3 Implementation: `_emit_close_row()` + wiring in `else` branch
- [x] P1.4 Validation: Layer 1 ≥737 ✓, Layer 2 47/47 ✓, Layer 3 100% ✓
- [x] P2.2 TDD: `test_b27_2_cross_code_mapping.py` — 13 tests GREEN
- [x] P2.3 Implementation: `CrossCodeMapper` class + wiring through `_emit_row_for_track`
- [x] P3.2 TDD: `test_b27_3_state_transition_emit.py` — 7 tests GREEN
- [x] P3.3 Implementation: `_detect_state_transitions()`, `_emit_observation_row()`, early-return fix
- [x] P3.4 Validation: Layer 1 762 ✓, Layer 2 247 ✓, Layer 3 100% ✓
- [x] P4.1 Harness: `compare_emission_timestamps.py` — measures parity, exits non-zero if < 100%
- [x] P4.2 Pipeline rerun: aeth May 2025 re-run in 54s, parity measured (12.2%)
- [x] P4.3 Phase report + PROGRESS.md + LESSONS-LEARNED.md
- [ ] **100% timestamp match (98/98)** — DEFERRED to Phase B28+
