---
name: fix-rerun-dashboard-workflow
description: "After every cycle-engine/AQ fix, rerun the May 2025 pipeline, re-export aq_detection, and reload the pipeline_dashboard so the user can verify on 8801"
metadata: 
  node_type: memory
  type: feedback
  originSessionId: 5a08af4f-33a8-4a2b-a656-6bcd6cb09564
---

> HISTORICAL (archived 2026-11-12): describes the old oasus_dev / main-repo / Mac workspace layout or a finished phase. Not current; see ../MEMORY.md for current notes.

After each fixing change to the OASUS detection logic, the user wants the
pipeline_dashboard refreshed automatically — do not wait to be asked.

**Why:** The user verifies fixes visually on the dashboard at
http://localhost:8801 (the `pipeline_dashboard/` Streamlit-free FastAPI+static
app that mounts `pipeline_runs/may_2025_A_to_B` as `/data:ro`). Stated
directly: "rerun lagi dan update dashboard setiap kali ada perubahan fixing."

**How to apply:** After landing a fix that changes pipeline output, run the
full refresh cycle:
1. `python pipeline_runs/may_2025_A_to_B/run_a_to_b_may2025.py --silent`
   (all 6 pairs; the user said "tetap run semua" but focus log inspection on
   May 6-7).
2. `python pipeline_runs/may_2025_A_to_B/export_aq_detection.py`
3. `cd pipeline_dashboard && docker compose restart backend`
   (REQUIRED — backend caches CSVs in `_AQ_CACHE`; a frontend-only restart
   keeps stale data).
4. Verify code_path / target rows via `/api/pair/{pair}/aq_detection`.

The dashboard reads CSVs directly (no external DB), so the bind-mount picks
up fresh files but the in-process cache must be cleared via backend restart.

Related: [[project_oasus_bootstrap]], detection code-path column
(docs/CODE-PATH-SCHEME.md), cycle-engine fix work
(docs/ECC/CYCLE-ENGINE-TIMING-AUDIT.md).
