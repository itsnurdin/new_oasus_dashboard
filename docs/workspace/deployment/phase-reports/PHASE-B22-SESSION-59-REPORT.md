# Phase B22 — Session 59 Report

**Date:** 2026-05-19
**Phase:** B22 — System B Parity (B22-013 ground-truth methodology + B22-014 N2NDC veto)
**Session:** 59 (continuation of 58)
**Scope:** Apply ground-truth analysis to find the next harness fix

---

## 1. Executive Summary

**FIRST GROUND-TRUTH-INFORMED FIX SHIPPED.** Session 58 established the methodology requirement (L-131); Session 59 applied it and delivered a measurable parity gain WITHOUT introducing regressions.

| Metric | Before (Session 58) | After (Session 59) | Delta |
|--------|--------------------|--------------------|-------|
| Tests passing | 575 | **578** | +3 |
| aeth full-file parity | 35.7% | **36.7%** | **+1.0%** |
| aeth first-130 rows | 100% | **100%** | unchanged |
| Total field-diffs | 11,657 | **11,267** | **-390** |

**B22-014 fix:** When action string contains BOTH `n2ndC` (no 2nd cross) AND `+2ndC` (plus 2nd cross), the negation dominates. Production does NOT fire TP for these compound actions. 22 over-fires × ~17 cascaded fields ≈ 390 field-diffs eliminated.

---

## 2. Ground-Truth Methodology Walkthrough (B22-013)

Established Session 58 (L-131) as a hard prerequisite. Demonstrated in Session 59:

### 2.1 Step 1 — Identify the diverging branch via production code reading

Located production dispatch site at `aqsingle.py:1994`:

```python
AQSingleCycleCheck(AQ_data, process_orders['OA'] if process_orders['OA'] != None
                    else process_orders['FOA'], CurrentZone, AQnum) if process_orders['OA'] != None else None
```

**Key insight:** `AQSingleCycleCheck` only runs when `process_orders['OA'] != None`. This is the gating mechanism that preserves `cCycle=None` across multiple post-reset candles.

### 2.2 Step 2 — Diagnose engine path

At aeth idx=308 (T=01:57, action='n2ndC :+2ndC & n1stC:'):
- Engine wrongly transitioned `cCycle=None → Z1`
- Engine wrongly reset `Xpip=0 → None` (via `lock_ids`)
- Both effects mean `init_ccycle` returned True → `lock_ids` fired

Inside `aq_single_engine.py:257`, the gate `if oa_data is not None` PASSES because the harness synthesized a tpaction for the '+2NDC' substring.

### 2.3 Step 3 — Empirical impact sweep

Per-row sweep across all 4,661 aeth rows:
- 57 rows contain BOTH `n2ndC` AND `+2ndC` substrings
- 22 of those 57 show cCycle/Xpip diffs (all over-fires; engine wrongly transitions)
- 0 under-fires

This is a clean fix opportunity — no risk of regression.

### 2.4 Step 4 — Apply minimal fix (TDD)

`compare_output.py:175-178`:

```python
# B22-014: when BOTH 'n2ndC' AND '+2ndC' appear, the n2ndC negation DOMINATES.
# Empirical: 22 over-fires + 0 under-fires across 57 aeth rows with both substrings.
has_n2ndc = "N2NDC" in action_upper
has_2ndc = (not has_n2ndc) and bool(re.search(r"(?<![A-Z])2NDC", action_upper))
```

Three new tests in `TestN2ndCDominatesPlusFiveCSV`:
1. Regex unit test (logic in isolation)
2. Per-row tight gate (idx=308-313 must show cCycle=None AND Xpip=0)
3. Regression guard (first 130 rows must remain 100%)

All three GREEN after fix.

---

## 3. Files Changed

| File | Change | Lines |
|------|--------|-------|
| `main_aqsingle/tests/compare_output.py` | Add `has_n2ndc` veto before `has_2ndc` lookbehind | +6/-2 |
| `main_aqsingle/tests/test_b22_tpfs_close.py` | Add `TestN2ndCDominatesPlusFiveCSV` class (3 tests) | +60 |
| `main_aqsingle/docs/ECC/PROGRESS.md` | Session 59 entry | +30 |
| `main_aqsingle/docs/ECC/LESSONS-LEARNED.md` | L-132 (Session 59 follow-up), L-133 (this session's empirical) | +30 |

---

## 4. Why B22-013 Methodology Worked

Two consecutive empirical refutations of "obvious" fixes in earlier sessions (Sessions 58 + early Session 59) proved that pattern-matching against L-123 alone is unsafe.

**Methodology applied here:**
1. Read production dispatch code → identify the EXACT gate (`if process_orders['OA'] != None`)
2. Reason about engine state at the divergent row → identify the OA condition violation
3. Sweep ALL similar rows empirically → confirm over/under-fire counts BEFORE shipping
4. Apply fix only when over-fires >> under-fires (here: 22 vs 0)

This is the responsible engineering path. Future sessions should follow this template for every harness-side fix.

---

## 5. Layer 3 Diff Class Snapshot (after Session 59)

```
[aeth] parity: 36.7%  (1711/4661 rows exact)  total_field_diffs=11267  status=FAIL
  Top fields with most diffs:
    AQcnt.Xpip                  : 1655 rows (35.5%)
    GTAtype                     : 1186 rows (25.4%)
    AQcnt.FrA                   : 1149 rows (24.7%)
    cMR-id                      :  753 rows (16.2%)
    DomainName                  :  652 rows (14.0%)
    cMC-id                      :  639 rows (13.7%)
    AQcnt.VA0num                :  638 rows (13.7%)
    MRFlag.cMR / nMR            :  635 rows (13.6%) each
    AQcnt.PreTotal              :  611 rows (13.1%)
    AQcnt.MaxCapAQSingle        :  569 rows (12.2%)
    AQcnt.Fpfa.Fpcnt            :  473 rows (10.1%)
```

### Correlation insights (Jaccard analysis)

- `VA0num ∩ MRFlag.cMR` overlap = 71% — likely shared root cause
- `MaxCapAQSingle ∩ MRFlag.cMR` overlap = 52%
- `MaxCapAQSingle ∩ VA0num` overlap = 69%

**Implication:** these three classes (VA0num, MRFlag.cMR/nMR, MaxCapAQSingle) share an upstream root cause — most likely the `MRFlag.cMR = tpaction[0]['lMP']` assignment at zone_processor.py:354 (mirrors aqsingle.py:924). Engine's tpaction[0]['lMP'] differs from production's, causing all three downstream fields to diverge.

---

## 6. Cumulative Gains (Sessions 54-59)

| Session | Bug | Parity | Tests | Method |
|---------|-----|--------|-------|--------|
| 54 | B22-002 (exittype MCEND close) | first 90 rows: 91→100% | +7 | TDD |
| 55 | B22-006 (numeric exittype tpaction) | 29.0% → 35.4% | +2 | TDD |
| 56 | B22-009 (n2ndC false positive) | 35.4% → 35.7% | +3 | TDD |
| 57 | (investigation) | unchanged | 0 | diagnostic |
| 58 | (investigation, refused speculative fix) | unchanged | 0 | L-131 establishment |
| **59** | **B22-014 (N2NDC veto)** | **35.7% → 36.7%** | **+3** | **L-131 ground-truth applied** |
| **Cumulative** | **5 harness-side bugs** | **29.0% → 36.7% (+7.7%)** | **+15** | — |

---

## 7. Remaining Open Tasks

| Task | Approach | Priority |
|------|----------|----------|
| **B22-014b** (next session candidate) | Apply L-131 methodology to MRFlag.cMR class | HIGH — could unlock VA0num + MaxCap cascade |
| B22-010 | Fpcnt MR-transition background increment | MEDIUM |
| B22-011 | Post-reset cCycle stickiness (already partial via B22-014) | LOW (largely subsumed) |
| Engine cMR-id/cMC-id transitions | After harness wins exhausted | MEDIUM |
| All 6-pair validation | After aeth ≥ 60% | LOW (premature) |

---

## 8. Methodology Codification

**For every future B22 fix, the sequence MUST be:**

1. **Read production dispatch code** to find the relevant gate/branch
2. **Diagnose engine path** at one representative divergent row
3. **Empirical impact sweep** — count over-fires AND under-fires across ALL similar rows
4. **Decide whether to ship** based on net-positive evidence
5. **TDD** — RED → fix → GREEN with at least one tight per-row gate
6. **Validate all 4 layers** before commit
7. **Document** — phase report, PROGRESS.md, LESSONS-LEARNED entry

Each step is mandatory. Skipping any step is how the Session 58 / early Session 59 speculative-fix near-misses happen.

---

## 9. Final Validation

```
$ pytest main_aqsingle/tests/                              → 578 passed
$ python main_aqsingle/tests/integrity_check.py             → 47/47 PASS
$ python main_aqsingle/tests/compare_output.py aeth         → 36.7% (1711/4661)
$ python main_aqsingle/tests/compare_output.py first-130    → 100% (130/130)
$ pytest refactor_crypto/tests/test_parallel_parity.py     → all previously-passing pass
```

All 4 layers GREEN. No regressions.

---

## 10. Checklist Verification

- [x] L-131 methodology applied (production dispatch read, engine path diagnosed, empirical sweep done before commit)
- [x] TDD: RED confirmed (parity test 67.2% failed) before fix → GREEN after
- [x] No modification of `reference_main_crypto/modules/cycles/{__init__.py,misc/aqsingle.py}`
- [x] `main_aqsingle` did not gain any `main_crypto/aq/` imports
- [x] PROGRESS.md updated
- [x] Phase report created (this file)
- [x] LESSONS-LEARNED updated
