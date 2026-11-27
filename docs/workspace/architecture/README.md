# `docs/workspace/architecture/` - Workspace architecture notes

Last verified: 2026-11-12

## Purpose
Workspace-level architecture notes for the trading system (written for the legacy `main_crypto` refactor). Part of the OASUS workspace SSOT `docs/workspace/`: canonical in the hub repo `new_main_crypto`, mirrored into the other OASUS repos by `tools/workspace/sync_workspace_docs.py` (edit only in the hub). Inside these files `docs/...` means `docs/workspace/...`; `main_crypto/`, `reference_*`, `refactor_crypto/` are folders of the old workspace layout, not among the five OASUS repos.

## Contents
| Item | Type | What it is for |
|------|------|----------------|
| `COMPONENT-MAP.md` | file | Component map |
| `DATA-FLOW.md` | file | Data flow |
| `PROCESS-FLOW.md` | file | Per-candle processing flow |
| `REFACTORING-DELTA.md` | file | Refactoring delta phase 0 -> 10 |

## How it is used / entry points
- Read-only reference material; open the files directly (no code entry points).

## Conventions
- Reference material: add no new work notes here. Current status goes to `docs/workspace/Progress/`; repo-specific docs go to the owning repo's own `docs/` (outside `docs/workspace/`).
- Edit only the hub copy (`new_main_crypto/docs/workspace/`), then run `sync_workspace_docs.py --apply`; edits made in a mirror are not synced back.

## Related
- Current five-repo map, contracts and data flow: `../WORKSPACE-MAP.md`
- Current System A architecture: `<ROOT>/new_main_crypto/docs/architecture/README.md` (hub repo docs, not mirrored); every repo keeps its own architecture docs in its own `docs/`
- Parent: `../README.md`
- Workspace start: `docs/workspace/START-HERE.md`
