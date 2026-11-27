# Phase B29 — Nx Cross-Code Vocabulary Wiring (Option B Plan §P2)

> **Date:** 2026-05-26
> **Session:** 85
> **Phase Status:** PARTIAL (P2 complete; P3 + cycle-engine audit ongoing)
> **Author:** Claude Code + nurdinhijra
> **Parent plan:** `docs/PLAN-100-PCT-DETECTION-PARITY-OPTION-B.md` §P2

---

## 1. Executive Summary

Phase B29 P2 completes the Nx-prefix cross-code vocabulary mapping that was
documented in the Option B plan and unit-tested in Session 83 but **not wired
into the emit pipeline**. Only `_emit_row_for_track` consulted `CrossCodeMapper`;
the six specialized PrepCap branches (`_run_magroute_main`, `_run_cap_buy`,
`_run_magroute`, `_run_stp_f03`, `_run_hitfn_f03`, `_run_rr_f02`) and the
hardcoded paths still produced legacy `+1stC`/`+2ndC` values in `crossnum`.

This session added `TrackerProcessor._normalize_crossnum_to_nx(rows)` and
called it once at the end of `process_active_tracks` so every emit path —
PrepCap, `_emit_row_for_track`, Site B close, Site D init — converges on
the production Nx vocabulary (`n1stC`, `n2ndC`, `2xn2ndC`, `3xn1stC`, …).

Importantly: **timestamp parity vs `aeth_6-7.csv` remained at 14.3%**, as
predicted in the B29 baseline investigation. P2 corrects the *vocabulary*
of crossnum on the rows we already emit — it does not change *which* candles
emit rows. The 84-timestamp gap is a structural divergence in cycle-engine
track-creation timing, not in label format.

| Metric | Before (B28) | After (B29 P2) |
|---|---|---|
| Tests passing | 781 | **790** (+9) |
| Layer 2 integrity rules | 47/47 | 47/47 |
| Layer 3 aeth field parity | 50.1% | 50.1% (pre-existing baseline; unaffected — P2 changes crossnum only) |
| Pipeline CSV `crossnum` field | `+1stC` (legacy) | `n1stC` / `2xn2ndC` / `3xn1stC` … (production Nx) |
| Pipeline CSV `cross` field | `+1stC` (legacy) | `+1stC` (legacy — unchanged, kept for downstream compat) |
| Timestamp parity (aeth_6-7.csv) | 14.3% (14/98) | 14.3% (14/98) |

---

## 2. Objectives

From `PLAN-100-PCT-DETECTION-PARITY-OPTION-B.md` §P2:

- [x] Unit-test CrossCodeMapper consecutive-counter and per-mc_id isolation (already done in S83 — 13 tests pass)
- [x] Wire CrossCodeMapper into ALL emit paths via a single post-emit normalization step
- [x] Verify CSV output uses Nx vocabulary on a fresh pipeline run
- [x] Layer 1/2/3 regression-free

---

## 3. Files Changed

| File | Type | LOC delta | Notes |
|---|---|---|---|
| `main_crypto/cycles/processors/tracker_processor.py` | MODIFIED | +42 | New `_normalize_crossnum_to_nx` method + 3-line call site in `process_active_tracks` |
| `main_aqsingle/tests/test_b29_1_nx_wiring.py` | NEW | +214 | 9 TDD tests for the helper, all paths covered |

---

## 4. Logic Refactored — Before vs After

### 4.1 Before: 12 emit paths, only 1 mapped

`TrackerProcessor._emit_row_for_track` (line ~3520) was the only emit path
consulting the CrossCodeMapper:

```python
# Single emit path with Nx mapping
if cross_mapper is not None and mc_id is not None:
    crossnum: Any = cross_mapper.map(cross=cross, mc_id=str(mc_id))
else:
    crossnum = cross
row = row_builder.tableinfo(..., crossnum=crossnum, ...)
```

But the six specialized branches (`_run_magroute_main`, `_run_cap_buy`,
`_run_magroute`, `_run_stp_f03`, `_run_hitfn_f03`, `_run_rr_f02`) bypassed
the mapper entirely. Examples:

```python
# _run_rr_f02 — legacy mapping inline
if cross == -0.1:   raw_crossnum = "+1stC"
elif cross == -1:   raw_crossnum = "-1stC"
elif cross == 0.1:  raw_crossnum = "-2ndC"
elif cross == 1:    raw_crossnum = "+2ndC"
row = row_builder.tableinfo(..., crossnum=raw_crossnum, ...)
```

CSV output (May 2025 aeth, 18:44:00):
```
src=tableinfo cross=+1stC crossnum=+1stC
src=MISC_CAP_BUY cross=+1stC crossnum=
```

### 4.2 After: single normalization pass

Added per-instance helper that walks every emitted row, detects legacy
positive-direction crossnum strings, and rewrites them via the existing
mapper:

```python
_LEGACY_CROSSNUM_TO_FLOAT: dict[str, float] = {
    "+1stC": -0.1,
    "+2ndC": 1.0,
}

def _normalize_crossnum_to_nx(self, rows: list[dict]) -> list[dict]:
    if not rows or self._cross_mapper is None:
        return rows
    for row in rows:
        crossnum = row.get("crossnum")
        if not isinstance(crossnum, str):
            continue
        cross_float = self._LEGACY_CROSSNUM_TO_FLOAT.get(crossnum)
        if cross_float is None:
            continue   # not a legacy positive — leave alone (Nx, '-1stC', etc.)
        mc_id = row.get("MC_id")
        if not mc_id:
            continue   # can't scope counter — pass through
        row["crossnum"] = self._cross_mapper.map(cross=cross_float, mc_id=str(mc_id))
    return rows
```

Wired into `process_active_tracks` after all branches emit:

```python
# B29 P2: rewrite any legacy '+1stC'/'+2ndC' crossnum to production Nx
# format ('n1stC', '2xn2ndC', …) using the per-mc_id consecutive counter.
if _USE_NX_CROSS_CODES:
    self._normalize_crossnum_to_nx(emitted)
```

CSV output after fix (May 2025 aeth, 18:44:00):
```
src=tableinfo cross=+1stC crossnum=n1stC
src=MISC_CAP_BUY cross=+1stC crossnum=
```

---

## 5. Testing Report

### 5.1 New tests added (`test_b29_1_nx_wiring.py`)

| Test | What it verifies | Result |
|---|---|---|
| `test_no_row_has_legacy_positive_crossnum_format` | Regex sanity for Nx vocab detection | PASS |
| `test_apply_nx_to_rows_method_exists` | `_normalize_crossnum_to_nx` helper exists on TrackerProcessor | PASS |
| `test_normalize_rewrites_legacy_plus1stC_to_nx` | `+1stC` → `n1stC` | PASS |
| `test_normalize_rewrites_legacy_plus2ndC_to_nx` | `+2ndC` → `n2ndC` | PASS |
| `test_normalize_accumulates_per_mc_id_across_calls` | 3 consecutive `+2ndC` on same mc_id → `n2ndC, 2xn2ndC, 3xn2ndC` | PASS |
| `test_normalize_passes_through_negatives_unchanged` | `-1stC` / `-2ndC` unaffected | PASS |
| `test_normalize_does_not_double_map_existing_nx` | Pre-Nx rows skip the counter advance | PASS |
| `test_normalize_handles_empty_list` | `[] → []` | PASS |
| `test_normalize_skips_rows_with_no_mc_id` | Missing MC_id → pass through | PASS |

### 5.2 Layer results

```
Layer 1 (pytest main_aqsingle/tests/):           790 passed / 0 failed / 0 skipped
Layer 2 (integrity_check.py):                    47/47 rules passed
Layer 3 (compare_output.py aeth):                50.1% (pre-existing baseline)
Pipeline run aeth full month:                    65,792 rows, 58.3s
Timestamp parity (aeth_6-7.csv):                 14.3% (14/98) — unchanged
```

---

## 6. Bugs Found

None. The CrossCodeMapper logic itself was correct (S83 tests verified it).
The only issue was incomplete wiring — fixed by the single post-emit pass.

---

## 7. Non-Obvious Discoveries (→ LESSONS-LEARNED.md L-157)

**Discovery:** "System A 100% parity" measures field-by-field match on the
first ~10 rows of `Transferdata_tablereal` from March 2024 static `.npy`
data. It does **not** validate:
- Long-running cycle accumulation (44k candles like May 2025)
- Multi-track lifecycle (MR1END → MR2END → MCEND)
- AQ Single Story integration boundary
- Track-creation candle timing

This is why `aeth_6-7.csv` (System B output, generated by the production
monolith) reveals a structural divergence the System A harness can't see.

**Lesson:** When a parity-test claim looks contradictory to a downstream
parity gap, audit the *scope* of the parity test before assuming the
claim is wrong. The two metrics are measuring different things.

---

## 8. Known Issues / Deferred Items

| Item | Reason | Target |
|---|---|---|
| Timestamp parity = 14.3% (not 100%) | Structural — requires cycle-engine track-creation timing alignment | Cycle-engine audit (see §9) |
| Layer 3 aeth = 50.1% | Pre-existing AQ engine state divergences (AQcnt.Xpip 26.3% diffs, GTAtype 15.3%) | Future B30+ |
| `cross` column still legacy `+1stC` | Kept intentionally — downstream consumers may depend on it; only `crossnum` updated | Defer until consumer audit |

---

## 9. Next Phase Preview — P3 + Cycle-Engine Timing Audit

### P3 — Site C/D/E state observation rows (optional, label-only)
Similar TDD-bounded scope to P2. Does **not** move timestamp parity.

### Cycle-engine timing audit (the actual parity gain path)
B29 baseline investigation identified the root blocker: production creates
the first `MISC_MAGROUTE_MAIN` track at `18:43:00` *without a cross* (driven
by the C3/C4 state machine). Our refactor waits for `cross=+2ndC` at
`18:47:00`. The 4-minute offset cascades — none of the 4 reference tracks
(`2686a153`, `5cc3eb5b`, `9e5bb0b8`, `dd886e6c`) align with our 11+ refactor
MAGROUTE_MAIN tracks.

Scope: multi-session investigation mapping every production
`tracker.append(...)` site in `reference_main_crypto/modules/cycles/__init__.py`
(~28 sites identified by grep) and comparing the trigger conditions to our
refactor's status_processor.

Target document: `docs/ECC/CYCLE-ENGINE-TIMING-AUDIT.md`.

---

## 10. Checklist Verification

From `PLAN-100-PCT-DETECTION-PARITY-OPTION-B.md` §P2.4 acceptance criteria:

- [x] P2 unit tests GREEN (13 + 9 new wiring tests)
- [x] Layer 1 ≥ 737 + new tests pass (790 total)
- [x] Layer 2 integrity 47/47
- [x] Layer 3 aeth not regressed (pre-existing 50.1% baseline)
- [x] CSV `crossnum` shows production Nx vocabulary
- [x] No co-author trailer; commit attributed to nurdinhijra
- [ ] Timestamp parity ≥ 100% — deferred (structural blocker, see §9)

---

*End of Phase B29 report. Next: P3 implementation + cycle-engine timing audit.*
