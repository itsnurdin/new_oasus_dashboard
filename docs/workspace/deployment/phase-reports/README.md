# `docs/workspace/deployment/phase-reports/` - Phase reports (R9)

Last verified: 2026-11-12

## Purpose
One report per completed phase/session (86 files), using `TEMPLATE.md` (executive summary, files changed, before/after logic, testing, bugs, discoveries, deferred items, next phase, checklist). Part of the OASUS workspace SSOT `docs/workspace/`: canonical in the hub repo `new_main_crypto`, mirrored into the other OASUS repos by `tools/workspace/sync_workspace_docs.py` (edit only in the hub). Inside these files `docs/...` means `docs/workspace/...`; `main_crypto/`, `reference_*`, `refactor_crypto/` are folders of the old workspace layout, not among the five OASUS repos.

## Contents
| Item | Type | What it is for |
|------|------|----------------|
| `PHASE-4 ... PHASE-15-SESSION-*-REPORT.md` | file | System A legacy refactor phases 4-15 (sessions 7-26) |
| `PHASE-B1 ... PHASE-B40-SESSION-*-REPORT.md` | file | System B phases B1-B40 (sessions 27-123), incl. B22 state-of-work and B26 diagnostic |
| `PHASE-P0-P3 ... PHASE-P12-AB-new_main_crypto-REPORT.md` | file | System A repo `new_main_crypto` phases P0-P12 incl. the A+B assembler |
| `PHASE-FULLAQ-P0-SESSION-121-REPORT.md` | file | Full-AQ P0 report |
| `E2E-SESSION-123-new_main_crypto-vs-refmc2.md` | file | E2E verification: new_main_crypto (A+B fused) vs reference_main_crypto2, all 6 pairs |
| `PHASE-GOLDPROD-S11-B-REPORT.md` | file | Gold-prod track S11: System B state + tests (B-W9..B-W11), 2026-11-21 |
| `PHASE-GOLDPROD-S13-A-REPORT.md` | file | Gold-prod track S13: System A quality (A-W6..A-W8), 2026-11-21 |
| `PHASE-GOLDPROD-S14-A-REPORT.md` | file | Gold-prod track S14: System A A-W9 split, 2026-11-21 |
| `PHASE-GOLDPROD-S15-REPORT.md` | file | Gold-prod track S15: close-out re-audit of A, B, C (grades B-, A-, A-), 2026-11-21 |
| `PHASE-GOLDPROD-S16-REPORT.md` | file | S16 mechanical burn-down: C clean (long functions, shims, type-ignore, big tests), A format 0 / mypy 1 / ruff 2471, B format 0 / ruff 393 / 0 long functions (PARTIAL) |
| `TEMPLATE.md` | file | Report template |

## How it is used / entry points
- New reports: `PHASE-<ID>-SESSION-<N>-REPORT.md` from `TEMPLATE.md`.

## Conventions
- R9 (`.claude/rules/non-negotiables.md`): one report per completed refactoring phase or major session; a VM deployment day is logged in `../../Progress/13-SERVER-CRYPTO-SET-STORY-SEPT-LOAD.md` instead.
- Edit only the hub copy (`new_main_crypto/docs/workspace/`), then run `sync_workspace_docs.py --apply`; edits made in a mirror are not synced back.

## Related
- `../README.md`
- Test reports: each repo's own `docs/test-reports/` (outside `docs/workspace/`)
- Parent: `../README.md`
- Workspace start: `docs/workspace/START-HERE.md`
