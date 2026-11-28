# deploy/

VM deployment of compose project `oasus-v2`. `<checkout>` = `/home/admin/oasus-v2` on the VM. Run a script on the VM only
after the user approved that exact command (R16); Claude runs only the approved list and otherwise verifies read-only.
Runbook: [../docs/deployment/deploy-vm.md](../docs/deployment/deploy-vm.md).

The old dashboard (`dashboard2`, `:3000`) is never stopped. The new web binds `127.0.0.1:3001` and is reached through
`ssh -N -L 127.0.0.1:13001:127.0.0.1:3001 oasusserver`.

| File | What |
|---|---|
| `compose.yaml` | `web` service (`${OASUS_WEB_BIND:-127.0.0.1}:${OASUS_WEB_PORT}`, loopback only, SSH tunnel, 3001 during the parallel run), limits (`mem_limit` 768m, `cpus` 1.0, `pids_limit` 128), internal network, external old-stack network with alias `oasus-v2-web` |
| `compose.api.yaml` | `api` overlay for P5 (no host port, read-only CSV mount, external DB network) |
| `compose.local.yaml` | LOCAL-ONLY project `oasus-v2-local` for Docker Desktop: web on `127.0.0.1:3100` against the fixture mock, no external network, gate off through `FRONTEND_AUTH_DISABLED=true`, `FRONTEND_ENVIRONMENT=development` (see [local-dev runbook](../docs/runbooks/local-dev.md#local-docker-stack)) |
| `env.example` | Variable NAMES for `deploy/.env` (the real file lives only on the VM, created from the Mac by `scripts/make-env-local.sh`) |
| `scripts/deploy.sh` | Approved-run: checkout a git tag, compose build + up, wait healthy |
| `scripts/smoke.sh` | Read-only smoke test (GETs + compose health), prints `RESULT PASS/FAIL` |
| `scripts/rollback.sh` | Approved-run: redeploy the previous tag, or `--stop` the project |
| `ROLLBACK.md` | Rollback matrix per phase |

The reference stack deploys to Kubernetes through Helm; OASUS runs Docker Compose on one VM, so only the shape of the
reference runbook (`REDEPLOY.md`) and its image hardening (non-root, read-only root filesystem, no new privileges)
are kept.

## Warnings

- Never `docker compose -p dashboard2 down` while `oasus-v2` uses `dashboard2-network`.
- `OASUS_WEB_BIND=0.0.0.0` is forbidden (the limiter trusts `X-Forwarded-For`).
- `FRONTEND_ENVIRONMENT=loopback` is ONLY for the P4 parallel run over the SSH tunnel on plain `http://127.0.0.1` (no Secure cookie, no HSTS; the password gate stays required). Behind TLS at cutover it MUST be `production`. `deploy.sh` fails on loopback with a bind other than `127.0.0.1`.
- Never `docker compose config` without `--quiet` (it prints the hash and the secret).
- P4 trade-off: `web` joins `dashboard2-network`, so it can also reach `dashboard2-redis` there.
- Session incident: rotate `FRONTEND_SESSION_SECRET`, then `docker compose -p oasus-v2 up -d web` (approval, R16).
- Build on the VM only in a quiet window. Abort at load above 3.5, available memory under 4 GB, or `crypto_live` not
  healthy (deploy-vm.md, Group 4).
