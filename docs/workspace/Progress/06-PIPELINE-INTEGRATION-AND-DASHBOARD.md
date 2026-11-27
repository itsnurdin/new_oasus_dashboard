# 06 — Pipeline Integration & Dashboard Serving
> Part of the `docs/Progress/` progress-tracking set (see `00-INDEX.md`). Living document — update on every
> session/deployment/migration/refactor/decision touching this track (see `.claude/rules/progress-docs.md`).
> Status: ACTIVE — S121–S125 work · Last updated: 2026-11-12 (pointer to the Sept 2026 VM loads below)
> Sept 2026 VM loads are logged elsewhere: the Single Story CSV loads of `AQGTAtype` (2026-10-25, section 5) and reloads
> #3-#7 (2026-11-02/03) in `11-SEPT-2026-LOAD-AND-COMPARE.md`; reload #8 (2026-11-08, with migration 027) and every `sst`
> (Crypto Set Story) load, migrations 021-044, in `13-SERVER-CRYPTO-SET-STORY-SEPT-LOAD.md`; current VM state per trading
> day: `../DEPLOYMENT-PLAN.md`.

## Overview

This file documents the infrastructure that connects System A and System B outputs end-to-end and visualizes
them: the **A→B pipeline runners**, the **row-replay hybrid tool**, and **two separate dashboard apps**. This is
newer work (late June – early July 2026, sessions S121 through S125-cont13) layered on top of the parity work
documented in files `01`–`04`.

## 1. The canonical A→B pipeline: `run_a_to_b_may2025.py`

`pipeline_runs/may_2025_A_to_B/run_a_to_b_may2025.py` mirrors the reference monolith's own inline per-candle A→B
flow (the monolith runs System A then System B inline; production does this over Kafka):

- **System A** (`main_crypto` via `refactor_crypto`): load `.npy` → MACD/signal indicators → SR Manager init →
  per-candle `cross_pure()` → `cycle_engine.process_cycle()` → `tracker_processor` → tracker rows
  (`Transferdata_tablereal` format).
- **→ per-candle →** **System B**: `AQSingleEngine.process(row, dataindex, xlabels, time_config, *,
  process_orders, aq_data, aq_num, timestamp, tmp_orders)` → snapshot attached as `row['AQSingleData']`, promoted
  to `AQ_*` / `AQnum` / `AQGTAtype` / `DomainName` columns.
- **Output:** `pipeline_runs/may_2025_A_to_B/rows/{pair}_may2025_rows.csv`.
- Runs each pair in its own subprocess via `ProcessPoolExecutor` — this exists specifically to avoid
  GlobalState/cross-state contamination between pairs (a bug diagnosed in Session 24).

### The `AQ_ENGINE` toggle (commit `57772f9`)

An env-var toggle was added at the engine import site (~line 401–409 of `run_a_to_b_may2025.py`):

```python
if os.environ.get("AQ_ENGINE", "main_aqsingle") == "new_main_aqsingle":
    from new_main_aqsingle.aq.engine.aq_single_engine import AQSingleEngine
else:
    from main_aqsingle.aq.engines.aq_single_engine import AQSingleEngine
```

`main_aqsingle` (the proven port) is the default; `AQ_ENGINE=new_main_aqsingle` swaps in the from-scratch rewrite.
Both expose the identical `AQSingleEngine(pair=).process(...)` surface, so no other call-site change was needed.
Verified (F-071): regenerating all 6 pairs with the new engine gave **0 AQ-column diffs vs the `main_aqsingle`
baseline** on every pair (aeth/abtc/peth: 0 col-diffs all cols; pbtc: 0 AQ-col diffs, a 7-row count delta was
A-side pipe drift unrelated to the AQ swap; fxeth/fxbtc: regenerated clean, `aq_errors=0`). This is the coherent,
single-lineage (ref1) A→B pipeline — `main_crypto` (A) + `main_aqsingle`/`new_main_aqsingle` (B), both ref1-lineage.

## 2. The row-replay hybrid: `replay_A_into_B.py` (F-073)

`pipeline_runs/may_2025_A_to_B/tools/replay_A_into_B.py` feeds **any** System-A tracker CSV — not just
`main_crypto`'s — through `refactor_crypto`'s `OrdersAccumulator` (which reconstructs System-B inputs from the
emitted row columns: action/EntryType/AQnum/MR/MC_id/route/close/…) and then `AQSingleEngine.process()`. This
exists because `new_main_crypto` (with `aq=False`) emits **zero tracker rows** — its A-side emission is gated on
its own inline B pass (F-060) — ruling out a direct engine-level A-only handoff. Row-replay works around this by
reading the already-emitted tracker CSV instead.

```bash
python3.10 pipeline_runs/may_2025_A_to_B/tools/replay_A_into_B.py <src_dir_name> <out_dir_name> [pair ...]
# System-B engine selectable:
AQ_ENGINE=new_main_aqsingle python3.10 pipeline_runs/may_2025_A_to_B/tools/replay_A_into_B.py <src> <out> [pairs]
```
(`src_dir_name`/`out_dir_name` are directory names *relative to* `pipeline_runs/may_2025_A_to_B/`, not full
paths — e.g. `rows_may_new` and `rows_nmc_A_newaqsingle_B`.) Sorts rows chronologically first (new_main_crypto's
CSV is unsorted), replays through the stateful accumulator + chosen B engine, writes
`{pair}_V5_maincrypto.csv` directly (no separate staging/rename step needed — the tool already writes the
dashboard-expected filename).

### ⚠️ Honest framing — this is a HYBRID, not a gated pipeline (F-073)

If the System-A source and the System-B engine port **different** references, the combined output corresponds to
**no single production reference** and **cannot be parity-gated against any golden**. It is an integration
artifact for visualization only, and is also a **lossy replay** (B inputs are reconstructed from emitted row
columns, not the authentic per-candle order state) — lower fidelity than `run_a_to_b`'s inline seam.

| Combination | Lineage | Gated? |
|---|---|---|
| `main_crypto` (A, ref1) + `main_aqsingle`/`new_main_aqsingle` (B, ref1) | single (ref1) | ✅ yes — `run_a_to_b_may2025.py`, F-071 |
| `new_main_crypto` (A+B fused, ref2) alone (`aq=True`) | single (ref2) | ✅ yes — 100%/6 vs `reference_main_crypto2`, F-064/F-072 |
| `new_main_crypto` (A, ref2) + `main_aqsingle` (B, ref1) via replay | **mixed** | ❌ no — hybrid, F-073 |
| `new_main_crypto` (A, ref2) + `new_main_aqsingle` (B, ref1) via replay | **mixed** | ❌ no — hybrid, F-073 |

Result reported for the first replay run (`rows_may_new` → `main_aqsingle`, F-073): aeth 2803 rows (2742
AQ_cCycle/AQGTAtype populated) · abtc 2623 (2607) · peth 2237 (2094/2076) · pbtc 2124 (2038) · fxeth 2696 (2642) ·
fxbtc 2652 (2636). Staged to `rows_nmc_A_mainaqsingle_B/`, served on `:3000`, verified (15135 rows total, all 6
pairs, `AQGTAtype` populated, app renders). The `new_main_aqsingle` variant (`rows_nmc_A_newaqsingle_B/`) was
generated the same session ("one flag away", spot-checked identical row counts) but was not the one left being
served — see `docs/Progress/09-PARITY-RESULTS-CURRENT.md` / `docs/ECC/PROGRESS.md` for whether a later session
re-ran and switched the served dataset to this combination.

## 3. Two separate dashboard apps — do not conflate them

### 3a. `dashboard/` — the one used for this recent work

React (Vite) frontend + FastAPI backend, **`:3000`** frontend / **`:8000`** backend.

| Piece | Tech | Port | Reads |
|---|---|---|---|
| Frontend | React (Vite) | **3000** | calls relative `/api/v1/pipeline/all?limit=5000` |
| Backend | FastAPI | **8000** | `{pair}_V5_maincrypto.csv` from env `PIPELINE_ROWS_DIR` |

- **Proxy:** `dashboard/frontend/vite.config.js` — dev server on `:3000` proxies `/api` → `http://localhost:8000`
  (override with `VITE_API_URL`), websockets → `ws://localhost:8000`.
- **Backend CSV read:** `dashboard/backend/app/api/pipeline.py` reads `{pair}_V5_maincrypto.csv` for all 6 pairs
  from `ROWS_DIR = os.environ.get("PIPELINE_ROWS_DIR", ".../pipeline_runs/may_2025_A_to_B/rows")`.
- **To serve a specific dataset:** stage it as `{pair}_V5_maincrypto.csv` in some directory, then start the
  backend with `PIPELINE_ROWS_DIR=<that dir>`. Full reproducible procedure (staging commands, venv setup,
  verification curl commands, teardown): `docs/dashboard/PUSH-REFERENCE-RESULTS-TO-3000.md`.
- Redis is optional; the backend degrades gracefully (health shows `degraded`) without it.
- The app's OTHER tabs (Crypto Set Story / SST) hit whatever `VITE_API_URL` resolves to (possibly a remote
  `54.183.150.92:8000` production host, per the frontend `.env` — only the Pipeline Data tab uses the
  relative-proxied path). Repointing to local is done via `VITE_API_URL=http://localhost:8000 npm run dev`,
  which is reversible and does not touch production.
- This app has ALSO been used to serve the pure `reference_main_crypto` monolith output (`rows_may_ref1/`, peth
  MC_id=`bc20110c`) as a ground-truth comparison view.

### 3b. `pipeline_dashboard/` — a separate, simpler docker-compose app

Purpose-built just for the `run_a_to_b_may2025.py` pipeline test results (not a general multi-dataset viewer).

```
+------------------+         +------------------+
|  nginx :8801     |  /api   |  FastAPI :8800   |
|  static index.html| ----->  |  Python 3.11    |
|  Chart.js        |         |  reads /data     |
+------------------+         +--------+---------+
                                      v
                          /data = ../pipeline_runs/may_2025_A_to_B (CSV+JSON+SUMMARY, read-only mount)
```

- **Quick start:** `cd pipeline_dashboard && docker compose up -d --build` → dashboard `http://localhost:8801`,
  API health `http://localhost:8800/api/health`, API docs `http://localhost:8800/docs`.
- Reads `DATA_ROOT=/data` (mounted read-only from `../pipeline_runs/may_2025_A_to_B`) — no `PIPELINE_ROWS_DIR`
  toggle; it reads whatever `SUMMARY.json`/CSVs/JSON are present in that whole directory tree, not a single
  `{pair}_V5_maincrypto.csv` set. No external services (no DB/Redis) — completely offline.
- Endpoints: `/api/health`, `/api/summary`, `/api/pairs`, `/api/pair/{pair}/stats`,
  `/api/pair/{pair}/rows?page=&page_size=`, `/api/pair/{pair}/distributions`, `/api/pair/{pair}/timeseries`,
  `/api/global/distributions`.
- As of 2026-07-25, no docker containers for this app were found running (`docker ps -a` showed only unrelated
  containers from other projects) — it is not currently live; would need `docker compose up -d --build` to serve.

**Do not confuse the two:** recent session work (F-071/F-072/F-073, the `:3000` serving) used `dashboard/`, NOT
`pipeline_dashboard/`. When a PROGRESS/finding entry says "served on :3000", it means the `dashboard/` React+FastAPI
app, with `PIPELINE_ROWS_DIR` repointed at whichever dataset directory was being shown.

## 4. Dataset directory catalog (`pipeline_runs/may_2025_A_to_B/rows*/`)

All directories below are **untracked derived data** (gitignored under `pipeline_runs/`), safe to delete/regenerate.
Any dir following the `{pair}_V5_maincrypto.csv` (6-file) naming convention can be pointed at by `dashboard/`'s
`PIPELINE_ROWS_DIR`.

| Directory | Contents | Represents | Generator |
|---|---|---|---|
| `rows` | `{pair}_may2025_rows.csv`, `{pair}_orginal_main.csv` | `main_crypto` A→B pipe raw output + reference cold-start | `run_a_to_b_may2025.py` |
| `rows_may_ref1` | `{pair}_V5_maincrypto.csv` | **ref1 monolith MAY** output (ground truth) | `gen_ref1_may_dashboard_csv.py` |
| `rows_may_new` | `{pair}_new_maincrypto.csv` (+ `_V5_maincrypto.csv` symlinks) | **new_main_crypto (ref2) MAY** output | `new_main_crypto/harness/gen_new_dashboard_csv.py --month may` |
| `rows_may_ref` | `{pair}_V5_maincrypto.csv` | **ref2 MAY** output (reference_main_crypto2 itself) | `new_main_crypto/harness/probe_ref_may.py` |
| `rows_june_new` | `{pair}_new_maincrypto.csv`, `_sysAonly_ref.csv`, `_V5_maincrypto.csv` | **new_main_crypto (ref2) JUNE** (candidate/canonical) | `new_main_crypto` harness |
| `rows_june_v2` | `{pair}_V5_maincrypto.csv` | **ref2 JUNE golden** (frozen) | `new_main_crypto/harness/gen_ref_dashboard_csv.py` |
| `rows_refactor_ab` | `{pair}_V5_maincrypto.csv` | `main_crypto` A + `main_aqsingle` B (ref1 A→B pipe) | `run_a_to_b_may2025.py` |
| `rows_refactor_ab_new` | `{pair}_V5_maincrypto.csv` | `main_crypto` A + `new_main_aqsingle` B (ref1 A→B pipe) | `run_a_to_b_may2025.py` (`AQ_ENGINE=new_main_aqsingle`) |
| `rows_nmc_A_mainaqsingle_B` | `{pair}_V5_maincrypto.csv` | **HYBRID:** `new_main_crypto` A + `main_aqsingle` B | `tools/replay_A_into_B.py` |
| `rows_nmc_A_newaqsingle_B` | `{pair}_V5_maincrypto.csv` | **HYBRID:** `new_main_crypto` A + `new_main_aqsingle` B | `tools/replay_A_into_B.py` (`AQ_ENGINE=new_main_aqsingle`) |
| `rows_nmc_full` | `{pair}_V5_maincrypto.csv` | `new_main_crypto` May + June merged | `new_main_crypto` harness |
| `rows_june`, `rows_june_baseline`, `rows_june_reference`, `rows_june_rerun`, `rows_live7d`, `rows_may_ref1_origSR`, `rows_serverrange` | — | earlier baselines / a 7-day live story / superseded snapshots | various, historical |

Treat `rows_june_v2` (ref2 June golden) and `rows_may_ref1` (ref1 May golden) as the **authoritative reference
snapshots**; treat `rows_nmc_A_*_B` as **hybrid visualization only** (never a parity claim).

Full catalog with column lists: `docs/REFACTOR-DOCS-AND-REPORTS/03-DATA-SOURCES-AND-DATASETS.md` §3.

## 5. Confirmed live — `new_main_crypto` + `new_main_aqsingle`, May 2025 (reproduced 5x: 2026-07-25 x1, 2026-07-26 x3, 2026-10-04 x1)

The rerun landed and was independently re-verified FIVE times now (2026-07-25 once, 2026-07-26 three
times, and again 2026-10-04 after a ~3-month gap — each time because the dashboard had gone dark again,
see the corrected caveat below). The 2026-10-04 rerun is the strongest reproducibility evidence yet: same
exact row counts after 3 months with zero intervening commits to `new_main_crypto/`'s working tree — all
five runs reproduced byte-identical per-pair counts:

| pair | new_main_crypto rows | after replay (`AQ_cCycle`/`AQGTAtype`) |
|---|---|---|
| aeth | 2803 | 2742 |
| abtc | 2623 | 2607 |
| peth | 2823 | 2795 |
| pbtc | 2593 | 2571 |
| fxeth | 2696 | 2642 |
| fxbtc | 2652 | 2636 |

Total **16190 rows** served on `:3000` both times. peth=2823/pbtc=2593 match the F-077 post-fix full-month
counts exactly on both runs — confirms the (still-uncommitted, see `10-NEXT-ACTIONS-AND-PENDING.md`)
poly-ordering fix is durably active in the `new_main_crypto/` source (it doesn't get lost between runs even
though it's never been git-committed — it's just sitting correctly on disk).

**Operational caveat (learned the hard way, 2026-07-26):** the `dashboard/` backend (uvicorn `:8000`) and
frontend (vite `:3000`) are **background shell processes tied to the session that started them** — they do
NOT survive a session boundary/restart. The 2026-07-25 servers (PID 97802/97896) were confirmed dead the
next day; a fresh `uvicorn`/`npm run dev` pair had to be started (new PIDs 14194/14220) before `:3000` was
reachable again. **If `:3000` isn't responding, this is the first thing to check** — restart per the
"Serve the REFACTOR A→B output" procedure above; the staged CSVs under `rows_nmc_A_newaqsingle_B/` persist
fine on disk, only the servers need restarting. Each fresh run also produces a new per-run `MC_id` uuid
(2026-07-25: `93133011`-class; 2026-07-26: `cfbcc729`-class) — a cheap way to confirm data is live, not cached.

**Refinement, then correction (2026-07-26):** plain `run_in_background` bash tasks (sub-agent or main
session) were observed getting reaped — backend logs showed a graceful `INFO: Shutting down`, not a crash.
Switching to `nohup ... & disown` (true orphaned daemon, adopted by `init`) was tried as the fix — but on
the NEXT check, `nohup`+`disown` **also** died (ports free, PIDs gone, no zombie/log evidence of an
in-app crash). This rules out "which shell trick spawns the process" as the actual cause: **the tool-
execution sandbox itself appears to be recycled between conversation turns** — the filesystem (git commits,
generated CSVs under `pipeline_runs/`) persists across turns, but arbitrarily-launched OS processes do not,
regardless of `run_in_background`, `nohup`, or `disown`. Conclusion: **do not promise the dashboard will
stay up between conversation turns** — it must be restarted (cheap, ~1 minute: regen not required, just
the two server commands above) any time it's needed, and verified live within the SAME turn that will be
used to check it. For a dashboard that must stay up independent of this session, the better route is
`pipeline_dashboard/`'s `docker compose up -d` (a Docker daemon-managed service, not a shell child process
— this workspace's `docker ps -a` shows unrelated containers from other projects surviving for weeks,
which plain shell backgrounding never will here).

## 6. Standalone repos (2026-10-27)
`dashboard/` (the :3000 React+FastAPI app) is now repo `new_main_dashboard` (`main-repo/new_main_dashboard`, symlinked at `dashboard/`); the Sept A→B runners are portable and live in `new_main_crypto/pipeline/`. Local run with Sept data: `PIPELINE_ROWS_DIR=<repoA>/data_source/rows_sept_nmc_newaq_full_B PIPELINE_ALL_COLUMNS=1`. See `14-STANDALONE-REPOS-AND-LAPTOP2.md`. VM (`dashboard2`) code differs from this repo (VM-only patches `*.bak_20261025`): reconcile read-only (scp from) before treating either as truth.

## 7. New dashboard `new_oasus_dashboard` (dashboard-v2, from 2026-11-26)
- `new_oasus_dashboard` is the sixth workspace repo (required, 2026-11-27). It replaces `new_main_dashboard` by strangler:
  1. The new Next.js `web/` runs first against the existing FastAPI through a same-origin BFF.
  2. The Go `api/` (read-only, owns no table) follows behind the frozen `contracts/openapi.yaml`.
  3. Cutover is P6.
- The `sst` SQL migration flow stays in `new_main_dashboard/backend/migrations/` (D12). Phases, decisions and VM facts live in
  that repo's `docs/PROGRESS.md`, `docs/DECISIONS.md` and `docs/reports/`.
- Live-dashboard defects that v2 fixes:
  - the same-minute status merge, so v2 renders one sub-row per sst record;
  - the winners filter on pre-System-C tokens;
  - HTTP 200 `success:false` errors;
  - the 13:00 zone rule;
  - CSS uppercase on tokens.

## Cross-References

`docs/dashboard/PUSH-REFERENCE-RESULTS-TO-3000.md` (full staging/serving procedure) · `pipeline_dashboard/README.md`
· `docs/ECC/findings/F-060` (aq=False → 0 rows) · `F-070`/`F-071` (AQ_ENGINE toggle + serving) · `F-072` (tz-normalized
golden compare) · `F-073` (replay hybrid, honest framing) · `docs/REFACTOR-DOCS-AND-REPORTS/03-DATA-SOURCES-AND-DATASETS.md`
· `docs/SYSTEM-LINEAGE-MAP.md` §3.
