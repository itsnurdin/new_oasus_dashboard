# Phase B22 — Session 58 Report

**Date:** 2026-05-19
**Phase:** B22 — System B Parity (engine state-machine investigation — B22-012)
**Session:** 58 (continuation of 57)
**Scope:** Attempted fix of Z1.1 entry Xpip initialization (inf vs None) — projected as smallest-blast-radius engine fix

---

## 1. Executive Summary

**Type:** Investigation only. Negative result — B22-012 was misdiagnosed in Session 57 as a "single-line fix"; it is actually a multi-branch interaction puzzle that cannot be resolved by static analysis.

| Metric | Value |
|--------|-------|
| Tests passing | 575 (unchanged) |
| aeth full-file parity | 35.7% (unchanged) |
| New B22 follow-ups created | 1 (B22-013 — ground-truth production path) |
| Engine code changes | NONE (would have been speculative) |

**Outcome:** Refined the problem statement. Session 57 projected B22-012 → ~42% parity via a 1-line conditional. Session 58 traced the actual control flow and concluded: **engine's `Xpip=inf` matches production code** (lines 1207, 1311 in aqsingle.py also set `Xpip=inf` on this Z6→Z1.1 path). The reference CSV showing `Xpip=None` at idx=314 means production took a DIFFERENT path that static analysis cannot disambiguate.

---

## 2. Investigation Trace

### 2.1 Engine path at aeth idx=314 (T=03:44 2025-05-04)

Verified by reading engine source:

1. **Enter** with `cCycle=Z1`, `route.type=pink`, `Xpip=None`, `noVAcMCE=False`, `aq_num≈7.6`
2. **`init_ccycle`** (`va_processor.py:143`): no branch fires (`cCycle != None`, `cCycle=Z1` not in GVA_ZONE), returns `False`
3. **Zone dispatch** sees `cCycle=Z1` → calls `Zone12Processor.check_zone12`
4. **Zone12 Branch 1** (FrA continuation, line 132): `Xpip is None AND noVAcMCE False` → skipped
5. **Zone12 Branch 2** (Z1.1 AQH, line 148): `cCycle != 'Z1.1'` → skipped
6. **Zone12 Branch 3** (Pink Xpip=None, line 162): fires
   - `Xpip = aq_num = 7.6` (line 168)
   - `vGVAFlag = vgva_flag(...)` (line 169)
   - `VA1num = 7.6` (line 182)
   - `MaxCap += 7.6 = 7.6` (line 193)
   - **If `vGVAFlag is None` → `cCycle = "Z6"`** (line 200)
7. **Engine line 311** sees `cCycle=Z6` → calls `Zone6Processor.check_zone6`
8. **Zone6 unconditional AQH block** (line 186): if `valid_aqh` → sets `cCycle="Z1.1"`, `Xpip=inf`, `DN="FSP"`

**End state**: `cCycle=Z1.1, DN=FSP, Xpip=inf, VA1num=7.6, MaxCap=7.6` ✓ matches observed engine snapshot.

### 2.2 Production code verification

Production sets `Xpip=inf` at:
- `aqsingle.py:1207` (Zone6Check `if validAQH:` block) — verbatim equivalent to engine line 188
- `aqsingle.py:1311` (Zone6heck inline) — verbatim equivalent to engine line 168 in Case 3
- `aqsingle.py:1450` (Zone12Check Branch 2 AQH valid path)

**Engine is faithfully porting production.** No bug in the port itself.

### 2.3 Reference CSV state at idx=314

```python
{
  'cCycle': 'Z1.1',
  'DomainName': 'FSP',
  'route': {'type': 'pink', ...},
  'AQcnt': {
    'Xpip': None,    # ← MYSTERY
    'VA1num': 7.6,
    'MaxCapAQSingle': 7.6,
    'FrA': None,
    ...
  },
  'noVAcMCE': False,
}
```

**The puzzle:** `VA1num=7.6` is set ONLY by Branch 3 line 182 (Pink Xpip=None path), which requires `Xpip != None` after line 168. So Branch 3 fired and Xpip was non-None *during* that branch. Yet the snapshot shows `Xpip=None` — meaning **something AFTER Branch 3 reset it to None**.

Searched all `Xpip = None` assignments in aqsingle.py (lines 561, 569, 578, 584, 594, 717, 725, 905, 939). None of them are on the natural code path from Branch 3.

Possible explanations (all require production execution to confirm):
1. Production hit a sub-branch in `seteGvAstatus` or another helper that resets Xpip
2. The snapshot is taken at a sub-step within AQlogic, not at the end
3. Multiple AQlogic invocations per candle (e.g., MainSS + Shadow tracks) produce intermediate snapshots
4. A `VA2Validation` invocation fires (lines 578, 584, 594 reset Xpip=None) elsewhere in the pipeline

### 2.4 Discovery: `SeacrhnlockIdMagCycle` is ported correctly

Located in `va_processor.py:229` as `lock_ids`. Called correctly from `aq_single_engine.py:262` only when `cc=True` (a fresh transition occurred) AND `cCycle in _GTA_ZONE`. At idx=314 entry, engine's `cCycle=Z1` is not a new transition (already Z1 from prior candle), so `lock_ids` does not re-fire. This matches production semantics.

---

## 3. Why No Code Shipped

Multiple candidate edits considered and rejected:

| Candidate | Rejected because |
|-----------|------------------|
| `zone12_processor.py:154` — remove `Xpip=inf` on Branch 2 | Matches production line 1450 verbatim; removing breaks dozens of correct rows |
| `zone6_processor.py:188` — conditional `Xpip=inf` | Matches production line 1207 verbatim; removing breaks Z6→Z1.1 transitions |
| Add a post-Zone6 hook to reset Xpip=None | Speculative; no spec basis. Could cascade-regress 100s of rows |
| Pre-empt Branch 3's `cCycle=Z6` (line 199-200) | Affects vGVAFlag-None semantics across many rows |

**Per rule R5 (refactored behavior must match main_crypto exactly), every candidate would have introduced *behavior* not present in production.** The fix requires understanding what production *actually does* — which requires running it.

---

## 4. Recommended Next Step (B22-013)

Build a **production-side ground-truth harness**:
- Capture the exact `globalvar_instances.AQglobal` state at the START of `aqsingle.AQlogic` for aeth idx=314 (from main_crypto runtime)
- Add logging into a private copy of aqsingle.py to dump the cCycle + Xpip values at each Zone check entry/exit
- Replay the candle and capture the EXACT branch sequence production takes
- Then compare to engine's branch sequence — the diverging branch is the bug

Estimated effort: 1 session to set up harness, 1 session to capture & analyze.

---

## 5. Updated Trajectory (Revised)

Sessions 57 projection vs Session 58 reality:

| Session | Original projection | Realistic |
|---------|---------------------|-----------|
| 58 (B22-012) | 35.7% → ~42% | unchanged (35.7%) |
| 59 (B22-013) | n/a — was B22-011 | Build production ground-truth harness |
| 60 (B22-014) | n/a — was B22-010 | First engine fix informed by ground truth |

**The path to 50%+ parity requires production-side ground truth.** No further static-analysis-only sessions on Xpip/cCycle classes will be productive.

---

## 6. Files Changed

None.

---

## 7. Checklist Verification

- [x] All 4 validation layers re-run, confirmed GREEN (575 tests pass; integrity 47/47; parity unchanged 35.7%; refactor suite green)
- [x] No modification of `reference_main_crypto/modules/cycles/{__init__.py,misc/aqsingle.py}`
- [x] `main_aqsingle` did not gain any `main_crypto/aq/` imports
- [x] Phase report created (this file)
- [x] PROGRESS.md updated with Session 58 outcome
- [x] B22-013 follow-up filed
- [x] B22-012 marked complete (investigation outcome: not a fix candidate via static analysis)
