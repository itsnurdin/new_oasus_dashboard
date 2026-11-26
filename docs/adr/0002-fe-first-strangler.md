# ADR 0002: Frontend first on the existing FastAPI, Go API second behind a frozen contract

- Status: Accepted (decision D2)
- Date: 2026-11-26

## Context

- Most user-visible defects live in the frontend: status loss when same-minute records collapse (fxeth 7-8 Sep
  2026-09-08 02:55 shows `None` instead of `regSVA #dePrio`), missing trading-day context, CSS `uppercase` on tokens,
  the wrong 13:00-17:00 zone rule, mixed clocks.
- The FastAPI contract is small and stable (14 GET paths, live OpenAPI = repo route set) and its trading-day window is
  already correct (`[D-1 17:00Z, D 17:00Z)`).
- Changing both tiers at once makes a parity difference undiagnosable (FE grouping vs Go SQL vs VM drift).

## Decision

1. P1-P4: build `web/` against the existing FastAPI through the BFF (`FRONTEND_OASUS_API_URL=http://dashboard2-backend:8000/api/v1`).
2. Freeze the v1 contract in `contracts/openapi.yaml` and capture golden fixtures read-only (P0/P1).
3. P5: build `api/` to reproduce every v1 200 body (semantic JSON equality) plus v2 endpoints, prove parity offline
   (fixtures) and live (dual-run diff), then flip `FRONTEND_OASUS_API_URL=http://api:8080/api/v1`.
4. FastAPI hotfixes are avoided; at most the winners filter (D8).

## Consequences

- Rollback at the backend swap is one env value and a `web` restart.
- Web mappers must turn v1 `success:false` (HTTP 200) into errors until Go serves problem+json.
- The v1 quirks (zone `''` leak, calendar dates list, winners filter) are reproduced by Go v1 and fixed only in v2.
