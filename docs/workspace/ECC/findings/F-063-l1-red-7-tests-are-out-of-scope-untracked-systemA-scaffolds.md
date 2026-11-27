# F-063 — The 7 red L1 tests are pre-existing, untracked, out-of-scope System-A TDD-RED scaffolds (NOT a System-B regression)

**Date:** 2026-07-02 · **System:** B repo working-tree (`main_aqsingle/tests/`) · **Status:** GROUND-TRUTHED
**Trigger:** `python3.10 -m pytest main_aqsingle/tests/ -q` → **7 failed, 890 passed, 1 skipped, 7 xfailed**.

---

## The 7 failures

```
test_b27_1_pure_close_emit.py::TestSiteBPureCloseEmitMissing
  ::test_exactly_one_close_row_emitted_for_done_track
  ::test_close_row_has_correct_exit_type
  ::test_close_row_carries_aq_num
  ::test_close_row_has_no_cross_field
  ::test_fsa_close_emits_mr1end_exit_type
test_b28_1_close_row_redesign.py::TestCloseRowRedesign
  ::test_exit_type_contains_close_action
  ::test_exit_type_includes_mr_field
```

## Why these are NOT a System-B faithfulness regression (5 independent proofs)

1. **Untracked / never committed.** Both files are `??` in the nested repo (last commit `cba5621` = F-055).
   They were never part of the documented "L1 844/0 fail" baseline; they entered the working tree after it.
2. **RED by explicit design.** Docstrings: *"These tests MUST FAIL (RED) until `_emit_close_row()` is added
   to TrackerProcessor in P1.3"* (b27_1) and *"These tests will FAIL (RED) until the redesign is implemented"*
   (b28_1). They are TDD-RED scaffolds, not assertions of achieved behavior.
3. **They test System A, not System B.** Both import
   `from main_crypto.cycles.processors.tracker_processor import TrackerProcessor` and exercise System A's
   tracker close-row emission — not any `main_aqsingle` engine path.
4. **They belong to a different plan.** Docstrings cite `docs/PLAN-100-PCT-DETECTION-PARITY-OPTION-B.md § P1.2`
   — the descoped **A+B close-row fusion** (F-020/F-026), which is **explicitly OUT of System-B scope** per
   the master prompt and `.claude/rules/main_crypto.md` (the AQ-pass block; `_emit_close_row` = System-A row
   assembly / System-C cross-boundary join, not a System-B gate).
5. **They assert a SUPERSEDED pre-S122 contract (docstrings are stale).** CORRECTION to an earlier draft of
   this finding: the feature DOES exist — `_emit_close_row` is implemented in
   `main_crypto/cycles/processors/tracker/_row_emitters.py` and the flag `_EMIT_SITE_B_PURE_CLOSE = True`
   (`tracker/_constants.py:16`). (The earlier "feature absent" claim was a too-narrow grep of `processors/*.py`
   that missed the `tracker/` subpackage.) So P1.3/B28 landed — the docstrings ("MUST FAIL until P1.3") are
   STALE. The tests fail because they assert the **pre-S122 synthetic-`aq_history` / cycle-derived ExitType
   fallback**; the **S122-cont-5 "tuple-leak fix"** (cycle_label propagation, commit `443822f`) deliberately
   REVERSED that path — when the side (`cycle_label`) is unresolvable, `_emit_close_row` now emits
   `ExitType=None` (to avoid leaking a tuple repr; the "42 extra AQlogicAC rows"). The synthetic
   `_make_magroute_main_track()` sets no `cycle_label` → `ExitType=None` → `"(c)-" in "None"` fails (the
   observed `'None'.endswith` error). The **current** close-row ExitType contract is covered by the TRACKED,
   GREEN `main_crypto/tests/test_exit_type_side_from_entry.py` (6 tests, S122). These B27/B28 files are the
   superseded ancestors.

Additionally: the scaffolding is **inconsistently skip-guarded** — b27_1 applies `@pytest.mark.skip(reason=
"P1.3 not yet implemented — enable when _EMIT_SITE_B_PURE_CLOSE=True")` to `test_placeholder` only, leaving
its 5 sibling tests un-guarded; b28_1's `TestCloseRowRedesign` has no skip guard at all (8 of its 10 tests
DO pass against the new contract — only the 2 stale ExitType-format assertions fail).

## Provenance

Not introduced this session — the System-B measurement session made **zero source edits** (read-only cold-gate
runs + scratchpad driver only). These files + the other 46 uncommitted working-tree changes all predate it.

## Disposition — APPLIED (S123): skip the 7 superseded assertions with a documented supersession reason

Since the tests assert a **superseded** pre-S122 contract (not an unimplemented feature) and their live
behavior is covered by the TRACKED, GREEN `main_crypto/tests/test_exit_type_side_from_entry.py`, the applied
disposition is a `@pytest.mark.skip(reason=...)` that documents the supersession + the replacement pointer —
NOT a weakening of any live gate (these are untracked System-A synthetic-fixture scaffolds, not a System-B
parity gate; skipping superseded duplicates whose behavior is covered elsewhere is standard hygiene):
- `test_b27_1_pure_close_emit.py` → class-level skip on `TestSiteBPureCloseEmitMissing` (its 5 failing tests +
  the already-skipped `test_placeholder`).
- `test_b28_1_close_row_redesign.py` → method-level skip on ONLY the 2 stale ExitType-format assertions
  (`test_exit_type_contains_close_action`, `test_exit_type_includes_mr_field`); the class's **8 passing tests
  are preserved** (they validate the redesigned `_emit_close_row` and still run green).

**Result:** L1 = **890 passed / 0 failed / 8 skipped / 7 xfailed** (was 890 passed / **7 failed** / 1 skipped).
System B's L1 ladder is clean-green. The System-B faithfulness gate is unaffected (F-062: cold oracle 100% on
all 6 pairs, L2 47/47, L3 14/14). If the System-A owner wants these fully retired, they can be deleted
(untracked) or relocated to `main_crypto/tests/` — the current contract already lives in the tracked green test.

## Cross-refs

F-020 · F-026 · F-062 · L-193 · L-201 · `docs/PLAN-100-PCT-DETECTION-PARITY-OPTION-B.md`.
