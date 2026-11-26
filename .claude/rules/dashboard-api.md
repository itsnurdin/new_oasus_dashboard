# Rules: api/ (Go)

Applies to every file under `api/`. Architecture: [ARCHITECTURE.md](../../ARCHITECTURE.md) section 5, ADR 0004. Adapted
from the reference backend; its domain modules, IAM, migrations and "delete, do not patch" culture are excluded.

## Read-only

1. The API owns no table. No goose file, no `Migrate()`, no `INSERT/UPDATE/DELETE/DDL`, no seed binary.
2. Repositories run parameterised `SELECT`s. A table name comes only from a compile-time allow-list map keyed by a
   validated enum (chart, timezone); never `fmt.Sprintf` with request input.
3. The pipeline module reads only inside `OASUS_PIPELINE__ROWS_DIR`, never builds a path from raw input, caches by mtime.

## v1 parity

4. Every v1 route reproduces its FastAPI body (see `contracts/fixtures/v1`): envelope keys, `ORDER BY timestamp DESC,
   id DESC`, six charts in gsheet order with empty entries, pair status = latest non-`None`, glossary never null,
   timestamps `+00:00`, `pips`/`aq_num` float or null (winners: null pips -> 0), lowercased result-row keys, timezone
   suffixes `_utcmin3` (rio) / `_utcmin6` (mexico), trailing slash on `/api/v1/sst/`.
5. The trading-day window is `[D-1 17:00Z, D 17:00Z)`, half-open, in one function with boundary tests.
6. v1 quirks stay in v1 (zone `''` leak, calendar dates, winners filter). v2 fixes them (D10, D8).

## Structure

7. Module = `kind: adapter`: `handler/` (typed route table; handler declares its `Service` interface), `service/`
   (rules; declares its `Repository` interface), `repository/`, `dto/`, `README.md` (purpose, routes, data source,
   invariants).
8. Layers L0 foundation -> L1 storage -> L2 transport -> L3 modules -> L4 api -> L5 wiring -> cmd. Only wiring reads
   config. `testsupport` is imported only from `_test.go`.
9. Errors: v2 answers RFC 9457 `application/problem+json`; the cause is logged, never sent; DB down -> 503, deadline ->
   504, bad query -> 422 with the parameter name.
10. Config: `OASUS_<GROUP>__<KEY>`; unknown keys refuse boot; `Secret` type for the password (no default);
    `.env.example` equals the declared keys (test).
11. Only `internal/clock` reads the wall clock.

## Quality gates

12. `gofmt -l` empty (first gate), `go vet`, golangci-lint v2.15.0 (layer-glob depguard only), `go test -race -cover`,
    govulncheck. `t.Parallel()` in tests. Each route: one success test and one test per error status.
13. Integration tests carry `//go:build integration` and use a throwaway database whose name contains `test`.
14. Image: distroless static nonroot, `USER 65532:65532`, CMD only, healthcheck binary dialing `127.0.0.1`.
