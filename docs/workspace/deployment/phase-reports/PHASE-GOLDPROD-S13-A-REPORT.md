# Phase gold-prod S13 — System A quality (A-W6..A-W8) Report
> **Date:** 2026-11-21
> **Session:** gold-prod fix track S13 (plan `ECC/planning/PLAN-GOLD-PROD-FIX-20261120.md`, hand-off `AUDIT-2026-11-20-GOLD-PROD-HANDOFF.md` section 7)
> **Phase Status:** COMPLETE (A-W6, A-W7, A-W8)
> **Author:** Claude Code + nurdinhijra

---

## 1. Executive Summary

Wave 4 changes no output row of System A. S13 first made the System A regeneration check a committed tool (GATE A), then closed three packages:
A-W6 (the audit's loop-mutation findings, one accepted with a rebuild and one refused with evidence), A-W7 (one repo root, typed fail-fast
settings, entry points, parameterised review runners, dead scripts removed) and A-W8 (characterisation tests and branch coverage of the hot
functions). After every merge GATE A and the six B CSVs regenerated through A were identical.

| Metric | Before | After |
|--------|--------|-------|
| Tests passing / skipped | 528 / 119 | 656 / 119 (with `sr_config.py`), 645 / 130 (without) |
| Total branch coverage | 42.5 % (floor 38) | 82.5 % with `sr_config.py`, 50.5 % standalone (floor 48) |
| `tracker_loop` / `transition` / `run_aq_pass` branches covered | 28/384, 87/108, 0/156 | 288/384, 108/108, 135/156 |
| ruff debt / format debt / mypy | 3447 / 108 / 19 | 3285 / 98 / 19 |
| System A rows (GATE A, 6 pairs) | identical | identical |

---

## 2. Objectives
- [x] A-W6 (A9): prove whether TPAction mutates mid-loop and hoist `tp_dict` if safe; `tracker_loop` iterate a snapshot.
- [x] A-W7 (A12, A18): `pipeline/_paths.py`, typed `Settings.from_env` with fail-fast, parameterised `sept45` runners, delete dead scripts, `[project.scripts]`.
- [x] A-W8 (A4, A16): characterisation tests for the D-013 magroute-None sites, an end-to-end fixture-day test, branch coverage of `tracker_loop`, `transition`, `run_aq_pass`.

---

## 3. Files Changed (repo A `new_main_crypto`)
| File | Change | Notes |
|------|--------|-------|
| `pipeline/sept_runners/gate_a_rows.py`, `tests/unit/test_gate_a_rows.py` | ADDED | GATE A, six pairs in parallel, MC_id normalised |
| `new_main_crypto/aq/aq_pass.py` | MODIFIED | `tp_index` / `without_route`, index built once and rebuilt after the cleanup |
| `new_main_crypto/domain/tracker_loop.py` | MODIFIED | `live_tracks` (explicit live iteration, documented) |
| `pipeline/_paths.py`, `_window.py`, `_sheet.py`, `new_main_crypto/infrastructure/config/settings.py` | ADDED | repo root, window / sheet helpers, `Settings` + `ConfigError` |
| `pipeline/**` runners, `pyproject.toml` | MODIFIED | imports, `main(argv)`, `--pair` / `--day`, entry points, `pipeline*` package |
| `harness/gen_sysAonly_ref_csv.py`, `probe_dual_sink.py`, `trace_abtc_crash.py` | DELETED | one-shot investigations, unreferenced in all five repos |
| `tests/unit/test_aw6_*`, `test_aw7_*`, `tests/integration/test_e2e_*`, `test_gate_a_pbtc.py`, `tests/unit/test_aq_pass_run.py`, `test_tracker_loop_branches.py`, `test_cycle_state_machine_branches.py`, `test_mag_route_none_guards.py` | ADDED | proofs and characterisation |

---

## 4. Logic Refactored — Before vs After
### 4.1 `run_aq_pass` TPAction index (A-W6)
Before: `tp_dict = {frozenset(item['orders']): item ...}` rebuilt at the top of every order iteration. After: built once; rebuilt right after the
loop's own cleanup (`state.TPAction = without_route(...)`), the only place TPAction changes (`MRCEnd`, `close`, the AQlogic emission only read
it). A plain hoist with `del tp_dict[key]` is not equivalent: the cleanup compares lists, the index keys by frozenset (shown on duplicate keys).
### 4.2 `tracker_loop` iteration (A-W6)
The audit proposed iterating a snapshot. Measured with GATE A: it changes 5 of 6 Sept pairs (pbtc 24 Sep 07:01: `MR` `MCEND` instead of `1`,
other TpPdL and MC), because the loop appends and inserts (`tracker.insert(index + 1, ...)`) tracks that are visited later in the same candle.
Refused; `live_tracks()` spells the live iteration out with the reason, seeded property test against `enumerate` on a list and on the real `Tracker`.

---

## 5. Testing Report
- pytest 656 passed / 119 skipped (with `OASUS_SR_CONFIG_DIR`), 645 / 130 without; ruff, format, mypy ratchet not grown (shrunk, locked).
- GATE A: `OASUS_SR_CONFIG_DIR=<folder> python3.10 pipeline/sept_runners/gate_a_rows.py` = identical (6 pairs, ~13 s). B replay through A: `diff -r` empty.
- Mutation check: replacing `live_tracks` with a snapshot makes `tests/integration/test_gate_a_pbtc.py` fail (pbtc row 1080, 24 Sep 07:01).

---

## 5b. Bugs Found and Fixed
- Independent review (no CRITICAL / HIGH): `tp_dict` built only when the candle has orders (as before); the replay test skips only for a missing B
  package; a regeneration helper for the digest table (`python3.10 -m tests.integration.test_e2e_pair_digests`, verified equal to the pinned table).
- While working: `ruff format` on a file with format debt rewrote it entirely; the file was restored with `git show HEAD:<path>` and only the change
  re-applied (lesson: never run `ruff format` on a debt file, the ratchet counts files).

---

## 6. Non-Obvious Discoveries
- The loop iteration semantics of `tracker_loop` are load bearing (see 4.2); the audit idea was unsafe.
- Engine slices longer than 3000 candles are not prefixes of the full run: `SRManager.setlines` scans all candles (faithful port, not look-ahead).
- Five latent reference behaviours pinned by the A-W8 tests (OD-S13-a-w8-findings): half-effective D-013 guards, `OrderBook.open` / `close` raising,
  C4 delay double queue, two dead `run_aq_pass` branches.
- The D-013 line numbers of the audit (404, 412, ...) do not match the file; tests name the real sites by current line.

---

## 7. Known Issues / Deferred Items
- `sr_config.py` is not in the repo: e2e / digest / pbtc tests skip in CI and on a PC without it. The safety net for A-W9 is GATE A + these tests on a PC that has it.
- Digests pin today's output: an intended output change needs the regeneration helper and a decision.
- A-W3 (isDone drop, D-11 answered), A-W9, A-W10 remain.

---

## 8. Next Phase Preview
S14: A-W9 (split `transition`, `Magroute`, `tracker_loop`, `variables`, `run_aq_pass`, one function per commit, GATE A + pbtc test + digests after each), A-W10; S15 close-out re-audit.

---

## 9. Checklist Verification
- [x] No output change (GATE A and 6 B CSVs identical), no VM action
- [x] Tests green, ratchet not grown (locked), floor raised 38 -> 48
- [x] Docs: A `docs/PROGRESS.md`, hand-off tracker, plan, Progress/02, ECC PROGRESS, operator decisions
- [x] Commits without attribution
