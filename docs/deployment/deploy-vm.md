# Runbook: deploy to the VM (user-run, parallel run on :3001)

Every command on the VM is run by the user (R16). Claude prepares the tag, the checklist and the commands, then
verifies read-only (GET, `docker ps`, `docker logs`). Never `down -v`, never prune (R7).

## Topology during the parallel run (P4-P5)

| Project | Service | Host port | Upstream |
|---|---|---|---|
| `dashboard2` (old, untouched) | frontend / backend / redis | 3000 / 8000 / - | Postgres via current config |
| `oasus-v2` (this repo) | `web` | 3001 (`OASUS_WEB_PORT`) | P4: `http://dashboard2-backend:8000/api/v1` over the external network `dashboard2-network` |
| `oasus-v2` | `api` (P5) | none | `postgres_container:5432` over the external DB network (name UNVERIFIED: read-only `docker network ls` first) |

## One-time setup (user, on the VM)

1. Read-only facts first: `docker network ls`, `docker inspect dashboard2-backend --format '{{json .NetworkSettings.Networks}}'`,
   `docker inspect postgres_container --format '{{json .NetworkSettings.Networks}}'`. Put the names into the VM `.env`
   (`OASUS_OLD_STACK_NETWORK`, `OASUS_DB_NETWORK`).
2. Clone the repo to a folder next to the old stack (not inside it):
   `git clone https://github.com/itsnurdin/new_oasus_dashboard.git` (read access token handled by the user).
3. Create `deploy/.env` from `deploy/env.example`. Values are typed by the user; secrets never leave the VM.

## Each release

```bash
cd <vm-checkout>/deploy
./scripts/deploy.sh v0.1.0        # fetch tags, checkout, compose -p oasus-v2 up -d --build, wait for healthy
./scripts/smoke.sh                # RESULT PASS expected
```

`deploy.sh` refuses to run with a dirty checkout, a missing `.env`, or a tag that does not exist.

## Verify (Claude may do this read-only)

- `GET http://<vm>:3001/api/health` -> 200 `{status:"ok"}`.
- `GET http://<vm>:3001/api/sst/grouped?date_filter=2026-09-08&zone=Zone%201` (BFF path; upstream `/api/v1/sst/grouped`) -> 6 charts, sum 58.
- `docker ps --filter label=com.docker.compose.project=oasus-v2` -> healthy.

## Cutover (P6, separate approval)

1. `OASUS_WEB_PORT=3000` requires the old frontend to release :3000 first: `docker compose -p dashboard2 stop frontend`
   (user, approved separately), then `./scripts/deploy.sh <same-tag>`.
2. Keep the old images and compose folder for 30 days.
3. Update the hub docs (`SERVER-AND-ACCESS.md`, `WORKSPACE-MAP.md`, `DEPLOYMENT-PLAN.md`, `START-HERE.md`) and sync.

## Rollback

See [../../deploy/ROLLBACK.md](../../deploy/ROLLBACK.md). Parallel run: `docker compose -p oasus-v2 stop` leaves the old
stack serving. Backend flip: set `FRONTEND_OASUS_API_URL` back to `http://dashboard2-backend:8000/api/v1`, then
`docker compose -p oasus-v2 up -d web`.
