# Server and access — VM `oasusserver` (dashboard + Postgres `forex.sst`)

> Canonical in the hub `new_main_crypto/docs/workspace/` (mirrored). Policy rule: `.claude/rules/server-access.md` (R16).
> SSH setup for a new laptop: section 3 (moved here from `new_main_crypto/docs/ops/SSH-ACCESS-OASUSSERVER.md`).
> No secrets in this file: no passwords, no private keys, no `.env` contents (R4).

## 1. Facts
| Item | Value |
|---|---|
| SSH alias (every PC) | `oasusserver` (in `~/.ssh/config`; Windows: `%USERPROFILE%\.ssh\config`) |
| Host / user / port | `54.183.150.92` / `admin` / `22` |
| Dashboard (HTTP, no SSH needed) | `http://54.183.150.92:3000` (page "Crypto Set Story" reads `sst`) |
| API used by checks | `GET /api/v1/sst/dates`, `/api/v1/sst/grouped?date_filter=YYYY-MM-DD`, `/api/v1/sst/?date_filter=...&zone=Zone%201`, `/api/v1/pipeline/<pair>` |
| Containers | `postgres_container` (DB), `dashboard2-backend` (FastAPI), `dashboard2-frontend` (nginx), `dashboard2-redis` (not used by sst) |
| Dashboard compose / source on the VM | `/home/admin/dashboard2/docker-compose.yml`, `/home/admin/dashboard2/backend` (VM source != repo; reconcile read-only before trusting either) |
| Postgres access (read) | `ssh oasusserver 'docker exec -i postgres_container psql -U myuser -d forex'` with SQL on stdin |
| Table | `forex.sst`: `id, timestamp (timestamptz), date, pair, story_action, type, zone, detection_zone, status, pips, aq_num, aq_type, action, glossary text[], created_at` (`new_main_dashboard/backend/migrations/003_*.sql`, 005, 007). "forex" = the database; the schema is `public` (`\d sst`, 2026-11-27) |
| Market tables | `<platform>_<pair>_result` (+ `_utcmin6`, `_utcmin3`): `time` is text in LOCAL wall-clock time. The base table is New York (EST/EDT), `_utcmin6` is UTC-6 and `_utcmin3` is UTC-3. It is not UTC (F-080, 2026-11-27) |
| Pairs in `sst` | `poly-ethusd, poly-btcusd, fx-ethusd, fx-btcusd, amarket-ethusd, amarket-btcusd` (= peth, pbtc, fxeth, fxbtc, aeth, abtc) |
| Local backups of `sst` (read-only COPY before every write; tracked) | `<ROOT>/new_main_crypto/data_source/sst_server_backups/sst_before_0NN_YYYYMMDD.csv` (024-044 + earlier) |
| Nightly DB backup (since 2026-12-13, D-42) | systemd user timers of `admin`: `oasus-backup.timer` 01:30 ET -> `~/oasus-backups/{daily,monthly}/forex_<ET stamp>.dump` (+ `.sha256`, `.counts`, `.globals.sql`; 14 daily / 12 monthly), `oasus-restore-verify.timer` Sunday 03:00 ET (throwaway container); scripts `~/oasus-ops/` = `new_main_dashboard/backend/migrations/oasus/ops/`; logs `~/oasus-backups/*.log`; check `systemctl --user list-timers` |
| Schema `oasus` (since 2026-12-13, D-42) | ledger `oasus.schema_migration` (+ `_current` view; tracks `oasus`, `legacy_sst`, `out_of_band`), versioned load tables; roles `oasus_owner` / `oasus_loader` / `oasus_publisher` / `oasus_live_writer` NOLOGIN; `public.sst` + API v1 unchanged |
| VM-side backups (made by user-run deploy scripts) | `/home/admin/sst_backups/sst_before_0NN_*.csv` |
| Single Story CSVs served by the dashboard | `/home/admin/dashboard2/data/rows/` (backups next to it, e.g. `rows_backup_pre_p19_20261108/`) |

## 2. Access policy (R16, summary)
- Allowed without asking: `ssh oasusserver` + `docker ps/logs/inspect`, `ls`, reading non-secret files, `scp` FROM the VM,
  Postgres `SELECT` / `COPY ... TO STDOUT`, HTTP GET.
- Needs the user's fresh explicit approval for THAT write: any `INSERT/UPDATE/DELETE/ALTER/DROP/TRUNCATE`, writing files,
  `docker restart/stop/rm/compose up`, editing server scripts ("Jangan mengubah script di SERVER").
- Never: read `.env` / passwords / keys; print `POSTGRES_PASSWORD`. Use `printenv POSTGRES_USER` only if the user name is needed.
- The Claude Code auto-mode classifier can refuse a remote write even after approval ("Remote Shell Writes" / "Modify Shared
  Resources"). Then: prepare the SQL / script in the dashboard repo, the user runs it, Claude verifies read-only afterwards.

## 3. SSH setup on a new laptop (key per laptop; never commit a private key)
1. On the new laptop create a key: `ssh-keygen -t ed25519 -C "oasus-<pc>-<yyyymmdd>" -f ~/.ssh/oasus_ed25519`
   (Windows PowerShell: `ssh-keygen -t ed25519 -C "oasus-<pc>-<yyyymmdd>" -f $env:USERPROFILE\.ssh\oasus_ed25519`).
2. Send ONLY the public key (`oasus_ed25519.pub`) to a PC that already has access; there (server write, needs approval):
   `ssh oasusserver 'umask 077; mkdir -p ~/.ssh; cat >> ~/.ssh/authorized_keys' < oasus_<pc>.pub`
3. Alias in `~/.ssh/config`:
   ```
   Host oasusserver
       HostName 54.183.150.92
       User admin
       Port 22
       IdentityFile ~/.ssh/oasus_ed25519
       IdentitiesOnly yes
       ServerAliveInterval 30
   ```
4. Read-only test: `ssh oasusserver "whoami; docker ps --format '{{.Names}} {{.Status}}'"`.
- Alternative: an existing shared `.pem` moved through a secure channel (never git / mail / chat), `chmod 400`.
- **Before leaving a PC that has access, register the next PC's key** (or keep a second authorised key / cloud-console access
  owned by the user): a new key can only be added from a PC that already gets in. The old shared key (once committed to repo A
  history) should be rotated as part of this.
- Revoke a laptop: remove its public-key line (by comment) from the VM `~/.ssh/authorized_keys` (server write, approval).
- Troubleshooting: `Permission denied (publickey)` -> key permissions / `IdentityFile` / key registered (`ssh -v`);
  `Connection timed out` / `refused` -> firewall / security group for the new IP (seen 2026-10-28 from one laptop);
  `REMOTE HOST IDENTIFICATION HAS CHANGED` -> confirm the IP before `ssh-keygen -R 54.183.150.92`.

## 4. Read-only snippets (PowerShell and bash both work; SQL goes on stdin)
```bash
# rows per trading day window
echo "select count(*) from sst where timestamp >= '2026-09-08 17:00' and timestamp < '2026-09-09 17:00';" \
  | ssh oasusserver 'docker exec -i postgres_container psql -U myuser -d forex -At'
# full-table backup (read-only COPY) into the hub (tracked), run from <ROOT>
echo "COPY (SELECT * FROM sst ORDER BY id) TO STDOUT WITH CSV HEADER;" \
  | ssh oasusserver 'docker exec -i postgres_container psql -U myuser -d forex' \
  > new_main_crypto/data_source/sst_server_backups/sst_before_041_YYYYMMDD.csv
# API
curl -s "http://54.183.150.92:3000/api/v1/sst/grouped?date_filter=2026-09-09" -o grouped.json
```
PowerShell: pipe a here-string (`@' ... '@ | ssh oasusserver '...'`); redirect with `> file` writes UTF-16 in Windows
PowerShell 5.1 - use `| Out-File -Encoding utf8 file` or run the command through `cmd /c` when a byte-exact CSV is needed.

## MT5 browser UI (tunnel, login)
Step by step (which server hosts which MT5, SSH tunnel, where the nginx basic-auth login comes from, how to set a new password): `MT5-UI-ACCESS.md`.
