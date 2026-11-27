# `docs/workspace/REFACTOR-DOCS-AND-REPORTS/` - Frozen refactor and parity snapshot (2026-07-05)

Last verified: 2026-11-12

## Purpose
Point-in-time, council-audited documentation set; frozen - superseded via `../Progress/`. Part of the OASUS workspace SSOT `docs/workspace/`: canonical in the hub repo `new_main_crypto`, mirrored into the other OASUS repos by `tools/workspace/sync_workspace_docs.py` (edit only in the hub). Inside these files `docs/...` means `docs/workspace/...`; `main_crypto/`, `reference_*`, `refactor_crypto/` are folders of the old workspace layout, not among the five OASUS repos.

## Contents
| Item | Type | What it is for |
|------|------|----------------|
| `00-INDEX.md` | file | Index |
| `01-REFERENCES.md` | file | The two reference monoliths (ref1 vs ref2) |
| `02-REFACTOR-TRACKS.md` | file | What refactors what |
| `03-DATA-SOURCES-AND-DATASETS.md` | file | Data sources, npy ordering, dataset dirs |
| `04-PARITY-METHODOLOGY.md / 05-PARITY-RESULTS.md` | file | Parity gates/columns/keys and measured results |
| `06-FINDINGS-AND-LESSONS.md` | file | Findings index and key lessons |
| `07-DATA-FLOW-AND-DECISIONS.md` | file | Data-flow diagrams, decision table, glossary |

## How it is used / entry points
- Read-only reference material; open the files directly (no code entry points).

## Conventions
- Reference material: add no new work notes here. Current status goes to `docs/workspace/Progress/`; repo-specific docs go to the owning repo's own `docs/` (outside `docs/workspace/`).
- Edit only the hub copy (`new_main_crypto/docs/workspace/`), then run `sync_workspace_docs.py --apply`; edits made in a mirror are not synced back.

## Related
- `../Progress/09-PARITY-RESULTS-CURRENT.md` (current numbers)
- Parent: `../README.md`
- Workspace start: `docs/workspace/START-HERE.md`
