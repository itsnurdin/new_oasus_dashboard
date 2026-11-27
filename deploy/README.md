# deploy/

VM deployment of compose project `oasus-v2`. Everything here is run by the user on the VM (R16); Claude prepares and
verifies read-only. Runbook: [../docs/deployment/deploy-vm.md](../docs/deployment/deploy-vm.md).

| File | What |
|---|---|
| `compose.yaml` | `web` service (`${OASUS_WEB_BIND:-127.0.0.1}:${OASUS_WEB_PORT}`, loopback behind a TLS reverse proxy, 3001 during the parallel run), internal network, external old-stack network |
| `compose.api.yaml` | `api` overlay for P5 (no host port, read-only CSV mount, external DB network) |
| `compose.local.yaml` | LOCAL-ONLY project `oasus-v2-local` for Docker Desktop: web on `127.0.0.1:3100` against the fixture mock, no external network, gate off through `FRONTEND_AUTH_DISABLED=true`, `FRONTEND_ENVIRONMENT=development` (see [local-dev runbook](../docs/runbooks/local-dev.md#local-docker-stack)) |
| `env.example` | Variable NAMES for `deploy/.env` (the real file lives only on the VM) |
| `scripts/deploy.sh` | USER-RUN: checkout a git tag, compose build + up, wait healthy |
| `scripts/smoke.sh` | Read-only smoke test (GETs + compose health), prints `RESULT PASS/FAIL` |
| `scripts/rollback.sh` | USER-RUN: redeploy the previous tag, or `--stop` the project |
| `ROLLBACK.md` | Rollback matrix per phase |

The reference stack deploys to Kubernetes through Helm; OASUS runs Docker Compose on one VM, so only the shape of the
reference runbook (`REDEPLOY.md`) and its image hardening (non-root, read-only root filesystem, no new privileges)
are kept.
