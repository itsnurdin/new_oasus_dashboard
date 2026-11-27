# Dashboard — Pushing `reference_main_crypto` results to localhost:3000

> HISTORICAL / SUPERSEDED (2026-11-12): written for the old Mac oasus_dev layout; current entry points: docs/workspace/START-HERE.md and prompt/NEXT-SESSION-MASTER-PROMPT.md

> How the reference (monolith) System-A results were surfaced on the `dashboard/` app at `localhost:3000`
> (S125, 2026-07-04). Reproducible procedure + teardown. Companion: `dashboard/README.md`,
> `dashboard/DASHBOARD_CHANGE_GUIDE.md`, `docs/SYSTEM-LINEAGE-MAP.md`.

## Mechanism (how the dashboard gets pipeline data)

`dashboard/` = React (vite, `:3000`) + FastAPI (`:8000`). The **Pipeline Data** page (`src/pages/PipelineDataPage.jsx`)
fetches the RELATIVE path `/api/v1/pipeline/all?limit=5000`, which the vite dev-server **proxies** to the backend
(`vite.config.js` → `target: VITE_API_URL || http://localhost:8000`). The backend endpoint
(`backend/app/api/pipeline.py`) reads `{pair}_V5_maincrypto.csv` for the 6 pairs from a directory set by the
**`PIPELINE_ROWS_DIR`** env var (default = `pipeline_runs/may_2025_A_to_B/rows`). No DB/Redis needed for this
endpoint — Redis is optional (`redis_client.connect()` degrades gracefully; health shows `degraded`).

⇒ To show ANY dataset on `:3000`, stage it as `{pair}_V5_maincrypto.csv` in a dir and point `PIPELINE_ROWS_DIR` at it.

## Procedure (what was done)

1. **Stage the reference CSVs** as the V5 filename the backend expects:
   ```bash
   cd /Users/nurdin/Documents/SERVER_OASUS/oasus_dev
   mkdir -p pipeline_runs/may_2025_A_to_B/rows_may_ref1
   for p in aeth abtc peth pbtc fxeth fxbtc; do
     cp pipeline_runs/may_2025_A_to_B/rows/${p}_orginal_main.csv \
        pipeline_runs/may_2025_A_to_B/rows_may_ref1/${p}_V5_maincrypto.csv
   done
   ```
   (`{pair}_orginal_main.csv` = the reference_main_crypto cold-start output, the parity ground truth.)

2. **Start the local backend** pointed at the reference dir (venv, no Docker needed):
   ```bash
   cd dashboard/backend
   python3.10 -m venv .venv && ./.venv/bin/pip install -r requirements.txt
   PIPELINE_ROWS_DIR=/Users/nurdin/Documents/SERVER_OASUS/oasus_dev/pipeline_runs/may_2025_A_to_B/rows_may_ref1 \
     ./.venv/bin/uvicorn app.main:app --host 0.0.0.0 --port 8000
   ```

3. **Frontend** (`:3000`, vite) proxies `/api` → `:8000` by default — NO restart needed if it was already
   proxying to localhost. (If `dashboard/frontend/.env` pins `VITE_API_URL` to a remote host, restart vite with
   `VITE_API_URL=http://localhost:8000 npm run dev` to repoint it local.)

## Verification (all via the `:3000` proxy)

```bash
curl -s "http://localhost:3000/api/v1/pipeline/all?limit=5000" | python3 -c "import sys,json; d=json.load(sys.stdin); print(d['total'], {k:len(v) for k,v in d['data'].items()})"
```
Confirmed reference rows served on `:3000` (2026-07-04): **total 24359** —
aeth 4444 · abtc 3652 · peth 4411 · pbtc 3852 · fxeth 4414 · fxbtc 3586. `peth[0].MC_id = bc20110c` (reference,
NOT main_crypto's 6305-row output) — proves the reference dataset is live. App renders (headless-Chrome screenshot).

## Teardown / switch datasets
- Stop the backend: `kill` the uvicorn PID (or Ctrl-C).
- Switch to a different dataset: re-run step 2 with a different `PIPELINE_ROWS_DIR`
  (`rows` = main_crypto V5, `rows_may_ref1` = reference). Available dataset dirs are described in
  `docs/SYSTEM-LINEAGE-MAP.md` §3.
- The staged `rows_may_ref1/` is derived data (gitignored under `pipeline_runs/`), safe to delete/regenerate.

## Notes
- `:3000` frontend `.env` may point `VITE_API_URL` at the production server (`54.183.150.92:8000`); repointing to
  local is reversible (revert the env / restart vite). This does not touch production.
- The `dashboard/` app's other tabs (Crypto Set Story / SST) still hit whatever `VITE_API_URL` resolves to; only
  the Pipeline Data tab uses the relative-proxied `/api/v1/pipeline/*`.

---

## Serving the REFACTOR A→B output (System A → System B pipeline), not the reference (S125-cont3)

Three distinct datasets can be surfaced on `:3000` (all as `{pair}_V5_maincrypto.csv` in a `PIPELINE_ROWS_DIR`):

| Dataset | Source | Staged dir | peth MC_id |
|---------|--------|-----------|------------|
| Reference (monolith) | `reference_main_crypto` cold-start (`{pair}_orginal_main.csv`) | `rows_may_ref1/` | `bc20110c` |
| **Refactor A→B (main_aqsingle)** | `run_a_to_b_may2025.py` (`main_crypto`→`main_aqsingle`) → `{pair}_may2025_rows.csv` | `rows_refactor_ab/` | `b1d6082f` |
| **Refactor A→B (new_main_aqsingle)** | same runner with `AQ_ENGINE=new_main_aqsingle` | `rows_refactor_ab_new/` | `b1d6082f` |

### Regenerate the refactor A→B output with the NEW System-B rewrite
The runner's System-B engine is selectable via the **`AQ_ENGINE`** env var (default `main_aqsingle`):
```bash
cd /Users/nurdin/Documents/SERVER_OASUS/oasus_dev
AQ_ENGINE=new_main_aqsingle python3.10 pipeline_runs/may_2025_A_to_B/run_a_to_b_may2025.py \
  --pairs aeth abtc peth pbtc fxeth fxbtc --silent --workers 3
# → writes pipeline_runs/may_2025_A_to_B/rows/{pair}_may2025_rows.csv (System A + B columns)
```
`new_main_aqsingle` exposes the identical `AQSingleEngine(pair=).process(...)` surface, so the swap is a one-line
env toggle. Verified: new-engine peth output = **0 diffs vs the main_aqsingle baseline on every column** (A + B).

### Point :3000 at it
```bash
# stage {pair}_may2025_rows.csv -> {pair}_V5_maincrypto.csv in a dir, then:
PIPELINE_ROWS_DIR=<that dir> ./.venv/bin/uvicorn app.main:app --host 0.0.0.0 --port 8000
```
Verify (via the `:3000` proxy): `curl -s "http://localhost:3000/api/v1/pipeline/peth?limit=3"` → rows with
`AQGTAtype`/`AQnum`/`DomainName` populated and `MC_id=b1d6082f` (refactor A→B, not the `bc20110c` reference).

### This IS the monolith A→B flow, refactored
`run_a_to_b_may2025.py` mirrors the reference monolith's per-candle flow: System A (`cross → cycle_engine →
tracker_processor → tracker rows`) feeds each row into System B (`AQSingleEngine.process`), whose snapshot becomes
`row['AQSingleData']` + the `AQ_*` columns — the same A→B chain the monolith runs inline (Kafka in production).
