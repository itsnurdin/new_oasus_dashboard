# Phase B22 — Session 55 Report

**Date:** 2026-05-19
**Phase:** B22 — System B Parity (Fpcnt off-by-1 — numeric exittype TP synthesis)
**Session:** 55 (continuation of 54)
**Scope:** `main_aqsingle/` standalone package — Layer 3 parity against `reference_static_data_aqsingle/`

---

## 1. Executive Summary

| Metric | Before (Session 54) | After (Session 55) | Delta |
|--------|--------------------|--------------------|-------|
| Tests passing | 565 | **572** | +7 |
| aeth full-file parity | 29.0% (regression) | **35.4%** | **+6.4%** |
| aeth first 130 rows | n/a | **90.0%** | — |
| Layer 1 (pytest) | GREEN | GREEN | — |
| Layer 2 (integrity) | GREEN (47 rules) | GREEN (47 rules) | — |
| Layer 3 (Fpcnt diffs full-file) | ~520+ | 486 (10.4% of rows) | improved |
| Layer 4 (parity suite) | GREEN | GREEN | — |

**Outcome:** Session 54's B22-003/004/005 cleanup of false-positive TP detections unmasked **real missing Fpcnt increments** in 'wait'-action rows. Session 55 identified the production mechanism (persistent `TPAction` global mutated by MISC_MAG_TP track closes before `AQlogic`) and added a harness-side synthesis step that reproduces the effect from the numeric-suffix exittype marker. Net +6.4% parity vs Session-53 baseline (+4% over pre-regression 31.6%).

---

## 2. Files Changed

| File | Change | Lines |
|------|--------|-------|
| `main_aqsingle/tests/compare_output.py` | Added Step 1.5 (numeric tpaction synthesis after group loop, before Step 2) | +28 |
| `main_aqsingle/tests/test_b22_tpfs_close.py` | Added `TestNumericExitTypeTpaction` class with 2 tests | +24 |
| `main_aqsingle/docs/ECC/PROGRESS.md` | Session 55 entry, Current State updates | +40 |

---

## 3. Logic Refactored — Before vs After

### 3.1 Canonical main_crypto (READ-ONLY spec)

`reference_main_crypto/modules/cycles/__init__.py`:

```python
# L50: global persistent list (state survives across candles)
TPAction = []

# L2492 / L2496: MISC_MAG_TP track close path — mutates TPAction BEFORE AQlogic
TPAction.append({"orders":"TP_1x+", "cMP": cmp_, "lMP": lmp_, "MC_id": mc_id})

# L3851 / L3860: AQlogic invocation + state propagation
resultAQ, tmpAQTpaction, flgAQSS = misc.aqsingle.AQlogic(..., TPAction, ...)
TPAction = tmpAQTpaction if flgAQSS or len(tmpAQTpaction) >= 1 else TPAction
```

Therefore: when `BA(o)-2` closes via MISC_MAG_TP at T=18:23, `TPAction` is non-empty when `AQlogic` runs even if the action string is just 'wait'. Inside `aqsingle.py:1975`, `process_orders is not None` → Zone3Check Branch 3 → `Fpcnt += 1`.

### 3.2 Refactored harness — BROKEN (Session 54 post-B22-003/004/005)

`compare_output.py`:

```python
# Action-string scan only
has_tp = bool(re.search(r"(?<![A-Z])TP", action_upper))
should_add_tp = has_tp or has_open_after_close or ...

if should_add_tp:
    _append_tp_with_overrides(acc, norm, ts)
```

At T=18:23 with `action='wait'`, exit='BA(c)-2': `has_tp=False`, no other trigger → tpaction never populated → `process_orders=None` → Zone3Check skipped → Fpcnt stays 13 (off-by-1 vs ref=14).

### 3.3 Refactored harness — FIXED (Session 55, B22-006)

```python
# After the group loop, BEFORE Step 2 (engine inputs)
if not acc.tpaction and acc.orders:
    for _, _nc_row in group:
        _et = (_nc_row.get("exittype", "") or "").strip()
        if not _et or "(c)" not in _et.lower():
            continue
        _suffix = _et.rsplit("-", 1)[-1] if "-" in _et else ""
        if not _suffix.isdigit():
            continue
        _mr_num = max(0, int(_suffix) - 1)
        _append_tp_with_overrides(
            acc,
            {"_cmp_override": _mr_num, "_lmp_override": _mr_num},
            ts_str,
        )
        ctx.setdefault("pending_exittype_closes", []).append(
            _normalize_row(_nc_row, 0)
        )
        break  # one synthetic entry per group
```

**Behavioral explanation:** Numeric-suffix closes (`BA(c)-N`, `SA(c)-N`, `FSA(c)-N` for digit N) come from MISC_MAG_TP track closes in production. MCEND/MR1END/etc. closes are not from this path — they are handled separately (B22-002, L-122). The guard `not acc.tpaction` prevents double-counting when an action-string TP keyword already covered the same candle (e.g. T=17:58 has both 'TPMagBuy,RMS' and 'BA(c)-2').

---

## 4. Testing Report

### 4.1 Unit tests

`pytest main_aqsingle/tests/test_b22_tpfs_close.py -v` → **11 passed** (was 9; +2 new in `TestNumericExitTypeTpaction`).

`pytest main_aqsingle/tests/ -v` → **572 passed** (was 565; +7 net). No regressions.

### 4.2 Layer 2 integrity

47 rules pass.

### 4.3 Layer 3 parity

```
[aeth] parity: 35.4%  (1649/4661 rows exact)  total_field_diffs=11683  status=FAIL
  Top fields with most diffs:
    AQcnt.Xpip                                :  1678 rows (36.0%)
    GTAtype                                   :  1263 rows (27.1%)
    AQcnt.FrA                                 :  1165 rows (25.0%)
    cMR-id                                    :   819 rows (17.6%)
    cMC-id                                    :   694 rows (14.9%)
    DomainName                                :   691 rows (14.8%)
    AQcnt.VA0num                              :   641 rows (13.8%)
    MRFlag.cMR                                :   638 rows (13.7%)
    MRFlag.nMR                                :   638 rows (13.7%)
    AQcnt.PreTotal                            :   621 rows (13.3%)
    AQcnt.MaxCapAQSingle                      :   569 rows (12.2%)
    AQcnt.Fpfa.Fpcnt                          :   486 rows (10.4%)
```

First 130 rows: 90.0% (117/130 exact), 13 Fpcnt diffs + 9 GTAtype diffs remaining.

### 4.4 Layer 4 — refactor parity suite

All previously-passing tests still pass.

---

## 5. Bugs Found and Fixed

| Bug ID | Symptom | Root Cause | Fix |
|--------|---------|-----------|-----|
| B22-006 | Fpcnt off-by-1 at row 107 (T=18:23, action='wait', exit='BA(c)-2'); cascades to GTAtype and downstream cMR-id/Xpip | MISC_MAG_TP track closes mutate persistent `TPAction` global before `AQlogic`, but harness only scans action strings for TP keywords — 'wait' rows are invisible | Step 1.5 in `compare_output.py`: synthesize tpaction from numeric-suffix exittype close when `acc.tpaction` is empty after group loop |

---

## 6. Non-Obvious Discoveries (→ LESSONS-LEARNED.md)

1. **Production `TPAction` is a persistent global.** `cycles/__init__.py:50` declares it module-level; `:3860` only resets it to `tmpAQTpaction` when `flgAQSS or len(tmpAQTpaction) >= 1`. So a track close in candle N can influence `AQlogic`'s view of `process_orders` in candle N+0 (same candle, later in the pipeline).

2. **MISC_MAG_TP closes vs MR1END/MCEND closes are distinguishable by exittype suffix.** Numeric suffix (`-N` where N is a digit) → MISC_MAG_TP origin → must contribute to TPAction. Symbolic suffix (`MR1END`, `MCEND`, `MREND`) → other origin → handled by B22-002 deferred-close mechanism, must NOT generate tpaction.

3. **Action-string TP keywords and numeric-suffix closes can co-occur in the same candle and must NOT double-count.** Guard with `if not acc.tpaction` after the action-string scan completes.

4. **`fpfa_hit` (`FirstAOFpfaHit`) cannot substitute for the TP path.** All branches of `FirstAOFpfaHit` require `checkOTS=True` (order opened THIS candle). At T=18:23 the closing order `BA(o)-2` was opened at T=18:13 — `check_ots=False` everywhere, so the AO path is a no-op. Only the TP path (Zone3Check via non-empty `process_orders`) reaches Branch 3.

---

## 7. Known Issues / Deferred Items

- 486 Fpcnt diffs remain in the full file (rows 130+). The first-130 analysis shows 13 Fpcnt + 9 GTAtype diffs — likely additional patterns not covered by the numeric-suffix heuristic (possibly other TP source mechanisms, or interaction with FR-A/SR transitions).
- 1,678 Xpip diffs (largest single class) — not investigated yet.
- 1,263 GTAtype diffs (likely largely cascaded from Fpcnt/cMR-id/DomainName, but some may have independent root causes).
- Zone confusion: `ref=Z3 → engine=Z1.1: 69 rows`, `ref=Z0 → engine=Z6: 50 rows` — zone classification edge cases pending.
- B20.5 (architecture + data-flow doc), B20.6 (end-of-session SSOT) still pending from Session 52 plan.

---

## 8. Next Phase Preview

**Session 56 candidates (in priority order):**
1. **B22-007** — investigate remaining 13 Fpcnt diffs in rows 110-130. **Diagnosed at session end (not yet fixed):** engine is **+1 over** reference starting at idx=117 (T=19:15). Root cause: B22-006 over-fires at idx=113 (T=18:46, exit='SA(c)-2') because the close came from the F02 path (idx=111='to F02RMS', idx=112='ResetValid,RR') — not MISC_MAG_TP. Production paths that append to TPAction span 12+ sites in `cycles/__init__.py` (lines 2430, 2445, 2492, 2496, 3377, 3387, 3441, 3491, 3494, 3709, 3760, …). Numeric-suffix close alone is too coarse. The discriminator likely needs action-string context: skip B22-006 synthesis when same-group OR immediately-prior rows contain `ResetValid`, `to F02RMS`, `voidMag` (F02 close completion adds to TPAction *itself* via L3441 magexit/L3494 exitFS — the subsequent numeric close is the *effect*, not a separate event). Note: `to F02RMS` at idx=111 with no exit, paired with `ResetValid,RR` at idx=112, *does* legitimately drive a Fpcnt increment in ref (14→16 across T=18:44 + T=18:46) — so removing too eagerly will under-count. Careful per-action analysis required.
2. **B22-008** — Xpip class (1,678 rows). Likely the next biggest unlock; investigate `XpipProcessor` accumulation logic vs reference.
3. **B22-009** — zone confusion `ref=Z3 → engine=Z1.1` (69 rows). Likely a single classification rule edge case.

Target: aeth ≥50% full-file by Session 57, ≥80% by Session 60.

---

## 9. Checklist Verification (from REFACTOR-MAIN-LOGIC-PLAN.md)

- [x] TDD: RED confirmed (3 Fpcnt diffs in first 110 rows) before fix
- [x] GREEN confirmed after fix (0 Fpcnt diffs in first 110 rows; 572 tests passing)
- [x] No `print()` introduced (compare_output uses CLI-level `print` only; no new module-level prints)
- [x] Type annotations on new helpers/tests
- [x] No modification of `reference_main_crypto/modules/cycles/{__init__.py,misc/aqsingle.py}`
- [x] `main_aqsingle` did not gain any `main_crypto/aq/` imports
- [x] PROGRESS.md updated
- [x] Phase report created (this file)
- [ ] LESSONS-LEARNED.md, TROUBLESHOOTING.md updates pending (Session 55 continuation)
