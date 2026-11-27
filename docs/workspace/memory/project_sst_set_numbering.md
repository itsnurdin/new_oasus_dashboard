---
name: project-sst-set-numbering
description: Crypto Set Story (sst table) — #Set=N numbering rule (user 2026-10-23) and where the current naming/glossary standard lives
metadata:
  type: project
---

`#Set=N` in `forex.sst.story_action`: per trading day (17:00–17:00), across ALL six charts, per action type, in time order — Set=1 = first occurrence that day, Set=2 = second (found later); simultaneous hits share the cumulative count. Sheet `x.SET=a --> HC x.SET=b` = user hardcode: applied only through an approved row of `new_main_crypto/data_source/gsheet_packages_mvp/set_story_hardcodes.csv` (`scope` counter | label).

The naming / status / glossary standard changed several times (2026-10-23 May-2025 form, 10-28, 11-02, 11-03, 11-10, 11-11). The ONLY current text is `.claude/rules/sst-set-story.md` (shared rule, hub canonical): grammar `<pass|fail> <ACTION> - {tag}`, no `invalid-`, plain `{MaxCap +V}`. Do not copy the grammar into memory (one fact, one home).

**Why:** user corrected several guesses while loading Sept 2026 into the server Set Story page; requires NO data loss and every sheet row present, and later moved the source of the rows to System C (`new_main_aqset_story`).
**How to apply:** follow `.claude/rules/sst-set-story.md`; show the mapped rows and get confirmation BEFORE any write to the server DB (R16); backup + dry-run (BEGIN…ROLLBACK) + verify after (`docs/workspace/Progress/13c-SST-LOAD-FROM-SYSTEM-C-RUNBOOK.md`). See [[project-set-story-deployment]].
