# Progress

Living status of the migration from `new_main_dashboard` to this repo. Newest log entry first. Phases follow the
migration blueprint (P0-P7); decisions are in [DECISIONS.md](DECISIONS.md).

## Phase table (status 2026-11-26)

| Phase | Deliverables | Exit gate | Status |
|---|---|---|---|
| **P0 Baseline and safety** | Repo created and pushed; golden fixtures captured read-only; VM drift documented; read-only facts (`\d sst`, `SELECT version()`, `docker network ls`); decisions D1-D16 | Fixtures committed with SHA256 manifest; drift documented; decisions recorded | IN PROGRESS: repo + fixtures (165 files, Sept sst 891) done; read-only DB/network facts and the VM drift reconcile branch in `new_main_dashboard` open; decisions D1, D2, D3 decided, others PROPOSED |
| **P1 Contract + design system** | `contracts/openapi.yaml` (v1 exact + v2 planned); `web/` scaffold; tokens; shell; token components + tests; CI | CI green; contrast test passes; fixtures validate; user approves screenshots (light and dark) | IN PROGRESS: contract written and linted (Redocly valid, 9 warnings by design), fixtures validate (RESULT PASS); repo-level docs, CI, deploy skeleton written; `web/` and `api/` scaffolds in progress |
| **P2 Set Story on the new FE** | BFF to FastAPI; sst services; `/set-story` with sub-rows, day context, zone tabs, toolbar; error mapping; e2e over all Sept days | Rendered sub-rows per day/chart = fixture counts (sum 891); fxeth 7-8 Sep 02:55 shows 3 statuses; axe clean | NOT STARTED |
| **P3 Remaining pages** | `/single-story/[chart]`, `/crypto-test`, `/pipeline`, winners per D8, auth per D6 | Parity checklist ticked; pipeline Sept total = live total (11,266 today) | NOT STARTED |
| **P4 Parallel run on the VM** | compose project `oasus-v2`, `web` on :3001 joined to the old stack network; user-run deploy | User validates Sept day by day; 1 week without issues | NOT STARTED (deploy files prepared) |
| **P5 Go API** | modules sst, pairs, quotes, pipeline; problem+json; /health /ready; parity harness; flip env | Parity diff 0; latency baseline met; scans clean; 1 week on Go | NOT STARTED (scaffold in progress) |
| **P6 Cutover** | `web` takes :3000; stop old frontend/backend (images kept 30 days); hub SSOT update | :3000 serves v2; smoke green; SSOT synced | NOT STARTED |
| **P7 Hardening (user-run)** | DB password rotation, SELECT-only role, firewall :6544/:5050/:8000, optional SSE, retire Redis | Security checklist done; DASH-INC-001 closed | DEFERRED to the last session (D13) |

## Log

### 2026-11-26: repo scaffold, contract and fixtures

- Repo renamed to `new_oasus_dashboard`, monorepo layout decided (ADR 0001).
- Root docs (README, CLAUDE, AGENTS, ARCHITECTURE, CONTEXT, PRODUCT, DESIGN, CHECKLIST, REDEPLOY), repo config
  (`.gitattributes`, `.editorconfig`, `.dockerignore`, `.trivyignore`, `.pre-commit-config.yaml`, Makefile).
- `contracts/openapi.yaml`: 14 v1 GET paths (incl. `/`, `/health`) + 3 planned v2 paths, RFC 9457 `Problem`.
  Redocly CLI 1.34.3 lint: valid, 9 warnings (`operation-4xx-response` on v1 routes that answer 200 `success:false`).
- Fixtures: `scripts/capture-fixtures.mjs` run once against the live FastAPI (read-only GET, concurrency 2):
  165 requests, 165 ok, 0 failures. `scripts/verify-fixtures.mjs`: RESULT PASS; Sept 2026 sst = 891; whole table 1161;
  Zone 1 = 1160; pipeline Sept = 11,266 (peth 2262, pbtc 1923, fxeth 1819, fxbtc 1714, aeth 1849, abtc 1699).
- ADRs 0001-0006, runbooks (local-dev, deploy-vm, parity-check), deploy skeleton, GitHub workflows, `.claude/`.
