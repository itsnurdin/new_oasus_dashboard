# `docs/workspace/REFACTOR-ARCHITECTURE-RUST-GO/` - Rust/Go refactor architecture plan

Last verified: 2026-11-12

## Purpose
Planning set for a future Rust/Go rewrite of Systems A, B and C. Part of the OASUS workspace SSOT `docs/workspace/`: canonical in the hub repo `new_main_crypto`, mirrored into the other OASUS repos by `tools/workspace/sync_workspace_docs.py` (edit only in the hub). Inside these files `docs/...` means `docs/workspace/...`; `main_crypto/`, `reference_*`, `refactor_crypto/` are folders of the old workspace layout, not among the five OASUS repos.

## Contents
| Item | Type | What it is for |
|------|------|----------------|
| `00-INDEX.md` | file | Index |
| `01-LANGUAGE-DECISION-RUST-VS-GO.md` | file | Language decision |
| `02-TARGET-ARCHITECTURE.md` | file | Target architecture |
| `03/04/05-SYSTEM-{A,B,C}-RUST-DESIGN.md` | file | Per-system Rust designs |
| `06-INTEGRATION-TOPOLOGY.md / 07-DATA-CONTRACTS-SCHEMAS.md` | file | Integration topology and data contracts |
| `08-DEPLOYMENT-TOPOLOGY.md / 09-MIGRATION-ROADMAP.md` | file | Deployment topology and migration roadmap |
| `10-PERFORMANCE-BUDGETS.md / 11-RISKS-AND-MITIGATIONS.md` | file | Performance budgets, risks |

## How it is used / entry points
- Read-only reference material; open the files directly (no code entry points).

## Conventions
- Reference material: add no new work notes here. Current status goes to `docs/workspace/Progress/`; repo-specific docs go to the owning repo's own `docs/` (outside `docs/workspace/`).
- Edit only the hub copy (`new_main_crypto/docs/workspace/`), then run `sync_workspace_docs.py --apply`; edits made in a mirror are not synced back.

## Related
- `../new_deployment/README.md`
- Parent: `../README.md`
- Workspace start: `docs/workspace/START-HERE.md`
