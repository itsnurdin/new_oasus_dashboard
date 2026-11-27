# Dashboard Guide — Pipeline Data Page

> HISTORICAL / SUPERSEDED (2026-11-12): written for the old Mac oasus_dev layout; current entry points: docs/workspace/START-HERE.md and prompt/NEXT-SESSION-MASTER-PROMPT.md

**Last Updated:** 2026-06-09

---

## Accessing the Dashboard

1. Start backend: `cd dashboard/backend && python -m uvicorn app.main:app --port 8000 --reload`
2. Start frontend: `cd dashboard/frontend && npx vite`
3. Open: http://localhost:3000
4. Click **Market Views** → **Pipeline Data**

---

## Pipeline Data Page Features

### Version Selector
The page shows which CSV version is being served. Currently:
- **V5_maincrypto** (default) — from `/Users/nurdin/Documents/SERVER_OASUS/main_crypto`

To switch versions, update `PAIRS` dict in `dashboard/backend/app/api/pipeline.py`.

### Date Range Filter
- Default: **2025-05-01 → 2025-05-10**
- Change by editing the date inputs
- Click **Refresh** to reload data with new range
- Max 500 rows per pair per request (increase `limit` param if needed)

### Pair Tabs
6 colored tabs — one per currency pair:
- 🔵 **AMarkets ETH/USD** (aeth)
- 🟠 **AMarkets BTC/USD** (abtc)
- 🟢 **Poly ETH/USD** (peth)
- 🟣 **Poly BTC/USD** (pbtc)
- 🩵 **FX ETH/USD** (fxeth)
- 🔴 **FX BTC/USD** (fxbtc)

Row count shown on each tab badge.

### Columns Displayed

| Column | Color | Notes |
|--------|-------|-------|
| time | blue mono | Full datetime, never truncated |
| crossnum | purple | Cycle crossing identifier |
| MR | white bold | Market Route (1, 2, etc.) |
| TpPdLnum | green bold | TP PDL number (if set) |
| TpPdLtime | yellow | TP PDL time (if set) |
| MC_id | default | Magnetic Cross ID |
| action | cyan | Action taken at this row |
| route | default | Route type |
| EntryType | default | Entry signal type |
| ExitType | default | Exit signal type |
| AQnum | default | AQ number |

Empty cells shown as `—` (dim).

### Search
Type in the search box to filter rows across all columns.

### Sort
Click any column header to sort ascending/descending.

### Row Limit
Default: 500 rows. To see more, narrow the date range or increase the backend limit.

---

## API Endpoints

| Endpoint | Description |
|----------|-------------|
| `GET /api/v1/pipeline/all` | All 6 pairs |
| `GET /api/v1/pipeline/{pair}` | Single pair (aeth/abtc/peth/pbtc/fxeth/fxbtc) |

### Query Parameters

| Param | Default | Description |
|-------|---------|-------------|
| `date_from` | none | Start date `YYYY-MM-DD` |
| `date_to` | none | End date `YYYY-MM-DD` |
| `limit` | 500 | Max rows per pair (1-5000) |

### Examples

```bash
# All pairs, May 1-10
curl "http://localhost:8000/api/v1/pipeline/all?date_from=2025-05-01&date_to=2025-05-10"

# Single pair, full dataset
curl "http://localhost:8000/api/v1/pipeline/peth?limit=5000"

# Docs
open http://localhost:8000/docs
```

---

## Adding a New Version to the Dashboard

1. Generate the CSV using `run_all_versions.py`
2. Place in `pipeline_runs/may_2025_A_to_B/rows/{pair}_{VERSION}.csv`
3. Update `PAIRS` dict in `dashboard/backend/app/api/pipeline.py`:

```python
PAIRS = {
    "aeth":  "aeth_V5_maincrypto.csv",   # change to new version filename
    ...
}
```

4. Restart backend: `python -m uvicorn app.main:app --port 8000 --reload`

---

## Available CSV Versions (in rows/ directory)

| Filename pattern | Version | Status |
|-----------------|---------|--------|
| `{pair}_V5_maincrypto.csv` | V5 — main_crypto | ✅ Current default |
| `{pair}_V6_refmaincrypto.csv` | V6 — reference_main_crypto | ✅ Identical to V5 |
| `{pair}_orginal_main.csv` | orginal_main | ✅ Available |
| `{pair}_ref_old_script.csv` | ref_old_script | ✅ Available |
