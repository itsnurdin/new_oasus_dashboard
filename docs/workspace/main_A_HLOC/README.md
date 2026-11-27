# `docs/workspace/main_A_HLOC/` - System A (HLOC) documentation set

Last verified: 2026-11-12

## Purpose
Numbered documentation set for System A, the HLOC main trading system. Part of the OASUS workspace SSOT `docs/workspace/`: canonical in the hub repo `new_main_crypto`, mirrored into the other OASUS repos by `tools/workspace/sync_workspace_docs.py` (edit only in the hub). Inside these files `docs/...` means `docs/workspace/...`; `main_crypto/`, `reference_*`, `refactor_crypto/` are folders of the old workspace layout, not among the five OASUS repos.

## Contents
| Item | Type | What it is for |
|------|------|----------------|
| `00-INDEX.md` | file | Index |
| `01-architecture-overview.md` | file | Architecture overview |
| `02-data-flow.md / 03-process-flow.md` | file | Data flow and process flow |
| `04-business-logic.md / 05-components.md` | file | Business logic and component reference |
| `06-parity-testing.md` | file | Parity testing system |
| `07-troubleshooting.md` | file | Troubleshooting guide |
| `08-integration-connectivity.md` | file | Integration and connectivity |
| `09-mermaid-diagrams.md` | file | All Mermaid diagrams |
| `10-known-gaps-deferred.md / 11-session-history.md` | file | Known gaps, session history digest |

## How it is used / entry points
- Read-only reference material; open the files directly (no code entry points).

## Conventions
- Reference material: add no new work notes here. Current status goes to `docs/workspace/Progress/`; repo-specific docs go to the owning repo's own `docs/` (outside `docs/workspace/`).
- Edit only the hub copy (`new_main_crypto/docs/workspace/`), then run `sync_workspace_docs.py --apply`; edits made in a mirror are not synced back.

## Related
- Current System A architecture and component pages: `<ROOT>/new_main_crypto/docs/architecture/README.md`, `<ROOT>/new_main_crypto/docs/components/README.md` (hub repo docs, not mirrored)
- Parent: `../README.md`
- Workspace start: `docs/workspace/START-HERE.md`
