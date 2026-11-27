---
name: project_system_b_repo_and_parity
description: "System B (main_aqsingle) is a NESTED git repo (commit there, push origin); workspace repo is local-only; parity is measured vs golden CSVs"
metadata: 
  node_type: memory
  type: project
  originSessionId: 959dc5e6-8423-4349-8ddf-3a1dbe3cf85d
---

> HISTORICAL (archived 2026-11-12): describes the old oasus_dev / main-repo / Mac workspace layout or a finished phase. Not current; see ../MEMORY.md for current notes.

**Repo structure (cost a failed commit to learn):** `main_aqsingle/`, `main_aqset/`, `main_crypto/` are
each their OWN nested git repos with their own `origin` (github itsnurdin/*). Commit code there with
`git -C main_aqsingle commit` + `git -C main_aqsingle push origin main`. The **workspace repo**
(`oasus_dev/`) tracks only `docs/` + `refactor_*/` and is **LOCAL-ONLY (no origin remote)** — commit docs
there but don't try to push. All three nested repos carry heavy pre-existing uncommitted work across
sessions, so stage ONLY your own files (never `git add -A`).

**System B parity — report THREE D-007 numbers, NEVER blended:** (a) warm-CSV DIAGNOSTIC `compare_output.py all`
= aeth 68.4/abtc 53.1/peth 55.1/pbtc 47.8/fxeth 46.4/fxbtc 54.2 — **NOT a gate**, structurally capped
(warm-EMA F-001 + uuid F-010 + lossy feed F-047); do NOT chase it. (b) **cold B-vs-monolith = THE GATE, and
as of S123 (2026-07-02) it is 100% on ALL 6 PAIRS × all ~71 leaf state fields at full row count** — exact-row
9964/9964, all-state 100%, HARD 100%, below100={}, per pair (F-062; committed gate
`test_feed_compare_multipair.py` = 18 passed; flip-corrected test-only toggle, production keeps is-not-None
D-007). **System B faithfulness is PROVEN — the port reproduces the monolith exactly.** (c) live A→B = System-A
Blocker-#1-capped (F-035), informational. **⚠️ L1 unit has 7 PRE-EXISTING out-of-scope reds** (`test_b27_1`,
`test_b28_1` — untracked System-A `_emit_close_row` TDD-RED scaffolds, F-063/L-201/E-032); classify (untracked
+ docstring RED + imports main_crypto) before ever treating a red L1 as a System-B regression; never weaken.
Remaining path: disposition those 7 reds → commit ~48 uncommitted main_aqsingle changes (green-gate policy) →
freeze aq_single_output (System C). Related: [[project_system_a_parity_milestone]], [[feedback_fix_rerun_dashboard]].
