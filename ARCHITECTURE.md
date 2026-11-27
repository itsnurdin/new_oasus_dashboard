# Architecture

System overview of the OASUS dashboard v2. This file holds no rule; rules live in `CLAUDE.md`, `.claude/rules/` and the
ADRs in `docs/adr/`. Terms are defined in [CONTEXT.md](CONTEXT.md).

## 1. System context

```
HLOC candles -> A new_main_crypto -> B new_main_aqsingle (6 pipeline CSVs) -> C new_main_aqset_story (sst rows, local CSV)
             -> new_main_dashboard/backend/migrations (guarded SQL, user-run) -> VM Postgres table sst (database forex, schema public)
VM container crypto_live (System A live) -> VM Postgres forex *_result tables (every minute)

                  +---------------------------- VM oasusserver ---------------------------------------+
Browser --HTTP--> | web (Next.js, :3001 parallel run, :3000 after cutover)                             |
                  |   /api/* BFF --> FRONTEND_OASUS_API_URL                                            |
                  |                    P2-P4: dashboard2-backend:8000 (FastAPI, old stack network)     |
                  |                    P5+:   api:8080 (Go, compose network only, not host-published)  |
                  |                             |-> postgres_container:5432 sst + *_result (SELECT)|
                  |                             '-> /data/rows:ro  {chart}_V5_maincrypto.csv x 6        |
                  +-----------------------------------------------------------------------------------+
```

The dashboard computes no trading logic. It reads three sources:

| Source | Owner | Read by |
|---|---|---|
| table `sst` in database `forex`, schema `public` (Set Story, 1161 rows on 2026-11-26) | SQL migrations in `new_main_dashboard/backend/migrations/` | sst endpoints |
| `forex.*_result` (12 base tables x 3 timezone variants) | VM container `crypto_live` | market endpoints |
| `{chart}_V5_maincrypto.csv` x 6 (System B output) | repo A data, mounted read-only | pipeline endpoints |

## 2. Monorepo layout

```
web/         Next.js app (mars-frontend architecture)
api/         Go API (mars-backend architecture subset)
contracts/   openapi.yaml + fixtures/v1 (SSOT between web and api)
deploy/      compose project oasus-v2 + user-run scripts
docs/        adr/, runbooks/, PROGRESS.md, DECISIONS.md
scripts/     repo tools (capture-fixtures.mjs, verify-fixtures.mjs)
.github/     workflows web.yml, api.yml, contract.yml
```

Each tier builds, tests and ships alone. They share only the contract (ADR 0001).

## 3. Request flow

1. The browser loads a page from `web`. A Server Component reads URL state (nuqs loader), prefetches with the same
   query key the client uses and streams HTML with a `HydrationBoundary`.
2. Client components call service hooks (`services/<resource>/get-*.ts`). Hooks use `axiosClient` with
   `baseURL: '/api'`: the browser only ever calls its own origin (ADR 0003). A hook and its server prefetch
   (`prefetch.server.ts`) share one transport-agnostic `requests.ts`, so both fill the same query key. Types live in
   `src/types/<domain>`, zod schemas in `src/schemas/<domain>`, never in `services/`.
3. `app/api/[...path]/route.ts` passes every `/api/*` call to `proxyRequest()` (`lib/api/proxy.ts`): header stripping,
   body cap, upstream timeout, path-traversal guard, cross-site check. The upstream is `FRONTEND_OASUS_API_URL`,
   read only in `config/env.ts`. The value includes the version prefix (`http://dashboard2-backend:8000/api/v1`, later
   `http://api:8080/api/v1`), so the browser path `/api/sst/grouped` reaches upstream `/api/v1/sst/grouped`.
4. The upstream answers:
   - **P2-P4:** the existing FastAPI (`dashboard2-backend:8000`), v1 shapes, errors as `success:false` with HTTP 200.
     `services/*/mappers.ts` turn `success:false` into a thrown `ProblemError`.
   - **P5+:** the Go API (`api:8080`), byte-compatible v1 plus v2 `{data, meta}` endpoints; errors as RFC 9457
     `application/problem+json`.
5. zod schemas (`schemas/`) parse every payload at the boundary; mappers convert to domain types (`types/`), add the
   trading day, zone of day and chart id from `config/charts.ts` and `lib/trading-day.ts`.
6. Switching the backend is one env change and a `web` restart (rollback in seconds).

## 4. Web layering (`web/src`)

| Layer | May import | Never |
|---|---|---|
| `app/**/page.tsx` (server) | services query options, `lib/query`, route `search-params.ts` | `axiosClient` directly |
| `app/**/client.tsx`, `_components/` | service hooks, `components/`, `lib/`, `types/` | fetch/axios, env, path literals |
| `components/` | `components/ui`, `lib/`, `types/` | services |
| `services/<resource>/` | `lib/axios`, `lib/api`, `schemas/`, `types/`, `routes/api` | components |
| `lib/`, `config/`, `types/`, `schemas/` | each other (no cycles) | React components |

- `config/env.ts` is the only env reader. `config/behaviour.ts` holds feature flags. Nothing branches on `NODE_ENV`.
- Path literals live only in `routes/` (`routes.web.*`, `routes.api.*`).
- `config/charts.ts` holds the fixed chart order and the three naming schemes. `lib/trading-day.ts` is the only place
  that computes trading days and zones.
- Tests live in `web/tests/` (unit, contract, e2e), never in `src/`.

## 5. API layering (`api/`)

Layers bottom-up, adapted from the reference L0-L5 model:

| Layer | Packages | May import |
|---|---|---|
| L0 foundation | `internal/apperror`, `internal/authz`, `internal/config`, `internal/clock`, `internal/requestid` | stdlib only (config: env lib) |
| L1 storage | `internal/storage/postgres` | L0 |
| L2 transport | `internal/transport/{middleware,response,route,validation}` (everything that imports gin) | L0 |
| L3 modules | `internal/modules/{setstory/sst, market/pairs, market/quotes, pipeline/rows}` | L0, L2, L1 via declared interfaces |
| L4 api | `internal/api` (middleware order, `/health`, `/ready`, OpenAPI) | L0, L2 |
| L5 wiring | `internal/wiring` | everything |
| cmd | `cmd/server`, `cmd/healthcheck`, `cmd/exportopenapi` | L5 |

Module shape (all `kind: adapter`, read-only, no table owned):

```
handler/routes.go   typed route table (List / Read) -> handler.Service interface (declared by the handler)
service/            trading-day window, ordering, 6-chart fill, pair status rule -> service.Repository interface
repository/         parameterised SELECTs; table names only from a compile-time allow-list map
dto/                query structs with binding/default/description tags (validation + OpenAPI)
README.md           purpose, routes, data source, invariants
```

- The global middleware order is pinned by a test: RequestID -> ClientIP -> RequestLogger -> Recovery -> ErrorHandler
  -> SecurityHeaders -> CacheControl -> BodyLimit -> RateLimit (in-memory). Compression wraps the handler.
- `/health` is liveness and checks nothing external. `/ready` pings Postgres within 3 s and answers 503 problem+json.
- Config: `OASUS_<GROUP>__<KEY>` via caarlos0/env; unknown `OASUS_*__*` keys refuse boot; `Secret` redacts itself;
  `.env.example` lists exactly the declared keys (test).
- The DB role is SELECT-only (decision D13, deferred). The API never runs DDL or DML.

## 6. Deployment topology

Compose project `oasus-v2` on the VM, beside the old project `dashboard2` (see `deploy/compose.yaml`,
`docs/runbooks/deploy-vm.md`). `web` publishes one host port; `api` publishes none. Both run as non-root
(web uid 1001 on `node:24-alpine`; api uid 65532 on distroless static). Rollback is an env flip (backend) or a port
swap (frontend), documented in `deploy/ROLLBACK.md`.

## 7. Observability

- Go: slog JSON, one line per request (method, path, status, duration_ms, request_id); probes skipped; level from env.
  GORM slow-query log at 500 ms.
- Web: Next server logs; route `error.tsx` shows a copyable digest.
- Ops: `docker logs`, `deploy/scripts/smoke.sh`. No metrics stack (the reference has none).

## 8. What is deliberately absent

Redis (in-process cache and rate limit instead), WebSockets (dead in v1; SSE poll publisher later if wanted, D7),
auth beyond a planned single-operator gate (D6), goose migrations, modulegen, k8s manifests, the reference's IAM,
assistant, 3D, topology and catalogue generators.
