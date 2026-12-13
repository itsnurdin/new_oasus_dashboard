# Rollback (user-run)

Run a step only after the exact command was approved (R16). None of them removes data, volumes or images (R7). The old
dashboard is never stopped by a rollback of `oasus-v2`. `<checkout>` = `/home/admin/oasus-v2`.

| Situation | Trigger | Action | Time |
|---|---|---|---|
| New release of `oasus-v2` is broken | smoke FAIL, 5xx in normal use, user rejects | `./scripts/rollback.sh` (redeploys the tag in `.release-previous`) or `./scripts/rollback.sh v0.1.2` | build + start, ~2-3 min |
| Parallel run (P4/P5): v2 misbehaves | any | `./scripts/rollback.sh --stop` - old stack keeps serving :3000 untouched | seconds |
| Backend flip (P5): Go API wrong | parity mismatch, 5xx | in `deploy/.env` set `FRONTEND_OASUS_API_URL=http://dashboard2-backend:8000/api/v1` and `COMPOSE_FILE=compose.yaml`, then `docker compose -p oasus-v2 up -d web` | seconds |
| Cutover (P6): v2 on :3000 wrong | any | `OASUS_WEB_PORT=3001` in `deploy/.env`, `docker compose -p oasus-v2 up -d web`, then `docker compose -p dashboard2 start frontend backend` | ~1 min |
| Public HTTPS edge misbehaves or must close | cert error, abuse, user decision | `OASUS_RELEASE_TAG=$(cat .release-current) docker compose -p oasus-v2 stop edge` stops only the edge (port 3000 freed, `oasus-v2-caddy-data` kept, `web` and the old stack keep running). Back to tunnel-only: `COMPOSE_FILE=compose.yaml` + `FRONTEND_ENVIRONMENT=loopback` in `deploy/.env`, `OASUS_RELEASE_TAG=$(cat .release-current) docker compose -p oasus-v2 up -d --remove-orphans web` | seconds |
| Old dashboard move to `127.0.0.1:3000` must be undone | edge stopped (row above) | in the old compose folder restore the file from the backup (`docker-compose.yml.bak-before-3000-move`), then `docker compose up -d --no-build --no-deps frontend`. Until then the old dashboard is reachable only via `ssh -N -L 13000:127.0.0.1:3000 oasusserver` and `http://127.0.0.1:13000`. Port 3000 is down while neither the edge nor the old dashboard holds it | ~1 min |
| DuckDNS token exposed | any | rotate at duckdns.org, rerun `deploy/scripts/put-duckdns-token.sh \| ssh ...` (deploy-vm.md Group 3b, step 3), `OASUS_RELEASE_TAG=$(cat .release-current) docker compose -p oasus-v2 restart edge` | seconds |
| Session incident (cookie or secret leaked) | any | rotate `FRONTEND_SESSION_SECRET` in `deploy/.env`, `docker compose -p oasus-v2 up -d web` (approval, R16). All sessions end | seconds |

## Rollback of the setup, per group

Details and commands: [deploy-vm.md](../docs/deployment/deploy-vm.md). Each command needs a fresh approval.

| Group | Undo |
|---|---|
| 1 deploy key, host pin, alias | delete the deploy key in GitHub, then remove `~/.ssh/oasus_v2_deploy*`, `ssh-keygen -R github.com`, delete the `Host github-oasus-v2` block |
| 2 clone | before the first deploy only: `rm -rf ~/oasus-v2`. After a deploy use `--stop` |
| 3 `.env` | `rm -f ~/oasus-v2/deploy/.env ~/oasus-v2/deploy/.env.new`, rerun `scripts/make-env-local.sh` |
| 3b old-dashboard move, DuckDNS, token, edge | stop the edge as in the matrix above; restore the old dashboard file from its backup (matrix); point the DuckDNS record away or delete it (operator, on the Mac); `rm -f ~/oasus-v2/deploy/secrets/duckdns_token` after the token was rotated or retired. No security group change is needed (3000 was already open). Keep the volume `oasus-v2-caddy-data` |
| 4 deploy | `./scripts/rollback.sh --stop`; full removal on request: `docker compose -p oasus-v2 down` (no `-v`), `docker image rm oasus-web:<tag>` |
| 5 tunnel | Ctrl+C. No VM write |

## P3 read switch (API v1 on oasus_v1.sst, 2026-12-13)
Back to public.sst: on the VM `cd ~/oasus-v2/deploy && OASUS_API_SCHEMA=public OASUS_RELEASE_TAG=<current tag> docker compose -p oasus-v2 up -d --no-deps --no-build api`,
check `/api/v1/sst/dates`, then apply `new_main_dashboard/backend/migrations/oasus/sql/P3_030_api_v1_reads_oasus_v1.rollback.sql`
with `ops/oasus_apply_sql.sh`. Both data copies exist; nothing is deleted.

## Compose by hand

`compose.yaml` requires `OASUS_RELEASE_TAG`, and `deploy/.env` does not hold it. The scripts export it from
`.release-current`. For a manual command use the same pattern:

```bash
OASUS_RELEASE_TAG=$(cat .release-current) docker compose -p oasus-v2 ps
```

Never run `docker compose config` without `--quiet`: it prints the hash and the secret.

`./scripts/rollback.sh --stop` and `--start` do this for you. A first deploy has no `.release-previous`: use `--stop`.

## Rules

- Keep the old project `dashboard2` (containers stopped, images and compose folder kept) for 30 days after cutover.
- Never `docker compose down -v`, `docker system prune`, `docker image prune` or `docker volume rm oasus-v2-caddy-data` during a rollback (a lost certificate volume can hit the Let's Encrypt rate limits).
- Never `docker compose -p dashboard2 down` while `oasus-v2` uses `dashboard2-network`.
- After a rollback: run `./scripts/smoke.sh`, then record what happened in `docs/PROGRESS.md` (and an incident note if
  users saw wrong data).
- A rollback never needs a database change: neither stack writes to Postgres.
