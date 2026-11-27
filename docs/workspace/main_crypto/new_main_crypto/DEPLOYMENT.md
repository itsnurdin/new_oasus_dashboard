# DEPLOYMENT — new_main_crypto (run, parity gate, dashboard publish)

> HISTORICAL / SUPERSEDED (2026-11-12): written for the old Mac oasus_dev layout; current entry points: docs/workspace/START-HERE.md and prompt/NEXT-SESSION-MASTER-PROMPT.md

> How to run the refactor on static June data, gate parity vs `reference_main_crypto2`, and publish to the
> dashboard. **Commit/push/tag are MANUAL by the user only** — nothing here auto-commits.

## 1. Prerequisites
- `python3.10` (anaconda). Deps: `numpy`, `pytz` (+ extras `psycopg2`/`MetaTrader5`/`polygon-api-client` for live).
- June npy on disk: `main_crypto/datastatic/output_ohlc_{pair}_june.npy` (6 pairs). No re-fetch needed.
- SR lines: 6 `allsr_{ethusd|btcusd}_{amarkets|poly|fx}` env vars (from `pipeline_runs/may_2025_A_to_B/sr_config.py`).
- `reference_main_crypto2/` present (READ-ONLY). `.env` there is gitignored — never surface/commit it.

## 2. Generate the golden reference (once; frozen)
```
python3.10 new_main_crypto/harness/gen_ref_dashboard_csv.py <pair>   # for each of the 6
# → pipeline_runs/may_2025_A_to_B/rows_june_v2/{pair}_V5_maincrypto.csv
```
Reference harness = monkeypatch `main2.Getdata.getDataHloc`→June npy (poly DESCENDING; amarkets t=unix_s*1000−3h;
fx +0; poly ms), `getDatabidask`→None, `DatabaseHandler`→NoopDB, reset module globals per pair (fresh process per
pair is simplest). Template: `pipeline_runs/may_2025_A_to_B/gen_v2_dashboard_csv.py`.

## 3. Run the refactor (candidate; first-class static path)
```
# June output (System-A only, no AQ pass — System-A gate):
python3.10 new_main_crypto/harness/gen_new_dashboard_csv.py <pair>
# → pipeline_runs/may_2025_A_to_B/rows_june_new/{pair}_new_maincrypto.csv

# June output WITH A+B assembler (System-B AQ pass included — golden-output gate, added P12):
python3.10 new_main_crypto/harness/gen_new_dashboard_csv.py <pair> --aq
# → same rows_june_new/ path; AQ rows interleaved; required for score_parity 100%/6 vs golden

# May output (requires month-aware flag added in 2026-06-28 / F-061 session):
python3.10 new_main_crypto/harness/gen_new_dashboard_csv.py --emit <pair> --month may
# → pipeline_runs/may_2025_A_to_B/rows_may_new/{pair}_new_maincrypto.csv
# Note: --emit mode iterates over the pair list; --month may loads output_ohlc_{pair}_may.npy
```
Uses `EngineRunner.run(StaticNpyOHLCProvider, NoopTickProvider, EnvSRConfigProvider, CsvRowSink, pair, platform)`
— NO monkeypatching, `EngineState.fresh()` per pair.

**AQ flag (`--aq`):** enables the P12 A+B assembler path. `EngineRunner` is constructed with `aq=True`, which
wires `cycle_engine.step` to run the inline System-B AQ pass (`new_main_crypto/aq/aq_pass.py`) AFTER
`DataDetailTable("tracker")` and BEFORE §F. Required for golden-output parity (`score_parity 100%/6`). Omitting
`--aq` runs System-A only (the CORE-9 gate, also 100%/6 — the System-A-only gate remains valid without AQ).

## 4. Parity gate (must be 100% before any publish)
```
python3.10 new_main_crypto/harness/score_parity.py aeth abtc peth pbtc fxeth fxbtc
```
PASS = for all 6 pairs: row_exact_pct==100 · per-column==100 · MC_id structural check (present/empty + 8-hex,
D-009) · extra_rows==0. Exit code 1 on any failure. Paste the table into the phase report.

## 5. Load to the dashboard — **`localhost:3000` ONLY (NOT the production server)**

> **STATUS: ✅ DONE (S123-cont, 2026-07-02).** Fresh-regenerated all 6 pairs (aq=True) → `rows_june_new/`
> (served via the existing `{pair}_V5_maincrypto.csv` symlinks), started the local backend on :8000 with
> `PIPELINE_ROWS_DIR=…/rows_june_new`, and verified `localhost:3000` (frontend already running, HTTP 200).
> `GET /api/v1/pipeline/all?limit=5000` returns all 6 pairs; per-pair totals match the fresh regen exactly
> (aeth 1440·abtc 1457·peth 1811·pbtc 1541·fxeth 1450·fxbtc 1391), with BOTH System-A tracker rows
> (1089/1088/1367/1161/1077/1044) AND System-B single-story/AQlogic rows (351/369/444/380/373/347) present.
> Data = `reference_main_crypto2` (0 cell-diff modulo uuid, F-064). Backend was started for local verification;
> stop it with the uvicorn process when done. (Score_parity 100%/6 + full suite 748 tests remain green.)

For this refactor, the new output is validated on the **LOCAL** dashboard only. The dashboard reads
`{pair}_V5_maincrypto.csv` from `PIPELINE_ROWS_DIR`.

**Local test (`localhost:3000`) — the target for this refactor:**
```
# 1. Regenerate candidate CSVs with the A+B assembler (P12 golden path):
python3.10 new_main_crypto/harness/gen_new_dashboard_csv.py aeth --aq
python3.10 new_main_crypto/harness/gen_new_dashboard_csv.py abtc --aq
python3.10 new_main_crypto/harness/gen_new_dashboard_csv.py peth --aq
python3.10 new_main_crypto/harness/gen_new_dashboard_csv.py pbtc --aq
python3.10 new_main_crypto/harness/gen_new_dashboard_csv.py fxeth --aq
python3.10 new_main_crypto/harness/gen_new_dashboard_csv.py fxbtc --aq
# Verify parity gate first:
python3.10 new_main_crypto/harness/score_parity.py aeth abtc peth pbtc fxeth fxbtc

# 2. Start the local backend, point at rows_june_new/:
cd dashboard/backend
PIPELINE_ROWS_DIR=<ROOT>/new_main_crypto/data_source/rows_sept_nmc_newaq_full_B \
  python3.10 -m uvicorn app.main:app --host 0.0.0.0 --port 8000
# (frontend: vite already serves localhost:3000; if not: cd dashboard/frontend && npm run dev)
```
Verify: `curl "http://localhost:8000/api/v1/pipeline/all?limit=5000"` → all 6 pairs 0 orphan / exits paired;
`http://localhost:3000` HTTP 200; the candidate CSVs require the harness to write
`{pair}_V5_maincrypto.csv` names into `rows_june_new/` (or symlink), since the backend looks up that filename.
Open `localhost:3000` (hard-refresh Cmd+Shift+R) → Pipeline data tab shows the refactor output.

> **DO NOT push to the production server (`54.183.150.92:3000`) as part of this refactor.** Production CSV swaps
> are a SEPARATE, explicitly user-authorized step (out of scope here). The server-push procedure below is kept
> for reference ONLY and must NOT be run during the refactor:
>
> ```
> # REFERENCE ONLY — do NOT run during the refactor (requires explicit user authorization)
> ssh oasusserver "TS=$(date +%Y%m%d_%H%M%S); mkdir -p /home/admin/dashboard2/data/rows_newrefactor_backup_$TS && cp /home/admin/dashboard2/data/rows/*_V5_maincrypto.csv /home/admin/dashboard2/data/rows_newrefactor_backup_$TS/"
> for p in aeth abtc peth pbtc fxeth fxbtc; do scp pipeline_runs/may_2025_A_to_B/rows_june_new/${p}_new_maincrypto.csv oasusserver:/home/admin/dashboard2/data/rows/${p}_V5_maincrypto.csv; done
> ```

## 6. Live production (P10, optional)
`application/dispatcher.py` runs one `EngineRunner` per (pair,platform) with live adapters
(`PolygonOHLCProvider`/`MT5OHLCProvider` + `MT5TickProvider` + `PostgresRowSink`). Static parity gate must
remain 100%/6 after wiring adapters (proves the domain wasn't perturbed). **No auto-push / no hooks.**

## 7. Determinism note
Output is identical across runs EXCEPT `mc_id` (uuid). The deployed CSV is a static file → the dashboard
shows the same data on every load. Re-generating changes only the `mc_id` uuid prefix (pairing intact).
