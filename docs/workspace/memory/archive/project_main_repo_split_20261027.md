---
name: project-main-repo-split-20261027
description: A/B/C + dashboard moved into main-repo/ and pushed to 4 private GitHub repos (2026-10-27); old paths are symlinks
metadata:
  type: project
---

> HISTORICAL (archived 2026-11-12): describes the old oasus_dev / main-repo / Mac workspace layout or a finished phase. Not current; see ../MEMORY.md for current notes.

On 2026-10-27 the user moved the three folders to `oasus_dev/main-repo/{new_main_crypto,new_main_aqsingle,new_main_aqset}` (symlinks left at the old workspace paths) and pushed: A https://github.com/itsnurdin/new_main_crypto (also holds all Sept-2026 static data in `data_source/` + `pipeline/` runners), B https://github.com/itsnurdin/new_main_aqsingle (history split from the workspace, 23 commits), C https://github.com/itsnurdin/new_main_aqset.
Each repo carries CLAUDE.md, `.claude/`, `memory/`, `docs/workspace/`, `deploy/` (docker + `*.env.example`). Real `.env` files are NOT in git (gitignored, local only).

**Why:** the user will run the Sept-2026 work in a separate Claude session on another laptop.
**How to apply:** do git operations inside `main-repo/<repo>` (workspace remote `aqset` points at main_aqset — never push the workspace). C's `test-ai.py` holds a real API key (untracked, ignored) — user should rotate it. Related: [[feedback-single-story-update-workflow]].

SSOT: `docs/Progress/14-STANDALONE-REPOS-AND-LAPTOP2.md`. Open: key `oasus-m0.pem` was committed to A history (user rotates it); SSH :22 refused from main laptop on 2026-10-28; dashboard VM source differs from the repo (VM-only patches).
