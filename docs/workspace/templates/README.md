# `docs/workspace/templates/` - Templates for generated workspace files

Last verified: 2026-11-12

## Purpose
Templates that `tools/workspace/` turns into files outside the repos. Part of the OASUS workspace SSOT `docs/workspace/`:
canonical in the hub repo `new_main_crypto`, mirrored into the other OASUS repos by `tools/workspace/sync_workspace_docs.py`
(edit only in the hub).

## Contents
| Item | Type | What it is for |
|------|------|----------------|
| `ROOT-CLAUDE.md` | file | Template of the workspace-root `CLAUDE.md` (the folder that holds the six repos; not a git repo). It lists the repos and imports `@new_main_crypto/docs/workspace/START-HERE.md` |

## How it is used / entry points
- Once per PC, from the workspace root: `python new_main_crypto/tools/workspace/bootstrap_workspace.py --write-root-claude`
  writes `<ROOT>/CLAUDE.md` from `ROOT-CLAUDE.md` (`--force` replaces a different existing file).
- Never edit the generated `<ROOT>/CLAUDE.md`; edit the template in the hub, commit it, and regenerate.

## Conventions
- Templates hold no secrets and no machine-specific paths (R17).
- Edit only the hub copy (`new_main_crypto/docs/workspace/templates/`), then run `sync_workspace_docs.py --apply`; edits made in
  a mirror are not synced back.

## Related
- `<ROOT>/new_main_crypto/tools/workspace/bootstrap_workspace.py` (`ROOT_TEMPLATE`)
- `../START-HERE.md`, `../NEW-PC-SETUP.md`
- Parent: `../README.md`
- Workspace start: `docs/workspace/START-HERE.md`
