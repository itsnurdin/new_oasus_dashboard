# Phase gold-prod S11 — System B state + tests (B-W9..B-W11) Report
> **Date:** 2026-11-21
> **Session:** gold-prod fix track S11 (plan `ECC/planning/PLAN-GOLD-PROD-FIX-20261120.md`, hand-off `AUDIT-2026-11-20-GOLD-PROD-HANDOFF.md` section 7)
> **Phase Status:** COMPLETE (B-W9, B-W10, B-W11)
> **Author:** Claude Code + nurdinhijra

---

## 1. Executive Summary

Wave 3 of the gold-prod track is quality only: no output row of System B may change. S11 first built a safety net that runs without repo A
(B-W11: the whole September 2026 input and the expected output per row, proven equal to repo A's canonical B CSV in every cell), then made the
engine's dispatch explicit (B-W10: AO rule table + an 81-cell rule matrix with documented no-ops and a warning for dropped orders), then started
the typed state (B-W9: three typed views of the state dict, a `StateDelta` with one writer, six rules moved to pure functions). After every
commit the 6 B CSVs regenerated through repo A were byte-identical.

| Metric | Before | After |
|--------|--------|-------|
| Tests passing (standalone, oracle repos absent) | 289 | 703 (`--engine-preset=prod`) / 704 (default) |
| Tests skipped | 2663 | 2663 / 2664 |
| Standalone branch coverage | 70.9 % (floor 60) | 94.1 % (floor 85) |
| B output (6 Sept CSVs via repo A) | canonical | byte-identical |
| ruff debt / mypy | 915 / 0 | 905 / 0 |
| Phase status | TODO | COMPLETE |

---

## 2. Objectives

- [x] B-W11 (B-15): scenario tests per zone independent of the oracle, table-driven from the sheet; suite under PROD and ORACLE_PARITY; coverage >= 80 % standalone.
- [x] B-W10 (B-19, B-20): rule matrix cycle x zone x path with a handler or a documented no-op per cell; structured warning when the AO path drops orders.
- [x] B-W9 (B-02, B-10): typed sub-states `AQCounters`, `EGVAState`, `RouteState` with a legacy adapter; rules return a `StateDelta` applied in one place; one processor per commit. Done for every processor (AST guard `tests/test_bw9_no_direct_writes.py`).

---

## 3. Files Changed (repo B `new_main_aqsingle`)

| File | Type of Change | Notes |
|------|---------------|-------|
| `tests/fixtures/sept2026/*` | ADDED | raw A rows (6 charts), AQnum hardcodes, expected B per row and preset, sheet Single Story table + README |
| `tests/scenarios/replay.py`, `build_fixture.py` | ADDED | runner loop without repo A; fixture builder with the canonical-CSV proof and `--check` |
| `tests/test_bw11_month_scenarios.py` | ADDED | month byte-identical per chart and preset; 247 sheet labels per zone; cycle coverage |
| `tests/conftest.py`, `.github/workflows/ci.yml`, `pyproject.toml` | MODIFIED | `--engine-preset`, CI matrix over both presets, coverage floor 85 |
| `aq/engine/ao_dispatch.py`, `aq/engine/rule_matrix.py`, `docs/architecture/rule-matrix.md` | ADDED | AO rule table, rule matrix, generated doc |
| `aq/state/sub_states.py`, `aq/state/delta.py` | ADDED | typed views, `StateDelta`, `apply_delta` |
| `aq/processors/aq_totals.py` | ADDED | PreTotal / PostTotal rules |
| `aq/engine/aq_single_engine.py`, `aq/processors/{va,ao,zone3}_processor.py` | MODIFIED | migrated rules + wrappers; engine `_apply` |
| `tests/test_bw9_*.py`, `tests/test_bw10_rule_matrix.py` | ADDED | round trip, delta rebuild, differential tests vs frozen copies |

---

## 4. Logic Refactored — Before vs After

### 4.1 AO path
Before: five `if` blocks inline in `AQSingleEngine._ao_path` (aqsingle.py:2055-2079). After: `AO_RULES` (same order, same guards) over an
`AoTick` that freezes cCycle / Xpip / setPrioTimestamp at the start of the tick, as the monolith's locals did; a rule's `StateDelta` is applied
before the next rule runs. New: a WARNING per pair / cell / cycle day when open orders meet a cell without a rule.

### 4.2 State writes
Before: every rule wrote into the nested state dict. After (migrated rules): the rule reads a typed view, returns a `StateDelta`; the engine
applies it in `_apply` (`apply_delta` is the only writer). The legacy methods remain as wrappers because the oracle tests call them.
`lock_ids` now reads every value before it writes (all-or-nothing on malformed input; the replay feed never produces that input).

---

## 5. Testing Report

- Standalone suite: 607 passed / 2664 skipped (`--engine-preset=prod`), 608 passed / 2663 skipped (default ORACLE_PARITY), coverage 89.5 %.
- B gate: `gen_full_columns_csv.py --out <scratch>` then `diff -r -x README.md data_source/rows_sept_nmc_newaq_full_B <scratch>` = identical after
  each of the 8 code commits.
- Fixture proof: `python3.10 -m tests.scenarios.build_fixture --check` = 0 differing cells, committed files equal a fresh build.
- Mutation check: disabling `PostMceCounter.sp_ordinal` makes the month test fail with chart + time (peth 5 Sep 01:42 ...).

---

## 5b. Bugs Found and Fixed (independent python review of the S11 range, no CRITICAL / HIGH; B `f245b73`)

- `delta_to` skipped a leaf whose value compared equal but printed differently (-0.0 vs 0.0, (1,) vs (True,)); now it compares the text too
  (pinned: a -0.0 preAQ total is written as the legacy assignment did).
- Migrated rules read everything before they write, so a raising rule leaves the state untouched where the dict code could leave half a write
  (e.g. PreTotal written, then PostTotal `+= None`). Kept as a deliberate change, documented in `aq/state/delta.py`, pinned by a test. It
  matters only for the runner's `B_error` "go on after a raised row" path; PROD raises on no September row.
- `fpfa_progress_delta` built the typed counters on every Z3 row; now only when a branch can fire.
- The AO drop warning was deduplicated per calendar day; now per trading day (106 lines per month replay).
- Not changed (by design): the month gate's expected files come from the same replay, but they were built and proven against repo A before
  the B-W9 / B-W10 code commits; `build_fixture --check` (CI `b-output` job) re-proves the replay against repo A's runner output.

---

## 6. Non-Obvious Discoveries

- ORACLE_PARITY on real data raises IndexError on 11 September rows (retired Z0 VA0-init reads the hour of an empty TpPdL time).
- The AO path drops open orders on 205 September ticks, all while cCycle is None; faithful to the monolith, now logged.
- The sheet's Single Story column A-D still differs from B on 20 label parts, all by later user rules (P16, P18, P20, P13c).

---

## 7. Known Issues / Deferred Items

- None for B-W9..B-W11. (B-W9 was finished in the same session: five parallel worktree migrations, merged without conflict.)
- The suite takes ~51 s without coverage and ~135 s with it (month replay + seeded differential tests).
- Open operator decisions of S10 (`OD-zone3-empty-tppdl`, `OD-bw8-*`, `OD-S10-run-api`) are unchanged; `OD-S10-regression-guard` is answered in
  part by the B-W11 month fixture (no repo A or oracle siblings needed).

---

## 8. Next Phase Preview

S13 (A-W6..A-W8) and S14 (A-W9 split), S15 close-out re-audit.

---

## 9. Checklist Verification

- [x] No output change (6 B CSVs byte-identical, no VM action needed)
- [x] Tests green under both presets; ruff / format / mypy ratchet not grown
- [x] Docs: B `docs/PROGRESS.md`, rules, `Progress/04`, hand-off tracker, plan status, ECC PROGRESS
- [x] Commits without attribution

---

## 10. B-W9 completion addendum (same day)

Five agents migrated the remaining processors in parallel git worktrees (zone12; zone6 + cycle_state; zone02; fra; ao / fpfa / va / zone3),
each with frozen-copy differential tests (>= 2000 seeded cases per entry point, mutation-checked) and the month gate; merged without conflict.
New `StateDelta` operations `Append` and `ResetRoot` keep the identity of `TpPdLHist` / `timePost` / the root dict. Done criterion:
`tests/test_bw9_no_direct_writes.py`. An independent review found no CRITICAL / HIGH; fixes (B `b34c968`): `init_ccycle` stores cCycle before
computing the prio day (a malformed timestamp leaves the same state as before), tuple-to-list only for `timePost` / `timePre`, `apply_delta`
atomicity documented, guard follows aliases from `state.get()`, tuple unpacking, `for` / `with`. Deliberate difference: a rule that raises while
building leaves the state untouched. Gates: 703 / 704 passed, coverage 94.1 %, 6 B CSVs byte-identical via repo A's runner, no VM action.
