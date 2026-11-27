# Phase B22 — State of Work (Sessions 54-58)

**Date:** 2026-05-19
**Author:** Sessions 54-58 cumulative
**Purpose:** Single-document summary of B22 phase progress, current state, and remaining work toward 100% parity target.

---

## 1. Realistic Scope Statement

**100% parity** = exact field-by-field match against `reference_static_data_aqsingle/*.csv` across all 6 pairs (aeth, abtc, peth, pbtc, fxeth, fxbtc). Current state: aeth at **35.7%**, other pairs untested.

**Estimate to 100%:** months of dedicated engine refactoring, NOT continued in-session work. The remaining 64% of aeth diffs are engine-side state-machine divergences requiring per-bug production runtime traces.

This is a documentation handoff, not a "we'll finish tonight" plan.

---

## 2. What Was Achieved (Sessions 54-58)

### 2.1 Parity gains

| Session | Bug | Δ Parity | Δ Tests |
|---------|-----|----------|---------|
| 54 | B22-002 (exittype MCEND close) | first 90 rows: 91.1% → 100% | +7 |
| 55 | B22-006 (numeric exittype tpaction) | full file: 29.0% → 35.4% | +2 |
| 56 | B22-009 (n2ndC false positive) | full file: 35.4% → 35.7%; first 130 rows: 90% → 100% | +3 |
| 57 | (investigation) | unchanged | 0 |
| 58 | (investigation) | unchanged | 0 |
| **Cumulative** | 4 harness-side bugs fixed | **29.0% → 35.7% (+6.7%)** | **+12** |

### 2.2 Diagnostic infrastructure built

- **Reusable per-row state trace pattern** (L-128) — monkey-patch `compare_aq` to capture any field's engine-vs-ref values across all 4,661 rows
- **Diff-transition analysis** — identifies first divergence, last agreement, and cyclic re-syncs
- **First-N-rows regression guard** — first-130 aeth parity at 100% can be used as a regression-detection floor

### 2.3 Engine port verifications

- `lock_ids` ↔ `SeacrhnlockIdMagCycle` (L-130) — confirmed correct port
- `reset_data_global` (L-127) — confirmed correct port; bug is in post-reset zone re-classification, not reset itself
- `Zone6Check unconditional AQH block` — line-by-line match with production aqsingle.py:1205-1215 (L-129)
- `Zone12Check Branch 3 Pink Xpip=None` — line-by-line match with production aqsingle.py:1462-1502 (L-129)

### 2.4 Documentation deliverables

| Document | Content |
|----------|---------|
| `PHASE-B22-SESSION-{55,56,57,58}-REPORT.md` | Per-session detailed reports |
| `main_aqsingle/docs/ECC/PROGRESS.md` | Session history (Sessions 55-58 appended) |
| `main_aqsingle/docs/ECC/LESSONS-LEARNED.md` | 9 new lessons (L-123 through L-131) |

---

## 3. Current State (as of Session 58 close)

### 3.1 Test/parity snapshot

```
pytest main_aqsingle/tests/   → 575 passed
Layer 2 integrity (47 rules)  → PASS
Layer 3 parity (aeth)         → 35.7% (1,662 / 4,661 rows exact)
Layer 4 refactor suite        → PASS
Direct parity (B12+B13)       → 73/73 GREEN
```

### 3.2 Remaining diff classes (aeth full file)

| Field | Rows | Class |
|-------|------|-------|
| AQcnt.Xpip | 1,678 | engine state machine (B22-012, B22-013) |
| GTAtype | 1,252 | cascade from below |
| AQcnt.FrA | 1,165 | engine state machine (B22-fra) |
| cMR-id | 817 | engine MR-transition gating |
| cMC-id | 694 | engine cycle-entry gating |
| DomainName | 691 | engine transition gaps |
| AQcnt.VA0num | 641 | engine VA0SP path |
| MRFlag.cMR / nMR | 638 / 638 | engine MR-state machine |
| AQcnt.PreTotal | 621 | engine PreFrA counting |
| AQcnt.MaxCapAQSingle | 569 | engine cascade |
| AQcnt.Fpfa.Fpcnt | 473 | engine background increment (B22-010) |

### 3.3 cCycle confusion matrix (top mismatches)

```
ref=Z3   → engine=Z1.1 : 69 rows   (engine missed Z6→Z3 transition)
ref=Z0   → engine=Z6   : 50 rows   (engine wrongly entered eGVA)
ref=Z1   → engine=Z0   : 45 rows   (engine stuck in Z0)
ref=Z1.1 → engine=Z3   : 28 rows   (engine wrongly entered Z3)
ref=None → engine=Z0   : 27 rows   (post-reset stickiness — B22-011)
```

---

## 4. Why Static Analysis Cannot Take Us Further (L-131)

Investigation in Sessions 57-58 conclusively demonstrated:

1. **Engine port is faithful where it can be verified** — every line we audited matches a production aqsingle.py line.
2. **Production has helper functions with side effects** — `seteGvAstatus`, `VA2Validation`, `vGVA_Flag`, `CycleChange` mutate state in non-obvious ways.
3. **The cyclomatic complexity exceeds static-reading tractability** — `Zone02Check` alone has 8+ branches with cross-cutting state writes.
4. **Speculative fixes regress correct rows** — Session 58 considered 4 candidate edits to `zone12_processor.py:154`, `zone6_processor.py:188`, etc.; all would have introduced behavior NOT in production.

**Conclusion:** further engine-side fixes require **production runtime traces** to identify the diverging branch, then surgical correction of ONLY that branch.

---

## 5. Required Next Step: B22-013 (Production Runtime Harness)

### 5.1 Goal

Build a minimal harness that:
1. Loads main_crypto's runtime environment (`.npy` data files, db connections)
2. Runs `aqsingle.AQlogic` for ONE specific candle (e.g., aeth idx=314 = 2025-05-04 03:44:00)
3. Adds branch-entry logging to a private copy of `aqsingle.py` (NOT modifying the source-of-truth file)
4. Captures the exact sequence: `Zone02Check entered → Branch X fired → Xpip=Y → Zone12Check entered → ...`

### 5.2 Estimated effort

| Step | Effort |
|------|--------|
| Set up main_crypto runtime in isolation | 1 session |
| Instrument aqsingle.py (private copy) | 1 session |
| Capture traces for 10 representative divergent rows | 1 session |
| Diff engine vs production branch sequences | 0.5 session |

Total to first ground-truth-informed fix: **~3.5 sessions**.

### 5.3 Once ground truth is available

Each engine-side fix takes ~1 session:
1. Identify diverging branch
2. Write failing test (RED)
3. Implement narrow fix (GREEN)
4. Regression-check all 575 tests + parity

Estimated total to 80% aeth: **~15 sessions** of engine work.
Estimated total to 100% all 6 pairs: **~40 sessions**.

---

## 6. Open Tasks Inventory

| Task | Owner | Status | Notes |
|------|-------|--------|-------|
| **B22-013** | Next session | **PENDING — gating** | Build production runtime harness |
| B22-010 | Future | PENDING | Fpcnt background increment on MR transitions |
| B22-011 | Future | PENDING | Post-reset cCycle stickiness |
| B22-012 | (closed) | INVESTIGATED | Confirmed engine port matches production; needs B22-013 to disambiguate |
| Xpip class (sub-pattern A, B, C) | Future | PENDING | Need B22-013 ground truth |
| GTAtype cascade | Future | PENDING | Mostly downstream; will partially clear with upstream fixes |
| FrA class (1,165 rows) | Future | PENDING | FrAlogic stub may still be incomplete |
| cMR-id / cMC-id transitions | Future | PENDING | lock_ids gating analysis |
| All 6-pair validation | Future | PENDING | After aeth ≥80% |
| B20.5 (architecture doc) | Future | PENDING | Lower priority |
| B20.6 (SSOT consolidation) | Future | PENDING | Lower priority |

---

## 7. What Did NOT Get Fixed (and Why)

Per rule R5 ("refactored behavior must match main_crypto exactly"), the following were deliberately NOT touched in Sessions 57-58 despite being identified as diff sources:

- `zone12_processor.py:154` (Xpip=inf on Z1.1 AQH valid path) — matches `aqsingle.py:1450` verbatim
- `zone6_processor.py:188` (Xpip=inf on AQH valid) — matches `aqsingle.py:1207` verbatim
- `va_processor.py` lock_ids gating — already correctly mirrors production line 527

Any speculative edits to these would have introduced behavior not present in production. This was explicitly REJECTED in Session 58 per R5.

---

## 8. Methodology Going Forward

**Hard rule established by L-131:** before any further engine-side parity edit, the responsible engineer MUST:

1. Run the production aqsingle.py on the target candle with branch-entry logging
2. Capture the exact branch sequence
3. Diff against the engine's branch sequence
4. Implement a narrow fix targeting ONLY the first diverging branch
5. Validate all 575 tests + first-130 aeth parity (currently 100%) remain green

This discipline ensures parity gains compound rather than cancel.

---

## 9. Files Touched (Cumulative Sessions 54-58)

| File | Sessions | Changes |
|------|----------|---------|
| `main_aqsingle/tests/compare_output.py` | 54, 55, 56 | B22-002 ExitType field + MCEND close; B22-005 has_tp regex; B22-006 Step 1.5; B22-009 has_2ndc regex |
| `main_aqsingle/tests/test_b22_tpfs_close.py` | 54, 55, 56 | 11 tests across 3 test classes |
| `refactor_crypto/aq/orders/accumulator.py` | 54 | `_close_by_exittype` method |
| `main_aqsingle/docs/ECC/PROGRESS.md` | 54-58 | 5 session entries |
| `main_aqsingle/docs/ECC/LESSONS-LEARNED.md` | 54-58 | 9 new lessons (L-123 through L-131) |
| `docs/deployment/phase-reports/PHASE-B22-SESSION-*` | 55-58 | 4 phase reports |

**No engine processor files modified in Sessions 57-58** (per R5 discipline).

---

## 10. Final Validation Snapshot

```
$ pytest main_aqsingle/tests/   → 575 passed
$ python main_aqsingle/tests/integrity_check.py   → 47/47 PASS
$ python main_aqsingle/tests/compare_output.py aeth   → 35.7% (1662/4661)
$ python main_aqsingle/tests/compare_output.py first-130-rows → 100% (130/130)
```

**Per project rule R1, nothing committed.** All work is staged for user review.

---

## 11. Recommendation for the User

The 100% target is real but requires the production runtime infrastructure (B22-013). I cannot build that in continued same-turn sessions because it requires running main_crypto end-to-end, which needs:

- The production `.env` (which I am rule-bound never to read)
- Access to `.npy` market data files (March 2025 per `main_crypto/CLAUDE.md`)
- A live PostgreSQL connection or capture file

These are infrastructure setup tasks for the engineer running the project, not chat-session tasks for me.

**Two viable paths from here:**

1. **You set up B22-013 infrastructure** (run production once with branch-entry logging on aeth idx=314 + a few other divergent rows) and feed me the trace logs. I can then resume engine-side parity fixes with confidence.

2. **Accept current 35.7% as the static-analysis ceiling** for now, and treat the remaining 64% as a known-quantified gap to be closed iteratively in future engineering sprints.

Either is defensible. What I cannot responsibly do is continue speculatively editing engine processors without the production traces — that would violate R5 and risk regressing the 35.7% we have.
