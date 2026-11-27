---
name: feedback-natural-output-no-hardcode
description: "Set Story labels and glossary tokens must come from the engine's own logic (Lucid rules), never typed or hardcoded; no label may be missing; Lucid = rules, gsheet = examples"
metadata:
  type: feedback
---

Every Set Story row, status and glossary token must be produced naturally by the System C engine from the Lucid rules. Never hand-write a glossary token, never special-case a row to match the sheet. A hardcode exists only as an approved row in a hardcode CSV (`set_story_hardcodes.csv` for C with `scope` counter|label, `single_story_hardcodes.csv` for B) and the migration header names it.

**Why:** user, 2026-11-10/11: "go run natural tidak hardcode glossary!", "jangan ada label missing", "again bukan hardcode untuk label glossary!"; Lucid "Copy of Horokono" is the rule source, the gsheet 'sept 2026' Story-Actions table only holds examples (2026-11-02). When the sheet and the engine differ, the sheet may simply be incomplete ("gsheet kurang menambahkan").

**How to apply:** for each diff vs the sheet, trace it to a Lucid block id; report it with chart + day + time and a reason (engine follows Lucid / B differs from sheet / sheet omits); ask the user before introducing any hardcode; every outcome token uses the grammar of `.claude/rules/sst-set-story.md`. Related: [[feedback-always-chart-and-day-context]], [[project-set-story-deployment]].
