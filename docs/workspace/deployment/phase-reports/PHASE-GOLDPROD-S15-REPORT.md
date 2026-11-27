# Phase gold-prod S15 — Close-out re-audit (A, B, C) Report
> **Date:** 2026-11-21
> **Session:** gold-prod fix track S15 (plan `ECC/planning/PLAN-GOLD-PROD-FIX-20261120.md` section 7)
> **Phase Status:** COMPLETE (the re-audit is done; the grade targets of A and C are NOT reached, see section 3)
> **Author:** Claude Code + nurdinhijra

---

## 1. Executive Summary

Three independent read-only auditors (one per repo, general-purpose agents, no edits) measured each repo against G1-G11 of the hand-off, by running
the tools (ruff, ruff format, mypy, pytest with the repo's own coverage gate, an AST scan for function / file size, grep for print / except /
globals / `sys.path`) and the byte-identical gates. The lead checked two of the auditors' claims by hand (below).

| Repo | Original | Target | Re-audit | Target reached |
|---|---|---|---|---|
| A `new_main_crypto` | D+ | at least B | **B-** | NO (one notch short) |
| B `new_main_aqsingle` | C+ | at least A- | **A-** | YES (no margin) |
| C `new_main_aqset_story-` | B+ | at least A | **A-** | NO (one notch short) |

Output gates: GATE A identical (6 pairs); the 6 B CSVs through repo A identical to the canonical B (`diff -r` empty); C golden g1..g5 offline pass.

## 2. Measurements (auditor runs, python3.10)

| Metric | A | B | C |
|---|---|---|---|
| Tests (passed / skipped) | 2709 / 119 (2695 / 133 without `sr_config.py`) | 703 / 2664 (prod), 704 / 2663 (default) | 3972 / 54 (15 xfailed) |
| Branch coverage (gate) | 86.5 % (48; standalone 63.2 %) | 94.2 % (85) | 97.4 % (95) |
| ruff check | 0 with 3073 baselined violations (101 files in `quality/ruff-debt.toml`) | 0 with 905 baselined | 0, debt list empty |
| ruff format | 96 files of debt | 53 files excluded | 0 |
| mypy | 19 errors (baseline) | 0 | 0 (102 files) |
| Functions over 50 / 100 lines | 29 / 14 | 3 / 1 | 7 / 0 |
| Files over 800 lines (library) | 1 (`mag_route.py`, accepted) | 0 | 0 |
| `print()` in library code | 0 | 0 | 0 |
| Broad `except Exception` that swallows | 0 (3 broad, all logged and re-raised or recorded) | 0 | 0 |
| Mutable module flags / `global` | 0 | 0 (`RuleConfig` frozen) | 0 |
| `sys.path.insert` in the package | 1 (`static_sr_config.py`, loads `sr_config.py`) | 0 (6 in oracle-only tests) | 0 (3 in `tools/` shims) |
| Hypothesis property tests | none | 1 file | yes (`tests/test_properties.py`) |

## 3. G1-G11 and what is left

- **A (B-):** G1 / G5 / G6 / G8 / G9 / G10 MET; G2 PARTIAL (green only through the baselines), G3 PARTIAL (19 mypy errors), G4 PARTIAL (floor 48, no property tests), G7 PARTIAL (29 long functions); G11 n/a.
- **B (A-):** G1 / G4 / G5 / G6 / G8 / G9 / G10 MET; G2 PARTIAL (905 + 53 files baselined), G3 MET-to-PARTIAL (state is still `dict[str, Any]`, 172 uses), G7 PARTIAL (3 long functions, 10 static-only Processor classes), G11 PARTIAL (no writer / reader test, no Lucid id map).
- **C (A-):** G1-G6, G8-G10 MET; G7 PARTIAL (7 functions over 50 lines, max 78); G11 PARTIAL (`KNOWN_UNWRITTEN` = 59 entries now, was 79 at S4, the rest wait for operator decisions: Wave 2 flags, Ghost AMB-63).

Ranked remaining gaps (tag: M = mechanical fix, O = needs an operator decision, X = out of scope)

1. A: burn down 3073 ruff + 96 format-debt files (M); 19 mypy errors in `domain/routes` (M); coverage floor 48 -> 80 needs a small `sr_config` fixture committed or CI data (O); Hypothesis tests (M); `sys.path.insert` in `static_sr_config.py` -> `importlib` (M); 17 inline suppressions (M).
2. A: engine slices are not prefixes of the full run (`SRManager.setlines` scans all candles, a faithful port; output would change if touched) (O).
3. A: 14 functions over 100 lines vs the 12 named in `OD-S14-a-w9-leftovers`: confirm the 2 extra (candidates `F03` and `MagCrossDef` in `mag_support.py`) (M, doc).
4. B: burn down 905 + 53 (M); split `fra_hit` 109, `data_temp` 106, `check_active_mr_mc` 59 (M); typed state replacing `dict[str, Any]` (O); static-only Processor classes (O); G11 writer test + Lucid map (O); log or fail on the silent coercions in `orders_feed.py:97-105` and raise the MCMR skip at `aq_single_engine.py:410` from DEBUG to WARNING (O).
5. C: split 7 functions over 50 lines (M); 3 `tools/*.py` `sys.path` shims -> `python -m aqset_story.tools.*` (M); 3 `# type: ignore` (M); two test files over 800 lines (M); Wave 2 flags and Ghost (O); 54 skips: confirm each is repo-A data only (M).

## 4. Lead's checks of the auditors' claims

- Auditor A listed the `isDone` reference bug as still open: stale, it was removed in A-W3 (A `35e12b3`, S14 addendum); the auditor read the older docs.
- Auditor C counted 59 `KNOWN_UNWRITTEN` entries versus the 79 quoted by the plan: verified by importing the test module (59 now; 79 was the S4 figure before the S5-S8 producers).
- Auditor B reported a stale "No pyproject" line in B `README.md:16`: not found in the current file (no match for `pyproject` / `No pyproject`), not acted on.

## 5. Decision for the operator

The grade targets of A (B) and C (A) are one notch away; the gaps are mostly mechanical (ruff / format burn-down, long-function splits, `sys.path` shims) plus the operator-bound items above. Either accept the current grades as the close-out (A B-, B A-, C A-), or open a "S16 burn-down" track for the mechanical items, one repo at a time behind the same byte-identical gates.
