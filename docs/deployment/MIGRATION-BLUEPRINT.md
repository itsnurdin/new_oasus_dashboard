# Migration blueprint: `new_main_dashboard` to `new_oasus_dashboard`

Persisted copy of the migration blueprint, so that any PC (including the deployment PC) can read it from the repo.
Fact-checked on 2026-11-26 (repo heads then: old dashboard `341c362`, reference frontend `5ff20bba`, reference backend
`88dd4def`); corrections from that fact-check are already applied here and win over earlier drafts.

This file holds the plan and the current-state facts. It does not hold rules or decisions:

| Need | Single source |
|---|---|
| Decisions D1-D18 and their status | [DECISIONS.md](../DECISIONS.md) (this file only links them) |
| Live phase status and dated log | [PROGRESS.md](../PROGRESS.md) |
| Bug register B1-B14, risk register R1-R14, `DASH-INC-001` | [RISKS-AND-BUGS.md](RISKS-AND-BUGS.md) |
| Target architecture (layers, request flow, topology) | [../ARCHITECTURE.md](../../ARCHITECTURE.md) |
| Tokens and component rules | [../DESIGN.md](../../DESIGN.md), [adr/0005-design-tokens-ciora.md](../adr/0005-design-tokens-ciora.md) |
| VM facts of 2026-11-27 | [reports/2026-11-27-p0-vm-facts.md](../reports/2026-11-27-p0-vm-facts.md) |
| Run / deploy / parity procedures | [runbooks/](../runbooks/) |

Paths are relative to the workspace root or to the named repo (R17). The VM address is `<VM host>` (the hub file
`docs/workspace/SERVER-AND-ACCESS.md` owns it). A claim not proven is marked UNVERIFIED.

---

## 1. Summary and recommendation

**Today:** a small, read-only dashboard. A React 18 / Vite 5 / Tailwind 3 SPA (5 working pages plus 1 stub) and a
FastAPI backend (14 GET routes counting `/` and `/health`, plus 4 dead WebSocket routes). Both serve one table that
matters (`sst`, the Set Story rows), 36 live `*_result` tables and 6 pipeline CSVs. The repo builds, but it is not what
the VM runs, the main page hides data, and the VM exposes its database and API to the internet.

**Target:** the reference stack (Next.js 16 / React 19 / TS / Tailwind 4 / shadcn base-nova / TanStack / BFF `/api`
proxy) in front of a Go modular-monolith API (gin, RFC 9457 problem+json, read-only), styled with the ciora.id tokens.
Layers and flow: [ARCHITECTURE.md](../../ARCHITECTURE.md).

**Strategy (D2, ADR 0002): strangler.** Frontend first on the existing FastAPI, then the Go API behind a frozen
contract. Reasons that still hold:

1. Most user-visible defects are frontend code. The backend trading-day window is already correct (D-1 17:00Z to D
   17:00Z, half-open).
2. The contract is small and stable (14 GET routes; the live OpenAPI equals the repo route set), so the Go port is a
   bounded job against golden fixtures.
3. One tier at a time keeps parity diagnosable.
4. The BFF makes the backend swap one env variable (`FRONTEND_OASUS_API_URL`), so rollback is seconds.
5. The data pipeline does not depend on the API language; the SST load flow stays as it is (section 8).

---

## 2. Current-state assessment (old dashboard)

### 2.1 Frontend: "builds, not trustworthy"

| Check | Result |
|---|---|
| Install and build | OK (Vite 5.4, one 302 kB chunk) |
| Lint | Fails: no ESLint config (48 problems with a temporary config) |
| Tests / types | None (no Vitest, no Playwright, no TypeScript) |
| Dependencies | 3 high npm advisories (axios, follow-redirects, form-data); ESLint 8 EOL; Node 18 EOL in the Dockerfile |
| Structure | `App.jsx` about 992 lines, no router (state switch), menu copied 5 times, `StatusBadge` copied 3 times, dead files, react-query and `useWebSocket` unused |
| Repo vs VM | Drift: the VM bundle differs from a local build and hardcodes the API host `<VM host>:8000` |

### 2.2 Backend contract (to preserve)

14 GET routes, a live OpenAPI that matches the repo route set. The per-endpoint decision is in section 3.2. Invariants
the new API keeps byte-compatible in v1:

- `ORDER BY timestamp DESC, id DESC` (KP-004); `glossary` is always an array; ISO timestamps with `+00:00`.
- Lowercased result-row keys (`mr`, `mc_id`, `aqgtatype`, ...); timezone suffixes `_utcmin3` (rio) and `_utcmin6` (mexico).
- Three pair-naming schemes: `amarket-*` (sst), `amarkets-*` (history), `peth|pbtc|fxeth|fxbtc|aeth|abtc` (pipeline).
  The history map has 12 keys (`poly-ethusd` and `poly-btcusd` are the peth/pbtc history pairs); it is encoded and
  tested in `web/src/config/charts.ts`.
- Backend size: 1282 non-blank Python lines (an earlier "984" figure could not be reproduced).

### 2.3 Live drift and data facts

- Containers were built 2026-11-21 from a VM folder that is not a git checkout. Five files differ from the repo
  (`pipeline.py`, `sst.py`, `config.py`, `docker-compose.yml`, `PipelineDataPage.jsx`). Detail and the verdict "repo is
  a superset of the VM build" are in the [P0 VM facts report](../reports/2026-11-27-p0-vm-facts.md).
- Counts move with each `sst` load: use `INDEX.json.snapshot` in `contracts/fixtures/v1/` as the reference, never a
  number copied into a doc (`sst` 1161 rows and Sept 891 on 2026-11-26; 1159 and 889 after the 2026-11-27 loads).
- Pipeline Sept total 11,266 (pbtc 1923; the repo docs said 11,265; cause UNVERIFIED). The VM serves 12 columns.
- `/forex/{mexico,rio}` and `/crypto-test/{mexico,rio}` answer almost empty (data side, UNVERIFIED cause).
- `:3000/health` returns the SPA HTML (nginx proxies only `/api` and `/ws`).
- Latency: the earlier figures (5.5 s, 2.3 s, 5.75 s) were NOT reproducible. One sample on 2026-11-26 gave
  `/sst/dates` 232 ms, `/sst/zones` 541 ms, month `pipeline/all` 9,349 ms. Latency varies a lot; see the P5 gate.
- Not mapped in the first draft and now known: Redis client (`CACHE_TTL`), a `GEMINI_API_KEY` setting, APScheduler,
  prometheus-fastapi-instrumentator and python-socketio are in the old backend. v2 uses none of them (D14 for Redis).
- Old CORS (`CORS_ORIGINS`, ports 3000/5173) is unnecessary in v2: the BFF is same-origin (ADR 0003).

### 2.4 Bugs

The ranked register B1-B14 with evidence is in [RISKS-AND-BUGS.md](RISKS-AND-BUGS.md). The headline defects: status
loss in Set Story (first status of a minute wins), an always-empty winners view, errors as HTTP 200 `success:false`,
no auth, public database/API ports, a credential in git history.

---

## 3. Feature parity matrix

Legend: **keep** = same behaviour; **fix** = keep the feature, correct the defect; **drop** = not ported.

### 3.1 Pages (5 working pages plus 1 stub)

| Old page / feature | Old file | New route | Status | Notes |
|---|---|---|---|---|
| Crypto Set Story (default) | `pages/CryptoSetStoryType2.jsx` | `/set-story` | fix | URL state `?day=&zone=&chart=`; 6 charts in fixed order with "No data"; one sub-row per sst record (no merge); all 13 fields; day context on every row; tokens verbatim |
| Zone tabs | same | `_components/zone-tabs.tsx` | fix | Per-tab counts from the zones payload; `''` is not a tab (D10) |
| Date picker | same | trading-day picker | fix | Labels "7-8 Sep (2026-09-08)"; only days with data; latest default; days derived from timestamps (D10) |
| Stat cards | same | stat strip | keep | Charts with data, rows, status counts, UTC clock |
| Search / Filter buttons | same (dead controls) | toolbar | fix | Implemented: text search, status-class filter, chart filter |
| "Forex Set Story" (winners) | `pages/CryptoSetStory.jsx` | `/set-story/winners` | fix (flagged) | Always empty today (old tokens). Hidden behind the `winners` flag until the user defines "winner" (D8) |
| Crypto Test | `pages/CryptoTestPage.jsx` | `/crypto-test?tz=&chart=` | fix | Correct zone rule (PreZone 17:00-00:59, PostZone 01:00-16:59 UTC; old 13-17 NY rule was wrong); refetch 30 s on this route only (D7); tz display per D16 |
| Single Story (pair) | inline `App.jsx` | `/single-story/[chart]` | fix | Hero = latest row (MR and MC id, cross and route, latest signal, NY clock); start/end date filters kept; `limit` honoured (old `Math.min(20)` bug); no hardcoded "BTC/LIVE/ACTIVE" |
| Pipeline Data | `pages/PipelineDataPage.jsx` | `/pipeline?chart=&from=&to=` | fix | Tabs with counts; dynamic columns (D15); sticky header; typed sort; virtualized; query keyed by params (no stale merge); 5000-row notice |
| Trading Diagrams | inline `App.jsx` | none | drop | Stub, backlog only |
| "Log Out" (no handler) | `App.jsx` | account menu | fix | Real only with the D6 password gate |
| Market Views menu | `App.jsx` | data-driven nav | fix | Menu no longer copied 5 times |
| Health | `api.js` (returned HTML) | `/api/health` (web) | fix | Upstream `/health` and `/ready` behind it |

### 3.2 Endpoints (14 v1 GET routes plus 4 WebSocket routes)

| Old endpoint | P2-P4 (FastAPI upstream) | P5+ (Go) | Status |
|---|---|---|---|
| `GET /` and FastAPI `/docs` | not used | none | drop (the Go API serves `/health` and `/ready`) |
| `GET /health` | not used (returns old shape) | `/health` liveness plus `/ready` DB ping | fix |
| `GET /api/v1/sst/?zone&date_filter&pair` | via BFF | `modules/setstory/sst` `List` | keep (byte-compatible 200); document the `pair` filter although the old FE never sends it |
| `GET /api/v1/sst/grouped` | via BFF | same module | keep (always 6 pairs in gsheet order; empty pair = `{records:[],count:0,status:"None"}`) |
| `GET /api/v1/sst/winners` | via BFF, behind the flag | same module | fix / flagged (D8) |
| `GET /api/v1/sst/zones`, `/sst/dates` | via BFF | same module | keep, plus v2 `trading-days` (D10); v1 keeps `OR zone=''` for parity |
| `GET /api/v1/pairs/list`, `/pairs/{pair}/history` | via BFF | `modules/market/pairs` | keep (limit up to 1000) |
| `GET /api/v1/crypto-test/{newyork,mexico,rio}` | via BFF | `modules/market/quotes` | keep |
| `GET /api/v1/crypto/{tz}`, `/forex/{tz}` | not called | not ported unless a consumer exists | drop by default (D9; check logs read-only first) |
| `GET /api/v1/pipeline/all`, `/pipeline/{pair}` | via BFF | `modules/pipeline/rows` (CSV adapter, mtime cache) | keep (limit up to 5000) |
| `WS /ws/*` (4 routes) | none | none | drop (D7); SSE poll publisher only if later wanted |

v2 additions (new FE only, `{data, meta}` envelope): `GET /api/v2/sst/trading-days`, `GET /api/v2/sst/day/{day}`,
`GET /api/v2/sst/zones`. They are in `contracts/openapi.yaml` as planned paths. Until the Go API exists the FE derives
the same fields in `mappers.ts`.

Error model change: the old API answers HTTP 200 `success:false` and leaks `str(e)`. Go answers RFC 9457
`application/problem+json` with real status codes (422 bad `date_filter`, 400/404 unknown pair or tz, 503 DB down, 504
deadline). Interim, the BFF mappers turn `success:false` into a thrown `ProblemError`.

Not carried over: the local CSV viewer workflow (`docker-compose.local.yml`, DB-less Pipeline Data) is covered by the
mock API of D18 (`scripts/mock-api.mjs`); see [runbooks/local-dev.md](../runbooks/local-dev.md).

The do-not-port list of dead old files is in [../ARCHITECTURE.md](../../ARCHITECTURE.md) section 10.

---

## 4. Target architecture (summary)

Do not duplicate: [ARCHITECTURE.md](../../ARCHITECTURE.md) holds the layers (web table, API L0-L5), request flow, topology
and observability; [adr/](../adr/) holds the reasons. In one paragraph:

One repo `new_oasus_dashboard` (D3, ADR 0001): `web/` (Next.js, BFF same-origin, ADR 0003), `api/` (Go, read-only, owns
no table, ADR 0004), `contracts/` (hand-written OpenAPI 3.1 plus golden fixtures, SSOT between the tiers), `deploy/`
(compose project `oasus-v2`, user-run scripts, D11), `docs/`. The API reads `sst` and `*_result` from the VM Postgres
and the six pipeline CSVs read-only. No auth in the API; a single-operator password gate lives in the BFF (D6). Config
is env only (`OASUS_<GROUP>__<KEY>` for Go, `FRONTEND_OASUS_*` for web). Realtime is none in v1 (D7). Redis is not used
(D14). CI is GitHub Actions (`web.yml`, `api.yml`, `contract.yml`); the reference's GitLab CI is ported, not copied.

Contract-first rule: `contracts/openapi.yaml` describes the v1 paths exactly as they are today. Fixtures in
`contracts/fixtures/v1/` are golden responses captured read-only from the live FastAPI. The Go API must reproduce 200
bodies byte-for-byte after key-order normalisation.

Design: the ciora.id tokens of ADR 0005 / [DESIGN.md](../../DESIGN.md) (D1). The first draft's candidate token set was
replaced; do not use it.

---

## 5. Phased roadmap

Effort: S up to 3 days, M 1-2 weeks, L 3 weeks or more (one developer with Claude). Live status is in
[PROGRESS.md](../PROGRESS.md); this table is the plan.

| Phase | Status (2026-11-27) |
|---|---|
| P0 Baseline and safety | **DONE** |
| P1 Contract and design system | **DONE except** the first GitHub CI run and the user's screenshot approval |
| P2 to P7 | Not started (P7 deferred to the last session, D13) |

### P0 Baseline and safety (S) - DONE

- Deliverables: repo created and registered in the hub as the sixth required repo (D17); golden fixtures captured
  read-only as a dated snapshot; VM drift and read-only facts documented; decisions recorded.
- Exit gate: fixtures committed with a manifest; drift documented; decisions in `docs/`. Met (see PROGRESS).
- Rollback: not applicable (no VM write).

### P1 Contract and design system (M) - DONE except CI run and screenshot approval

- Deliverables: `contracts/openapi.yaml` (v1 exact plus v2 planned); `web/` scaffold (Next 16, Biome, Vitest,
  Playwright, CI workflows); `tokens.css` and `globals.css`; shadcn base; shell (sidebar, header, theme, UTC clock);
  `TokenPill`, `GlossaryLine`, `StatusBadge`, `ChartBadge`, trading-day picker with unit tests; `api/` scaffold.
- Exit gate: CI green; contrast test passes; fixtures validate against the contract; user approves screenshots in light
  and dark.
- Open: the first GitHub CI run and the user's screenshot approval (see PROGRESS for the cleanup list).
- Rollback: a rejected look changes only `tokens.css`.

### P2 Set Story on the new FE, FastAPI upstream (M)

- Deliverables: BFF proxy to the old backend; sst services; `/set-story` with sub-rows, day context, zone tabs, toolbar;
  `success:false` mapped to an error state; e2e over all Sept days from fixtures.
- Exit gate: Playwright: rendered sub-rows per day and chart equal the fixture counts (sum equals
  `snapshot.sstSeptTotal`); fxeth 7-8 Sep 02:55 shows 3 statuses including `#dePrio`; axe clean.
- Rollback: local only.

### P3 Remaining pages (M)

- Deliverables: `/single-story/[chart]`, `/crypto-test`, `/pipeline` (virtualized, dynamic columns, typed sort), winners
  behind the flag (D8), password gate (D6).
- Exit gate: the parity checklist of section 3 is ticked (create it as a file at the start of P3); pipeline Sept total
  equals the live total (`snapshot.pipelineSeptTotal`).
- Rollback: local only.

### P4 Parallel run on the VM (S)

- Deliverables: compose project `oasus-v2`, `web` on `:3001` joined to the old stack network; user-run deploy from a git
  tag (D11). Every VM write needs the user's fresh "go" (R16).
- Exit gate: the user validates Set Story day by day (1-30 Sep) against the gsheet and Lucid with the new FE; the delta
  list of section 7 is signed off; one week without issues.
- Rollback: `docker compose -p oasus-v2 down` (the old stack is untouched); see `deploy/ROLLBACK.md`.

### P5 Go API (M, up to L if quotes or pipeline edge cases bite)

- Deliverables: modules sst, pairs, quotes, pipeline; problem+json; `/health` and `/ready`; contract and byte-parity
  tests against fixtures; integration tests with a seeded database; `api` deployed on the `oasus-v2` network with no
  host port; live parity harness (same GETs against FastAPI and Go on the VM, diff 0 for all Sept days); then flip
  `FRONTEND_OASUS_API_URL`.
- Exit gate: parity diff 0 (200 bodies) across fixtures and live; **p95 latency better than a measured FastAPI
  baseline** (measure the baseline per endpoint in P5, same host, same day; the 2026-11-26 samples above are only a
  hint, and the old "under 500 ms" gate is already met by FastAPI for `/sst/dates`); Trivy and hadolint clean; one week
  on the Go upstream.
- Rollback: set the env back to the old backend and restart `web` (seconds).

### P6 Cutover and decommission (S)

- Deliverables: `web` takes `:3000`; old frontend and backend stopped (images and compose dir kept 30 days); `:8000`
  unpublished; hub SSOT updated (`SERVER-AND-ACCESS.md`, `WORKSPACE-MAP.md`, `DEPLOYMENT-PLAN.md`, START-HERE table) and
  mirrors synced.
- Exit gate: `:3000` serves v2; old ports closed; smoke green; SSOT synced.
- Rollback: restart the old compose project and swap ports back (`deploy/ROLLBACK.md`).

### P7 Hardening, user-run (S-M) - deferred to the last session (D13)

- Deliverables: rotate the DB password and remove the literal from the VM `config.py`; SELECT-only DB role for the API;
  close `:6544`, `:5050`, `:8000`, `:6379` to the public; optional SSE poll publisher; retire `dashboard2-redis`;
  optional move of the migrations folder (D12).
- Exit gate: `DASH-INC-001` closed by its re-runnable checks ([RISKS-AND-BUGS.md](RISKS-AND-BUGS.md)).
- Rollback: each change has its own backup, dry-run and "go" (R16, R7).

---

## 6. Tooling: adopt and drop

Versions are pinned in `web/package.json` and `api/go.mod`; those files are the record, not this document. What was
adopted and what was deliberately not is in [ARCHITECTURE.md](../../ARCHITECTURE.md) section 9 ("Not adopted from the reference (and why)").

Two corrections from the fact-check worth keeping: the reference mixes two bun versions (Dockerfile versus CI) and two
golangci-lint versions (Makefile versus CI), so pin each tool in exactly one place; and the reference's CI is GitLab and
its deploy is Kubernetes, so the GitHub Actions workflows here are a port.

---

## 7. Cutover plan

1. **Parallel run.** Old stack stays on `:3000` and `:8000`; the new `web` runs on `:3001` (P4). Later the Go API sits
   behind the same `web` (P5). Nothing in the old stack changes until P6.
2. **Data parity (three levels, procedure in [parity-check.md](parity-check.md)).**
   - API level: byte diff FastAPI versus Go for every endpoint and every date in `/sst/dates`, plus pipeline Sept per
     chart.
   - UI level: Playwright against the VM URL (read-only) asserts that rendered sub-rows per chart and day equal the API
     `count`.
   - Old FE versus new FE: the new FE shows **more** status detail by design. A script generates the **delta list** of
     merged minutes whose records carry different statuses, and the user signs it off. Known examples (UTC, trading
     day in brackets; confirm each with the script before relying on it):
     - fxeth 7-8 Sep 02:55: `FrA1-cMR AC` None, `cMRE-Landing` None, `regSVA` `#dePrio` (old FE shows `None`; the
       regression anchor, `sst` ids 31976, 31977, 31978);
     - peth 7 Sep 22:21; fxeth 8 Sep 00:02; fxbtc 8 Sep 01:07; abtc 8 Sep 01:07; aeth 8 Sep 03:22.
3. **Fixtures are a snapshot.** If an `sst` load happens between capture and parity runs, re-capture with
   `scripts/capture-fixtures.mjs` and compare to `INDEX.json.snapshot` (the P0 report explains the 2026-11-27
   re-capture). A count mismatch caused by a new load is not a parity failure.
4. **Go / no-go.** The user's explicit "go" for the port swap (a VM write, R16). Preconditions: P4 and P5 gates met, delta
   list signed, rollback rehearsed on paper.
5. **Rollback triggers.** Any parity mismatch; a 5xx rate above zero in an hour of normal use; user rejection.
   Action: env flip (backend) or port swap (frontend), both in `deploy/ROLLBACK.md`.
6. **Decommission.** Keep old images and compose dir 30 days after P6.

---

## 8. What stays unchanged

- **The SST load flow stays in `new_main_dashboard/backend/migrations/`** (D12): generators from System C, audits, the
  migration tests, and the runbook `Progress/13c-SST-LOAD-FROM-SYSTEM-C-RUNBOOK.md`. The flow is: generated `.sql`,
  preview CSV and dry-run SQL, then the audit, then the user runs `psql -v ON_ERROR_STOP=1` through
  `docker exec -i postgres_container psql` after backup, dry-run and a fresh "go" (R16, R7).
- **Migration numbering** continues where the hub `DEPLOYMENT-PLAN.md` says (see that file for the next number; do not
  copy it into this repo). Migration 036 is never applied; the legacy `run_migrations.*` runners are never run
  (KP-010).
- Neither the new FE nor the Go API writes to the database. A newly loaded day appears in v2 automatically (Set Story
  `staleTime` plus refetch on focus).
- The old repo keeps its `.claude` tooling until retirement; v2 has its own rules, skill and hooks.

---

## 9. Open decisions

Status of D1-D18 lives only in [DECISIONS.md](../DECISIONS.md). As of 2026-11-27 the PROPOSED ones that gate later phases
are D4 (package manager), D7 (realtime), D9 (unused endpoints), D12 (migrations home), D14 (Redis) and D15 (pipeline
columns); D13 (security remediation) is DEFERRED to the last session.

## 10. Items still UNVERIFIED

- Files inside the running old images (`docker exec` was not used).
- The VM `config.py` credential value (not opened; R4).
- Whether any consumer outside the FE uses `/crypto/{tz}` or `/forex/{tz}` (D9).
- The cause of the pipeline pbtc +1 row.
- Whether an OpenAPI response validator library fits the Go tests (not in the reference).
- The first GitHub CI run and the Go / Docker / e2e gates on a Linux host (P1 open item).
