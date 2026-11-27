# Phase gold-prod S14 — System A A-W9 split Report
> **Date:** 2026-11-21
> **Session:** gold-prod fix track S14 (plan `ECC/planning/PLAN-GOLD-PROD-FIX-20261120.md`, hand-off `AUDIT-2026-11-20-GOLD-PROD-HANDOFF.md` section 7)
> **Phase Status:** COMPLETE for A-W9, A-W10 and A-W3
> **Author:** Claude Code + nurdinhijra

---

## 1. Executive Summary

Five very large ported functions of System A were split into named units without changing a single output row. Five agents worked in parallel git
worktrees (one function each), each with a frozen verbatim copy of the replaced code as oracle; the lead merged them one by one and ran GATE A and the B
replay after every merge, then split two oversized files and had an independent reviewer look for what the gates could miss.

| Metric | Before (S13) | After |
|--------|--------|-------|
| `tracker_loop` / `Magroute` / `variables.__init__` / `transition` / `run_aq_pass` lines | 805 / 416 / 389 (+3 of 83-95) / 335 / 344 | 164 (+9 handler modules) / 14 / 16 (+19 builders) / 34 / ~45 |
| Tests passing | 656 | 2427 (119 skipped; 2414 / 132 without `sr_config.py`) |
| Branch coverage | 82.5 % | 85.7 % |
| ruff debt / format debt / mypy | 3285 / 98 / 19 | 3097 / 97 / 19 |
| System A rows (GATE A, 6 pairs) and 6 B CSVs through A | identical | identical |

---

## 2. Objectives (audit A2, A3, A6, A13, A15)
- [x] `transition`: status IntEnum + handlers. Not a lookup: the 13 blocks are sequential `if`s on the live `state.status`, so `STATUS_SEQUENCE` is an ordered walk.
- [x] `Magroute`: `MagCross` enum + dispatch table (`_MAG_HANDLERS`, an elif chain over `cross_num` in the original).
- [x] `tracker_loop`: ordered `TRACK_BLOCKS` + `TickContext` (the 13 blocks are independent `if`s, several can fire for one track; an action lookup would be wrong).
- [x] `variables.__init__`: per-key builders with first-match `select_builder` (the original `==` walk).
- [~] `run_aq_pass`: named steps and `AqPassResult`; the full purity of A15 (no `state.*` mutation) is NOT done (byte-identical output).

---

## 3. Files Changed (repo A `new_main_crypto`)
| File | Change |
|------|--------|
| `domain/tracker_loop.py` (975 -> 164), `tracker_context.py`, `tracker_support.py`, `tracker_handlers_{buy_tp,c3,c4,c4_capbuy,c4_capbuy_n1stc,f03,mag}.py` | split |
| `domain/cycle_state_machine.py` (448 -> 134), `domain/cycle_status.py` | split |
| `domain/routes/mag_route.py` (826 -> 856 with handlers), `mag_support.py` | split (helpers moved, re-exported) |
| `domain/routes/variables.py` (753 -> 175), `variable_builders.py` | split |
| `aq/aq_pass.py` (525 -> 754 with steps), `aq_pass_core.py` | split |
| `tests/unit/test_aw9_*.py`, `legacy_snapshots/`, `data/`, `aw9_magroute_legacy_src.txt`, `tests/_paths.data_missing` | proofs |

---

## 4. Logic Refactored — Before vs After
Moves are verbatim wherever possible; evaluation order, mutation order, short-circuiting, insert positions and exception types are kept; faithful quirks
(`== True`, dead branches, the half-effective D-013 guards, `reference_undefined_name`) stay and are commented. `tracker_loop` keeps the live iteration (`live_tracks`, A-W6).

---

## 5. Testing Report
- GATE A identical and `diff -r` of the B replay empty after every merge and on the final tree; pytest 2427 passed; ratchet locked at ruff 3097 / format 97 / mypy 19.
- Each split has seeded differential tests against a frozen verbatim copy of the old code (returns, state mutations, exceptions, `vars()` order); four deliberate mutants
  were caught in the tracker test, one survived (a rare `to_remove_tracker.append` in the capbuy module, covered by the digests and the pbtc test).

---

## 5b. Bugs Found and Fixed
- Review (no CRITICAL / HIGH): the data-dependent tests skipped silently without `sr_config.py` -> now fail under `OASUS_REQUIRE_DATA=1`; the tracker differential did not compare
  NameError / AttributeError; an empty `TYPE_CHECKING` block; 12 unused `mag_route` imports (found by the ratchet, counted per key under the debt list's ignore).

---

## 6. Non-Obvious Discoveries
- Moving debt-ridden verbatim code to a new file shows up in the ratchet as "GREW" on the new file while the old file shrinks: `ratchet.py update` locks the net gain (3285 -> 3097).
- The per-file debt list hides `F401` from a plain `ruff check`; `ratchet.py check` counts it with the isolated rules.
- An agent report mentioned a shared scratchpad collision (`assemble.py`): give parallel agents distinct scratch names.

---

## 7. Known Issues / Deferred Items
- OD-S14-a-w9-leftovers: behaviour-changing operator decisions NOT applied; 12 handlers over 100 lines (`run_magroute_main` 249, `run_hitfn_f03` 162, ...); `mag_route.py` 856 lines (> 800).
- The oracle-based tests need `sr_config.py`: CI skips them; use `OASUS_REQUIRE_DATA=1` locally before and after structural changes.
- A-W10 (`run(candles) -> Iterator[Row]`, constants grouping), A-W3 (`isDone` drop, D-11 answered).

---

## 8. Next Phase Preview
A-W10, A-W3, then S15 close-out re-audit (A / B / C, small workflow).

---

## 9. Checklist Verification
- [x] No output change (GATE A and the 6 B CSVs identical), no VM action
- [x] Tests green, ratchet locked, docs and folder READMEs updated
- [x] Commits without attribution

---

## A-W10 addendum (same day, audit A17 + A19)

- Engine boundary: `application/engine_stream.py` `run(candles, sr_levels, pair, platform, options) -> Iterator[Row]` is a generator that returns a frozen `RunOutcome(rows, candles, crashed)`; `EngineRunner.iter_rows(candles=None, ...)` is the lazy form and `run()` a thin wrapper with identical order, exceptions, partial-crash flush and return dict. Rows are yielded after the candle loop (the list is final only then). `Row` alias in `ports/row_sink.py`.
- Constants: `domain/constants.py` (612 lines) is now a facade of 212 names, the same objects, over `constants_codes`, `constants_labels`, `constants_enum`, `constants_rules`, `track_model`. Definitions moved verbatim (review compared every top-level node by `ast.dump`); two bare no-op expressions (`TP_ON_NEXT_C3_1ST_CROSS  # noqa`) became a comment. Values were not turned into Enum / dataclass (equality, repr and int-ness are load bearing); validation is in tests (frozen name snapshot, body hash pins, duplicate pins).
- Known differences: `Track.__repr__` shows `track_model.Track` instead of `constants.Track` (not in any output); rebinding `constants.X` no longer reaches the logic modules (no test or source does it); `StopIteration` from `step` would become `RuntimeError` in the generator (theoretical).
- Gates: GATE A identical, 6 B CSVs identical, 2662 tests passed (119 skipped), ruff debt 3097 -> 3080, format 97 -> 96, mypy 19. Independent review: no CRITICAL / HIGH; the three MEDIUM test-strength items led to the body-hash pin test.

---

## A-W3 addendum (same day, audit A1 + A14, decision D-11 = drop)

- Part 1: the faithful-port `isDone` lambda of `MAX_CAPACITY` tracks (raised `TypeError` when called) is removed from both Track classes. Proven dead: nothing in `new_main_crypto/`, `pipeline/` or `harness/` constructs a Track with `MAX_CAPACITY`; GATE A and the 6 B CSVs are identical. Three tests that asserted the `TypeError` now pin the counter method (`test_typing_pins.py`, `test_constants.py`, `test_track.py`); the A-W10 body pin of `Track` was updated with the operator's permission.
- Part 2: `domain/cross_counters.py` (`CrossCounters`, a plain class) holds the counters and `addCross` / `subCross` / `reset` / `isDone` / `__getitem__` / `__repr__` for both `track.Track` and `track_model.Track` (455 -> 382 and 189 -> 90 lines). Not frozen: the tracker loop mutates Tracks in place and relies on identity equality (92 attribute uses). Attributes stay flat, no property, same `vars()` order, repr, hash and eq. `id` stays `Any` (mixed str / int / price). `tests/unit/test_aw3_track.py` differs against frozen copies of both old classes (6 mutations tried by the reviewer, all killed).
- Left as is: the two Track classes compare `_for == MAX_CAPACITY` against different `TrackEnum` classes (False across types), and `reset` does not zero Ncrosses / Pcrosses / fcrosses / scrosses (faithful quirks, documented in `cross_counters.py`).
- Gates: GATE A identical, 6 B CSVs identical, 2709 tests passed, ruff debt 3080 -> 3073, mypy 19. Review: no CRITICAL / HIGH.
