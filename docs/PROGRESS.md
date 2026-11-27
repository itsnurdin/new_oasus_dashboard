# Progress

Living status of the migration from `new_main_dashboard` to this repo. Newest log entry first. Phases follow the
migration blueprint (P0-P7); decisions are in [DECISIONS.md](DECISIONS.md).

## Phase table (status 2026-11-27)

| Phase | Deliverables | Exit gate | Status |
|---|---|---|---|
| **P0 Baseline and safety** | Repo created and pushed; golden fixtures captured read-only; VM drift documented; read-only facts (`\d sst`, `SELECT version()`, `docker network ls`); decisions D1-D16; hub registration | Fixtures committed with SHA256 manifest; drift documented; decisions recorded | DONE 2026-11-27: fixtures re-captured as a dated snapshot (Sept 889, `INDEX.json.snapshot`); VM facts and drift in `reports/2026-11-27-p0-vm-facts.md` (repo is a superset of the VM build; the old stack is not reconciled, it retires at P6); D1-D3, D6, D8, D11, D17 decided, D13 deferred, rest PROPOSED; repo registered as the sixth required workspace repo, mirror in sync |
| **P1 Contract + design system** | `contracts/openapi.yaml` (v1 exact + v2 planned); `web/` scaffold; tokens; shell; token components + tests; CI | CI green; contrast test passes; fixtures validate; user approves screenshots (light and dark) | IN PROGRESS: contract valid (Redocly); `web/` and `api/` scaffolded and green locally; open: first GitHub CI run, web cleanups (types/schemas folders, `nuqs/server` loaders, `vitest.config.mts`, Geom fallback metrics), user screenshot approval |
| **P2 Set Story on the new FE** | BFF to FastAPI; sst services; `/set-story` with sub-rows, day context, zone tabs, toolbar; error mapping; e2e over all Sept days | Rendered sub-rows per day/chart = fixture counts (sum = INDEX.json `snapshot.sstSeptTotal`); fxeth 7-8 Sep 02:55 shows 3 statuses; axe clean | NOT STARTED |
| **P3 Remaining pages** | `/single-story/[chart]`, `/crypto-test`, `/pipeline`, winners per D8, auth per D6 | Parity checklist ticked; pipeline Sept total = live total (`snapshot.pipelineSeptTotal`) | NOT STARTED |
| **P4 Parallel run on the VM** | compose project `oasus-v2`, `web` on :3001 joined to the old stack network; user-run deploy | User validates Sept day by day; 1 week without issues | NOT STARTED (deploy files prepared) |
| **P5 Go API** | modules sst, pairs, quotes, pipeline; problem+json; /health /ready; parity harness; flip env | Parity diff 0; latency baseline met; scans clean; 1 week on Go | NOT STARTED (scaffold in progress) |
| **P6 Cutover** | `web` takes :3000; stop old frontend/backend (images kept 30 days); hub SSOT update | :3000 serves v2; smoke green; SSOT synced | NOT STARTED |
| **P7 Hardening (user-run)** | DB password rotation, SELECT-only role, firewall :6544/:5050/:8000, optional SSE, retire Redis | Security checklist done; DASH-INC-001 closed | DEFERRED to the last session (D13) |

## Log

### 2026-11-27: P1 work done, reference/design/planning session closed, handoff to the deployment PC

- P1 work:
  - Web cleanup: rule 3 homes; server loaders + `HydrationBoundary` on every data route; D10 legacy marker.
  - D16 time basis on F-080: market `time` is the local wall clock (New York / UTC-6 / UTC-3); sst and pipeline are UTC.
  - Fixture mock API, `dev:mock` and the screenshot harness (D18).
  - Gates: biome, tsc, 346 vitest, build, playwright 21/21, fixtures PASS.
- Open P1 items (the deployment PC does them): the first GitHub CI run and the user's screenshot approval.
- Handoff audit (5 auditors plus a council, CONDITIONAL GO) closed these items:
  - deploy scripts made executable;
  - `MIGRATION-BLUEPRINT.md` and `RISKS-AND-BUGS.md` (incl. `DASH-INC-001`) persisted;
  - `DESIGN.md` / ADR 0005 equal `tokens.css`, and the fonts are stated correctly (Geom through `next/font/google`, so
    the VM build needs outbound HTTPS);
  - ARCHITECTURE has a "not adopted from the reference" table;
  - hub `NEW-PC-SETUP` lists bun and Playwright.
- Next session: [prompt/PROMPT-NEW-DASHBOARD-DEPLOY-PC.md](prompt/PROMPT-NEW-DASHBOARD-DEPLOY-PC.md) (S0 baseline, then S1 P1 close-out). All planning and deployment docs: [deployment/](deployment/README.md).

### 2026-11-27: P0 closed (registry, VM facts, snapshot fixtures, decisions)

- The hub `tools/workspace/repos.json` now lists this repo as the sixth required repo (D17, user). Hub docs and shared rules
  say "six repos". This repo now receives the `docs/workspace/` mirror and the shared rules, and `CLAUDE.md` imports
  `@docs/workspace/START-HERE.md`.
- Read-only VM facts (PG 18.0, `public.sst`, networks, ports, compose projects) and the drift of 5 non-secret files are in
  [reports/2026-11-27-p0-vm-facts.md](reports/2026-11-27-p0-vm-facts.md). `deploy/env.example` now holds the network names.
- The fixtures are now a dated snapshot:
  - `capture-fixtures.mjs` writes `INDEX.json.snapshot`, and `verify-fixtures.mjs` recomputes the counts and compares
    them. Optional pin: `OASUS_EXPECTED_SEPT_TOTAL`.
  - They were re-captured after sst 076/077: Sept 889, whole table 1159, Zone 1 1158, pipeline Sept 11,266.
  - The anchor fxeth 7-8 Sep 02:55 still has 3 records (None / None / `#dePrio`).
- The API default schema is `public` (the VM table is `public.sst`); its search_path is `public`.
- Decisions D6 (password gate), D8 (winners behind a flag) and D11 (git-tag deploy) are DECIDED. D13 now includes Redis
  `:6379`.
- Gates: see [test-reports/2026-11-27-p0.md](test-reports/2026-11-27-p0.md).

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
