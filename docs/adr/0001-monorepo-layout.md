# ADR 0001: One monorepo with web/, api/, contracts/, deploy/

- Status: Accepted (user, 2026-11-26: repo `new_oasus_dashboard`, decision D3)
- Date: 2026-11-26

## Context

The reference stack keeps frontend and backend in two repositories (`mars-frontend`, `mars-backend`), each with its own
CI and deploy. OASUS has one operator, one VM and a small read-only API (14 GET paths). The frontend and the API must
agree on one contract during a strangler migration, and parity has to be checked against golden fixtures that both
sides read.

## Decision

One GitHub repository `itsnurdin/new_oasus_dashboard` with:

| Folder | Content |
|---|---|
| `web/` | Next.js app, reference frontend architecture |
| `api/` | Go API, subset of the reference backend architecture |
| `contracts/` | `openapi.yaml` (SSOT) and `fixtures/v1` |
| `deploy/` | compose project `oasus-v2`, user-run scripts |
| `docs/`, `.github/`, `.claude/`, `scripts/` | shared docs, CI, agent config, repo tools |

Each tier keeps the reference's own tooling (bun/Biome/Vitest in `web/`, go/golangci-lint in `api/`) and its own
Dockerfile. CI runs per tier with path filters. The SST migration flow stays in `new_main_dashboard` (D12).

## Consequences

- A contract change, the web types and the Go handler land in one commit and one review.
- CI must filter by path so a docs change does not run the Go suite.
- The repo must be registered in the hub `repos.json` and receive the `docs/workspace/` mirror (open TODO).
- Deviation from the reference (two repos) is deliberate: one operator, one release unit.
