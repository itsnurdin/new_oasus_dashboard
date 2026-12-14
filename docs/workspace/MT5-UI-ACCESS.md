# MT5 UI access (KasmVNC behind nginx basic-auth) - step by step

> Hub canonical, mirrored by `tools/workspace/sync_workspace_docs.py`. Written 2026-12-15 at the operator's request.
> Scope: open the browser UI of an MT5 container (login to the broker, check the terminal). READ-ONLY access plus the
> operator's own login. Policy: R4 (no secret is ever written in a doc, a chat or a log) and R16 (any change of the Nomad
> job or a container restart needs the operator's fresh go). Related: `SERVER-AND-ACCESS.md`, `ECC/incidents/INC-003-*`
> (amarkets "Old version"), `ECC/incidents/INC-004-*` (fx).

## 0. Which server hosts which MT5

| Feed | SSH alias | Nomad job | Image (2026-12-15) | Note |
|---|---|---|---|---|
| amarkets (charts `aeth`, `abtc`) | `oasusserver3` | amarkets job (find it: `nomad job status`, step 6) | `mt5-trading:v1.2.1` (Wine 10.0) | **Never click "update MT5" here** (INC-003 / INC-004: build 6410 needs Wine >= 11.7, the image has 10.0) |
| fx (charts `fxeth`, `fxbtc`) | `oasusserver2` | `mt5-oasusserver2` | `mt5-trading:v2.0.0-wine11.10` | broker login done by the operator (KIRAMarkets) |

The container name changes when Nomad re-creates the allocation (`mt5-<alloc id>`), and so can the host bind. Always
look both up again (step 1); do not trust a copied value.

## 1. Find the container and its host bind (read-only)

Replace `<ALIAS>` by `oasusserver3` (amarkets) or `oasusserver2` (fx):

```
ssh <ALIAS> 'docker ps --format "{{.Names}} {{.Image}} {{.Status}}" | grep -i mt5'
ssh <ALIAS> 'docker port <CONTAINER>'
```

`docker port` prints `3000/tcp -> <HOST-BIND>:3000`. `<HOST-BIND>` is a private IP of that server (the port is not
published to the internet). Port 3000 = the web UI, 8001 = the MT5 bridge (do not tunnel it).

## 2. Open the SSH tunnel (on your Mac, keep the terminal open)

```
ssh -N -L 3300:<HOST-BIND>:3000 <ALIAS>
```

- `-N` = no shell; the terminal looks idle, that is normal. Stop with Ctrl+C.
- `Address already in use` = an old tunnel holds port 3300: close it (Ctrl+C in its terminal) or use another local port
  (`-L 3301:...`, then open `localhost:3301`). Check who listens: `lsof -iTCP:3300 -sTCP:LISTEN`.
- `ERR_CONNECTION_REFUSED` in the browser = the tunnel is not running (or points to the wrong server).
- Do not type a leading `!` in your own zsh (it negates the command).

## 3. Open the UI

Browser: `http://localhost:3300`. nginx asks for a user name and a password (basic-auth). A reachability check without
credentials: `ssh <ALIAS> 'curl -s -o /dev/null -w "%{http_code}\n" http://<HOST-BIND>:3000/'` must print `401`.

## 4. Get the user name and password (print on YOUR terminal only)

Never paste the values into a chat, a doc, a ticket or a commit (R4). Claude does not read them.

1. Names of the environment variables only (no values):
   ```
   ssh <ALIAS> "docker inspect <CONTAINER> --format '{{range .Config.Env}}{{println .}}{{end}}'" | cut -d= -f1
   ```
   Look for the names that contain USER and PASS (typical for this image family: `CUSTOM_USER`, `PASSWORD`; confirm with the
   list, the exact names depend on the image).
2. Print each value on your own screen (replace the name by the one found in 1):
   ```
   ssh <ALIAS> "docker exec <CONTAINER> printenv CUSTOM_USER"
   ssh <ALIAS> "docker exec <CONTAINER> printenv PASSWORD"
   ```
3. Clear the screen / terminal scrollback afterwards (`clear` and close the tab). Do not store the values in shell history
   (a leading space before the command keeps it out of zsh history when `HIST_IGNORE_SPACE` is set).

## 5. No env variable found: is it a htpasswd file?

Names of files only (no content):

```
ssh <ALIAS> "docker exec <CONTAINER> sh -c 'grep -rl auth_basic /etc/nginx 2>/dev/null; ls /config 2>/dev/null | head'"
```

A `.htpasswd` file holds a **hash**: the old password cannot be recovered from it. The only way out is a new password
(step 6).

## 6. Forgotten or exposed password: set a new one (operator go required, R16)

This changes the Nomad job and **restarts the MT5 container** (the feed of that broker stops for a few minutes; after the
restart the broker login may have to be done again in the UI). Do it outside trading hours and in a quiet window, one
feed at a time, never both together. Run it on the server that runs the Nomad server (`oasusserver`), with the Nomad
token of the operator exported in that shell (never typed into a chat):

1. `export NOMAD_ADDR=...` (as in `SERVER-AND-ACCESS.md`) and `export NOMAD_TOKEN=<Secret ID>` (the real token, not the
   placeholder text).
2. `nomad job status` to find the job name, then `nomad job inspect <JOB> > /tmp/<JOB>.json` and keep a copy as the backup.
3. Edit the password env value in the task `Env` block of that file (a new random value generated on your machine; do not
   reuse an old one).
4. `nomad job plan /tmp/<JOB>.json` and read the diff: only the env value may change (a `DestructiveUpdate` of 1 allocation
   is expected).
5. `nomad job run /tmp/<JOB>.json`, then `nomad job status <JOB>` until the new allocation is `running` and `healthy`.
6. Redo step 1 (the container name changed) and step 2 (tunnel), log in with the new password.
7. Delete `/tmp/<JOB>.json` (it holds the secret) after the check.
8. Verify the feed again (read-only): the live worker (`docker logs oasus-live-live-1`) and the `live_cycle` table show the
   chart ok again; amarkets after a restart: expect `aeth` / `abtc` bars to resume within a few minutes.
Rolling the Nomad token and the KasmVNC password is still pending (operator: "nanti", 2026-12-13).

## 7. Safety checklist

- Do not click "update MT5" on amarkets (Wine 10.0 image): the terminal then shows "Old version" and the feed halts
  (INC-003 / INC-004). If an update was clicked by accident: stop, follow INC-003, do not retry.
- Read-only inspection (steps 1-5) is allowed at any time; steps 6 and any `docker restart` / `nomad job run` need the
  operator's fresh go.
- The UI shows the broker account: do not take screenshots that include account numbers or balances into a chat or a doc.
- Close the tunnel (Ctrl+C) when you are done.
