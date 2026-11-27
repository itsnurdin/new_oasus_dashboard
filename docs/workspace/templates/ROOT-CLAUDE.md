# OASUS workspace root — CLAUDE.md (generated)

> Generated from `new_main_crypto/docs/workspace/templates/ROOT-CLAUDE.md` by
> `python new_main_crypto/tools/workspace/bootstrap_workspace.py --write-root-claude`. Do not edit here: edit the template
> in the hub repo, commit it, and regenerate. This folder is NOT a git repo; every fact lives in the repos below.

This folder is the OASUS workspace root on this PC (its path differs per PC). It holds six sibling git repos:

| Repo | System | Role |
|---|---|---|
| `new_main_crypto/` | A + **HUB** | Workspace SSOT (`docs/workspace/`, shared rules, onboarding, `tools/workspace/`), System A engine, `data_source/` |
| `new_main_aqsingle/` | B | Single Story per chart |
| `new_main_aqset_story/` | C | Set Story engine (current) |
| `new_main_dashboard/` | dashboard | Dashboard + `backend/migrations/` that load Set Story rows into the VM `sst` table |
| `new_main_aqset/` | C-legacy | Flink design, reference only |
| `new_oasus_dashboard/` | dashboard-v2 | New dashboard (Next.js web + Go read-only API + contracts + deploy); replaces `new_main_dashboard` step by step. `sst` migrations stay in `new_main_dashboard` |

Start every session here:

@new_main_crypto/docs/workspace/START-HERE.md

Then open the repo you work in (each has its own `CLAUDE.md`). Never commit or push from this root folder: it is not a
repo. Commit and push inside each repo (push only with the user's approval).
