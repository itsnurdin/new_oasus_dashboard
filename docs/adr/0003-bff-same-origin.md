# ADR 0003: The browser calls only same-origin /api (BFF proxy)

- Status: Accepted
- Date: 2026-11-26

## Context

The deployed v1 bundle hardcodes the backend host (`<vm>:8000`) and calls it cross-origin under a permissive CORS list.
The API port is public, `/docs` and `/openapi.json` are public, and a host change needs a rebuild.

## Decision

Adopt the reference BFF pattern:

- `web/src/app/api/[...path]/route.ts` forwards every `/api/*` request to `proxyRequest()` in `web/src/lib/api/proxy.ts`
  (header stripping, body cap, upstream timeout, path-traversal guard, cross-site check).
- The upstream is the server-only env `FRONTEND_OASUS_API_URL`, read only in `web/src/config/env.ts`. No
  `NEXT_PUBLIC_*` API URL exists.
- `axiosClient` uses `baseURL: '/api'`; `axiosServer` (server-only) uses the env value directly for prefetch.
- The Go API is not published on the host; only `web` reaches it on the compose network.

## Consequences

- No CORS configuration is needed in v2 (the FastAPI `CORS_ORIGINS` list stops mattering after cutover).
- Switching or rolling back the backend is an env change.
- An auth gate (D6) can live in one place (`web/src/proxy.ts` + BFF checks).
