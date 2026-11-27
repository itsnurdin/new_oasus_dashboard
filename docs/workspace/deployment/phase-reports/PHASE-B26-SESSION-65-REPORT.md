# Phase B26.1 — `check_active_mrmc` Truthiness Fix (BLOCKED on B26.1a)
> **Date:** 2026-05-20
> **Session:** 65
> **Phase Status:** PARTIAL — root cause identified; fix discovered but BLOCKED on pre-existing aeth cMR-id divergence
> **Author:** Claude Code + nurdinhijra

---

## 1. Executive Summary

Session 65 traced the fxeth rows 15–23 `DomainName=SvAFrAZone vs FSP` divergence to its root cause: `ZoneProcessor.check_active_mrmc` uses `stored_mr is not None` where production (`aqsingle.py:607,613,616,619`) uses Python truthiness. When `stored_mr == 0`, `0 is not None` is True but `bool(0)` is False — causing our engine to spuriously return `"MRE2nMR"` and trigger the wrong Zone12Check sub-branch.

The single-line fix (`bool(stored_mr)`) is **production-spec correct** and dramatically improves 4 of 6 pairs — but it **regresses aeth from 100% to 29%** by exposing a pre-existing cMR-id evolution divergence (engine cMR-id=0 where reference=1). The previous buggy `is not None` was masking the cMR-id bug because the wrong stored_mr coincidentally fired the right downstream FPFA path via the buggy MRE2nMR return.

**Decision:** Fix reverted to avoid aeth regression. B26.1 TDD tests added with `@pytest.mark.xfail(strict=True)` to document the discovery and gate the re-apply. Re-apply requires landing **B26.1a** first (fix cMR-id evolution to match reference).

| Metric | Pre-fix (S64) | With fix applied | Reverted (S65 final) |
|--------|---------------|------------------|----------------------|
| Layer 1 tests | 603 pass | 602 pass / 9 fail | 607 pass / 4 xfail |
| Layer 2 integrity | 47/47 | 47/47 | 47/47 |
| Layer 3 aeth | 100% | **29.0%** ❌ | 100% ✅ |
| Layer 3 abtc | 24.0% | 24.0% | 24.0% |
| Layer 3 peth | 27.0% | **62.5%** (+35.5) | 27.0% |
| Layer 3 pbtc | 40.5% | **78.5%** (+38) | 40.5% |
| Layer 3 fxeth | 52.0% | **80.5%** (+28.5) | 52.0% |
| Layer 3 fxbtc | 55.5% | **63.0%** (+7.5) | 55.5% |
| Avg parity | 49.8% | 56.25% (+6.45) | 49.8% |

---

## 2. Investigation Method

Per `MASTER-PROMPT.md` Step 2 (TDD cycle), the session followed this trace pipeline:

1. **Candle-by-candle state trace** (`/tmp/b26_1_fxeth_trace.py`) — confirmed `DomainName=SvAFrAZone` first appears at row 15 with `FrA=None` (both engine and ref are in identical state at row 14)
2. **fra_logic instrumentation** (`/tmp/b26_1_fxeth_deep_trace.py`) — confirmed `FrAProcessor.fra_logic` is NOT called at row 15; so DomainName=SvAFrAZone came from another path
3. **Universal DomainName setter trace** (`/tmp/b26_1_dom_trace.py`) — `TrackedDict` subclass logged every assignment; pinpointed `zone12_processor.py:226` (Zone12Check Branch 3 sub-branch 3)
4. **Branch condition analysis** — sub-branch 3 fires when `Xpip!=None AND vGVAFlag=False AND active_mrmc == "MRE2nMR"`; reference hits sub-branch 2 (`active_mrmc != "MRE2nMR"` → DomainName=FSP)
5. **`check_active_mrmc` audit vs aqsingle.py:597-621** — discovered the truthiness mismatch on `stored_mr`

---

## 3. Root Cause — `is not None` vs `bool(stored_mr)`

### Production spec (aqsingle.py:607)

```python
elif cProcess != 'OApreFrA' and globalvar_instances.AQglobal['cMR-id'] \
     and globalvar_instances.AQglobal['cMR-id'] != cMR \
     and cMR != 6 \
     and globalvar_instances.AQglobal['cMR-id']+4 != 6 \
     and globalvar_instances.AQglobal['cMC-id'] == orders_data['orderdata']['id_mag'] \
     and cMR != 6:
    return 'MRE2nMR'
```

Note the bare `globalvar_instances.AQglobal['cMR-id']` — this is **Python truthiness**.
`bool(0) == False`, so MRE2nMR is skipped when `cMR-id == 0`.

### Our port (zone_processor.py:132, pre-fix)

```python
elif (
    stored_mr is not None
    and stored_mr != c_mr
    ...
):
    return "MRE2nMR"
```

`0 is not None == True`, so MRE2nMR fires when `stored_mr == 0`.

Same mismatch on lines 142 (`ChangeMC`), 145 (`InvalidFrA`), 148 (`MRE2nMR` OApreFrA path).

### The comment that flagged the issue

The pre-existing comment at `zone_processor.py:126-128` correctly identified the spec:
```python
# Spec (aqsingle.py:607,613,616,619) uses Python truthiness on cMR-id:
# 0 is falsy → MRE2nMR/ChangeMC/InvalidFrA NOT fired when cMR-id==0.
# Only the first branch (return True) fires when stored_mr==c_mr==0.
```
…but the code below it didn't follow the comment.

---

## 4. The Trade-off — Why the Fix Cannot Land Alone

Applying `stored_mr is not None` → `bool(stored_mr)` is a 4-character change with massive downstream impact:

### Pairs that improve dramatically

| Pair | Before | After | Why |
|------|--------|-------|-----|
| fxeth | 52.0% | **80.5%** | Row 15 DomainName=FSP (not SvAFrAZone) — Zone12Check Branch 3 sub-branch 2 now fires correctly |
| pbtc | 40.5% | **78.5%** | Z3↔Z1 confusion resolves: stored_mr=0 no longer over-triggers MRE2nMR in Z1 |
| peth | 27.0% | **62.5%** | Z3 over-fires drop because the spurious MRE2nMR→Z3 transitions stop |
| fxbtc | 55.5% | 63.0% | SVAcnt drift improves but row-0 warm-start issue persists (separate fix needed) |
| abtc | 24.0% | 24.0% | Independent root cause (MRFlag.cMR) — not affected |

### Pair that regresses catastrophically

| Pair | Before | After | Why |
|------|--------|-------|-----|
| aeth | **100.0%** | 29.0% | At row 44, reference has cMR-id=1 but engine has cMR-id=0 (pre-existing divergence). Pre-fix: buggy `is not None` fires MRE2nMR for stored_mr=0, triggering FPFA path → coincidentally matches reference. Post-fix: stored_mr=0 correctly skips MRE2nMR → FPFA path doesn't fire → DomainName=SvAFpZone instead of FpfaHR, SVAcnt off by 1, GTAtype wrong. |

**This is "two bugs cancel out"**: the buggy MRE2nMR fire compensated for a wrong cMR-id elsewhere. Fixing the truthiness bug alone exposes the cMR-id bug.

### Math of the trade-off

```
BEFORE: aeth 100 + abtc 24 + peth 27   + pbtc 40.5 + fxeth 52   + fxbtc 55.5 = 299.0 / 600 = 49.83%
AFTER:  aeth 29  + abtc 24 + peth 62.5 + pbtc 78.5 + fxeth 80.5 + fxbtc 63   = 337.5 / 600 = 56.25%
```

Net average gain: **+6.42 percentage points**. The fix is mathematically a win **across the portfolio** — but losing a 100% pair to gain partial improvements is unacceptable until aeth can be brought back to 100%.

---

## 5. Files Changed

| File | Change | Notes |
|------|--------|-------|
| `main_aqsingle/aq/processors/zone_processor.py` | MODIFIED (comment expanded, code unchanged) | Added B26.1 discovery note + B26.1a forward reference at lines 123–135. The `is not None` checks REMAIN until B26.1a lands. |
| `main_aqsingle/tests/test_b26_1_check_active_mrmc_truthiness.py` | NEW (8 tests; 4 `@xfail strict=True`) | 4 pass as guards (stored_mr != 0); 4 xfailed locked to the truthiness bug — when B26.1a lands and we re-apply the fix, these flip to PASSED. |
| `docs/deployment/phase-reports/PHASE-B26-SESSION-65-REPORT.md` | NEW | This document. |
| `docs/ECC/PROGRESS.md` | UPDATED | Session 65 entry. |

---

## 6. Bugs Found

| Bug ID | Description | Root cause | Status |
|--------|-------------|-----------|--------|
| **B26.1** | `check_active_mrmc` uses `is not None` instead of truthiness | Port deviates from `aqsingle.py:607,613,616,619` spec — `0 is not None == True` but `bool(0) == False` | **IDENTIFIED, fix prepared but BLOCKED on B26.1a** |
| **B26.1a** (NEW) | aeth cMR-id evolution lags reference — engine stuck at 0 where reference advances to 1 by row 44 | Unknown — needs further trace; likely in Zone02Check or VAProcessor.set_route_type during BA/SA cycle transitions | **PENDING — next session** |

---

## 7. Non-Obvious Discoveries

1. **`DomainName=SvAFrAZone` is set in 6 different places**, only 5 of which are in `fra_processor.py`. The 6th is `zone12_processor.py:226` (Zone12Check Branch 3 sub-branch 3). Searching only `fra_processor.py` for the source — as my Session 64 diagnostic did — missed the actual setter. **Lesson:** when tracing a state mutation, instrument the state dict itself (`TrackedDict.__setitem__`), not the suspected setter modules.

2. **The pre-existing comment at `zone_processor.py:126-128` correctly described the bug but the code didn't enforce it.** A code-comment audit catches this in 10 seconds; running tests doesn't.

3. **"Two bugs cancel out"** is real and dangerous. The aeth path produced 100% parity not because the engine was correct, but because two compensating errors aligned. This pattern is structurally undetectable from a passing-tests perspective — only emerges when one of the bugs gets fixed.

4. **Truthiness semantics on `cMR-id` apply to FOUR branches** (lines 607, 613, 616, 619 in production). All four must be changed together in the port.

→ Will be added to LESSONS-LEARNED.md as L-137, L-138.

---

## 8. Known Issues / Deferred Items

| Item | Reason | Target |
|------|--------|--------|
| **B26.1a** — aeth cMR-id evolution divergence | Newly discovered; blocks B26.1 re-apply | Session 66 |
| **B26.1** — Re-apply truthiness fix | Blocked on B26.1a landing | Session 66 (after B26.1a) |
| **B26.2** — SVAcnt double-increment | Independent; can proceed in parallel | Session 67 |
| **B26.3–B26.6** — Other per-pair fixes | Independent | Sessions 68+ |

---

## 9. Next Phase Preview — B26.1a (HYPOTHESIS REFINED IN SESSION 66)

### Session 66 update — Session 65's cMR-id hypothesis was wrong, but directionally close

The Session 65 report claimed "aeth engine cMR-id stays at 0 while reference advances to 1 by row 44."
Session 66 traced cMR-id row-by-row and found this is **NOT TRUE in the snapshot**: both engine
and reference have `cMR-id=0` from row 4 through row 46, both advance to 1 at row 47.

### Refined diagnosis

The real divergence is in **intermediate `cMR-id` state during a single candle's processing**,
not in the snapshot. With the truthiness fix applied at aeth row 44 (`mr='MR1END'`):

- Reference output proves `Zone3Check.Branch 2` (`active_mrmc=="MRE2nMR"`) DID fire — producing
  `GTAtype="SVA4 MR1-Fpfa"`, `DomainName="FpfaHR"`, `SVAcnt=4`
- For Branch 2 to fire with truthiness gate, `cMR-id` must be truthy (non-zero) at the moment
  `check_active_mrmc` was called
- The snapshot at row 44 shows `cMR-id=0` — meaning during the candle, cMR-id transitioned
  `(non-zero) → check_active_mrmc reads it → (something resets it to 0)`
- OR production's checkActiveMRMC is called with different timing/inputs than our port

**Engine state at row 44 with truthiness fix (verified Session 66):**
```
row 44: IsoSafe='isoregfp', Xpip=6.4, FrA=-4.2, SVAcnt=3, GTAtype='GVA MR0-SVA2'
```
With `IsoSafe='isoregfp'` and `Xpip=6.4 < 20`, `_xpip_ok=False` — so IF Branch 2 fired, the engine
would produce the correct `SVA4 MR1-Fpfa`. The engine isn't producing it because Branch 2 is NOT
firing (active_mrmc evaluates to something other than "MRE2nMR" given engine's intermediate
cMR-id state).

### True B26.1a target (revised)

**Goal:** Identify why production's `active_mrmc=="MRE2nMR"` evaluates True at aeth row 44 when
our engine's evaluates False (both have `cMR-id=0` in snapshot).

**Possible explanations (require investigation):**
1. Production's `cMR-id` is briefly set to non-zero by an EARLIER step in the candle (Zone02Check
   or a tracker call) before Zone3Check reads it — then reset by a later step
2. Production calls `checkActiveMRMC` with `AQ_data` whose `tpaction[0].cMP/lMP` differ from ours
   (different mr_num_check result → different c_mr → different stored_mr comparison)
3. Our `_build_tp_norm` for `MR_END` rows computes cMP/lMP differently from production's
   `MISC_MAG_TP` track state

**Method for next session:**
1. Instrument every cMR-id assignment in the engine (`TrackedDict` on the state)
2. Instrument every call to `check_active_mrmc` (log inputs + return)
3. Run aeth row 44 with truthiness fix applied
4. Compare with the equivalent trace from production (via `aqsingle.py` direct invocation, if possible)
5. Identify the divergence point — either intermediate cMR-id state or different tpaction values

**Acceptance:**
- After true-B26.1a + B26.1: aeth ≥ 95%, fxeth ≥ 80%, peth ≥ 60%, pbtc ≥ 75%, fxbtc ≥ 60%, abtc unchanged
- All 4 B26.1 xfail tests flip to PASS
- Layer 1: 615+ pass, 0 fail, 0 xfail

---

## 10. Checklist Verification

From `DEPLOYMENT-CHECKLIST.md` Section 2.6 (B26 per-pair fixes):

- [~] **B26.1** — fxeth: DomainName=SvAFrAZone stale-state — root cause IDENTIFIED; fix BLOCKED on B26.1a
- [ ] B26.1a (NEW) — aeth cMR-id evolution divergence — PENDING
- [ ] B26.2 — SVAcnt double-increment — PENDING
- [ ] B26.3 — fxbtc warm-start — PENDING
- [ ] B26.4 — pbtc Z3 entry — PENDING (likely co-resolves with B26.1 + B10.2)
- [ ] B26.5 — peth Z3 over-fire — PENDING (likely co-resolves with B26.1 + B10.2)
- [ ] B26.6 — abtc MRFlag.cMR — PENDING
