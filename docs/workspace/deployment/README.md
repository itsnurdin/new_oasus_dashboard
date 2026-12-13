# `docs/workspace/deployment/` - Deployment plan and phase reports

Last verified: 2026-11-12

## Purpose
Main-logic refactoring plan and the phase reports required by R9. Part of the OASUS workspace SSOT `docs/workspace/`: canonical in the hub repo `new_main_crypto`, mirrored into the other OASUS repos by `tools/workspace/sync_workspace_docs.py` (edit only in the hub). Inside these files `docs/...` means `docs/workspace/...`; `main_crypto/`, `reference_*`, `refactor_crypto/` are folders of the old workspace layout, not among the five OASUS repos.

## Contents
| Item | Type | What it is for |
|------|------|----------------|
| `REFACTOR-MAIN-LOGIC-PLAN.md` | file | Main logic refactoring plan (checklists referenced by phase reports) |
| `phase-reports/` | dir | PHASE-*-SESSION-*-REPORT.md files + TEMPLATE.md |

## How it is used / entry points
- `REFACTOR-MAIN-LOGIC-PLAN.md` is reference material; `phase-reports/` receives a new report per completed phase (R9).
- The VM Set Story deployment (trading-day loads into `sst`) is planned in `../DEPLOYMENT-PLAN.md`, gated by `../DEPLOYMENT-CHECKLIST.md` and logged in `../Progress/13-SERVER-CRYPTO-SET-STORY-SEPT-LOAD.md`, not here.

## Conventions
- Current status goes to `docs/workspace/Progress/`; repo-specific docs go to the owning repo's own `docs/` (outside `docs/workspace/`).
- Edit only the hub copy (`new_main_crypto/docs/workspace/`), then run `sync_workspace_docs.py --apply`; edits made in a mirror are not synced back.

## Related
- Test reports: each repo's own `docs/test-reports/` (outside `docs/workspace/`)
- Parent: `../README.md`
- Workspace start: `docs/workspace/START-HERE.md`

- [AUDIT-GOLD-PROD-ABC-2026-12-12.md](AUDIT-GOLD-PROD-ABC-2026-12-12.md) - read-only audit of A / B / C / DB / realtime / ops (6 lenses + skeptics): scorecard, findings, roadmap, operator decisions.
- [PROGRAM-GOLD-PROD-LIVE.md](PROGRAM-GOLD-PROD-LIVE.md) - gold-prod live program P1 .. P5: status per item, acceptance criteria, dependencies, VM runbooks, operator gates (2026-12-13).
