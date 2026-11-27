---
name: new-oasus-dashboard-patterns
description: Step-by-step patterns for new_oasus_dashboard - add a web page (Next.js route), a web service (TanStack Query + zod), an API endpoint (contract-first, v1 or v2), or a Go module (kind adapter, read-only) - with the verification loop. Use when adding or changing code under web/src, api/internal or contracts/ in this repo.
---

# new-oasus-dashboard-patterns

Rules behind these patterns: `.claude/rules/dashboard-web.md`, `.claude/rules/dashboard-api.md`,
`.claude/rules/design-tokens.md`, `CHECKLIST.md`. Write the failing test first in every pattern.

## 1. Add a page (web)

1. Path: add the literal to `web/src/routes/web.ts` (never inline it elsewhere) and the nav entry to
   `web/src/components/layout/nav-config.ts`.
2. Create `web/src/app/(dashboard)/<route>/`:
   - `search-params.ts`: nuqs parsers + `createLoader` (e.g. `day`, `zone`, `chart`); defaults normalise to `null`.
   - `page.tsx` (Server Component): `await searchParams`, load params, `getQueryClient()`, `prefetchQuery` with the
     service's query options, render `<HydrationBoundary state={dehydrate(qc)}><Suspense><Client/></Suspense>`.
   - `client.tsx` (`'use client'`): read URL state with `useQueryStates`, call `useGet<Noun>`, render states.
   - `_components/` (columns, toolbar, states), `_lib/` (pure helpers, unit-tested).
3. States: skeleton, `EmptyState` naming the trading day, error with problem title + retry (`error.tsx` exists at the
   group level).
4. Tests: unit for `_lib/`, e2e in `web/tests/e2e/<route>.spec.ts` stubbing `**/api/**` from `contracts/fixtures/v1`,
   with axe.

## 2. Add a service (web)

1. Contract check: the endpoint exists in `contracts/openapi.yaml`; run `bun run gen:api-types`.
2. `web/src/routes/api.ts`: add the backend path builder.
3. `web/src/schemas/<domain>/`: zod schema of the wire payload (v1 snake_case as delivered).
4. `web/src/types/<domain>/`: domain type (camelCase, chart id, trading day, zone of day).
5. `web/src/services/<domain>/` (no type or schema declarations here: they live in `src/types/<domain>` and
   `src/schemas/<domain>`):
   - `query-keys.ts`: factory `{ all, list(params), detail(id) }`.
   - `requests.ts`: transport-agnostic `request<Noun>(http, params)` (`routes.api...`, zod parse, map); the browser
     hook and the server prefetch share it, so both fill the same query key.
   - `get-<noun>.ts`: `get<Noun>` calling `request<Noun>(axiosClient, ...)`, `<noun>QueryOptions(params)` with
     `placeholderData: keepPreviousData`, `useGet<Noun>(params, config?)`.
   - `prefetch.server.ts` (`import 'server-only'`): `prefetch<Noun>(queryClient, params)` calling
     `request<Noun>(axiosServer, ...)`; the route `page.tsx` awaits it inside a `HydrationBoundary`.
   - `mappers.ts`: wire -> domain; v1 `success:false` -> `ProblemError`; derive `tradingDay`/`zoneOfDay` with
     `lib/trading-day.ts`; never drop a record.
6. Tests: `web/tests/unit/services/<domain>/` feeding the fixture JSON through schema + mapper (counts equal the
   fixture `count`).

## 3. Add an API endpoint (contract first)

1. Edit `contracts/openapi.yaml` (v2: `x-status: planned` until implemented, `{data, meta}` envelope, `Problem`
   responses). Keep the YAML subset (quoted strings, no anchors, no block scalars).
2. `make contract-lint` and `node scripts/verify-fixtures.mjs`.
3. v1 endpoint: capture or add fixtures (`scripts/capture-fixtures.mjs`, read-only GETs; ask before running it).
4. Go: add the DTO (`dto/`, binding + default + description tags), the service method (+ unit test), the repository
   query (+ integration test), the route in `handler/routes.go` (typed `route.List`/`route.Read`) with a handler test
   for success and each error status.
5. Regenerate web types; remove `x-status: planned` once served.

## 4. Add a Go module (read-only adapter)

1. Folder `api/internal/modules/<context>/<resource>/` with `handler/`, `service/`, `repository/`, `dto/`, `README.md`
   (purpose, routes, data source, invariants). Copy the shape of an existing module; no modulegen, no `model/`, no
   migration.
2. Interfaces are declared by the consumer: `handler.Service` in `handler/service.go`, `service.Repository` in
   `service/repository.go`.
3. Table names: a compile-time map in `repository/` keyed by a validated enum.
4. Wire it in `api/internal/wiring/wiring.go` (only wiring reads config); describe routes for OpenAPI.
5. Tests: handler tests with a service stub; service table tests (trading-day boundaries); integration tests behind
   `//go:build integration` against a throwaway `*test*` database.

## Verification loop

```bash
make check && make test && make contract && node scripts/verify-fixtures.mjs
```

Report the exact result lines. A UI change also needs screenshots in light and dark. Nothing in this loop touches
the VM.
