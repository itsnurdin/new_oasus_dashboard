# `docs/workspace/main_crypto/data/` - Legacy parity data tables

Last verified: 2026-11-12

## Purpose
Small CSV summaries of legacy parity measurements (documentation data, not engine input). Part of the OASUS workspace SSOT `docs/workspace/`: canonical in the hub repo `new_main_crypto`, mirrored into the other OASUS repos by `tools/workspace/sync_workspace_docs.py` (edit only in the hub). Inside these files `docs/...` means `docs/workspace/...`; `main_crypto/`, `reference_*`, `refactor_crypto/` are folders of the old workspace layout, not among the five OASUS repos.

## Contents
| Item | Type | What it is for |
|------|------|----------------|
| `parity_summary.csv` | file | Per version/pair: ref rows, matched, match %, sync row/date, after-sync scores |
| `cross_version_comparison.csv` | file | Per pair: version A vs B totals, common keys, full match % |
| `sync_points.csv` | file | Per version/pair sync row, TpPdL time/num, date, after-sync % |

## How it is used / entry points
- Read-only reference material; open the files directly (no code entry points).

## Conventions
- Reference material: add no new work notes here. Current status goes to `docs/workspace/Progress/`; repo-specific docs go to the owning repo's own `docs/` (outside `docs/workspace/`).
- Edit only the hub copy (`new_main_crypto/docs/workspace/`), then run `sync_workspace_docs.py --apply`; edits made in a mirror are not synced back.

## Related
- `../../Progress/09-PARITY-RESULTS-CURRENT.md`
- Parent: `../README.md`
- Workspace start: `docs/workspace/START-HERE.md`
