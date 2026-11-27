---
name: feedback-single-story-update-workflow
description: "After EVERY new_main_aqsingle logic change: rerun the B replay over untouched raw A rows, rebuild the PETH review page, republish the artifact (same URL); changes are B-engine logic, never edits of raw data"
metadata:
  node_type: memory
  type: feedback
  originSessionId: cd3a530d-25ec-4589-aa7b-e660a51f89fe
  modified: 2026-10-25T15:12:35.404Z
---

Single Story work (Sept 2026): (1) the raw A CSV (`<ROOT>/new_main_crypto/data_source/rows_sept_nmc_A_raw/`) is NEVER modified — only B logic (new_main_aqsingle engine) changes, and output columns like AQGTAtype/DomainName are B-engine snapshot output, not a display-only layer. (2) After every logic update run `new_main_crypto/pipeline/sept_runners/refresh_sept45_check.sh` (gen_full_columns_csv for all pairs + make_peth_artifact; Windows: Git Bash with `PYTHON="py -3.10"`) and republish the artifact https://claude.ai/artifact/YK412L2muoeJKMVnFPHPXv. (3) Comparisons are sheet vs local only ([[feedback-single-story-local-vs-sheet-only]]). (Paths updated 2026-11-12; the old `pipeline_runs/may_2025_A_to_B/` layout of the Mac workspace no longer exists.)

**Why:** user corrected twice ("yang dilakukan adalah ubah logic B, tidak hanya tampilan"; "jalankan ulang script setiap update logic dan upload ke artifact").

**How to apply:** put rules in the engine (snapshot keys), add tests first, run suite, refresh script, publish, then report sheet-vs-local.
