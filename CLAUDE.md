# CLAUDE.md

New OASUS dashboard (`itsnurdin/new_oasus_dashboard`, branch `main`). It replaces `new_main_dashboard`.

This file holds principles only. Write in short sentences, active voice, one instruction per sentence. Do not add a fact
that the code, an ADR or a doc below already holds.

## Workspace (read first, any PC)

This repo is one of the six OASUS repos (required, registered in `../new_main_crypto/tools/workspace/repos.json` on
2026-11-27) in the workspace root (the parent folder; its path differs per PC). The workspace onboarding and shared rules
are mirrored from the hub into `docs/workspace/` and `.claude/rules/`; never edit those mirrors here (`workspace-ssot.md`).

@docs/workspace/START-HERE.md

| Topic | Single source |
|---|---|
| System overview, layering, request flow | [ARCHITECTURE.md](ARCHITECTURE.md) (holds no rule) |
| Domain terms | [CONTEXT.md](CONTEXT.md). Use its exact terms |
| Pages, users, journeys | [PRODUCT.md](PRODUCT.md) |
| Tokens and component rules | [DESIGN.md](DESIGN.md), `.claude/rules/design-tokens.md` |
| Definition of done | [CHECKLIST.md](CHECKLIST.md) |
| Decisions | [docs/DECISIONS.md](docs/DECISIONS.md) (D1-D46), [docs/adr/](docs/adr/) (one decision per ADR) |
| Phase status | [docs/PROGRESS.md](docs/PROGRESS.md) |
| Deployment-laptop session prompt | [docs/prompt/PROMPT-NEW-DASHBOARD-DEPLOY-PC.md](docs/prompt/PROMPT-NEW-DASHBOARD-DEPLOY-PC.md) |
| Planning + deployment docs (index, phase checklist) | [docs/deployment/README.md](docs/deployment/README.md) |
| Migration plan, parity matrix, cutover | [docs/deployment/MIGRATION-BLUEPRINT.md](docs/deployment/MIGRATION-BLUEPRINT.md) |
| Bug register, risk register, `DASH-INC-001` | [docs/deployment/RISKS-AND-BUGS.md](docs/deployment/RISKS-AND-BUGS.md) |
| API contract | [contracts/openapi.yaml](contracts/openapi.yaml) (SSOT), golden fixtures `contracts/fixtures/v1/` |
| Web rules / API rules | `.claude/rules/dashboard-web.md`, `.claude/rules/dashboard-api.md` |
| How to add a page, service, endpoint, module | `.claude/skills/new-oasus-dashboard-patterns/SKILL.md` |

## 1. Work rules

1. **Think before you code.** Write your assumptions. If a request has two meanings, show both and ask.
2. **Keep it simple.** Write the minimum code that solves the problem. No feature, option or abstraction nobody asked for.
3. **Change only what you must.** Do not reformat adjacent code. Report dead code; remove only what your change made dead.
4. **Prove it.** Turn each task into a check that passes or fails. For a bug, first write a test that fails (TDD).
5. **Be objective.** Report a weakness as it is. Mark every claim you did not check as UNVERIFIED.

## 2. OASUS hard rules (override everything else in this repo)

- **R16 VM read-only.** Only HTTP GET, `docker ps/logs/inspect` and Postgres `SELECT` on the VM. Any write (compose up,
  restart, file copy, SQL) needs the user's fresh, explicit "go" for that write. `deploy/scripts/*.sh` are run by the user
  on the VM, never by Claude.
- **R4 no secrets.** Never open `.env`, `.env.*` (except `*.env.example` / `env.example`), keys or credential files. Never
  print a password. Code and docs name env variables only. Every secret has no default value.
- **R1 no attribution.** No Claude co-author, trailer or `--author`. Commit inside this repo only. Push only after the
  user's approval in the session.
- **R7 no destructive operations.** No `docker compose down -v`, `DROP`, `TRUNCATE`, prune or `rm -rf` of data without
  approval. The reference repo's "delete the database, do not migrate" culture does not apply here.
- **R17 generic paths.** No drive letter, user name or machine folder in any file. Use paths relative to this repo
  (`../new_main_crypto/...`) or env variables.
- **Nothing hide.** Every `sst` record is rendered as its own row or sub-row. Never merge, collapse or drop records; an
  empty chart still shows "No data". A record the UI cannot parse is shown raw with a marker.
- **Context on every row.** Every row, label and diff names the chart (`peth`..`abtc`), the trading day ("7-8 Sep") and the
  date + time. `sst` and pipeline clock values are used as-is and labelled ET (D19); never write UTC for them. The table
  shows `HH:MM` next to the chart. The row context ref, `title` and `aria-label` carry the trading day and the full
  date + time.
- **Tokens verbatim.** `story_action`, `status` and `glossary` text render exactly as stored. No CSS `uppercase`, no
  `capitalize`, no rewriting of `#Set=N`, `#tSP-N`, `xPip`, `#dePrio`, `{tag}`.
- **The API owns no table.** No migrations and no writes in `api/`. Table `sst` (database `forex`, schema `public`) changes only through the guarded SQL flow
  in `new_main_dashboard/backend/migrations/`.

## 3. Reference stack

`mars-frontend` and `mars-backend` are the reference for architecture, folders, scripts, tooling and CI only. Never copy
their domain code (buildings, assets, IAM, work orders, assistant, 3D, topology), brand values, registry hosts or secrets.
A deviation from the reference is recorded in an ADR with the reason.

## 4. Layout and ownership

| Path | Owner rules |
|---|---|
| `web/` | Next.js app. `.claude/rules/dashboard-web.md`, `web/CLAUDE.md` when present |
| `api/` | Go API. `.claude/rules/dashboard-api.md`, `api/CLAUDE.md` when present |
| `contracts/` | Hand-written OpenAPI 3.1 + golden fixtures. A contract change lands before the code that implements it |
| `deploy/` | Compose project `oasus-v2` and user-run scripts. Never executed by Claude against the VM |
| `docs/` | ADRs, runbooks, PROGRESS, DECISIONS. Workspace-wide facts stay in the hub |

## 5. Commands

```bash
make check            # web: biome + tsc; api: gofmt + vet + golangci-lint
make test             # web: vitest; api: go test -race -cover
make contract         # openapi lint + type generation, no diff allowed
make fixtures-verify  # fixtures vs openapi.yaml (counts must equal the INDEX.json snapshot)
```

`make` may be missing on Windows. Read the Makefile recipe and run the command by hand. Go tests on Windows run in the
`golang` container (`make test-api-docker`) because Smart App Control can block self-built test binaries.

## 6. A good change

A change is done only when every item of [CHECKLIST.md](CHECKLIST.md) that applies is true. If one item is false, do not
write "done"; write what is missing.
