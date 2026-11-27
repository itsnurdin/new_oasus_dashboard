---
name: project-set-story-deployment
description: "Current job: load the Set Story of Sept 2026 into the VM sst table one trading day at a time from System C; state lives in DEPLOYMENT-PLAN.md"
metadata:
  type: project
---

Deployment = System C (`new_main_aqset_story`) output for one trading day replaces that day's rows in VM `forex.sst` through a guarded migration in `new_main_dashboard/backend/migrations/` (generator `gen_sst_from_c.py`). Loaded so far from C: 5-6, 6-7, 7-8 Sep 2026 (migrations 029-046; 7-8 Sep "original" = B without single-story hardcodes; HC G4-07 counter scope since migration 042, 2026-11-13; `sst` = 1538 after 046; AMB-120 phase rows only for the Set Prio holder). 8-9 Sep validated locally on 2026-11-12, waiting for user decisions; next migration 047. Backups: `new_main_crypto/data_source/sst_server_backups/`.

**Why:** the user validates each day against Lucid (rules) and the gsheet (examples) before it goes to the dashboard page "Crypto Set Story".

**How to apply:** the live state, open decisions and next step are ONLY in `docs/workspace/DEPLOYMENT-PLAN.md` (do not trust numbers in this note over it); gate list `DEPLOYMENT-CHECKLIST.md`; commands `Progress/13c-SST-LOAD-FROM-SYSTEM-C-RUNBOOK.md`; history `Progress/13-SERVER-CRYPTO-SET-STORY-SEPT-LOAD.md`. Related: [[feedback-vm-write-needs-go-each-time]], [[feedback-natural-output-no-hardcode]].
