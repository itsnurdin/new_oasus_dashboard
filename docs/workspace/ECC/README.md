# `docs/workspace/ECC/` - ECC knowledge base

Last verified: 2026-11-12

## Purpose
OASUS ECC knowledge base: chronological progress log, lessons, decisions, troubleshooting, plus findings, incidents and planning subfolders. Part of the OASUS workspace SSOT `docs/workspace/`: canonical in the hub repo `new_main_crypto`, mirrored into the other OASUS repos by `tools/workspace/sync_workspace_docs.py` (edit only in the hub). Inside these files `docs/...` means `docs/workspace/...`; `main_crypto/`, `reference_*`, `refactor_crypto/` are folders of the old workspace layout, not among the five OASUS repos.

## Contents
| Item | Type | What it is for |
|------|------|----------------|
| `PROGRESS.md` | file | Session-by-session log (append-only, newest first; R8/R11) |
| `LESSONS-LEARNED.md` | file | L-NNN lessons (append-only) |
| `DECISIONS.md` | file | D-NNN architecture decision log |
| `TROUBLESHOOTING.md` | file | Error -> fix catalog |
| `ARCHITECTURE.md` | file | Architecture map of the trading system |
| `SESSION-PLAN.md` | file | Session roadmap |
| `PROMPTS.md` | file | Session start/end prompt templates |
| `BOOTSTRAP-REPORT.md` | file | ECC phase-0 bootstrap report |
| `AQ-SINGLE-SPEC-MAP.md` | file | AQ Single Story specification map |
| `CYCLE-ENGINE-TIMING-AUDIT.md` | file | Cycle-engine track-creation timing audit |
| `findings/` | dir | F-NNN findings (own README) |
| `incidents/` | dir | INC-NNN incidents (own README) |
| `planning/` | dir | Per-repo roadmaps (own README) |

## How it is used / entry points
- Session start: read the newest `PROGRESS.md` entry and latest `LESSONS-LEARNED.md` entries (`.claude/rules/session-protocol.md`).

## Conventions
- Every session adds a `PROGRESS.md` entry at the top (R8/R11); `LESSONS-LEARNED.md` and `TROUBLESHOOTING.md` are append-only; current status per topic lives in `../Progress/`, not here.
- Edit only the hub copy (`new_main_crypto/docs/workspace/`), then run `sync_workspace_docs.py --apply`; edits made in a mirror are not synced back.

## Related
- `../Progress/README.md`
- Where each workspace fact lives: `../START-HERE.md` section 7 and `.claude/rules/workspace-ssot.md`
- Parent: `../README.md`
- Workspace start: `docs/workspace/START-HERE.md`
