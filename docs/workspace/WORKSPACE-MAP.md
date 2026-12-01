# OASUS workspace map — repos, folders, contracts, cross-repo paths, test commands

> **2026-11-22 restructure:** the flat module folders were regrouped by business meaning (A `domain/{signals,vocabulary,state,tracking,cycles}` + `domain/routes/{model,buy,f02_f03,magnetic}`, B `aq/processors/{foundation,aq_math,triggers,zones,label_families,cycle_day}`, C `aqset_story/processors/{rt_candidate,set_egva,rtq,interrupts,lockouts,set_prio,set_accounting,sp_scan}`). Old paths in dated reports below are history; the old-to-new maps are `new_main_crypto/docs/architecture/module-path-map.md`, `new_main_aqsingle/aq/processors/README.md` and `new_main_aqset_story-/aqset_story/processors/README.md`.

> Canonical in the hub `new_main_crypto/docs/workspace/` (mirrored). Repo registry: `new_main_crypto/tools/workspace/repos.json`.
> Paths below are relative to the workspace root `<ROOT>` (the folder that holds the six repos; it differs per PC).
> Last verified 2026-11-13.

## 1. Data flow and contracts
```
data_source/sept_2026/ (HLOC npy/csv, SHA256 manifest)                              [A repo]
  -> A engine new_main_crypto (cycles, tracker rows)  -> data_source/rows_sept_nmc_A_raw/{pair}_new_maincrypto.csv
     (the {pair}_V5_maincrypto.csv files next to them are git symlinks to these; READ-ONLY, never modified)
  -> B engine new_main_aqsingle via pipeline/sept_runners/gen_full_columns_csv.py   [runner in A, engine in B]
     (+ data_source/gsheet_packages_mvp/single_story_hardcodes.csv)
     -> data_source/rows_sept_nmc_newaq_full_B/{pair}_V5_maincrypto.csv  (99-100 columns; canonical B output, tracked)
  -> C engine new_main_aqset_story: py -3.10 -m aqset_story --b-dir <B folder> --out out/<file>.csv --from .. --to ..
     (+ data_source/gsheet_packages_mvp/set_story_hardcodes.csv, scope counter|label)
     -> 15-column sst rows (timestamp,date,pair,story_action,type,zone,detection_zone,status,pips,aq_num,aq_type,action,glossary + max_cap,max_cap_cum at the end)
  -> new_main_dashboard/backend/migrations/gen_sst_from_c.py -> NNN_*.sql (+ .preview.csv)
  -> VM oasusserver Postgres forex.sst -> dashboard page "Crypto Set Story" (http://54.183.150.92:3000)
```
| Contract | Producer -> consumer | Definition |
|---|---|---|
| Tracker rows | A -> B | `new_main_crypto/docs/integration/a-to-b-tracker-rows.md` |
| Single Story CSV (B output) | B (via A runner) -> C, dashboard Pipeline Data page | `new_main_aqsingle/new_main_aqsingle/aq/contract/aq_single_output.py`; columns used by C: `new_main_aqset_story/docs/spec/catalog/07_b_inventory_and_derivations.md` |
| Set Story row (15 columns: 13 + max_cap, max_cap_cum) + glossary grammar | C -> dashboard migrations | `new_main_aqset_story/aqset_story/contract/` (`sst_row.py`, `tokens.py`), `.claude/rules/sst-set-story.md` |
| Hardcode CSVs | user-approved rows -> B runner / C engine | `single_story_hardcodes.csv` (pair,time,raw_aqnum,hc_aqnum), `set_story_hardcodes.csv` (pair,time,family,raw_set,hc_set,scope,sheet_ref,note) |
| `sst` table | migrations -> dashboard API | `new_main_dashboard/backend/migrations/003_*.sql` (+005, 007); `docs/workspace/SERVER-AND-ACCESS.md` |

## 2. The six repos
### `new_main_crypto` — System A + HUB
| Path | What |
|---|---|
| `docs/workspace/` | workspace SSOT (this tree): START-HERE, DEPLOYMENT-PLAN/CHECKLIST, SERVER-AND-ACCESS, NEW-PC-SETUP, Progress/, ECC/, memory/, prompt/, templates/ |
| `tools/workspace/` | `repos.json`, `bootstrap_workspace.py`, `sync_workspace_docs.py` (tests `tests/unit/test_workspace_tools.py`) |
| `.claude/rules/` | shared rules (listed in `repos.json`) + System A rules (`hloc-domain.md`, `stack.md`, ...) |
| `new_main_crypto/` | engine package (domain, application, infrastructure, ports, aq) |
| `data_source/` | `sept_2026/` inputs, `rows_sept_nmc_A_raw/` (read-only), `rows_sept_nmc_newaq_full_B/` (canonical B), `gsheet_packages_mvp/` (sheet export, hardcode CSVs), `sst_server_backups/` (VM backups), `_regen/` (gitignored local replays) |
| `pipeline/` | `sept_runners/` (`gen_full_columns_csv.py`, `compare_all_sept.py`, `refresh_sept45_check.sh`, ...), `tools/replay_A_into_B.py` |
| `harness/`, `tests/` | parity harness and tests (oracle tests need local reference repos, not on GitHub) |
| Tests | `py -3.10 -m pytest tests -q` (oracle-dependent tests skip/fail without `reference_main_crypto2`) |

### `new_main_aqsingle` — System B
| Path | What |
|---|---|
| `new_main_aqsingle/aq/` | engine (`engine/aq_single_engine.py`), processors (zone, fra, va, ac, ao, personal_aqh, event_labels, ...), `contract/aq_single_output.py` |
| `tests/` | unit + feed tests; `tests/harness/` (oracle comparisons, optional) |
| Run | through repo A: `py -3.10 ../new_main_crypto/pipeline/sept_runners/gen_full_columns_csv.py [pairs] [--out DIR] [--no-single-story-hardcodes]` |
| Tests | `py -3.10 -m pytest tests -q` (oracle tests skip without the legacy references) |

### `new_main_aqset_story` — System C (Set Story engine)
| Path | What |
|---|---|
| `aqset_story/` | `feed/` (B CSV reader, minute driver), `state/` (SetState, hardcodes), `processors/` (one per Lucid rule area), `engine/` (SetEngine, order), `contract/` (SstRow, tokens), `output/`, `config/thresholds.py` (AMB flags) |
| `docs/spec/` | `lucid/` (Lucid export), `catalog/`, `examples/` (sheet text, naming standard), `SPEC.md`, `amendments/` |
| `docs/DECISIONS.md` | Set Story engine decisions (user answers, AMB status; moved from `CLAUDE.md` 2026-11-12) |
| `docs/reports/` | golden report, reviews, audits |
| `tools/` | `golden_report.py`, `regen_g5.py`, `lucid_extract.py` |
| Run | `py -3.10 -m aqset_story --b-dir ../new_main_crypto/data_source/rows_sept_nmc_newaq_full_B --out out/c.csv --from "YYYY-MM-DD 17:00" --to "YYYY-MM-DD 16:59"` |
| Tests | `py -3.10 -m pytest tests -q` (real-data tests find B via `AQSET_B_DIR` or the sibling repo A) |

### `new_main_dashboard` — dashboard + VM loads
| Path | What |
|---|---|
| `backend/app/` | FastAPI (`api/sst.py`, `api/pipeline.py`, ...) |
| `backend/migrations/` | SQL migrations `0NN_*.sql` (+ `.preview.csv`), `gen_sst_from_c.py` (C -> migration / compare), `audit_sst_standard.py`, legacy gsheet tools |
| `frontend/` | React + Vite |
| `deploy/` | dated server bundles (run by the user only) |
| Tests | `cd backend/migrations; py -3.10 -m pytest -q`; backend `py -3.10 -m pytest backend/tests -q` only when `backend/tests` exists (none yet, 2026-11-13) |

### `new_oasus_dashboard` — new dashboard (dashboard-v2)
| Path | What |
|---|---|
| `web/` | Next.js 16 app (BFF `app/api/[...path]` to the Go API) |
| `api/` | Go read-only API (owns no table; no migrations, no writes) |
| `contracts/` | `openapi.yaml` (SSOT) + golden fixtures `fixtures/v1/` |
| `deploy/` | compose project `oasus-v2` (parallel run on :3001), user-run scripts (never run by Claude against the VM) |
| `docs/` | `PROGRESS.md` (migration status), `DECISIONS.md`, ADRs |
| Role | Replaces `new_main_dashboard` step by step (strangler; cutover = phase P6). The `sst` SQL migrations and the VM load flow stay in `new_main_dashboard/backend/migrations/` |
| Tests | `make check` / `make test` (see `.claude/rules/testing.md` for the manual commands) |

### `new_main_aqset` — legacy System C (Flink design)
Reference only: `aq_system/` (Flink jobs, BTSP/ATSP design), `documentation/`. Not part of the deployment chain.

## 3. Cross-repo path rules
- From a repo root, a sibling is `../<repo>`. Scripts derive siblings from their own location or env vars: `OASUS_ROOT`
  (repo A root for the pipeline scripts), `OASUS_B_PATH` (B repo), `AQSET_B_DIR` (B CSV folder for C tests).
- Clone `itsnurdin/new_main_aqset_story-` into the folder `new_main_aqset_story` (no trailing dash).
- Machine-local outputs: `new_main_crypto/data_source/_regen/`, `new_main_aqset_story/out/` (both gitignored).

## 4. Git remotes (private, owner itsnurdin; branch `main`)
`new_main_crypto`, `new_main_aqsingle`, `new_main_aqset_story-`, `new_main_dashboard`, `new_main_aqset`, `new_oasus_dashboard`. Push from inside
each repo only, with the user's approval; never from the workspace root (not a repo).
