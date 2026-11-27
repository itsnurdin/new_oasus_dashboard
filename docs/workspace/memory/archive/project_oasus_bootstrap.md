---
name: OASUS Trading System - ECC Bootstrap Complete
description: Trading project with 3 repos (main_crypto legacy, refactor_crypto modern, aq_flink_system Flink). ECC bootstrapped 2026-04-11 with 26 files.
type: project
originSessionId: 2ea1d591-27f5-421b-bdce-9e175bf2fff0
---

> HISTORICAL (archived 2026-11-12): describes the old oasus_dev / main-repo / Mac workspace layout or a finished phase. Not current; see ../MEMORY.md for current notes.
OASUS trading workspace at oasus_dev/ has ECC fully bootstrapped as of 2026-04-11.

**Why:** User had 3 repos with no git, no docs, no CLAUDE.md, and wasn't sure which repo was which.

**How to apply:**
- main_crypto = legacy SOURCE OF TRUTH (monoliths: cycles/__init__.py 4,238 lines, aqsingle.py 2,105 lines)
- refactor_crypto = TARGET ARCHITECTURE (clean rewrite, many empty stubs)
- aq_flink_system = NEXT GEN Flink stream processing
- 3 business processes: Main HLOC (6 currency-pairs), AQ Single Story, AQ Set Story
- ECC state in docs/ECC/, session plan has 6 phases (Phase 0 complete)
- main_crypto/.env has real credentials - NEVER read
- 5 domain agents, 4 commands, 2 hooks, 8 non-negotiable rules
