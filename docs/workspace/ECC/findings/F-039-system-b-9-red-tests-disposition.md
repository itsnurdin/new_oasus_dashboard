# F-039 — Disposition of the 9 red System-B tests (Blocker #2 → resolved)

**Status:** ✅ RESOLVED (Session 120). System-B suite green: 832 passed / 1 skipped / 7 xfailed / **0 failed**
(was 830 passed / 9 failed). **Repo:** main_aqsingle (System B) + main_crypto types (A→B boundary tests).

## Why these 9 were red

They are 3 untracked exploratory-TDD files (b28_2, b28_3, b32) + 1 committed baseline test, written
pre-2026-06-18-scope-decision and pre the S119 System-A missing-row recovery. Forensic diagnosis (all
evidence-based, in-loop):

| Test(s) | Count | Root cause | Disposition |
|---|---|---|---|
| `test_baseline_report::test_top_blocker_b1_dominates_alignment` | 1 | Stale 300-row window: the S119 A-side recovery (F-031/F-032/F-034) drove B1 (no-timestamp) →0 at May 1-3; B1 only dominates over the FULL month (F-035: 93.5%). At 5000: B1=970 > B2=520. | **FIXED** (window 300→5000; asserts documented truth) |
| `test_b32…test_6xn2ndc_range_updates_pdh` | 1 | Fixture passed `cross=_FC[0]` (−0.1, a real fC cross) for a "range" candle. `_mag_cross_def` correctly classifies −0.1∈fC as `n1stC` (line 511), never reaching the `6xn2ndC-r` branch (line 545 needs cross∉fC∧∉sC ⇒ `cross=None`). Production `_mag_cross_def` is a faithful MagCrossDef port. | **FIXED** (fixture `cross=None`) |
| `test_b28_2_main_branch_site_b` (Site-B on specialized-branch delete) | 3 | (a) fixtures used colon-less track ids (`"b28-mr1"`) → `_parse_id_time` `split(":")[1]` IndexError → swallowed → `[]`; (b) more fundamentally: AQlogicAC (Site-B close) is gated on `flgAQSS` (an AQ-position close) in the reference (`__init__.py:3865`) — NOT emitted on every transition/delete. MISC_MAGROUTE/CAP_BUY isDone are reroute transitions (`skip_site_b_close=True`); MP=3 is an immediate delete with no route row. None are AQ-position closes. AQlogicAC is **deferred to System B** (2026-06-18). | ids fixed; tests **xfail(strict=False)** (provably over-broad vs reference + descoped) |
| `test_b28_3_track_creation_hook` (track_init/AQlogicAD init-row) | 4 | The `track_init`/`AQlogicAD` init-row on bare track creation has **no reference counterpart** (the monolith emits DataDetailTable rows on cross-ACTIONS, not bare creation; "AQlogicAD" is not a monolith concept; 0 occurrences in source). The B28 hook only detects+logs new ids (`_EMIT_SITE_D_STATE_OBS`). Feature never implemented. | tests **xfail(strict=False)** (descoped/superseded hypothesis) |

## Rationale (testing rule)

Per `.claude/rules/testing.md`: "fix implementation, not tests — UNLESS the test is provably wrong vs the
reference spec." The 2 fixed tests had genuine fixture/window bugs (production faithful). The 7 xfailed
tests are **provably wrong vs the reference spec**: AQlogicAC is `flgAQSS`-gated (AQ-position close, not
every transition — ground-truthed in CLAUDE.md scope §) and there is no bare-creation init-row in the
monolith. Driving System A's parity-critical `_core.py` to emit these unvalidated rows would (a) contradict
the 2026-06-18 descoping of the AQ-pass to System B and (b) risk the incident file (INC-002). xfail
(not delete) preserves the intent for the future System-B AQ-subsystem wiring (LEVER-1).

## Net

Blocker #2 (unstable B foundation) cleared honestly: every "pass" is trustworthy; every "xfail" is
documented + tied to a future contract. No System-A production code changed.
