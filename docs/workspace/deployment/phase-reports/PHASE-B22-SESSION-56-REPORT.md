# Phase B22 — Session 56 Report

**Date:** 2026-05-19
**Phase:** B22 — System B Parity (action-string false positives, engine state-machine transitions)
**Session:** 56 (continuation of 55)
**Scope:** `main_aqsingle/` standalone package — Layer 3 parity against `reference_static_data_aqsingle/`

---

## 1. Executive Summary

| Metric | Session 55 (before) | Session 56 (after) | Delta |
|--------|--------------------|--------------------|-------|
| Tests passing | 572 | **575** | +3 |
| aeth full-file parity | 35.4% | **35.7%** | +0.3% |
| aeth first 130 rows | 90.0% | **100.0%** | +10.0% |
| AQcnt.Fpfa.Fpcnt diffs (full) | 486 | 473 | -13 |
| Layer 1 (pytest) | GREEN | GREEN | — |
| Layer 2 (integrity) | GREEN (47 rules) | GREEN (47 rules) | — |
| Layer 4 (parity suite) | GREEN | GREEN | — |

**Outcome:** Session 56 fixed B22-009 ('n2ndC' substring false positive) and validated the **first 130 aeth rows now hit 100% exact parity** — clean baseline through T=20:36 on 2025-05-01. Beyond row 130, remaining diffs are engine-side state-machine transition issues (B22-010, deferred), not harness action-string discriminators.

---

## 2. Files Changed

| File | Change | Lines |
|------|--------|-------|
| `main_aqsingle/tests/compare_output.py` | `has_2ndc` regex with negative lookbehind | +5/-1 |
| `main_aqsingle/tests/test_b22_tpfs_close.py` | New `TestN2ndCNotTpTrigger` class (3 tests) | +57 |
| `main_aqsingle/docs/ECC/PROGRESS.md` | Session 56 entry, Current State updates | +35 |

---

## 3. Logic Refactored — Before vs After

### 3.1 Canonical production (no equivalent — this is harness-side parsing of CSV action strings)

The 'n2ndC' / '+2ndC' distinction is purely textual in the reference CSV. Production never sees these strings — it tracks the underlying state directly via `data['Cross']['2ndCPNum']`.

### 3.2 Refactored harness — BROKEN (Session 55)

`compare_output.py:173`:

```python
has_2ndc = "+2NDC" in action_upper or "2NDC" in action_upper
```

For `action='wait RMS n2ndC'` → `action_upper='WAIT RMS N2NDC'`. The clause `"2NDC" in action_upper` returns `True` because '2NDC' is a substring of 'N2NDC'. Thus `should_add_tp=True`, an erroneous tpaction is synthesized, `process_orders` becomes non-None, `Zone3Check` Branch 3 fires, and `Fpcnt` increments once too many — cascading 13 Fpcnt + 9 GTAtype diffs through idx=129.

### 3.3 Refactored harness — FIXED (Session 56, B22-009)

```python
# "+2ndC" is a second-candle TP trigger in production (similar to TP semantics).
# B22-009: must distinguish '+2ndC' (TP trigger) from 'n2ndC' (no 2nd cross —
# a wait-state marker, NOT a TP trigger).  A naive substring 'N2NDC' would
# match the latter ('WAIT RMS N2NDC') and over-fire Fpcnt at idx=117 (T=19:15).
# Negative lookbehind: reject alphabetic prefix (so 'N2NDC' doesn't match),
# but accept '+2NDC' or '2NDC' at start-of-word.
has_2ndc = bool(re.search(r"(?<![A-Z])2NDC", action_upper))
```

Match table:

| Input action_upper | Old `has_2ndc` | New `has_2ndc` | Production semantic |
|--------------------|---------------|---------------|---------------------|
| `'TP+2NDC'`       | True          | True          | TP trigger          |
| `'2NDC'`          | True          | True          | TP trigger          |
| `'WAIT RMS N2NDC'`| **True (BUG)**| **False**     | NOT a TP trigger    |

---

## 4. Testing Report

### 4.1 Unit tests

`pytest main_aqsingle/tests/test_b22_tpfs_close.py::TestN2ndCNotTpTrigger -v` → **3 passed** (RED → GREEN).

`pytest main_aqsingle/tests/ -v` → **575 passed** (was 572; +3 net). No regressions.

### 4.2 Layer 2 integrity

47 rules pass.

### 4.3 Layer 3 parity

```
[aeth] parity: 35.7%  (1662/4661 rows exact)  total_field_diffs=11657  status=FAIL
  Top fields with most diffs:
    AQcnt.Xpip                                :  1678 rows (36.0%)
    GTAtype                                   :  1252 rows (26.9%)   ← was 1263
    AQcnt.FrA                                 :  1165 rows (25.0%)
    cMR-id                                    :   817 rows (17.5%)   ← was 819
    cMC-id                                    :   694 rows (14.9%)
    DomainName                                :   691 rows (14.8%)
    AQcnt.Fpfa.Fpcnt                          :   473 rows (10.1%)   ← was 486
```

First 130 rows: **100% exact (130/130)**.

### 4.4 Layer 4 — refactor parity suite

All previously-passing tests still pass.

---

## 5. Bugs Found and Fixed

| Bug ID | Symptom | Root Cause | Fix |
|--------|---------|-----------|-----|
| B22-009 | Fpcnt +1 over ref starting at idx=117 (T=19:15, action='wait RMS n2ndC'); cascades 13 Fpcnt + 9 GTAtype diffs through row 129 | `has_2ndc` substring match `"2NDC" in action_upper` accepted 'N2NDC' as a TP trigger | Replaced with negative-lookbehind regex `(?<![A-Z])2NDC` |

---

## 6. Non-Obvious Discoveries (→ LESSONS-LEARNED.md)

1. **`+2ndC` and `n2ndC` are opposite semantics.** Both contain '2ndC' literally but mean opposite things in the production action vocabulary. Substring matching against action strings is structurally unsafe — must use word-boundary regex with lookbehind/lookahead to distinguish prefixes.

2. **The harness-side `has_*` discriminators are accumulating a regex-discipline pattern.** Three of the last four B22 fixes (B22-005 `has_tp` for 'STP', B22-009 `has_2ndc` for 'n2ndC') were the same class of bug: naive `in` substring scan picking up unintended affixes. Going forward, every new `has_*` flag should use `re.search` with explicit boundary anchors.

3. **First-130-rows = 100% is a meaningful baseline.** This is the longest continuous-exact span achieved on aeth so far. Above this threshold, remaining diffs are not action-string discrimination but engine-side state-machine transitions — a categorically different problem requiring different tooling.

4. **Diagnostic technique: trace Fpcnt transitions across the full file.** Monkey-patching `compare_aq` to capture `(engine_Fp, ref_Fp)` per row and computing diff-jumps identified 37 distinct transition events. Of these, the dominant remaining classes are:
   - Under-fire on empty-action background-tick rows at MR1END→MR# boundaries (idx=181, 956, 1687)
   - Over-fire on subsequent TP actions when state hasn't re-synced (idx=2701, 4488)
   - cCycle misclassification (Z1.1 vs Z3 — 28 ref=Z1.1→engine=Z3 rows; cluster at idx=2575-2579)

---

## 7. Known Issues / Deferred Items

- **B22-010 (deferred):** 460 Fpcnt diffs remain in rows 131+. Engine state (`cCycle`, `DomainName`) matches reference at these rows, but `Zone3Check` Branch 3 does not fire on background-tick increments at MR-boundary transitions. Requires engine-side investigation of `active_mrmc` / `MRNumCheck` logic when stored_mr crosses from `MR1END`-derived (c_mr=4) to `MR2`-derived (c_mr=1) territory.
- 1,678 Xpip diffs (largest single class) — not investigated; possibly cascaded from the same engine state drift, but worth direct inspection.
- 28 cCycle Z1.1↔Z3 misclassifications — also engine-side, related to FrA/SvA transitions.
- B20.5 (architecture + data-flow doc), B20.6 (end-of-session SSOT) still pending from Session 52 plan.

---

## 8. Next Phase Preview

**Session 57 candidates (in priority order):**

1. **B22-010** — Engine-side Fpcnt increment on MR-boundary transitions. Strategy: trace ref idx=181 in detail (production aqsingle.py line range for Fpcnt+=1 outside the action-string trigger paths). Identify whether production fires from a periodic check or from an `active_mrmc=True` state with no explicit trigger.

2. **B22-008 (Xpip class)** — 1,678 rows. May share root cause with Fpcnt (state cascades) or be independent. Quick discriminator: check if Xpip diffs are in the same rows as Fpcnt diffs (cascade) or different rows (independent).

3. **cCycle Z1.1/Z3 misclassification** — 28 rows. Likely a FrA/SvA boundary rule edge case.

Target: aeth ≥50% full-file by end of Session 58.

---

## 9. Checklist Verification (from REFACTOR-MAIN-LOGIC-PLAN.md)

- [x] TDD: RED confirmed (13 Fpcnt + 9 GTAtype diffs in first 130 rows) before fix
- [x] GREEN confirmed after fix (0 diffs in first 130 rows; 575 tests passing)
- [x] No `print()` introduced
- [x] Type annotations on new tests
- [x] No modification of `reference_main_crypto/modules/cycles/{__init__.py,misc/aqsingle.py}`
- [x] `main_aqsingle` did not gain any `main_crypto/aq/` imports
- [x] PROGRESS.md updated
- [x] Phase report created (this file)
- [ ] LESSONS-LEARNED.md, TROUBLESHOOTING.md updates pending
