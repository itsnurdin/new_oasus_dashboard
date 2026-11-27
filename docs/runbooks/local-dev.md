# Runbook: local development

Everything here runs on your machine. Nothing writes to the VM.

## Prerequisites

| Tool | Version source | Check |
|---|---|---|
| bun | `web/package.json` `packageManager` | `bun --version` |
| Go | `api/go.mod` `toolchain` | `go version` |
| Node | 22 or newer (repo scripts, Redocly via npx) | `node --version` |
| Docker | Desktop or Engine (Go tests on Windows, image checks) | `docker version` |
| pre-commit | optional | `pre-commit --version` |

## First run

```bash
make setup                       # cd web && bun install --frozen-lockfile; cd api && go mod download
cp web/.env.example web/.env.local   # then set FRONTEND_OASUS_API_URL (see below); never commit .env.local
cp api/.env.example api/.env         # then set OASUS_POSTGRES__* for a LOCAL test database only
pre-commit install                   # optional
```

## Web against an upstream

The BFF forwards `/api/*` to `FRONTEND_OASUS_API_URL`. Choose one upstream:

| Upstream | Value | Notes |
|---|---|---|
| Local FastAPI CSV viewer (`new_main_dashboard/docker-compose.local.yml`) | `http://localhost:8100/api/v1` | Pipeline Data works; sst/market return errors locally by design (no DB) |
| Local Go API | `http://localhost:8080/api/v1` | needs a local test Postgres seeded from fixtures |
| Fixture stub (e2e) | not needed | Playwright stubs `**/api/**` from `contracts/fixtures/v1` |
| Live FastAPI, read-only | the VM API base | GETs only; ask before using it for a long session |

```bash
make dev-web     # http://localhost:3000
```

## Local dev against fixtures (no VM)

`scripts/mock-api.mjs` serves the golden fixtures in `contracts/fixtures/v1` on `127.0.0.1:8799` (GET only; the
route is matched by path + query, parameter order ignored; an unknown route answers 404 problem JSON, a non-GET 405).
It needs Node 22 or newer and no packages. Nothing leaves your machine.

One terminal (works in Windows PowerShell and bash):

```bash
cd web
bun run dev:mock        # starts the mock on :8799 and next dev on :3000; the password gate is off for this process
```

Or two terminals:

```bash
# terminal 1
cd web && bun run mock:api                     # MOCK_API_PORT overrides 8799
# terminal 2 (PowerShell)
cd web
$env:FRONTEND_ENVIRONMENT = 'development'; $env:FRONTEND_OASUS_API_URL = 'http://127.0.0.1:8799/api/v1'; $env:FRONTEND_OASUS_ACCESS_HASH = ''
bun run dev
```

Check the mock and run its tests:

```bash
curl http://127.0.0.1:8799/api/v1/sst/zones
curl "http://127.0.0.1:8799/api/v1/sst/grouped?date_filter=2026-09-08&zone=Zone%201"
node --test scripts/mock-api.test.mjs           # from the repo root
```

Screenshots (light and dark; set-story also at 390x844) of a running app, default `web/test-results/screens`
(gitignored):

```bash
cd web
bun run screenshots                             # SCREENSHOT_BASE_URL defaults to http://127.0.0.1:3000
bun run screenshots -- --out ../scratch/screens # another folder
```

Playwright browsers must be installed once (`bunx playwright install chromium`).

## API

```bash
make dev-api            # go run ./cmd/server on :8080
make test-api           # native
make test-api-docker    # in golang container (Windows Smart App Control workaround)
```

The API never needs the VM. Integration tests (`//go:build integration`) use a throwaway Postgres container whose
database name contains `test`; the guard refuses any other name.

## Contract and fixtures

```bash
make contract-lint      # Redocly (pinned in Makefile)
make contract-types     # regenerate web/src/types/generated, fails on diff
make fixtures-verify    # RESULT PASS expected (counts equal the INDEX.json snapshot)
```

Re-capturing fixtures (read-only GETs against a live FastAPI) is a deliberate step:
`OASUS_FIXTURE_BASE_URL=http://<host>:<port> node scripts/capture-fixtures.mjs`. Commit a re-capture only with a note
of what changed.

## Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `gofmt -l` lists untouched files on Windows | CRLF checkout | `.gitattributes` sets eol=lf; run `git add --renormalize .` once |
| Go test binary blocked | Windows Smart App Control | `make test-api-docker` |
| Set Story shows errors locally on the CSV viewer | that stack has no DB on purpose | use the fixture stub or a read-only upstream |
| `bun install --frozen-lockfile` fails | lockfile out of date | run `bun install` in `web/`, commit `bun.lock` with the change |
