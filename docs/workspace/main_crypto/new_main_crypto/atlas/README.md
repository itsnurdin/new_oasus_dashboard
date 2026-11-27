# `docs/workspace/main_crypto/new_main_crypto/atlas/` - new_main_crypto port-spec atlas

Last verified: 2026-11-12

## Purpose
Port specifications (atlas) written before porting each reference region into the `new_main_crypto` package (System A repo). Part of the OASUS workspace SSOT `docs/workspace/`: canonical in the hub repo `new_main_crypto`, mirrored into the other OASUS repos by `tools/workspace/sync_workspace_docs.py` (edit only in the hub). Inside these files `docs/...` means `docs/workspace/...`; `main_crypto/`, `reference_*`, `refactor_crypto/` are folders of the old workspace layout, not among the five OASUS repos.

## Contents
| Item | Type | What it is for |
|------|------|----------------|
| `indicators.md / cross_detector.md / sr_manager.md` | file | Specs for `domain/indicators.py`, `cross_detector.py`, `sr_manager.py` |
| `cycle_state_machine.md / tracker_loop.md / table_emission.md / entry_pipeline.md` | file | Specs for the cycle FSM, tracker loop, emission, entry pipeline |
| `cap_route.md / mag_route.md / f02_f03.md / routes_c3c4buy_sling_mrce.md / routes_variables.md` | file | Specs for `domain/routes/*` |
| `constants_track.md / order_book_global.md` | file | Specs for constants/track and order book/global core |
| `exclusion_dead_audit.md` | file | Exclusion and dead-code atlas (backs `test_no_excluded_code.py`) |
| `aq/` | dir | Specs for the inline System-B AQ pass (`new_main_crypto/aq/`) |

## How it is used / entry points
- Read-only reference material; open the files directly (no code entry points).

## Conventions
- Reference material: add no new work notes here. Current status goes to `docs/workspace/Progress/`; repo-specific docs go to the owning repo's own `docs/` (outside `docs/workspace/`).
- Edit only the hub copy (`new_main_crypto/docs/workspace/`), then run `sync_workspace_docs.py --apply`; edits made in a mirror are not synced back.

## Related
- `../README.md` (planning suite index)
- Current System A component pages: `<ROOT>/new_main_crypto/docs/components/README.md` (hub repo docs, not mirrored)
- Parent: `../README.md`
- Workspace start: `docs/workspace/START-HERE.md`
