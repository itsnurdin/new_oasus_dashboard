# `docs/workspace/main_aqsingle/aq/` - System B aq package docs

Last verified: 2026-11-12

## Purpose
Per-package documentation for System B `aq/` (AQ Single Story, the downstream consumer of A tracker rows). Part of the OASUS workspace SSOT `docs/workspace/`: canonical in the hub repo `new_main_crypto`, mirrored into the other OASUS repos by `tools/workspace/sync_workspace_docs.py` (edit only in the hub). Inside these files `docs/...` means `docs/workspace/...`; `main_crypto/`, `reference_*`, `refactor_crypto/` are folders of the old workspace layout, not among the five OASUS repos.

## Contents
| Item | Type | What it is for |
|------|------|----------------|
| `engines/` | dir | AQSingleEngine |
| `processors/` | dir | System B processors |
| `state/` | dir | AQSingleState |

## How it is used / entry points
- Read-only reference material; open the files directly (no code entry points).

## Conventions
- Reference material: add no new work notes here. Current status goes to `docs/workspace/Progress/`; repo-specific docs go to the owning repo's own `docs/` (outside `docs/workspace/`).
- Edit only the hub copy (`new_main_crypto/docs/workspace/`), then run `sync_workspace_docs.py --apply`; edits made in a mirror are not synced back.

## Related
- `../README.md`
- `../../../../.claude/rules/main_aqsingle.md`
- Parent: `../README.md`
- Workspace start: `docs/workspace/START-HERE.md`
