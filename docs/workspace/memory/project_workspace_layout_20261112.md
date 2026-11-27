---
name: project-workspace-layout-20261112
description: "OASUS = 5 sibling repos in a workspace root whose path differs per PC; hub new_main_crypto owns docs/workspace + shared rules; C = new_main_aqset_story"
metadata:
  type: project
---

Since 2026-11-12 (user decision for the hand-off to another PC): the workspace root `<ROOT>` is any folder holding five sibling repos, all required: `new_main_crypto` (A + HUB), `new_main_aqsingle` (B), `new_main_aqset_story` (C, Set Story engine, remote `itsnurdin/new_main_aqset_story-` with a trailing dash, clone into a folder WITHOUT the dash), `new_main_dashboard` (dashboard + VM migrations), `new_main_aqset` (legacy Flink C, reference). Registry: `new_main_crypto/tools/workspace/repos.json`.

The hub owns `docs/workspace/` (onboarding START-HERE, Progress, ECC, deployment plan, server info, this memory) and the shared rules in `.claude/rules/`; `tools/workspace/sync_workspace_docs.py --apply` mirrors them into the other four repos (no-data-loss guard; `--check` = drift gate); `bootstrap_workspace.py` checks a PC.

**Update 2026-11-27 (user):** a sixth sibling repo `new_oasus_dashboard` (GitHub `itsnurdin/new_oasus_dashboard`, system `dashboard-v2`, Next.js web + Go read-only API) is registered and REQUIRED (`required: true` in `repos.json`). It replaces `new_main_dashboard` step by step (cutover P6); the `sst` migrations and the VM load flow stay in `new_main_dashboard/backend/migrations/`. The text above is the 2026-11-12 history (five repos).

**Why:** the earlier layouts (`oasus_dev/` on a Mac, `oasus_dev/main-repo/` split of 2026-10-27, then `Pictures/` on a Windows laptop) let the four `docs/workspace` copies drift; Claude auto-memory is keyed by the absolute path, so it does not travel.

**How to apply:** never hardcode the root (R17); edit workspace docs and shared rules only in the hub, then sync and commit every repo; new notes go to `docs/workspace/memory/` with a line in `MEMORY.md`. Related: [[project-set-story-deployment]].
