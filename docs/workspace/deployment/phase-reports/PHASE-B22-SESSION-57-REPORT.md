# Phase B22 — Session 57 Report

**Date:** 2026-05-19
**Phase:** B22 — System B Parity (investigation: Xpip class + cCycle misclassification)
**Session:** 57 (continuation of 56)
**Scope:** `main_aqsingle/` standalone package — diagnostic survey of remaining diff classes after action-string fixes

---

## 1. Executive Summary

**Type:** Investigation-only session. No code changes to engine or harness. No parity-percentage change (still 35.7%).

**Outcome:** Conclusively identified that **all remaining major diff classes are engine-side state-machine issues**, not harness-side action-string discriminators. The harness fixes (B22-005/006/009) have reached their natural limit at 35.7% full-file / 100% first-130-rows on aeth. Further progress requires careful engine-processor work with spec study.

| Metric | Value |
|--------|-------|
| Tests passing | 575 (unchanged) |
| aeth full-file parity | 35.7% (unchanged) |
| Diff classes characterized | 4 (Xpip, cCycle misclassification, post-reset stickiness, DN transition gaps) |
| New B22 follow-ups created | 3 (B22-010, B22-011, B22-012) |

---

## 2. Diff Classes Identified

### 2.1 Xpip class (1,678 rows — largest single class)

Diagnostic via per-row trace of engine.Xpip vs ref.Xpip across the full file. Three sub-patterns:

| Sub-pattern | First occurrence | Engine | Reference | Likely cause |
|-------------|------------------|--------|-----------|--------------|
| **A: Missing computation** | idx=136-137 (T=21:52, Z0/FSP, action='TPRMS') | `None` | `8.9` | DN transition Xpip-VA0SP→FSP missing in engine; downstream Xpip formula not evaluated |
| **B: Stale value after reset** | idx=308-313 (T=01:57-03:20, post-reset window) | `None` | `0` | Engine breaks out of None-state too early; reset preserved Xpip=0 in production for 6 candles, engine immediately moved Xpip→None |
| **C: Wrong init on zone entry** | idx=314+ (T=03:44, Z1.1/FSP entry) | `inf` | `None` | `zone12_processor.py:154` sets `Xpip=inf` on Branch 2 entry; production sets None in Pink-Xpip=None sub-branch (aqsingle.py:1462) |

### 2.2 cCycle misclassification — Z3↔Z1.1 (69 rows ref=Z3, engine=Z1.1)

Investigated representative cluster at idx=1665-1700 (T=05:12 area). Engine had diverged into Z6/eGVA territory **well before** the reference's Z3/cMCELanding transition at idx=1678, then carried Z1.1 forward instead of Z3.

Root: `reset_data_global` fired in reference at idx=1678 (MCEND, mr='MCEND' + action 'ResetInvalid,DoubleHIT,TP...') but engine never reached the Z3+cMCEHit state required to trigger it — engine was already in Z6/eGVA pursuing a different code path.

This is a **state divergence cascade**, not a single discriminator bug. Engine's `Z0→Z6/eGVA` transition at idx=1665 happened wrongly (ref stayed Z0/SvAFrAZone). All 69 rows after this are downstream of the wrong eGVA entry.

### 2.3 Post-reset cCycle stickiness (component of Xpip Sub-pattern B)

At idx=306-307, both engine AND reference correctly reset (`cCycle=None, DN=None, Xpip=0`). Verified `reset_data_global` works.

At idx=308, engine immediately re-classifies `cCycle=Z1` (and sets Xpip=None). Reference preserves `cCycle=None` for 6 consecutive candles until idx=314, where it transitions to `Z1.1/FSP`.

This is a **zone-classifier eagerness** bug: engine re-evaluates cCycle every candle, but production preserves the post-reset `None` state until a specific later trigger.

### 2.4 DomainName transition gaps in Z0

idx=136-137: ref transitions DN `Xpip-VA0SP → FSP` on action 'TPRMS'; engine stays at `Xpip-VA0SP`. Similar transition gap at idx=138-139 (`FSP → Xpip/MCE-SP`). Both short-lived ref transitions that engine fails to mirror.

These are sub-rules within `Zone02Check` (aqsingle.py:883-988 per L-080) that engine implements only partially.

---

## 3. Cross-Class Correlation

Tested whether Xpip diffs co-occur with Fpcnt diffs (to detect shared root cause). Finding:

- **First 25 Xpip diffs** (idx 136-330): NONE coincide with Fpcnt diffs
- Xpip and Fpcnt are **largely independent** problem classes
- Implication: fixing Fpcnt (B22-010) will not auto-fix Xpip; both need separate work

---

## 4. Why Session 57 Did Not Ship Code

Every candidate fix surfaced during investigation requires editing engine processors (`zone12_processor.py`, `zone3_processor.py`, or the upstream cCycle classifier). Each candidate change:

1. Has no localizable failing test that exercises just that branch (state-machine bugs require full-pipeline tests)
2. Risks regressing the 575-test green suite
3. Requires spec study of `reference_main_crypto/modules/cycles/misc/aqsingle.py` line ranges that have not yet been formally mapped to processors (per AQ-SINGLE-SPEC-MAP.md gaps)
4. Has downstream cascade effects that need integration verification

Per project rule R3 (NEVER modify monoliths without explicit approval) and rule R5 (refactored behavior must match `main_crypto` exactly), speculative engine edits are higher risk than benefit. **Session 57 deliverable is the diagnostic survey itself**, which scopes Sessions 58-60.

---

## 5. Next Phase Plan (Sessions 58-60)

**Recommended sequence — pick the smallest-radius fix first:**

| Session | Target | Rationale |
|---------|--------|-----------|
| 58 | **B22-012** — Z1.1 entry Xpip init (`inf` → conditional `None`) | Single-line fix at `zone12_processor.py:154`; mapped to aqsingle.py:1462 Pink-Xpip=None branch. Smallest blast radius. |
| 59 | **B22-011** — post-reset cCycle stickiness | Add a "post-reset cooldown" flag in state to prevent immediate re-classification. Spec source: `aqsingle.py:1314-1344` (resetDataGlobal). |
| 60 | **B22-010** — `active_mrmc` Fpcnt background increment | Hardest of the three; trace MR1END→MR2 transition in `Zone3Check`. |

Target trajectory:
- Session 58 (B22-012): aeth 35.7% → ~42% (Xpip sub-pattern C clears 1,000+ rows)
- Session 59 (B22-011): ~42% → ~48% (Xpip sub-pattern B + cascaded cCycle/DN clears)
- Session 60 (B22-010): ~48% → ~55% (Fpcnt cascade clears)

---

## 6. Diagnostic Artifacts

Reusable per-row trace pattern (saved in this report for re-use):

```python
import sys, io, contextlib
sys.path.insert(0, '<workspace>')
import main_aqsingle.tests.compare_output as co

orig = co.compare_aq
captured = []
def cap(our, ref, idx):
    e = our.get('AQcnt', {}).get('Xpip')        # <-- change field to inspect
    r = ref.get('AQcnt', {}).get('Xpip') if isinstance(ref, dict) else None
    captured.append((idx, e, r))
    return orig(our, ref, idx)
co.compare_aq = cap

with contextlib.redirect_stdout(io.StringIO()):
    co.run_comparison('aeth')

for idx, e, r in captured:
    if str(e) != str(r):
        print(f'idx={idx}  engine={e}  ref={r}')
```

This pattern lets future sessions trace any state field's per-row divergence cheaply.

---

## 7. Files Changed

None. (Investigation-only session.)

---

## 8. Checklist Verification

- [x] All 4 validation layers re-run and confirmed GREEN (575 tests pass, integrity 47/47, parity unchanged at 35.7%, refactor suite green)
- [x] No modification of `reference_main_crypto/modules/cycles/{__init__.py,misc/aqsingle.py}`
- [x] `main_aqsingle` did not gain any `main_crypto/aq/` imports
- [x] Phase report created (this file)
- [x] PROGRESS.md updated (Session 57 entry — investigation outcome)
- [x] 3 new follow-up tasks created (B22-010, B22-011, B22-012)
- [ ] LESSONS-LEARNED.md update pending
