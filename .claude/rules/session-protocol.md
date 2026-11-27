# Session Protocol (MANDATORY — every session, any PC)

> Shared rule: canonical copy in the hub `new_main_crypto/.claude/rules/`, mirrored into every OASUS repo.
> Paths are relative to the repo you opened; `docs/workspace/` exists in every repo (hub canonical, mirrors generated).
> Rewritten 2026-11-12 for the multi-PC hand-off (replaces the old workspace-root reading order).

## At Session Start (in order)

0. Locate the workspace root = the parent folder of this repo (path differs per PC). Run
   `python ../new_main_crypto/tools/workspace/bootstrap_workspace.py` (from the hub: `python tools/workspace/bootstrap_workspace.py`):
   all six repos present, branches clean/pushed, docs mirrors in sync, Python 3.10 available.
1. `docs/workspace/START-HERE.md` — onboarding, repo map, modes, hard rules (imported by every `CLAUDE.md`).
2. `docs/workspace/Progress/00-INDEX.md` — living status dashboard ("what is true now").
3. `docs/workspace/DEPLOYMENT-PLAN.md` — VM `sst` state per trading day + the next deployment step + open user decisions.
4. `docs/workspace/Progress/10-NEXT-ACTIONS-AND-PENDING.md` — open items and blockers.
5. The repo's own `CLAUDE.md` + its repo-specific `.claude/rules/*` (domain, stack, known-patterns).
6. `docs/workspace/ECC/LESSONS-LEARNED.md` (latest entries) and `docs/workspace/ECC/TROUBLESHOOTING.md` — before debugging.
7. For a VM load: `docs/workspace/DEPLOYMENT-CHECKLIST.md` + `docs/workspace/Progress/13c-SST-LOAD-FROM-SYSTEM-C-RUNBOOK.md`.
8. `docs/workspace/memory/MEMORY.md` — saved user feedback and project facts (always apply the feedback memories).

## During Session

- `/checkpoint` after each significant milestone (appends to the PROGRESS log).
- Hit/cause a regression? File an incident immediately (`docs/workspace/ECC/incidents/` or the repo's `docs/incidents/`).
- Ground-truth a non-obvious fact? File `docs/workspace/ECC/findings/F-{NNN}-*.md`.
- Complete a **deployment, migration, or refactor**? Update the relevant `docs/workspace/Progress/{NN}-*.md` file
  immediately (R15) and, for a VM load, `docs/workspace/DEPLOYMENT-PLAN.md`.
- Make a decision (D-NNN or a user answer)? Record it in the same turn (`docs/workspace/Progress/07-DECISIONS-LOG.md`;
  Set Story engine decisions in `new_main_aqset_story/docs/DECISIONS.md`, constants in `aqset_story/config/thresholds.py`,
  AMB table in `docs/spec/SPEC.md` section (g) there).
- Reference repos, raw A rows and the canonical B output are READ-ONLY (R13). The VM is READ-ONLY without fresh approval (R16).
- Workspace docs and shared rules are edited in the hub only, then mirrored (`workspace-ssot.md`, R17).

## At Session End (MANDATORY — use /end-session)

| Artifact | Update |
|----------|--------|
| `docs/workspace/Progress/{touched files}.md` | Living granular file(s) for every track/topic touched (R15) |
| `docs/workspace/DEPLOYMENT-PLAN.md` | Per-day VM status if anything was loaded or validated |
| `docs/workspace/ECC/PROGRESS.md` + the repo's `docs/PROGRESS.md` | Session entry (newest first) |
| `docs/workspace/ECC/LESSONS-LEARNED.md` / `TROUBLESHOOTING.md` | Non-obvious discoveries / new errors + exact fixes |
| Incidents + findings | If any occurred |
| `docs/workspace/memory/` | New durable user feedback or project fact (one file per fact + `MEMORY.md` line) |
| Repo docs | Docs of every process/script/config touched (R10) |
| Mirrors | `sync_workspace_docs.py --apply`, then `--check` = in sync |
| Git | Commit every touched repo (conventional commits, no attribution R1); push with the user's approval |

## Testing Mandate

Every session, for every repo touched, run the standing test ladder defined in `.claude/rules/testing.md`
**before ending the session**. A session that ends with failing tests must say so explicitly (Result: PARTIAL/BLOCKED)
— never report success with red tests.
