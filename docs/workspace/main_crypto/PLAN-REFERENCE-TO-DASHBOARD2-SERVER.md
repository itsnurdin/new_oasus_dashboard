# PLAN — Generate `reference_main_crypto` output → deploy to dashboard2 SERVER

> HISTORICAL / SUPERSEDED (2026-11-12): written for the old Mac oasus_dev layout; current entry points: docs/workspace/START-HERE.md and prompt/NEXT-SESSION-MASTER-PROMPT.md

> **Goal:** Run the **reference monolith** (`reference_main_crypto`) on the June-2026 static data for the
> 6 pairs and push its tracker output (golden, correct) to the **dashboard2 production server**
> (`54.183.150.92:3000`, tab **Pipeline data**) — replacing the refactor (V5) data.
>
> **Why reference, not refactor:** the refactor (`main_crypto`) **freezes peth at June 8** (F-057, MP=4
> overflow = symptom of the Blocker #1 lineage divergence — NOT safely fixable yet). The reference monolith
> does NOT freeze (peth full to June 25). So the reference output is the **correct golden view** to display
> as a stopgap while Blocker #1 is worked separately.
>
> **Status:** method PROVEN this session (S121-cont) on localhost:3000 — 5/6 pairs reference + pbtc fallback.
> This plan deploys the same to the SERVER. **Scope:** deployment/ops only — NO engine changes.

## Non-negotiables (read first)
- **R13 — reference is READ-ONLY.** NEVER modify `reference_main_crypto/*`. Run it only via in-process
  `loaddatastatic` monkeypatch (the proven script does exactly this). No reference file is touched.
- **R4 — no secrets.** The Polygon key (`API_KEY_NEW`) is only needed if RE-FETCHING June data; it is read
  in-process inside the server's `main_crypto-app` container from `/app/.env` and never printed/copied.
  June npy already exist (see below) — re-fetch is NOT needed for this task.
- **Backup before overwrite** the server CSVs (production). Verify after. Reversible.
- **Honest labeling:** the dashboard shows these under `*_V5_maincrypto.csv` (the filename the dashboard
  reads). Note in any report that this is **reference output**, not the refactor's.

## Inputs (already on disk — no re-fetch needed)
- **June OHLC npy (real MT5+Polygon June data):** `main_crypto/datastatic/output_ohlc_{pair}_june.npy`
  (6 files, 2.1–3 MB each). aeth/abtc/fxeth/fxbtc = MT5 structured arrays; peth/pbtc = Polygon dict arrays.
- **June bidask npy:** `output_bidask_{pair}_june.npy` — **all `None` stubs** (no real spread was fetched;
  same as the May reference data). The reference tolerates `bidask=None`.
- **Pairs ↔ (currency_pair, platform):** aeth=(ETH-USD,amarkets) · abtc=(BTC-USD,amarkets) ·
  peth=(ETH-USD,poly) · pbtc=(BTC-USD,poly) · fxeth=(ETH-USD,fx) · fxbtc=(BTC-USD,fx).
- **SR:** ETH_SR (96 levels) / BTC_SR (50) from `pipeline_runs/may_2025_A_to_B/sr_config.py`; reference
  poly-ETH uses its OWN hardcoded 131-level SR (active range identical — verified F-057). Set the
  `allsr_{eth|btc}usd_{platform}` env per pair anyway (the script does this).

## Proven generator script (durable)
`pipeline_runs/may_2025_A_to_B/reference_gen/gen_reference_dashboard_csv.py` — runs the reference monolith
on ONE pair's June npy (monkeypatch `loaddatastatic`), dumps `Transferdata_tablereal` →
`pipeline_runs/may_2025_A_to_B/rows_june_reference/{pair}_V5_maincrypto.csv` (dashboard schema). Usage:
`python3.10 .../gen_reference_dashboard_csv.py <pair>`.

## The 4 gotchas already SOLVED (do NOT re-discover — baked into the script)
1. **MT5 bidask npy unreadable** — saved by numpy 2.5.0 (`numpy._core`); anaconda numpy 1.21 can't load it.
   → script uses an **in-process `np.array(None)` stub** for bidask (reference tolerates None). Do NOT
   `np.load` the bidask file.
2. **MT5 OHLC = structured array** (fields `low`, not key `'l'`) — reference `setlines` needs dicts.
   → script replicates the reference non-poly conversion (`main1.py:386-394`): rows→dicts `{v,vw,o,c,h,l,t,n}`,
   **tz `-3h`** (`int(row[0])*1000 - 3*60*60*1000`). Row idx: [0]time [1]open [2]high [3]low [4]close
   [5]tick_vol [6]spread [7]real_vol.
3. **poly OHLC** — reference `processDataRaw` calls `dataRaw.tolist()`. → pass the **numpy array as-is**
   (NOT `list(...)`), so `.tolist()` works.
4. **pbtc CRASHES the reference** in its own AQ-pass (`aqsingle.py:327` → `datacollect.comparer_part` →
   `types.py:710` `frozenset(item['orders'])` with `orders=None`). This is a genuine monolith edge-case on
   pbtc June data (System-B/AQ territory, READ-ONLY, can't fix). → **pbtc fallback** = copy the refactor June
   `rows_june/pbtc_V5_maincrypto.csv` so the dashboard stays complete. Note pbtc as refactor-sourced.

## Expected result (measured this session — sanity targets)
| pair | source | ~rows | span |
|---|---|---|---|
| aeth | reference | 2,725 | May 31 → **Jun 25** |
| abtc | reference | 2,254 | → **Jun 25** |
| peth | reference | 3,458 | → **Jun 25** (vs refactor 1,444 frozen Jun 8) |
| pbtc | refactor fallback | 3,885 | → Jun 25 (reference crashes) |
| fxeth | reference | 2,680 | → **Jun 25** |
| fxbtc | reference | 2,146 | → **Jun 25** |

## Sequenced steps (each verified before the next)
1. **Generate** 6 CSVs into `rows_june_reference/` (5 reference + pbtc fallback) — run the script per pair
   (each ~1–2 min; reference via `process_message` is fast). Verify each: 11 display cols present, span to Jun 25.
2. **Backup** the server's current `data/rows/*_V5_maincrypto.csv` → `data/rows_refactor_backup_<TS>/` (ssh).
3. **scp** the 6 reference CSVs → `oasusserver:/home/admin/dashboard2/data/rows/{pair}_V5_maincrypto.csv`.
4. **Verify** via the server API (`http://localhost:8000/api/v1/pipeline/{pair}` on the box, or the public
   `54.183.150.92:3000` proxy): each pair returns rows spanning to Jun 25; **peth has rows after Jun 8**
   (the key win); crypto-test still works (no regression).
5. **Report** the per-pair source (5 reference + pbtc fallback) + the honest caveats (reference golden;
   pbtc fallback; this is a stopgap view, Blocker #1 still open).

## Deployment facts (server)
- ssh alias: `oasusserver` (admin@ip-172-31-23-188). Public dashboard: `http://54.183.150.92:3000`.
- dashboard2 layout: `/home/admin/dashboard2/` (Docker compose). Backend container `dashboard2-backend`
  (port 8000), frontend `dashboard2-frontend` (3000→80), reads `data/rows/{pair}_V5_maincrypto.csv` via
  `PIPELINE_ROWS_DIR=/data/rows` bind-mount. **Backend reads CSV directly → NO restart/rebuild needed** after
  scp (just refresh the browser). (Backend health shows "unhealthy" = cosmetic `/health` vs `/api/health`
  path mismatch, pre-existing; API serves fine.)
- The pipeline-data page + endpoint were already deployed to dashboard2 (this session). Do NOT re-deploy code.

## Rollback
Restore from `data/rows_refactor_backup_<TS>/` (copy back). One command.

## ✅ DEPLOYED (S122, 2026-06-26)
Executed successfully to the production server. Backup: `rows_refactor_backup_20260626_030537` (6 files).
Server API verified (`localhost:8000/api/v1/pipeline/{pair}`): aeth 2725 · abtc 2254 · **peth 3458 (2245 rows
after Jun 9)** · pbtc 3885 (refactor fallback) · fxeth 2680 · fxbtc 2146 — all span to 2026-06-25. Public
`54.183.150.92:3000` HTTP 200; crypto-test regression intact. CSVs were NOT regenerated (already on disk from
the S121-cont localhost proof, matched expected exactly). Rollback: restore from the backup dir. See
PROGRESS.md S122.

## Out of scope / hand-off
- Fixing peth freeze / pbtc crash = Blocker #1 + the AQ-pass edge — separate multi-session work (F-057).
- This task is purely: reference output → dashboard2 server, as a correct stopgap view.
