# `docs/workspace/dashboard/` - Dashboard notes

Last verified: 2026-11-12

## Purpose
Notes on loading engine results into the dashboard. Part of the OASUS workspace SSOT `docs/workspace/`: canonical in the hub repo `new_main_crypto`, mirrored into the other OASUS repos by `tools/workspace/sync_workspace_docs.py` (edit only in the hub). Inside these files `docs/...` means `docs/workspace/...`; `main_crypto/`, `reference_*`, `refactor_crypto/` are folders of the old workspace layout, not among the five OASUS repos.

## Contents
| Item | Type | What it is for |
|------|------|----------------|
| `PUSH-REFERENCE-RESULTS-TO-3000.md` | file | Pushing `reference_main_crypto` results to the dashboard on localhost:3000 |

## How it is used / entry points
- Read-only reference material; open the files directly (no code entry points).

## Conventions
- Reference material: add no new work notes here. Current status goes to `docs/workspace/Progress/`; repo-specific docs go to the owning repo's own `docs/` (outside `docs/workspace/`).
- Edit only the hub copy (`new_main_crypto/docs/workspace/`), then run `sync_workspace_docs.py --apply`; edits made in a mirror are not synced back.

## Related
- Current dashboard repo (React + FastAPI, VM `sst` load migrations): `<ROOT>/new_main_dashboard/` (`../WORKSPACE-MAP.md` section 2)
- System A repo dashboard deploy configs and local ports: `<ROOT>/new_main_crypto/deploy/dashboard/README.md`, `<ROOT>/new_main_crypto/.claude/rules/services-ports.md` (hub repo, not mirrored)
- Parent: `../README.md`
- Workspace start: `docs/workspace/START-HERE.md`
