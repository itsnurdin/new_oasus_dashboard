# Server Access — `oasusserver` (R16)

> Shared rule: canonical copy in the hub `new_main_crypto/.claude/rules/`, mirrored into every OASUS repo.
> Authorized by the user on 2026-10-23: Claude MAY use SSH to `oasusserver` for READ-ONLY inspection.
> Facts (host, containers, table, backups, SSH setup per PC): `docs/workspace/SERVER-AND-ACCESS.md`.

## Allowed (read-only)
- `ssh oasusserver` + `docker ps/logs/inspect`, `ls`, `cat`/`head` of NON-secret files, `scp` FROM the server.
- Postgres `SELECT` / `COPY ... TO STDOUT` only, via `docker exec -i postgres_container psql -U myuser -d forex` with SQL on
  stdin (tables `sst`, `*_result`, `*_result_utcmin3/6`; `sst.timestamp` is timestamptz, compare with `+00`). Use
  `printenv POSTGRES_USER` only — never print passwords.
- HTTP GET against the server dashboard (`http://54.183.150.92:3000`, e.g. `/api/v1/sst/grouped?date_filter=YYYY-MM-DD`).

## Forbidden without fresh explicit user approval for THAT action
- Any write: `INSERT/UPDATE/DELETE/DROP/TRUNCATE/ALTER`, `docker restart/stop/rm/compose up`, `docker exec` that mutates,
  editing server scripts (the user's standing rule: "Jangan mengubah script di SERVER", except range/retrieval changes for
  dashboard loads). Approval of one migration does not cover the next.
- Reading `.env` / secrets (R4). Deploying to dashboard data dirs without a backup + the user's request.

## How an approved `sst` write is done
`docs/workspace/DEPLOYMENT-CHECKLIST.md` (gates) + `docs/workspace/Progress/13c-SST-LOAD-FROM-SYSTEM-C-RUNBOOK.md` (commands):
backup (read-only COPY into `new_main_crypto/data_source/sst_server_backups/`) -> dry-run `BEGIN..ROLLBACK` -> user "go" ->
apply with `psql -v ON_ERROR_STOP=1` -> verify read-only. If the session's permission classifier refuses the remote write,
give the user the exact command to run and verify afterwards.
