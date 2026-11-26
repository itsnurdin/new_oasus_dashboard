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
- Baseline of the 2026-11-26 capture: 165 files, Sept 2026 `sst` = 891 rows over 30 trading days, whole table 1161
  rows, Zone 1 = 1160, pipeline Sept 2026 = 11,266 rows (pbtc 1923; the repo docs of `new_main_dashboard` say 11,265 /
  pbtc 1922, cause UNVERIFIED), VM pipeline columns = 12 (no `DomainName`).
- Re-capturing replaces the whole folder. Commit a re-capture only with a note of what changed (e.g. a new `sst` load).
