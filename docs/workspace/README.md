# `docs/workspace/` - OASUS workspace SSOT (hub canonical, mirrored)

Last verified: 2026-11-12

**Start at [`START-HERE.md`](START-HERE.md).**

## Purpose
Workspace-wide documentation of OASUS (Systems A, B, C, the dashboard and the VM `sst` deployment): onboarding, workspace
map, deployment plan and checklist, server facts, new-PC setup, the living Progress index, the ECC knowledge base, workspace
memory, prompts, and the per-system documentation of earlier phases. Canonical in the hub repo `new_main_crypto`
(`<ROOT>/new_main_crypto/docs/workspace/`), mirrored into `docs/workspace/` of the other five OASUS repos by
`tools/workspace/sync_workspace_docs.py`; a mirror carries the generated marker `MIRROR-OF-HUB.md`. Inside the older files
`docs/...` means `docs/workspace/...`; `main_crypto/`, `reference_*`, `refactor_crypto/` are folders of the old workspace
layout, not among the six OASUS repos.

## Current entry points (2026-11-12)
| Item | Type | What it is for |
|------|------|----------------|
| `START-HERE.md` | file | Onboarding for every session on any PC: repos, first minutes, modes, hard rules, where things live |
| `WORKSPACE-MAP.md` | file | The six repos, their folders, contracts, cross-repo paths and test commands |
| `DEPLOYMENT-PLAN.md` | file | VM `sst` state per trading day, next step, open user decisions |
| `DEPLOYMENT-CHECKLIST.md` | file | Per-day load gate (backup, dry-run, user approval, apply, verify) |
| `SERVER-AND-ACCESS.md` | file | VM `oasusserver`: SSH alias, DB, API, backups (no secrets) |
| `NEW-PC-SETUP.md` | file | Setting up another PC (clone, Python 3.10, SSH alias, symlinks, Claude setup) |
| `Progress/` | dir | Living progress index (R15) - start at `Progress/00-INDEX.md`; VM load runbook `Progress/13c-SST-LOAD-FROM-SYSTEM-C-RUNBOOK.md` |
| `memory/` | dir | Workspace memory: user feedback and project facts, index `memory/MEMORY.md` |
| `prompt/NEXT-SESSION-MASTER-PROMPT.md` | file | Starter prompt for the next session |
| `templates/` | dir | `ROOT-CLAUDE.md`, the template of the generated workspace-root `CLAUDE.md` |
| `ECC/` | dir | ECC knowledge base: session log `ECC/PROGRESS.md`, lessons, decisions, troubleshooting, findings, incidents, planning |

## Reference and history (earlier phases)
| Item | Type | What it is for |
|------|------|----------------|
| `main_A_HLOC/` | dir | System A (HLOC) documentation set 00-11 |
| `main_crypto/` | dir | System A legacy `main_crypto` docs + the `new_main_crypto` planning suite and port atlas |
| `main_aqsingle/` | dir | System B documentation hub (legacy `main_aqsingle` port and the `new_main_aqsingle` plan) |
| `main_aqset/` | dir | System C legacy Flink design (repo `new_main_aqset`, reference only) |
| `architecture/` | dir | Workspace-level component map, data flow, process flow, refactoring delta (legacy refactor) |
| `deployment/` | dir | Main-logic refactor plan + phase reports (R9) |
| `dashboard/` | dir | Dashboard notes (localhost:3000 era) |
| `REFACTOR-DOCS-AND-REPORTS/` | dir | Frozen 2026-07-05 refactor/parity snapshot |
| `REFACTOR-ARCHITECTURE-RUST-GO/` | dir | Rust/Go target architecture plan |
| `new_deployment/` | dir | Rust refactor master prompts (historical) |
| `ECC-PROJECT-GUIDE/` | dir | ECC project guide (historical) |
| `superpowers/` | dir | Dated plans and specs |
| `SYSTEM-*.md` | file | System A/B pipeline flow, architecture, deployment checklist, completion report, A+B+C design, lineage map + report |
| `PHASE-8-*.md`, `PHASE-10-*.md`, `PHASE-11-*.md` | file | Architecture / data-flow state snapshots per phase |
| `PLAN-100-PCT-DETECTION-PARITY-OPTION-B.md` | file | Parity plan |
| `PROMPT-*.md`, `MASTER-PROMPT-MAIN-AQSINGLE-REFACTOR.md`, `prompt.md` | file | Historical execution / master prompts (bannered HISTORICAL / SUPERSEDED) |
| `CODE-PATH-SCHEME.md` | file | Code-path scheme for AQ Single Story detection tracing |
| `SESSION-15-SUMMARY.md` | file | Session 15 summary |
| `MIRROR-OF-HUB.md` | file | Only in a mirror: generated marker naming the hub (absent in the hub) |

## How it is used
- Session start (any repo, any PC): `START-HERE.md` -> `Progress/00-INDEX.md` -> `DEPLOYMENT-PLAN.md` ->
  `Progress/10-NEXT-ACTIONS-AND-PENDING.md` -> the repo's own `CLAUDE.md` -> `memory/MEMORY.md` (`.claude/rules/session-protocol.md`).
- Every repo's `CLAUDE.md` imports `@docs/workspace/START-HERE.md`.

## Conventions
- Edit only the hub copy, then run `python tools/workspace/sync_workspace_docs.py --apply` in the hub (from a sibling repo:
  `python ../new_main_crypto/tools/workspace/sync_workspace_docs.py --apply`) and commit every repo that changed; `--check`
  must report all mirrors in sync before a session ends (`.claude/rules/workspace-ssot.md`).
- Generic paths only (R17): `<ROOT>/<repo>/...` or `../<repo>/...`, never a machine-specific absolute path.
- Living status goes to `Progress/`; repo-specific docs go to each repo's own `docs/` (outside `docs/workspace/`).

## Related
- Shared rules (mirrored with this tree): `.claude/rules/workspace-ssot.md`, `progress-docs.md`, `session-protocol.md`
- Repo registry: `<ROOT>/new_main_crypto/tools/workspace/repos.json`
