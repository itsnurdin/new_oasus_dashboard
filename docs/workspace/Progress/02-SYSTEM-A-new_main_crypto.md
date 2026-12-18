# 02 — System A: `new_main_crypto` (clean-arch track, vs `reference_main_crypto2`)
> Part of the `docs/Progress/` progress-tracking set (see `00-INDEX.md`). Living document — update on every
> session/deployment/migration/refactor/decision touching this track (see `.claude/rules/progress-docs.md`).
> Status: **ACTIVE — primary System-A effort** · Last updated: 2026-07-25
> Detailed May-2025 investigation arc (F-059..F-079, long): see companion file
> `02b-SYSTEM-A-new_main_crypto-may2025-investigation.md`.

> **2026-11-22 restructure:** the flat module folders were regrouped by business meaning (A `domain/{signals,vocabulary,state,tracking,cycles}` + `domain/routes/{model,buy,f02_f03,magnetic}`, B `aq/processors/{foundation,aq_math,triggers,zones,label_families,cycle_day}`, C `aqset_story/processors/{rt_candidate,set_egva,rtq,interrupts,lockouts,set_prio,set_accounting,sp_scan}`). Old paths in dated reports below are history; the old-to-new maps are `new_main_crypto/docs/architecture/module-path-map.md`, `new_main_aqsingle/aq/processors/README.md` and `new_main_aqset_story-/aqset_story/processors/README.md`.

## Overview

`new_main_crypto/` is a **clean-architecture (ports/adapters) rewrite** of the **newer, SERVER-production**
monolith `reference_main_crypto2/modules/cycles/__init__.py` (4667 lines, ~13,520 LOC total, READ-ONLY, R13/G2)
— distinct from the older `reference_main_crypto` (ref1) that `main_crypto` targets. It exists because the
`main_crypto`/ref1 track hit a structural Phase-4 cycle-engine-timing ceiling (see `01-SYSTEM-A-main_crypto-legacy.md`)
and because `reference_main_crypto2` is the actual server production engine and runs cleanly on all 6 pairs
(the older `main_crypto` target does not).

Unlike ref1 (which keeps System B in a standalone `aqsingle.py`), ref2 has System B **inline** in the same
`__init__.py` (the AQ-pass loop, lines 3468–4106, plus helpers 143–265 — there is no separate file). So this
track ports **both System A and System B together** ("A+B fused") rather than splitting them into two packages.

Entry point: `new_main_crypto/harness/gen_new_dashboard_csv.py --emit <pair> [--month june|may]`, which drives
`application.engine_runner.EngineRunner` over injected static ports (`StaticNpyOHLCProvider`,
`StaticSRConfigProvider`, `CsvRowSink`) — no monkeypatching, no reference import, no ad-hoc replay.

**Governance (G1, non-negotiable):** commit & push for this repo are **MANUAL, user-only** — no agent/CI
auto-commit or auto-push. This deliberately overrides the workspace's global auto-push rule for this one repo.
As of 2026-07-25, `new_main_crypto/` has **never been committed** — it is a large untracked directory on disk,
including the most recent poly-ordering fix (F-077, see below).

## Phase Progression (P0–P12, all completed in a single intensive session, 2026-06-27)

All phase reports live in `docs/deployment/phase-reports/PHASE-*-new_main_crypto-REPORT.md`.

| Phase | What it delivered | Gate result |
|---|---|---|
| **P0–P3** | Foundation, MACD/signal indicators, SR manager, cross detector (the parity keystone) | PASS, 6/6 |
| **P4** | State substrate — all domain data-holders `EngineState` composes | PASS |
| **P5** | Route builders + sling + MRCEnd leaf logic (pure builders verified now; stateful mutators deferred to P7) | PASS |
| **P6** | Cycle State Machine (status FSM, `process()` §F, 4307-4665) — proven isolated from the tracker loop first | **0 core divergences, 6/6** |
| **P7** | Tracker Dispatch Loop (`process()` §A+B+C, 2042–3443, minus the AQ pass) — the largest, most coupled region | **0 divergences, 6/6** |
| **P8** | Table Emission layer + **F-060** (a scope-defining finding, see below) | Byte-faithful; golden-row parity re-scoped per D-011 |
| **P9** | First-class static path — assembled architecture, zero reference/monkeypatch dependency | All green (re-scoped D-011) |
| **P10–P11** | Live adapters (parity-neutral) + release gate (no-excluded-code guard, determinism check) | PASS — **System-A refactor COMPLETE** |
| **P12 "A+B assembler"** | Ported the inline System-B AQ pass (`aq/aq_pass.py`, `aqfn.py`, `emission.py`, 503 lines) per user-authorized scope expansion **D-012**, to close the golden-OUTPUT gap discovered at P8/F-060 | **score_parity = 100%/6, full-CSV byte-diff = 0 cell-diff, 6/6** |

Most phases were executed via dedicated dynamic Workflows (e.g. P5 `wf_775275f5-f23`, P6 delegated to a
focused Opus agent, P9 `wf_74ad73c7-44f`, P12 `wf_e0f7a9e7-ccd`), with every gate **independently re-run by the
lead** afterward — no phase was accepted on agent self-report alone.

## Parity Gate Definition (G4)

`new_main_crypto/harness/score_parity.py`, scored against the frozen **ref2 June golden**
(`pipeline_runs/may_2025_A_to_B/rows_june_v2/`, generated once from `reference_main_crypto2` per D-008 and
never regenerated mid-refactor):

- **CORE-9** (the authoritative System-A gate): `time, crossnum, MR, EntryType, ExitType, action, route,
  TpPdLnum, TpPdLtime` — scored on tracker rows, AQlogic dropped, `MC_id` uuid excluded.
- **Full 15-col SCORE_COLS** = CORE-9 + `AQnum, AQGTAtype, cross, open, close, formula`.
- Plus a full-CSV byte-diff.

```bash
PYTHONPATH=new_main_crypto python3.10 new_main_crypto/harness/score_parity.py --core
```

**Important tz note:** this engine applies `_AMARKETS_OFFSET_MS = -(3*60*60*1000)` (**−3h**) to amarkets pairs
and `0` to fx (poly passes through with no offset) — this matches `reference_main_crypto2/main2.py:323` exactly.
This is **distinct** from the ref1/INC-001 offset (amarkets −2h, fx +1h) used by the golden CSV and by
`main_crypto`'s A→B pipe — do not conflate the two. (A council review of the REFACTOR-DOCS-AND-REPORTS set
caught and corrected an earlier draft that stated −2h; −3h is the ground-truthed, correct value.)

## Key Decisions (full text: `docs/main_crypto/new_main_crypto/DECISIONS.md`)

| ID | Decision |
|---|---|
| D-001 | Refactor the SERVER engine (`reference_main_crypto2`), not the old `main_crypto`/ref1 track |
| D-002 | Parity excludes `mc_id` (uuid4, non-deterministic) — superseded in method by D-009 |
| D-003 | System-B single-story is out of the CORE scope (inline exclusion) — later partly reversed by D-012 for output assembly |
| D-004 | Clean architecture with ports; static run is first-class (no monkeypatching `Getdata`) |
| D-005 | Commit/push are MANUAL, user-only — same intent as G1 |
| D-006 | Dead code (`old_core1/2.py`, `percent/`, `twin1/2/`, top-level `cycles/variables.py`, `news.py` active logic, `secondary_indicators.py`, `GlobalManagerCross`) is confirmed dead and NOT ported |
| D-007 | Phase-gated, faithful-first — replicate monolith behavior verbatim, no "improvements" |
| D-008 | Golden reference generated ONCE and frozen (`rows_june_v2/`) — never regenerated mid-refactor |
| D-009 | `MC_id` checked STRUCTURALLY (8-hex regex), not by a (non-existent) timestamp suffix — ground-truth correction of the original D-002 assumption |
| D-010 | The path `new_main_crypto/` was occupied by an untracked Rust skeleton; relocated (non-destructive) to `new_main_crypto_rust/` |
| D-011 | System-A parity gate re-scoped to per-candle STATE equivalence (not golden-row parity), after F-060 proved golden-row parity is structurally unachievable for a System-A-only engine |
| D-012 | **A+B row-assembler** — port the inline System-B AQ pass to achieve golden OUTPUT parity (user request, supersedes D-011's row-parity deferral); this is what P12 delivered |
| D-013 | Reference-pattern None/empty guards added so the engine RUNS on May-2025 data (user opt-2) — proven June-safe (guards never fire on June); **honest caveat:** for 4 of 6 pairs the post-guard May continuation past the reference's own crash point is unvalidated (no reference ground-truth there) |
| D-014 | "Only one active mag-route" track-drop rule — **TRIED and REVERTED.** Did not stop the May crash AND broke June parity (6/6→5/6): the reference *deliberately* allows concurrent mag-routes. **Never re-apply this rule.** |
| D-015 | `3xn2ndC` magroute=None → void_F01 close-then-delete pattern (user-approved, verified June-safe) — fixes the abtc May crash by replicating the reference's own `void_F01` sub-case as the first branch when `magroute is None` |

## Current Status & Latest Parity Numbers

**ACTIVE — the primary System-A effort** (main_crypto/ref1 is frozen, see `01-...md`).

- **June 2026 (the tuning dataset):** **100.0% / 6 pairs** — CORE-9, full 15-col SCORE_COLS, and full-CSV
  byte-diff all show **0 cell-diff, 0 extra rows** (F-064).
- **May 2025 (held-out, never tuned on):** **full-month byte-identical to `reference_main_crypto2`** after the
  poly-ordering fix (F-077) — e.g. aeth 2803/2803, fxeth 2696/2696, peth 2823/2823, pbtc 2593/2593 cell-diff-free;
  abtc/fxbtc identical up to the reference's own (May-only) crash point, now handled via D-015.
- Golden-CSV diagnostic (`reference_static_data_aqsingle`, never a gate — see `04-PARITY-METHODOLOGY.md`):
  ref1 row-exact 41–92.5% vs this track (ref2) only 7–11% — this is **expected and not a defect**: the golden
  CSVs are proven to be **ref1-lineage** output, and ref1↔ref2 are genuinely different engines (F-078/F-079,
  full story in `02b-....md`).

**⚠️ Outstanding operational risk:** the F-077 poly-ordering fix (2 files: `static_npy_ohlc.py`,
`probe_ref_may.py`) is verified and applied **on disk** but, per G1, **not git-committed** — `new_main_crypto`
has never been committed at all. Any accidental reset/checkout risks losing this work. Flagged in
`10-NEXT-ACTIONS-AND-PENDING.md`.

## 2026-11-21 - Gold-prod S13 (A-W6..A-W8, quality only, no output change; A `af425a7` .. `2ee337e`)
- GATE A is now a committed tool (`pipeline/sept_runners/gate_a_rows.py`: the engine regenerates the six raw A row files, MC_id normalised;
  needs `OASUS_SR_CONFIG_DIR`). Every S13 merge: GATE A identical, 6 B CSVs through A byte-identical.
- A-W6: TPAction index in `run_aq_pass` built once and rebuilt after the single mutation; `tracker_loop` keeps its live iteration
  (`live_tracks`) because a snapshot changes 5 of 6 Sept pairs (first pbtc 24 Sep 07:01). A-W7: `pipeline/_paths.py`, `Settings.from_env`,
  entry points, `--pair` / `--day`, three dead harness scripts deleted. A-W8: 72 characterisation tests, coverage 42.5 -> 82.5 % (50.5 %
  standalone), five latent reference bugs pinned as FINDINGS (`ECC/planning/OPERATOR-DECISIONS-20261120.md` OD-S13-*). Tests 528 -> 656.

## 2026-11-21 - Gold-prod S14 A-W9 (five large ported functions split, no output change; A `1a1dd46` .. `270dc80`)
- `variables.__init__` x4 -> per-key builders; `transition` -> `CycleStatus` + ordered `STATUS_SEQUENCE` (a walk, because the blocks run sequentially on the live
  status); `run_aq_pass` -> named steps + `AqPassResult`; `Magroute` -> `MagCross` + `_MAG_HANDLERS`; `tracker_loop` -> ordered `TRACK_BLOCKS` + `TickContext` + handler
  modules. Five parallel worktree agents, each proven against a frozen verbatim copy of the old code; GATE A + 6 B CSVs identical after every merge; tests 528 -> 2427,
  coverage 85.7 %, ruff debt 3285 -> 3097. Open: OD-S14-a-w9-leftovers (behaviour-changing OD items, long handlers), A-W10, A-W3.

## Cross-References

- Rules/plan: `docs/main_crypto/new_main_crypto/CLAUDE.md`, `PLAN-REFACTOR.md`, `ARCHITECTURE.md`,
  `LESSONS-LEARNED.md`, `TROUBLESHOOTING.md`, `DECISIONS.md`
- Phase reports: `docs/deployment/phase-reports/PHASE-P0-P3-new_main_crypto-REPORT.md` through
  `PHASE-P12-AB-new_main_crypto-REPORT.md`
- Findings: F-059 (AQ-pass filter no-op), F-060 (golden rows are System-B-seeded), F-061 (held-out May
  faithfulness), F-064 (June 100%/6), F-065 (May faithful-to-crash), F-074…F-079 (golden-lineage investigation,
  full detail in `02b-...md`)
- Lineage/parity synthesis: `docs/REFACTOR-DOCS-AND-REPORTS/02-REFACTOR-TRACKS.md` (Track 4),
  `docs/REFACTOR-DOCS-AND-REPORTS/05-PARITY-RESULTS.md`, `docs/SYSTEM-LINEAGE-MAP.md`
- Deep-dive companion: `docs/Progress/02b-SYSTEM-A-new_main_crypto-may2025-investigation.md`

## 2026-11-21 - Gold-prod S14 A-W10 (engine boundary + constants grouping, no output change)
`engine_stream.run` / `EngineRunner.iter_rows` give the `run(candles) -> Iterator[Row]` boundary; `constants.py` is a facade over five cohesive modules. GATE A and the 6 B CSVs identical, 2662 tests, ruff debt 3097 -> 3080. Open: A-W3, S15.

## 2026-11-21 - Gold-prod S14 A-W3 (isDone bug dropped, CrossCounters base, no output change)
D-11 applied: `MAX_CAPACITY` `isDone` lambda removed (dead path); both Track classes share `domain/cross_counters.py`. GATE A and the 6 B CSVs identical, 2709 tests, ruff debt 3073. Open: S15 close-out.

## 2026-11-21 - Gold-prod S15 re-audit
A graded B- (target B, one notch short): green gates lean on 3073 baselined ruff + 96 format-debt files, 19 mypy errors, coverage floor 48. See `deployment/phase-reports/PHASE-GOLDPROD-S15-REPORT.md`.
- 2026-11-22 S16 (A): format debt 96 -> 0 (AST identical), mypy 19 -> 1, ruff 3073 -> 2471, `sys.path.insert` in `static_sr_config.py` removed; GATE A identical. Report `PHASE-GOLDPROD-S16-REPORT.md`.

## 2026-12-13 - Gold-prod live program P1 (stages 1-3 + D-38; local commits, nothing pushed, no VM write)
Program: `../deployment/PROGRAM-GOLD-PROD-LIVE.md`.
- Stage 1: D-31 legacy live stop recorded (`412baa0`, 24 live tables backed up); quality gate green at HEAD (`84c6f45`), bootstrap installs the pre-commit hook (`242ee67`); D-34 runner writes failing B rows with `B_error` and exits 1 (`0087413`); D-33 versioned SRConfig + fail-closed SR edge (`9f1b803`).
- Stage 2 (D-28 time contract): clock module (`9c8a564`), batch path / xlabels / month tooling (`ca29d5e`), amarkets EU-rule clock + IANA city zones in the MT5 adapter (`a4c7c52`), guard test (`c2bf89d`).
- Stage 3 (D-27): causal SR window behind `SRWindowMode` (default `month_end`, `1e6818f`), read-only row diff preview (`247d60f`), preview report `new_main_crypto/docs/test-reports/2026-12-13-d27-causal-sr-preview.md` (`b870e61`): raw A Sept 11274 -> 17572, Oct 9473 -> 17441, Nov 10499 -> 16416 rows with the causal window; operator questions Q1-Q4 open.
- D-38 Python 3.13: str-Enum format fix (`c2e3d1b`), engine differential per side (`436a366`), CI matrix + hashed lock (`0e87faf`), switch (`90094e9`); proof `docs/test-reports/2026-12-13-d38-python313.md`.
- Council fixes (synthesis): A-02 `postgres_row_sink._city_time` converts an aware ISO string by its instant (before: offset dropped, e.g. `2026-07-01T12:00:00+00:00` rio 13:00 instead of 09:00; no history row affected, the engine writes naive strings); A-03 `RunOptions` / `prepare` coerce `sr_window` / `sr_edge_policy` (unknown value = ValueError before the run) (`506fd86`); backup `sst_before_108_20261213.csv` committed (`6d90ac4`).
- Tests: Python 3.13 3763 passed / 123 skipped; ruff 0 / format 0 / ratchet unchanged (ruff 1372, mypy 1); GATE A Sept / Oct / Nov identical (month_end). CI on 3.13 not run (not pushed) = UNVERIFIED.

## 2026-12-19 - Zone 2 plumbing in System A (local, nothing committed)
Window 23:00 -> 07:00 -> 17:00 ET as an explicit frozen `ZoneSpec` (`domain/clock/et.py`, `ZONE_1` default on every path), `PrePostRange`, `EngineState` / `RunOptions` / `EngineRunner`, `AQTimeConfig`, `_window`, runners `--zone {1,2}`. Experiment (Sept, 6 charts): the Zone 2 A pass changes only `AQGTAtype` -> A runs once per zone. Zone 1 byte identity 18/18 (Sept / Oct / Nov B). Details: repo `docs/PROGRESS.md` (2026-12-19 zone 2, A slice), `docs/architecture/decisions/ADR-001-zone-2-zone-spec.md`, lookup row `A-ADR-001` in `07-DECISIONS-LOG.md`.
