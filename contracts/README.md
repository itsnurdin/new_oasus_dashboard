# contracts/

The API contract is the single source of truth between `web/` and `api/` (ADR 0002, 0004).

| Path | What |
|---|---|
| `openapi.yaml` | OpenAPI 3.1, written by hand. v1 paths = the current FastAPI exactly (14 GET paths incl. `/` and `/health`). v2 paths carry `x-status: planned` and are implemented only by the Go API |
| `redocly.yaml` | Lint config (Redocly CLI, `recommended` with two documented relaxations) |
| `fixtures/v1/` | Golden JSON bodies captured read-only from the live FastAPI, with `INDEX.json` and `MANIFEST.sha256` |

## Rules

- A contract change lands in `openapi.yaml` first, in the same change as the code and the regenerated web types.
- The YAML uses a subset (block maps and lists, flow lists, quoted strings; no anchors, no block scalars) so
  `scripts/verify-fixtures.mjs` can parse it without dependencies. Quote every string that holds `:`, `#` or `{`.
- v1 shapes are frozen. The Go API reproduces every v1 200 body; equality is semantic (parsed JSON, key order kept).
  Python writes `3.0`, JSON.parse/Go write `3`: number formatting is not part of the contract.
- v2 error bodies are RFC 9457 `application/problem+json` (`Problem` schema). v1 keeps its legacy error shapes
  (`success:false` envelopes, FastAPI `{detail}`), documented as they are.

## Fixtures

```bash
OASUS_FIXTURE_BASE_URL=http://<fastapi-host>:<port> node scripts/capture-fixtures.mjs   # read-only GETs, concurrency 2, 60 s timeout
node scripts/verify-fixtures.mjs                                                       # schema + counts, RESULT PASS/FAIL
```

- The base URL comes only from the env variable; it is never written to disk.
- One file per request: `fixtures/v1/<operation>/<params>.json`. `INDEX.json` maps each file to its path template,
  request and HTTP status, and flags `volatile` bodies (live `*_result` data, health) that change every minute and are
  checked by schema only, never by value.
- `FAILURES.md` appears only when a capture call failed.
- `INDEX.json` holds a `snapshot` block: `capturedAt`, `sstTotal`, `sstSeptTotal`, `sstSeptPerDay`, `sstZone1Total`,
  `pipelineSeptTotal`, `pipelineSeptPerChart`. These totals describe one dated capture of the VM. They are not invariants:
  every approved VM load changes them. Docs and tests point to the snapshot instead of repeating a number.
- `verify-fixtures.mjs` recomputes the counts from the fixture files and fails when they differ from the snapshot (this also
  catches hand-edited fixtures). Optional `OASUS_EXPECTED_SEPT_TOTAL=<n>` also asserts `sstSeptTotal` equals `n`.
- `node scripts/verify-fixtures.mjs --write-snapshot` computes the snapshot from the existing files and writes it only when
  `INDEX.json` has none (one-off migration of an old capture; no network). `MANIFEST.sha256` does not cover `INDEX.json`.
- Shared count code: `scripts/lib/fixture-counts.mjs` (test: `node --test scripts/lib/fixture-counts.test.mjs`).
- Historical, 2026-11-26 capture: 165 files, Sept 2026 `sst` = 891 rows, whole table 1161; VM pipeline columns = 12 (no `DomainName`).
- Re-capturing replaces the whole folder.

### Refreshing fixtures after a VM load

1. Read-only capture: `OASUS_FIXTURE_BASE_URL=http://<fastapi-host>:<port> node scripts/capture-fixtures.mjs` (GET only; writes a new `snapshot`).
2. `node scripts/verify-fixtures.mjs` must print `RESULT PASS`; add `OASUS_EXPECTED_SEPT_TOTAL=<rows the load promised>` to check the load itself.
3. Run `cd web && bun run test` (tests read the snapshot, not a literal).
4. Commit with a message that names the migration numbers, e.g. `chore(fixtures): recapture after sst migrations 076/077 (Sept <n> rows)`.
