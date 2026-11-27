# 14 — Standalone repos (A/B/C/dashboard), portable Sept-2026 pipeline, laptop-2 hand-off
> Part of the `docs/Progress/` set (see `00-INDEX.md`). Run 2026-10-27. Status: pushed; key rotation pending (user).

## 1. Repos (all private, under `oasus_dev/main-repo/`; old workspace paths are symlinks)
| Repo | GitHub | Contents | Notes |
|---|---|---|---|
| `new_main_crypto` (A) | itsnurdin/new_main_crypto | engine, tests, harness, `data_source/` (Sept npy/csv/manifest, gsheet export, raw A rows, A+B output, Horokono PDF), `pipeline/` (portable runners), `docs/ops/` (SSH how-to, MASTER-PROMPT-SEPT2026-LAPTOP2), `deploy/` | `harness/_p7_captures` (154 MB) excluded; `*.npy` tracked under `data_source/` only |
| `new_main_aqsingle` (B) | itsnurdin/new_main_aqsingle | engine + tests; 23-commit history split from the workspace (`git subtree split`) | |
| `new_main_aqset` (C) | itsnurdin/new_main_aqset | Flink AQ Set Story; own history kept (remote re-pointed) | `test-ai.py` (real API key, untracked) and `static_data/venv/` excluded — rotate that key |
| `new_main_dashboard` | itsnurdin/new_main_dashboard | React+FastAPI dashboard (`frontend/`, `backend/`, migrations, deploy, docs) | `.env*`, `.venv/`, `node_modules/` ignored |
Every repo: `CLAUDE.md`, `.claude/` (rules, commands, agents, skills, hooks), `memory/`, `docs/workspace/` (copy of this docs tree — refresh with `rsync` after edits here), docker configs + `*.env.example`; `.gitignore` blocks `.env*`, `*.pem`, `*.key`, `id_*`.
Workspace root remote `aqset` still points to the OLD `main_aqset` repo → never push from the workspace root.

## 2. Portable Sept pipeline (repo A `pipeline/`, verified in a simulated laptop-2 layout)
| Step | Result |
|---|---|
| A regen PETH (`gen_nmc_sept_csv.py --emit peth --month sept`) | 2262 rows ≈6 s; identical to committed raw A except `MC_id` uuid |
| B replay (`gen_full_columns_csv.py`) | 6 pairs 1857/1700/2262/1922/1819/1714 rows, 99 cols, 0 B errors; PETH 2262/2262 rows byte-identical to committed |
| `compare_all_sept.py` (local vs gsheet) | **261/275 = 94.9%**, same 14 misses (2026-10-28; 255/275 since P18 rule 2, `04` 2026-11-13) |
| `compare_vm_sept.py` (local vs server, read-only GET) | 11,265 rows × 11 cols = 100% except 1 cell (PBTC 2026-09-05 00:41 AQnum, local TEST HARDCODE 1.1) |
Vendored `pipeline/tools/aq_time_config.py` (from `refactor_crypto`, stdlib); `replay_A_into_B.py` imports `refactor_crypto` only for the legacy lineage.

## 3. Test tiers (standalone clones)
| Tier | B | A |
|---|---|---|
| 1 — no oracle repos | 112 passed / 2663 skipped | 692 passed / 10 skipped / 46 failed (all `tests/unit/test_c4_buy.py`, needs `reference_main_crypto2`) |
| 2 — oracles copied as siblings (`reference_main_crypto`, `reference_main_crypto2`, `reference_static_data_aqsingle`, legacy `main_aqsingle`, ~1.1 GB, never via GitHub) | 2775 passed | all passed (CORE-9 100%/6) |

## 4. Laptop-2 session result (user pasted 2026-10-27/28)
Compare vs VM done (100% / 1 cell). Local dashboard NOT run: source was not in any repo (now `new_main_dashboard`), no node/npm (Docker Desktop present), port 3000 and 18000/18080/18123/19000/15432 occupied by another project → use e.g. frontend 3100 / backend 8100. Data to view: repo A `data_source/rows_sept_nmc_newaq_full_B/` (99 cols).

## 5. Dashboard facts
**Local viewer verified 2026-10-28:** `new_main_dashboard/docker-compose.local.yml` (backend + nginx frontend, no Redis/DB/VM; ports `FRONTEND_PORT` 3100 / `BACKEND_PORT` 8100) → `/api/v1/pipeline/all` via nginx = 11,265 rows, 99 columns, per pair 1849/1699/2262/1922/1819/1714; `/health` = degraded (expected). Master prompt Phase F (§9) covers it.

Local `dashboard/pipeline.py` has `PIPELINE_ALL_COLUMNS=1` (all CSV columns); VM `dashboard2` copy shows 11 cols + `AQGTAtype` (patched 2026-10-25, `*.bak_20261025`). `pipeline_dashboard/` (nginx :8801 / FastAPI :8800, 112 KB) is a different lightweight app, not in the repos. VM source ≠ repo → reconcile via read-only `scp` before treating either as truth.

## 6. Incidents / security
| Date | What | Status |
|---|---|---|
| 2026-10-27 | `oasus-m0.pem` committed to repo A via GitHub (540b824 23:43, removed 78a8b65 23:55). Repos are private (HTTP 404 unauthenticated). Contents not inspected. | **Open** — user rotates the key; history rewrite optional (force-push needed) |
| 2026-10-27 | `new_main_aqset/test-ai.py` holds a real API key (never committed; ignored) | Open — rotate if ever exposed |
| 2026-11-24 | MT5 Amarkets account password is visible in the terminal process command line inside the MT5 container on `oasusserver3` (launch argument); seen during the INC-003 recovery. Value never written to any doc or repo | **Open** — rotate together with the launch change after a second prefix backup (user decision 2026-11-24, INC-003 follow-up 5) |
| 2026-10-28 | SSH to `oasusserver` :22 from the main laptop → `Connection refused` (HTTP :3000 = 200) | Open — investigate |
| 2026-10-28 | SSH to `oasusserver` | **Resolved for this laptop:** port 22 reachable again; login works with `oasus-m0.pem` (the file had CRLF + a trailing `%` and a `ReadOnly` attribute - fixed in place) via alias `oasusserver` in `~/.ssh/config`. The key is still the one leaked in repo A history (rotation open). |
Docs: `docs/ops/SSH-ACCESS-OASUSSERVER.md` (A repo), master prompt `docs/ops/MASTER-PROMPT-SEPT2026-LAPTOP2.md`.


## 7. Laptop-2 (Windows) dashboard run, 2026-10-28
| Item | Result |
|---|---|
| Repos pulled | A `24f0e21`, B `b1a1f7a`, C `86d4a5c`, dashboard `d882aab` (`--ff-only`) |
| Compose | `docker-compose.local.yml`, `FRONTEND_PORT=3100 BACKEND_PORT=8100` (3000 + 18000/18080/18123/19000/15432 held by another project, untouched) |
| Frontend / health | `localhost:3100` = 200; `localhost:8100/health` = degraded (expected, no DB/Redis) |
| API (`/api/v1/pipeline/all`, 2026-09-01..30, limit 5000) | total 11265, 99 columns, per pair 1849/1699/2262/1922/1819/1714; first labelled PETH `2026-09-01 05:16:00 | 0.SP pink MCE` |
| PETH 4 Sep 17:00 -> 5 Sep 17:00 | 60 rows, 6 labelled rows / 7 labels (4x preAQ, `Blue vGVA xPip | cMCE`, `1.SP cMCE`) |
| `regSVA` rows | 80 across the 6 pairs |
Caveat: compose binds the ports on all interfaces (0.0.0.0). Stop: `docker compose -f docker-compose.local.yml down`.

## 8. ECC reference structure (2026-11-01)
| Item | Result |
|---|---|
| Reference | user's ECC parent workspace + 37 `new-*` consumer repos (structure only) |
| Per repo | README.md in every tracked folder; `.claude/` rules (domain + stack/ports/known-patterns/ssot + 9 common), agents, commands, skills, READMEs; `docs/architecture`, `components`, `integration`, SSOT indexes |
| Commits | A 3781f01/939088e, B c4c94d5/3d0002b, C fe98ee0/64d95c5, dashboard 299dd04/5fcc854 |
| Open | dashboard DB password committed in 13 files (rotate); C config import bug; hooks path not Windows-portable |

## 9. Five-repo workspace, hub SSOT and hand-off to another PC (2026-11-12)
| Item | Result |
|---|---|
| Layout | Five sibling repos in a workspace root whose path differs per PC (this laptop: a `Pictures` folder): `new_main_crypto` (A + **HUB**), `new_main_aqsingle` (B), `new_main_aqset_story` (C, Set Story engine, remote `itsnurdin/new_main_aqset_story-`, clone into `new_main_aqset_story`), `new_main_dashboard`, `new_main_aqset` (C-legacy). Registry `tools/workspace/repos.json` (hub). Supersedes the `oasus_dev/main-repo/` layout of section 1. |
| SSOT | Hub `docs/workspace/` + shared rules (`repos.json` -> `shared_rules`) mirrored by `tools/workspace/sync_workspace_docs.py` (no-data-loss guard, `--check` gate); `bootstrap_workspace.py` checks a PC and writes the root `CLAUDE.md`. Root cause of the earlier drift: the 4 `docs/workspace` copies were edited in whichever repo a session ran in (e.g. the sst load log 027-040 only in the dashboard copy, P18 only in B); the 11 diverged files were merged into the hub with 0 lost lines. |
| Onboarding | `START-HERE.md` (imported by every `CLAUDE.md`), `WORKSPACE-MAP.md`, `DEPLOYMENT-PLAN.md`, `DEPLOYMENT-CHECKLIST.md`, `SERVER-AND-ACCESS.md`, `NEW-PC-SETUP.md`, `prompt/NEXT-SESSION-MASTER-PROMPT.md`, runbook `Progress/13c`. |
| Memory | Per-repo `memory/` copies and the PC-local Claude auto-memory consolidated into `docs/workspace/memory/` (feedback, current facts, references; old layouts in `archive/`). |
| Rules | R14 changed (CLAUDE.md tracked, imports START-HERE), R17 added (generic paths, hub edit + sync); session protocol rewritten for any PC. |
| Security (open, user actions) | (1) rotate the SSH key once committed as `oasus-m0.pem` (repo A history, section 6); (2) rotate the dashboard DB password: the literal was committed in tracked files of `new_main_dashboard` and in the stale `deploy/dashboard/` copies of A and B and in 34 files of `new_main_aqset` (redacted 2026-11-12/13; `new_main_aqset`: AQSET-INC-001, test report
`docs/test-reports/2026-11-13-db-password-redaction.md` there, 72 hits in 34 files -> 0; still in git history); (3) commit 5d408ce of `new_main_aqset_story` carries a Claude co-author trailer (R1) - pushed 2026-11-12, kept and logged (SETSTORY-INC-001). |