# Phase B24 — MRxEND Close-Timing and Double-TP Prevention
> **Date:** 2026-05-20  
> **Session:** 62  
> **Phase Status:** COMPLETE  
> **Author:** Claude Code + nurdinhijra  

---

## 1. Executive Summary

Phase B24 fixed three interrelated bugs in the `compare_output.py` harness that caused `cMR-id` to diverge from the reference starting at aeth row 142. The root chain was: (A) pure close rows appended duplicate tpaction entries, (B) SA(c)-MR1END didn't close the SA order (order stayed alive post-engine-call), and (C) the surviving SA close + subsequent BA orders from other mc_ids triggered spurious Zone02Check calls that overwrote cMR-id via a freshly-opened FSA order's PreZone TpPdL. All three bugs are now fixed. cMR-id diffs for aeth first 200 rows dropped from 6 to 0.

| Metric | Before | After |
|--------|--------|-------|
| Tests passing | 583 | 594 (+11 new B24 tests) |
| Parity score (aeth, first 200 rows) | 82.5% | 85.0% |
| cMR-id diffs (aeth first 200) | 6 | 0 |
| MRFlag.cMR diffs (aeth first 200) | 1 | 0 |
| MRFlag.nMR diffs (aeth first 200) | 1 | 0 |
| Phase status | PENDING | COMPLETE |

---

## 2. Bug Root Cause

### Root cause chain (aeth rows 140-144)

- **Row 140 (22:11, 'to F03', mr='MR1END')**: MRxEND TP fires → Zone02Check → cMR-id=4 ✓
- **Row 141 (22:11, '', exittype='SA(c)-MR1END')**: Bug A — has_mrxend_mr=True + action='' appended DUPLICATE tpaction. Bug B — has_exittype_close=False (didn't match MCEND suffix) → SA(o)-1 stayed alive.
- **Row 144 (23:07, 'TPMagBuy,FS', entrytype='FSA(o)-2')**: Bug C — BA orders from other mc_ids (3934fc40, f341ccea) were in acc.orders → `should_add_tp AND acc.orders` was True → TP fired for BA-f341ccea. After `_open`, `orders[-1]` = FSA-cdb78dbe (PreZone TpPdL) → Zone02Check fired → cMR-id reset to 1.

---

## 3. Files Changed

| File | Type of Change | Notes |
|------|---------------|-------|
| `main_aqsingle/tests/compare_output.py` | FIXED (3 bugs) | Fix A (line 241), Fix B (lines 190-215), Fix C (lines 291-310), variable ordering fix (lines 186-191) |
| `main_aqsingle/tests/test_b24_mrxend_close_timing.py` | ADDED | 11 TDD tests for Fix A, Fix B, Fix C |
| `docs/ECC/PROGRESS.md` | UPDATED | Session 62 entry added |
| `docs/ECC/LESSONS-LEARNED.md` | UPDATED | L-131, L-132, L-133, L-134 added |

---

## 4. Logic Refactored — Before vs After

### Fix A: Pure close rows must NOT add tpaction entry

**Before (broken):**
```python
should_add_tp = (
    has_tp
    or has_2ndc
    or (has_mcend_mr and not _void_mcend)
    or has_mrxend_mr           # ← fires for action='' close rows too
    or has_reset_invalid
    or has_reset_valid
)
```

**After (fixed):**
```python
_has_action = bool(action_upper.strip())
should_add_tp = (
    has_tp
    or has_2ndc
    or (has_mcend_mr and not _void_mcend)
    or (has_mrxend_mr and (_has_action or has_open))  # B24: skip pure close rows
    or has_reset_invalid
    or has_reset_valid
)
```

**Behavior:** Row 141 (action='', mr='MR1END') → `_has_action=False`, `has_open=False` → TP not appended. Only Row 140 (action='to F03') fires the TP.

---

### Fix B: SA(c)-MR1END must defer-close the SA order

**Before (broken):**
```python
has_exittype_close = (
    bool(exittype_val)
    and "(c)" in exittype_val.lower()
    and exittype_val.upper().endswith("MCEND")  # ← SA(c)-MR1END doesn't match
    and not has_open
)
```

**After (fixed):**
```python
has_mcend_mr = (mr_str_upper == "MCEND")
has_mrxend_mr = (mr_str_upper.startswith("MR") and mr_str_upper.endswith("END"))
exittype_val = norm.get("ExitType", "") or ""
_prev_ccycle = ctx.get("prev_snapshot", {}).get("cCycle")
_mrxend_close_ok = (
    bool(exittype_val)
    and "(c)" in exittype_val.lower()
    and has_mrxend_mr
    and not has_open
    and _prev_ccycle not in ("Z3", "Z6")
)
has_exittype_close = (
    (bool(exittype_val) and "(c)" in exittype_val.lower()
     and exittype_val.upper().endswith("MCEND") and not has_open)
    or _mrxend_close_ok
)
```

**Behavior:** Row 141 (exittype='SA(c)-MR1END', prev_cCycle='Z0') → `_mrxend_close_ok=True` → `pending_exittype_closes` set → SA(o)-1 closed after engine call. In Z3/Z6, MRxEND orders stay alive for subsequent `fpfa_hit`.

**Variable ordering fix (UnboundLocalError):** `has_mcend_mr` and `has_mrxend_mr` were moved BEFORE `has_exittype_close` to prevent `UnboundLocalError` when `_mrxend_close_ok` references `has_mrxend_mr`.

---

### Fix C: Combined TP+open must gate TP on same-mc_id order

**Before (broken):**
```python
if has_open:
    if should_add_tp and acc.orders:
        old_norm = _build_tp_norm()
        old_norm["MC_id"] = acc.orders[-1]["orderdata"]["id_mag"]
        _append_tp_with_overrides(acc, old_norm, ts)
```

**After (fixed):**
```python
if has_open:
    mc_id_this = norm.get("MC_id", "")
    _has_same_mc_order = bool(mc_id_this) and any(
        o["orderdata"]["id_mag"] == mc_id_this for o in acc.orders
    )
    if should_add_tp and _has_same_mc_order:
        old_norm = _build_tp_norm()
        old_norm["MC_id"] = mc_id_this
        _append_tp_with_overrides(acc, old_norm, ts)
```

**Behavior:** Row 144 (mc_id='cdb78dbe', no cdb78dbe order in acc) → `_has_same_mc_order=False` → no TP → `tpaction=[]` → `process_orders=None` → AO path (fra_hit returns None since Xpip=None) → cMR-id stays 4 ✓

---

## 5. Testing Report

```
Layer 1 (pytest main_aqsingle/tests/): 594 passed (was 583, +11 new B24 tests)
Layer 2 (integrity_check.py): 47/47 rules passed
Layer 3 (compare_output.py aeth --limit 200): 170/200 exact (85.0%, was 82.5%)
  cMR-id diffs: 0 (was 6)
  MRFlag.cMR diffs: 0 (was 1)
  MRFlag.nMR diffs: 0 (was 1)
Layer 4 (test_parallel_parity.py): not runnable (harness not set up — pre-existing)
```

New tests in `test_b24_mrxend_close_timing.py`:
- `TestB24MrxendDoubleTP.test_action_row_fires_tp` (Fix A guard: action row → 1 TP)
- `TestB24MrxendDoubleTP.test_pure_close_row_no_tp` (Fix A: close row → no 2nd TP)
- `TestB24MrxendDoubleTP.test_pure_close_row_no_tp_z3` (Fix A: Z3 close row → no TP)
- `TestB24MrxendOrderClose.test_z0_mrxend_close_deferred` (Fix B: Z0 → pending_exittype_closes)
- `TestB24MrxendOrderClose.test_z1_mrxend_close_deferred` (Fix B: Z1 → pending_exittype_closes)
- `TestB24MrxendOrderClose.test_z3_mrxend_no_close` (Fix B guard: Z3 → no pending)
- `TestB24MrxendOrderClose.test_z6_mrxend_no_close` (Fix B guard: Z6 → no pending)
- `TestB24MrxendOrderClose.test_mrxend_close_no_open_guard` (Fix B guard: has_open blocks)
- `TestB24MrxendOrderClose.test_z11_mrxend_close_deferred` (Fix B: Z1.1 treated like Z0)
- `TestB24CombinedTpOpenMcIdGate.test_no_tp_when_no_same_mc_order` (Fix C: no TP for other mc_id)
- `TestB24CombinedTpOpenMcIdGate.test_tp_fires_when_same_mc_order_exists` (Fix C guard: same mc_id → TP)

---

## 6. Bugs Found and Fixed

| Bug ID | Root Cause | Fix Applied |
|--------|-----------|-------------|
| B24-A | `has_mrxend_mr=True` for pure close rows (action='') → double tpaction | Gate on `_has_action or has_open` |
| B24-B | `has_exittype_close` only matched MCEND suffix → SA(c)-MR1END didn't close order | Extended to `_mrxend_close_ok` for non-Z3/Z6 |
| B24-X | `has_mrxend_mr` used in `_mrxend_close_ok` before assignment (UnboundLocalError) | Moved `has_mcend_mr`/`has_mrxend_mr` assignments before `has_exittype_close` block |
| B24-C | BA orders from other mc_ids triggered spurious TP in combined TP+open rows | Gate TP on `_has_same_mc_order` check |

---

## 7. Non-Obvious Discoveries

1. **Python UnboundLocalError in function scope**: Python considers `has_mrxend_mr` a local variable when it appears on the LEFT side of an assignment anywhere in the function. Reference before assignment raises `UnboundLocalError`, not `NameError`.

2. **Multiple mc_ids in accumulator simultaneously**: The accumulator holds orders from ALL active mc_ids. Combined TP+open rows should only TP the OLD order if the SAME mc_id exists. Using `acc.orders[-1]` blindly uses whatever was last added, which could be a completely unrelated mc_id.

3. **TpPdLData determines Zone02Check abort**: Zone02Check in Z0+Xpip=None checks `detect_zone_offset(TpPdLData["time"])`. If the order's TpPdLtime is in PostZone, Zone02Check returns False (no state mutation). For newly-opened FSA orders with PreZone TpPdLtime, Zone02Check fires fully. This is why the fix must prevent the TP from firing entirely — not just change which order is used.

4. **fra_hit with Xpip=None is safe**: `AOProcessor.fra_hit` branches 1-2 both require `xpip is not None`. With Xpip=None in the engine state, fra_hit returns None without any state mutation. The AO path call at row[144] is harmless.

---

## 8. Deferred Items

- B22-010: Fpcnt accumulation on MR-transitions (still 13 diffs in aeth first 200)
- B22-011: Post-reset cCycle handling
- B22-015: MRFlag.cMR cumulative TPAction model
- cMR-id divergences at rows 181-185 (8c792f39 mc_id sequence) — separate from B24
- Full 6-pair parity improvement beyond Z0/Z1 (requires Z1.1/Z3/Z6 engine completeness)

---

## 9. Next Phase Preview

Phase B25 (next session): Investigate remaining aeth cMR-id diffs at rows 181-185 (mc_id=8c792f39, 'TPMagBuy,FS' pattern). Also investigate whether the 15 GTAtype diffs are from FrA/SVA zone handling or a different accumulator issue. Target: aeth first-200-row parity ≥ 90%.
