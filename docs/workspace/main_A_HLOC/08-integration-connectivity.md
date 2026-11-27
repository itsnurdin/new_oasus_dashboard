# System A — Integration & Connectivity

> HISTORICAL / SUPERSEDED (2026-11-12): written for the old Mac oasus_dev layout; current entry points: docs/workspace/START-HERE.md and prompt/NEXT-SESSION-MASTER-PROMPT.md

> How System A connects to data sources, databases, and downstream systems.

---

## 1. Data Sources

### 1.1 Static Mode (Current — Parity Harness)

**Source:** `.npy` files in `main_crypto/datastatic/`

Files per pair:
| File | Contents | Shape |
|------|----------|-------|
| `output_ohlc_{pair}_march.npy` | OHLC candles (March 2024) | ~45k–72k rows |
| `bidask_{pair}_march.npy` | Bid/ask ticks (March 2024) | Variable |

**Accessed by:**
- `refactor_crypto/tests/harness/refactor_runner.py` (line ~280)
- `refactor_crypto/tests/harness/main_crypto_runner.py`
- `refactor_crypto/runners/static_runner.py` (full dataset + DB writes)

**How to add new data:**
1. Generate `.npy` via `numpy.save()` with correct dtype (structured tuples for MT5, dicts for Polygon)
2. Place in `main_crypto/datastatic/` with correct filename pattern
3. Update `PAIR_CONFIG` in `refactor_runner.py` if adding a new pair

### 1.2 Production Mode (Deferred — Phase 8)

**Source:** WebSocket feeds from platform APIs (amarkets, fx, Polygon)

**Status:** Not implemented in `refactor_crypto`. The archived `refactor_crypto/websocket/` directory contains an unused WebSocket client skeleton. Current plan: rebuild against the proven `aq_flink_system` architecture.

**Planned components (Phase 8):**
- `WebSocketClient` — per-platform client (amarkets, FX, Polygon)
- `TickRouter` — dispatch ticks to per-pair pipelines
- `CandleAggregator` — build 1-minute candles from tick stream
- `BackfillMerger` — reconcile with historical API on connection loss

**Meanwhile:** Legacy `main_crypto/main1.py–main4.py` handles production WebSocket ingestion. The refactor runs only against static data for parity verification.

---

## 2. Database Integration

### 2.1 Current State

**Database:** PostgreSQL (local via Homebrew for dev; containerized via Docker for testing)

**Tables:** 6 per-pair result tables + 3 master tables (see `refactor_crypto/database/migrations/` — currently in archive; planned for re-integration).

**Write path:** `refactor_crypto/runners/static_runner.py` writes every emitted row to the corresponding `{pair}_result` table. Archived currently; use `main_crypto` production path for live writes.

### 2.2 Schema Summary (per-pair result tables)

| Column | Type | Notes |
|--------|------|-------|
| `id` | SERIAL PRIMARY KEY | |
| `time` | TIMESTAMP | |
| `open` / `close` | DOUBLE PRECISION | |
| `bid` / `ask` | DOUBLE PRECISION | Nullable |
| `macd` / `signal` | DOUBLE PRECISION | Nullable |
| `pdh` / `pdl` / `mdh` / `mdl` | DOUBLE PRECISION | Nullable |
| `mc_id` | VARCHAR(8) | 8-char UUID |
| `mr` | **TEXT** (not SMALLINT — L-050) | "1"/"2"/"MCEND" |
| `cross` | VARCHAR(8) | e.g. "+1stC" |
| `crossnum` | SMALLINT | |
| `action` | VARCHAR(32) | |
| `formula` | VARCHAR(16) | |
| `route` | VARCHAR(32) | Nullable |
| `tppdlnum` | VARCHAR(8) | Can be int or "C5" |
| `tppdltype` | VARCHAR(16) | |
| `tppdltime` | TIMESTAMP | |
| `aq_single_data` | JSONB | Nested dict |

**Critical rule (L-049 / E-024):** All columns MUST be lowercase unquoted. Never use `"ColumnName"` in DDL if INSERT uses lowercase.

### 2.3 Migrations

**Location:** `refactor_crypto/database/migrations/` (currently archived)

| Migration | Purpose |
|-----------|---------|
| 001 | Create 18 tables (6 pairs × 3 table types) |
| 002 | Add indexes on `time`, `mc_id` |
| 003 | Alter `mr` column from SMALLINT to TEXT (L-050) |

**Run command:**
```bash
python -m refactor_crypto.database.migrations.run_migrations
```

### 2.4 Connection Guard (L-051 / E-026)

```python
# CORRECT — only user is required
if not os.getenv('DB_USER'):
    raise SystemExit("DB_USER environment variable must be set")

password = os.getenv('DB_PASS', '')   # empty is valid for trust auth
```

### 2.5 Docker Setup

**Location:** `refactor_crypto/docker/` (archived)

```bash
cd refactor_crypto/docker
docker-compose up -d postgres
```

Exposes PostgreSQL on `localhost:5432` with pre-initialized schema.

---

## 3. How System A Connects to System B

System A emits rows to `Transferdata_tablereal`. System B (AQ Single Story) reads each row and mutates the `AQSingleData` field.

```mermaid
flowchart LR
    A[System A<br/>refactor_runner.py] --> ROW[Transferdata_tablereal row<br/>with initial AQSingleData]
    ROW --> B[System B<br/>AQlogic per row]
    B --> UPDATED[row with updated AQSingleData]
    UPDATED --> C[System C<br/>Set Story aggregation]
```

**Row dependency on System A fields (read by System B):**

| System B Input | Source in System A |
|----------------|--------------------|
| `time` | Candle xlabel |
| `macd`, `signal` | Indicators |
| `cross` | Cross encoding |
| `MC_id` | Cycle UUID |
| `MR` | Magnetic route number |
| `action` | Track lifecycle action |
| `formula` | Pattern detected |
| `TpPdLnum`, `TpPdLtype`, `TpPdLtime` | Track state |
| `route` | Route type |
| `AQSingleData` | Initial state — System B mutates |

**Contract:** System A produces every row with a fresh initial `AQSingleData` (from `AQSingleState.dataTemp()`). System B reads the row, computes VA counters/Xpip/zones, and updates `AQSingleData` before downstream emission.

**Out of scope for this doc:** System B internals. See [prompt-2-refactor-AQ-single.md](../prompt/prompt-2-refactor-AQ-single.md) for the AQ Single refactor plan.

---

## 4. How System C Uses System A Output

System C (AQ Set Story) aggregates across all 6 pairs' `AQSingleData` outputs. It consumes the **processed** AQSingleData (from System B), not the initial state from System A directly.

**Flow:**
```
System A row → System B (AQlogic mutates AQSingleData)
           → System C (aggregates 6 pairs' GTA fields)
           → Set Story Summary table
```

**Field dependencies (System C reads from System B output):**
- `GTA.single`, `GTA.set` — GTA aggregation counters
- `DomainName` — for multileg classification
- `AQGTAtype` — set vs single classification
- `MCEPreZone`, `MCEPostZone` — zone counters

System A provides placeholder / initial values for all of these. System B populates real values.

---

## 5. Runner Modes

### 5.1 Parity Harness Mode

**Entry:** `refactor_crypto/tests/harness/refactor_runner.py`

**Purpose:** Capture first N rows for parity comparison.

**Command:**
```bash
python refactor_crypto/tests/harness/refactor_runner.py aeth --rows 3
```

**Output:** `tests/harness/results/aeth_refactor.json`

**Isolation:** Each pair MUST be invoked via separate subprocess (L-063).

### 5.2 Static Runner Mode (Full Dataset)

**Entry:** `refactor_crypto/runners/static_runner.py` (currently archived)

**Purpose:** Run complete dataset for one or all pairs; optionally write to DB.

**Command:**
```bash
python -m refactor_crypto.runners.static_runner --pair aeth --to-db
python -m refactor_crypto.runners.static_runner --all
```

**Output:**
- PostgreSQL tables (if `--to-db`)
- Summary statistics to stdout

### 5.3 Production Runner Mode

**Status:** DEFERRED (Phase 8). Current production runs via `main_crypto/main1.py–main4.py`.

**Planned:**
- WebSocket ingestion → per-pair pipelines
- PostgreSQL write per row
- Structured JSON logging
- Health endpoint on port 8080
- Graceful shutdown on SIGTERM

---

## 6. Config Files

**Location:** `refactor_crypto/config/`

| File | Purpose | Used by System A? |
|------|---------|-------------------|
| `database.yaml` | DB connection settings | Yes (via `static_runner`) |
| `aq.yaml` | AQ processor settings | No — System A doesn't run AQ |
| `trading.yaml` | Trade execution parameters | Partially — some constants |
| `platform.yaml` | Platform-specific settings (amarkets/fx/poly) | Yes (pair matrix) |
| `websocker.yaml` | WebSocket config | No — production not implemented |

**Format:** YAML-driven configuration. Example:

```yaml
# database.yaml
host: localhost
port: 5432
database: oasus_trading
user: ${DB_USER}
password: ${DB_PASS}
# ...
```

---

## 7. Environment Setup

### 7.1 Python Version

- **Required:** Python 3.10+
- **Tested:** Python 3.10, 3.11, 3.12
- **Not tested:** Python 3.13+

### 7.2 Required Packages

```
numpy==1.21.4   # harness-only; production uses 1.22.4+
pandas>=1.4     # for pandas merge fallback (main_crypto_runner)
pytest>=7.0     # test framework
pyyaml          # config loading
psycopg2-binary # PostgreSQL (for static_runner DB mode)
pytz            # timezone handling
```

### 7.3 numpy Version Constraint (L-008 / E-008)

**Critical:** The aq-api-ss environment has `numpy==1.21.4`. Pandas C extensions require `numpy>=1.22.4` for import.

**Workaround:** Lazy imports of pandas in harness runners. Both `main_crypto_runner.py` and `refactor_runner.py` guard pandas imports:
```python
# Not at module level:
# import pandas as pd   ← would fail

# Inside functions that need pandas:
def combine_data_static(ohlc, bidask):
    try:
        import pandas as pd
        # ... pandas merge
    except ImportError:
        # pure-Python fallback (refactor uses this always)
        pass
```

The refactor runner's `combine_data_static` uses **pure-Python** last-tick merge — does not require pandas at all. `main_crypto_runner.py` requires pandas because legacy `combineData()` uses pandas.

### 7.4 Environment Variables

```bash
# For static runner DB writes:
export DB_USER=your_username
export DB_PASS=         # empty for trust auth OK
export DB_HOST=localhost
export DB_NAME=oasus_trading

# For pytest parallel runs (optional):
export PYTEST_PARALLEL=0   # force sequential
```

### 7.5 PYTHONPATH

The harness runners auto-insert the workspace root:
```python
WORKSPACE_ROOT = Path(__file__).resolve().parents[3]   # oasus_dev/
sys.path.insert(0, str(WORKSPACE_ROOT))
sys.path.insert(0, str(WORKSPACE_ROOT / "refactor_crypto"))
```

**Do NOT** modify `PYTHONPATH` manually — it can trigger the `parents[4]` vs `parents[3]` bug (E-009) if you misconfigure.

---

## 8. Docker Setup

### 8.1 Files

- `refactor_crypto/docker/docker-compose.yml` (archived) — PostgreSQL service
- `refactor_crypto/docker/postgres-init.sql` — Initial schema

### 8.2 Commands

```bash
# Start PostgreSQL
cd refactor_crypto/docker
docker-compose up -d postgres

# Check status
docker-compose ps

# Run migrations
export DB_USER=postgres DB_PASS=postgres
python -m refactor_crypto.database.migrations.run_migrations

# Run e2e static runner
python -m refactor_crypto.runners.static_runner --all --to-db

# Stop
docker-compose down
```

### 8.3 Docker vs Local PostgreSQL

Both work. Docker is preferred for CI/isolation. Local Homebrew PostgreSQL with trust auth works for development (see E-026 for empty-password handling).

---

## 9. External System Touchpoints (Summary)

```mermaid
flowchart LR
    FILES[.npy files<br/>main_crypto/datastatic]
    WS[WebSocket feeds<br/>amarkets/fx/poly<br/>NOT IN REFACTOR]
    DB[(PostgreSQL<br/>oasus_trading)]
    SYSB[System B<br/>AQ Single Story<br/>NOT YET BUILT]
    SYSC[System C<br/>AQ Set Story<br/>NOT YET BUILT]
    FLINK[aq_flink_system<br/>NEXT GEN<br/>OUT OF SCOPE]

    FILES -->|static mode| SYSA[System A]
    WS -.->|production, deferred| SYSA
    SYSA -->|rows with initial<br/>AQSingleData| SYSB
    SYSA -->|static_runner --to-db| DB
    SYSB --> SYSC
    SYSB -.-> FLINK
    SYSC -.-> FLINK

    style SYSA fill:#bfb,stroke:#333
    style WS stroke-dasharray: 5 5
    style SYSB stroke-dasharray: 5 5
    style SYSC stroke-dasharray: 5 5
    style FLINK stroke-dasharray: 5 5
```

---

## 10. Integration Checklist for New Developers

Setting up a fresh dev environment:

- [ ] Clone `oasus_dev/` repo
- [ ] Python 3.10+ installed
- [ ] `pip install -r requirements.txt` (note: verify numpy version)
- [ ] Verify .npy files exist in `main_crypto/datastatic/`
- [ ] Run `pytest refactor_crypto/tests/test_parallel_parity.py -v` — expect 247 passed
- [ ] Run `python refactor_crypto/tests/harness/refactor_runner.py aeth --rows 3` — expect clean output
- [ ] Run `python refactor_crypto/tests/harness/diff_engine.py aeth` — expect 100% parity
- [ ] Optional: Docker PostgreSQL + migrations + `--to-db` run

---

*Integration doc version: 1.0 — 2026-04-19*
