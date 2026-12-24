# api - OASUS dashboard Go API

Read-only Go API that replaces the FastAPI backend of `new_main_dashboard` behind the web BFF. The switch is one env
variable of the web app (`FRONTEND_OASUS_API_URL`): the FastAPI until this API reaches parity, then `http://api:8080`.
Architecture copied from the reference backend (mars-backend) and scaled down: modular monolith, Gin, one route table
for registration and OpenAPI, RFC 9457 problems, `caarlos0/env` config with unknown-key refusal, slog JSON, `/health` +
`/ready`, distroless nonroot image. The API owns no table: no migrations, no writes (R16).

## Layout

| Path | Layer | What |
|---|---|---|
| `cmd/server` | cmd | Lifecycle: signal context, timeouts 10/30/90/120 s, errgroup, 15 s graceful shutdown |
| `cmd/healthcheck` | cmd | Docker HEALTHCHECK probe (dials `127.0.0.1`, 2 s, no redirect) |
| `cmd/exportopenapi` | cmd | Writes the code-first OpenAPI 3.1 document (`make openapi`) |
| `internal/apperror`, `clock`, `requestid`, `config`, `zone` (the one trading-zone table) | L0 | Problem types, the only wall clock, correlation id, `OASUS_*` config |
| `internal/storage/postgres`, `storage/memcache` | L1 | GORM + pgx pool (5 open / 2 idle, slow query 500 ms), dynamic row reader, TTL cache |
| `internal/transport/{middleware,response,route,validation}` | L2 | Global chain, v1 body writer, typed route table, query binding |
| `internal/modules/<context>/<resource>` | L3 | `setstory/sst`, `market/pairs`, `market/quotes`, `pipeline/rows`; each `dto/ handler/ service/ repository/ model/ README.md` |
| `internal/api` | L4 | Engine, pinned middleware order, `/`, `/health`, `/ready`, dev `/openapi.json` |
| `internal/wiring` | L5 | Builds the modules by hand, logger, problem catalog, contract + parity tests |
| `internal/testsupport` | tests | `handlertest`, `architecture` (layer, wall-clock and read-only rules) |

Middleware order (pinned by `TestGlobalMiddlewareOrderIsPinned`): requestid, clientip, logging, recovery, errorhandler,
securityheaders, cachecontrol, bodylimit, ratelimit (in memory); gzip/zstd wraps the engine. No CORS: browsers only
call the same-origin BFF.

## Routes (v1 paths exactly as the FastAPI)

`GET /`, `/health`, `/ready`, `/api/v1/sst/` (trailing slash), `/api/v1/sst/{grouped,winners,zones,dates}`,
`/api/v1/pairs/list`, `/api/v1/pairs/{pair_name}/history`, `/api/v1/crypto-test/{timezone}`, `/api/v1/pipeline/all`,
`/api/v1/pipeline/{pair}`. Not ported: `/api/v1/crypto/{tz}`, `/api/v1/forex/{tz}` (D9) and the WebSockets (D7).
v2 (Go only): `/api/v2/pairs/{chart}/candles`, `/api/v2/sst/live-status`, `/api/v2/pipeline/live-status` (D-48); both live-status routes take an optional `zone` (D74).
`/api/v1/pipeline/*` also serves the live Single Story rows above the release horizon while their switch is on (D-48,
`internal/modules/pipeline/rows/README.md`). v1 200 bodies keep the FastAPI shapes and text (Python floats `12.0`, `+00:00` timestamps). Errors are
`application/problem+json`; see each module README for the deliberate differences.

## Routes (v2)

`/api/v2` is a second group beside `/api/v1`: `api.Routes.MountableV2` modules mount under it and are described with
`route.DescribeV2`; v1 modules are unaffected. Served so far: `GET /api/v2/pairs/{chart}/candles`
(`internal/modules/pairs/candles`). The other v2 paths of the contract stay `x-status: planned`. v2 bodies are
`{data, meta}`, errors are `application/problem+json`.

## Configuration

`.env.example` lists every key (`TestEnvExampleListsEveryKey`). `OASUS_POSTGRES__PASSWORD` has no default; put it in a
gitignored `.env` or the VM environment, never in git (R4). An unknown `OASUS_<GROUP>__<KEY>` stops the server at boot.
A database that is down at boot does not stop the server: `/ready` answers 503 and the CSV routes keep working.

## Commands

Local Go on Windows may be older than `go 1.27`; run Go in the container (`make test-docker`, `make verify-docker`) or
paste the recipe:

```bash
docker run --rm -v "$PWD:/src" -w /src golang:1.27.5-trixie sh -c "go mod tidy && gofmt -l . && go vet ./... && go test ./..."
make verify          # CI order: gofmt, mod verify, build, vet, golangci-lint v2.15.0, race tests, govulncheck
make openapi         # build/openapi.json; CI compares it with ../contracts/openapi.yaml
make docker-build    # production image oasus-api:local (distroless static, USER 65532:65532, CMD only)
docker compose up -d --build --wait   # api on 127.0.0.1:8090 with an empty tmpfs Postgres and testdata/rows
```

Parity against the golden fixtures (`../contracts/fixtures/v1`) needs a throwaway Postgres copy whose database name
contains `test`: `make test-integration`. It never talks to the VM.

The other integration tests (`pairs/candles` repository, the candles route, the sst Max CAP columns) build their own
tables in a throwaway schema of a database whose name contains `test` (`internal/testsupport/pgtest`). Run them with
`OASUS_POSTGRES__HOST/PORT/NAME/USER/PASSWORD` set and `go test -tags=integration ./...`.
