---
name: project-set-story-deployment
description: "Current job: load the Set Story of Sept 2026 into the VM sst table one trading day at a time from System C; state lives in DEPLOYMENT-PLAN.md"
metadata:
  type: project
---

Deployment = System C (`new_main_aqset_story`) output for one trading day replaces that day's rows in VM `forex.sst` through a guarded migration in `new_main_dashboard/backend/migrations/` (generator `gen_sst_from_c.py`). Loaded from C: the whole September 2026 window (31 Aug 17:00 .. 30 Sep 17:00; last row load = migration 079, 2026-11-29; 080-082 on 2026-12-01 added `candles_m1` and the `sst` columns `max_cap` / `max_cap_cum`; `sst` = 1139 = 270 May 2025 + 869 Sept; next migration 083; current state only in hub `DEPLOYMENT-PLAN.md` section 2). Backups: `new_main_crypto/data_source/sst_server_backups/`.

**Why:** the user validates each day against Lucid (rules) and the gsheet (examples) before it goes to the dashboard page "Crypto Set Story".

**How to apply:** the live state, open decisions and next step are ONLY in `docs/workspace/DEPLOYMENT-PLAN.md` (do not trust numbers in this note over it); gate list `DEPLOYMENT-CHECKLIST.md`; commands `Progress/13c-SST-LOAD-FROM-SYSTEM-C-RUNBOOK.md`; history `Progress/13-SERVER-CRYPTO-SET-STORY-SEPT-LOAD.md`. Related: [[feedback-vm-write-needs-go-each-time]], [[feedback-natural-output-no-hardcode]].
