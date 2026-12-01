# Workspace SSOT - hub repo, mirrors, generic paths (shared rule)

> Shared rule: canonical copy in the hub `new_main_crypto/.claude/rules/`, mirrored into every OASUS repo by
> `new_main_crypto/tools/workspace/sync_workspace_docs.py`. Edit the hub copy only. (User decision 2026-11-12.)

## Workspace layout (any PC)
- The OASUS workspace root `<ROOT>` is the folder that holds the six sibling repos. Its path differs per PC
  (one laptop: a `Pictures` folder, another: any folder) - never assume or hardcode it.
- The six repos (registry: `new_main_crypto/tools/workspace/repos.json`) are all required:

| Repo | System | Role |
|---|---|---|
| `new_main_crypto` | A + **HUB** | workspace SSOT (`docs/workspace/`, shared rules, onboarding, `tools/workspace/`), System A engine, `data_source/` (Sept 2026 inputs, B outputs, Set Story hardcodes), `pipeline/` |
| `new_main_aqsingle` | B | Single Story per chart (6 CSVs) |
| `new_main_aqset_story` | C | Set Story engine (current) - 15-column `sst` rows (13 + `max_cap`, `max_cap_cum`) |
| `new_main_dashboard` | dashboard | React + FastAPI; `backend/migrations/` load `sst` rows into the VM (deployment target) |
| `new_main_aqset` | C-legacy | Flink design, reference only |
| `new_oasus_dashboard` | dashboard-v2 | New dashboard (Next.js web + Go read-only API + contracts + deploy); replaces `new_main_dashboard` step by step (cutover P6); `sst` migrations stay in `new_main_dashboard` |

## Generic paths (MANDATORY)
- In rules, docs and prompts write sibling paths as `<ROOT>/<repo>/...` or relative to a repo root
  (`../new_main_crypto/data_source/...`). Never write a drive letter, a user name, `Pictures`, `/Users/<name>`
  or an old layout (the old Mac workspace folder, `main-repo/`) as a current path. Historical logs may keep old paths.
- Scripts find siblings relative to their own file (`Path(__file__).resolve().parents[n]`) or through env vars
  (`OASUS_ROOT` = repo A root for the pipeline scripts, `OASUS_B_PATH` = B repo, `AQSET_B_DIR` = B CSV folder for the C
  tests); the workspace root itself is always the parent folder of the hub. Scripts never embed an absolute path.
- Machine-local outputs (B replays without hardcodes, C runs, VM backups) go to gitignored folders inside a repo
  (`new_main_crypto/data_source/_regen/`, `new_main_aqset_story/out/`) or to the session scratchpad - not to
  folders outside the repos. VM `sst` backups (read-only COPY before every write) are tracked in the hub:
  `new_main_crypto/data_source/sst_server_backups/sst_before_0NN_YYYYMMDD.csv`.

## Hub and mirrors
- Canonical: hub `docs/workspace/` (whole tree) + the shared rule files listed in `repos.json` -> `shared_rules`.
- Mirrors: the same paths in the other repos, generated. `docs/workspace/MIRROR-OF-HUB.md` marks a mirror.
- Flow for any change to workspace docs or a shared rule:
  1. edit in the hub; 2. `python tools/workspace/sync_workspace_docs.py --apply` (from the hub) or
  `python ../new_main_crypto/tools/workspace/sync_workspace_docs.py --apply` (from a sibling);
  3. commit the hub and every mirror that changed (`docs(workspace): ...`); 4. push each repo (approval-gated).
- Gate: `sync_workspace_docs.py --check` must print `in sync` for all mirrors (five, one per non-hub repo) before a session ends.
- No-data-loss guard: `--apply` refuses (`[REFUSED]`) to overwrite a mirror file that holds lines the hub lacks (someone edited
  the mirror). Then: `--check --verbose`, read every `MIRROR-ONLY CONTENT` line; move real facts into the hub file; only when the
  remaining mirror-only lines are superseded text (old wording the hub rewrote) run `--apply --force` and say so in the commit
  message. The first hub sync of 2026-11-12 was done this way (mirror-only lines = old rule text, old per-repo README wording,
  6 superseded lines of 13b).
- Repo-specific docs and rules stay in their repo (`docs/` outside `docs/workspace/`, repo-specific `.claude/rules/*`).

## Where each fact lives (one fact, one home)
| Fact | Home |
|---|---|
| Onboarding, reading order, modes | `docs/workspace/START-HERE.md` |
| Repo map, contracts, cross-repo file dependencies | `docs/workspace/WORKSPACE-MAP.md` |
| Deployment plan + per-day status (VM `sst`) | `docs/workspace/DEPLOYMENT-PLAN.md` |
| Per-day deployment gate checklist | `docs/workspace/DEPLOYMENT-CHECKLIST.md` |
| VM load procedure (System C rows) | `docs/workspace/Progress/13c-SST-LOAD-FROM-SYSTEM-C-RUNBOOK.md` |
| Chronological VM load log | `docs/workspace/Progress/13-SERVER-CRYPTO-SET-STORY-SEPT-LOAD.md` |
| Server facts + access policy | `docs/workspace/SERVER-AND-ACCESS.md`, `.claude/rules/server-access.md` |
| New PC setup | `docs/workspace/NEW-PC-SETUP.md` |
| Workspace memory (feedback, project facts) | `docs/workspace/memory/` |
| Next-session starter prompt | `docs/workspace/prompt/NEXT-SESSION-MASTER-PROMPT.md` |
| Living status per system, decisions, findings, open items | `docs/workspace/Progress/00-INDEX.md` and its files |
| Set Story engine decisions (AMB flags, user answers) | `new_main_aqset_story/docs/DECISIONS.md` (moved from its `CLAUDE.md` 2026-11-12); code: `aqset_story/config/thresholds.py`, AMB table `docs/spec/SPEC.md` section (g) there |

## Related
- `non-negotiables.md` (R17), `session-protocol.md`, `progress-docs.md`
