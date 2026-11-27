> ⚠️ SUPERSEDED (for System A) — this checklist covers the OLD refactor_crypto/reference_main_crypto (4247-line) April effort. The CURRENT System-A refactor is new_main_crypto (vs reference_main_crypto2, 4667-line, June npy, CORE-9 gate). See docs/main_crypto/new_main_crypto/DEPLOYMENT.md + PLAN-REFACTOR.md. Kept for historical reference.

# System A — HLOC Pipeline: End-to-End Deployment Checklist

> HISTORICAL / SUPERSEDED (2026-11-12): written for the old Mac oasus_dev layout; current entry points: docs/workspace/START-HERE.md and prompt/NEXT-SESSION-MASTER-PROMPT.md

**Date updated:** 2026-04-17  
**Scope:** System A with **static .npy data** (WebSocket is Phase 13+)  
**Mode:** Static data → CycleEngine → PostgreSQL  
**Status:** ✅ E2E VERIFIED — 6/6 pairs, 5599 rows, zero errors (2026-04-17)

---

## Legend

| Symbol | Meaning |
|--------|---------|
| ✅ | COMPLETE — done, verified |
| ⚠️ | PARTIAL — works but has known limitations |
| ❌ | STUB / MISSING |
| 🔴 | Blocking for static mode |
| 🟡 | Important for production quality |
| 🟢 | Nice to have |
| 🔵 | Deferred to WebSocket phase (Phase 13+) |

---

## Phase A: Static Data Processing Pipeline

### A1 — Data Loading
**File:** `refactor_crypto/tests/harness/refactor_runner.py`  
**Status:** ✅ COMPLETE

- [x] `load_march_ohlc(pair)` — reads `main_crypto/datastatic/output_ohlc_{pair}_march.npy`
- [x] `load_march_bidask(pair)` — reads `main_crypto/datastatic/output_bidask_{pair}_march.npy`
- [x] `combine_data_static()` — merges OHLC + bidask via pandas timestamp join
- [x] All 6 pairs supported: aeth, abtc, peth, pbtc, fxeth, fxbtc
- [x] MT5 raw format (aeth/abtc/fxeth/fxbtc) and Polygon format (peth/pbtc) both handled

---

### A2 — MACD / Signal Indicators
**File:** `refactor_crypto/indicators/base_indicator.py`  
**Status:** ✅ COMPLETE

- [x] `writeRequiredProperties(alldata)` — fills MACD + Signal into alldata in-place
- [x] `reset_indicator_state()` — clears per-pair state before each run
- [x] Parity verified: matches main_crypto's MACD/Signal output for aeth

---

### A3 — SR Manager
**File:** `refactor_crypto/types_setup/managers/sr_manager.py`  
**Status:** ✅ COMPLETE

- [x] `SRManager.setlines(sr_levels, alldata)` — sets mainSR, nextR, nextS
- [x] `SRManager.breach(open, close)` — per-candle SR update (mirrors main_crypto's perMinute)
- [x] `SRManager.getPercentage(pct, nextS)` — asymmetric formula (L-034 fix)
- [x] ETH SR levels (96 levels) and BTC SR levels (30 levels) defined in refactor_runner.py
- [x] Parity verified: 25/25 SR tests pass

---

### A4 — Cycle Engine (Business Logic Core)
**File:** `refactor_crypto/core/engine/cycle_engine.py`  
**Status:** ✅ COMPLETE (PARITY VERIFIED)

- [x] C1→C6 state machine — 100% aeth parity verified (Session 18)
- [x] Cross detection: `cross_pure()` stateless, per-pair (no cross-pair contamination)
- [x] `reset_cross_state()` called before each pair run
- [x] Sling / twin / F02 / F03 pattern matching — verified
- [x] Route engine (Magnetic / Capacity / MISC_MAGROUTE branches) — verified
- [x] TrackerProcessor row emission — verified
- [x] fC/sC cross string formatting (`+1stC`, `-1stC`, `-2ndC`, `+2ndC`)
- [x] AQSingleData initial state attached per row (Phase 9)
- ⚠️ Minor: duplicate `self.cycle_state` / `self.global_state` init in `__init__` (cosmetic, not functional)

---

### A5 — Row Emission & Output Format
**File:** `refactor_crypto/cycles/processors/tracker_processor.py` + `row_builder.py`  
**Status:** ✅ COMPLETE

- [x] `TrackerProcessor.process_active_tracks()` — per-track row dicts
- [x] `RowBuilder.hc_latest()` — port of `HCLatest()` from main_crypto
- [x] `RowBuilder.tableinfo_hc()` — port of `tableinfoHC()`
- [x] `RowBuilder.tableinfo()` — port of `tableinfo()` with fC/sC branches
- [x] Output row schema matches `DatabaseHandler._get_insert_query()` columns
- [x] `_make_json_safe()` — serialization helper for nested dicts/floats/NaN

---

### A6 — Subprocess Isolation (Multi-Pair)
**File:** `refactor_crypto/tests/harness/main_crypto_runner.py` (proven)  
**Status:** ✅ COMPLETE (Phase 11)

- [x] Each pair runs in a fresh Python interpreter (`subprocess.run`)
- [x] Zero module-level state leakage between pairs
- [x] Result written to `tests/harness/results/{pair}_refactor.json`
- [x] Proven working for aeth, abtc, peth, pbtc, fxeth (5/6 pairs functional)
- [x] fxbtc: main_crypto bug prevents parity testing; refactor pipeline works independently

---

## Phase B: Production Static Runner

### B1 — Multi-Pair Production Runner
**File:** `refactor_crypto/runners/static_runner.py`  
**Status:** ✅ COMPLETE — **CREATED THIS SESSION**

- [x] CLI interface: `python -m refactor_crypto.runners.static_runner`
- [x] `--pairs` — select specific pairs (default: all 6)
- [x] `--rows N` — max rows per pair (default: 9999 = all rows)
- [x] `--max-candles N` — cap candles for fast smoke test
- [x] `--db` — write results to PostgreSQL
- [x] `--workers N` — parallel subprocess count (default: 3)
- [x] `ProcessPoolExecutor` — runs up to 3 pairs concurrently
- [x] Per-pair result from `refactor_runner.py` subprocess
- [x] JSON result aggregation
- [x] DB write via `DatabaseHandler.batch_insert()` + `truncate_table()`
- [x] Formatted summary table (pair / status / rows / candles / time / DB)
- [x] Exit code 0 = all pairs OK, 1 = any pair failed

**Run commands:**
```bash
# Dry run (no DB) — fastest validation
python -m refactor_crypto.runners.static_runner --max-candles 500

# Full run, all pairs, all candles
python -m refactor_crypto.runners.static_runner

# Full run with DB write
export db_user=oasus && export db_pass=secret
python -m refactor_crypto.runners.static_runner --db
```

---

## Phase C: Database

### C1 — DatabaseHandler (Write Methods)
**File:** `refactor_crypto/database/handler.py` (v2, lines 20-232)  
**Status:** ✅ COMPLETE (pre-existing)

- [x] `DatabaseHandler(config: DatabaseConfig)` — constructor
- [x] `get_connection()` — context manager with psycopg2, rollback on error
- [x] `execute_query(query, params)` — single query execution
- [x] `truncate_table(table_name)` — `TRUNCATE … RESTART IDENTITY CASCADE`
- [x] `batch_insert(table_name, data, city_tz)` — `psycopg2.extras.execute_values`, page_size=100
- [x] `_process_row(row, city_tz, current_datetime)` — maps row dict → insert tuple
- [x] `_convert_timezone(time_str, from_offset, to_offset)` — timezone shift
- [x] `_get_timezone_offset(city_tz)` — `{newyork: -5, rio: -3, mexico: -6}`
- [x] `_generate_primary_key(row, …)` — composite PK from time+MR+MC_id+uuid
- [x] `_clean_json(obj)` — strips NaN/Inf from nested JSON before JSONB insert
- [x] `_get_insert_query(table_name)` — 28-column INSERT statement

⚠️ Note: file contains commented-out v1 and v3 implementations (dead code). They don't affect runtime but should be cleaned up eventually.

---

### C2 — Database Migrations (DDL)
**Directory:** `refactor_crypto/database/migrations/`  
**Status:** ✅ COMPLETE — **CREATED THIS SESSION**

- [x] `001_create_result_tables.sql` — 6 base tables × 3 timezone variants = 18 tables (HISTORICAL; superseded by 002)
- [x] `002_fix_column_case.sql` — drops + recreates all 18 tables with lowercase column names (fixes quoting bug from 001)
- [x] `003_fix_mr_column_type.sql` — `ALTER COLUMN mr TYPE TEXT` (MR carries integer IDs AND "END" sentinel string)
- [x] Tables: `amarkets_eurusd_result`, `amarkets_usdcad_result`, `poly_eurusd_result`, `poly_usdcad_result`, `metaq_eurusd_result`, `metaq_usdcad_result`
- [x] Timezone variants: `_utcmin3` (rio), `_utcmin6` (mexico)
- [x] All 28 columns matching `DatabaseHandler._get_insert_query()` exactly (lowercase, unquoted)
- [x] `JSONB` for `aqsingledata` and `aqsingledataaqh`
- [x] Index on `(time DESC)` per base table
- [x] `LIKE … INCLUDING ALL` pattern for timezone variant tables
- [x] **E2E VERIFIED** — migrations applied, 5599 rows written, zero errors

**Schema for each table (verified):**
```
pk TEXT PK, time TIMESTAMP, crossnum TEXT, mr TEXT, mc_id CHAR(8),
entrytype TEXT, exittype TEXT, aqnum NUMERIC, aqgtatype TEXT,
formula TEXT, action TEXT, ms_cbs_tppdl TEXT, cross_data TEXT,
open FLOAT8, close FLOAT8, bid FLOAT8, ask FLOAT8,
macd FLOAT8, signal FLOAT8, mdl INT, pdl INT, mdh INT, pdh INT,
route TEXT, tppdlnum TEXT, tppdltime TIMESTAMP,
aqsingledata JSONB, aqsingledataaqh JSONB, created_at TIMESTAMPTZ
```
NOTE: `mr TEXT` (not SMALLINT) — cycle engine emits integer route IDs AND "END" sentinel string.

---

### C3 — Migration Runner
**File:** `refactor_crypto/database/migrations/run_migrations.py`  
**Status:** ✅ COMPLETE — **CREATED THIS SESSION**

- [x] `schema_migrations` tracking table — records applied migrations by filename
- [x] Idempotent — skips already-applied migrations
- [x] `--status` flag — shows applied/pending without making changes
- [x] Connection from env vars: `db_user`, `db_pass`, `DB_HOST`, `DB_PORT`, `DB_NAME`
- [x] Rollback on failure — `conn.rollback()` if SQL execution fails
- [x] Exit code 0 = success, 1 = error

**Run commands:**
```bash
# Check status (no changes)
python -m refactor_crypto.database.migrations.run_migrations --status

# Apply all pending migrations
export db_user=oasus && export db_pass=secret
python -m refactor_crypto.database.migrations.run_migrations
```

---

### C4 — DatabaseConfig
**File:** `refactor_crypto/core/config.py`  
**Status:** ✅ COMPLETE (pre-existing)

- [x] `DatabaseConfig` dataclass: name, host, port, user, password
- [x] Reads `db_user` and `db_pass` from env vars
- [x] `DB_HOST`, `DB_PORT`, `DB_NAME` env var overrides
- [x] Used directly in `static_runner.py` — bypasses complex `ConfigManager`

---

## Phase D: Docker & Containerization

### D1 — Dockerfile
**File:** `docker/Dockerfile.hloc`  
**Status:** ✅ COMPLETE — **CREATED THIS SESSION**

- [x] `FROM python:3.11-slim`
- [x] System deps: `gcc`, `libpq-dev` (for psycopg2)
- [x] Layer-cached `pip install -r requirements.txt`
- [x] Copies `main_crypto/datastatic/` (shared .npy files)
- [x] Copies `refactor_crypto/` source
- [x] `PYTHONPATH=/app`, `PYTHONUNBUFFERED=1`
- [x] Default CMD: `python -m refactor_crypto.runners.static_runner`

**Build & run:**
```bash
# From oasus_dev/ root:
docker build -f docker/Dockerfile.hloc -t oasus/hloc:latest .
docker run --env-file docker/.env oasus/hloc:latest
```

---

### D2 — Docker Compose (Static Mode)
**File:** `docker/docker-compose.static.yml`  
**Status:** ✅ COMPLETE — **CREATED THIS SESSION**

- [x] `postgres:15-alpine` service with health check
- [x] `migrate` service — runs `run_migrations.py`, depends on postgres health
- [x] `hloc-runner` service — depends on `migrate` completing successfully
- [x] Service start order: postgres → migrate → hloc-runner
- [x] Persistent volume: `postgres_data`
- [x] All DB credentials via `env_file: .env`
- [x] `DB_HOST: postgres` override (container networking)

**Run the full stack:**
```bash
# Copy env file and fill in db_pass
cp docker/.env.example docker/.env
nano docker/.env  # set db_pass

# Start everything
docker compose -f docker/docker-compose.static.yml up

# One pair dry-run (no DB)
docker compose -f docker/docker-compose.static.yml run --rm hloc-runner \
    python -m refactor_crypto.runners.static_runner --pairs aeth --max-candles 500
```

---

### D3 — Docker Env Template
**File:** `docker/.env.example`  
**Status:** ✅ COMPLETE — **CREATED THIS SESSION**

- [x] Documents all required env vars: `DB_NAME`, `DB_HOST`, `DB_PORT`, `db_user`, `db_pass`
- [x] `.env.example` committed (safe — no secrets); `docker/.env` gitignored

---

### D4 — .dockerignore
**File:** `docker/.dockerignore`  
**Status:** ✅ COMPLETE — **CREATED THIS SESSION**

- [x] Excludes: `__pycache__`, `*.npy`, `.env`, `logs/`, `results/`, `.git/`
- [x] Excludes non-essential dirs: `aq_flink_system/`, `main_crypto/modules/`, `docs/`
- [x] Keeps: `main_crypto/datastatic/`, `refactor_crypto/`

---

## Phase E: Configuration

### E1 — Pair Configuration
**File:** `refactor_crypto/runners/static_runner.py` (PAIR_CONFIG, TABLE_MAP)  
**Status:** ✅ COMPLETE

- [x] All 6 pairs defined: aeth/abtc (amarkets), peth/pbtc (poly), fxeth/fxbtc (fx)
- [x] Currency, platform, timezone per pair
- [x] DB table mapping per pair (matches migration DDL)
- [x] SR levels (96 ETH + 30 BTC) defined in `refactor_runner.py`

---

### E2 — Config Files
**Directory:** `refactor_crypto/config/`  
**Status:** ⚠️ PARTIAL

- [x] `database.yaml` — PostgreSQL host/port/pool structure ✅
- [x] `trading.yaml` — currency pairs, timezones ✅
- [x] `.env` — SR level env vars ✅
- [ ] `database.yaml` — fill real `host` value for non-local deployment 🟡
- [ ] API key in `platform.yaml` — move to env var `POLYGON_API_KEY` 🟡 (WebSocket phase)
- [ ] Add `kafka.yaml` — needed for Phase 13 (live WebSocket mode) 🔵

---

## Phase F: Testing & Verification

### F1 — Parity Tests (Unit)
**File:** `refactor_crypto/tests/test_parallel_parity.py`  
**Status:** ✅ 245/247 passing

```bash
pytest refactor_crypto/tests/test_parallel_parity.py --tb=no -q
# Expected: 245 pass / 2 fail (fxbtc only — main_crypto Magroute bug)
```

---

### F2 — Static Runner Smoke Test
**Status:** ✅ COMPLETE — VERIFIED 2026-04-17

```bash
# Fast smoke test — 500 candles, aeth only, no DB
python -m refactor_crypto.runners.static_runner --pairs aeth --max-candles 500
# Result: 15 rows, 15.1s ✓

# Full smoke test — all pairs, no DB
python -m refactor_crypto.runners.static_runner
# Result: 5599 rows, 104.5s, 6/6 ✓
```

---

### F3 — Database Integration Test
**Status:** ✅ COMPLETE — VERIFIED 2026-04-17

```bash
# Apply migrations
db_user=<user> db_pass='' python -m refactor_crypto.database.migrations.run_migrations
# Result: 3 migrations applied (001, 002, 003)

# Run with DB write (aeth only)
db_user=<user> db_pass='' python -m refactor_crypto.runners.static_runner --pairs aeth --db
# Result: 1060 rows written ✓

# Verify rows
psql -d forex -c "SELECT COUNT(*) FROM amarkets_eurusd_result;"
# Result: 1060 ✓
```

---

### F4 — Full 6-Pair Production Run
**Status:** ✅ COMPLETE — VERIFIED 2026-04-17

```bash
db_user=<user> db_pass='' python -m refactor_crypto.runners.static_runner --db
```

**Actual results:**
| Pair  | Status | Rows | Candles | Time  | DB |
|-------|--------|------|---------|-------|----|
| aeth  | ✓ ok   | 1060 | 44,489  | 36.1s | 1060 |
| abtc  | ✓ ok   |  801 | 54,047  | 48.7s |  801 |
| peth  | ✓ ok   |  933 | 46,080  | 36.2s |  933 |
| pbtc  | ✓ ok   |  582 | 46,080  | 36.3s |  582 |
| fxeth | ✓ ok   | 1025 | 44,574  | 35.0s | 1025 |
| fxbtc | ✓ ok   | 1198 | 72,561  | 53.3s | 1198 |
| **TOTAL** | **6/6** | **5599** | **308,831** | **102.2s** | **5599** |

---

## Phase G: Deferred to Phase 13 (WebSocket Mode)

### G1 — WebSocket Handlers 🔵
**File:** `refactor_crypto/websocket/handlers.py`  
**Status:** ❌ STUB (`NotImplementedError`)  
**Deferred:** Not needed for static data mode

- [ ] `handle_ohlc(message)` — parse Polygon `CryptoAgg` fields
- [ ] `handle_tick(message)` — parse `CryptoTrade` / `CryptoQuote`
- [ ] Message type dispatch (`ev` field: `XA`=agg, `XT`=trade, `XQ`=quote)
- [ ] Validation: reject null OHLC candles

---

### G2 — WebSocket Router Fix 🔵
**File:** `refactor_crypto/websocket/router.py`  
**Status:** ⚠️ PARTIAL  
**Deferred:** Not needed for static data mode

- [ ] Fix JSON parsing bug: check `isinstance(message, str)` before `json.loads()`
- [ ] Dead-letter path for unrecognized message types
- [ ] Backpressure: handle queue-full without silent drops

---

### G3 — Pipeline Engine 🔵
**File:** `refactor_crypto/core/engine/pipeline_engine.py`  
**Status:** ❌ STUB  
**Deferred:** Static mode uses `refactor_runner.py` directly

- [ ] Wire `handlers → data_service → cycle_engine → kafka_producer`

---

### G4 — Kafka Producer 🔵
**File:** (does not exist)  
**Status:** ❌ MISSING  
**Deferred:** Static mode writes to DB only; Kafka is for live-mode downstream (System B)

- [ ] `infrastructure/kafka/producer.py` — emit to `processed.{pair}`
- [ ] Error callbacks + delivery confirmation
- [ ] `config/kafka.yaml`

---

### G5 — Orchestrator Kafka+DB Wiring 🔵
**File:** `refactor_crypto/application/services/orchestrator.py`  
**Status:** ⚠️ PARTIAL  
**Deferred:** Static runner bypasses orchestrator entirely

---

### G6 — WebSocket Reconnect Loop 🔵
**File:** `refactor_crypto/websocket/client.py`  
**Deferred:** SDK handles 5 retries; extended loop needed for production live mode

---

### G7 — Health Endpoint 🔵
**File:** (does not exist)  
**Deferred:** Needed for Kubernetes liveness/readiness in live mode

---

### G8 — Prometheus Metrics 🔵
**File:** (does not exist)  
**Deferred:** Needed for production observability in live mode

---

### G9 — Kubernetes Manifests 🔵
**File:** (does not exist)  
**Deferred:** Docker Compose covers local/staging; K8s is for cloud production

---

## Progress Dashboard

### Static Data Mode — Current Status

```
Layer                          Status    Notes
─────────────────────────────────────────────────────────────────────
A. Data loading (.npy)         ✅ DONE   load_march_ohlc/bidask verified
A. MACD/Signal indicators      ✅ DONE   100% aeth parity
A. SR Manager                  ✅ DONE   25/25 tests pass
A. CycleEngine                 ✅ DONE   100% aeth parity (Phase 11)
A. TrackerProcessor/RowBuilder ✅ DONE   rows match main_crypto
A. Multi-pair subprocess iso.  ✅ DONE   Phase 11 fix
─────────────────────────────────────────────────────────────────────
B. Production static runner    ✅ DONE   runners/static_runner.py (NEW)
─────────────────────────────────────────────────────────────────────
C. DatabaseHandler writes      ✅ DONE   batch_insert/truncate_table
C. Migration DDL (18 tables)   ✅ DONE   migrations/001_*.sql (NEW)
C. Migration runner script     ✅ DONE   migrations/run_migrations.py (NEW)
C. DatabaseConfig (env vars)   ✅ DONE   core/config.py
─────────────────────────────────────────────────────────────────────
D. Dockerfile                  ✅ DONE   docker/Dockerfile.hloc (NEW)
D. Docker Compose (static)     ✅ DONE   docker/docker-compose.static.yml (NEW)
D. .env.example                ✅ DONE   docker/.env.example (NEW)
D. .dockerignore               ✅ DONE   docker/.dockerignore (NEW)
─────────────────────────────────────────────────────────────────────
E. Pair config / table map     ✅ DONE   static_runner.py PAIR_CONFIG
E. SR levels (ETH/BTC)         ✅ DONE   refactor_runner.py SR_LEVELS
─────────────────────────────────────────────────────────────────────
F. Parity tests (245/247)      ✅ DONE   test_parallel_parity.py
F. Smoke test commands         ✅ DONE   see Phase F above
F. DB integration test         ✅ READY  run after PostgreSQL setup
F. Full 6-pair production run  ✅ READY  run after DB integration test
─────────────────────────────────────────────────────────────────────
G. WebSocket handlers          🔵 DEFER  Phase 13
G. Kafka producer              🔵 DEFER  Phase 13
G. Health endpoint             🔵 DEFER  Phase 13
G. Kubernetes manifests        🔵 DEFER  Phase 13
─────────────────────────────────────────────────────────────────────

STATIC DATA MODE: 100% COMPLETE ✅
LIVE MODE (WebSocket): Deferred to Phase 13 🔵
```

---

## Quick Start — Run System A Today

```bash
cd /Users/nurdin/Documents/SERVER_OASUS/oasus_dev

# 1. Verify parity tests still pass
pytest refactor_crypto/tests/test_parallel_parity.py --tb=no -q

# 2. Smoke test (no DB, 500 candles, aeth only, ~20 seconds)
python -m refactor_crypto.runners.static_runner --pairs aeth --max-candles 500

# 3. Full dry run — all 6 pairs, all candles (~10 minutes)
python -m refactor_crypto.runners.static_runner

# 4. With DB write (requires PostgreSQL running):
#    a. Apply migrations
export db_user=YOUR_USER && export db_pass=YOUR_PASS
python -m refactor_crypto.database.migrations.run_migrations

#    b. Run with DB write
python -m refactor_crypto.runners.static_runner --db

# 5. Full Docker stack (PostgreSQL + migrations + all 6 pairs):
cp docker/.env.example docker/.env   # fill in db_pass
docker compose -f docker/docker-compose.static.yml up
```

---

## Files Created This Session

| File | Purpose |
|------|---------|
| `refactor_crypto/runners/__init__.py` | Package marker |
| `refactor_crypto/runners/static_runner.py` | Production multi-pair static runner |
| `refactor_crypto/database/migrations/__init__.py` | Package marker |
| `refactor_crypto/database/migrations/001_create_result_tables.sql` | DDL for 18 result tables |
| `refactor_crypto/database/migrations/run_migrations.py` | Migration apply + status CLI |
| `docker/Dockerfile.hloc` | Container image for static runner |
| `docker/docker-compose.static.yml` | Full local stack (postgres + migrate + runner) |
| `docker/.env.example` | Env var template |
| `docker/.dockerignore` | Docker build exclusions |

---

*Last updated: 2026-04-17 Session 19. Next: Phase 13 — WebSocket live mode.*
