# ADR 0004: The Go API is read-only and owns no table (no migrations)

- Status: Accepted
- Date: 2026-11-26

## Context

The reference backend owns its schema: goose migrations per module, `Migrate()` on boot or a one-shot migrate job, and a
"delete, do not patch / `docker compose down -v`" culture. In OASUS, table `sst` in database `forex` (schema `public`) is written only by reviewed, guarded SQL
migrations in `new_main_dashboard/backend/migrations/` that the user applies after a backup and a dry-run (R16, R7).
The `*_result` tables belong to the VM container `crypto_live`. The pipeline CSVs belong to repo A.

## Decision

- Every module is a reference `kind: adapter`: `handler/`, `service/`, `repository/`, `dto/`, `README.md`; no `model/`,
  no goose files, no `Migrate`, no seed binary.
- Repositories run parameterised `SELECT`s only. Table names come from a compile-time allow-list map, never from
  formatted input (fixes the latent f-string pattern of the FastAPI data service).
- The pipeline module reads `OASUS_PIPELINE__ROWS_DIR` mounted read-only, with an mtime-keyed in-memory cache.
- The DB credential should be a SELECT-only role (D13; creating it is a user-run VM write, deferred).
- The reference "delete, do not patch" rule does not apply: OASUS data is never dropped.

## Consequences

- No advisory lock, migration sentinel or `wiring/migration` package.
- Integration tests seed a throwaway test database from local fixtures; they never connect to the VM.
- A future owned table (e.g. user preferences) needs a new ADR before any migration code lands.
