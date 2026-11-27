# Rules: web/ (Next.js)

Applies to every file under `web/`. Architecture: [ARCHITECTURE.md](../../ARCHITECTURE.md) section 4. Tokens:
`design-tokens.md`. Adapted from the reference frontend rulebook; only architecture and tooling rules are kept.

## Data layer

1. Components never fetch. They call a service hook from `src/services/<resource>/`. One file per operation
   (`get-sst-grouped.ts`): fetcher + private `queryOptions` + `useGet<Noun>`. Query keys live in `query-keys.ts`
   (no `'use client'`, so server pages import them).
2. The browser calls only `/api/*` (`axiosClient`, `baseURL: '/api'`). Server code uses `axiosServer` (server-only).
   The BFF `app/api/[...path]/route.ts` forwards to `FRONTEND_OASUS_API_URL`.
3. Every payload is parsed with a zod schema in `src/schemas/<domain>/` at the boundary, then mapped to a domain type in
   `src/types/<domain>/` by `mappers.ts`. v1 `success:false` becomes a thrown `ProblemError`.
4. `src/config/env.ts` is the only env reader. `src/config/behaviour.ts` holds flags. Never branch on `NODE_ENV`.
5. Path literals live only in `src/routes/`. TTLs live in `src/config/cache.ts`.
6. Query defaults live in `src/lib/query/defaults.ts`. Live pages (`/crypto-test`, `/single-story`) refetch every 30 s;
   no other page polls.

## Domain

7. Chart order, ids and the three naming schemes come only from `src/config/charts.ts`.
8. Trading-day and zone maths happen only in `src/lib/trading-day.ts` (`tradingDayOf`, `labelOf`, `zoneOf`), unit-tested
   on 16:59:59, 17:00:00, 00:59 and 01:00 ET (clock values as stored, D19).
9. Nothing hide: one row per clock minute (ET, D19) and one sub-row per sst record; never `first.status`, never dedupe, never drop a
   record the parser does not understand (render raw + marker). An empty chart renders "No data for <label>".
10. Every row shows `HH:MM` (ET, clock value as stored, D19) in the table with the chart. The row context ref, `title`
    and `aria-label` carry `chart · <label> · YYYY-MM-DD HH:MM ET`. Never write UTC for sst or pipeline times.
11. `aq_num` / `pips` null renders `—`, never `0`.

## Structure and style

12. Route folders: `page.tsx` (server: nuqs loader, prefetch, `HydrationBoundary`), `client.tsx`, `search-params.ts`,
    `_components/`, `_lib/`. URL state with nuqs (`history: 'replace'`, `shallow: true`).
13. Tables use the shared `components/data-table` (or `VirtualTable` for Pipeline). A `DataTable` is the only child of its
    card; the page scrolls, not the table.
14. Next 16: `proxy.ts` (not `middleware.ts`); `params` and `searchParams` are Promises; never wrap `redirect()` or
    `notFound()` in try/catch.
15. Biome formats (tabs, width 100, single quotes). kebab-case files. lucide `*Icon` exports only. No barrels in
    `services/`; one barrel per domain in `types/` and `schemas/`.
16. Tests live in `web/tests/` (unit, contract, e2e). Unit tests mock every backend call. e2e stubs `**/api/**` from
    `contracts/fixtures/v1` and runs axe.
