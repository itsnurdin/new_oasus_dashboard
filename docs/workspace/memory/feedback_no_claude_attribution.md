---
name: feedback-no-claude-attribution
description: "Commits never carry Claude attribution (no Co-Authored-By / Generated-with lines), even when a default commit template adds it"
metadata:
  type: feedback
---

R1: Claude may commit (push only with the user's approval) but must never appear as author or co-author. Write commit messages without any `Co-Authored-By: Claude ...` or "Generated with" trailer, in every repo, even if the harness suggests one.

**Why:** standing user rule (OASUS non-negotiables R1). Incident 2026-11-03: commit 5d408ce in `new_main_aqset_story` was written with a `Co-Authored-By: Claude Sonnet` trailer; found in the hand-off audit of 2026-11-12. The user-level setting that disables attribution (`includeCoAuthoredBy: false` in `~/.claude/settings.json`) was missing on that PC.

**How to apply:** before every commit check the message; on a new PC add the attribution-off setting (`docs/workspace/NEW-PC-SETUP.md`); before a push run `git log @{u}..HEAD --format=%B | grep -i co-authored` (0 hits). Related: `.claude/rules/non-negotiables.md` R1.
