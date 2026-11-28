# deploy/

VM deployment of compose project `oasus-v2`. `<checkout>` = `/home/admin/oasus-v2` on the VM. Run a script on the VM only
after the user approved that exact command (R16); Claude runs only the approved list and otherwise verifies read-only.
Runbook: [../docs/deployment/deploy-vm.md](../docs/deployment/deploy-vm.md).

The old dashboard (`dashboard2`) is never stopped. The new web binds `127.0.0.1:3001` and is reached through
`ssh -N -L 127.0.0.1:13001:127.0.0.1:3001 oasusserver`. With the edge overlay the new dashboard is public on
`https://<OASUS_EDGE_HOST>:3000` and the old dashboard first moves (approved step) to `127.0.0.1:3000`, reached through
`ssh -N -L 13000:127.0.0.1:3000 oasusserver` and `http://127.0.0.1:13000`.

| File | What |
|---|---|
| `compose.yaml` | `web` service (`${OASUS_WEB_BIND:-127.0.0.1}:${OASUS_WEB_PORT}`, loopback only, SSH tunnel, 3001 during the parallel run), limits (`mem_limit` 768m, `cpus` 1.0, `pids_limit` 128), internal network, external old-stack network with alias `oasus-v2-web` |
| `compose.api.yaml` | `api` overlay for P5 (no host port, read-only CSV mount, external DB network) |
| `compose.edge.yaml` + `Caddyfile` | OPTIONAL public HTTPS edge on port 3000 only (no 80, no 443): Caddy built from `Dockerfile.edge` (`caddy:2-builder-alpine` and `caddy:2-alpine` pinned by digest, plugin `caddy-dns/duckdns` pinned), non-root, `cap_drop ALL`, publishes `0.0.0.0:3000` (or `OASUS_EDGE_BIND`), joins only `oasus-v2-internal`, proxies to `web:3000`; certificate by DNS-01 through DuckDNS, the token read from the file secret `secrets/duckdns_token`; hostname `OASUS_EDGE_HOST`, ACME CA `OASUS_EDGE_ACME_CA` (default Let's Encrypt STAGING), optional `OASUS_EDGE_ACME_EMAIL`, `OASUS_EDGE_ALLOW_CIDR`, `OASUS_EDGE_UID`; certificates in the named volume `oasus-v2-caddy-data` (never removed). Enable with `COMPOSE_FILE=compose.yaml:compose.edge.yaml`; steps in [deploy-vm.md](../docs/deployment/deploy-vm.md) Groups 3b and 5b |
| `compose.local.yaml` | LOCAL-ONLY project `oasus-v2-local` for Docker Desktop: web on `127.0.0.1:3100` against the fixture mock, no external network, gate off through `FRONTEND_AUTH_DISABLED=true`, `FRONTEND_ENVIRONMENT=development` (see [local-dev runbook](../docs/runbooks/local-dev.md#local-docker-stack)) |
| `env.example` | Variable NAMES for `deploy/.env` (the real file lives only on the VM, created from the Mac by `scripts/make-env-local.sh`) |
| `scripts/deploy.sh` | Approved-run: checkout a git tag, compose build (one service at a time) + up, wait healthy; `--build-only` builds without the port check or up; with the edge overlay also checks host, `production`, bind, the token file (mode 600, owner, one UUID line) and free port 3000 |
| `scripts/edge-lib.sh` | Sourced helpers: hostname validator, edge patterns, token file check |
| `scripts/put-duckdns-token.sh` | Run by the user on the Mac: reads the DuckDNS token from the tty, prints it to stdout for `ssh ... > deploy/secrets/duckdns_token` |
| `scripts/smoke.sh` | Read-only smoke test (GETs + compose health), prints `RESULT PASS/FAIL`; `--edge <host> [--port N] [--insecure]` checks `https://<host>:3000` (`--insecure` for the staging certificate, ends PARTIAL) |
| `scripts/rollback.sh` | Approved-run: redeploy the previous tag, or `--stop` the project |
| `ROLLBACK.md` | Rollback matrix per phase |

The reference stack deploys to Kubernetes through Helm; OASUS runs Docker Compose on one VM, so only the shape of the
reference runbook (`REDEPLOY.md`) and its image hardening (non-root, read-only root filesystem, no new privileges)
are kept.

## Warnings

- With the edge overlay the dashboard is PUBLIC. The gate password is the only app-level protection (random, at least 20
  characters; limiter 10 per minute per IP; scrypt N=16384). `FRONTEND_ENVIRONMENT` must be `production`;
  `OASUS_WEB_BIND` stays `127.0.0.1`; keep `oasus-v2-caddy-data`; start with the Let's Encrypt staging CA. The DuckDNS
  token lives only in `deploy/secrets/duckdns_token` on the VM (mode 600, git-ignored, compose file secret), never in `.env`, an
  env var or the image. Rotate it at duckdns.org, rerun `put-duckdns-token.sh`, then `docker compose restart edge`. Port 3000 is
  down between the move of the old dashboard and the edge coming up. The Elastic IP status of the VM public IP is
  UNVERIFIED: if it changes, update the DuckDNS record.
- Never `docker compose -p dashboard2 down` while `oasus-v2` uses `dashboard2-network`.
- `OASUS_WEB_BIND=0.0.0.0` is forbidden (the limiter trusts `X-Forwarded-For`).
- `FRONTEND_ENVIRONMENT=loopback` is ONLY for the P4 parallel run over the SSH tunnel on plain `http://127.0.0.1` (no Secure cookie, no HSTS; the password gate stays required). Behind TLS at cutover it MUST be `production`. `deploy.sh` fails on loopback with a bind other than `127.0.0.1`.
- Never `docker compose config` without `--quiet` (it prints the hash and the secret).
- P4 trade-off: `web` joins `dashboard2-network`, so it can also reach `dashboard2-redis` there.
- Session incident: rotate `FRONTEND_SESSION_SECRET`, then `docker compose -p oasus-v2 up -d web` (approval, R16).
- Build on the VM only in a quiet window. Abort at load above 3.5, available memory under 4 GB, or `crypto_live` not
  healthy (deploy-vm.md, Group 4).
