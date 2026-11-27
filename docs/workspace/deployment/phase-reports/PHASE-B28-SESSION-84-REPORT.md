# Phase B28 — Site B Wiring + Close-Row Redesign + Track Creation Hook
> **Date:** 2026-05-26  
> **Session:** 84  
> **Phase Status:** PARTIAL (parity improved; root causes require Phase B29+)  
> **Author:** Claude Code + nurdinhijra  

---

## 1. Executive Summary

Phase B28 delivered three structural improvements to the emission pipeline in `main_crypto/cycles/processors/tracker_processor.py`: (1) redesigned `_emit_close_row()` to always return a row (previously returned `None` for every production track because `aq_history` is never populated), (2) wired Site B close-row emission into all six specialized dispatch branches (`_run_magroute_main`, `_run_cap_buy`, `_run_magroute`, `_run_stp_f03`, `_run_hitfn_f03`, `_run_rr_f02`), and (3) added a track-creation observation hook that detects newly-appearing tracks between candles and emits Site D `AQlogicAD_init` rows. A critical timezone bug (BUG-B28-01) was discovered and fixed: all Site B/C/D emission methods were storing raw `datetime` objects in the `"time"` field, producing UTC-offset strings like `2025-05-06 00:18:00-04:00` in the CSV instead of the plain `2025-05-06 18:43:00` format used by the reference. After the fix, 19 new TDD tests pass and parity improved from 12.2% → 14.3%.

| Metric | Before | After |
|--------|--------|-------|
| Tests passing | 762 | 781 |
| Tests skipped | 0 | 0 |
| Parity score (aeth May 6-7) | 12.2% (12/98) | 14.3% (14/98) |
| Site B rows in pipeline (May 6-7) | 0 | 386 |
| Site D init rows in pipeline (May 6-7) | 0 | 131 |
| Phase status | PENDING | PARTIAL |

---

## 2. Objectives

From Phase B28 plan:

- [x] Redesign `_emit_close_row()` to work without `aq_history` (never populated for production tracks)
- [x] Wire Site B emission into ALL 6 specialized dispatch branches at their `delete=True` lifecycle points
- [x] Add track-creation observation hook — detect newly-appearing tracks and emit Site D init rows
- [x] Fix timezone offset bug in all Site B/C/D emission timestamp fields
- [ ] Achieve ≥ 20% timestamp parity (blocked by track creation timing divergence — deferred to B29+)

---

## 3. Files Changed

| File | Type of Change | Lines Changed | Notes |
|------|----------------|---------------|-------|
| `main_crypto/cycles/processors/tracker_processor.py` | MODIFIED | ~120 | Site B wiring in 6 branches, `_emit_close_row()` redesign, `_prev_start_ids` hook, strftime fixes |
| `main_aqsingle/tests/test_b28_1_close_row_redesign.py` | ADDED | ~150 | 10 TDD tests for `_emit_close_row()` |
| `main_aqsingle/tests/test_b28_2_main_branch_site_b.py` | ADDED | ~130 | 4 TDD tests for Site B in specialized branches |
| `main_aqsingle/tests/test_b28_3_track_creation_hook.py` | ADDED | ~192 | 5 TDD tests for track creation hook |

---

## 4. Logic Refactored — Before vs After

### 4.1 `_emit_close_row()` — Always-None Bug for Production Tracks

**Before (broken — always returned None for production tracks):**
```python
# main_crypto/cycles/processors/tracker_processor.py
@staticmethod
def _emit_close_row(track, time, mr_num, aq_snapshot=None):
    track_data = getattr(track, "data", None) or {}
    history = track_data.get("aq_history")
    if not history:
        return None   # ← always hit; aq_history never populated for production tracks
    ...
```

**After (fixed — fallback logic when no aq_history):**
```python
@staticmethod
def _emit_close_row(track, time, mr_num, aq_snapshot=None):
    from refactor_crypto.cycles.processors.row_builder import RowBuilder
    track_data = getattr(track, "data", None) or {}
    history = track_data.get("aq_history")
    if history:
        action_char = "c" if history.get("close") else ("Short" if history.get("short") else "o")
    else:
        action_char = "c"   # ← fallback: always emit, default to close
    cycle_label = track_data.get("cycle_label", "") or str(getattr(track, "cycle", ""))
    mr_field = RowBuilder._mr_field(mr_num)
    exit_type = f"{cycle_label}({action_char})-{mr_field}"
    # AQnum: try aq_history first, then aq_snapshot fallback
    aq_fn_raw = (history.get("AQfn") if history else None) or (
        (aq_snapshot or {}).get("AQcnt", {}).get("AQfn")
    )
    aq_num = round(float(aq_fn_raw), 3) if aq_fn_raw is not None else None
    time_str = time.strftime("%Y-%m-%d %H:%M:%S")   # ← strftime fix
    return {
        "time": time_str, "cross": None, "crossnum": None,
        "EntryType": None, "ExitType": exit_type, "AQnum": aq_num,
        "action": None, "MR": mr_field, "MC_id": track_data.get("mc_id"),
        "_source": "AQlogicAC",
    }
```

**Why this change matters:** All MISC_MAGROUTE_MAIN, MISC_CAP_BUY, MISC_MAGROUTE, and other specialized track types never populate `track.data["aq_history"]`. Before B28, `_emit_close_row()` returned None for 100% of production tracks — Site B produced zero rows. After B28, every track deletion emits a close row with a properly-formatted ExitType.

---

### 4.2 Site B Wiring in Specialized Dispatch Branches

**Before (missing — no Site B emission in specialized branches):**
```python
# in _run_magroute_main() — and all other _run_*() methods
if lifecycle.get("delete"):
    tracks_to_remove.append(track)
    # ← no Site B emission here
```

**After (fixed — Site B wired at each `delete=True` point):**
```python
if lifecycle.get("delete"):
    if _EMIT_SITE_B_PURE_CLOSE:
        close_row = self._emit_close_row(
            track=track, time=time, mr_num=mr_num,
            aq_snapshot=aq_snapshot,
        )
        if close_row is not None:
            emitted.append(close_row)
    tracks_to_remove.append(track)
```

This pattern was added to all six specialized methods: `_run_magroute_main`, `_run_cap_buy`, `_run_magroute`, `_run_stp_f03`, `_run_hitfn_f03`, `_run_rr_f02`.

**Why this change matters:** Without this wiring, Site B produced 0 rows in any real pipeline run. After wiring, the May 6-7 pipeline window contains 386 Site B rows.

---

### 4.3 Track-Creation Observation Hook

**Before (missing — no creation-time rows):**
```python
# __init__
# no _prev_start_ids tracking

# process_active_tracks — no creation detection
```

**After (added — `_prev_start_ids` tracks seen tracks between calls):**
```python
# __init__
self._prev_start_ids: set[str] | None = None

# process_active_tracks — after capturing active_tracks
current_start_ids: set[str] = {
    getattr(t, "id", None) for t in active_tracks if getattr(t, "id", None)
}
if _EMIT_SITE_D_STATE_OBS and self._prev_start_ids is not None:
    new_track_ids = current_start_ids - self._prev_start_ids
    if new_track_ids:
        from refactor_crypto.cycles.processors.row_builder import RowBuilder as _RB
        _mr = _RB._mr_field(mr_num)
        _time_str = time.strftime("%Y-%m-%d %H:%M:%S")
        for track in active_tracks:
            tid = getattr(track, "id", None)
            if tid and tid in new_track_ids:
                emitted.append({
                    "time": _time_str, "cross": None, "crossnum": None,
                    "EntryType": None, "ExitType": None, "AQnum": None,
                    "action": None, "MR": _mr,
                    "MC_id": getattr(track, "data", {}).get("mc_id") if hasattr(track, "data") else None,
                    "DomainName": "empty",
                    "_source": "AQlogicAD_init",
                })

# end of process_active_tracks — update prev_start_ids
self._prev_start_ids = current_start_ids
```

**Why this change matters:** The reference emits a creation-time row (`DomainName='empty'`, no cross, no entry/exit) at the candle a track first appears. Without this hook, all 18:43:00-style initialization timestamps are permanently missing.

---

### 4.4 Timezone Strftime Fix (BUG-B28-01)

**Before (broken — raw datetime stored, becomes offset string in CSV):**
```python
# In _detect_state_transitions(), _emit_observation_row(), track creation hook
return {"time": time, ...}   # datetime(2025, 5, 6, 18, 43, tzinfo=...)
# → CSV: "2025-05-06 00:18:00-04:00"  ← wrong
```

**After (fixed — strftime produces plain UTC string):**
```python
time_str = time.strftime("%Y-%m-%d %H:%M:%S")
return {"time": time_str, ...}
# → CSV: "2025-05-06 18:43:00"  ← matches reference format
```

Applied in four locations: `_emit_close_row()`, `_detect_state_transitions()`, `_emit_observation_row()`, and the track-creation hook block.

**Why this change matters:** Without strftime, even correctly-timed rows don't match reference timestamps because the UTC-offset representation doesn't match the reference CSV format. Parity remained at 12.2% after initial B28 wiring until this fix was applied; it rose to 14.3% after the fix.

---

## 5. Testing Report

### 5.1 Test Suite Summary

| Test File | # Tests | Result | Notes |
|-----------|---------|--------|-------|
| `test_b28_1_close_row_redesign.py` | 10 | 10 pass | NEW this phase |
| `test_b28_2_main_branch_site_b.py` | 4 | 4 pass | NEW this phase |
| `test_b28_3_track_creation_hook.py` | 5 | 5 pass | NEW this phase — `@pytest.mark.skipif` on `_EMIT_SITE_D_STATE_OBS` |
| All prior tests | 762 | 762 pass | No regressions |
| **TOTAL** | **781** | **781 pass / 0 fail / 0 skip** | |

### 5.2 New Tests Added This Phase

| Test Name | What it Verifies | Result |
|-----------|-----------------|--------|
| `test_returns_row_without_aq_history` | `_emit_close_row()` returns non-None even with no `aq_history` | PASS |
| `test_exit_type_format` | ExitType field matches `{cycle_label}(c)-{mr_field}` pattern | PASS |
| `test_mr_field_mcend` | MP=3 → MR=`"MCEND"` in exit_type | PASS |
| `test_aq_num_from_snapshot_when_no_history` | AQnum taken from `aq_snapshot["AQcnt"]["AQfn"]` when no history | PASS |
| `test_time_is_str_not_datetime` | `"time"` field is a plain string, not a datetime object | PASS |
| `test_magroute_main_mp3_emits_site_b` | MISC_MAGROUTE_MAIN with MP=3 delete → AQlogicAC row | PASS |
| `test_cap_buy_isdone_emits_site_b` | MISC_CAP_BUY with scrosses=4 (isDone) → AQlogicAC row | PASS |
| `test_magroute_isdone_emits_site_b` | MISC_MAGROUTE with sc=1 + cross → AQlogicAC row | PASS |
| `test_first_seen_track_gets_init_row` | Track first seen on candle 2 → `AQlogicAD_init` row emitted | PASS |
| `test_init_row_has_correct_structure` | Init row: cross=None, EntryType=None, ExitType=None | PASS |
| `test_existing_track_no_init_row_on_second_candle` | Track seen 2+ candles → only ONE init row total | PASS |
| `test_two_new_tracks_get_two_init_rows` | Two simultaneous new tracks → two init rows | PASS |
| `test_init_row_timestamp_matches_current_candle` | Init row time matches candle_time strftime string | PASS |

### 5.3 Parity Score

```bash
python main_aqsingle/tests/compare_emission_timestamps.py \
  pipeline_runs/may_2025_A_to_B/rows/aeth_may2025_rows.csv \
  reference_static_data_aqsingle/result_persection/aeth_6-7.csv
```

| Metric | Before B28 | After B28 | Notes |
|--------|-----------|-----------|-------|
| Matched timestamps | 12/98 | 14/98 | 2 new matches from Site B/D rows |
| Pipeline timestamps in window | ~300 | 338 | +38 new rows emitted |
| Site B rows (May 6-7) | 0 | 386 | New from 6-branch wiring |
| Site D init rows (May 6-7) | 0 | 131 | New from creation hook |
| Overall parity | 12.2% | **14.3%** | +2.1 pp |

---

## 6. Bugs Found and Fixed

| Bug ID | Description | Root Cause | Fix Applied |
|--------|-------------|-----------|-------------|
| BUG-B28-01 | CSV timestamps like `2025-05-06 00:18:00-04:00` instead of `2025-05-06 18:43:00` | Raw `datetime` objects with timezone offset stored in `"time"` field of Site B/C/D rows | Added `time_str = time.strftime("%Y-%m-%d %H:%M:%S")` in all 4 emission locations |
| BUG-B28-02 | `_emit_close_row()` always returned `None` for production tracks | `aq_history` key never present in `track.data` for specialized track types | Removed early-return on missing history; added `action_char = "c"` fallback |

---

## 7. Non-Obvious Discoveries (→ LESSONS-LEARNED.md)

1. **Discovery:** Raw `datetime` objects stored in row `"time"` fields produce UTC-offset strings (`2025-05-06 00:18:00-04:00`) in the CSV, not plain UTC strings. The reference uses plain UTC strings.  
   **Impact:** Any emission method that stores `time` directly (not strftime) will produce parity mismatches even when the underlying time value is correct.  
   **Rule added to LESSONS-LEARNED:** L-155

2. **Discovery:** `_emit_close_row()` had an early-return `if not history: return None` that silently suppressed ALL close rows for production tracks, because `track.data["aq_history"]` is never populated for `MISC_MAGROUTE_MAIN`, `MISC_CAP_BUY`, and other specialized types.  
   **Impact:** Any future emission method that gates on `aq_history` will silently produce nothing in production. Always add a fallback path.  
   **Rule added to LESSONS-LEARNED:** L-156

---

## 8. Known Issues / Deferred Items

| Item | Reason Deferred | Target Phase |
|------|----------------|--------------|
| Track creation TIMING divergence — reference creates `MISC_MAGROUTE_MAIN` track `2686a153` at 18:43:00; our pipeline creates it at a different candle | Requires cycle engine parity (C3/C4 state machine) — out of scope for B28 | Phase B29+ |
| AQ engine state transitions — DomainName stuck at `Z1/GVA-Post` instead of `empty`/`eGVA`/`regSVA` in reference | AQ Single Story integration not yet wired into pipeline | Phase B30+ |
| Cross event timestamp divergence — reference has `n2ndC` at 18:54, pipeline at 18:44 | Same root cause as track creation timing divergence above | Phase B29+ |
| Parity target of ≥ 20% | 14.3% is the ceiling until lifecycle timing is corrected | Phase B29+ |

---

## 9. Next Phase Preview

Phase B29 should investigate **track creation timing divergence** — the root cause limiting parity to ~14%:

- Trace when `MISC_MAGROUTE_MAIN` tracks are created in our pipeline vs the reference
- Cross-reference `main_crypto/modules/cycles/__init__.py` C3/C4 logic for when `addTrack()` is called
- Compare the MACD cross values (value and direction) that trigger track creation at 18:43:00 in the reference vs our pipeline's trigger conditions
- If track creation can be aligned to match reference candle timing, Site D init rows and subsequent cross rows will align, potentially boosting parity to 40%+

Secondary target: investigate DomainName emission (why our pipeline stays at `Z1/GVA-Post` vs reference `empty`/`eGVA`/`regSVA`).

---

## 10. Checklist Verification

From B28 task list — items completed this session:

- [x] Redesign `_emit_close_row()` — no longer returns None for production tracks
- [x] Wire Site B in `_run_magroute_main()` at `delete=True` lifecycle point
- [x] Wire Site B in `_run_cap_buy()` at `delete=True` lifecycle point
- [x] Wire Site B in `_run_magroute()` at `delete=True` lifecycle point
- [x] Wire Site B in `_run_stp_f03()` at `delete=True` lifecycle point
- [x] Wire Site B in `_run_hitfn_f03()` at `delete=True` lifecycle point
- [x] Wire Site B in `_run_rr_f02()` at `delete=True` lifecycle point
- [x] Add `_prev_start_ids` state to `TrackerProcessor.__init__()`
- [x] Add track-creation detection in `process_active_tracks()` preamble
- [x] Update `_prev_start_ids` at end of `process_active_tracks()`
- [x] Fix timezone offset in all 4 emission locations (strftime)
- [x] 19 new TDD tests — all GREEN
- [x] Pipeline re-run confirming 386 Site B rows + 131 Site D rows
- [x] Parity measured at 14.3% (14/98)
- [ ] Parity ≥ 20% — deferred (requires lifecycle timing parity)
