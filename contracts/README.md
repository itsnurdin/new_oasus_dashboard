# contracts/

The API contract is the single source of truth between `web/` and `api/` (ADR 0002, 0004).

| Path | What |
|---|---|
| `openapi.yaml` | OpenAPI 3.1, written by hand. v1 paths = the current FastAPI exactly (14 GET paths incl. `/` and `/health`). v2 paths carry `x-status: planned` until the Go API serves them, then `implemented` |
| `redocly.yaml` | Lint config (Redocly CLI, `recommended` with two documented relaxations) |
| `fixtures/v1/` | Golden JSON bodies captured read-only from the live FastAPI, with `INDEX.json` and `MANIFEST.sha256` |
| `fixtures/synthetic/` | Hand-written bodies for contract changes no live capture covers yet (Max CAP fields D25/D26, v2 candles D23), with their own `INDEX.json` whose `provenance` says synthetic. Never part of the v1 snapshot; re-capturing v1 does not touch it |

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

### Synthetic fixtures (`fixtures/synthetic/`)

- Every value is invented. A body here proves the schema and the documented rules, not the data of the VM.
- `INDEX.json` lists `file`, `operation`, `pathTemplate`, `request`, `status` and, for an RFC 9457 body,
  `contentType: application/problem+json`. A file that is not indexed fails the check.
- `node scripts/verify-fixtures.mjs` validates each body against `openapi.yaml` and checks the rules in
  `scripts/lib/synthetic-fixtures.mjs`: candle times on the 17:00 ET bucket grid, ascending, inside the window,
  `meta.total` equal to `data` length; `max_cap` and `max_cap_cum` both set or both null and non-negative (`max_cap_cum` may be below `max_cap`).
  Test: `node --test scripts/lib/synthetic-fixtures.test.mjs`.
- `/api/v2/pipeline/live-status` (D-48): `pipeline-live-status/` (serving on with an open and a final day, serving off,
  503 ledger not installed, Zone 3); the checker adds `horizon_td` null exactly while serving is off and every day after it,
  and `meta.zone` equal to the zone of the request (also for `/api/v2/sst/live-status`).
- `/api/v2/trade/orders` (D61, `x-status: implemented`): `trade-orders/` (three positions from the demo smoke, empty window, not-filled /
  unknown / orphan rows, closed by the terminal and several close attempts, the byte-wise order tie-break, the amarkets fall-back day
  2026-10-25, 422 window too long, 503 ledger not installed); the checker adds the byte-wise API order, state coherence (state, close_source,
  close_attempts, money null unless closed), mode demo, and the Athens label: `time_label` minus `time_utc` must equal the Europe/Athens
  offset of that date exactly (computed with Intl), a repeated or missing label hour has `time_utc` null unless its fold is verified
  (amarkets 2026-10-25). Design: `docs/design/tsp-log-mt5-orders.md`.
- Coverage: a served route (no `x-status: planned`) needs a fixture; a live v1 capture or a synthetic 200 body counts
  (`coveredTemplates`). `/api/v2/pairs/{chart}/candles` is served by the Go API since the GO-API stage and is covered
  by the synthetic bodies only, because table `candles_m1` does not exist on the VM yet (no read-only capture
  possible).
- When the Go API serves a route, replace its synthetic body with a real capture under `fixtures/v1/` only after an
  approved read-only capture; keep the synthetic file while it still covers a case the live data lacks.

### Refreshing fixtures after a VM load

1. Read-only capture: `OASUS_FIXTURE_BASE_URL=http://<fastapi-host>:<port> node scripts/capture-fixtures.mjs` (GET only; writes a new `snapshot`).
2. `node scripts/verify-fixtures.mjs` must print `RESULT PASS`; add `OASUS_EXPECTED_SEPT_TOTAL=<rows the load promised>` to check the load itself.
3. Run `cd web && bun run test` (tests read the snapshot, not a literal).
4. Commit with a message that names the migration numbers, e.g. `chore(fixtures): recapture after sst migrations 076/077 (Sept <n> rows)`.
