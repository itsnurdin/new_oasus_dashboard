# Rollback (user-run)

Every step runs on the VM by the user (R16). None of them removes data, volumes or images (R7).

| Situation | Trigger | Action | Time |
|---|---|---|---|
| New release of `oasus-v2` is broken | smoke FAIL, 5xx in normal use, user rejects | `./scripts/rollback.sh` (redeploys the tag in `.release-previous`) or `./scripts/rollback.sh v0.1.2` | build + start, ~2-3 min |
| Parallel run (P4/P5): v2 misbehaves | any | `./scripts/rollback.sh --stop` - old stack keeps serving :3000 untouched | seconds |
| Backend flip (P5): Go API wrong | parity mismatch, 5xx | in `deploy/.env` set `FRONTEND_OASUS_API_URL=http://dashboard2-backend:8000/api/v1` and `COMPOSE_FILE=compose.yaml`, then `docker compose -p oasus-v2 up -d web` | seconds |
| Cutover (P6): v2 on :3000 wrong | any | `OASUS_WEB_PORT=3001` in `deploy/.env`, `docker compose -p oasus-v2 up -d web`, then `docker compose -p dashboard2 start frontend backend` | ~1 min |

## Compose by hand

`compose.yaml` requires `OASUS_RELEASE_TAG`, and `deploy/.env` does not hold it. The scripts export it from
`.release-current`. For a manual command use the same pattern:

```bash
OASUS_RELEASE_TAG=$(cat .release-current) docker compose -p oasus-v2 ps
```

`./scripts/rollback.sh --stop` and `--start` do this for you. A first deploy has no `.release-previous`: use `--stop`.

## Rules

- Keep the old project `dashboard2` (containers stopped, images and compose folder kept) for 30 days after cutover.
- Never `docker compose down -v`, `docker system prune` or `docker image prune` during a rollback.
- After a rollback: run `./scripts/smoke.sh`, then record what happened in `docs/PROGRESS.md` (and an incident note if
  users saw wrong data).
- A rollback never needs a database change: neither stack writes to Postgres.
