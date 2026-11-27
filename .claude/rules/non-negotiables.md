# OASUS Non-Negotiable Rules

> Shared rule: canonical copy in the hub `new_main_crypto/.claude/rules/`, mirrored into every OASUS repo by
> `tools/workspace/sync_workspace_docs.py` (`workspace-ssot.md`). Paths `docs/workspace/...` below exist in every repo
> (hub canonical, mirrors generated). Updated 2026-11-12 for the multi-PC hand-off (R10, R14, R17).

These rules are enforced at three layers: settings.json deny list, hook scripts, and CLAUDE.md documentation.

## R1: Claude Can Commit and Push — No Attribution
Claude may commit and push (push only with the user's approval in the session). Claude must NEVER appear as a co-author or contributor in commits.
- **Enforcement:** `includeCoAuthoredBy: false` in `~/.claude/settings.json` (global); never use `--author` or trailer lines that name Claude; never set `git config user.*` to Claude values.

## R2: Documentation Location
All documentation goes under `docs/` (workspace-wide facts: `docs/workspace/` in the hub) or per-repo dedicated directories.
- **Enforcement:** Convention in CLAUDE.md, `workspace-ssot.md`

## R3: Monolith Protection
Never modify `reference_main_crypto/modules/cycles/__init__.py` (4,247 lines) or `reference_main_crypto/modules/cycles/misc/aqsingle.py` (2,105 lines) without explicit user approval. (The reference repos are not part of the six OASUS repos; they exist only as optional local oracles.)
- **Enforcement:** CLAUDE.md rule, code-reviewer agents

## R4: No Secrets
Never hardcode secrets. Never read `.env` files, private keys or credential files. Use environment variables.
- **Enforcement:** settings.json deny `cat*/.env`, pre-bash-safety.sh blocks `.env` access, post-write-validate.sh scans for secrets

## R5: Behavioral Equivalence
When refactoring, legacy code IS the spec. Verify refactored behavior matches the reference exactly (System A: `reference_main_crypto2`, CORE-9 gate). For the Set Story (System C) the spec is Lucid "Copy of Horokono", not legacy code.
- **Enforcement:** CLAUDE.md rule, refactoring-guide agent, testing.md parity ladder

## R6: Composite Key Format
`{currency}_{task}_{zone}` is the canonical format for the legacy Flink system `new_main_aqset`. Never deviate.
- **Enforcement:** aq-logic-reviewer agent

## R7: No Destructive Operations
No `rm -rf`, `DROP TABLE`, `TRUNCATE`, `docker prune`, database deletions without explicit user authorization. VM `sst` loads replace one trading-day window inside one guarded transaction, after a backup and a dry-run (`docs/workspace/DEPLOYMENT-CHECKLIST.md`).
- **Enforcement:** settings.json deny list, pre-bash-safety.sh blocks destructive commands

## R8: Session Progress Tracking
Update `docs/workspace/ECC/PROGRESS.md` (workspace log, newest first) and the repo's own `docs/PROGRESS.md` every session via `/checkpoint` or `/end-session`.
- **Enforcement:** CLAUDE.md rule, end-session command

## R9: Phase Migration Report (MANDATORY)
At the completion of every refactoring **phase** (or major session within a phase), create a detailed phase report at
`docs/workspace/deployment/phase-reports/PHASE-{N}-SESSION-{M}-REPORT.md` (template `TEMPLATE.md` there) with:
1. Executive Summary, 2. Files Changed, 3. Logic Before vs After, 4. Testing Report, 5. Bugs Found and Fixed,
6. Non-Obvious Discoveries, 7. Known Issues / Deferred Items, 8. Next Phase Preview, 9. Checklist Verification.
A VM deployment day is recorded in `docs/workspace/Progress/13-SERVER-CRYPTO-SET-STORY-SEPT-LOAD.md` instead.
- **Enforcement:** CLAUDE.md rule; end-session command; PROGRESS.md must reference the report path

## R10: Documentation Home (MANDATORY)
Workspace-wide documentation (cross-repo facts, Progress index, deployment plan, server info, onboarding, memory)
lives in the hub `new_main_crypto/docs/workspace/` and is mirrored into every repo; repo-specific documentation
lives in that repo's own `docs/` (outside `docs/workspace/`). Every process, script, or config added or changed
must have its doc created or updated in the same session, in the right home.
- **Enforcement:** `workspace-ssot.md`, session-protocol.md, end-session command

## R11: ECC Knowledge Base Updates (MANDATORY)
Every session must update: `docs/workspace/ECC/PROGRESS.md` (session entry), the plan for the repo worked on (`docs/workspace/ECC/planning/{repo}.md` or the repo's `docs/`), and — when applicable — incidents (`docs/workspace/ECC/incidents/` or the repo's `docs/incidents/`) and findings (`docs/workspace/ECC/findings/`). LESSONS-LEARNED.md and TROUBLESHOOTING.md append rules unchanged.
- **Enforcement:** session-protocol.md, checkpoint + end-session commands

## R12: Per-Session Test Ladder (MANDATORY)
Every repo touched in a session must run its full test ladder before session end: unit → integration/integrity → parity → pipeline smoke (when pipeline code touched). Commands per repo in `.claude/rules/testing.md`. Red tests = session result PARTIAL/BLOCKED, never SUCCESS.
- **Enforcement:** testing.md, end-session command

## R13: Reference Code is READ-ONLY
`reference_main_crypto*/`, `reference_static_data_aqsingle/`, raw A rows (`new_main_crypto/data_source/rows_sept_nmc_A_raw/`) and the canonical B output are read-only inputs. Never modify without explicit user approval; any approved change requires an incident entry.
- **Enforcement:** session-protocol.md, incidents log

## R14: Per-Repo CLAUDE.md is Tracked (changed 2026-11-12)
Every repo's root `CLAUDE.md` is committed and pushed so another PC gets it (the earlier "local-only, gitignored" rule
is retired). It must hold no secrets and no machine-specific absolute paths, and it imports the workspace onboarding
(`@docs/workspace/START-HERE.md`). Durable shared knowledge goes to the shared rules and `docs/workspace/`.
- **Enforcement:** `workspace-ssot.md`, code review before commit

## R15: Progress Documentation is MANDATORY (`docs/workspace/Progress/`)
`docs/workspace/Progress/` is the living, granular progress index (one focused file per topic, 300-600 lines each,
never one large dump — file map in `.claude/rules/progress-docs.md`). It must be updated **immediately** on every:
session end, deployment, migration, refactor completion, or new decision (D-NNN) — not deferred to session-end only.
- **Enforcement:** `.claude/rules/progress-docs.md`, session-protocol.md

## R16: Server Access is READ-ONLY (`.claude/rules/server-access.md`)
SSH to `oasusserver` is authorized (user, 2026-10-23) for read-only inspection only (SELECT, GET, scp from, docker ps/logs).
Any write/mutation/restart/script change on the server needs fresh explicit approval for that change. Never read `.env`/passwords (R4).
- **Enforcement:** `.claude/rules/server-access.md`, CLAUDE.md rules table.

## R17: Generic Workspace Paths + Hub SSOT (added 2026-11-12)
The workspace root differs per PC; the six repos are always siblings in it. Rules, docs, prompts and scripts never
embed a machine-specific absolute path (drive letter, user name, `Pictures`, `/Users/<name>`, the old Mac workspace folder); use
`<ROOT>/<repo>`, paths relative to a repo root (`../new_main_crypto/...`) or env vars (`OASUS_ROOT` = repo A root,
`OASUS_B_PATH`, `AQSET_B_DIR`). Workspace docs and
shared rules are edited only in the hub and mirrored with `sync_workspace_docs.py --apply`.
- **Enforcement:** `workspace-ssot.md`, `sync_workspace_docs.py --check`, code review
