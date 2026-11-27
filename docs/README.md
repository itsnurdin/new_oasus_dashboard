# docs/

| Path | What |
|---|---|
| [deployment/](deployment/README.md) | **All migration planning and deployment docs**: blueprint (parity matrix, roadmap P0-P7, cutover), risk/bug register, VM deploy runbook, parity procedure, phase-by-phase checklist |
| [prompt/](prompt/README.md) | Master prompt for the deployment-laptop session (launcher + session blocks S0-S6) |
| [PROGRESS.md](PROGRESS.md) | Phase status table P0-P7 and dated log (newest first) |
| [DECISIONS.md](DECISIONS.md) | D1-D18 with status (DECIDED / PROPOSED / DEFERRED) |
| [adr/](adr/) | One architecture decision per file (`NNNN-<slug>.md`) |
| [reports/](reports/) | Dated read-only fact reports (VM facts, drift, market time basis) |
| [test-reports/](test-reports/) | Dated gate results per phase |
| [runbooks/local-dev.md](runbooks/local-dev.md) | Local setup, fixture mock (`dev:mock`), upstream choices, troubleshooting |

`docs/workspace/` is a read-only mirror of the hub (`../new_main_crypto/docs/workspace/`). It holds the workspace-wide facts:
server access, the `sst` load plan and onboarding. Never edit it here. This folder holds only facts about this repo.
