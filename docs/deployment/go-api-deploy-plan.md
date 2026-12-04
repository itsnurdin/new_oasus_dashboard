# Go API deployment plan (P5), v3: decisions recorded

Status: PLAN ONLY, nothing executed on the VM. Date of the decisions: 2026-11-29 (operator). The body below is plan v2
(council-reviewed: 37 raw findings, 22 survived, all applied). v3 adds this decision record at the top. Where the body
still shows a decision as open ("PD-n"), this table wins.

## Operator decisions

| ID | Decision | Chosen |
| --- | --- | --- |
| PD-1 | Database identity | `oasus_ro`, explicit SELECT on the 31 tables (no default privileges until G13 shows a loader recreates tables) |
| PD-2 | SSL mode | `SSLMODE=disable` (internal Docker bridge; Postgres has ssl=off; no DB config change) |
| PD-3 | Traffic move | Shadow run, parity gate (diff 0), then ONE flip of `FRONTEND_OASUS_API_URL` and recreate of `web` only |
| PD-4 | FastAPI after the flip | Stays running untouched through the soak (also keeps the old dashboard working) |
| PD-5 | DB network | Join `postgresdb_postgres`, accept the `api` alias, gate C6.0 (network inspect, no other member named `api`) |
| PD-6 | api limits | 256m, memswap 256m, cpus 1.0, pids 128, oom_score_adj 500, stop_grace_period 20s |
| PD-7 | Image build | Capped buildx docker-container builder on the VM (cpuset and memory cap); CI tarball is the fallback |
| PD-8 | Parity allow-list | Item by item, starting from the minimal list |
| PD-9 | Parity oracle | Live FastAPI at run time (873 / 1143 / 11,266); re-capture fixtures after the soak |
| PD-10 | Rate limit | `TRUSTED_PROXIES` empty, shared 600/min bucket accepted, gate: zero 429 |
| PD-11 | Latency thresholds | Proposed thresholds first, replaced by measured baselines |
| PD-12 | Harness | One-shot container on `oasus-v2-internal` and `dashboard2-network`, removed afterwards |
| PD-13 | Flip window | Agreed low-traffic window, operator present |
| PD-14 | v2 routes (candles and 3 others) | Out of scope for P5 |
| PD-15 | Base images | Pin both digests in `api/docker/Dockerfile` as part of v0.1.3 |
| PD-16 | Release tag | v0.1.3 everywhere; `docker tag` the web image v0.1.2 to v0.1.3 if `git diff v0.1.2 v0.1.3 -- web` is empty |
| PD-17 | Proposed ADR items | Accept ADR-D7, ADR-D12, ADR-D15; ADR-D9 only after the C0.6 log check |

## Verified by the operator session (2026-11-28/29)

- Live compose project is `compose.yaml` + `compose.edge.yaml` (`docker compose ls`).
- `api/docker/Dockerfile` has `FROM` lines at 11 (builder) and 59 (production); the plan text that says 57 is wrong (line 40 is the dev stage).
- Pipeline CSVs are mode 644, last written 27 Nov 12:01 (static between loads), two `*.bak_*` files sit in the same folder.

## Progress log (2026-11-29)

- v0.1.3 (UI swap) deployed and smoke-tested. C0 baseline read-only checks pass (crypto_live Up, load 0.5, 25 connections of 200, `sst` 1143, `log_statement=none`, role absent, no network member named `api`).
- The Go API reads **25** tables, not 31 (the plan counted the 6 shared quote/pair tables twice): `sst`, 6 quote bases x 3 timezone suffixes, 6 pair-only bases. All 25 exist in the database, none is a view.
- C0.6: the only `/crypto` and `/forex` callers in the FastAPI log are the old dashboard and local curls; the new web never calls them. FastAPI stays (PD-4), so nothing is blocked.
- `deploy/scripts/create-db-role.sh` (dry run default, `--apply` commits and writes the API keys into the VM `deploy/.env`, password generated on the VM, never printed). Dry run passed: 25 SELECT grants, 0 other grants, no CREATE on public, rolled back.

- Role `oasus_ro` created (C2) and keys added to the VM `deploy/.env` by the script (backup `.env.bak-20261128224202`). Capped builder `oasus-build` (cpuset 2-3, 2 GB) built `oasus-api:v0.1.3` (37 MB, user 65532). Shadow `api` container running next to web and edge (their container IDs unchanged), healthy, `/ready` 200 (proves the SCRAM login), 256 MB / 1 cpu / 128 pids / read-only / cap_drop ALL, no published port, one `oasus_ro` connection.
- Shadow parity (`scripts/parity-shadow.mjs`, one-shot container on `oasus-v2-internal` + `dashboard2-network`, A-B-A bracket, 127 routes, live FastAPI as oracle): **raw 113 exact, 14 diffs**, all explained. With the four PD-8 candidates below **127/127 OK**, no 5xx, no 429. All 30 Sept days of `sst/`, `grouped`, `winners` and the six pipeline charts match byte for byte as parsed JSON (pipeline apart from the added `DomainName` column).
- PD-8 candidates (all need the operator's accept): (1) `domainname`: Go serves the 13th column `DomainName` with real values (ADR-D15) and lists it in `columns`; the live FastAPI serves 12. (2) `error-body`: error bodies are RFC 9457 problem+json in Go, `{detail}` in FastAPI; statuses equal. (3) `invalid-date`: `/sst/?date_filter=not-a-date` is 200 `{success:false}` in FastAPI, 422 in Go. (4) `winners-order`: the live FastAPI lists a winner's children alphabetically and leaves same-minute rows in heap order; Go sorts children by chart order. The repo FastAPI source sorts by chart order, the VM copy does not (KP-005); rows and fields are identical.
- Latency (40 requests, warm, p50 / p95, FastAPI then Go): `sst/zones` 7.3 / 73.4 vs 2.9 / 17.5 ms; `sst/grouped` (8 Sep) 9.5 / 20.6 vs 5.2 / 12.2 ms; `pipeline/peth` Sept 5000 rows 45.6 / 54.5 vs 83.9 / 102.4 ms. The proposed PD-11 ratio (Go p95 <= FastAPI p95 x 1.25) FAILS for the pipeline pair (1.9x; Go sends 13 columns and about 9 percent more bytes); the absolute figure is far below the 800 ms bound. PD-11 says the measured baselines replace the proposal; the operator decides.
- Resources after the run: api 59 MiB of 256, OOMKilled false, 0 restarts; crypto_live unchanged (RestartCount 0, same StartedAt, CPU about 0). api WARN lines are only the deliberate error probes of the harness.

- **FLIP DONE 2026-11-28 23:35 UTC** (operator accepted PD-8 items 1-4 and the pipeline latency baseline). `.env` backup `.env.bak-flip-20261128233457`; `FRONTEND_OASUS_API_URL=http://api:8080/api/v1`; `COMPOSE_FILE=compose.yaml:compose.edge.yaml:compose.api.yaml`; only `web` recreated from `oasus-web:v0.1.3` (edge and api container IDs unchanged), healthy, public `/login` 200 with a valid certificate. Rollback = C10.1 (restore the two keys, recreate `web` at `v0.1.2` or `v0.1.3`; FastAPI is still running). Note: `crypto_live` shows a clean restart at 23:21 UTC (exit 0, RestartCount 0) that nobody in this session caused; recorded, not investigated.
- Old dashboard Pipeline Data page verified in a headless browser through the tunnel (Sept 2026: 1849 / 1699 / 2262 / 1923 / 1819 / 1714). Its default date range is 2025-05-01..10, so it first shows "No data".

- **v0.1.4 deployed 2026-11-29** (web only; the swap of Single Story and TSP Log was reverted, f3b8fe1). Built with the capped builder, `oasus-edge` and `oasus-api` retagged v0.1.3 -> v0.1.4 (code unchanged), `web` recreated; `.release-previous` = v0.1.3, `.release-current` = v0.1.4. BFF numbers through the Go API verified with a real login: sst Sept 873 (6 Sep 36, 8 Sep 58), whole table 1143, pipeline 11,266 (2262 / 1923 / 1819 / 1714 / 1849 / 1699); 62 api requests from the web container in 10 minutes, no 5xx or 429.
- **v0.1.5 deployed 2026-11-29** (web only): a pipeline row whose own TpPdLtime is a same-day Prezone clock is Prezone, not grey (peth 27 Sep 23:58 was wrongly "not in Prezone yet"; 8 Sep grey 19 -> 4), and Single Story shows TpPdLtime right after AQnum. Capped build, edge/api retagged v0.1.4 -> v0.1.5, `web` recreated, `.release-previous` = v0.1.4, `.release-current` = v0.1.5. Live check with a real login: headers `... AQnum | TpPdLtime | AQGTAtype ...`, 23:58 = `Prezone`, 21:08 = `carry · not in Prezone yet`.
- **v0.1.6 deployed 2026-11-29** (web only): a row without its own TpPdLtime inherits the latest TpPdLtime of its MC, so peth 27 Sep 00:44-00:59 of MC 8843eca7 become Prezone (8 Sep grey 4 -> 0). The capped build on the VM thrashed twice at the 2 GiB builder limit (aborted by the load criteria), so the image was built on the Mac (`--platform linux/amd64`) and shipped with `docker save | ssh docker load`. Edge/api retagged v0.1.5 -> v0.1.6, `web` recreated (healthy), `.release-previous` = v0.1.5, `.release-current` = v0.1.6. Live row check pending a real login.
- **v0.1.7 deployed 2026-12-01** (web only): Set Story and Single Story column, title and colour rework (Detection zone leftmost, Type/Pips/AQ type/Action dropped, new last column Max CAP shown as a dash until system C serves `max_cap`, chart-coloured by-chart headers; Single Story recap in a darker table, MC-1/MC-2 titles, `StoryChar`, TpPdLnum next to TpPdLtime, "Trading day result"). Image built on the Mac (`--platform linux/amd64`, tag v0.1.7 = a46adfc) and shipped with `docker save | ssh docker load`. Edge/api retagged v0.1.6 -> v0.1.7, `web` recreated (healthy), `.release-previous` = v0.1.6, `.release-current` = v0.1.7, VM checkout detached at v0.1.7; `/login` 200 from outside. Visual check in light and dark pending a real login.
- **v0.1.8 deployed 2026-12-01** (web only): the Set Story chart colour moves from the column header to the card header (drop-down bar), the coloured head underline is gone (Set Story and Single Story recap), and the top-bar links (Set Story, Single Story, TSP Log, Chart) plus the TelemetryDesk Chart link carry the `?start&end` range of the current URL. Image built on the Mac (tag v0.1.8 = 44dcf1e), shipped with `docker save | ssh docker load`; edge/api retagged v0.1.7 -> v0.1.8, `web` recreated (healthy), `.release-previous` = v0.1.7, `.release-current` = v0.1.8, VM checkout at v0.1.8; `/login` 200 from outside. Visual check pending a real login.
- **v0.1.9 deployed 2026-12-01** (api AND web; first api change since v0.1.3): `/api/v2` mounted with `GET /api/v2/pairs/{chart}/candles` (D23, table `candles_m1`), Max CAP fields `max_cap` / `max_cap_cum` on the sst records (D25 / D26), web Chart page on lightweight-charts 5.3.0 (D24, ADR 0008) and the Set Story Max CAP column. DB first (new_main_dashboard migrations 080 + candle load, 081, 082, all after dry-runs). Tag v0.1.9 = 1b868ca (annotated). Both images built on the Mac (`--platform linux/amd64`; web with the `desktop-linux` builder because the `multiplatform` builder lost DNS; one web build failed on a Google Fonts fetch and passed on retry), shipped with `docker save | ssh docker load`. VM checkout detached at v0.1.9; edge retagged v0.1.8 -> v0.1.9; `api` recreated first (healthy, `postgres reachable`, 256 MiB, read-only, user 65532; web and edge IDs unchanged), smoke from the web container: `/ready` 200, peth 1 Sep tf 1 = 1260 candles (from 31 Aug 20:00 ET, the first Polygon minute), 12:37 ET open 2420.6 close 2425.77, aeth Sept tf 60 = 720 candles with volume null, > 31 days 422, unknown chart 404, v1 `sst` Sept rows with `max_cap` = 34 (fxbtc / abtc 26 Sep 09:22 ET V 22.8 Σ 0). Then `web` recreated (healthy; edge and api IDs unchanged), `.release-previous` = v0.1.8, `.release-current` = v0.1.9; public `/login` 200 with a valid certificate, `/api/v2/...candles` without a session 401. crypto_live RestartCount 0, StartedAt 2026-12-01 10:54 UTC (a restart before this session's first VM write; recorded, not investigated). Visual check of the Chart page and the Max CAP column pending a real login.
- **v0.1.10 deployed 2026-12-02** (web only): Chart bar tooltip (hover + click to pin), Cycle markers `TpPdL` / `MRnE` / `MRn+0` / `MCEND` / `cMCE`, legend (D27). Tag v0.1.10 = 258fbec (annotated). Image built on the Mac (`--platform linux/amd64`, `desktop-linux` builder), shipped with `docker save | ssh docker load`; VM checkout detached at v0.1.10; edge and api retagged v0.1.9 -> v0.1.10; `web` recreated (healthy; edge and api IDs unchanged), `.release-previous` = v0.1.9, `.release-current` = v0.1.10; public `/login` 200, `/api/v2/...candles` without a session 401, no web error lines. Visual check pending a real login.
- **v0.1.11 deployed 2026-12-02** (web only): Chart detection workbench (D28): clean candles, Cycle and SST / PIPE lanes, toolbar with live OHLCV readout and layer counts, hover card, docked Pinned bar inspector, marker table tabs / search. Tag v0.1.11 = 78fb8e6 (annotated). Image built on the Mac (`--platform linux/amd64`, `desktop-linux` builder), shipped with `docker save | ssh docker load`; VM checkout detached at v0.1.11; edge and api retagged v0.1.10 -> v0.1.11; `web` recreated (healthy; edge and api IDs unchanged), `.release-previous` = v0.1.10, `.release-current` = v0.1.11; public `/login` 200, `/chart` without a session 307, `/api/v2/...candles` without a session 401, no web error lines. Rollback: `OASUS_RELEASE_TAG=v0.1.10 docker compose -p oasus-v2 up -d --no-deps --no-build web` (user go). Visual check pending a real login.
- **v0.1.12 deployed 2026-12-02** (api + web; migration 085 + spread fill applied first): candle spread and chart credit (D29). Tag v0.1.12 = b8ffdaf; api and web recreated (healthy, restarts 0), edge unchanged; release files v0.1.11 -> v0.1.12; details in docs/PROGRESS.md. The API image changes this time
  (spread field, column probe per request); edge and web as usual. Any order is safe: the API answers `spread: null` until migration
  085 + the fill ran, the web reads a missing `spread` as null. The DB step (`new_main_dashboard` migration 085, runbook steps 7-8) is a
  separate write that needs its own "go".
- **v0.1.13 deployed 2026-12-02** (web only): Chart legend hides like the TelemetryDesk, hidden by default (D30). Built ON THE VM (Mac disk full) with the capped `oasus-build` builder, memory cap raised to 4 GiB for the build and set back to 2 GiB; crypto_live healthy throughout. api / edge retagged v0.1.12 -> v0.1.13, `web` recreated (healthy), release files v0.1.12 -> v0.1.13. Details in docs/PROGRESS.md.
- **v0.1.14 deployed 2026-12-05** (web only): Single Story Tag `noPZ` and StoryChar one char per line (D31). Built on the VM with the capped `oasus-build` builder (4 GiB for the build, back to 2 GiB); api / edge retagged v0.1.13 -> v0.1.14, `web` recreated (healthy), release files v0.1.13 -> v0.1.14. Details in docs/PROGRESS.md.
- **v0.1.15 deployed 2026-12-05** (web only): Single Story StoryChar rendered as Set Story token pills (D31 follow-up). Built on the VM with the capped builder; api / edge retagged v0.1.14 -> v0.1.15, `web` recreated (healthy), release files v0.1.14 -> v0.1.15. Details in docs/PROGRESS.md.
- **v0.1.16 deployed 2026-12-05** (web only): Single Story StoryChar one token pill per char (only the B ` | ` splits; D31 follow-up 2). Built on the VM with the capped builder; api / edge retagged v0.1.15 -> v0.1.16, `web` recreated (healthy), release files v0.1.15 -> v0.1.16. Details in docs/PROGRESS.md.

## Still to do before any VM write

1. Repo change v0.1.3: limits, `stop_grace_period`, tmpfs size, base image digests (PD-6, PD-15).
2. Verify the list of 31 tables against the Go allow-lists, and G13 (does a loader drop or recreate them).
3. C0.6 log check for consumers of `/crypto` and `/forex` (ADR-D9).
4. Run the shadow parity harness; no flip before diff 0.
5. Each VM write group needs a fresh explicit "go" (R16). `deploy/scripts/*` are run by the operator.

---

Date: 2026-11-28. Status: DRAFT v2 for operator review (/grill-me). Nothing in this plan has been executed. v2 = v1 corrected by the council (see "Council result").
Basis: recon 1 (VM DB), recon 2 (VM filesystem and resources), recon 3 (repo and API code), recon 4 (parity method). Any statement not in those recon facts is marked UNVERIFIED.

Naming (changed in v2): plan decisions are `PD-1` to `PD-17`. Repo ADR items are always written `ADR-D7`, `ADR-D9`, `ADR-D12`, `ADR-D13`, `ADR-D15`. They are different things. Answer at /grill-me with the full label.

Legend for runbook classification:
- R16 read-only: HTTP GET, docker ps/logs/inspect/stats, ls/stat/df/free, Postgres SELECT/SHOW.
- R16 write: anything else on the VM. Needs an explicit fresh "go" from the user, or is run by the user.
- Who: USER = the operator types it. CLAUDE+GO = Claude runs it only after a fresh go in that turn. CLAUDE-RO = Claude may run it without a go (read-only only).

---

## Council result

- Raw findings: 37. Survived adversarial verification: 22. Rejected: 15 (the rejected items were not passed to the editor; none are acted on here).
- Duplicates merged: role password handling (SEC-2, DB-3), Dockerfile path (SEC-3, CC-3), release tag (OPS-2, CC-1, CC-2), decision-ID collision (DP-6, CG-1, CC-4).
- Conflicts resolved:
  - Naming prefix: three lenses proposed `PD-`, `P5-D`, `OD`. Chosen: `PD-n` for plan decisions and `ADR-Dn` for repo items (shortest, no clash with the ADR letters).
  - Web image at the flip (OPS-2 says build web v0.1.3 before the window; CC-2 says `docker tag oasus-web:v0.1.2 oasus-web:v0.1.3`). Chosen: tag-alias if `git diff --stat v0.1.2 v0.1.3 -- web` is empty (no build, same bits as running, nothing heavy on the live host), otherwise a capped one-service build before the window. Both end with `up -d --no-deps --no-build web`. Operator decides at PD-16.
  - Severity: OPS-1 skeptic downgraded the orphan/removal fear (plan never uses --remove-orphans). Kept the fix anyway because the cost is a wording change and the file set persists in `.env`.
- What changed, in order of impact:
  1. Release tag (OASUS_RELEASE_TAG) now set in every compose command; web image handled before the window; `--no-build`; `.release-current`/`.release-previous` updated; deploy.sh/rollback.sh caveats (C4, C5, C9, C10, PD-16, risk 21, 22).
  2. Build cap was fiction: nice/ionice only affects the docker CLI. Replaced with a capped buildx builder or a CI-built tarball (PD-7, C5, risks 1, 2).
  3. Role creation: no password in SQL text, transactional, idempotent precheck, `log_statement` check, strong generated password (C0.3, C2.1).
  4. Parity matrix corrected: Go lacks `/crypto/{tz}` and `/forex/{tz}`, so C7.3/C7.4 test only Go-served routes; timezone offset check restored (C7.4).
  5. Baseline calls fixed so 873 and 11,266 can actually be produced (C0.4).
  6. Secrets: no bare `docker inspect` or `docker compose config` on api/web (General rules, C6.2, C8.3, gate 4).
  7. Compose file set is VERIFIED as `compose.yaml:compose.edge.yaml`; overlay added as third file (C5 to C10).
  8. Grants: explicit 31-table SELECT is now the recommendation (PD-1); fuller write-denial catalog proof (C2.2, C8.3).
  9. `api` alias on the DB network cannot be removed by Compose; mitigation replaced by a collision check (G4, PD-5, C1.1, C6.0, risk 11).
  10. New steps: C0.6 consumer-log check and gate; C9.6 paced replay; C11.4 password rotation drill; C5.4 web image alias.
  11. Smaller fixes: Dockerfile path `api/docker/Dockerfile`; `deploy/env.example` path and key names (G18 verified); decision-ID renaming; table count 30 corrected to 31.

---

## 1. Goal and non-goals

Goal
1. Run the Go read-only API (`api`, overlay `deploy/compose.api.yaml`, ADR 0003/0004) next to the old FastAPI on oasusserver.
2. Prove parity live (Go vs FastAPI on the same database): sst 873 records in the 30 trading days to 2026-09-30, pipeline 11,266 rows, 6 charts, all 9 upstream paths the web calls.
3. Switch the BFF (`FRONTEND_OASUS_API_URL`) from `http://dashboard2-backend:8000/api/v1` to `http://api:8080/api/v1`, with a one-variable rollback.
4. Zero impact on `crypto_live` (live trading engine) and zero changes to the old stack.

Non-goals
- No change to crypto_live, dashboard2-*, postgres_container config, or its data.
- No retirement of FastAPI in this phase.
- No v2 routes (`/api/v2/...`, candles), no `/crypto/{tz}` or `/forex/{tz}` (ADR-D9) in this phase. These two stay FastAPI-only and are excluded from the Go parity run.
- No pulling or building large images on the Mac. The Go image is built on the VM in a capped builder or in CI (PD-7).
- No TLS change on Postgres (ssl stays off).
- No fix for the empty forex utcmin3/utcmin6 tables (data gap, upstream pipeline issue).
- `deploy/scripts/deploy.sh` and `rollback.sh` are deliberately NOT used for this deploy: deploy.sh runs `up -d --remove-orphans` and builds every service. The manual commands in section 5 replace it. See risk 22 for the later hazard.

## 2. Current state (facts and evidence refs)

Evidence refs: R1 = recon-vm-db.md, R2 = recon-vm-fs.md, R3 = recon-repo-api.md, R4 = recon-parity-method.md (all in the scratchpad).

| Area | Fact | Ref |
|---|---|---|
| Postgres | PG 18.0, `ssl=off`, max_connections 200, 25 in use, shared_buffers 128MB. Host publish 0.0.0.0:6544 (internet reachable; last pg_hba rule `host all all all scram-sha-256`). `log_statement` setting not captured (UNVERIFIED, checked in C0.3). | R1 s2, s5 |
| DB network | postgres_container only on `postgresdb_postgres` (172.18.0.3, aliases postgres_container, postgres). Also pgadmin and nginx proxy. | R1 s1 |
| Old backend DB path | dashboard2-backend uses the PUBLIC IP 54.183.150.92:6544 as `myuser`. | R1 s1 |
| Roles | Only `myuser` (superuser). No SELECT-only role. 46 public tables owned by myuser. | R1 s3 |
| Tables | All 31 needed tables exist (sst, 18 quote, 12 pairs; v1 said 30, the correct sum is 31). The API reads only these via a compile-time allow-list; the other 15 public tables are not read. 12 forex utcmin3/utcmin6 tables have 0 rows. | R1 s4, queries.go, quotes/pairs repository.go |
| sst | 1143 rows, ends 2026-09-30 14:08 UTC. `max_ts - 30d` gives 873. Calendar Sept gives 870. `now()-30d` gives 0. | R1 s4 |
| Fixtures | Captured 2026-11-26: sst 1159, Sept 889. Live is now 1143 / 873 (data reloaded). Fixtures stale by 16. | R3 s5, R4 |
| Pipeline | 6 CSVs in `/home/admin/dashboard2/data/rows` (dir admin 775, files 644, mtime 2026-11-27 12:01:31). `wc -l` total 11281 vs FastAPI 11,266 (gap of 15 incl. 6 headers = 9 unexplained; UNVERIFIED reason). Two `*.bak_*` files in the folder. | R2 s1, R4 |
| Host | 4 vCPU, 15.8 GB RAM (about 11.4 GB available), no swap, 110 GB disk free, docker 28.4.0, compose 2.39.2, no Go on host. crypto_live 990 MiB, no memory limit, default OOM score. | R2 s2 |
| oasus-v2 | Compose project `oasus-v2`. VERIFIED from `docker compose ls`: config files `compose.yaml` + `compose.edge.yaml` (so the live COMPOSE_FILE is `compose.yaml:compose.edge.yaml`; api overlay not included). Checkout tag v0.1.2 clean. Image `oasus-web:v0.1.2` is the only web image. web on 127.0.0.1:3001, edge Caddy on 172.31.23.188:3000 (depends_on web healthy). web joined to dashboard2-network. | R2 s3-4 |
| Release tag | `compose.yaml` and `compose.api.yaml` both require `OASUS_RELEASE_TAG` (`:?` guard). `deploy/.env` does not hold it (scripts export it from `.release-current`). | deploy/compose*.yaml, ROLLBACK.md |
| Base images | golang:1.27.4-trixie and distroless static-debian13:nonroot reachable via `docker manifest inspect`; proxy.golang.org 200. Not present locally. | R2 s5 |
| API code | All 9 upstream paths the web calls exist in Go under `/api/v1`. 13 GET routes. `/health` liveness only, `/ready` pings DB. Both outside `/api/v1`. Quote routes in Go: `/crypto-test/{tz}` and `/pairs/{p}/history`; no `/crypto/{tz}`, no `/forex/{tz}`. | R3 s1, s3 |
| Overlay | Good hardening (nonroot, read_only, cap_drop ALL, no published port). DB password, user and host are passed as plain env vars (so they sit in Config.Env). No mem/cpu/pids limits, no oom_score_adj, no stop_grace_period, tmpfs unsized. Build file is `api/docker/Dockerfile` (context `../api`). | R3 s4, compose.api.yaml |
| Parity test | Only `TestV1ParityAgainstGoldenFixtures`; skips in CI. Go-vs-FastAPI parity never proven. | R3 s5 |
| Status | docs/PROGRESS.md: P5 NOT STARTED. ADR-D7, ADR-D9, ADR-D12, ADR-D15 PROPOSED. ADR-D13 DEFERRED. | R3 s6 |

## 3. Preconditions and gaps found

| # | Gap | Owner | Decision / resolution |
|---|---|---|---|
| G1 | No SELECT-only DB role. Shipping as `myuser` breaks ADR-D13. | Operator (superuser session) | Create `oasus_ro` (PD-1, C2). Blocker. |
| G2 | Postgres `ssl=off`; compose default `prefer` works but `require` fails. | Operator | `SSLMODE=disable` explicitly (PD-2). |
| G3 | compose.api.yaml has no mem/cpu/pids limits or oom_score_adj; VM has no swap and shares OOM killer with crypto_live. | Repo (Claude, PR) + operator approval | Add limits and `oom_score_adj` in repo, tag v0.1.3 (PD-6). Blocker. |
| G4 | Compose always adds the service name `api` as an alias on every network the service joins; no key removes it (from Compose knowledge, not tested; UNVERIFIED). So the v1 mitigation "remove alias on postgresdb_postgres" does not work. | Claude (read-only) | Accept the alias. Gate C6.0 on `docker network inspect postgresdb_postgres` showing no other member named or aliased `api`. Reach is limited by the `oasus_ro` role (PD-5). |
| G5 | No `stop_grace_period`; Go shutdown 15 s vs compose 10 s default. | Repo | Add `stop_grace_period: 20s`. |
| G6 | Healthcheck proves liveness only; wrong credentials, wrong rows dir (silent empty lists), SSL mismatch still look healthy. | Runbook | Explicit `/ready` and data-route GETs plus pipeline total 11,266 gate before the flip. Optional repo follow-up: healthcheck on `/ready`. |
| G7 | Rows dir read as uid 65532 not tested (modes 775/644 suggest OK). `*.bak_*` handling by the Go loader UNVERIFIED. | Claude (test run) | Test in group C3; gate on 6 charts and exact totals. |
| G8 | 9-row `wc -l` gap vs 11,266. | Claude | Parity uses the CSV parser (FastAPI vs Go), not `wc`. Document, no fix. |
| G9 | Fixtures 889/873 drift. | Claude | Oracle is live FastAPI at run time (A-B-A bracket). Fixtures not used as gate (PD-9). |
| G10 | `smoke.sh` mislabels healthcheck as `/ready`; `UPSTREAM_BASE` check hits `/crypto/newyork`, which Go lacks. | Repo | Do not point smoke.sh at Go API. Fix label in a follow-up. |
| G11 | Pipeline 13 columns (empty `DomainName`) vs FastAPI 12 (ADR-D15). | Operator | PD-8. |
| G12 | BFF sends no X-Forwarded-For; all users share one 600/min bucket keyed on web container IP. | Operator | PD-10. Gate: zero 429 in soak. |
| G13 | Whether pipelines drop/recreate tables (per-table grants lost) UNVERIFIED. | Operator answers; Claude re-checks | Operator states whether any loader DROPs/recreates the 31 tables. The soak reload (C11.1) re-checks `has_table_privilege` on all 31. Drives PD-1. |
| G14 | Which container owns 6 connections from 172.18.0.1; crypto_live networks; actual SCRAM connect from a postgresdb_postgres container: UNVERIFIED. | Claude | Connect test in C7.2 (api /ready). |
| G15 | Go RSS under load unknown; 256m cap is a guess. UNVERIFIED. | Claude | Measure in C8, adjust before the flip. |
| G16 | Go build duration/peak memory on VM UNVERIFIED; VM arch assumed amd64 UNVERIFIED. | Claude | `uname -m` in C0; capped builder (PD-7). |
| G17 | Tie-ordering in `grouped`, `%winner%` rule, float/timestamp byte parity, `created_at` format: UNVERIFIED. | Harness | Harness decides; allow-list only by operator decision (PD-8). |
| G18 | Env key names. VERIFIED: `deploy/env.example` lines 66-73 list OASUS_POSTGRES__HOST, __PORT, __NAME, __USER, __PASSWORD, __SCHEMA, __SSLMODE; `api/internal/config/groups.go` marks HOST, NAME, USER, PASSWORD required. | Operator | Operator edits real `.env`; Claude never opens it (R4). |
| G19 | Whether any non-web consumer hits `/crypto/{tz}`, `/forex/{tz}` or upstream `/health` is OPEN (recon). ADR-D9 default depends on it. | Claude (read-only log check) | New step C0.6; part of the pre-flip gate. |
| G20 | Session cookie Secure flag on VM UNVERIFIED (affects curl replay over http on :3001). | Operator | Login done by operator in browser. |
| G21 | `OASUS_RELEASE_TAG` is never set by the v1 runbook; commands abort, and a wrong value either builds web on the live host or mislabels the api image. | Operator (PD-16) | Tag decided up front; set inline in every compose command (section 5 rules). |
| G22 | Ambiguity of the compose file set; edge could become an orphan of a command. | Runbook | Use `compose.yaml:compose.edge.yaml:compose.api.yaml` in every command after C5; never `--remove-orphans`. |
| G23 | `nice`/`ionice` do not cap a BuildKit build (runs in dockerd/buildkitd). | Runbook | Capped builder or CI tarball (PD-7). |

## 4. Operator decisions

Each is genuinely the user's to make. Recommendations are mine; the user decides at /grill-me. Options are listed with the recommended one first.

**PD-1. DB role strategy**
- Question: Which database identity does the Go API use?
- Options: (a) create `oasus_ro` with explicit per-table SELECT on the 31 tables the Go allow-list reads; (b) create `oasus_ro` with an explicit 31-table grant plus `ALTER DEFAULT PRIVILEGES FOR ROLE myuser` (only if loaders DROP/recreate tables, G13; default privileges cover only tables myuser creates); (c) `pg_read_all_data`; (d) reuse `myuser` (superuser).
- Recommendation: (a). Role settings: `CONNECTION LIMIT 10`, `default_transaction_read_only=on`, `statement_timeout=10s`, `idle_in_transaction_session_timeout=15s`, `search_path=public`. `GRANT SELECT ON ALL TABLES` is no longer recommended: it exposes 15 unused tables and every future table.
- Why: least privilege, and the reason for the broader grant (recreated tables) was an unchecked premise (G13). Changed from v1 by council finding DB-4.

**PD-2. SSLMODE**
- Options: (a) `disable`; (b) leave `prefer`; (c) enable SSL on Postgres first.
- Recommendation: (a). Internal Docker bridge; (c) changes config of a DB crypto_live depends on; (b) silently depends on server behaviour.

**PD-3. Flip strategy**
- Options: (a) shadow run, diff gate, then one flip; (b) big-bang; (c) canary by route (BFF code change).
- Recommendation: (a). The only parity test never ran; flip and rollback stay one env var.

**PD-4. Keep or retire FastAPI**
- Options: (a) keep running untouched through the soak, retirement decided separately; (b) stop after soak; (c) retire at once.
- Recommendation: (a). It is the rollback target and the parity oracle.

**PD-5. api network exposure**
- Question: How does api reach Postgres?
- Options: (a) join `postgresdb_postgres`, host `postgres_container`:5432, accept that Compose adds the `api` alias there, gate C6.0 on a read-only network inspect showing no collision, never publish an api port; (b) host publish 172.18.0.1:6544 or the public IP like the old backend; (c) a dedicated new bridge network containing only api and postgres_container (needs a network change next to the DB, VM write).
- Recommendation: (a). Changed from v1: alias removal is not possible. The reach (pgadmin, nginx proxy) is mitigated by cap_drop ALL, distroless with no shell, and the SELECT-only role.

**PD-6. Resource limits**
- Options: (a) `mem_limit 256m`, `memswap_limit 256m`, `cpus 1.0`, `pids_limit 128`, `oom_score_adj 500`, `stop_grace_period 20s`; (b) tighter 128m; (c) none.
- Recommendation: (a), re-checked against measured RSS (C8). 256m is a guess (UNVERIFIED).

**PD-7. Build method on the live VM**
- Question: How is the image built without touching crypto_live?
- Options: (a) dedicated `docker-container` buildx builder on the VM with `docker update --cpuset-cpus 2-3 --memory 2g --memory-swap 2g` on the builder container; a cgroup OOM then kills the builder, never crypto_live; (b) build linux/amd64 in CI and `docker save | ssh oasusserver docker load` (image is tens of MB, UNVERIFIED; needs CI to export an artifact, UNVERIFIED); (c) build on the VM with `nice -n 19 ionice -c3` only (does NOT cap the build, not recommended); (d) build on the Mac (disk too tight, rejected).
- Recommendation: (a), with a manual RAM/load watch as a second guard; switch to (b) if the operator prefers no VM build at all. The buildkit image pull for (a) is a small VM pull (UNVERIFIED reachability).
- Why: v1 claimed nice/ionice capped the build. They only change the priority of the docker CLI client; the compile runs in dockerd/buildkitd on a 4 vCPU, no-swap host.

**PD-8. Accepted parity differences (allow-list)**
- Options: (a) item by item, starting from the minimal list (4xx body shape, Go-only headers); (b) all known items; (c) only 4xx body shape and headers, make Go match the rest.
- Recommendation: (a). 200 data responses byte-identical except items the operator names. Keep Go at 13 pipeline columns (ADR-D15) only if web zod accepts the extra field (UNVERIFIED), otherwise make Go emit 12.
- Candidate items: problem+json vs `{detail}` for 4xx; invalid date_filter 422 vs 200 success:false; `/sst` no slash 404 vs 307 (BFF keeps TRAILING_SLASH_PATHS); `created_at` format; pipeline 13 vs 12 columns; `%winner%` rule; children sort order; Go-only headers.

**PD-9. Parity oracle**
- Options: (a) live FastAPI at run time (873 / 1143 / 11,266), re-capture fixtures after soak; (b) re-capture fixtures first and use them.
- Recommendation: (a). Fixtures describe a database that no longer exists. (The ADR items are split out into PD-17.)

**PD-10. Rate limit / client IP**
- Options: (a) leave `TRUSTED_PROXIES` empty, accept shared bucket, gate zero 429; (b) BFF forwards X-Forwarded-For (code change); (c) raise the limit.
- Recommendation: (a) for P5.

**PD-11. Latency thresholds**
- Proposed (not measured): Go p95 <= FastAPI p95 x 1.25 and <= 800 ms for `pipeline/all`, 200 interleaved requests, 20 warm-up.
- Options: (a) accept, then replace with measured baselines; (b) tighten; (c) relax.
- Recommendation: (a).

**PD-12. Harness placement**
- Options: (a) separate one-shot container on `oasus-v2-internal` and `dashboard2-network`, removed afterwards; (b) exec into oasus-v2-web-1; (c) skip live harness (rejected by the gold standard).
- Recommendation: (a). Own IP, own rate bucket, fully reversible.

**PD-13. Maintenance window for the flip**
- Options: (a) agreed low-traffic window with operator present; (b) any time.
- Recommendation: (a). With PD-16 handled before the window, the flip is a seconds-long recreate of the existing web image only.

**PD-14. v2 candles scope**
- Options: (a) defer; (b) include now.
- Recommendation: (a).

**PD-15. Image pinning**
- Options: (a) pin both base images by digest in `api/docker/Dockerfile` as part of v0.1.3; (b) build with tags and record digests.
- Recommendation: (a). Digests resolved from the Mac with `docker buildx imagetools inspect` (no pull) and recorded in the PR description.

**PD-16. Release tag and web/edge images (new in v2)**
- Question: What is OASUS_RELEASE_TAG for this deploy, and how do web and edge get a v0.1.3 image?
- Options: (a) tag v0.1.3 for all services; if `git diff --stat v0.1.2 v0.1.3 -- web` is empty, `docker tag oasus-web:v0.1.2 oasus-web:v0.1.3` (and the same for edge only if its image is tagged by release, UNVERIFIED); no build of web; (b) tag v0.1.3 for all services and build web v0.1.3 before the window in the same capped builder, one service at a time; (c) keep v0.1.2 for web and use a separate tag for api (breaks single-tag traceability, not recommended).
- Recommendation: (a), falling back to (b) automatically if the diff is not empty. In all cases `up -d --no-deps --no-build web`, and abort C9 if `docker image inspect oasus-web:v0.1.3` fails. Never remove `oasus-web:v0.1.2` before the soak ends.

**PD-17. ADR items to accept before the flip (new in v2, split from v1 D9)**
- Each is an explicit yes/no: ADR-D7 (no realtime push, 30 s refetch), ADR-D9 (`/crypto/{tz}` and `/forex/{tz}` not ported, conditional on the C0.6 log check), ADR-D12 (migrations stay in new_main_dashboard/backend/migrations, API owns no table), ADR-D15 (pipeline columns, resolved by PD-8). ADR-D13 stays DEFERRED; its remediation is the `oasus_ro` role (PD-1).
- Options: (a) accept all four now, ADR-D9 subject to C0.6; (b) accept ADR-D7/D12/D15 and keep ADR-D9 open until C0.6 is read; (c) accept none; flip stays blocked.
- Recommendation: (a).

## 5. Step-by-step runbook

General rules:
- Never `docker compose down`, never `docker system/image/volume prune`, never `--remove-orphans`. Always `--no-deps` and name the service. Capture command output to the scratchpad. Stop at the first abort condition. Times are estimates (UNVERIFIED unless measured).
- Every compose command (C5 onward) carries all three of: `-p oasus-v2`, `OASUS_RELEASE_TAG=v0.1.3` (value per PD-16; for rollback the pre-flip tag `v0.1.2`), and `COMPOSE_FILE=compose.yaml:compose.edge.yaml:compose.api.yaml`. The live file set is VERIFIED as `compose.yaml:compose.edge.yaml`, so the edge stays inside the project and is never an orphan. Abbreviated below as `$C` = `OASUS_RELEASE_TAG=v0.1.3 COMPOSE_FILE=compose.yaml:compose.edge.yaml:compose.api.yaml docker compose -p oasus-v2`.
- Secrets (R4): never run a bare `docker inspect` or `docker compose config` on api or web. `Config.Env` and the rendered compose hold the DB password. Use `docker inspect --format` with an explicit field list that excludes Config.Env. To check env, list variable names only, or skip it. (A local `compose config -q` on the Mac in C1.2 is allowed with dummy values and no output.)

### Group C0. Baseline snapshot (read-only)

| Step | Command | Who | R16 | Expected | Abort | Rollback |
|---|---|---|---|---|---|---|
| C0.1 | `ssh oasusserver 'docker ps --format "{{.Names}} {{.Status}}"; docker stats --no-stream; free -m; uptime; df -h /; uname -m'` | CLAUDE-RO | read-only | crypto_live Up, load ~0.2, avail RAM ~11 GB, arch x86_64 | crypto_live not Up or load > 2 | n/a |
| C0.2 | `docker inspect crypto_live --format '{{.State.Status}} {{.RestartCount}} {{.State.StartedAt}} {{.HostConfig.Memory}}'` | CLAUDE-RO | read-only | running, RestartCount and StartedAt recorded | RestartCount changing | n/a |
| C0.3 | psql SELECT/SHOW: `select count(*) from pg_stat_activity; show max_connections; select count(*) from sst; show log_statement; show log_min_duration_statement; select 1 from pg_roles where rolname='oasus_ro';` | CLAUDE-RO | read-only | 25ish, 200, 1143, logging settings recorded, 0 rows for the role | counts far off; role already exists (run C2.1 rollback first) | n/a |
| C0.4 | GET FastAPI (127.0.0.1:3000 or backend direct): `sst/` (count 1143), `sst/zones` (Zone 1 = 1142), `sst/dates` (41 dates), the 30 per-day `sst/?date_filter=2026-09-01..30` summed (873, per-day list as in R4), and `pipeline/{c}?date_from=2026-09-01&date_to=2026-09-30&limit=5000` for the six charts (peth 2262, pbtc 1923, fxeth 1819, fxbtc 1714, aeth 1849, abtc 1699, total 11,266). Save the sha256 of each raw body to `baseline-before.txt` | CLAUDE-RO | read-only | numbers as listed | not matching R4 | n/a |
| C0.5 | `stat /home/admin/dashboard2/data/rows` and `ls -l` of the folder | CLAUDE-RO | read-only | 775 dir, 644 files | files not o+r | operator fixes perms (write, USER) |
| C0.6 | Read-only `docker logs` check of dashboard2-backend and the nginx proxy for requests to `/api/v1/crypto/`, `/api/v1/forex/` and the upstream `/health` from any client other than the oasus-v2 web container | CLAUDE-RO | read-only | no non-web consumer | a consumer exists: flip blocked until ADR-D9 is reconsidered | n/a |

Save the output as `baseline-before.txt`. This is the "before" side of the crypto_live health comparison.

### Group C1. Repo prep (local Mac and CI, no large images, no VM)

| Step | Command | Who | R16 | Expected | Abort | Rollback |
|---|---|---|---|---|---|---|
| C1.1 | Branch in the repo: add to `deploy/compose.api.yaml` limits (PD-6), `stop_grace_period: 20s`, tmpfs `size=16m,nosuid,noexec`; pin both base images by digest in `api/docker/Dockerfile` (`FROM golang:1.27.4-trixie@sha256:<digest> AS builder` at line 11, `FROM gcr.io/distroless/static-debian13:nonroot@sha256:<digest> AS production` at lines 57 to 59), digests resolved with `docker buildx imagetools inspect` from the Mac without pulling and recorded in the PR description, tag comment kept next to each digest (PD-15). No alias change (impossible, G4). | CLAUDE+GO (repo edit; separate task, user approval) | not VM | diff reviewed | tests red | revert branch |
| C1.2 | `cd api && go vet ./... && go test ./...` (if Go on Mac, UNVERIFIED; else rely on CI) and `docker compose -f compose.yaml -f compose.api.yaml config -q` with dummy values for the required vars (no pull, no build, no output) | CLAUDE+GO | not VM | pass | any failure | revert |
| C1.3 | PR, CI green (build and scan, not push), tag `v0.1.3` | USER merges and tags | not VM | CI green | red CI | delete tag before use |

### Group C2. Create DB role (operator, myuser session, interactive psql)

| Step | Command | Who | R16 | Expected | Abort | Rollback |
|---|---|---|---|---|---|---|
| C2.0 | Generate the password: `openssl rand -base64 32` (at least 32 random characters). Store it only in `deploy/.env` (mode 600) and the operator password manager. Never paste it into this chat. | USER | n/a | stored | n/a | n/a |
| C2.1 | `docker exec -it postgres_container psql -U myuser -d forex`, then one transaction: `BEGIN; CREATE ROLE oasus_ro LOGIN CONNECTION LIMIT 10; GRANT CONNECT ON DATABASE forex TO oasus_ro; GRANT USAGE ON SCHEMA public TO oasus_ro; GRANT SELECT ON sst, <18 quote tables>, <12 pairs tables> TO oasus_ro;` (table list generated from the Go allow-list, 31 names) `ALTER ROLE oasus_ro SET default_transaction_read_only=on; ALTER ROLE oasus_ro SET statement_timeout='10s'; ALTER ROLE oasus_ro SET idle_in_transaction_session_timeout='15s'; ALTER ROLE oasus_ro SET search_path=public; COMMIT;` then in the same session `\password oasus_ro` (SCRAM hashed client side, so no cleartext reaches psql history or the server log). If PD-1(b) was chosen, add the `ALTER DEFAULT PRIVILEGES FOR ROLE myuser IN SCHEMA public GRANT SELECT ON TABLES TO oasus_ro;` line. | USER | write (DDL) | each statement OK; role has no password until `\password` | any error (the transaction rolls back; precheck in C0.3 means a rerun is clean) | `DROP OWNED BY oasus_ro; DROP ROLE oasus_ro;` (seconds; DROP OWNED revokes the grants and default privileges the role holds in this database) |
| C2.2 | Verify (CLAUDE-RO, SELECT, no rolpassword): `select rolname,rolsuper,rolcanlogin,rolconnlimit from pg_roles where rolname='oasus_ro';` (super=f, login=t, limit=10); `select count(*) from information_schema.role_table_grants where grantee='oasus_ro' and privilege_type<>'SELECT';` (0); `select has_schema_privilege('oasus_ro','public','CREATE');` (f); `select count(*) from pg_auth_members m join pg_roles r on r.oid=m.member where r.rolname='oasus_ro';` (0); `select setconfig from pg_db_role_setting s join pg_roles r on r.oid=s.setrole where r.rolname='oasus_ro';` (the 4 settings); and `has_table_privilege('oasus_ro', <t>, 'SELECT')` over the 31 table names (all t) | CLAUDE-RO | read-only | as listed | any non-SELECT grant, CREATE=t, memberships, a table missing | as C2.1 |

### Group C3. Rows directory readability test

| Step | Command | Who | R16 | Expected | Abort | Rollback |
|---|---|---|---|---|---|---|
| C3.1 | `docker run --rm --user 65532:65532 --network none -v /home/admin/dashboard2/data/rows:/data/rows:ro --entrypoint ls oasus-web:v0.1.2 -l /data/rows` (local image; ephemeral container) | CLAUDE+GO | write (ephemeral container, no existing object touched) | 6 `*_V5_maincrypto.csv` plus 2 `.bak` listed | permission denied | operator `chmod o+rx` dir, `o+r` files (USER); container is `--rm` |

If `ls` is not in the image (UNVERIFIED), use `node -e` with `fs.readdirSync`.

### Group C4. Checkout and environment (VM writes, operator)

| Step | Command | Who | R16 | Expected | Abort | Rollback |
|---|---|---|---|---|---|---|
| C4.1 | `cd /home/admin/oasus-v2 && git fetch --tags && git checkout v0.1.3` | USER | write | clean checkout, `git status` clean | dirty tree | `git checkout v0.1.2` (1 s) |
| C4.1b | Decide the tag (PD-16): `OASUS_RELEASE_TAG=v0.1.3` for all services, exported inline in every compose command. | USER (decision) | n/a | recorded in the run log | n/a | n/a |
| C4.2 | Read `deploy/env.example` lines 66 to 73 (repo file, Claude may read it). Keys: OASUS_POSTGRES__HOST, __PORT, __NAME, __USER, __PASSWORD, __SCHEMA, __SSLMODE | CLAUDE-RO | read-only | key list | unknown `OASUS_*__*` key (unknown keys refuse boot) | n/a |
| C4.3 | Operator edits `deploy/.env` (R4: Claude never opens it). Copy to `.env.bak-20261128` first. Add: `OASUS_DB_NETWORK=postgresdb_postgres`, `OASUS_POSTGRES__HOST=postgres_container`, `OASUS_POSTGRES__PORT=5432`, `OASUS_POSTGRES__NAME=forex`, `OASUS_POSTGRES__USER=oasus_ro`, `OASUS_POSTGRES__PASSWORD=<operator types it on the VM only>`, `OASUS_POSTGRES__SCHEMA=public`, `OASUS_POSTGRES__SSLMODE=disable`, `OASUS_ROWS_DIR=/home/admin/dashboard2/data/rows`. Do NOT change `FRONTEND_OASUS_API_URL` yet. Mode 600. | USER | write | file saved, 600 mode | n/a | restore `.env.bak-20261128` (1 s) |

### Group C5. Build image on the VM (capped) and prepare web image

| Step | Command | Who | R16 | Expected | Abort | Rollback |
|---|---|---|---|---|---|---|
| C5.1 | Terminal B (read-only watch): `watch -n5 'docker stats --no-stream crypto_live; free -m; uptime'` | USER or CLAUDE-RO | read-only | stable | see abort | n/a |
| C5.2a | Create a dedicated capped builder: `docker buildx create --name oasus-build --driver docker-container --use`, then `docker update --cpuset-cpus 2-3 --memory 2g --memory-swap 2g buildx_buildkit_oasus-build0`, then verify `docker inspect -f '{{.HostConfig.Memory}} {{.HostConfig.CpusetCpus}}' buildx_buildkit_oasus-build0` (PD-7 a). Alternative PD-7 b: build in CI and `docker save \| ssh oasusserver docker load`, skipping C5.2a/b. | USER (or CLAUDE+GO) | write (new builder container and its state volume; no existing object touched) | limits shown as set | verify output shows no limit | `docker buildx rm oasus-build` and nothing else (never prune) |
| C5.2b | `cd /home/admin/oasus-v2/deploy && nice -n 19 ionice -c3 docker buildx build --builder oasus-build --load -f ../api/docker/Dockerfile --target production -t oasus-api:v0.1.3 ../api` (match any build args in compose.api.yaml; nice/ionice only a client-side extra, the cap is the builder's cgroup) | USER (or CLAUDE+GO) | write (image build; no container touched) | success in about 1 to 4 min (UNVERIFIED) | available RAM < 3 GB, load > 3 for > 30 s, crypto_live CPU sustained > 50 percent | Ctrl-C stops build; `docker image rm oasus-api:v0.1.3` (new image only) |
| C5.3 | `docker image inspect oasus-api:v0.1.3 --format '{{.Id}} {{.Size}}'` | CLAUDE-RO | read-only | small distroless image (tens of MB, UNVERIFIED) | huge size | remove new image |
| C5.4 | Web image for v0.1.3 (PD-16): `git diff --stat v0.1.2 v0.1.3 -- web` must be empty, then `docker tag oasus-web:v0.1.2 oasus-web:v0.1.3` (same for edge only if its image is tagged by release, UNVERIFIED). If the diff is not empty, build web v0.1.3 here with the same capped builder, one service at a time. Verify `docker image inspect oasus-web:v0.1.3` | USER (or CLAUDE+GO) | write (new tag on an existing local image) | image present | diff not empty and no operator build decision | `docker rmi oasus-web:v0.1.3` (removes the tag only; never remove v0.1.2) |

### Group C6. Start api alone (shadow, no user traffic)

| Step | Command | Who | R16 | Expected | Abort | Rollback |
|---|---|---|---|---|---|---|
| C6.0 | Read-only `docker network inspect postgresdb_postgres` (member list and aliases): no other member named or aliased `api` | CLAUDE-RO | read-only | only postgres_container, pgadmin_container, nginx_pgadmin_proxy | any member named `api` | stop; resolve with operator |
| C6.1 | Record web and edge container IDs (`docker inspect -f '{{.Id}}'`). Then `$C up -d --no-deps --no-build api` (never `up -d` without a service name: it recreates web through depends_on) | USER (or CLAUDE+GO) | write | api created, joins oasus-v2-internal and postgresdb_postgres | web or edge container ID changes | `$C stop api && $C rm -f api` (about 5 to 15 s) |
| C6.2 | `docker inspect api --format '{{.State.Health.Status}} mem={{.HostConfig.Memory}} oom_adj={{.HostConfig.OomScoreAdj}} pids={{.HostConfig.PidsLimit}} cpus={{.HostConfig.NanoCpus}} ro={{.HostConfig.ReadonlyRootfs}} capdrop={{.HostConfig.CapDrop}} secopt={{.HostConfig.SecurityOpt}} user={{.Config.User}} ports={{.NetworkSettings.Ports}} nets={{range $k,$v := .NetworkSettings.Networks}}{{$k}} {{end}}'; docker logs --tail 50 api` (never bare inspect; field rendering UNVERIFIED) | CLAUDE-RO | read-only | healthy, limits as PD-6, user 65532, no errors, no "ssl" or auth errors | auth failure, restart loop | stop api (C6.1 rollback) |
| C6.3 | `docker exec postgres_container ... select usename,application_name,client_addr,count(*) from pg_stat_activity group by 1,2,3` (SELECT) | CLAUDE-RO | read-only | oasus_ro connections 1 to 5, from the api container IP | oasus_ro > 5 or any superuser use by api | stop api |

### Group C7. Shadow parity harness (read-only GETs only)

| Step | Command | Who | R16 | Expected | Abort | Rollback |
|---|---|---|---|---|---|---|
| C7.1 | Create the one-shot container from the local `oasus-web:v0.1.2`, attach `oasus-v2-internal` and `dashboard2-network`, feed the dependency-free node harness over stdin (spec in recon-parity-method.md). Paced 5 req/s, concurrency 2, 61 s pause between latency phases. | CLAUDE+GO (fresh go; PD-12) | write (new ephemeral container, network attach of the new container only) | harness starts | node not on PATH (UNVERIFIED) | `docker rm -f <harness>` (1 s) |
| C7.2 | `/ready` and `/health` on `http://api:8080` from the harness | harness | read-only GET | 200 and 200 (proves DB SCRAM connect, closes G14) | `/ready` != 200 | stop api |
| C7.3 | Matrix over Go-served routes only, A-B-A bracket (FastAPI, Go, FastAPI). `/crypto/{tz}` and `/forex/{tz}` are removed from the Go run (recorded as FastAPI-only); the pair count is recomputed after removal (the v1 figure of about 530 is stale, UNVERIFIED new count). | harness | read-only GET | diff 0 for deterministic groups (excluding PD-8 allow-list); counts equal the FastAPI oracle (sst Sept 873, pipeline 11,266 with 1699/1849/1714/1819/1923/2262 per chart, Sept 6 = 36, Sept 8 = 58) | any data diff; any 5xx; any 429; A and B bracket mismatch (data drift: rerun) | n/a (read-only) |
| C7.4 | Quote groups, Go-served routes only: `/api/v1/crypto-test/{newyork,mexico,rio}` and `/api/v1/pairs/{p}/history?limit=20` for the 12 pairs, run last in the A-B-A bracket. Pass = status equal, key-set equal, time ordering holds on both sides, rows identical on the overlap (time <= min(newest A, newest B)), and the Mexico/Rio `time` offset vs newyork measured on A equals the offset on B (R4 line 72). Forex utcmin3/utcmin6 empty tables: both sides return empty arrays. | harness | read-only GET | as listed | status or key-set mismatch; offsets differ; Go non-empty vs FastAPI empty or reverse | n/a |

Output: `parity-report.json` and a short diff list in the scratchpad.

### Group C8. Performance, security and resource gates (before flip)

| Step | Command | Who | R16 | Expected | Abort | Rollback |
|---|---|---|---|---|---|---|
| C8.1 | Latency: 200 interleaved requests per endpoint, 20 warm-up, p50/p95 for FastAPI and Go | harness | read-only | thresholds from PD-11 | p95 over threshold | n/a |
| C8.2 | Resource: `docker stats --no-stream api crypto_live` during C7/C8.1; `docker inspect -f '{{.State.OOMKilled}} {{.RestartCount}}' api` | CLAUDE-RO | read-only | api RSS well below 256m (record peak); OOMKilled false; crypto_live unchanged | api > 80 percent of limit: raise limit via repo/tag, not on the fly | stop api |
| C8.3 | Security: `docker inspect api --format '<same explicit field list as C6.2>'` (read_only, caps, no-new-privileges, no published port); `ss -ltnp` shows no new listener; CI scan report (CI side); write denial proven by the full catalog check in C2.2 (no live write test is run) | CLAUDE-RO | read-only | all as designed | any published port | stop api |
| C8.4 | crypto_live health after: compare to C0.2 (RestartCount, StartedAt, CPU, memory) | CLAUDE-RO | read-only | identical RestartCount and StartedAt | any change | stop api first, investigate |
| C8.5 | Logs clean: `docker logs api --since 30m` has no error, panic, 429 | CLAUDE-RO | read-only | clean | error lines | stop api |

Gate to proceed: all of C7 and C8 pass AND C0.6 shows no non-web consumer of the routes Go lacks AND the operator has accepted PD-8, PD-9 and PD-17 (ADR-D7, ADR-D9, ADR-D12, ADR-D15) AND the council review of the parity report is complete.

### Group C9. The flip (maintenance window per PD-13)

Order is deliberate: web is recreated once, only after api is proven, using an image that already exists (no build in the window).

| Step | Command | Who | R16 | Expected | Abort | Rollback |
|---|---|---|---|---|---|---|
| C9.1 | Record web container ID, edge status, `curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3001/` (expect 401 or the app's unauthenticated response). Check `docker image inspect oasus-web:v0.1.3` succeeds | CLAUDE-RO | read-only | baseline; image present | image missing: abort the window | n/a |
| C9.2 | Operator edits `deploy/.env`: `FRONTEND_OASUS_API_URL=http://api:8080/api/v1` (previous value `http://dashboard2-backend:8000/api/v1`, saved in `.env.bak-20261128`) and `COMPOSE_FILE=compose.yaml:compose.edge.yaml:compose.api.yaml` (persisted so later commands keep edge and api in the project) | USER | write | edited | n/a | restore backup (1 s) |
| C9.3 | `cd /home/admin/oasus-v2/deploy && $C up -d --no-deps --no-build web` | USER (or CLAUDE+GO) | write | web recreated, healthy within about 10 to 30 s (UNVERIFIED); edge and api untouched | web unhealthy after 60 s | C10.1 |
| C9.4 | Confirm edge Caddy container ID unchanged; `docker logs web --tail 50` | CLAUDE-RO | read-only | no upstream errors | 5xx | C10.1 |
| C9.5 | Operator logs in to the BFF in a browser (password typed by hand), opens Set Story (Sept 2026), Single Story, a pairs page, pipeline page; checks Sept 6 = 36, Sept 8 = 58, sst Sept 873, pipeline 6 charts 11,266 | USER with CLAUDE-RO watching `docker logs` of api and web | read-only (browser) | matches FastAPI baseline numbers | any wrong number, blank chart, 4xx/5xx in logs | C10.1 |
| C9.6 | BFF replay through the web (BFF paths without `/v1`), rows 2 to 17 of the matrix only, one session cookie from a single operator login (login is rate-limited; no second attempt), paced at no more than 2 req/s (at most 120/min, leaving real users at least 480/min), `RateLimit-Remaining` watched and aborted below 300, each body compared with the A-oracle bodies captured in C7. Then confirm the `/sst` trailing-slash path still works (TRAILING_SLASH_PATHS={'sst'} is required). | harness (separate container) or USER | read-only GET | 200s, equal to FastAPI replay | any 429; Remaining < 300; any diff | C10.1 |
| C9.7 | 1-hour watch: api logs, 429 count, p95 via BFF, crypto_live unchanged vs C0.2, pg connection count | CLAUDE-RO | read-only | clean | any abort trigger in section 7 | C10.1 |
| C9.8 | After C9.5 passes: `printf 'v0.1.2\n' > .release-previous; printf 'v0.1.3\n' > .release-current` in the deploy dir so `scripts/rollback.sh` stays consistent | USER | write | files updated | n/a | rewrite the two files (1 s) |

### Group C10. Rollback (see section 7 for time)

| Step | Command | Who | R16 |
|---|---|---|---|
| C10.1 | Operator restores `FRONTEND_OASUS_API_URL=http://dashboard2-backend:8000/api/v1` and `COMPOSE_FILE=compose.yaml:compose.edge.yaml` (exactly, no brackets), then `OASUS_RELEASE_TAG=v0.1.2 COMPOSE_FILE=compose.yaml:compose.edge.yaml docker compose -p oasus-v2 up -d --no-deps --no-build web` (the `oasus-web:v0.1.2` image is kept until the soak ends) | USER | write |
| C10.2 | Leave api running (shadow) for diagnosis, or stop it with `$C stop api` (if the api file is dropped from COMPOSE_FILE, use the full `$C` form for api commands) | USER | write |

### Group C11. Soak and close-out

| Step | Command | Who | R16 | Expected | Abort | Rollback |
|---|---|---|---|---|---|---|
| C11.1 | Daily read-only checks for 7 days (section 6 soak criteria): api health/restart count, logs, memory, oasus_ro connection count, 429, crypto_live; on a loader reload day also `has_table_privilege` on all 31 tables | CLAUDE-RO (can be scheduled by the user) | read-only | all green | any trigger | C10.1 |
| C11.2 | Update `docs/PROGRESS.md` (P5 DONE) and ADR statuses ADR-D7, ADR-D9, ADR-D12, ADR-D13, ADR-D15 (repo, separate PR) | CLAUDE+GO | not VM | merged | n/a | revert |
| C11.3 | After soak: separate decision on FastAPI (PD-4) and v2 routes / ADR-D9 | USER | n/a | n/a | n/a | n/a |
| C11.4 | Rotation drill once during soak, and after any suspected exposure: (1) psql as myuser `\password oasus_ro`; (2) immediately edit `OASUS_POSTGRES__PASSWORD` in `deploy/.env` (copy to `.env.bak` first); (3) `$C up -d --no-deps --no-build api`; (4) CLAUDE-RO verifies `/ready` 200 and `pg_stat_activity` shows oasus_ro connections. Expected `/ready` 503 for under 30 s (pool reconnects at most every 30 min, so change DB and `.env` back to back). A mistyped password: run `\password` again. | USER + CLAUDE-RO | write | /ready 200 | /ready 503 for over 60 s | `\password` again |

## 6. Verification gates

Pre-flip gates (all required):
1. Parity: diff 0 across the 30-day window (2026-09-01 to 2026-09-30, anchored on max timestamp, never `now()`), counts equal the FastAPI oracle measured at run time (sst 873, pipeline 11,266, 6 charts, per-day counts as in R4), only PD-8 allow-list differences, A-B-A bracket stable, zero 5xx, zero 429. Scope is Go-served routes only; `/crypto/{tz}` and `/forex/{tz}` are recorded as FastAPI-only.
2. Pipeline gate: total 11,266 across 6 charts through Go before the flip.
3. Latency baseline: p50/p95 per endpoint recorded for both; Go within PD-11 thresholds.
4. Security: read_only rootfs, cap_drop ALL, no-new-privileges, user 65532, no published port, no new host listener; `oasus_ro` non-superuser, only SELECT grants, no CREATE on public, no role memberships, 4 role settings present (C2.2); CI image scan clean (CI-side); no bare `docker inspect` or `docker compose config` was run on api or web (only `--format` field lists).
5. crypto_live health unchanged before/after each group that touches the VM: RestartCount, StartedAt, CPU, memory, no new log errors.
6. Container limits applied and verified by `docker inspect --format` (PD-6); OOMKilled false; peak RSS below 80 percent of limit.
7. Logs clean for api and web for the window.
8. Postgres: connections from oasus_ro at or below 5, total well below 200.
9. C0.6 shows no non-web consumer of `/crypto/`, `/forex/` or upstream `/health`; PD-17 items answered.
10. `oasus-web:v0.1.3` exists locally before C9 starts.

One-week soak criteria (after the flip, FastAPI still running):
- 7 consecutive days with zero api restarts, zero OOMKilled, zero 5xx, zero 429, `/ready` 200 whenever probed.
- Daily parity spot-check (a small harness subset, A-B-A) equal; at least one real data reload observed and still equal, with grants re-checked.
- api memory peak below 80 percent of limit; p95 within PD-11 thresholds every day.
- crypto_live RestartCount and StartedAt unchanged; no crypto_live latency anomaly attributable to api (operator judgement).
- No user-reported discrepancy. Rotation drill (C11.4) done once.
Failing any one resets the soak or triggers rollback (operator decides).

## 7. Rollback

Rollback triggers (any one): wrong data seen, 5xx from api, 429 for real users, api OOMKilled or restart loop, crypto_live metric change, p95 over threshold for 10 minutes.

| Group | Rollback command | Time (estimate, UNVERIFIED unless measured) |
|---|---|---|
| C1 repo prep | revert branch or delete tag | minutes, no VM impact |
| C2 DB role | `DROP OWNED BY oasus_ro; DROP ROLE oasus_ro;` | seconds |
| C3 rows test | none needed (`--rm`) | 0 |
| C4 checkout and env | `git checkout v0.1.2`; restore `.env.bak-20261128` | about 2 s |
| C5 build | `docker buildx rm oasus-build`; `docker image rm oasus-api:v0.1.3`; `docker rmi oasus-web:v0.1.3` (tag only); never prune, never remove v0.1.2 | seconds |
| C6 api start | `$C stop api && $C rm -f api` | 5 to 15 s |
| C7 harness | `docker rm -f <harness>`; network attach disappears with it | 1 s |
| C9 flip | `.env` value back to `http://dashboard2-backend:8000/api/v1`, COMPOSE_FILE back to `compose.yaml:compose.edge.yaml`, `OASUS_RELEASE_TAG=v0.1.2 ... up -d --no-deps --no-build web`; rewrite `.release-*` files | about 15 to 40 s including a brief web blip |

Fastest user-visible rollback is C10.1 only; FastAPI was never touched, so nothing needs restoring there.

NOT reversible:
- The few seconds of web unavailability at each recreate (C9.3 and C10.1).
- Build cache growth and the Docker image layers pulled (small; no prune allowed).
- Postgres statistics and `pg_stat_activity` history; connection churn already caused.
- Log lines and CI/tag history (`v0.1.3` can be superseded, not erased from consumers that fetched it).
- Any 429 or error a real user already saw.
- The widened `postgresdb_postgres` membership while api exists (reversed by removing api, no residue).
- Anything on crypto_live: there must be none; that is the point of the gates.

## 8. Risk register

| # | Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|---|
| 1 | No swap plus shared OOM killer between api/build and crypto_live | Medium | Critical | api limits with `oom_score_adj` 500 (PD-6); build inside a capped builder container (cgroup OOM kills the builder, not crypto_live) or built in CI (PD-7); RAM watch as secondary guard |
| 2 | Build contends for CPU/IO with crypto_live and Postgres | Medium | High | builder pinned to `cpuset 2-3` and 2 GB; nice/ionice only a client-side extra; operator-chosen window; abort thresholds |
| 3 | api uses superuser or wrong credentials, breaks ADR-D13 | Low (with C2) | Critical | `oasus_ro` verified by the full C2.2 catalog check; check api sessions in C6.3 |
| 4 | Silent empty data (bad rows dir, perms) while health is green | Medium | High | C3 perms test; pipeline 11,266 gate; `/ready` plus data GETs |
| 5 | Parity differences hide in unverified areas | Medium | High | live A-B-A harness with strict diff; named allow-list only (PD-8) |
| 6 | Stale fixture (889) used as gate | Low | Medium | oracle is live FastAPI (PD-9) |
| 7 | `up -d` without service name recreates web unexpectedly | Medium | Medium | always `--no-deps <service>`; compare web and edge container IDs before and after C6.1 |
| 8 | Web recreate blip at flip | High | Low | window (PD-13), no build in the window (PD-16), seconds only |
| 9 | Shared 600/min bucket causes 429 for real users | Low | Medium | PD-10 gate zero 429; harness in separate container; C9.6 paced at 2 req/s with abort below 300 remaining |
| 10 | Graceful shutdown (15 s) killed at 10 s default | Medium | Low | `stop_grace_period: 20s` in v0.1.3 |
| 11 | Wider `postgresdb_postgres` reach (pgadmin, nginx proxy) and `api` alias collision (alias cannot be removed) | Low | Medium | alias collision checked with network inspect before C6.1 (C6.0); reach limited by the `oasus_ro` role; read-only distroless container |
| 12 | Pool of 5 plus oasus_ro limit 10 plus statement_timeout: slow query starves pool | Low | Medium | role timeout 10 s; pool hard-coded at 5; observe in soak |
| 13 | Pipelines recreate tables and drop grants | Unknown | Medium | operator answers G13; re-check `has_table_privilege` on 31 tables on every reload during soak; PD-1(b) only if confirmed |
| 14 | Base image tag drift or unreachable registry/GOPROXY at build time | Low | Medium | digest pinning in `api/docker/Dockerfile` (PD-15); manifest check immediately before build |
| 15 | Rows folder in-place write or mode change breaks reads; `.bak` files confuse loader | Low | Medium | gate on totals; daily soak check |
| 16 | Accidental prune or `down` removes `dashboard2-*:pre_*` rollback images | Low | High | explicit rule in runbook header |
| 17 | `smoke.sh` pointed at Go API gives false failure/pass | Medium | Low | documented; do not use for Go |
| 18 | Go-only headers (CSP/HSTS) reach browser via BFF passthrough | Low | Low | check in C9.5/C9.6 (UNVERIFIED behaviour) |
| 19 | Harness mis-scopes and touches existing containers | Low | Medium | new container only, `docker rm -f`, no `docker network disconnect` of existing members |
| 20 | VM architecture not amd64 | Low | Medium | `uname -m` in C0.1 before build |
| 21 | DB password printed into the session via `docker inspect` or `compose config` (R4 breach) | Medium | High | explicit rule: only `--format` field lists excluding Config.Env; gate 4 checks it was obeyed; password never in SQL text (C2.1) |
| 22 | Later use of `deploy.sh` (`up -d --remove-orphans`) or `rollback.sh` with a COMPOSE_FILE that lacks the api overlay removes api, or redeploys a stale tag | Low | Medium | C9.2 persists the full file set; C9.8 updates `.release-*`; do not run those scripts during the soak without checking COMPOSE_FILE |
| 23 | Missing OASUS_RELEASE_TAG aborts a command mid-window, or a wrong value triggers a web build on the live host | Medium (v1) | High | tag set inline in every command (PD-16); `--no-build`; C9.1 aborts if the web image is missing |
| 24 | Operator confuses plan decisions (PD-n) with repo ADR items (ADR-Dn) at /grill-me | Low | Medium | renamed in v2; PD-17 lists the four ADR items separately |

## 9. What this plan does not cover

- Retiring FastAPI, redis, or the old frontend (PD-4, separate decision).
- v2 routes and candles (PD-14), `/crypto/{tz}`, `/forex/{tz}` (ADR-D9).
- Fixing the empty forex utcmin3/utcmin6 data or the pipeline loader.
- Enabling Postgres SSL, changing pg_hba, or moving the DB.
- Rotating the myuser password (out of scope; only the oasus_ro rotation drill in C11.4).
- Adding XFF/trusted proxy handling to the BFF (PD-10 option b).
- CI parity automation with a seeded database (repo TODO), backups of Postgres, and monitoring/alerting stack.
- TLS and edge Caddy changes.
- Digest-pinning for web and edge images, and the `smoke.sh` fixes beyond noting them.
- Capacity planning beyond the single-VM soak; multi-user load testing.
- Incident response for crypto_live itself.

## 10. Timeline and effort

| Phase | Effort (estimate) | Notes |
|---|---|---|
| /grill-me on PD-1 to PD-17 | 1 to 2 h | operator time |
| C1 repo prep, PR, CI, tag | 2 to 4 h | Claude, then operator review |
| C0, C2 to C4 | 1 h | mostly operator typing |
| C5 build (capped builder) and C6 start | 30 to 45 min | plus window selection |
| C7 and C8 harness and gates | 2 to 3 h | includes council review of diffs |
| C9 flip with operator present | 30 to 60 min | |
| Soak C11 | 7 days elapsed, about 10 min/day | read-only checks, one rotation drill |
| Close-out docs | 1 h | |

Calendar: day 0 decisions, day 1 repo prep, day 2 VM deploy and shadow, day 3 flip (if all gates pass), day 3 to 10 soak, day 10 close-out. Any gate failure pauses the plan; there is no deadline pressure that justifies skipping a gate.
