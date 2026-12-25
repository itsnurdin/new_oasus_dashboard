# P3 live design: per-minute A -> B -> C worker + realtime /set-story

Status: DESIGN, revision 2 (2026-12-14, ET): revised after three adversarial reviews (engine, DB, ops). Section 11 logs
every finding, upheld or rejected. Nothing in this file has been built, applied or deployed. Every VM write listed in
section 9 needs the operator's fresh go for THAT write (R16).
Owner: hub `new_main_crypto/docs/workspace/` (program: `PROGRAM-GOLD-PROD-LIVE.md`, decisions: `../Progress/07-DECISIONS-LOG.md`).
Paths are relative to the workspace root (`new_main_crypto/...`, `new_main_aqsingle/...`, `new_main_aqset_story-/...`,
`new_main_dashboard/...`, `new_oasus_dashboard/...`). VM folders are written as named placeholders:
`VM_DEPLOY` = the `oasus-v2/deploy` folder of the admin user, `VM_LIVE` = a new sibling folder `live/` next to the
`oasus-v2` checkout (own compose project `oasus-live`, 2.1), `VM_CRYPTO_LIVE` = the crypto_live checkout (bind-mounted at
`/app` in the `crypto_live` container).
Claims marked UNVERIFIED were not checked by the author. Section 10 lists them all.

Repo HEADs read for this design: A `3368579`, B `5b685b4`, C `feaeb1c`, D (new_main_dashboard) `e03b811`, web/api `7f54cb5`.

---

## 1. Goal, scope, decision D-43, non-goals

### 1.1 Goal
From the next trading day after go-live, https://oasus-infra.duckdns.org:3000/set-story shows Set Story rows of the current
trading day within about one minute of each closed M1 bar. The rows come from System A -> B -> C. They are
written to the versioned `oasus.sst_row` ledger and served by the existing API v1 view `oasus_v1.sst`. Rows of a
trading day that is not closed yet are marked `LIVE · provisional`. History (TD <= 2026-11-30, release v1 = run 2) does not
change by one byte.

### 1.2 Scope (P3)
- One worker container `oasus-live` (section 2) that runs the stateless replay cycle every minute (section 3) for the six
  charts. It runs 4 charts while fx is down (INC-004) and picks up fxeth / fxbtc on its own when the fx bridge answers.
- Guarded migration `P3_031` (section 5): live ledger runs, row withdraw, candle table, cycle heartbeat, the serving
  switch, and the union v1 view.
- Same change set: `P1_012` and `P3_030` rollback files refuse while `P3_031` is applied (5.9).
- Ops script: LOGIN + secret for `oasus_live_writer` (section 5.7).
- Web/API: a 30 s poll of the live day, the live trading day in the day list, the `LIVE · provisional` badge and data age,
  and one new read-only v2 endpoint, contract first (section 7).
- Tests and gates (section 8), runbook (section 9).

### 1.3 Decision D-43 (to be added to `../Progress/07-DECISIONS-LOG.md` verbatim)
> D-43 | 2026-12-13 | GO for P3 now, and realtime live Set Story rows visible at /set-story now. This overrides the
> sequencing of PROGRAM-GOLD-PROD-LIVE.md, which puts the 'web live page' at P5 after >= 14 trading days of shadow
> (PGP:18, :20, :107-108), and the 'cutover only after shadow' of D-30 / D-31.
> Live rows are served next to the batch history only for trading days that no batch release covers (TD > 2026-11-30).
> Every row of a trading day that is not final shows as provisional (D-32). The legacy crypto_live keeps running and is
> not touched (D-39). P4 (shadow parity vs a batch recompute) still runs and still gates P5. P5 is now only: legacy
> writer off and a rehearsed rollback.
> Live uses the causal SR window (D-41) and no hardcodes (D-36). On SR edge the chart is held (D-33), and on a B row error
> the chart is held (D-34); both alert. Times are ET with IANA DST (D-28). Runtime is Python 3.13 (D-38) with mt5linux
> 0.1.9 installed without its pinned dependencies IF gate G-PY passes; otherwise the feed runs as a separate Python 3.9
> service (section 2.4 fallback). Withdrawn live rows are not served in v1 (no contract field) but stay readable for
> `oasus_ro` in `oasus_v1.sst_live_withdrawn` (nothing hidden). A trading day is final only with feed coverage proof or,
> after a hard deadline, with an explicit `incomplete` coverage record and an ALERT (4.5).
> [Operator answers to O-2 / O-3 / O-11 (section 10) are appended here before 9.10.]
> Operator: 'GO for P3 now ... realtime live rows visible at /set-story now'.

Consequence for the program doc: PGP:107 ("until P5 the live workers write only kind=live runs that no API reads") no
longer holds after the serving switch is on (section 5.5). The rollback is the serving switch, which takes effect in
seconds (section 9). PGP needs a follow-up edit. It is stale anyway (P1/P2/P3_030 rows, see the critic report).

### 1.4 Non-goals
- No P4 shadow report or batch recompute job yet. P3 stores everything P4 needs: candles, per-cycle input hash, runs and
  revisions.
- No change to the legacy `crypto_live` container, its env file, its `*_result` tables or `public.sst`.
- No live Pipeline Data rows (`oasus.pipeline_row`): A/B rows of the live cycle are not written. One reason is that A's
  `MC_id` is random (section 4.6).
- No hardcodes in live (D-36): the hardcode CSVs are not even in the image.
- No v1 contract change: the v1 JSON for existing days stays byte-identical.
- No regen of history with causal SR (D-41). The page shows month_end history up to TD 11-30 and causal live rows from the
  first live TD. TD 12-01 .. the TD before go-live stay empty (a batch load of these days is a separate decision).

---

## 2. Architecture

### 2.1 One container `oasus-live`, in its own compose project
- Compose file `new_main_crypto/deploy/live/compose.live.yaml`, deployed to `VM_LIVE/compose.yaml`, project **`oasus-live`**
  (ops review O1). It is NOT an overlay of the `oasus-v2` project:
  - `deploy.sh` runs `docker compose -p oasus-v2 ... up -d --remove-orphans` with `COMPOSE_FILE` from `VM_DEPLOY/.env`
    (`new_oasus_dashboard/deploy/scripts/deploy.sh:62,155`). A worker in `oasus-v2` that is not in `COMPOSE_FILE` is
    removed as an orphan by the next web/api deploy. If it were added to `COMPOSE_FILE`, `rollback.sh <tag>` would
    `git checkout --detach` an older tag without the file (`deploy.sh:140`) and fail, and `rollback.sh --stop` would
    also stop the worker (`rollback.sh:19-20`).
  - Own project: start / stop / rollback of the worker are independent of `deploy.sh` / `rollback.sh`, and the reverse.
- Same hardening as `compose.api.yaml` (read-only root, cap_drop ALL, no-new-privileges, json-file logs 10m x 5,
  `compose.api.yaml:54-58`).
- Started as: `docker compose -p oasus-live --project-directory VM_LIVE -f VM_LIVE/compose.yaml --env-file VM_LIVE/live.vars up -d`.
  `live.vars` holds only non-secret values (`OASUS_LIVE_TAG`, `OASUS_LIVE_ENV_FILE`); no `.env` file is edited (ops O8).

```yaml
name: oasus-live
services:
  live:
    image: oasus-live:${OASUS_LIVE_TAG:?set OASUS_LIVE_TAG}
    restart: unless-stopped
    user: "1000:1000"                 # = the admin uid that owns VM_LIVE/secrets (checked by 9.6 / 9.8; ops O4)
    env_file:
      - ${OASUS_LIVE_ENV_FILE:?env file of the feed keys (operator choice O-3; never read by Claude)}
    environment:                      # explicit values win over env_file (and env_file wins over image ENV)
      PYTHONPATH: /opt/oasus/a:/opt/oasus/c:/opt/oasus/d
      OASUS_ROOT: /opt/oasus/a
      OASUS_B_PATH: /opt/oasus/b
      PATH: /usr/local/bin:/usr/bin:/bin
      TZ: UTC
      OASUS_LIVE_DB_HOST: postgres_container
      OASUS_LIVE_DB_PORT: "5432"
      OASUS_LIVE_DB_NAME: forex
      OASUS_LIVE_DB_USER: oasus_live_writer
      OASUS_LIVE_DB_PASSWORD_FILE: /run/secrets/oasus_live_writer_password
      OASUS_LIVE_LEAD_TD: "3"
      OASUS_LIVE_REREAD_MIN: "15"
      OASUS_LIVE_FINAL_GRACE_MIN: "20"   # >= REREAD_MIN + 5 (engine review E3)
      OASUS_LIVE_FINAL_DEADLINE_MIN: "360"
      OASUS_LOG_LEVEL: INFO
    secrets: [oasus_live_writer_password]
    read_only: true
    tmpfs:
      - /work:size=256m,mode=0700,uid=1000,gid=1000   # per-cycle A / B / C CSVs + heartbeat file (ops O4)
      - /tmp:size=32m,mode=1777
    mem_limit: 1g
    memswap_limit: 1g
    cpus: 1.0
    pids_limit: 128
    oom_score_adj: 700                # killed before crypto_live / api (no swap on the VM)
    stop_grace_period: 30s
    security_opt: [no-new-privileges:true]
    cap_drop: [ALL]
    networks: [db]
    logging:
      driver: json-file
      options: {max-size: "10m", max-file: "5"}
    healthcheck:
      test: ["CMD", "python", "-m", "oasus_live.health"]
      interval: 60s
      timeout: 10s
      retries: 3
      start_period: 300s              # first cycle backfills ~4 TD of candles
networks:
  db:
    external: true
    name: postgresdb_postgres
secrets:
  oasus_live_writer_password:
    file: ./secrets/oasus_live_writer_password   # VM_LIVE/secrets: dir 0700, file 0400, owner admin (uid 1000)
```

- Runtime uid: non-swarm compose file secrets are plain bind mounts that keep the host owner and mode (compose ignores
  `uid/gid/mode` there; compose docs, not tested here). The container therefore runs as the uid that owns the secret
  file (admin, 1000; ops review read `VM_DEPLOY/secrets` as `admin:admin 600`), and the tmpfs `/work` is created for
  that uid. The image's files under `/opt/oasus` are world-readable (0755 / 0644), so no image uid has to match. This
  avoids a sudo chown. Check 9.8 opens the secret and writes `/work` as the runtime user.
- Network: only `db` (the external `postgresdb_postgres`, as the api uses). There is no host network and no published port.
  Outbound egress (Polygon HTTPS, MT5 bridges TCP to the oasusserver2 / oasusserver3 bridges): `postgresdb_postgres` is
  `internal=false`, bridge 172.18.0.0/16, so NAT egress through the VM's public IP is possible (ops review, read-only
  `docker network inspect`). Firewall allow-lists on the MT5 hosts are UNVERIFIED; smoke 9.3 checks the real round trip.
- DB connection: `postgres_container:5432` as role `oasus_live_writer`. It never uses `myuser` (see 2.5).
- After every `deploy.sh` run (9.9) and every `rollback.sh` run, a check asserts `oasus-live-live-1` is still running.

### 2.2 Where the worker code lives
- Repo A (`new_main_crypto`). It already hosts the A->B runner (`pipeline/sept_runners/gen_full_columns_csv.py`) and
  imports B through `OASUS_B_PATH`.
- New top-level package `new_main_crypto/oasus_live/`, added to `[tool.setuptools.packages.find] include` in
  `new_main_crypto/pyproject.toml:47-49`.

| Module | Job |
|---|---|
| `oasus_live/config.py` | env allowlist (2.5), password file, constants (charts, symbols, LEAD_TD, FINAL_GRACE) |
| `oasus_live/clock.py` | closed-minute cut, open trading days, anchor; only `new_main_crypto/domain/clock/et.py` + `broker.py` |
| `oasus_live/feeds/polygon_feed.py` | Polygon REST minute aggs for peth / pbtc |
| `oasus_live/feeds/mt5_feed.py` | mt5linux `copy_rates_from_pos` for aeth / abtc / fxeth / fxbtc, broker label -> UTC, bridge client contract (2.4.1) |
| `oasus_live/store/candles.py` | upsert + window read of `oasus.candle_m1` (fresh dicts per read, 3.2) |
| `oasus_live/cycle/run_a.py` | A per chart: SR edge truncation (D-33), causal SR, aq=True, A watermark, CsvRowSink |
| `oasus_live/cycle/run_b.py` | B per chart via `gen_full_columns_csv.run(pair, out_dir, hc_file=None, src=...)`, D-34 truncation |
| `oasus_live/cycle/run_c.py` | C via `SetEngine(hardcodes=()).run(b_dir)`, header-only CSV for a chart with no rows |
| `oasus_live/ledger/mapping.py` | C row -> typed `oasus.sst_row` record (v1 columns, structured columns, event_key, v1_id) |
| `oasus_live/ledger/plan.py` | pure diff: desired rows vs stored rows -> insert / revise / withdraw / finalize / close; the ledger transitions (open / finalize / close) are evaluated from `cut` every cycle (4.3) |
| `oasus_live/ledger/pg.py` | applies one plan in one transaction (psycopg 3), writes the `oasus.live_cycle` row |
| `oasus_live/health.py` | container healthcheck (heartbeat file age + last cycle state) |
| `oasus_live/__main__.py` | the minute loop |
| `oasus_live/__init__.py` | imports `config` first, so the env scrub also runs for `health` and `smoke` (ops O2) |
| `oasus_live/smoke.py` | read-only feed / G-PY / egress / secret / tmpfs smokes (9.3) |

### 2.3 Image: A, B, C, D bundled at pinned commits
- Build context: `new_main_crypto/deploy/live/`, with `Dockerfile.live` and `build-context.sh`. The script writes four
  `git archive` tarballs of the pinned commits:
  - A `new_main_crypto`
  - B `new_main_aqsingle`
  - C `new_main_aqset_story-`
  - D: only `backend/migrations/oasus/oasus_db/` of `new_main_dashboard`
- Excludes, in each repo's `.gitattributes export-ignore` or as a tar filter: `data_source/`, `**/gsheet_packages_mvp/`,
  `*hardcode*.csv`, `docs/`, `tests/`. The image therefore physically holds no hardcode file (D-36, test in 8.1).
- The commits are recorded in the image label `org.oasus.commits` and written to
  `load_run.engine_a_commit / engine_b_commit / engine_c_commit`. The D commit is stored in `importer_version`
  (`oasus-live/<tag>+d<commit>`).
- Base: `python:3.13-slim` (pinned by digest). Layout: `/opt/oasus/{a,b,c,d}`.
  - `OASUS_ROOT=/opt/oasus/a`, `OASUS_B_PATH=/opt/oasus/b`, `PYTHONPATH=/opt/oasus/a:/opt/oasus/c:/opt/oasus/d`.
  - B's own import path comes from `pipeline/_paths.py:37` (`OASUS_B_PATH`).
  - Default image user 10001; compose runs it as the secret owner's uid (2.1). Files under `/opt/oasus` are 0755 / 0644.
- Runtime pins, one lock file `new_main_crypto/deploy/live/requirements-live-py313.lock` with hashes:
  - From A (`new_main_crypto/pyproject.toml:16-21`): numpy, pytz, tzdata.
  - From B (`new_main_aqsingle/pyproject.toml:15-18`): pydantic 2, python-dateutil.
  - C (`new_main_aqset_story-/pyproject.toml:14`) and `oasus_db` (stdlib only) need nothing more.
  - For the live path: `psycopg[binary]` 3.x, `polygon-api-client`, `rpyc==5.0.1` (with plumbum), and `mt5linux==0.1.9`
    installed with `--no-deps` (2.4).

### 2.4 Python version decision: 3.13 (D-38), mt5linux installed without its pins
Evidence, from this session, local scratch venv, Python 3.13.3:
- The `mt5linux-0.1.9` wheel is pure Python (two files). But its METADATA pins `numpy==1.21.4`, `cffi==1.15.0`,
  `cryptography==35.0.0`, `rpyc==5.0.1`, plumbum 1.7.0, twine and others. A plain `pip install mt5linux==0.1.9` therefore
  cannot resolve on 3.13 (numpy 1.21 / cffi 1.15 have no 3.13 wheels).
- `pip install --no-deps mt5linux==0.1.9` + `rpyc==5.0.1` + numpy 2.x was tested. `import mt5linux, rpyc` works on 3.13.3
  (rpyc 5.0.1, plumbum 2.0.2).
- The client code only does the following:
  - `rpyc.classic.connect(host, port)`
  - `conn.execute('import MetaTrader5 as mt5')`
  - `rpyc.utils.classic.obtain(conn.eval('mt5.copy_rates_from_pos(...)'))`
  So the wire protocol is rpyc 5.0.1, the same version crypto_live's proven stack uses (python:3.9-slim + mt5linux 0.1.9).
- UNVERIFIED:
  - a real round trip to the bridges from 3.13;
  - whether `obtain` unpickles the remote numpy structured array into numpy 2.x (it should; numpy 2 keeps the
    `numpy.core` pickle alias).
  Gate G-PY (9.3) is a read-only `copy_rates_from_pos(sym, M1, 1, 5)` against the amarkets bridge from inside the built
  image. It is the FIRST VM step after the image build, before any DB write (ops O9). It also checks the dtype and field
  names of the `obtain`ed array (`time, open, high, low, close, tick_volume, spread, real_volume`), and, once fx is back,
  one fx round trip.
- A's `MT5OHLCProvider` (`new_main_crypto/infrastructure/data_sources/mt5_ohlc.py:92-94`) calls the Windows `MetaTrader5`
  module as a constructor. That only works for mt5linux. So `oasus_live/feeds/mt5_feed.py` imports
  `mt5linux.MetaTrader5` itself, like `pipeline/month_data/fetch_mt5_month.py:76-80` does. It reuses A's
  `BROKER_CLOCKS[platform].label_to_utc_ms` (`mt5_ohlc.py:111-123`) for the label -> UTC step.
- Fallback if G-PY fails (decided now, so it is no blocker; D-43 is worded conditionally):
  - Split the feed into a second service `live-feed` in the same `oasus-live` project, on `python:3.9-slim` + `mt5linux==0.1.9`
    (the exact crypto_live stack). It only writes `oasus.candle_m1`.
  - The 3.13 engine then reads candles from the DB only.
  - The DB candle table (3.2) makes this split free: the engine's input does not change.

### 2.4.1 MT5 bridge client contract (ops review O5)
The bridges are rpyc-classic Python processes shared with crypto_live; the `MetaTrader5` module state in a bridge is
process-global. crypto_live builds `MetaTrader5(...)` + `initialize()` on every call and never calls `shutdown()` (ops
review, read-only, VM `VM_CRYPTO_LIVE/main2.py:316-320, 383-387`; not re-read by the editor). A's own clients call
`initialize()` too (`pipeline/month_data/fetch_mt5_month.py:76-78`, `infrastructure/data_sources/mt5_ohlc.py:95-100`).
`oasus_live/feeds/mt5_feed.py` therefore follows these rules:
- One persistent rpyc connection per bridge, opened with `config={'sync_request_timeout': 8}` (rpyc's default is 30 s,
  so an 8 s future timeout alone would leave a blocked call behind). On any error the connection is closed and reopened
  on the next attempt.
- Never call `mt5.shutdown()` (it would cut crypto_live off the shared terminal).
- `initialize()` at most once per connection, and only when `terminal_info()` returns `None` on amarkets.
- fx: probe with `terminal_info()` / `last_error()` only; no `initialize()` while the terminal is not connected
  (INC-004: each initialize on a broken terminal can start another hung terminal instance on oasusserver2).
- At most one in-flight fetch per chart: if the previous fetch thread of a chart is still alive, the chart is skipped for
  this cycle (state `stale`), so threads and connections cannot pile up against `pids_limit` or the bridge.
- Circuit breaker per bridge: after 3 failed cycles the bridge is tried every 5 min (then 10, capped at 15 min) until it
  answers, so fx is picked up automatically without probing every minute.
- Unit tests with fake bridges (8.1). Smoke 9.3 and acceptance 8.5 also check that crypto_live's amarkets freshness
  (its own `*_result` row age, read-only SELECT) is unchanged while the worker runs.

### 2.5 Secrets and env (operator choice: crypto_live env file via compose `env_file`)
- What `env_file` really does (ops review O2): compose copies every key of the file into the container config. It stays
  visible to anyone in the docker group via `docker inspect` / `docker exec env`, it stays in `/proc/1/environ` whatever
  Python does, and every `docker exec` (the healthcheck too) starts with the full env again. The crypto_live file holds
  the `myuser` credentials, and `myuser` is a superuser (`pg_roles.rolsuper = t`, ops review). So with the operator's
  current choice, an outward-facing container (Polygon + two public MT5 IPs) carries a DB superuser credential that can
  reach `postgres_container:5432`.
- Option A (operator's choice, binding until changed): `OASUS_LIVE_ENV_FILE` = the crypto_live env file. D-43 then records
  verbatim that the superuser password is exposed through `docker inspect` of `oasus-live`.
- Option B (recommended, operator question O-3): the operator runs, on the VM, a one-line filter that copies only
  `API_KEY_NEW|mt5_fx_host|mt5_fx_port|mt5_Amarkets_host|mt5_Amarkets_port|allsr_*` into
  `VM_LIVE/secrets/oasus_live.env` (mode 0400, never printed) and sets `OASUS_LIVE_ENV_FILE` to it. This also removes the
  dependency on the crypto_live file staying world-readable (below). The operator decides before 9.3, the first step that
  loads the file.
- Pre-existing security finding (ops O3, for the operator, separate go): the crypto_live env file is
  `-rw-r--r-- root root` (ops review, `ls -l` metadata only), so every local account can read the superuser password.
  `compose up` as admin works only because of that: compose reads `env_file` client-side. A `chmod 600` does not affect
  crypto_live (it runs as root) but would break Option A; Option B has no such dependency.
- `config.py` runs first (imported by `oasus_live/__init__.py`, so `health` and `smoke` are covered), and enforces an
  allowlist. It keeps only:
  - `API_KEY_NEW`
  - `mt5_fx_host`, `mt5_fx_port`
  - `mt5_Amarkets_host`, `mt5_Amarkets_port`
  - the six `allsr_*` names of `new_main_crypto/infrastructure/config/env_sr_config.py:21-28`
  - the `OASUS_*` names set by compose, plus `PATH`, `PYTHONPATH`, `TZ`, `HOME`
  It deletes every other variable from `os.environ`. That includes `db_user`, `db_pass`, `db_host`, `db_port`, the
  legacy myuser credentials of `main2.py:99-102`, and `source` / `limitGetData` / `sortGetDataVal`. This scrub is code
  hygiene (no code path can read them), NOT isolation: see the first bullet.
- Image values (`PYTHONPATH`, `OASUS_ROOT`, `OASUS_B_PATH`, `TZ`, `PATH`) are set again under compose `environment:`
  (2.1), because `env_file` would override image ENV if the legacy file defined any of them.
- No value is ever logged. Errors name the variable only.
- DB password comes from `/run/secrets/oasus_live_writer_password` (compose secret, hex text, trailing newline stripped).
  There is no password env var.
- `allsr_*` values are parsed with `ast.literal_eval` (`env_sr_config.py:37-44`). A parse error is an ALERT naming the
  variable and fails closed for that chart. Compose and python-dotenv quote handling may differ (UNVERIFIED; smoke 9.3
  prints per chart only the parsed level count and sha256).
- SR identity: the run records `SRConfig.version` (`env:allsr_...`) and `sha256` per chart (`env_sr_config.py:46-48`) in
  `load_run.flags.sr`. If a sha differs from the vendored static set (`static_sr_config.py`, version
  `sr-may2025-orginal-main-v1`), the worker logs a WARNING. It does not block: the operator chose env. P4 must recompute
  with the same set.

---

## 3. The per-minute cycle (stateless replay)

### 3.1 Clock and windows (all in `oasus_live/clock.py`, ET via `domain/clock/et.py`)
- `cut` = start of the current UTC minute at cycle start. A bar is closed when its start is `< cut`.
- The cycle starts at second 05 of the minute (Polygon / broker settle), timer-driven, single-threaded, with no overlap.
- Open trading days:
  - `td_now = trading_day_of(cut)` (`et.py:97-100`).
  - The live run of TD `d` stays open until the finalize rule of 4.5 holds: at the earliest
    `cut >= trading_day_bounds(d).end + FINAL_GRACE` (20 min; `et.py:127-132`; 23 h / 25 h DST days come from the zone
    rules), at the latest the hard deadline `end(d) + FINAL_DEADLINE` (6 h).
  - So from 17:00 ET until TD `d` is final (normally 17:20) two runs are open: `d` (finalizing) and `d+1`.
- Anchor: `anchor = trading_day_bounds(oldest_open_td - LEAD_TD).start` with `LEAD_TD = 3`. Evidence for 3 TD:
  - B's measured warm-up is <= 2 TD and the B doc recommends 3 (`new_main_aqsingle` `docs/architecture/live-finality.md`
    :77-89).
  - C needs 2 TD (audit `AUDIT-GOLD-PROD-ABC-2026-12-12.md:175,206`).
  - A probe (3.6): lead 1 differs, lead 3 is equal.
- Replay window per chart = closed bars with `anchor <= t < cut`, so about 4 TD = 5,760 bars (5 TD while two runs are open).
- Only TD `d` rows are kept for run `d`. C rows are split by `trading_day` (`(ts_et + 7h)::date`, the same rule as the
  generated column `oasus.sst_row.trading_day`, `P1_010:166`).

### 3.2 Candle fetch and persistence (decision: a new oasus table, no grant on `public.candles_m1`)
`public.candles_m1` belongs to the legacy migration track (080 / 085). It is loaded month by month (`config/cache.ts:18`
"never poll"), has no live writer and no revision history. Its only grantees are myuser and oasus_ro (critic V2). P3 does
not touch it. The new table `oasus.candle_m1` is created in `P3_031` (5.3).

Fetch per chart, every cycle. Each fetch runs in its own thread with an 8 s timeout, under the bridge client contract
of 2.4.1 (one in-flight fetch per chart, rpyc `sync_request_timeout` 8 s, circuit breaker). A failure leaves the chart on
its stored candles (state `stale`/`down`, section 6).

| Chart | Source | Call | Time |
|---|---|---|---|
| peth / pbtc | Polygon REST | `get_aggs("X:ETHUSD"/"X:BTCUSD", 1, "minute", from_ms, to_ms, limit=50000, sort="asc")` with `from_ms = max(stored_last - REREAD_MIN, anchor)`, `to_ms = cut - 1 ms` | `t` is UTC ms already (`polygon_ohlc.py:36-38`) |
| aeth / abtc | mt5linux, amarkets bridge (`mt5_Amarkets_host/port`) | `copy_rates_from_pos("ETHUSD"/"BTCUSD", M1, 1, n)`. Position 0 is the forming bar and is never read. `n = 15` in steady state, or the minutes since the last stored bar (capped at the window) | `BROKER_CLOCKS["amarkets"].label_to_utc_ms` (Europe/Athens, EU rules) |
| fxeth / fxbtc | mt5linux, fx bridge (`mt5_fx_host/port`) | same | `BROKER_CLOCKS["fx"]` (UTC) |

- Bars with `t >= cut` are dropped, which protects against a late forming bar.
- The upsert is keyed `(chart, ts_utc)`. A changed OHLC of an already stored bar is a revision. It is kept in
  `oasus.candle_m1_revision` and logged as a WARNING with chart and ET time.
- The first cycle after a cold start backfills from `anchor`. Every later cycle re-reads the last `REREAD_MIN` (15)
  minutes to catch late amendments.
- Finalizing re-fetch (engine review E3): the first cycle at or after `end(d) + FINAL_GRACE` re-fetches the WHOLE TD `d`
  (from `start(d)`, about 1,440 bars per chart: one Polygon range call, one MT5 `copy_rates_from_pos(sym, M1, 1, n)`
  with `n` = minutes since `start(d)`) for every chart that answers. Any OHLC change is stored as a candle revision and
  defers finalization by one cycle (4.5). So final rows never disagree with `oasus.candle_m1` for bars the feed still
  serves at finalization.
- Polygon: per-minute crypto aggs can lack bars in minutes without trades. The Nov npy has the same gaps, because it came
  from the same REST source. UNVERIFIED that the month fetcher used the same endpoint and parameters.
- Values are stored as `numeric` from `str(float)` and read back with `float(Decimal(text))`, like
  `mt5_ohlc.py:116-119`. The round trip is exact for every float (unit test on the whole Nov npy, 8.1).
- Poly extras `v, vw, n` are stored too (`polygon_ohlc.py:65-79`).
- A read of the window always builds fresh dicts. A's `annotate_candles` mutates its input in place ("Mutates `data` in
  place", `new_main_crypto/domain/signals/indicators.py:147`), and a list that already carries `macd` takes the one-bar
  `B2` branch (`indicators.py:155-160`). This session hit that branch by re-running A on the same dict list
  (`UnboundLocalError` in `ema`). The rule is stronger than "one read per cycle": every call that annotates
  (`prepare`, `engine_stream.run`, which calls `prepare` at `application/engine_stream.py:141`) gets its own copy
  (`[dict(b) for b in bars]`). A slice of an annotated list is still annotated (engine review E1).

### 3.3 A per chart (`cycle/run_a.py`)
1. `config = EnvSRConfigProvider().get_config(pair)`.
2. D-33 edge check, WITHOUT `prepare` (engine review E1: a scratch `prepare` annotates the dicts in place and the
   following `engine_stream.run` then crashes in the `B2` branch):
   - `scan_edges` needs only the bars and their ET times (`domain/signals/sr_config.py:136-142`), and
     `compute_xlabels` reads only `t` (`application/xlabel_computer.py:22-24`). So:
     `times = compute_xlabels(window)`; `hits = scan_edges(config, window, times)`. Neither call mutates `window`.
   - If there is a hit, the A input is `[dict(b) for b in window[:hits[0].index]]` and the ALERT is emitted; else
     `[dict(b) for b in window]`.
   - Then run A on that copy with `sr_edge_policy=FAIL`. It is clean by construction.
   - Hold semantics (engine review E4): with this stateless rule a hit in TD `h` cuts the chart for every TD whose window
     contains the hit bar, that is TD `h` .. `h + LEAD_TD`, even if price returned into the band a minute later; then the
     chart resumes on its own. Whether that is the intended D-33 behaviour, or the chart must stay held until the
     operator changes the level set or acknowledges, is operator question O-11. Until answered, the stateless rule
     above is used, and every TD finalized with a held chart carries `coverage.<chart> = held_sr_edge` plus an ALERT
     (4.5), so nothing is frozen silently.
   - Short input (engine review E2): if the A input has fewer than `WARMUP_CANDLES` (36,
     `application/engine_stream.py:76`) bars, A is not run (`engine_stream.run([])` raises `IndexError` at
     `indicators.py:155`) and a header-only A file is written; state `warmup` (or the held / down state that caused it).
3. `engine_stream.run(a_input, config, pair, platform, RunOptions(aq=True, sr_window=CAUSAL, sr_edge_policy=FAIL))`:
   - the causal window is at `engine_stream.py:92-97`, the default `month_end` must be overridden (`sr_window.py:29`, D-41);
   - `aq=True` matches the batch generator `pipeline/sept_runners/gen_nmc_sept_csv.py:136-152`.
4. A watermark. **Changed by D-63 (2026-12-25):** only the LAST row is dropped, when it is stamped at the last bar and has no `MC_id` (the end-of-input
   placeholder). Every other row of the last bar is final; dropping them all cost one minute per signal. Old rule: keep only rows with `time < last bar of the window`.
   - Evidence: 80 of 80 random cuts on abtc TD 11-21 and peth TD 11-12. Rows `< last bar` equal the month run, ignoring
     MC_id. Rows `<= last bar` differ at 76 of 80 cuts (3.6).
5. Write `/work/cycle/A/<pair>_new_maincrypto.csv` with `CsvRowSink` (`infrastructure/sinks/csv_row_sink.py`), exactly as
   the batch generator does.

### 3.4 B per chart (`cycle/run_b.py`)
- Call `gen_full_columns_csv.run(pair, out_dir=/work/cycle/B, hc_file=None, src=/work/cycle/A)`
  (`pipeline/sept_runners/gen_full_columns_csv.py:294-325`). With `hc_file=None` the AQnum, label and time hardcode
  loaders return empty without opening a file (`:72-94`, `single_story_time_hc.py:99-102`, D-36).
- The post-passes `_label_range_markers` (EZreg / FSP pill / range length, `:245-261`) run on the whole window output, as
  in batch.
- D-34: `run` returns the failing rows (`:170-189`, `B_error` marked). For a chart with failures:
  - Rewrite that chart's B CSV with only the rows strictly before the first failing row's minute. This is the chart hold:
    C never sees a `B_error` row (`b_reader.refuse_b_errors`, `new_main_aqset_story-/aqset_story/feed/b_reader.py:215-221`).
  - Emit the ALERT with pair, ET time and error class.
  - This is deterministic: B is replayed from the anchor each cycle, so the same row fails again until the input changes.
- Whenever a chart's B output has 0 data rows, for ANY reason (no candles, fewer than 36 bars, an SR hit or B error
  before the first A/B row, a feed that returns only a few bars), `run_b` writes the image's B header template with no
  rows (engine review E2). Reason: B builds its header from the row keys (`gen_full_columns_csv.py:264-271, 286-291`), so
  0 rows gives a file whose whole content is `"\n"`, and C then refuses it (`b_reader.check_header`,
  `b_reader.py:204-209`: "the B CSV header lacks 26 column(s)"). One such chart would stop C, and so live rows, for all
  six charts.
  - The header is B's canonical column list, from a template in the image (generated at build time from the pinned B).
  - Before C runs, `run_c` calls `b_reader.check_header` on all six files; a failure is an ALERT naming the chart and
    the cycle is `failed` (no partial write).
  - `check_header` needs the required columns (`b_reader.py:204-209`). A header-only file with the full B header was
    verified to work: C ran on Nov with fxeth / fxbtc header-only and wrote 575 rows, rc 0 (this session).
  - An empty file or a missing file fails: `FileNotFoundError`, `b_reader.py:238-243`.

### 3.5 C (`cycle/run_c.py`)
- `SetEngine(hardcodes=(), strict=False, orphan_sink=collect).run(Path("/work/cycle/B"))`
  (`new_main_aqset_story-/aqset_story/engine/set_engine.py:61-74,114-123`). `hardcodes=()` means `load_default` is never
  called (`:117-121`, CLI equivalent `--no-hardcodes`, `__main__.py:119-120`).
- Strict mode (C-03): live stays `strict=False`, like the batch. Batch and live then drop the same orphans, so P4 parity
  holds.
  - Every orphan that is not on the allow-list is logged as an ALERT and counted in `live_cycle.alerts`.
  - Nov had 3 (BTSP-02 x2, EGVA-24 x1; this session).
  - C-03 stays open: the switch to strict waits until the orphans are fixed.
- C is cross-chart. Removing fx changes other charts' rows: on Nov, 421 non-fx rows differ between the 6-chart and the
  4-chart run (this session). So while fx is down the served rows are "4-chart rows". When fx comes back and its bars are
  backfilled, rows of every open TD are revised (D-32). This is expected and visible. The chart state goes into
  `live_cycle.charts` and the web badge (7.3).

### 3.6 Evidence that the stateless window equals the month batch (this session, local, Python 3.13.3)
- Probe: A (causal, aq=True, edge policy `report` on both sides) -> B (`--no-single-story-hardcodes`) -> C
  (`--no-hardcodes`) on `data_source/nov_2026/raw_npy`.
  - Window = `[start(d-3), end(d))`.
  - Compared with the C rows of TD `d` from the full Nov month run (same switches).
  - Result: md5 equal for TD 11-06, 11-09, 11-12, 11-15, 11-18, 11-21, 11-24, 11-27 and 11-29 (9 of 9; 23-52 rows each).
  - Two window runs of TD 11-21 gave the same md5, even though A's MC_id is a random uuid4 (C does not depend on the id
    value).
- A alone (abtc, lead 3): rows of TD `d` are equal except the end-of-input row at 16:59. Lead 1 has extra differences
  (TD 11-11 and 11-29).
- Timing on the Mac:
  - A over 7,200 bars: 0.45-0.53 s per chart. The full month (41,760 bars) takes 5.4-5.9 s per chart.
  - Whole A+B+C for 6 charts over a 4-TD window, including 2 process starts: 6.5 s wall.
  - C over the Nov month: 1.8 s.
- This is evidence for the design, not the gate. The formal gate is 8.3.

### 3.7 Timing budget per cycle (target <= 35 s, hard 55 s)

| Step | Budget | Basis |
|---|---|---|
| fetch 6 charts in parallel | <= 10 s | 8 s timeout per call. Polygon / rpyc latency UNVERIFIED (measured in 9.8) |
| candle upsert + window read | <= 3 s | about 6 x 5,760 rows read, at most 6 x 15 upserted |
| A 6 charts | <= 6 s | 0.5 s per chart on the Mac. VM assumed <= 2x slower (UNVERIFIED) |
| B 6 charts | <= 5 s | inside the 6.5 s measured end-to-end |
| C | <= 2 s | 1.8 s for a whole month on the Mac |
| map + diff + one DB transaction | <= 3 s | about 50 rows per TD |
| finalizing re-fetch (once per TD, 3.2) | <= 4 s | one ~1,440-bar call per chart, inside the fetch phase |
| total | ~29 s | |

- If a cycle runs past 55 s, the next cycle starts at once after it (never in parallel). Three overruns in a row are an
  ALERT.
- Memory is about 300 MB, well under the 1 GiB cap (UNVERIFIED on the VM).

---

## 4. Determinism and idempotency

### 4.1 Identity of a row: `event_key`
- `event_key = sha256("sst-event/1|" + chart + "|" + ts_et ISO with offset + "|" + basis + "|" + occurrence)[:32]`.
- This is the algorithm the batch importer already uses: `oasus_db/sst_source.py:109-112`, documented at `P1_010:229`.
- `basis = sst_grammar.event_basis(structured, story_action)`. That is the C grammar family (`oasus_db/sst_grammar.py:97-101`).
- `occurrence` = 0-based index of that family among the rows of the same (chart, minute). For the FIRST cycle that sees
  a (chart, minute, family) group it is the C output order, as in batch.
- Matching across cycles (engine review E6): C orders rows inside a minute by emission order with a stable sort on
  (timestamp, chart) (`aqset_story/engine/set_engine.py:107-112`). If a later cycle emits a new row of a family AHEAD of
  an existing one (a stale chart caught up, fx returned), pure positional keys would shift and the plan would "revise"
  key k0 with the other event's payload. So `plan.py` matches desired rows to stored rows inside each
  (chart, minute, family) group in this order:
  1. equal payload (every compared column, 4.4);
  2. equal stable discriminators `(type, zone, detection_zone, aq_type, action)`;
  3. remaining rows by occurrence order.
  A desired row that matches no stored row gets a NEW key with the next free occurrence of the group (stored rows,
  withdrawn included, count as taken), so an existing key never changes owner. Consequence: a live key can differ from
  the key a batch recompute would give; P4 compares sets per (chart, minute), not keys.
- Why this is stable across reruns:
  - Everything else in the row (story_action tail tokens such as `#Set=N` / `#setjoin=N`, status, status_tokens, glossary,
    type, zone, pips, aq_num/aq_type/action, max_cap*) can change between cycles without changing the identity.
  - Such a change is a revision of the same row.
  - A row whose family changes is a different event: the old key is withdrawn and the new key inserted.
- The worker imports `oasus_db` from the pinned D commit, so batch and live keys never diverge.
- Nov C output: at most 2 rows of one family per chart-minute and at most 4 rows per chart-minute (this session).

### 4.2 `seq` and `v1_id` (immutable keys, `tg_sst_row_keys`, P1_010)
- `seq` is assigned at first insert: the next free value in (run, chart, minute), counted over every stored row, withdrawn
  rows included. It is never reused. It must be `< 16`, otherwise the cycle fails closed with an ALERT.
- `v1_id = 1_000_000_000 + m * 128 + chart_index * 16 + seq`, where:
  - `m` = whole minutes between 2026-12-01 00:00 UTC and `ts_instant`;
  - `chart_index` = C's canonical chart order (`aqset_story/config/charts.py`), which is the order `run_contexts` sorts by
    (`set_engine.py:107-111`).
- Properties:
  - Deterministic: the same row gets the same id in a later run of the same TD.
  - Ordered: the API sorts `timestamp DESC, id DESC` (`api/internal/modules/setstory/sst/repository/queries.go:23-24`), so
    rows sort by chart order and then by first emission.
  - Never collides with batch / legacy ids (public.sst max id 44,539). `P3_031` enforces live `v1_id >= 1e9`, and
    `< 1e9` for every other kind.
  - Fits `integer` until about 2043.
- Known effect: if C later emits a new row before an existing one in the same chart-minute, the served order inside that
  chart-minute is first-emission order and can differ from C's order. Nothing is lost. P4 compares sets per minute.

### 4.3 `run_key` and `input_sha256`
- One live run per (dataset `sst`, TD) at a time.
- `run_key = sha256("sst-live-run/1|" + td + "|" + a + "|" + b + "|" + c + "|" + d + "|" + importer_version + "|" + LEAD_TD + "|" + sorted(chart:sr_sha256))`.
  - The same image and SR set give the same key, so after a restart the worker finds and resumes its run.
  - A new image or a new SR set during an open TD gives a new key (4.5).
- `load_run.input_sha256` is frozen at open (provenance is immutable, `P1_010:101-123`). For a live run it is the sha256 of
  the canonical JSON run config (TD, LEAD_TD, FINAL_GRACE, commits, SR shas, chart list). `load_run.flags` holds the same
  JSON.
- Per-cycle input: `live_cycle.input_sha256 = sha256` over, per chart in order, the canonical bytes of the window candles
  (`chart|ts_utc_ms|o|h|l|c|v` lines), the anchor, the sorted list of open TDs and every open run's `run_key`.
  - Same `input_sha256` means the same C rows (determinism).
  - The skip may reuse ONLY the cached C rows (engine review E8). The ledger plan (open run `d+1`, the finalize rule,
    close, chart state transitions such as `stale -> down` after 3 min) is evaluated from `cut` and the DB state on
    every cycle, so a stall of all feeds can never skip an open or a finalize.
  - After a restart, with the cache empty, the worker recomputes and must produce the identical plan.

### 4.4 How a rerun maps to writes (`ledger/plan.py`, pure function, one transaction)
`desired` = mapped C rows of TD `d`, keyed by event_key. `stored` = every row of run `d`, withdrawn ones included.

| Case | Write |
|---|---|
| key in desired, not in stored | INSERT with `is_final=false`, `revision=0`, `v1_created_at=now()`, new seq / v1_id |
| key in both, payload equal, not withdrawn | nothing |
| key in both, payload differs, or stored is withdrawn | UPDATE `revision+1` with the new payload, `withdrawn_at=NULL` (reinstate); the guard copies the old row to `sst_row_revision` |
| key in stored (not withdrawn), not in desired | UPDATE `revision+1`, `withdrawn_at=now()` (kept, not served, never deleted) |
| finalize TD `d`: the finalize rule of 4.5 holds in this cycle | UPDATE `revision+1`, `is_final=true` on every non-final row (withdrawn included, which freezes them), INSERT the `oasus.live_run_coverage` row (5.4), then close the run: `status='complete'`, `row_count = input_rows = count(*)` |

- Payload = every v1 column plus the structured columns `family, join_family, set_n, setjoin_n, tsp_n, status_tokens`,
  compared as typed values.
- Revisions are bounded: a row changes only when its C output changes.
- Nothing is hidden: every change is in `oasus.sst_row_revision` (`P1_010:237-249`), withdrawn rows stay in `oasus.sst_row`,
  and the cycle counts go to `live_cycle`.
- Nothing is merged: one C row maps to one ledger row.

### 4.5 Finality rule and engine redeploys
- Finality is per trading day: all rows of TD `d` become final together, in one transaction. Final rows can never be
  revised (guard `P1_012:117-166`), so the rule must not freeze rows on incomplete or unsettled input (engine review E3).
- Finalize rule (`ledger/plan.py`), evaluated every cycle from `cut`:
  1. Not before `cut >= end(d) + FINAL_GRACE`, with `FINAL_GRACE` (20 min) > `REREAD_MIN` (15 min).
  2. The finalizing re-fetch of the whole TD (3.2) ran in an earlier or this cycle and the last one found no OHLC
     change; a change defers finalization by one cycle.
  3. Coverage proof: every chart that has at least one stored bar in TD `d` also has a stored bar with
     `t >= end(d)` (the feed passed the TD end). This works for Polygon too, where minutes without trades have no bar.
     A chart with no bar at all in TD `d` (fx today) is `absent` and does not block.
  4. Charts held (D-33 `held_sr_edge`, D-34 `held_b_error`) do not block either (waiting does not clear them), but they
     are recorded.
  - If 1-3 hold: complete with `coverage.complete = true` (absent / held charts listed).
  - If 1 holds but 2 or 3 does not by the hard deadline `end(d) + FINAL_DEADLINE` (6 h): complete with
    `coverage.complete = false`, the missing charts and their last bar, and an ALERT.
  - Every finalization with an absent, held or incomplete chart is an ALERT, and the coverage is visible in
    `oasus_v1.sst_live_status` (web: `final (incomplete: fxeth, fxbtc)`).
- Why the TD end is enough once input is settled:
  - In 3.6, a window that ends exactly at `end(d)` already equals the month run for TD `d`; C at `end + 10` gave 0
    differences over 27 Nov TDs (engine review, given B prefix rows).
  - FSP backdating (about 100 min, C-05) and the B marker delay stay inside the TD for the closed-minute batch.
  - Boundary minute 16:59 (engine review E5): C visits the boundary minutes 17:00 / 01:00 / 11:01 / 16:59 only inside
    `[first, last]` of the B data minutes (`aqset_story/feed/minute_driver.py:42-57`). On 15 of 29 Nov TDs no chart has a
    B row in [16:59, 17:09), so a finalizing window may not visit 16:59 of TD `d` while the batch does. Latent today:
    C on B prefixes cut at `d` 17:09 equals the month run on 27/27 TDs, and Nov C output has 0 rows stamped 16:59. The
    8.3 gate keeps a regression case for it; if it ever differs, C gets a `data_through` minute (a C change, own go).
- A chart that is down at finalization does not delay it beyond the deadline. Example: fx down for the whole TD means
  the TD is final with 4 charts and `coverage.fxeth = coverage.fxbtc = absent`.
- If fx returns after finalization, final rows are not revised (the guard forbids it, `P1_012:117-166`). Only open TDs
  pick up the new bars.
- Redeploy with a new image during an open TD, in one transaction:
  - the old run goes `loading -> failed` with note `superseded by run_key <new>` and, explicitly,
    `input_rows = row_count = count(*)` (required by the `load_run_input_rows_known` CHECK, 5.1; DB review D9);
  - the new run opens with `parent_run_id = old`;
  - its rows are inserted.
  The page never shows both runs (one active live run per TD, 5.1). Failed live runs keep their rows: P3_031 refuses
  the purge path for every `kind='live'` run (5.2).

### 4.6 What is not deterministic, and why it does not matter here
- A's `MC_id` is `uuid4()[:8]` (`new_main_crypto/domain/state/tracker_id.py:38-51`, decision D-009). It is not injectable
  today: there are 14 mint sites, in `domain/cycles/cycle_status.py` and `domain/tracking/tracker_handlers_f03.py`.
- The A and B CSVs of two identical cycles differ in MC_id only. The C rows are identical (3.6).
- P3 writes only C rows, so P3 needs no A change. A deterministic id factory is an open item (O-5) before live Pipeline
  Data rows exist.

---

## 5. Migration `P3_031_live_ledger.sql` (+ `.rollback.sql`), `new_main_dashboard/backend/migrations/oasus/sql/`
Same frame as P3_030:
- `\set ON_ERROR_STOP on` and the `file_sha256` guard;
- `BEGIN; SET LOCAL lock_timeout='5s'`;
- `SET ROLE oasus_owner` for DDL, `RESET ROLE` before COMMIT;
- precondition: `migration_applied('P3_030') AND NOT migration_applied('P3_031')`;
- self-record in `oasus.schema_migration`;
- exactly one `COMMIT;` (needed for `ops/oasus_apply_sql.sh --dry-run`).
- Re-apply after rollback (DB review D3): the rollback keeps the additive objects (5.9 step 6). So every additive object is
  created idempotently, followed by a shape assertion that fails if a kept object differs from the expected shape:
  `CREATE TABLE IF NOT EXISTS` (candle_m1, candle_m1_revision, live_cycle, live_serving, live_serving_event,
  live_run_coverage), `ADD COLUMN IF NOT EXISTS withdrawn_at`, `CREATE INDEX IF NOT EXISTS`, the seed
  `INSERT ... ON CONFLICT (id) DO NOTHING`, and `DROP TRIGGER IF EXISTS` + `CREATE TRIGGER` for triggers. Constraints are
  added in a `DO` block guarded by `pg_constraint`. Guards, views and grants are (re)created plainly.
- Every new SECURITY DEFINER function (tg_candle_guard, live_cycle_prune, the live_serving triggers, tg_revision_guard,
  the horizon read) has `SET search_path = pg_catalog, oasus, pg_temp`, `REVOKE ALL ... FROM PUBLIC` and an explicit
  `GRANT EXECUTE` only where a role must call it (DB review D4). The P1_012 `$post$` assertion
  (`P1_012_oasus_guard_hardening.sql:316-323`) is repeated at the end of P3_031.
- Rule for every BEFORE-trigger check (DB review D1): never read a generated column (`trading_day`, `ts_instant`,
  `v1_timestamp`, `v1_date`, `clock_zone`) from `NEW`; Postgres computes STORED generated columns after BEFORE triggers,
  so they are NULL there and a comparison is silently NULL. Compute from the base columns instead.

### 5.1 load_run: open a live run before its size is known
```sql
ALTER TABLE oasus.load_run ALTER COLUMN input_rows DROP NOT NULL;
ALTER TABLE oasus.load_run ADD CONSTRAINT load_run_input_rows_known          -- validated (not NOT VALID): the P1_012
  CHECK (input_rows IS NOT NULL                                                -- count check is NULL-blind (P1_012:76)
         OR (kind = 'live' AND dataset = 'sst' AND status = 'loading'));
ALTER TABLE oasus.load_run ADD CONSTRAINT load_run_live_sst_one_day
  CHECK (NOT (kind = 'live' AND dataset = 'sst') OR td_from = td_to);
CREATE UNIQUE INDEX load_run_one_active_live_sst_td ON oasus.load_run (td_from)
  WHERE kind = 'live' AND dataset = 'sst' AND status IN ('loading', 'complete');
```

`CREATE OR REPLACE FUNCTION oasus.tg_load_run_guard()`. It is the P1_010:101-142 body with three changes:
1. The provenance compare excludes `input_rows` exactly when `OLD.kind = 'live' AND OLD.dataset = 'sst' AND
   OLD.input_rows IS NULL AND OLD.status = 'loading' AND NEW.status IN ('complete','failed')`. Then `NEW.input_rows`
   must be NOT NULL and equal the stored row count.
2. A live sst run reaches `complete` only when `NOT EXISTS (row of the run with is_final = false)`.
3. The existing count check (`:132`) applies unchanged.
4. DELETE of a `kind='live'` run is refused, also with `oasus.purge_run` set (DB review D5: P1_012:51-56 allows the
   purge of any failed / retired run; for live runs that would erase withdrawn rows and revisions).

`CREATE OR REPLACE FUNCTION oasus.tg_load_run_insert()` (P1_012 version) adds, for `kind='live' AND dataset='sst'`:
- `input_rows IS NULL`;
- `horizon := td_to of the current v1 release run`, read in the SECURITY DEFINER guard (the writer has no SELECT on
  releases) with `FOR SHARE` on that release row, so a concurrent publish cannot race the open (G-05 style).
  `IF horizon IS NULL OR NEW.td_from <= horizon THEN RAISE` (DB review D8: with no v1 release a plain comparison is
  NULL and would let any TD through). There is no overlap with the batch history.

Grant: `GRANT UPDATE (input_rows) ON oasus.load_run TO oasus_live_writer;`

### 5.2 sst_row: withdraw without delete, and v1_id ranges
```sql
ALTER TABLE oasus.sst_row ADD COLUMN withdrawn_at timestamptz;          -- NULL = served; metadata-only change
CREATE INDEX sst_row_live_td ON oasus.sst_row (run_id, trading_day) WHERE withdrawn_at IS NULL;
GRANT UPDATE (withdrawn_at) ON oasus.sst_row TO oasus_live_writer;
```
`CREATE OR REPLACE FUNCTION oasus.tg_row_guard()` is the `P1_012:117-166` body, plus:
- INSERT into a `kind='live'` sst run:
  - require `NEW.v1_id >= 1000000000`, `NEW.is_final = false`, `NEW.revision = 0`, `NEW.withdrawn_at IS NULL`,
    `NEW.is_hardcode = false`, `NEW.grammar_version = 'c2026'`, and
    `(NEW.ts_et + interval '7 hours')::date = run.td_from` (computed from the base column: `NEW.trading_day` is a STORED
    generated column, `P1_010_oasus_expand.sql:170`, and is NULL inside this BEFORE trigger, `:313`; DB review D1).
  - stamp in the database (DB review D7, the P1_012 G-02 pattern): `NEW.v1_created_at := now()`,
    `NEW.emitted_at := now()` (UPDATE already stamps `emitted_at`, `P1_010_oasus_expand.sql:297`). The writer cannot
    choose the v1 `created_at`.
  - INSERT into any other kind requires `NEW.v1_id < 1000000000`.
- UPDATE: unchanged, so only a provisional row of an open live run, with `revision = OLD.revision + 1` and the old row
  copied to `sst_row_revision`. `to_jsonb(OLD)` now carries `withdrawn_at` too. `v1_created_at` stays not updatable.
- DELETE: refused for every row of a `kind='live'` run, also under `oasus.purge_run` (DB review D5); other kinds
  unchanged.
- `sst_row_revision`: its append-only trigger (`P1_010_oasus_expand.sql:247-249`) steps aside under `oasus.purge_run`.
  P3_031 replaces it with `tg_revision_guard` (SECURITY DEFINER), which keeps that exception for non-live runs and
  refuses UPDATE / DELETE of revisions of a `kind='live'` run always.

### 5.3 Candles: `oasus.candle_m1` + `oasus.candle_m1_revision`
```sql
CREATE TABLE oasus.candle_m1 (
  chart        text        NOT NULL REFERENCES oasus.chart (chart),
  ts_utc       timestamptz NOT NULL CHECK (date_trunc('minute', ts_utc) = ts_utc),
  open numeric NOT NULL, high numeric NOT NULL, low numeric NOT NULL, close numeric NOT NULL,
  volume numeric, vwap numeric, trades integer, spread integer,
  source       text        NOT NULL CHECK (source IN ('polygon_rest', 'mt5_amarkets', 'mt5_fx')),
  revision     integer     NOT NULL DEFAULT 0 CHECK (revision >= 0),
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  fetched_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (chart, ts_utc),
  CHECK (low <= least(open, close) AND high >= greatest(open, close))
);
CREATE TABLE oasus.candle_m1_revision (chart text, ts_utc timestamptz, revision integer, replaced_at timestamptz NOT NULL DEFAULT now(),
  row_before jsonb NOT NULL, PRIMARY KEY (chart, ts_utc, revision));
```
- Guard trigger `tg_candle_guard` (SECURITY DEFINER, BEFORE INSERT OR UPDATE OR DELETE):
  - INSERT stamps `revision := 0`, `first_seen_at := now()`, `fetched_at := now()` (DB review D7);
  - UPDATE needs `revision = OLD.revision + 1` and an OHLCV change, keeps `first_seen_at`, copies the old row to the
    revision table, and sets `fetched_at := now()`;
  - DELETE is refused; a statement-level `BEFORE TRUNCATE ... tg_append_only` trigger refuses TRUNCATE.
- `candle_m1_revision`: row-level `BEFORE UPDATE OR DELETE` + statement-level `BEFORE TRUNCATE` triggers on
  `tg_append_only` (DB review D6, the P1_012 G-06 pattern, `P1_012_oasus_guard_hardening.sql:299-308`).
- Grants:
  - `oasus_live_writer`: SELECT, INSERT, UPDATE (open, high, low, close, volume, vwap, trades, spread, revision, fetched_at)
    on `oasus.candle_m1`;
  - `oasus_publisher`: SELECT on both tables (P4 recompute).
- `public.candles_m1` is not touched and has no new grant.

### 5.4 Heartbeat ledger `oasus.live_cycle` (append-only)
```sql
CREATE TABLE oasus.live_cycle (
  cycle_id       bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  started_at     timestamptz NOT NULL, finished_at timestamptz NOT NULL DEFAULT now(),
  cut_utc        timestamptz NOT NULL,                 -- first minute NOT included
  outcome        text NOT NULL CHECK (outcome IN ('ok', 'degraded', 'failed', 'skipped_same_input')),
  open_runs      bigint[] NOT NULL,
  input_sha256   text CHECK (input_sha256 ~ '^[0-9a-f]{64}$'),
  charts         jsonb NOT NULL,   -- {chart: {state: ok|stale|down|held_sr_edge|held_b_error, reason, last_bar_utc, a_rows, b_rows}}
  counts         jsonb NOT NULL,   -- {inserted, revised, withdrawn, reinstated, finalized, c_rows, orphans}
  alerts         text[] NOT NULL DEFAULT '{}',
  duration_ms    integer NOT NULL,
  worker_version text NOT NULL
);
```
- Append-only: row-level `BEFORE UPDATE OR DELETE` trigger on `oasus.tg_append_only` with
  `WHEN (current_setting('oasus.prune_cycle', true) IS DISTINCT FROM 'on')`, plus a statement-level `BEFORE TRUNCATE`
  trigger without exception (DB review D4, D6). `tg_append_only` always raises (`P0_001_schema_migration_ledger.sql:46-52`)
  and SECURITY DEFINER does not bypass triggers, so without the `WHEN` clause no prune could ever work.
- Writer: INSERT only.
- Prune: `oasus.live_cycle_prune(days integer)` (SECURITY DEFINER, `search_path = pg_catalog, oasus, pg_temp`,
  `REVOKE ALL FROM PUBLIC`, `GRANT EXECUTE TO oasus_publisher` only). It raises if `days < 90`, sets
  `SET LOCAL oasus.prune_cycle = 'on'` inside, deletes `finished_at < now() - days`, and returns the count. It is a ledger
  DELETE (R7): a manual operator-go op through `ops/live_cycle_prune.sql` with a dry-run, never scheduled. The writer
  cannot call it, so it cannot erase heartbeat or alert history.

`oasus.live_run_coverage` (append-only like `candle_m1_revision`), one row per finalized live run, written in the closing
transaction (4.4): `run_id bigint PRIMARY KEY REFERENCES oasus.load_run`, `finalized_at timestamptz NOT NULL DEFAULT now()`,
`complete boolean NOT NULL`, `coverage jsonb NOT NULL` (`{chart: ok|absent|held_sr_edge|held_b_error|incomplete, last_bar_utc}`),
`reason text NOT NULL`. Writer: INSERT only. It exists because `load_run.flags` is frozen at open.

### 5.5 Serving switch `oasus.live_serving` (singleton, kill switch for the page)
```sql
CREATE TABLE oasus.live_serving (
  id boolean PRIMARY KEY DEFAULT true CHECK (id), enabled boolean NOT NULL DEFAULT false,
  changed_at timestamptz NOT NULL DEFAULT now(), changed_by text NOT NULL DEFAULT session_user,
  reason text NOT NULL CHECK (btrim(reason) <> ''));
INSERT INTO oasus.live_serving (enabled, reason) VALUES (false, 'P3_031 created; off until the operator go (D-43)');
```
- History is kept in `oasus.live_serving_event` (row-level UPDATE / DELETE + statement TRUNCATE triggers on
  `tg_append_only`), filled by an AFTER UPDATE trigger.
- A BEFORE UPDATE trigger on `live_serving` stamps `changed_at := now()`, `changed_by := session_user` and refuses an
  empty or unchanged `reason` (DB review D7). DELETE and TRUNCATE on `live_serving` are refused (DB review D6: deleting the
  singleton would turn serving off through a NULL subquery and lose the state).
- Only `oasus_publisher` (or the owner) may UPDATE `enabled`, through ops file `ops/live_serving.sql` with `-v enabled=`
  and `-v reason=`.

### 5.6 Views (same columns, names, order and types as today)
`CREATE OR REPLACE VIEW oasus.sst_v1` (P1_010:590-595) becomes:
```sql
SELECT r.v1_id AS id, r.v1_timestamp AS "timestamp", r.v1_date AS date, r.pair, r.type, r.zone, r.detection_zone,
       r.status, r.pips, r.glossary, r.v1_created_at AS created_at, r.aq_num, r.aq_type, r.action, r.story_action,
       r.max_cap, r.max_cap_cum
FROM oasus.sst_row r
WHERE r.run_id = (SELECT c.run_id FROM oasus.sst_release_current c WHERE c.channel = 'v1')
UNION ALL
SELECT r.v1_id, r.v1_timestamp, r.v1_date, r.pair, r.type, r.zone, r.detection_zone, r.status, r.pips, r.glossary,
       r.v1_created_at, r.aq_num, r.aq_type, r.action, r.story_action, r.max_cap, r.max_cap_cum
FROM oasus.sst_row r
JOIN oasus.load_run lr ON lr.run_id = r.run_id
WHERE lr.kind = 'live' AND lr.dataset = 'sst' AND lr.status IN ('loading', 'complete')
  AND r.withdrawn_at IS NULL
  AND lr.td_from > (SELECT b.td_to FROM oasus.load_run b
                    WHERE b.run_id = (SELECT c.run_id FROM oasus.sst_release_current c WHERE c.channel = 'v1'))
  AND (SELECT s.enabled FROM oasus.live_serving s);
```
- `oasus_v1.sst` (`SELECT * FROM oasus.sst_v1`, P1_010:597) is unchanged. `CREATE OR REPLACE` keeps its dependency.
- `oasus.sst_v2` (P1_010:602-610) gets the same UNION ALL branch. It exposes `is_final`, `revision`, `emitted_at_et`
  (`is_final` appears where a contract allows it: v2 only).
- Withdrawn rows (DB review D10, "nothing hide"): v1 keeps hiding them (no contract field). New view
  `oasus_v1.sst_live_withdrawn` (SELECT to `oasus_ro`) lists every withdrawn row of a live run: chart, `ts_et` rendered
  in ET with offset, the v1 columns, `revision`, `withdrawn_at_et`, `run_status`. Recorded in D-43.
- When a later batch release covers a live TD (`td_to` moves), the live rows of that TD drop out of the view
  automatically. There is no overlap and no duplicate.

New view `oasus_v1.sst_live_status`, SELECT to `oasus_ro`, for the API (7.2). It returns one row per live run whose TD is
greater than the release `td_to`, newest first, limit 3, and NO rows while `live_serving.enabled = false` (ops review O7:
otherwise the page would list an empty live day before the go and after a kill-switch rollback). The API still returns
`serving_enabled` from `live_serving` itself (a one-column view `oasus_v1.sst_live_serving`):
- `trading_day`, `run_status`, `is_final_day` (`status = 'complete'`), `coverage_complete` and `coverage` (from
  `live_run_coverage`, NULL while open);
- `rows_served`, `rows_provisional`, `rows_withdrawn`;
- plus, from the latest `live_cycle`: `last_cycle_finished_at` (timestamptz, rendered by the API in ET with offset),
  `last_cut_utc`, `outcome`, `charts`, `alerts`.

Writer helper view `oasus.live_release_horizon` (SELECT to `oasus_live_writer`) returns `td_to` of the current v1 release
run, so the worker knows its first allowed TD.

### 5.7 Role LOGIN: separate ops script (not in P3_031)
New script `new_main_crypto/deploy/live/scripts/live-writer-login.sh [--apply] [<ssh-host>]`, a copy of the
`create-db-role.sh` pattern (`new_oasus_dashboard/deploy/scripts/create-db-role.sh:1-10`). The default is a dry run: the
transaction is rolled back and no file is written.

On the VM it does this:
1. `umask 077`.
2. Generate the password as text, `python3 -c 'import secrets; print(secrets.token_hex(32))'` (64 hex chars; raw
   random bytes can contain NUL or newline, which break libpq and the file; ops review O10), into
   `VM_LIVE/secrets/oasus_live_writer_password` (dir 0700, file 0400, owner = the uid compose runs the container as,
   2.1; refuse if the file exists). The worker strips the trailing newline on read.
3. Compute the SCRAM-SHA-256 verifier on the VM.
4. `ALTER ROLE oasus_live_writer LOGIN CONNECTION LIMIT 4 PASSWORD '<verifier>'`. The role stays NOINHERIT and its
   session timeouts stay as set in `P1_011:77-79`.
5. Print only the verifier length and `rolcanlogin`.

- The plain password is never printed, never sent over ssh and never put in SQL.
- Rollback: `ALTER ROLE oasus_live_writer NOLOGIN PASSWORD NULL` and delete the secret file.
- pg_hba: verified by the ops review (`pg_hba_file_rules` line 128 `host all all all scram-sha-256`), so the role is
  accepted from the docker network. The same rule plus the published `0.0.0.0:6544 -> 5432` makes the new LOGIN role
  reachable from the internet with a 64-hex password. Optional hardening (operator question O-12, own go, pg_hba edit +
  reload): a line that limits `oasus_live_writer` to `172.18.0.0/16`, placed before line 128.

### 5.8 v1 contract columns of a live row
| v1 column | Source |
|---|---|
| `id` | `v1_id` (4.2) |
| `timestamp` | generated `v1_timestamp = ts_et AT TIME ZONE 'UTC'` (ET wall clock labelled +00, the public.sst convention) |
| `date` | generated `v1_date = ts_et::date` (ET calendar date) |
| `created_at` | `v1_created_at` = time of the first insert (not updatable by the writer, P1_011:59-61) |
| pair, type, zone, detection_zone, status, story_action, aq_type, action | C row verbatim, mapped by name exactly as `gen_sst_from_c.read_c` does (`new_main_dashboard/backend/migrations/gen_sst_from_c.py:157-166`) |
| pips, aq_num | `raw_num` (10-decimal) then `numeric(10,2)` |
| glossary | C tokens -> `text[]` (`c_glossary`) |
| max_cap, max_cap_cum | `dec_text` |

- `ts_et` = the C timestamp. `et_utc_offset_min` comes from the IANA zone (`zones.wall_to_utc`). A wall time in the
  repeated fall-back hour raises. The next one is 2027-11-07; until it is handled, that cycle fails closed with an ALERT
  (O-6).
- Structured columns come from `oasus_db.sst_grammar` (family, join_family, set_n, setjoin_n, tsp_n, status_tokens).
  `is_hardcode=false`. `owner_trading_day` / `mc_id` are NULL.
- A unit test proves the mapping: for every Nov C row, the v1 projection equals what `gen_sst_from_c` + the batch importer
  produce for the same row.

### 5.9 Rollback `P3_031_live_ledger.rollback.sql`
0. Same change set (DB review D2): `P1_012_oasus_guard_hardening.rollback.sql` and
   `P3_030_api_v1_reads_oasus_v1.rollback.sql` get `IF oasus.migration_applied('P3_031') THEN RAISE EXCEPTION 'P3_031 is
   applied: roll it back first'` (pattern `P1_011_oasus_grants.rollback.sql:20-23`). Without it, the P1_012 rollback
   run after P3_031 (it checks only P1_012, `:15-18`) would restore the P1_010 guard bodies: no live v1_id range, no
   withdraw rules, and `search_path` without `pg_temp` (reopens G-01). Rollback files are not sha-pinned until applied.
1. Precondition: `live_serving.enabled = false`.
2. Every open live run goes to `failed` with `input_rows = row_count = count(*)`, so `input_rows` can be NOT NULL again.
   The worker must be stopped first (9.8 rollback), otherwise it reopens a run.
3. Restore `oasus.sst_v1`, `oasus.sst_v2`, `tg_load_run_guard`, `tg_load_run_insert` and `tg_row_guard` to their P1_012
   text. The rollback file embeds the exact P1_010 / P1_012 bodies; the test compares `pg_get_viewdef` /
   `pg_get_functiondef` md5 with a pre-migration capture.
4. Drop `oasus_v1.sst_live_status`, `oasus_v1.sst_live_serving`, `oasus_v1.sst_live_withdrawn` and
   `oasus.live_release_horizon`. Revoke every grant P3_031 made (DB review D3), listed explicitly:
   `UPDATE (input_rows) ON oasus.load_run`, `UPDATE (withdrawn_at) ON oasus.sst_row`, `SELECT, INSERT, UPDATE (...) ON
   oasus.candle_m1`, `INSERT ON oasus.live_cycle`, `INSERT ON oasus.live_run_coverage` (all from `oasus_live_writer`),
   `SELECT ON oasus.candle_m1, oasus.candle_m1_revision` and `EXECUTE ON oasus.live_cycle_prune` (from
   `oasus_publisher`). The kept tables then have no writer grant.
5. Restore `input_rows SET NOT NULL`. Drop the two constraints and the unique index.
6. Additive tables, their append-only triggers and the `withdrawn_at` column are kept (expand/contract). A later
   contract migration may drop them. Re-apply works because P3_031 creates them idempotently (frame of section 5).
   The `tg_revision_guard` trigger on `sst_row_revision` is put back to the P1_010 trigger.
7. Ledger event `rolled_back`.

---

## 6. Failure handling

| Failure | Behaviour | Alert / visibility |
|---|---|---|
| SR edge (D-33) | that chart's window is cut before the first hit bar (3.3); the other charts run; C runs with the held chart up to the cut (header-only B file if the cut leaves 0 rows, 3.4); a TD finalized with it gets `coverage = held_sr_edge` (4.5) | `log.error("ALERT ...")` (same form as `sr_guard.py:59`), `live_cycle.charts[c].state = held_sr_edge` + first hit ET, web pill |
| B row error (D-34) | that chart's B output is cut before the first failing minute (3.4), header-only if 0 rows remain; C never reads a `B_error` row | ALERT with pair / ET / error class, `held_b_error` |
| C error (exception, bad header, ambiguous time) | the cycle writes nothing to sst (all or nothing); the open runs keep their last rows | ALERT, `live_cycle.outcome = failed` |
| broker down (fx today, INC-004) | the fetch fails within 8 s (rpyc `sync_request_timeout` 8 s, one in-flight fetch per chart, circuit breaker; 2.4.1); the chart keeps its stored candles (`stale` up to 3 min old, then `down`); A/B run on what is stored; no rows for missing minutes. When the bridge answers, the next cycle backfills from the last stored bar (capped at the anchor) and the open TDs are revised (3.5) | WARNING per cycle, one ALERT per state change, state in `live_cycle.charts`, web pill `fx down` |
| Polygon error / rate limit | as broker down, for peth / pbtc | same |
| DB down / timeout (statement 30 s, lock 2 s, P1_011:77-79) | the cycle aborts, the transaction rolls back, the loop goes on; the next cycle rebuilds everything from the DB + fetch (stateless) | ALERT; healthcheck turns unhealthy after 3 failed cycles |
| worker crash / container restart | stateless: the first cycle re-reads open runs, refetches the tail, recomputes and diffs. Same input gives an empty plan (8.1), so a restart cannot duplicate or lose rows | docker restart count; `live_cycle` gap |
| overrun | the next cycle starts at once, never in parallel | ALERT after 3 overruns in a row |
| chart with < 36 bars or 0 A / B rows | A skipped / header-only A and B files (3.3, 3.4); C runs for all six charts | state `warmup`, WARNING |
| TD not provably covered at the deadline | finalized at `end(d) + 6 h` with `coverage.complete = false` (4.5) | ALERT, web `final (incomplete: ...)` |
| two writers (G-05) | each transaction takes `pg_advisory_xact_lock(hashtext('oasus-live-sst'))` first, then `SELECT ... FOR NO KEY UPDATE` of its open runs; a second instance waits for the lock (2 s) and skips that cycle | WARNING |

Alerting in P3 has four local channels:
1. Log lines prefixed `ALERT`, in docker json-file logs (rotated, 10m x 5, 2.1).
2. `oasus.live_cycle.alerts` / `outcome`.
3. The web freshness strip and chart pills (7.3).
4. Docker health. Note: Docker does nothing on `unhealthy`; restart policies act only on exit (ops review O6).

None of them reaches anyone who is not looking. INC-003 showed an outage with only local signals unseen for about 4 days,
and with D-43 the rows are public. So a push channel is a gate for serving on (9.10): an ALERT state change, and a
heartbeat older than 5 min, must reach the operator from a process OTHER than the worker (a host cron or a small
watchdog container that reads `oasus.live_cycle` read-only). The channel (mail / Telegram, its credentials) is operator
question O-2; if the operator chooses no push channel, that acceptance is recorded verbatim in D-43 before 9.10.

Healthcheck (`oasus_live.health`) is healthy when both hold:
- `/work/heartbeat` was written less than 150 s ago;
- the last cycle outcome is `ok` or `degraded` (a held or down chart counts as `degraded`).

---

## 7. Web / API changes (contract first)

### 7.1 Contract: `new_oasus_dashboard/contracts/openapi.yaml`
- Add `GET /api/v2/sst/live-status` with `x-status: implemented` (it sits next to the planned v2 sst paths at `:313-355`).
- Response `LiveStatus`:
  - `serving_enabled: boolean`
  - `days: LiveDay[]`
- `LiveDay` fields:
  - `trading_day: date`
  - `run_status: loading|complete`
  - `is_final: boolean`
  - `rows_served`, `rows_provisional`, `rows_withdrawn: int`
  - `last_cycle_at_et: string` (ISO-8601 with offset, D-28)
  - `last_closed_minute_et: string`
  - `coverage_complete: boolean | null` (null while open), `coverage: [{chart, state}]`
  - `data_age_seconds: int` (API `now - last_cycle_finished_at`)
  - `outcome`
  - `charts: [{chart, pair, state, reason, last_bar_et}]`
  - `alerts: string[]`
- `make contract` regenerates the TS types. v1 is not touched.

### 7.2 API (Go)
- New read-only module `api/internal/modules/setstory/live`, wired like the v2 candles module.
- One fixed SELECT on `oasus_v1.sst_live_status` (search_path `oasus_v1,public`, `config/groups.go:46-58`), mapped to
  `LiveStatus`. `Cache-Control: no-store` is already global.
- No v1 SQL change: `sqlDates` (`queries.go:29`) stays `SELECT DISTINCT date FROM sst`. That keeps the parity of
  `/sst/dates` for existing days.
- Tests: handler unit test with a fake repo; repository test against the scratch PG18 (8.2).

### 7.3 Web
- `services/sst/get-sst-live-status.ts`: zod schema from the contract types, `refetchInterval: LIVE_REFETCH_MS` (30 s,
  `config/cache.ts:12-13`), `staleTime: LIVE_STALE_TIME`. Enabled on `/set-story` only.
- Trading-day list (decision: web side, data driven, no v1 change):
  - `toTradingDayOptions(body, liveDays)` (`services/sst/mappers.ts:70-73`) merges `status.days[].trading_day` into the
    `/sst/dates` days, de-duplicates and sorts newest first, ONLY when `serving_enabled = true` (ops review O7; the view
    also returns no days while serving is off, 5.6).
  - So TD 12-14 appears at 17:00 ET as soon as its run opens, even though its first rows have calendar date 12-13.
  - `useActiveRange` bounds (`hooks/use-active-range.ts:30-37`) then include it, and it becomes the default (latest) day.
  - The API window `[D-1 17:00Z, D 17:00Z)` (`service/window.go:45-50`) already accepts any valid date.
- Polling:
  - `sstGroupedQueryOptions` (`services/sst/get-sst-grouped.ts:13-20`) gets `refetchInterval: LIVE_REFETCH_MS` and
    `staleTime: LIVE_STALE_TIME` only when `params.day` is a live day with `is_final=false`.
  - The owner-day hook (`get-sst-owner-days.ts:159-188`) passes the same option for its D..D+3 windows.
  - `useSstDates` (`get-sst-dates.ts:13-18`) polls at `LIVE_REFETCH_MS` while a live day is open.
  - Final days keep `SST_STALE_TIME`.
- Marking, on the set-story day header and on each chart card of a live day that is not final:
  - Badge `LIVE · provisional`.
  - `DataFreshness` (`components/data-freshness/index.tsx`, D52) with `data_age_seconds`: neutral < 180 s, amber
    `delayed` 180-600 s, red `stalled` > 600 s, and `final` after close (`final (incomplete: <charts>)` when
    `coverage_complete = false`).
  - A chart pill per non-ok chart (`fx down`, `held: SR edge 21:04 ET`).
  - All times ET with offset label.
- New web decision D54 (web repo `docs/DECISIONS.md`) = D-43 page rules. `LIVE_ENGINE_PAUSED` (D53) is unrelated and stays.
- Owner days: live days have no pipeline rows, so records stay on their clock day (`lib/sst-owner-days.ts:17-18`).
  UNVERIFIED that an empty `/pipeline/all` range returns 200; there is a web test plus a check in 9.6.

---

## 8. Test plan and acceptance gates

### 8.1 Unit tests (TDD, repo A `tests/unit/oasus_live/`, 80 %+ coverage of `oasus_live/`)
- `config`:
  - the allowlist removes `db_user` / `db_pass` (env fixture with fake values) and no code path reads them;
  - a missing / unparsable `allsr_*` fails only that chart, and the message names the variable without its value.
- `clock`:
  - closed-minute cut;
  - open TDs around 17:00 / 17:10 ET;
  - anchor for LEAD_TD 3;
  - 23 h and 25 h TDs (2027-03-14, 2026-11-01).
- Feeds, with fakes:
  - MT5 position-0 bar never used;
  - bridge contract (2.4.1): `shutdown()` never called; `initialize()` at most once per connection and never on a
    disconnected fx terminal; a hung fake call is cut at 8 s by `sync_request_timeout`; a chart with a live fetch thread is
    skipped; the circuit breaker backs off and recovers when the fake answers;
  - amarkets EET / EEST and fx UTC label conversion through `BROKER_CLOCKS`;
  - Polygon `t >= cut` dropped;
  - timeout gives `stale` / `down`.
- Candle store:
  - `str(float)` -> numeric -> float round trip is exact for every bar of the six Nov npy files;
  - an amended bar becomes a revision;
  - every read returns fresh dicts (A on two consecutive reads gives equal rows, which guards against
    `indicators.py:139-161`).
- `run_a` (engine review E1, E2):
  - SR edge truncation cuts before the first hit and raises nothing; no `prepare` call happens before
    `engine_stream.run` (spy);
  - run_a with a hit and without a hit on ONE window read;
  - run_a twice on one read gives equal rows (MC_id canonicalized);
  - an edge-free window equals plain `engine_stream.run`;
  - 0 bars, 30 bars, and an SR hit at bar 10 give a header-only A file and no exception;
  - watermark drops only the end-of-input placeholder of the last bar (D-63).
- `run_b`:
  - a B exception at row k gives a chart CSV with rows before k's minute, no `B_error` cell, and an ALERT;
  - a B error on row 0, and a header-only A file, give the B header template (never a `"\n"` file);
  - a header-only file for an empty chart passes `check_header`;
  - the template equals the header B writes for a full Nov chart (UNVERIFIED 11 becomes a test).
- `run_c`:
  - with fx header-only, C runs (Nov: 575 rows);
  - one chart with a bad header makes the cycle `failed` with an ALERT naming the chart, and writes nothing;
  - `SetEngine.hardcodes == ()`.
- No-hardcode-read test (D-36):
  - a full cycle on fixture data with `builtins.open`, `io.open` and `pathlib.Path.open` wrapped to record every path;
  - assert no path matches `hardcode` / `gsheet_packages_mvp`;
  - plus an image test: `find / -iname '*hardcode*'` is empty.
- Mapping:
  - for every Nov C row, the v1 projection is byte-equal to the `gen_sst_from_c` output;
  - event_key equals `oasus_db.sst_source._event_key`;
  - `v1_id` formula, range and order.
- Plan:
  - insert / no-op / revise / withdraw / reinstate / finalize / close cases;
  - same input twice gives an empty plan (idempotency);
  - restart, with an empty cache and the same DB state, gives an empty plan;
  - a family change becomes withdraw + insert;
  - a same-family row inserted AHEAD of an existing one keeps the existing key and payload (engine review E6);
  - the finalize rule: no finalize before `end + 20 min`; deferred by a candle revision in the finalizing re-fetch;
    a briefly stale chart without a bar `>= end(d)` delays it; an absent chart does not; a held chart does not but is
    recorded; deadline `end + 6 h` gives `complete = false` + ALERT (engine review E3);
  - all feeds stalled with an unchanged hash still opens run `d+1` at 17:00 and finalizes on time (engine review E8);
  - supersede sets `input_rows = row_count = count(*)` on the old run;
  - seq is never reused;
  - seq >= 16 fails closed.

### 8.2 Migration on a scratch Postgres 18 (local docker `postgres:18`, `PSQL=... ops/oasus_apply_sql.sh`)
1. Apply P0_001 .. P3_030 from the repo, load a 50-row legacy run and publish it as v1 (run with `td_to` 2026-11-30).
   Capture `pg_get_viewdef` / `pg_get_functiondef` md5 and `ops/parity_sst_v1.sql` output.
2. `--dry-run` P3_031 (rolls back), then apply.
3. Test SQL file `ops/tests/p3_031_live.sql`. Each check is an assertion; negative cases are run in a savepoint and must
   raise.
   - Live run opens with `input_rows NULL` as `oasus_live_writer` (SET ROLE).
   - Open is refused for TD <= release `td_to`, for a second active run of the same TD, and when there is no v1
     release (DB review D8). A live `pipeline` run with `input_rows NULL` is refused (D9).
   - Insert is refused for `v1_id < 1e9` or `is_final=true`, for a batch row with `v1_id >= 1e9`, and for a row whose
     `(ts_et + 7h)::date` is the next TD (DB review D1).
   - A writer-supplied `v1_created_at`, `emitted_at`, candle `revision` / `first_seen_at` is overwritten by the
     database stamp (D7).
   - DELETE of rows / revisions / the run of a failed live run is refused with `oasus.purge_run` set (D5).
   - `live_cycle_prune(0)` raises; the writer cannot execute `live_cycle_prune`; `oasus_publisher` prunes rows older
     than 90 days (D4).
   - TRUNCATE and DELETE are refused on candle_m1, candle_m1_revision, live_cycle, live_run_coverage, live_serving,
     live_serving_event; an UPDATE of `live_serving` stamps `changed_at` / `changed_by` and needs a reason (D6, D7).
   - `pg_proc`: every new SECURITY DEFINER function has `search_path = pg_catalog, oasus, pg_temp` and no PUBLIC
     EXECUTE (D4).
   - With serving off, `oasus_v1.sst_live_status` returns 0 rows (ops review O7).
   - `P1_012` and `P3_030` rollback files raise while P3_031 is applied (D2).
   - Revise needs revision+1 and writes a revision row.
   - Withdraw keeps the row, and the view hides it.
   - Reinstate shows it again.
   - Finalize works; any update after final is refused.
   - Close with a provisional row is refused. Close sets `input_rows = row_count = count(*)`.
   - DELETE / TRUNCATE are refused.
   - Writer cannot touch `live_serving` or releases.
   - `oasus_ro` can SELECT `oasus_v1.sst_live_status` and `oasus_v1.sst`, but no base table.
   - With serving off, `oasus_v1.sst` is byte-identical to before (md5 of rows in id order).
   - With serving on, rows `id < 1e9` are byte-identical and live rows appear only for TD > release `td_to`.
   - `parity_sst_v1.sql` shape section shows no difference.
   - Candle guard: an amended candle needs revision+1, delete is refused.
4. Rollback file; capture md5 again. It must equal step 1 for views and functions, and `input_rows` must be NOT NULL.
   `has_table_privilege` shows no writer grant left on the kept tables.
5. Re-apply P3_031 on the rolled-back database: it must succeed with the kept tables (idempotent DDL + shape
   assertions, DB review D3), and then pass step 3 again. This proves the ledger event sequence.

### 8.3 WINDOW-EQUALITY gate (offline, data_source/nov_2026)
Tool: `new_main_crypto/oasus_live/tools/window_equality.py`. It drives the live cycle functions (not a copy of them),
with the feed replaced by the npy files. It runs locally only.

Inputs:
- `data_source/oct_2026/raw_npy/output_ohlc_<chart>_oct.npy` + `data_source/nov_2026/raw_npy/output_ohlc_<chart>_nov.npy`
  for the 6 charts, joined into one continuous series, via `StaticNpyOHLCProvider` (engine review E7);
- SR = the vendored static set on both sides, policy `report` on both sides (history reproduction; Nov has edge bars on
  aeth / peth / fxeth on TD 11-20/21);
- `sr_window=causal` on both sides;
- no hardcodes on both sides.

Batch side, computed once, as ONE continuous Oct + Nov run (not a cold Nov month run; a cold start at TD 11-02 would make
the reference itself a cold start, B doc caveat X-STATE, `new_main_aqsingle/docs/architecture/live-finality.md:95-97`):
- A run per chart (`gen_nmc_sept_csv.emit` equivalent with `--sr-window causal --sr-edge-policy report`);
- `gen_full_columns_csv` with `--no-single-story-hardcodes`;
- `python -m aqset_story --no-hardcodes`.

Window side: for every Nov TD `d` from 11-02 to 11-30, and every `LEAD_TD` in {3, 4, 5}, run the live cycle with bars
`[start(d-LEAD), end(d) + FINAL_GRACE)` and the cut at its end. With Oct bars in front, every cell has a real lead (the
earlier design, starting at the Nov data start, made TD 11-05 and parts of 11-06 / 11-07 degenerate). Oct fx is degraded
before 17 Oct (workspace memory); that only touches the warm-up of the first Nov TDs, so any difference there is listed
per chart, not hidden.

Comparison, per TD `d`:
- (a) A rows with `trading_day(time) = d`: equal on all 17 CSV columns, with `MC_id` canonicalized (each distinct id
  replaced by its first-appearance index in the TD).
- (b) B rows of TD `d`: equal on every column after the same MC_id canonicalization applied to every cell that contains
  the id string.
- (c) C rows of TD `d`: byte-equal (md5 of the CSV lines).
- (d) Watermark property: at 40 random cuts per TD, A rows with `time < last bar` equal the batch rows of the same span.

Extra cases:
- (e) 16:59 boundary regression (engine review E5): for every TD, C on the finalizing window equals the reference also
  for rows stamped 16:59 (0 today), listed per TD.
- (f) Live FAIL + truncate variant (engine review E4): the window side runs with `sr_edge_policy=FAIL` and the 3.3
  truncation, the reference with `report`. The tool lists every held chart-TD and the row differences it causes. This
  is not an equality case; its list is the input for operator question O-11.

Pass: 0 differences in (c) for all 29 Nov TDs (11-02 .. 11-30) x 3 leads, and 0 in (a) / (b) / (d) / (e). Any difference is listed per TD and chart,
and P3 stays NOT READY. The finding goes to the decisions log; no tolerance is added.

Preliminary result (3.6): 9 TDs x lead 3 equal for (c); (d) 80 of 80 cuts on two charts.

The same tool with fx charts replaced by header-only files is not an equality test. It is a smoke check that the 4-chart
mode runs for every TD.

### 8.4 v1 API parity
- The operator's parity snapshot (206 v1 responses; its file and tool location are UNVERIFIED, so locate it first) is
  taken before P3_031 and re-taken:
  - (i) after P3_031 with serving off: identical, all 206;
  - (ii) after the api/web deploy, serving off: identical;
  - (iii) after serving on: every response with a `date_filter` of an existing day is identical.
- Global aggregates (`/sst/zones` counts, `/sst/dates`, unfiltered `/sst` and `/sst/winners`) may differ only by the live
  rows. To prove it, recompute them with serving off: they must again equal the baseline.
- `ops/parity_sst_v1.sql` gets a variant that compares `oasus_v1.sst WHERE id < 1000000000` with `public.sst`. That is
  a new file `ops/parity_sst_v1_history.sql`; the old file is kept for serving off.

### 8.5 Live acceptance (on the VM, before serving is switched on)
At least 120 cycles (2 h) with serving off. Criteria:
- `outcome` ok or degraded (fx down only);
- crypto_live amarkets freshness unchanged versus the 9.0 baseline (bridge contract, 2.4.1);
- status read as myuser on the base tables (`oasus_v1.sst_live_status` is empty while serving is off);
- median cycle <= 35 s, max <= 55 s;
- 0 duplicate event_keys;
- after a forced `docker restart`, the next cycle's plan is empty (or only changes due to new bars);
- the no-hardcode log check is clean;
- one manual cross-check of 3 rows against a local window recompute from the stored candles. A local tool exports the
  `oasus.candle_m1` window read-only and runs `window_equality.py --from-db-export`.

---

## 9. Deployment runbook (each step = its own operator go, R16; quiet window, VM load < 3.5, available memory > 4 GB, crypto_live healthy)

One row = one VM write (ops review O8). Claude never opens or edits a `.env` file on the VM: non-secret compose values
live in `VM_LIVE/live.vars`, the feed env file is the operator's (2.5). Order: the runtime gate G-PY runs before any DB
write (ops review O9).

| # | VM write | Command (summary) | Check | Rollback |
|---|---|---|---|---|
| 9.0 | none (read-only) | baseline: `docker ps`, `free -m`, `ops/parity_sst_v1.sql`, the 206-response v1 snapshot, crypto_live amarkets freshness | baseline files saved locally | n/a |
| 9.1 | files: build context | copy the 4 source tarballs (2.3) + `Dockerfile.live` to a VM build folder | sha256 of each tarball equals the local one | remove the folder |
| 9.2 | image build | `docker buildx build --builder <capped oasus builder>` (VM report: `buildx_buildkit_oasus-build0`, 2 GiB cap) `-t oasus-live:v0.1.0` | image label `org.oasus.commits` as expected; image scan `find / -iname '*hardcode*'` empty | `docker image rm oasus-live:v0.1.0` |
| 9.3 | throwaway containers (no DB) | operator has answered O-3 (env file choice) first. `docker run --rm` on `postgresdb_postgres`, `--env-file` = the chosen file, `python -m oasus_live.smoke --feeds --gpy --egress` (5 closed bars per chart: counts + lag + ET range only; G-PY on amarkets incl. dtype / field names; fx expected `down`; Polygon egress; per chart `allsr_*` level count + sha256 only) | all smokes as expected; crypto_live amarkets freshness unchanged. G-PY fail -> switch to the 2.4 fallback before 9.4 | nothing kept (`--rm`) |
| 9.4 | P3_031 dry-run | `ops/oasus_apply_sql.sh sql/P3_031_live_ledger.sql --dry-run` | exit 0, nothing kept | n/a |
| 9.5 | P3_031 apply | `ops/oasus_apply_sql.sh sql/P3_031_live_ledger.sql` (together with the two rollback-file guards, 5.9 step 0, which are repo-only) | `schema_migration_current` P3_031 applied; serving off; parity snapshot (i) identical; `parity_sst_v1.sql` all diffs 0 | `ops/oasus_apply_sql.sh sql/P3_031_live_ledger.rollback.sql` |
| 9.6 | role LOGIN + secret file | `deploy/live/scripts/live-writer-login.sh` (dry run), then `--apply`; creates `VM_LIVE/secrets/` | `rolcanlogin = t`; secret file 0400, owner uid = `id -u` of admin; nothing printed | `ALTER ROLE oasus_live_writer NOLOGIN PASSWORD NULL`; remove the secret |
| 9.6b | optional, operator O-12 | pg_hba line limiting `oasus_live_writer` to 172.18.0.0/16 + `pg_reload_conf()` | `pg_hba_file_rules` shows the line first | remove the line + reload |
| 9.7 | files: compose | copy `deploy/live/compose.live.yaml` to `VM_LIVE/compose.yaml` and write `VM_LIVE/live.vars` (`OASUS_LIVE_TAG`, `OASUS_LIVE_ENV_FILE`) | `docker compose -p oasus-live ... config --quiet` exit 0 (prints nothing) | remove the files |
| 9.8 | compose up `oasus-live` | `docker compose -p oasus-live --project-directory VM_LIVE -f VM_LIVE/compose.yaml --env-file VM_LIVE/live.vars up -d` (serving still off) | a connect test as the role inside the container (`SELECT current_user, has_table_privilege(...)`); `/work` written as the runtime uid; 8.5 acceptance over at least 2 h; `docker stats` within caps; crypto_live untouched and healthy | `docker compose -p oasus-live ... stop` (page unaffected: serving off); then the open runs are failed by `ops/live_fail_open_runs.sql` (below), its own go |
| 9.9 | api + web tag deploy | `scripts/deploy.sh v0.1.28` (api: live-status endpoint; web: polling, live day, badge) | `scripts/smoke.sh`; parity snapshot (ii) identical; `/api/v2/sst/live-status` returns `serving_enabled=false` and `days = []`; `/set-story` default day unchanged; `oasus-live-live-1` still running | `scripts/rollback.sh` (previous tags v0.1.27 api / v0.1.26 web); then check `oasus-live-live-1` still running |
| 9.10 | serving on | gate: push channel working, or the operator's explicit "no push" recorded in D-43 (O-2); operator answered O-11. `ops/live_serving.sql -v enabled=true -v reason='D-43 go'` as oasus_publisher / owner | /set-story shows the live TD with `LIVE · provisional`, data age < 3 min; parity (iii) | `ops/live_serving.sql -v enabled=false` (takes effect on the next request; `sst_live_status` then returns no days, so the page returns to history only) |

Ops files (repo D `new_main_dashboard/backend/migrations/oasus/ops/`), each a guarded transaction with `--dry-run`
(BEGIN .. ROLLBACK) as default and its own go:
- `live_serving.sql` (5.5).
- `live_fail_open_runs.sql`: precondition `oasus-live` is stopped (no `live_cycle` row in the last 3 min) and serving off;
  every `kind='live'` sst run in `loading` goes to `failed` with `input_rows = row_count = count(*)` and note
  `stopped by operator <reason>`; prints the run ids and counts.
- `live_cycle_prune.sql` (5.4): manual only, `days >= 90`, never scheduled.

Monitoring after go-live:
- First 2 h: watch `live_cycle` every 10 min (outcome, duration, alerts) and `docker stats`.
- First TD close: check finalization at about 17:20 ET (run `complete`, `rows_provisional = 0`, `live_run_coverage` row,
  web shows `final`).
- Daily: a read-only SQL report (cycles per day = about 1440, failed cycles, revisions, withdrawals, held charts, candle
  revisions, incomplete coverage).
- fx: when the operator runs the INC-004 Nomad switch (`~/switch-fx-job-v2.sh` on oasusserver2), the circuit breaker
  picks fx up within 15 min; fxeth / fxbtc then show `ok` and the open TD is revised.

---

## 10. Risks, open items and UNVERIFIED assumptions

### Risks
- R-1: live rows (causal SR) next to month_end history (D-41). The two are not comparable across the TD 11-30 / first-live-TD
  border. Mitigation: the badge plus D-43 text.
- R-2: no shadow before serving (D-43 overrides P4-first). Bugs show on the page. Mitigation: provisional badge, the
  2 h serving-off acceptance (8.5), and the serving kill switch.
- R-3: the 4-chart mode while fx is down changes the other charts' rows (Nov: 421 rows differ). When fx comes back, open
  TDs are revised and final TDs keep their 4-chart rows.
- R-4: SR edge. The current prices vs the env `allsr_*` sets are unknown. If a chart is near an edge at go-live, it is held
  from the start. Mitigation: smoke 9.3 reports edge hits read-only; gate variant (f) of 8.3 shows the hold extent.
- R-5: with Option A (2.5) the container config holds the superuser `myuser` credentials from the crypto_live env file,
  readable by `docker inspect` and `/proc/1/environ`. The allowlist is hygiene, not isolation. Mitigation: Option B (O-3).
- R-8: the crypto_live env file is world-readable on the VM (pre-existing, ops review O3). Operator item, separate go.
- R-9: the MT5 bridges are shared with crypto_live. Mitigation: the bridge client contract (2.4.1) and the crypto_live
  freshness check in 9.3 / 8.5.
- R-10: the new LOGIN role is reachable from the internet through the published 6544 port (5.7). Mitigation: 64-hex
  password, CONNECTION LIMIT 4; optional pg_hba restriction (O-12).
- R-11: a D-33 hit holds a chart for up to `LEAD_TD + 1` TDs under the stateless rule (3.3); those TDs finalize with a
  held coverage record. Semantics: O-11.
- R-6: Polygon request volume, about 2 req/min plus backfill, under an unknown plan limit.
- R-7: the VM is shared and has no swap. Caps: 1 GiB / 1 CPU, `oom_score_adj` 700.

### Open items
- O-1: the 206-response v1 parity snapshot: locate its tool and files (UNVERIFIED where it is).
- O-2 (OPERATOR, gate for 9.10): external alert channel (mail / Telegram) fed by a process other than the worker, or an
  explicit "no push" acceptance recorded in D-43.
- O-3 (OPERATOR, before 9.3): env file Option A (full crypto_live file, superuser credential exposed via docker inspect,
  recorded in D-43) or Option B (filtered copy `VM_LIVE/secrets/oasus_live.env`, made by the operator).
- O-4: C-03 strict mode for live after the orphans are fixed.
- O-5: deterministic MC_id factory in A, before live Pipeline Data rows.
- O-6: fall-back hour handling (next 2027-11-07); today it fails closed.
- O-7: update PGP, NA and DL with D-43 and the new P5 scope.
- O-8: batch load of TD 12-01 .. the TD before go-live (gap on the page).
- O-9: B / C / web D-28 audit (X-TIME) is still open.
- O-10: P4 recompute job reads `oasus.candle_m1`.
- O-11 (OPERATOR, before 9.10): D-33 hold semantics: (a) stateless, the chart resumes once the hit bar leaves the window
  (about LEAD_TD + 1 TDs, default today), or (b) the chart stays held until the operator changes the level set or
  acknowledges (needs a small state table and an ops file). Input: gate variant 8.3 (f).
- O-12 (OPERATOR, optional): pg_hba line limiting `oasus_live_writer` to the docker network (9.6b).
- O-13 (OPERATOR, separate go): `chmod 600` of the crypto_live env file (R-8); only safe for P3 with Option B.

### UNVERIFIED assumptions
1. mt5linux 0.1.9 + rpyc 5.0.1 on Python 3.13 works against the real bridges, and `obtain` unpickles the remote numpy
   array into numpy 2.x. Only the import was checked locally. Gate G-PY.
2. The Polygon REST minute aggs used live are the same series as the Nov npy (same endpoint and parameters), and
   latency / amendments settle within 5 s + 15 min.
3. Outbound egress: `postgresdb_postgres` is `internal=false` (bridge 172.18.0.0/16, NAT through the VM's public IP), so
   egress is possible (ops review, verified read-only). Still UNVERIFIED: firewall allow-lists on the two MT5 hosts and
   on Polygon's side; smoke 9.3 checks the real round trip.
4. RESOLVED by the ops review: pg_hba line 128 `host all all all scram-sha-256` accepts the role (5.7).
5. The compose `env_file` parsing of the crypto_live env file gives the same values as python-dotenv (quotes in
   `allsr_*`). (The file is readable by admin today only because it is world-readable, R-8.)
6. The VM is at most 2x slower than the Mac for A/B/C (cycle <= 35 s). Memory is about 300 MB.
7. `LEAD_TD = 3` is enough for every Nov TD and for leads 4 / 5. Only 9 TDs for C and 2 charts for A were measured; the
   full 8.3 gate is not run.
8. Rows of TD `d` do not depend on bars after `end(d)` (finality at `end + 10 min`). Supported by the 9-TD probe, not
   proven for all days.
9. The env `allsr_*` level sets equal or differ from the vendored static set (unknown; logged per run).
10. An empty `/pipeline/all` range returns 200 for live days (owner-day hook).
11. A header-only B CSV produced from the image's B header template matches what B writes for the same version. The test
    used a header copied from a real Nov B file. B's header varies with content (a 2-row B file lacks `B_VAnum`, engine
    review), but C does not require that column; 8.1 `run_b` turns this into a test.
12. Docker's restart and healthcheck work for a read-only rootfs container with tmpfs `/work`, under the VM's docker
    version; compose keeps host owner and mode on a non-swarm file secret (compose docs; checked by 9.8).
13. The location and content of the operator's 206-response parity snapshot.
14. Whether `oasus.chart.sort_order` equals C's `chart_index`. The design uses C's index directly, so this does not block.
15. The PROGRAM / DECISIONS docs' statements that this design relies on, beyond the lines cited: PGP is stale in places
    (critic C1, C2).
16. The admin uid on the VM is 1000 (ops review: `uid 1000`, docker + sudo groups); `live-writer-login.sh` and 9.8 check
    it with `id -u` instead of trusting this line.
17. Postgres computes STORED generated columns after BEFORE triggers on PG18 as on PG14 (DB review tested PG14 locally;
    documented semantics); 8.2 runs the negative test on PG18.

---

## 11. Review log (revision 2, 2026-12-14)
Three adversarial reviews of revision 1 (engine correctness, DB / guards, ops / security). The editor re-checked each
finding against the code before acting. "Verified" names what the editor re-read; facts that only the reviewer saw on the
VM (read-only) are marked "reviewer VM evidence, not re-read".

### Engine review (E)
| Id | Sev | Verdict | Why / where fixed |
|---|---|---|---|
| E1 | major | upheld | Verified: `prepare` annotates in place (`application/pipeline.py:32`, `indicators.py:147`), `engine_stream.run` calls `prepare` again (`engine_stream.py:141`), annotated input takes the `B2` branch (`indicators.py:155-160`). `scan_edges` / `compute_xlabels` need only bars + `t` (`sr_config.py:136-142`, `xlabel_computer.py:22-24`). Fixed 3.2, 3.3, tests 8.1. |
| E2 | major | upheld | Verified: B header from row keys (`gen_full_columns_csv.py:264-271, 286-291`), C `check_header` refuses (`b_reader.py:204-209`), `WARMUP_CANDLES = 36` (`engine_stream.py:76`). Fixed 3.3 (short input), 3.4 (template whenever 0 rows, header check of all six before C), section 6, 8.1. |
| E3 | major | upheld | Final rows are immutable (P1_012 guard), so the old rule could freeze rows on a briefly stale chart, on unsettled bars (grace 10 < re-read 15) or with held charts. Fixed: finalize rule 4.5 (coverage proof, whole-TD re-fetch, grace 20 > re-read 15, 6 h deadline with `complete=false` + ALERT), table `live_run_coverage` 5.4, 3.1, 3.2, 4.4, web 7.3, tests. |
| E4 | major | upheld | Follows from the anchor rule (3.1) and the stateless cut; the 8.3 gate used `report` on both sides. Semantics left to the operator (O-11); default and coverage record in 3.3; gate variant 8.3 (f); risk R-11. |
| E5 | minor | upheld | Verified `minute_driver.py:42-57` (boundary minutes only inside `[first, last]`). Latent (reviewer: 27/27 TDs equal). Documented in 4.5, regression (e) in 8.3. |
| E6 | minor | upheld | Verified stable sort by (timestamp, chart) in `set_engine.py:107-112`. Fixed 4.1 (payload-first, discriminators, then occurrence; new rows take the next free occurrence), test 8.1. |
| E7 | minor | upheld | Verified Oct npy present in `data_source/oct_2026/raw_npy/`. Fixed 8.3: continuous Oct + Nov reference, all 29 Nov TDs x 3 leads. |
| E8 | minor | upheld | The ledger plan depends on `cut`, not only on candles. Fixed 4.3 (skip reuses only C rows; plan always evaluated; hash includes open TDs and run keys), test 8.1. |

### DB review (D)
| Id | Sev | Verdict | Why / where fixed |
|---|---|---|---|
| D1 | major | upheld | Verified `trading_day` is STORED generated (`P1_010_oasus_expand.sql:170`) and the guard is a BEFORE trigger (`:313`); generated values are computed after BEFORE triggers (PG docs; reviewer PG14 test). Fixed 5.2 (`(ts_et + 7h)::date`), general rule in the section 5 frame, test 8.2, UNVERIFIED 17. |
| D2 | major | upheld | Verified P1_012 rollback checks only P1_012 (`:15-18`), P3_030 rollback only P3_030 (`:16-17`); pattern exists in `P1_011_oasus_grants.rollback.sql:20-23`. Fixed 5.9 step 0, scope 1.2, test 8.2. |
| D3 | major | upheld | Rollback keeps the additive objects, so a plain re-apply fails. Chose option (b) idempotent DDL + shape assertions (keeps the single P3_031 the operator named), section 5 frame; grants listed in 5.9 step 4; 8.2 step 5. |
| D4 | major | upheld | Verified `tg_append_only` always raises (`P0_001_schema_migration_ledger.sql:46-52`). Fixed 5.4 (GUC `WHEN` bypass, `days >= 90`, REVOKE PUBLIC, search_path), section 5 frame (search_path on every new SECURITY DEFINER function + repeated `$post$` check), manual op in 9, tests. |
| D5 | major | upheld | Verified purge paths `P1_012_oasus_guard_hardening.sql:51-56, 132-137` and `P1_010_oasus_expand.sql:247-249`. Fixed 5.1 item 4, 5.2 (DELETE refused for live, `tg_revision_guard`), 4.5, test 8.2. |
| D6 | minor | upheld | G-06 pattern verified (`P1_012:299-308`). Fixed 5.3, 5.4, 5.5 (UPDATE/DELETE + TRUNCATE triggers; `live_serving` DELETE / TRUNCATE refused), test 8.2. |
| D7 | minor | upheld | UPDATE already stamps `emitted_at` (`P1_010:297`); INSERT stamps were missing. Fixed 5.2 (v1_created_at / emitted_at on insert), 5.3 (candle stamps), 5.5 (changed_at / changed_by trigger), test 8.2. |
| D8 | minor | upheld | NULL horizon would pass a plain compare. Fixed 5.1 (`horizon IS NULL OR ...` raise, `FOR SHARE`), test 8.2. |
| D9 | minor | upheld | Fixed 5.1 (CHECK and guard limited to `dataset = 'sst'`, validated CHECK), 4.5 (supersede sets `input_rows`), tests. |
| D10 | minor | upheld | No read role could see withdrawn events. Chose a dedicated view `oasus_v1.sst_live_withdrawn` for `oasus_ro` (5.6) instead of changing `sst_v2` semantics; recorded in D-43. |

### Ops review (O)
| Id | Sev | Verdict | Why / where fixed |
|---|---|---|---|
| O1 | blocker | upheld | Verified `deploy.sh:62` (COMPOSE_FILE), `:140` (checkout --detach), `:155` (`up -d --remove-orphans`), `rollback.sh:19-20` (`--stop` stops the whole project). Fixed 2.1: own project `oasus-live` in `VM_LIVE`, compose file in repo A `deploy/live/`; post-deploy check 9.9. |
| O2 | major | upheld in substance, fix partly rejected | The exposure is real (compose `env_file` semantics; `rolsuper = t` is reviewer VM evidence, not re-read). Making the filtered file a hard precondition would override the operator's binding env_file choice, so it is operator question O-3 (Option A recorded in D-43 vs Option B), decided before 9.3. Accepted as is: explicit `environment:` values, scrub imported in `__init__`, scrub called hygiene (2.1, 2.2, 2.5, R-5). |
| O3 | major (pre-existing) | upheld | Reviewer VM evidence (`ls -l` metadata), not re-read. Listed as R-8 / O-13 for the operator; Option B removes the dependency (2.5). |
| O4 | major | upheld | `tmpfs mode=1700` is root-owned; non-swarm file secrets keep host owner (compose docs, UNVERIFIED 12). Fixed 2.1 (`user: "1000:1000"`, tmpfs `uid/gid`, secret 0400 owner admin, image files world-readable), 5.7, check 9.8, UNVERIFIED 16. |
| O5 | major | upheld | Verified A's clients call `initialize()` (`fetch_mt5_month.py:76-78`, `mt5_ohlc.py:95-100`); crypto_live lines are reviewer VM evidence. Fixed: bridge client contract 2.4.1, section 6, tests 8.1, freshness checks 9.3 / 8.5, risk R-9. |
| O6 | major | upheld | Docker does not act on `unhealthy`; no watchdog for the worker. Fixed section 6 (push channel from another process as gate for 9.10, or explicit acceptance in D-43; O-2), logging block in 2.1. |
| O7 | major | upheld | Fixed 5.6 (`sst_live_status` empty while serving off, separate `sst_live_serving`), 7.3 (merge only when `serving_enabled`), 9.9 / 9.10 checks, 8.2 assertion. |
| O8 | major | upheld | Fixed section 9: one row per write, `live.vars` + `--env-file` instead of a `.env` edit, `live_fail_open_runs.sql` defined with dry-run, prune manual only, optional pg_hba step 9.6b. |
| O9 | minor | upheld | Fixed: G-PY is step 9.3, before any DB write; D-43 worded conditionally; dtype / field-name check (2.4). |
| O10 | minor | upheld | pg_hba line 128 and the published port are reviewer VM evidence. Fixed 5.7 (`token_hex(32)`, newline stripped), O-12 / 9.6b, R-10, UNVERIFIED 4 resolved. |
| O11 | minor | upheld | Fixed 2.1 egress text and UNVERIFIED 3. |

No finding was rejected outright. Partly rejected: the O2 fix "make the filtered env file a precondition" (operator
decision, now O-3).

## 12. Go-live log 2026-12-13 (runbook 9.0 .. 9.10, operator go per step, R16)

Times ET (EST, UTC-5), Sunday 13 Dec 2026, trading day 12-13 Dec (12 Dec 17:00 .. 13 Dec 16:59).

| Step | Result |
|---|---|
| 9.0-9.2 baseline + image | `oasus-live:v0.1.0`, 226 MB, Python 3.13.18, USER 10001, label a=656c659eb897 b=0c5ead70892a c=2a434912a425 d=41910fb3ea2f; 0 hardcode data files in the image. First build failed on `useradd` (absent in `python:3.13-slim`), fixed by A `656c659` (numeric USER only) |
| 9.4-9.5 P3_031 | applied 15:43:30 ET, sha256 `13201ff4...9b58`; v1 parity before == after (md5 `250566d7...2714`); shape check made collation-independent first (D `41910fb`, `COLLATE "C"`) |
| O-3 filtered env | operator ran `make-filtered-env.sh --apply`: `VM_LIVE/secrets/oasus_live.env` 0400 |
| 9.6 writer login | operator ran `live-writer-login.sh --apply`: LOGIN, connlimit 4, NOSUPERUSER, NOINHERIT; password file 0400, never printed |
| 9.3 smoke `--feeds --gpy --egress` | PASS through `docker compose run` (a plain `docker run --env-file` does not parse the env file the way compose does: gaierror). peth/pbtc/aeth/abtc 5 bars lag 0 s; amarkets G-PY ok (numpy 2.2.6); fx down (INC-004, allowed) |
| 9.6b pg_hba (O-12) | 2 lines above the catch-all: `host forex oasus_live_writer 172.18.0.0/16 scram-sha-256`, `host all oasus_live_writer all reject`; backup `VM_LIVE/pg_hba.conf.before`; `pg_reload_conf()`; crypto_live / api sessions unaffected |
| O-13 | operator: `/home/nurdin/main_crypto/.env` mode 600 root (crypto_live runs as root, still healthy) |
| 9.8 compose up | 16:05:40 ET started; first cycle 16:06 `degraded`, 11 rows inserted, 6.3 s; then 2.5-3 s per cycle; 87 MiB of 1 GiB. Smoke `--secret --tmpfs --sr` ok; `--db` failed on the smoke itself (READ ONLY refuses the horizon function's FOR SHARE), privileges checked directly: INSERT candle_m1 / sst_row / live_cycle = t, no public grant, horizon 2026-11-30; fixed by A `69e5967` (from image v0.1.1) |
| 9.9 api/web v0.1.28 | tag v0.1.28 = `b283cdc` (pushed by the operator), `deploy.sh v0.1.28` 16:16 ET: api/web/edge healthy; smoke local PARTIAL (auth skipped), edge PASS; `live-status` 200 `serving_enabled=false`, v1 `grouped` 2026-11-30 md5 `ed6c6f05...b7175` unchanged, 2026-12-13 empty |
| 9.10 serving on | 16:18:03 ET `live_serving.enabled = true` (event 1, reason `D-43_go_P3_live_set-story_operator_2026-12-13`); `live-status`: TD 2026-12-13 `loading`, 11 provisional rows, data age 3 s; v1 2026-11-30 md5 unchanged |

Open after go-live:
- ETH charts held (D-33 fail-closed, by design): peth / aeth low 1501.88 / 1500.32 on 9 Dec 17:00 ET is below the bottom SR level
  1570.25 of `allsr_ethusd_*`; live rows come from pbtc and abtc only. Fix = operator extends the ETH SR levels (env values).
- fx (fxeth, fxbtc) down: INC-004 (operator: `switch-fx-job-v2.sh` on oasusserver2).
- TDs 2026-12-01 .. 2026-12-12 are not on the page (v1 horizon 2026-11-30, live serves only the current TD).
- crypto_live was restarted twice by its own health-watch (14:20 and 15:46 ET, 3 unhealthy checks each; the earlier
  "14:02" was one log entry off), before the worker started. Cause found 2026-12-14: a false positive of its own Docker
  HEALTHCHECK, a chronic ~44 min restart loop unrelated to INC-004 (12.1).
- 8.5 acceptance (2 h watch) and image v0.1.1 (smoke fix) still to do.

### 12.1 crypto_live restart loop: root cause and fix (2026-12-14, D-48, read-only diagnosis)

Root cause. `crypto_live` is restarted by the host timer `main-crypto-health-watch.timer` (every 2 min). The timer runs
`main-crypto-health-watch.sh`, which does `docker compose restart app` after 3 `unhealthy` readings in a row. Docker's
verdict comes from `VM_CRYPTO_LIVE/healthcheck.py` (`CMD python3 /app/healthcheck.py`, interval 60 s, retries 3, start
period 180 s). That script called the container unhealthy when the newest `poly_eth_result` / `poly_btc_result` row was
more than 35 min old (`FRESHNESS_MINUTES = 35`, plus 45 min for the 4 amarkets / fx tables while the forex market is
open). Those `*_result` tables get a row only when a signal fires (MC_id not None), not every minute.
- poly_btc on 2026-12-13: 36 distinct row minutes in 24 h, median gap 12 min, 4 gaps over 35 min, longest 7h10m.
- A restart truncates and refills the 18 tables (`awal=True`), which writes a row for the current minute, so the age goes
  back to 0.
- The loop repeats about every 44 min: 35 min to unhealthy, about 3 min of Docker retries, then 3 watch runs of 2 min.
- The workers were alive the whole time: the 6 `live_*.log` files and the docker logs show every source and pair
  processing. Those files are written by the temporary "LIVE WEDGE INSTRUMENTATION" block of the VM's
  `modules/cycles/__init__.py` (one line per live bar, not during `awal`, write wrapped in `try/except Exception: pass`).
  They are not written every minute: 2026-11-25 .. 12-13 the workers stalled and recovered by themselves (gaps over 10 min:
  poly_eth 34, poly_btc 12, longest 31 min; amarkets / fx only while the forex market was closed, plus one 45-min fx gap
  on 12-09 19:27 ET).
- The log shows 1064 restarts in total: 18 on 2026-12-13, 13 on 2026-12-12 and 19 on 2026-12-08. Every trigger on
  12-12 and 12-13 was the poly check (healthcheck.log: 390 and 292 poly lines, 0 forex lines). The 17:39 and 18:23 ET
  restarts on 12-13 came after fx recovered. The loop is not INC-004 and not oasus-live.
- On 2026-12-14 00:46Z it was still running (streak 2/3).

Fix (Option A, tracked in repo A, not yet installed on the VM):
`new_main_crypto/deploy/main_crypto_config/legacy/healthcheck.py`, tests in
`new_main_crypto/tests/unit/deploy/test_legacy_healthcheck.py` (33 cases).
- Healthy only when every `live_*.log` heartbeat mtime is at most 10 min old. The poly files are always checked. The
  amarkets and fx files are checked only while `is_forex_market_open()`.
- The newest DB row must also be at most 480 min old, for poly always and for amarkets / fx while the forex market is
  open. This is a coarse freeze guard, set above the longest quiet gap seen.
- `healthcheck.log`, the messages, exit codes 0 and 1, and the env names `db_user` / `db_pass` / `db_port` / `db_host`
  (loaded with `load_dotenv()`, no values in the file) are unchanged.
- Residual restarts (gap profile in the legacy README, data in
  `new_main_crypto/tests/unit/deploy/fixtures/heartbeat_gaps_2026-11-25_2026-12-13.json`, recomputed by
  `test_legacy_healthcheck_docs.py`): a gap of `HEARTBEAT_MINUTES` + 9 min restarts for sure. With 10 min about 9 restarts
  in 19 days remain (8 poly, 1 fx), up to 21 by timer phase; with 30 to 40 min 0 to 1 (only the 45-min fx gap). Far
  fewer than 1064, but not zero. Operator decision before install: keep 10 or raise to about 30 to 40.
- It was checked read-only in the container's Python 3.9 against the live heartbeat files with a fake DB: 6 heartbeats
  under 10 min, HEALTHY.
- Install, watch and rollback commands (operator only, R16): `new_main_crypto/deploy/main_crypto_config/legacy/README.md`.
  The order is stop the timer, scp, back up, `install -m 644`, syntax check, inspect health, start the timer, watch 1 h.

Known limit (writer). The heartbeat depends on the "LIVE WEDGE INSTRUMENTATION" debug block in the VM's
`modules/cycles/__init__.py`. If it is removed or changed, or its write fails quietly (disk full, permissions), every
heartbeat goes stale and the app is restarted about every 19 min forever. Removing or changing that block needs the timer
stopped and `healthcheck.py` updated in the same change (operator decision, R16).

Known limit (broker). A weekday broker outage stops that worker's heartbeat: `live_fx_ethusd.log` got no lines from 12-13 00:00
to 17:53 ET during INC-004. With the new check this turns unhealthy while the forex market is open and restarts the app
about every 19 min, and a restart cannot fix the broker. Workaround: stop the timer while the outage lasts. A possible
follow-up is "at least one of the 4 forex heartbeats fresh" instead of "each". That is an operator decision.
