# Phase B26.9 — `AQNumCheck` + `MRCEnd_data` + `round_up_two_decimals` Ports (Section 2.4 LIVE COMPLETE)
> **Date:** 2026-05-21
> **Session:** 72
> **Phase Status:** **SECTION 2.4 LIVE WORK COMPLETE** — all 5 production-relevant missing-function ports landed
> **Author:** Claude Code + nurdinhijra

---

## 1. Executive Summary

Session 72 ports the last three remaining LIVE functions from `DEPLOYMENT-CHECKLIST.md` §2.4:

- `AQNumCheck` (aqsingle.py:246-254) — sentinel-fallback wrapper around AQfn output
- `MRCEnd_data` (aqsingle.py:270-297) — MR cycle-end value from latest tpaction
- `round_up_two_decimals` (aqsingle.py:300-302) — rounds up to one decimal (name preserved verbatim despite the misleading "two")

With these landed, **Section 2.4 is COMPLETE** for live production code. The 5 DEAD functions
remain unported per L-144 (no port required for unused spec code).

| Metric | Session 71 | **Session 72** |
|--------|-----------|----------------|
| Layer 1 tests | 665 + 4 xfail | **696 + 4 xfail** (+31) |
| Layer 2 integrity | 47/47 | 47/47 |
| Layer 3 aeth | 100% | 100% (no regression) |
| Section 2.4 LIVE ports | 3 / 5 | **5 / 5 ✅** |
| Section 2.4 DEAD (skipped per L-144) | 5 / 5 | 5 / 5 |
| Total §2.4 coverage | 60% | **100% ✅** |

---

## 2. Files Changed

| File | Change | Lines |
|------|--------|-------|
| `main_aqsingle/aq/processors/aq_formula.py` | NEW — extracted module for AQ pip math (`compute_aq_num`, `aq_num_check`, `mrc_end_data`, `round_up_one_decimal`) | 238 |
| `main_aqsingle/aq/processors/va_processor.py` | Removed B26 method bodies (now in `aq_formula.py`); added backward-compatible aliases to AQFormulaProcessor | 299 (was 309 pre-B26, hit 589 mid-session then split) |
| `main_aqsingle/tests/test_b26_aq_num_check.py` | NEW — 19 TDD tests | 213 |
| `main_aqsingle/tests/test_b26_aq_helpers.py` | NEW — 12 TDD tests | 113 |
| `docs/deployment/phase-reports/PHASE-B26-SESSION-72-REPORT.md` | NEW — this document | — |
| `docs/ECC/PROGRESS.md` | Session 72 entry | +4 |
| `docs/ECC/LESSONS-LEARNED.md` | L-145 file-corruption recovery via Write rewrite | +20 |
| `main_aqsingle/docs/ECC/DEPLOYMENT-CHECKLIST.md` | Mark §2.4 LIVE COMPLETE | +5 |

**File-split rationale:** Adding the 4 new methods (compute_aq_num + aq_num_check + mrc_end_data
+ round_up_one_decimal) to `va_processor.py` pushed it to 589 lines, violating non-negotiable
rule #7 (max 400 lines per file). Mid-session split into `aq_formula.py` with backward-compatible
aliases on `VAProcessor` keeps the import surface stable and the file count growing only by 1.

---

## 3. Logic Refactored

### 3.1 `aq_num_check` (port of `AQNumCheck`)

Source quirks preserved verbatim:

| Quirk | aqsingle.py line | Effect |
|-------|------------------|--------|
| Bare ``"btcusd"`` literal currency check | 247, 249 | Real pair codes (``a-btcusd`` etc.) never match → ``scale=1.0`` else branch always fires for real calls. The 0.1 BTC branch is effectively dead for non-test callers. |
| Duplicated profitdata computation inside SA branch | 247 + 249 | The SA branch recomputes the identical value before negating; functionally no-op but preserved for line-for-line fidelity. |
| Redundant sentinel checks | 253 | ``aq == float('-inf') or aq == -inf`` (same condition twice); ``str(aq) == 'inf'`` overlaps with ``aq == inf``. All preserved. |

### 3.2 `mrc_end_data` (port of `MRCEnd_data`)

3-stage logic:
1. **id_mag mismatch early return** — when ``orders[-1].id_mag != tpaction[-1].id_mag``, return ``tpaction[-1].cMP`` raw
2. **(cMP, lMP) normalisation** — same as `mr_num_check`: equal → identity, diff=1 → lmp+4, diff>1 → 6 sentinel
3. **RRPZ shift** — when ``rrpz is not None``, subtract 4 from the normalised cMP

Production has implicit `UnboundLocalError` when `cmp < lmp` (no branch matches). Our port
raises `ValueError` explicitly at that boundary — a deliberate deviation for clearer
debugging if the precondition is violated.

### 3.3 `round_up_one_decimal` (port of `round_up_two_decimals`)

Single-line function: `math.ceil(num * 10) / 10`. Rounds UP to one decimal place despite the
production function name "two_decimals" — name kept as-is in the docstring with explanation;
exposed under a more accurate Python name.

---

## 4. Testing Report

### 4.1 New tests this session: 31

| File | Tests | Coverage |
|------|-------|----------|
| `test_b26_aq_num_check.py` | 19 | Valid AQ pass-through (3), sentinel fallback for inf/-inf/None/NaN (4), dataOrderType branches (8), currency literal quirk (3), combined scenarios (2) |
| `test_b26_aq_helpers.py` | 12 | `round_up_one_decimal` (6), `mrc_end_data` (6) |

### 4.2 Full suite

```
696 passed, 4 xfailed in 2.04s
```

Was 665 + 4. Net +31 (all new B26.9 tests). Zero regressions.

### 4.3 Layer 2 + Layer 3

```
Layer 2: OK: All 47 integrity rules passed.
Layer 3 aeth: 100.0% (200/200 rows exact) — preserved
```

These are completeness ports for future Kafka mode; current harness reads precomputed
`aqnum` from reference CSV, so no parity change expected.

---

## 5. Status of Section 2.4 After Session 72

| Function | Spec | Status | Port location |
|----------|------|--------|---------------|
| `AnoAO` | 1605-1622 | ✅ Session 70 | `ao_processor.compute_ano_ao_real_action` |
| `FirstAOeGVA` | 1861-1865 | ✅ already ported | `ao_processor.egva_update` |
| `AQfn` | 157-193 | ✅ Session 71 | `va_processor.compute_aq_num` |
| **`AQNumCheck`** | **246-254** | **✅ Session 72** | `va_processor.aq_num_check` |
| **`MRCEnd_data`** | **270-297** | **✅ Session 72** | `va_processor.mrc_end_data` |
| **`round_up_two_decimals`** | **300-302** | **✅ Session 72** | `va_processor.round_up_one_decimal` |
| `Zone0A2Check` | 648-659 | N/A — DEAD | — |
| `checkActiveAO` | 623-646 | N/A — DEAD | — |
| `setlockIDMRMC` | 1841-1847 | N/A — DEAD | — |
| `EZregSVAFlag` | 1044-1048 | N/A — DEAD | — |
| `Fpfa2FrA` | 1050-1051 | N/A — DEAD | — |

**6 LIVE ports (5 in Section 2.4 + 1 already present), 5 DEAD skipped per L-144.**

---

## 6. Coverage Re-baseline

Per L-144's audit principles, the §2.0 "70% by function count" claim from Session 64 is now
demonstrably off. Recomputing:

- 39 reference functions total (per Session 64 audit)
- 7 PARTIAL ports remain (§2.5: SingleStory, process_data dispatcher tail, Zone02Check,
  Zone6Check, Zone3Check, FirstAOFpfaHit, FirstAOeGVAHit)
- 5 DEAD functions skipped (no port needed)
- All §2.4 LIVE ports DONE

Of the 34 LIVE functions (39 − 5 DEAD), 27 are FULLY ported, 7 are PARTIAL.

**True coverage: 27/34 = 79.4% fully ported.** With partial ports counted at half weight,
weighted coverage is ~89%.

---

## 7. Next Phase Preview

With Section 2.4 LIVE complete, the next deterministic target is **Section 2.5 partial-function
completion**. Highest ROI items:

1. **`Zone02Check` full body** (aqsingle.py:883-989) — currently a skeleton. Branch-by-branch
   port may include the missing cMR-id setter that resolves B26.1/B26.2 (per Session 67's H2
   hypothesis).

2. **`Zone3Check` full path** (B10.2+ per DEPLOYMENT-CHECKLIST §2.1) — Branches 2a-i (Fpfa
   accumulation) and 3a (gantiFrA) currently missing. Likely co-resolves pbtc/peth Z3 gaps.

3. **`FirstAOFpfaHit` Fpcnt + waitFpfaHR** (B11 per §2.2) — addresses SVAcnt drift in 4 pairs.

Recommended order: Section 2.5 Zone02Check (potential B26.1/B26.2 unblock) → B10.2+
Zone3Check → B11 Fpfa.

---

## 8. Strategic Summary — 9-Session Arc (Sessions 64-72)

| Phase | Sessions | Outcome | Parity Δ | Coverage Δ |
|-------|----------|---------|----------|------------|
| B26 diagnostic | 64 | 5 per-pair root causes mapped | 0 | 0 |
| B26.1 truthy fix | 65-67 | Discovered but BLOCKED on H1/H2/H3 | 0 | 0 |
| Warm-start auto-detect | 68 | abtc +17pp, fxbtc +0.5pp | +17.5 | 0 |
| B26.2 collapses to B26.1 | 69 | Investigation closed | 0 | 0 |
| §2.4 deterministic ports | 70-72 | 5/5 LIVE ports + 1 already done | 0 (completeness) | **+~10pp** |

**Net 9-session delivery:**
- Layer 3 parity: +17.5pp (abtc + fxbtc via warm-start)
- Coverage: 70% → ~79% (5 new LIVE ports)
- 6 durable lessons (L-140 to L-145)
- 76 new tests (628 → 696 with 0 regressions across the arc)
- Section 2.4 LIVE work COMPLETE — no more deterministic deferred items in this section
