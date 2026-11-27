---
name: feedback-single-story-local-vs-sheet-only
description: When fixing Single Story (new_main_aqsingle), compare LOCAL output vs the gsheet only — never against the VM/server output
metadata:
  type: feedback
---

For Single Story / Process B fixes (Sept 2026), compare local replay results against the gsheet "Single-Action" list only. Do not bring VM/server AQGTAtype/DomainName into the comparison tables or reasoning.

**Why:** user interrupted twice ("jangan bandingkan dengan VM, hanya local vs sheet!") — the sheet is the ground truth for labels; VM values are a different lineage and confuse the check. Overrides the earlier "compare local vs VM" request ([[project-locked-engine-nmc-newaq]]).

**How to apply:** tables = sheet (expected) vs local (AQnum, AQGTAtype, SingleAction, state). Explain local behaviour from local code/state only.
