# System A — Integration Guide

> HISTORICAL / SUPERSEDED (2026-11-12): written for the old Mac oasus_dev layout; current entry points: docs/workspace/START-HERE.md and prompt/NEXT-SESSION-MASTER-PROMPT.md

**Last Updated:** 2026-06-11

---

## 1. Systems Overview (A / B / C)

```
  OHLC NPY
      │
      ▼
┌─────────────┐     tracker rows      ┌──────────────┐     6 stories     ┌─────────────┐
│  System A   │ ───────────────────►  │  System B    │ ───────────────►  │  System C   │
│ main_crypto │   CSV / Kafka         │ main_aqsingle│   Kafka           │  main_aqset │
└─────────────┘                       └──────────────┘                   └─────────────┘
      │                                       │                                  │
      │                                       │                                  ▼
      │                                       │                            GTA set rows
      ▼                                       ▼
 5-col parity                          AQSingleData                         composite key
 vs orginal_main                        VA0/VA1/VA2/Xpip                    {currency}_{task}_{zone}
```

| System | Repo | Role |
|--------|------|------|
| **A** | `main_crypto/` | Cycle engine, cross detection, magnetic/F02/F03 tracks |
| **B** | `main_aqsingle/` | AQ Single Story per pair (6 instances) |
| **C** | `main_aqset/` | Flink aggregation → GTA set |

---

## 2. refactor_crypto Shim Layer

**Purpose:** Stable import paths for pipeline/tests while code lives in `main_crypto/`.

```python
# Pipeline imports:
from refactor_crypto.core.engine.cycle_engine import CycleEngine
# Resolves to:
from main_crypto.core.engine.cycle_engine import CycleEngine
```

**Rule:** New System A logic goes in `main_crypto/`. Add or update shim in `refactor_crypto/` only when pipeline imports require it.

**Native refactor_crypto code (System B boundary):**

- `refactor_crypto/aq/engines/aq_single_engine.py`
- `refactor_crypto/aq/orders/accumulator.py`
- `refactor_crypto/aq/processors/*`

---

## 3. May 2025 A→B Pipeline

**Script:** `pipeline_runs/may_2025_A_to_B/run_a_to_b_may2025.py`

### 3.1 Isolation model

Each pair runs in a **separate subprocess** (`ProcessPoolExecutor`) to prevent `GlobalState` / cross-state bleed (Session 24 diagnosis).

### 3.2 Pair configuration

```python
PAIR_CONFIG = {
    "aeth":  {"platform": "amarkets", "currency_pair": "ETH-USD", ...},
    "peth":  {"platform": "poly",     "currency_pair": "ETH-USD", ...},
    # abtc, pbtc, fxeth, fxbtc ...
}
```

### 3.3 Outputs

| Output | Path |
|--------|------|
| Pipeline rows | `pipeline_runs/may_2025_A_to_B/rows/{pair}_may2025_rows.csv` |
| Reference baseline | `pipeline_runs/may_2025_A_to_B/rows/{pair}_orginal_main.csv` |
| Logs | `pipeline_runs/may_2025_A_to_B/logs/{pair}.log` |
| Summary | `pipeline_runs/may_2025_A_to_B/SUMMARY.json` |

### 3.4 Commands

```bash
cd /Users/nurdin/Documents/SERVER_OASUS/oasus_dev

# All pairs
python pipeline_runs/may_2025_A_to_B/run_a_to_b_may2025.py

# Single pair (silent)
python pipeline_runs/may_2025_A_to_B/run_a_to_b_may2025.py --pairs peth --silent

# Parity check
python main_crypto/tests/compare_5col_coldstart.py all --limit 300
python main_crypto/tests/compare_5col_coldstart.py peth --limit 300 --verbose
```

---

## 4. Reference Repositories (READ-ONLY)

| Repo | Use |
|------|-----|
| `reference_main_crypto/` | Legacy monolith — behavioral spec (`modules/cycles/__init__.py`) |
| `reference_static_data_aqsingle/` | Warm production CSV exports — **not** cold-start comparable (F-001) |

**Never modify** reference repos (R3/R13).

Cold-start golden files for System A:

```
pipeline_runs/may_2025_A_to_B/rows/{pair}_orginal_main.csv
```

Generated from `reference_main_crypto/orginal_main` via `run_orginal_main.py`.

---

## 5. Parity Methodology

### 5.1 Alignment key

Triple key: `(time, crossnum, action)`

### 5.2 Compared columns

`crossnum`, `MR`, `TpPdLnum`, `TpPdLtime` on aligned rows only.

### 5.3 Not compared

- `MC_id` UUID (F-010 — regenerated each run)
- Warm CSV from `reference_static_data_aqsingle/` (F-001)
- Full payload / all columns

### 5.4 Code vs output parity

| Dimension | Status (2026-06-11) |
|-----------|---------------------|
| **Output parity (peth, limit 300)** | **300/300 aligned, 300/300 exact (100%)** |
| **Output parity (all 6 pairs)** | **Not 100%** — see [PARITY-RESULTS.md](PARITY-RESULTS.md) |
| **Code parity vs reference monolith** | **Not 100%** — refactored OOP port; behavioral target |

---

## 6. System B In-Process Hook

Inside `run_a_to_b_may2025.py` after row emission:

```python
from refactor_crypto.aq.engines.aq_single_engine import AQSingleEngine

aq_engine = AQSingleEngine(...)
aq_out = aq_engine.process(row, process_orders=None)
row["AQSingleData"] = aq_out
```

`process_orders=None` → D-053 snapshot gate (May pipeline documents B as attach-only).

---

## 7. Dashboard (optional)

| Component | Path |
|-----------|------|
| Backend | `dashboard/backend/` |
| Frontend | `dashboard/frontend/` |

See [DASHBOARD-GUIDE.md](DASHBOARD-GUIDE.md).

---

## 8. Deployment Path (live)

`main_crypto/run.py` → `TradingSystemApp` async lifecycle (production trading system, separate from May parity pipeline).

---

## 9. Kafka Boundaries (production design)

```
System A  ──Kafka──►  System B (×6 pairs)  ──Kafka──►  System C
  tracker rows           AQ single stories          GTA sets
```

May 2025 pipeline uses **direct Python calls** instead of Kafka for reproducibility.

---

## 10. Composite Key (System C only)

System C canonical key: `{currency}_{task}_{zone}` (R6)

Not used in System A row emission; documented here for downstream context.

---

## 11. Troubleshooting

| Issue | Check |
|-------|-------|
| 0% parity all pairs | Re-run pipeline; verify `{pair}_may2025_rows.csv` exists |
| GlobalState bleed | Ensure subprocess isolation (don't run pairs in same interpreter) |
| MACD None errors | Early bars lack signal — logged, non-fatal |
| Missing companion rows | `companion_tppdl.py`, FIX-10 MR propagation in runner |

See `docs/ECC/TROUBLESHOOTING.md` for error catalog.
