# main_aqsingle — Documentation Hub (System B: AQ Single Story)

> Last verified: 2026-11-12. Part of the OASUS workspace SSOT `docs/workspace/`: canonical in the hub repo `new_main_crypto`,
> mirrored into the other OASUS repos by `tools/workspace/sync_workspace_docs.py` (edit only in the hub). Historical hub of the
> legacy proven port (old `main_aqsingle/`, not one of the five OASUS repos). The locked System B repo is `new_main_aqsingle`
> (its own `docs/`; status `../Progress/04-SYSTEM-B-new_main_aqsingle.md`); "R10 mirror rule" below is the old layout's rule.

**Last Updated:** 2026-06-10
**Repo:** `main_aqsingle/` · **Plan:** `../ECC/planning/main_aqsingle.md` · **Rules:** `.claude/rules/main_aqsingle.md`

This folder mirrors the repo structure (R10). Every process, script, or config change in
`main_aqsingle/` must update the matching doc here in the same session.

## What System B Does

Consumes System A tracker rows (Kafka `aq_single_input` in production, reference CSVs in
testing) → produces the AQ Single Story per pair: cCycle zones (Z0–Z6), VA0/VA1/VA2
counting, Xpip tracking, AC/AO triggers → publishes to `aq_single_output`.

## Contents

| Doc | Covers |
|-----|--------|
| [HOW-TO-RUN.md](HOW-TO-RUN.md) | Test layers, parity harness, run commands |
| [PROGRESS.md](PROGRESS.md) | Repo-level progress pointer (history in docs/ECC/PROGRESS.md) |
| [aq/engines/](aq/engines/documentation.md) | AQSingleEngine |
| [aq/processors/](aq/processors/documentation.md) | VA/Zone/Xpip/AC/AO processors |
| [aq/state/](aq/state/documentation.md) | AQSingleState (data_temp port) |
| [tests/](tests/documentation.md) | 4-layer validation: unit → integrity → parity → harness |
| [PARITY-RESULTS-VS-REFERENCE.md](PARITY-RESULTS-VS-REFERENCE.md) | Cold-start parity vs `reference_main_crypto` (D-007 (b) gate, S123 2026-07-02: 100% on all 6 pairs) |
| [PLAN-NEW-AQSINGLE-REWRITE.md](PLAN-NEW-AQSINGLE-REWRITE.md) | Plan of the from-scratch rewrite `new_main_aqsingle` (user decision 2026-07-03) |
| [PLAN-REFACTOR-FULL-AQSINGLE.md](PLAN-REFACTOR-FULL-AQSINGLE.md) | Historical plan: full refactor of `aqsingle.py` into `main_aqsingle` |
| [MASTER-PROMPT-REFACTOR-FULL-AQSINGLE.md](MASTER-PROMPT-REFACTOR-FULL-AQSINGLE.md) | Historical master prompt for that refactor |
| [MASTER-PROMPT-CONTINUE-SYSTEM-B-100PCT.md](MASTER-PROMPT-CONTINUE-SYSTEM-B-100PCT.md) | Historical master prompt: continue System B to 100% |

## Status Snapshot (2026-06-10)

- 781+ tests passing; phases B0–B36 landed
- Emission sites B/C/D wired (close rows, open rows, state observations)
- Parity capped by System A track-creation timing — see `../ECC/planning/main_crypto.md`
