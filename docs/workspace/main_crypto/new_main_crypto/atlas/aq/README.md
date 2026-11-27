# `docs/workspace/main_crypto/new_main_crypto/atlas/aq/` - AQ-pass port specs

Last verified: 2026-11-12

## Purpose
Port specifications for the inline System-B AQ pass ported into `new_main_crypto/aq/` (P12). Part of the OASUS workspace SSOT `docs/workspace/`: canonical in the hub repo `new_main_crypto`, mirrored into the other OASUS repos by `tools/workspace/sync_workspace_docs.py` (edit only in the hub). Inside these files `docs/...` means `docs/workspace/...`; `main_crypto/`, `reference_*`, `refactor_crypto/` are folders of the old workspace layout, not among the five OASUS repos.

## Contents
| Item | Type | What it is for |
|------|------|----------------|
| `aq_loop_head.md / aq_loop_mid.md / aq_loop_tail.md` | file | AQ loop head/mid/tail specs |
| `aqfn.md` | file | AQfn_eth / AQfn_btc |
| `aqglobal_lifecycle.md` | file | AQglobal lifecycle |
| `aqlogic_emission.md` | file | AQlogic emission |
| `helpers_time_window.md / helpers_va_fpfa.md` | file | Time-window and VA/Fpfa helpers |

## How it is used / entry points
- Read-only reference material; open the files directly (no code entry points).

## Conventions
- Reference material: add no new work notes here. Current status goes to `docs/workspace/Progress/`; repo-specific docs go to the owning repo's own `docs/` (outside `docs/workspace/`).
- Edit only the hub copy (`new_main_crypto/docs/workspace/`), then run `sync_workspace_docs.py --apply`; edits made in a mirror are not synced back.

## Related
- `../README.md`
- Current AQ-pass component page: `<ROOT>/new_main_crypto/docs/components/aq-pass.md` (hub repo docs, not mirrored)
- Parent: `../README.md`
- Workspace start: `docs/workspace/START-HERE.md`
