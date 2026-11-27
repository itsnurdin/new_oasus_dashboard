# Phase gold-prod S16 — mechanical burn-down (C, A, B) Report
> **Date:** 2026-11-22
> **Session:** gold-prod fix track S16 (plan `ECC/planning/PLAN-GOLD-PROD-FIX-20261120.md`; gap list of `PHASE-GOLDPROD-S15-REPORT.md` section 3)
> **Phase Status:** PARTIAL (C, A and B mechanical items done; the remaining debt and the operator-bound items wait for decisions)
> **Author:** Claude Code + nurdinhijra

---

## 1. Executive Summary

S16 pays the mechanical gaps of S15, one repo at a time, with no output change (no VM action). C is now clean on every measured item.
A lost its format debt, its mypy debt and part of its ruff debt. B lost its format debt, 56% of its ruff debt and all three long functions.

| Metric | Before | After |
|--------|--------|-------|
| C functions over 50 lines | 7 | 0 |
| C `tools/*.py` `sys.path` shims | 3 | 0 (docs repointed to `python -m aqset_story.tools.<name>`) |
| C `# type: ignore` in the package | 3 | 0 (3 remain in tests that assert frozen-dataclass errors) |
| C test files over 800 lines | 2 | 0 (`test_formatter`, `test_egva` split; 3969 tests before and after) |
| A format-debt files | 96 | 0 (AST identical in every file) |
| A mypy errors | 19 | 1 (see section 7) |
| A ruff debt | 3073 | 1824 (2471 after round 1) |
| A `sys.path.insert` in the package | 1 | 0 |
| B format-debt files | 53 | 0 (AST identical in every file) |
| B ruff debt | 905 | 269 (393 after round 1) |
| B functions over 50 lines | 3 (`data_temp` 106, `fra_hit` 96, `_observe` 70) | 0 |

## 2. Objectives
- [x] C: split long functions, remove shims, `type: ignore`, big test files.
- [x] A: format burn-down, mypy burn-down, safe ruff autofixes, `sys.path` removal.
- [ ] A: remaining ruff debt, Hypothesis tests, coverage floor (operator-bound, see 7).
- [x] B: format 53 -> 0, safe ruff autofixes (incl. test asserts), three long functions split.
- [ ] B: remaining ruff 393 (T201 print, PLR2004, PLR0913, N81x, BLE001).

## 3. Files Changed
C: `aqset_story/feed/derive.py`, `derive_egva.py`, `processors/btsp_common.py`, `rt_scan.py`, `tiebreak.py`, `output/formatter.py`, `contract/tokens.py`; deleted `tools/{golden_report,regen_g5,lucid_extract}.py`; tests split into `*_part2.py`; ~20 doc and rule files repointed.
B: 53 files formatted; 51 files autofixed (UP006 / UP045 / UP035 / UP007, I001, F401, PT018 / PT006 in tests); `aq/state/aq_single_state.py` (sub-tree builders), `processors/ao_processor.py` (`_FrAHit`, `_fra_hit_branch`), `action_labels.py` (`_sequence_starts`, `_continue_sequence`); four docstrings / one helper to keep the B-W8 50-line guard green after formatting (`check_zone02` -> `_z02_main`).
A: 9 route / aq files annotated; 96 files formatted; 64 files autofixed (I001, UP006, RET505, PLR5501, SIM210, PT018, F401, RUF015); `infrastructure/config/static_sr_config.py`.

## 4. Logic Refactored
Pure extractions only (helpers `_preaq_set_events`, `_aqh_set_events`, `_post_zone_events`, `_void_and_direct_results`, `_marker_effects`, `_fsp_items`, `_sva_items`; a `Verdict -> effect class` table; a `decide` closure in `combine`). `tiebreak._ladder` keys are now `Callable[[Entrant], Any]`. A: `sr_config.py` is loaded with `spec_from_file_location` (no `sys.path` change).

## 5. Testing Report
- C: 3969 passed, 54 skipped, 15 xfailed; ruff, format, mypy ratchet 0/0/0; golden report diff against the committed one = identical (checked after the first and the last function split).
- A: 2709 passed, 119 skipped with `OASUS_SR_CONFIG_DIR`; GATE A identical for 6 pairs after every step; all package modules import.
- B: 704 passed, 2663 skipped; the 6 B CSVs regenerated through repo A are byte-identical to `rows_sept_nmc_newaq_full_B` after the format commit and after the long-function commit; `build_fixture --check` = no differing files; `data_temp()` JSON (with key order) equal before and after the split.
- Format step proven by `ast.dump` equality of all 96 files before and after.

## 5b. Bugs Found and Fixed
- The ruff autofix touched three files whose function bodies are pinned by `test_aw10_constants_bodies.py`; those files were restored (pins untouched).
- `RUF100` autofix removed `noqa` comments that the ratchet still needed (17 GREW keys); it was dropped from the autofix set.
- `ruff format` wrapped the bootstrap line of `compare_vm_sept.py` that `test_aw7_paths.py` matches as text; the comment moved to its own line.

## 6. Non-Obvious Discoveries
- `f02_f03.py` calls `variables.FO2_DATA` with 9 positional arguments (it takes 10): a TypeError if that branch runs (faithful to the reference). `FO2_DATA.set_*` helpers read an attribute `my_dict` that nothing assigns.
- The 54 C skips are spec / ambiguity skips (AMB-30, cut Lucid text, unreadable images), not missing repo-A data.

## 7. Known Issues / Deferred Items
- A mypy: 1 error, the `FO2_DATA` call above. Fixing it changes the exception type on that path: operator decision (add to `OD-S14-a-w9-leftovers`).
- A ruff 2471 left: ~950 N80x (names kept from the reference), 269 PLR2004, E711 / E712 (semantic, unsafe), PLC0415, PLR0913. Not mechanical.
- A: Hypothesis tests, coverage floor 48 -> 80, 17 inline suppressions, the 2 extra functions over 100 lines.
- B ruff 393: 51 `print` in scripts (T201), 62 PLR2004, 43 PLR0913, 27 PLC0415, N81x import aliases, 19 BLE001 (isolation boundaries). The unsafe autofix was used only for test files.

## 8. Next Phase Preview
The `OD-*` decisions (FO2_DATA call, typed state in B, Wave 2 flags in C), then A's remaining ruff debt and Hypothesis tests.

## 9. Checklist Verification
- [x] No output change (GATE A identical; C golden report identical); no VM action
- [x] Ratchets not grown; baselines locked (A: ruff 2471, format 0, mypy 1)
- [x] Commits without attribution

## 11. Round 2 (2026-11-22, workflow `s16-burn-down-round2`: 7 implementers in own worktrees + 2 independent reviewers)
- A: ruff 2471 -> 1824; B: ruff 393 -> 269. All PLR2004 magic numbers of the touched partitions became named module constants (same value and type), ambiguous unicode in comments / docstrings
  (RUF002 / RUF003) replaced, SIM / RET / PT / C4 / UP / PERF autofixes, unused locals with side-effect-free right sides removed. Skipped on purpose: N8xx (reference names), E711 / E712 (not equivalent for numpy / non-bool),
  RUF015 (`list(d.keys())[0]` -> `next(iter())` changes IndexError to StopIteration), B015 faithful-bug no-ops, B006 / A002 (public signature), PLC0415, PLR09xx / C901, BLE001, T201.
- A: 11 Hypothesis properties (`tests/property/test_pure_invariants.py`, derandomized, ~1 s): counter invariants incl. the documented `reset` quirk, candle conversions, constants lookups.
- Gates per merge: A 2709 -> 2720 passed / 119 skipped, GATE A identical x4; B 718 passed / 2663 skipped, 6 B CSVs byte-identical x3, `build_fixture --check` none; ratchets locked (A 1824 / 0 / 1, B 269 / 0 / 0).
- Review (python-reviewer, read-only): `safe`, no CRITICAL / HIGH; LOW: two pinned assertions got swapped operands by SIM300 (`test_cycle_state_machine.py`, `test_p5_mcmr_contract.py`; equivalent for `==`), per-module duplicates of shared literals (`MP_LIMIT = 3` x3, `_AQHUNT_AQ_MIN/MAX`), one comprehension used for side effects (C417) in `tracker_handlers_c4_capbuy.py`, files already over 800 lines grew by constant lines (`c4_buy.py`, `f02_f03.py`, `aq_pass.py`).
- Left (needs a decision, not mechanical): A 1824 = ~950 N8xx, E711 / E712, RUF015, PLC0415, PLR09xx; B 269 = T201 print (51), PLR0913, BLE001, N81x, PLC0415.

## 12. Re-audit after S16 (2026-11-22, workflow `s15-reaudit-after-s16`: 3 read-only auditors + 1 verifier, 0 disagreements)
| Repo | S15 | Now | Target | Reached |
|---|---|---|---|---|
| A `new_main_crypto` | B- | **B** (thin) | B | yes, on paper |
| B `new_main_aqsingle` | A- | **A-** (held) | A- | yes |
| C `new_main_aqset_story-` | A- | **A** | A | yes |

| Metric | A | B | C |
|---|---|---|---|
| Tests (passed / skipped) | 2720 / 119 (2706 / 133 without `sr_config`) | 718 / 2663 | 3986 / 54 (15 xfailed) |
| Branch coverage (floor) | 86.76 % (48; standalone 63.75 %) | 94.46 % (85) | 97.37 % (95) |
| ruff real debt (S15) | 1824 (3073) | 269 (905) | 0 (0) |
| format debt files | 0 (96) | 0 (53) | 0 |
| mypy errors | 1 (19) | 0 | 0 |
| functions > 50 / > 100 lines | **42 / 21** (S15 29 / 14) | 0 / 0 (3 / 1) | 0 / 0 (7 / 0) |
| library files > 800 lines | **4** (S15 1) | 0 | 0 |
| `sys.path.insert` in package | 0 (1) | 0 | 0 (3 shims) |
| Hypothesis properties | 11 (none) | **0** (S15 said "1 file": wrong, the only hit is a docstring) | 11 |
| Gates | GATE A identical | 6 B CSVs byte-identical | golden g1..g5 pass, 0 skipped |

- Honest regression to know: A's long-function and big-file counts went UP (29 -> 42 over 50 lines, 14 -> 21 over 100, 1 -> 4 files over 800). Both the auditor and the verifier reproduce it; the likely cause is the S16 `ruff format` of 96 files
  (wrapped long lines) plus the new constants; S15's scan method was not recorded, so the comparison is not proven like-for-like. G7 of A is NOT_MET (S15: PARTIAL). The design cause (faithful-port monsters: `magnetic_route` 1245 lines, `F02RRTrack` 440, 21 over 100) is unchanged.
- G status: A: G1 / G6 / G9 / G10 MET, G2 / G3 / G4 / G5 / G8 PARTIAL, G7 / G11 NOT_MET. B: G1 / G3 / G5 / G6 / G10 MET, G2 / G4 / G7 / G8 / G9 PARTIAL (G8: one PLW0603 `global`; G9: 19 BLE001 in tests / harness), G11 NOT_MET.
  C: G1-G4 / G7-G10 MET, G5 / G6 PARTIAL (no explicit mypy CI step / pre-commit hook), G11 PARTIAL (59 `KNOWN_UNWRITTEN`, 15 xfails).
- Ranked gaps: [M] mypy as an explicit CI step and pre-commit hook in A / B / C (all three, cheap); [M] A coverage floor 48 -> 80 (measured 86.76 % with `sr_config`, 63.75 % without: needs the fixture decision); [M] B Hypothesis tests;
  [M] B 15 `sys.path.insert` in oracle-only tests; [M] A f02_f03 `FO2_DATA` call; [O] A G7 (21 functions over 100 lines, 4 files over 800), G8, G11; [O] B typed state (198 `dict[str, Any]`), static-only Processor classes, G11; [O] C 59 `KNOWN_UNWRITTEN` (AMB-30 / 51 / 63 / 69).

## 13. mypy as an explicit CI step and pre-commit hook (2026-11-22; G5 / G6 gap of the re-audit)
- A: CI step `mypy (strict config, error count not above quality/mypy-baseline.json)` = `ratchet.py check mypy`; pre-commit hook `mypy` with the same command and pinned deps (mypy 1.19.0, numpy, pytz, types-pytz). A keeps its 1 baselined error (`FO2_DATA` call, operator decision), so a plain `python -m mypy` would fail there.
- B and C: CI step `python -m mypy` (0 errors, strict config in `pyproject.toml`) and a local pre-commit hook `mypy` (`python -m mypy`, pinned `mypy==1.19.0`, B with pydantic / dateutil stubs). The existing `quality-ratchet` step and hook stay.
- Checked locally: A `ratchet.py check mypy` exit 0 (baseline 1 -> 1); B 45 files and C 102 files `Success: no issues found`; all `ci.yml` and `.pre-commit-config.yaml` parse as YAML. `pre-commit run -a` and the GitHub run were not executed here (no network).
- Stack rules refreshed (A ruff 1824 / format 0 / mypy 1 / floor 48; B ruff 269 / format 0 / mypy 0).

## 14. B Hypothesis tests and `sys.path` (2026-11-22; G4 / G1 gaps of the re-audit)
- B: `tests/property/test_state_invariants.py` = 13 Hypothesis properties (derandomized, ~2 s): `StateDelta` merge / immutability, `apply_delta` last-write-wins with every nested dict kept, `Append` keeps the list object and order,
  a leaf without a parent key is a `KeyError` (state unchanged), `data_temp()` calls share no container, `clean_copy` = deepcopy for finite data and independent (non-finite -> `None`), `join_labels` round trip, `Label` interchangeable with its text,
  `zone_of` split at 17:00 / 01:00 (datetime and text), `AQCounters` round trip (keys, order, int vs float) and `delta_to` applied in place = the new state. Corrects S15: B had NO Hypothesis tests before.
- `sys.path`: 11 oracle parity tests no longer insert the workspace root by hand; `pyproject.toml` `pythonpath = [".", ".."]` does (the oracle skips unchanged: 2663). Guard `tests/test_workspace_on_pythonpath.py`.
  Left: the standalone diagnostic script `tests/harness/feed_compare_new_vs_mainaq.py` (4 inserts of reference paths it needs to juggle).
- Gates: B 733 passed / 2663 skipped (732 / 2664 with `--engine-preset=prod`), ruff / format / mypy clean, ratchet unchanged (269 / 0 / 0). No engine code changed, so the B CSVs are unaffected.

## 15. `sr_config` fixture and coverage floor 80 (2026-11-22; G4 gap of the re-audit)
- Cause of the low floor: the 6 SR level sets (`sr_config.py`, 33 lines of plain numbers: 96 ETH + 50 BTC levels, no secrets, no imports) lived outside the repos, so the e2e / month / pair-digest tests and GATE A needed `OASUS_SR_CONFIG_DIR`; without it A measured 63.75 % (CI would have been at that level).
- Fix (A): the file is vendored byte-identical in `data_source/sr_config/sr_config.py` (sha256 `20580015...edf8`, README next to it). `StaticSRConfigProvider` already looked there second, after the env var, so no engine code changed; the docstring and `gate_a_rows.py` usage now say so.
  Guard `tests/unit/test_vendored_sr_config.py` (5 tests: sha256, lookup without the env var, levels per chart, env override, no `sys.path` / `sys.modules` change).
- Result without any env var: 2725 passed / 119 skipped (the 119 are the reference-oracle tests), branch coverage 86.80 %, `fail_under` raised 48 -> 80 (the G4 target, 6.8 points of margin for CI on 3.10 / 3.12). GATE A identical with and without `OASUS_SR_CONFIG_DIR`. Ruff / format / mypy / ratchet unchanged (1824 / 0 / 1).
- B's byte-identical gate runs through A's runner, so it no longer needs the env var either.

## 16. System A G7 split of the big functions and files (2026-11-22; workflow `s16-split-big-functions-A`, 6 implementers + 2 reviewers)
- Result (AST scan of `new_main_crypto/`): functions over 100 lines 21 -> **0**; over 50 lines 42 -> **8** (left: `order_book.close` 67 / `open` 56, `mrce.MRCEnd` 67, `polygon_ohlc.bars` 62, `tracker_loop` 61, `engine_stream.run` 56, `annotate_candles` 54, `cross` 51); library files over 800 lines 4 -> **0**
  (`c4_buy` 1707 -> 512, `mag_route` 1452 -> 277, `f02_f03` and `aq_pass` below 800). `magnetic_route` 1245 lines is a 40-line dispatcher over generated per-arm helpers (`c4_buy_mr_a..d.py`, a `_FALL` sentinel keeps the fall-through flow).
  New modules: `c4_buy_const / c4_buy_mr_a..d`, `mag_route_n / _3x / _hi / _ns` (late-bound proxies keep the monkeypatch targets of `tests/unit/test_aw9_magroute.py` working), `track_ctx`, `f02_rr_arms`, `f03_track_arms`, `f03_parts`, `aq_pass_epq`.
- Proof of "no behaviour change" (new tool `tools/quality/engine_differential.py`, committed): the engine of the frozen old tree and the new tree run on 6 pairs x N seeded perturbed series (window, noise, price mirror, stretch and combinations) and the tracker rows are compared byte for byte, crashes and setup errors must match too.
  The tool was shown to detect real mutations (a changed condition in `tracker_handlers_mag` -> 9 runs differ; a formatting change in the sink -> detected). Per merge: 2725 passed / 119 skipped, GATE A identical, differential identical (seed 11, 6 variants x 6 pairs);
  implementers: seeds 1-4; reviewers: seed 7, 14 variants (88 of 90 runs compared, 2 identical setup crashes); p1 additionally fuzzed old vs new `magnetic_route` on 300,000 random inputs (identical output hash). Final run after all six merges (HEAD of `main`, tool run from the tree itself): seed 21, 14 variants x 6 pairs = 90 runs, 90 identical, 0 differ (9 of them are identical old-tree setup errors, 0 engine crashes).
- Found on the way: the OLD tree itself raises `IndexError` in `sr_manager.setlines` (before the candle loop) on some perturbed windows; both trees fail identically there (the tool now compares the setup error text).
- Reviewer notes (all LOW, no CRITICAL / HIGH): `table_emission._upsert_combined` builds the row tuple before reading `Transferdata_tablereal[-1]["MC_id"]` (a different exception type only if BOTH fail); reference section comments of `PrepCap` shortened; helper parameters renamed to lowercase (`tp_pdl`) to keep N803 from growing; `order_book.open/close` left unsplit (they need more than 5 locals).
- Ratchet locked: ruff real debt 1824 -> 1749, format 0, mypy 1. Merge conflict only in `domain/routes/README.md` (module tables merged by hand).
- Honest caveat: the differential and tests cannot prove equivalence for statements no run executes; the implementers and reviewers read every such region line by line against the old text (recorded in their hand-backs), and `ruff F821` shows no undefined names, but this stays a residual risk of a mechanical split of faithful-port code.

## 17. Third close-out audit (S15c, 2026-11-22, after the A G7 split; workflow `s15c-reaudit-after-g7-split`)
| Repo | S15 | S15b | Now | Target |
|---|---|---|---|---|
| A `new_main_crypto` | B- | B | **B+** | B (exceeded) |
| B `new_main_aqsingle` | A- | A- | **A-** (held) | A- |
| C `new_main_aqset_story-` | A- | A | **A** (held, cleaner) | A |

| Metric | A | B | C |
|---|---|---|---|
| Tests (passed / skipped) | 2725 / 119 (no env var) | 733 / 2663 | 3986 / 54 (15 xfailed) |
| Branch coverage (floor) | 87.34 % (80) | 94.46 % (85) | 97.37 % (95) |
| ruff real debt | 1749 (S15: 3073) | 269 (905) | 0 |
| format debt / mypy | 0 / 1 | 0 / 0 | 0 / 0 |
| functions > 50 / > 100 lines | 8 / 0 (S15b 42 / 21) | 0 / 0 | 0 / 0 |
| library files > 800 | 0 (S15b 4) | 0 | 0 |
| print / `global` in package | 0 / 0 | 0 / 0 | 0 / 0 |
| Hypothesis `@given` | 11 | 13 (S15b 0) | 11 |
| Gates | GATE A identical | 6 B CSVs identical, fixture check clean | golden g1..g5 pass |
- A: G1 / G6 / G10 MET; G2 / G3 / G4 / G5 / G7 / G8 / G9 PARTIAL; **G11 NOT_MET** (no read-has-writer test, the largest remaining design gap). G7 moved NOT_MET -> PARTIAL (8 functions of 51-67 lines, only 2 Enums, 20 C901).
  G8: 13 `os.environ` reads outside `Settings`. G9: 3 broad `except Exception` in the package (all log; `dispatcher.py:237` continues, check it ends in a non-zero exit) + 9 BLE001 elsewhere. Largest file now 789 lines (`variable_builders.py`).
- B: G1 / G3 / G4 / G5 / G6 MET; G2 / G7 / G8 / G9 / G10 PARTIAL; G11 NOT_MET. The 269 debt, 51 `print`, 19 BLE001 and the `global` all sit in one script (`tests/harness/feed_compare_new_vs_mainaq.py`) and the parity tests, not in the library. 210 `dict[str, Any]` state uses, 9 static-only Processor classes, `RuleConfig` not validated at startup.
- C: G1-G7 / G9 / G10 MET; G8 PARTIAL (no single validated config object), G11 PARTIAL (59 `KNOWN_UNWRITTEN`: 42 NOT-IN-AUDIT, 15 C-L2 / BTSP-N1, 2 C-L7 / FSP; plus 54 spec skips; the 15 xfails are a separate pytest count). `egva.py` 760 and `interrupt_common.py` 746 lines are close to the cap.
- Process caveat: the independent verifier and the completeness critic of this workflow did NOT run (both failed with a subscription / billing error from the account). The lead re-measured the key numbers himself (AST scan of function / file sizes, print / global counts, `@given` counts, mypy, ruff real debt from the ratchet) and they agree with the three auditors for all repos;
  the critic's grade challenges and its search for missed areas (tracked junk, stale docs, CI references, silent skips, dead modules) are still open. Re-run the two stages when the account works again.
- Ranked remaining gaps: [M] G11 read-has-writer AST tests for A and B (and the Lucid rule-id map); [M] the 8 functions of A over 50 lines; [M] A gate A as an automatic CI step; [M] B harness cleanup (print / BLE001 / global) and `RuleConfig` validation; [M] C triage of the 42 NOT-IN-AUDIT entries;
  [O] A 932 N8xx names, E711 / E712, the `FO2_DATA` call; [O] B typed state and static-only classes; [O] C Wave 2 flags / Ghost (AMB-63) and a single validated config.

## 18. G11a close-out for B, A and C (2026-11-22, council `council-g11-design`: 44 raw findings, 38 upheld; executors `g11-a-and-c`)
| Repo | G11a | What exists | Caps |
|---|---|---|---|
| B | MET (allow-list empty) | `tests/g11_state_facts.py` + `tests/test_g11_state_read_has_writer.py` (12 tests): key-path reads vs writers, template and `reset` never count, 5 wildcard write sites pinned per file | `UNWRITTEN_OK` 0 |
| A | PARTIAL | `tests/unit/repo_guards/g11_attr_facts.py` + `test_g11_state_attr_read_has_writer.py` (20 tests): 14 state-bearing classes, 124 declared attributes, 76 read facts | `ALLOWED_UNWRITTEN` 1 (`EngineState.default`), `MUTATION_ONLY` 7, 7 dynamic + 9 unbound sites pinned |
| C | PARTIAL | `tests/feed_attr_writers_policy.py` + evolved `tests/test_feed_attr_writers.py` (7 -> 34 tests): closed reason classes, exact caps, UNTRIAGED ceiling | KNOWN_UNWRITTEN 53, OPTIONAL 5, NOT_IMPLEMENTED 6 (total 64), UNTRIAGED 36 (was 42) |
- Gates after: A 2746 passed / 119 skipped, GATE A identical, ruff 1749, mypy 1 (unchanged); B 751 passed, 6 CSVs identical; C 4014 passed / 54 skipped / 15 xfailed, ruff / format / mypy 0.
- A used the council's strict definition separately (8 attributes read without an assign / augmented / setattr / replace writer) and a mutation-aware definition (1); both are pinned. The cited reference lines come from the repo's own docstrings, not re-verified against the monolith (not in the workspace).
- C: 2 new NOT_IMPLEMENTED entries (`sp`, `iso_weaknv_g1a_sva1_ts`) extend decision W2-6-D by reachability (read only after `ghost_cycle`); operator confirmation needed, else they return to UNTRIAGED (38). `lockout_sva` is OPTIONAL although D-13 prefers deleting the branch (behaviour change, follow-up).
- Not done: G11b (Lucid rule-id map; operator decision on the id vocabulary per repo), behaviour-changing resolutions (36 producers / deletions in C, `EngineState.default` in A), key-level layer 2 and written-never-read checks in A.

## 19. Granular structure, mechanical wave and operator decisions (2026-11-22)
- **Operator decisions (grill-me, recorded):** G11b uses ONE id vocabulary per repo (B / A reference-line citations, C catalog ids); C entries `sp` and `iso_weaknv_g1a_sva1_ts` accepted as NOT_IMPLEMENTED (W2-6-D by reachability); G11a PARTIAL accepted for A and C, B MET; A `FO2_DATA` call-arg stays the documented reference-bug baseline (OD-fo2-rrf02-callarg option A; Lucid describes the rule in prose only and has no `Short_MdH`, the monolith call is identical, and the path is not reached on Sept data).
- **Granular structure** (council design, executed in gated steps with import-graph isomorphism, body-hash proof and byte-identical gates): A 27 commits, B 9, C 25; no shim; old-to-new maps in each repo.
- **Mechanical wave** (A / B / C): A functions over 50 lines 8 -> 0, ruff 1749 -> 1645 (RUF100 and PT018 gone), new CI job `golden` (GATE A + engine differential smoke); B harness cleanup (ruff 268 -> 208), `RuleConfig` validated at construction (8 switches), G11b rule matrix with `aqsingle.py:NNNN-MMMM` citations (10 rules, 0 uncited, 0 untested), coverage floor 85 -> 93; C G11b catalog-wide coverage (794 rows, 540 active: 54 uncited-in-code and 44 untested-in-tests as exact shrink-only caps), test file split (772 -> 420 lines), engine-boundary DEBUG log line.
- **Gates (lead re-measured):** A 2746 passed / 119 skipped, GATE A identical, 6 B CSVs identical, ruff 1645, mypy 1; B 833 passed / 2663 skipped, ruff 208, mypy 0; C 4037 passed / 54 skipped / 15 xfailed, ruff / mypy 0.
- **Open (not mechanical):** RUF015 (55, ruff offers only an unsafe fix), E711 / E712 (187), PLC0415 (175), N8xx (about 930), C901; C allow-lists 54 / 44 and 36 UNTRIAGED unwritten reads; B typed state (210 `dict[str, Any]`); G8 single validated config for A and C; B harness `main()` still about 420 lines; the independent verifier and critic of S15c still to be re-run; Tier-2 oracle tests (119 + 2663) not run on this machine; golden CI job not yet run on GitHub.

## 20. S15d audit (2026-11-22, after the granular restructure and the mechanical wave; workflow `s15d-audit`: 3 auditors, verifier 21 of 22 claims agree, critic)
| Repo | S15c | S15d | Percent to gold-prod (G1-G10 + G11a + G11b, MET = 1, PARTIAL = 0.5) |
|---|---|---|---|
| A `new_main_crypto` | B+ | **B+** (held; critic: fair) | 70.8 % (6 MET, 5 PARTIAL, G11b NOT_MET) |
| B `new_main_aqsingle` | A- | **A-** (auditor said A at 95.5; critic: too generous; normalised below) | 91.7 % with G11a MET and G11b PARTIAL (the auditor counted G11 as one item) |
| C `new_main_aqset_story-` | A | **A** | 83.3 % (8 MET, G8 / G10 / G11a / G11b PARTIAL) |
Average about 82 % (S15c about 74 %). The percentages are a checklist count, not effort: what is left is mostly design work.
- Measured: A 2746 / 119, coverage 87.81, ruff 1645, mypy 1 (`FO2_DATA`), functions over 50 = 0, largest folder 10 modules; B 833 / 2663, coverage 94.49 (floor 93), ruff 208, mypy 0, package folders all under 15; C 4037 / 54 / 15 xfailed, coverage 97.37, ruff / mypy 0, largest folder 13.
- Verifier: the only disagreement was B's folder count (auditor counted tests/: 58 flat modules; package-only is 0 folders over 15, largest 7). Per-component scorecard: A harness D, pipeline runners C, domain B, application/infra A, docs A; B tests (58 flat) and tests/harness C, processors B-A; C all A.
- Critic findings fixed now: A tracked `.hypothesis/` (81 files) and B tracked `egg-info` (5 files) untracked, B README test count 185 -> 833. Open from the critic: 4 dead modules in A (`transferdata_feed`, `env_sr_config`, `noop_tick`, `message_bus`), 2 possibly dead tool modules in C (`lucid_extract`, `regen_g5`), empty `.claude/worktrees` dirs, graft index absent in all three repos, machine-absolute `/Users/...` paths in tracked workspace docs (R17), 76 % of B tests skip standalone, C has no automatic link to the B CSV schema (golden fixtures only), the B-to-A CI gate is manual and token-gated.
- Ranked remaining gaps: [M] A harness (10 functions over 50, 37 `sys.path.insert`, 80 print) and pipeline runners (26 `sys.path.insert`); [M] B tests regroup (58 flat) and 9 static-only Processor classes; [M] C 54 / 44 G11b caps and loggers in 2 of 112 modules; [M] A G11b rule matrix; [M] dead-module decisions; [O] ruff real debt A 1645 (N8xx about 930), B typed state (198 `dict[str, Any]`), C and A G8 config object; [O] C UNTRIAGED 36.

## 21. Wave 3 (2026-11-22): council-reduced mechanical wave (council `council-wave3-design`: 50 raw findings, 46 upheld)
- **Council corrections to the brief:** `.claude/worktrees` in A held 3 registered worktrees (317 MB, 0 commits ahead of main): removed with their branches. `harness/` and `pipeline/` ARE linted, format-checked and ratcheted in CI (not type-checked, not covered, not executed); BLE001 in harness is 7; B `parents[N]` users 25. Deferred or dropped by the council and the operator: W4 (A rule matrix, would be vacuous: 13 blocks share one umbrella range), W6 (B static-only Processor classes: left, guarded), W1b (harness function splits), `sys.path.insert` replacement, print -> logging (T201 is ignored for harness / pipeline by design), B test moves (only steps 0-1), C test mirror (kept flat).
- **A (4 commits):** retained modules `transferdata_feed`, `env_sr_config`, `noop_tick`, `message_bus` documented with entry points and 4 new test files (`env_sr_config` coverage 37 -> 100 %); harness import-smoke test (11 scripts, no edit of any harness body); `gen_full_columns_csv.run` split into `_replay_rows`, `_column_order`, `_check_hardcodes_used`, `_write_csv` with 9 characterisation tests written first against the old code (OLD vs NEW identical over 6 pairs, default and `--no-single-story-hardcodes`); the 4 test files over 800 lines split as a pure move with a static proof (41 checks) and a size guard. Gates (lead re-measured): 2788 passed / 121 skipped (+42 tests; +2 skips are the two extra oracle-gated module collections of `test_track`), ruff 1640 (from 1645), format 0, mypy 1 (`FO2_DATA`), GATE A identical, 6 CSVs identical, no `.py` over 800 lines.
- **B (4 commits):** `tests/__init__.py`; `tests/_paths.py` with 30 old path expressions proven equal to the new constants; stateless guard for the 9 Processor classes (27 tests) plus a DECISIONS row; contract test `tests/test_contract_header_hash.py`. Gates: 867 passed / 2663 skipped (prod preset 866 / 2664), ruff 208, mypy 0, build_fixture --check clean.
- **C (3 commits):** 7 honest docstring citations (status notes for the not-implemented ids) and G11b `CODE_CAP` 54 -> 47 (493 of 540 cited; the rest are 38 runtime-built RTQ gate-or labels and 9 catalog notes), contract header test, library-logging guard plus two DEBUG loggers (rows identical at CRITICAL and DEBUG). Gates: 4051 passed / 54 skipped / 15 xfailed, coverage 97.39, ruff / mypy 0, golden report and month-run sha256 identical.
- **Cross-repo contract:** the sha256 of the B CSV header line (101 columns, UTF-8, no line terminator) `a6b07119a88aea34e38e3240f0be3ba51832e5eace5236195001145ff980927c` is pinned in a B test AND a C test (C also asserts the 26 columns `b_reader.parse_row` reads are a subset of every header): a schema change now breaks both repos. The tests skip when repo A is absent.
- **R17 review:** the 44 tracked files per repo that contain `/Users/nurdin` are all under `docs/workspace` (historical logs of the old `SERVER_OASUS` layout and anaconda paths); R17 allows historical logs to keep old paths, no code or live rule has one: no change.
- **Still open:** Tier-2 oracle run (A 121 + B 2663 skipped tests, incl. the split `test_track` / `test_constants` which were verified only statically here); `transferdata_feed` and `message_bus` are TODO stubs (port or delete: operator); W4 A G11b; W1b harness splits; B test moves; the graft index is absent in all repos; B harness uses its own `parents[N]` (running as a subprocess).

