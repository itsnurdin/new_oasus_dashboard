# ECC Findings — Confirmed Technical Discoveries

> Last verified: 2026-11-12. Part of the OASUS workspace SSOT `docs/workspace/`: canonical in the hub repo `new_main_crypto`,
> mirrored into the other OASUS repos by `tools/workspace/sync_workspace_docs.py` (edit only in the hub).

Structured findings register: ground-truthed discoveries that affect design or parity work.
Heavier-weight than a LESSONS-LEARNED bullet; each finding has evidence and consequences.
**MANDATORY:** file a finding when a session ground-truths something non-obvious.

## Rules

1. One file per finding: `F-{NNN}-{short-slug}.md` (use [TEMPLATE.md](TEMPLATE.md)).
2. A finding states: claim, evidence (commands + output), consequence, action taken.
3. LESSONS-LEARNED.md keeps the one-paragraph version with a pointer here for details.
4. Findings are immutable once CONFIRMED — corrections get a new finding that supersedes.

## Index

This folder holds F-001..F-079 (78 files, no F-038) + `TEMPLATE.md`. The complete one-line index, grouped by system, is
`../../Progress/08-FINDINGS-INDEX.md`; the table below is the original list (F-001..F-013, 2026-06).

| ID | Date | Title | Status |
|----|------|-------|--------|
| [F-013](F-013-pipeline-track-machinery-goes-dormant-midrun.md) | 2026-06-14 | Pipeline track machinery goes dormant mid-run (abtc stops candle 7148); triple-key metric was misleading — true full-output 5-col 7–61% | OPEN |
| [F-012](F-012-magroute-main-negative-cross-hit-misclassification.md) | 2026-06-14 | MAGROUTE_MAIN cross-depth off-by-one + TpPdL anchor from track-creation timing (5 pairs) | PARTIAL (anchor fixed) |
| [F-011](F-011-f009-pipeline-rerun-improves-5col-parity.md) | 2026-06-11 | F-009 re-run: peth 63.7%, pbtc 62.7% 5-col (+6pp), TpPdLnum 87% | CONFIRMED |
| [F-010](F-010-mc-id-uuid-not-comparable-across-runs.md) | 2026-06-11 | MC_id is uuid4 — 0% prefix overlap across runs; not a parity metric | CONFIRMED |
| [F-009](F-009-aqlogic-ac-row-shape-fix.md) | 2026-06-11 | AQlogicAC row fix: MC_id from last_real, TpPdLnum=None | CONFIRMED |
| [F-008](F-008-triple-key-unlocks-a-side-57pct-parity.md) | 2026-06-11 | Triple-key alignment → peth/pbtc 57% A-side 5-col parity (not 23%) | CONFIRMED |
| [F-007](F-007-replay-fresh-engine-fixes-pbtc-state-carryover.md) | 2026-06-11 | Fresh-engine replay fixes pbtc B3 state carry-over (0%→3.2%, rows 0–3 exact) | CONFIRMED |
| [F-006](F-006-triple-key-insufficient-for-payload-parity.md) | 2026-06-11 | Triple-key alignment insufficient — MC_id differs on all aligned rows, strict=0 | CONFIRMED |
| [F-005](F-005-peth-positive-control-proves-b-logic.md) | 2026-06-11 | peth 19.4% exact parity at cCycle=None proves B logic correct when A aligns | CONFIRMED |
| [F-004](F-004-zone-divergence-on-aligned-rows.md) | 2026-06-11 | Aligned rows show Z1/GVA-Post vs ref None/Z3/Z6 — B3 state-init blocker | CONFIRMED |
| [F-003](F-003-action-string-blocks-triple-alignment.md) | 2026-06-11 | Action-string mismatch blocks triple-key align (17 rows) — B2 | CONFIRMED |
| [F-002](F-002-a-side-timestamp-gap-blocks-alignment.md) | 2026-06-11 | 93.5% missing ref rows have no pipeline timestamp — B1 A-side blocker | CONFIRMED |
| [F-001](F-001-reference-csv-warm-ema-state.md) | 2026-06-10 | Reference CSVs carry production warm EMA state; cold-start batch cannot match early window | CONFIRMED |

*(When filing a new finding, add its row to `../../Progress/08-FINDINGS-INDEX.md`.)*
