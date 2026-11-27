# new_oasus_dashboard

Next-generation OASUS dashboard. It replaces `new_main_dashboard` (React 18 / Vite SPA + FastAPI) step by step with a
strangler migration: the new frontend ships first on top of the existing FastAPI, then a Go API takes over behind a frozen
contract. The architecture, folder layout, scripts and tooling follow the reference stack (Next.js frontend, Go modular
monolith backend); the UI uses a ciora.id-derived token set (own tokens, no copied brand assets).

The dashboard computes no trading logic. It shows the Set Story table `sst` (database `forex`, schema `public`), the live `*_result` tables and the
System B pipeline CSVs for the six charts `peth, pbtc, fxeth, fxbtc, aeth, abtc` (always in that order).

## Layout

```
web/         Next.js 16 app (bun, Biome, Tailwind 4 @theme tokens, shadcn base-nova, TanStack Query/Table, nuqs, zod)
api/         Go API (gin, GORM + pgx, RFC 9457 problem+json, caarlos0/env, slog, /health + /ready); read-only
contracts/   openapi.yaml (v1-compatible contract + planned v2) and fixtures/v1 (golden JSON captured read-only)
deploy/      VM compose project `oasus-v2`, env names, user-run deploy/smoke/rollback scripts
docs/        ADRs, runbooks, PROGRESS.md, DECISIONS.md
scripts/     repo-level tools (fixture capture and verification)
.github/     CI workflows (web, api, contract), dependabot, PR template
.claude/     Claude Code settings, rules, reviewer agent, patterns skill
```

The SQL load flow into the VM table `sst` (`new_main_dashboard/backend/migrations/`, next number in its README) stays in
`new_main_dashboard`. Neither `web/` nor `api/` writes to any database.

## Quickstart

Prerequisites: bun (version pinned in `web/package.json` `packageManager`), Go (version in `api/go.mod` `toolchain`),
Node 22+ for the repo scripts, Docker for the image checks. `make` is optional: every target in `Makefile` is a plain
command you can paste.

```bash
make setup                 # bun install (web) + go mod download (api)
make dev-web               # Next dev server on :3000; the BFF proxies /api to FRONTEND_OASUS_API_URL
make dev-api               # Go API on :8080 (needs OASUS_POSTGRES__* in api/.env; see api/.env.example)
make check                 # biome + typecheck (web), gofmt + vet + golangci-lint (api)
make test                  # vitest (web) + go test -race (api)
make contract              # lint contracts/openapi.yaml + regenerate web API types (no diff allowed)
make fixtures-verify       # validate contracts/fixtures/v1 against contracts/openapi.yaml
```

Local frontend against the existing FastAPI (FE-first phase): set `FRONTEND_OASUS_API_URL` in `web/.env.local` to a
FastAPI you may read (a local `new_main_dashboard` stack, or a read-only tunnel). The browser only ever calls same-origin
`/api`; no backend host is baked into the bundle.

## Documentation

| Topic | File |
|---|---|
| Repo rules for Claude Code and humans | [CLAUDE.md](CLAUDE.md), [AGENTS.md](AGENTS.md) |
| System overview, layering, request flow | [ARCHITECTURE.md](ARCHITECTURE.md) |
| Domain terms (trading day, zones, sst, tokens) | [CONTEXT.md](CONTEXT.md) |
| Pages and users | [PRODUCT.md](PRODUCT.md) |
| Design tokens and component rules | [DESIGN.md](DESIGN.md) |
| Definition of done per change | [CHECKLIST.md](CHECKLIST.md) |
| VM redeploy (user-run) | [REDEPLOY.md](REDEPLOY.md), [deploy/ROLLBACK.md](deploy/ROLLBACK.md) |
| Phases and decisions | [docs/PROGRESS.md](docs/PROGRESS.md), [docs/DECISIONS.md](docs/DECISIONS.md), [docs/adr/](docs/adr/) |
| Runbooks | [docs/runbooks/](docs/runbooks/) |
| API contract | [contracts/openapi.yaml](contracts/openapi.yaml), [contracts/README.md](contracts/README.md) |

Workspace onboarding (all OASUS repos): `../new_main_crypto/docs/workspace/START-HERE.md`.
