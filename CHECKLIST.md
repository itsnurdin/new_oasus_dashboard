# Definition of done

Tick every item that applies to the change. An unticked item means the change is not done; say what is missing.

## Every change

- [ ] Scope matches the request; no unrelated reformatting or refactor.
- [ ] No secret, password, token or connection string in the diff (R4). Env variables are named, never valued.
- [ ] No machine-specific absolute path (R17). No VM host or IP baked into code or the web bundle.
- [ ] Files are UTF-8 without BOM, LF line endings, under 800 lines (200-400 typical).
- [ ] Commit message is a conventional commit with no Claude attribution (R1). Not pushed without approval.
- [ ] `docs/PROGRESS.md` updated when a phase item moved; a new decision has a row in `docs/DECISIONS.md` and an ADR.

## Web (`web/`)

- [ ] `bun run check` (Biome) and `bun run typecheck` pass.
- [ ] `bun run test` passes; new logic in `lib/`, `services/`, `_lib/` has unit tests (80% target).
- [ ] Components fetch only through service hooks; the browser calls only `/api`.
- [ ] Env read only in `config/env.ts`; path literals only in `routes/`.
- [ ] Semantic tokens only; no raw palette colour; no `dark:`; no `uppercase` on token text.
- [ ] Every sst record renders (nothing merged or dropped); each row shows chart, trading-day label, UTC date + time.
- [ ] Empty, loading and error states exist; errors show the problem title and a retry.
- [ ] Playwright e2e (stubbed from `contracts/fixtures/v1`) passes for touched routes; axe has no violation.

## API (`api/`)

- [ ] `gofmt -l` is empty; `go vet` and `golangci-lint` (pinned v2.15.0) pass.
- [ ] `go test -race -cover ./...` passes; each route has a success test and a test per error status.
- [ ] Every v1 handler response equals its fixture in `contracts/fixtures/v1` (semantic JSON equality).
- [ ] SQL is parameterised; table names come only from a compile-time allow-list.
- [ ] No migration, no write query, no DDL. The DB user needs only SELECT.
- [ ] Errors are problem+json (v2) with the cause logged, never sent.
- [ ] `.env.example` lists exactly the declared `OASUS_*` keys (test passes).
- [ ] Module README has purpose, routes, data source, invariants.

## Contract (`contracts/`)

- [ ] `openapi.yaml` changed before or with the code; Redocly lint passes.
- [ ] `bun run gen:api-types` produces no diff.
- [ ] `node scripts/verify-fixtures.mjs` prints `RESULT PASS` (counts equal the snapshot in `contracts/fixtures/v1/INDEX.json`).

## Deploy (`deploy/`)

- [ ] Image builds; hadolint clean; Trivy HIGH/CRITICAL = 0 or a justified `.trivyignore` entry.
- [ ] Containers run as non-root; the api image has no ENTRYPOINT and user 65532.
- [ ] Compose uses `${VAR:?}` guards for every required secret; `deploy/env.example` lists names only.
- [ ] Any VM step is written as a user-run instruction with backup, smoke check and rollback (R16, R7).
