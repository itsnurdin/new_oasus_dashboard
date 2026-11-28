# Runbook: deploy to the VM (parallel run on 127.0.0.1:3001)

Notation: `<checkout>` = `/home/admin/oasus-v2` on the VM. `<ROOT>` = the workspace checkout of this repo on the Mac.
`<tag>` = the release git tag. `<VM host>` = the public address of `oasusserver`.

Run a VM write only after the user approved that exact command (R16). Claude runs only the approved list. Read-only
checks (HTTP GET, `docker ps/logs/inspect`, `SELECT`) need no approval. Never `down -v`, never prune, never `rm -rf` data
(R7). Never print a secret (R4).

## Decisions this runbook follows

- The old dashboard (project `dashboard2`, `:3000`) stays up and untouched. Both dashboards run side by side. Nothing
  here stops, restarts or rebuilds it.
- The new web binds `127.0.0.1:3001` only. The operator reaches it through an SSH tunnel. No public port, no TLS proxy.
- The VM builds the image from a git tag. It clones over SSH with a dedicated read-only deploy key.
- The `.env` is created on the Mac and piped to the VM. No secret is typed on the VM.
- Operator choice for the build (council fix 8): **build on the VM**, in a quiet window, with read-only monitoring.
  The alternative (build `linux/amd64` on the Mac, then `docker save | ssh docker load`) avoids a build spike on the VM
  but departs from this decision. Switch only if the user asks.

## Topology during the parallel run (P4-P5)

| Project | Service | Host port | Upstream |
|---|---|---|---|
| `dashboard2` (old, untouched) | frontend / backend / redis | 3000 / 8000 / 6379 | Postgres via current config |
| `oasus-v2` (this repo) | `web` | `127.0.0.1:3001` | P4: `http://dashboard2-backend:8000/api/v1` over `dashboard2-network` |
| `oasus-v2` | `api` (P5) | none | `postgres_container:5432` over the external DB network |

**P4 trade-off.** `web` joins `dashboard2-network`. It can therefore reach `dashboard2-redis` and every other container
on that network, not only the backend. The container is read-only, has no capabilities, and runs under the limits in
`compose.yaml`. Accept this for P4. P5 removes the join.

## Warnings

- **Never** run `docker compose -p dashboard2 down` (or `down -v`) while `oasus-v2` uses `dashboard2-network`. The
  network cannot be removed while a container is attached, and the old stack must keep serving.
- **Never** stop, restart or rebuild the old dashboard during the parallel run. Cutover (P6) is a separate approval.
- `OASUS_WEB_BIND=0.0.0.0` is **forbidden**. The login limiter trusts `X-Forwarded-For`. `deploy.sh` warns on any
  value other than `127.0.0.1`.
- **Session incident response.** Rotate `FRONTEND_SESSION_SECRET` in `<checkout>/deploy/.env`, then
  `docker compose -p oasus-v2 up -d web` (an R16 write: needs approval). All sessions end.
- **Never** run `docker compose config` without `--quiet`. It prints the hash and the secret. Use
  `docker compose config --quiet`.

## Group 0: baseline evidence (read-only)

Run before any write. Save the output on the Mac in a scratch folder as `baseline-before.txt`.

```bash
ssh -o BatchMode=yes oasusserver "docker inspect -f '{{.Name}} {{.Id}} {{.State.StartedAt}} {{.State.Health.Status}}' dashboard2-frontend dashboard2-backend dashboard2-redis crypto_live postgres_container; docker network inspect dashboard2-network -f '{{range .Containers}}{{.Name}} {{end}}'; ss -ltn | grep -E ':(3000|3001|8000)\b'; uptime; df -h /; free -m" | tee baseline-before.txt
curl -sS -o /dev/null -w '%{http_code}\n' http://<VM host>:3000/
```

Pass when: the file exists, the old dashboard answers 200, no listener on `3001`, `docker compose ls` shows no
`oasus-v2`. Rollback: none (read-only).

## Group 1: deploy key and GitHub host key

All steps need an exact approval. The key is ed25519, dedicated to this repo, read-only, and lives only in the
`admin` user's `~/.ssh`. `authorized_keys` is never touched.

1. **Create the key** (VM write):
   ```bash
   ssh -o BatchMode=yes oasusserver 'bash -s' <<'REMOTE'
   set -euo pipefail
   umask 077
   mkdir -p ~/.ssh && chmod 700 ~/.ssh
   [ -e ~/.ssh/oasus_v2_deploy ] || ssh-keygen -t ed25519 -N "" -C "oasus-v2-deploy@oasusserver" -f ~/.ssh/oasus_v2_deploy
   ls -l ~/.ssh/oasus_v2_deploy ~/.ssh/oasus_v2_deploy.pub
   REMOTE
   ```
2. **Show the public key** (read-only; the private key is never printed):
   `ssh -o BatchMode=yes oasusserver 'cat ~/.ssh/oasus_v2_deploy.pub'`.
3. **Register it (user, GitHub UI).** Repo `itsnurdin/new_oasus_dashboard` > Settings > Deploy keys > Add deploy key.
   Title `oasusserver oasus-v2 read-only`. Do **not** tick "Allow write access". The list must show "Read-only".
4. **Pin the github.com host key** from an independent channel. The script compares the scanned fingerprint with the
   one `api.github.com/meta` publishes and aborts on a mismatch:
   ```bash
   ssh -o BatchMode=yes oasusserver 'bash -s' <<'REMOTE'
   set -euo pipefail
   umask 077
   tmp="$(mktemp)"; trap 'rm -f "$tmp"' EXIT
   ssh-keyscan -t ed25519 github.com 2>/dev/null > "$tmp"
   got="$(ssh-keygen -lf "$tmp" | awk '{print $2}')"
   want="SHA256:$(curl -fsS --max-time 15 https://api.github.com/meta | python3 -c 'import sys,json;print(json.load(sys.stdin)["ssh_key_fingerprints"]["SHA256_ED25519"])')"
   echo "got=$got"; echo "want=$want"
   [ "$got" = "$want" ] || { echo "FINGERPRINT MISMATCH, abort" >&2; exit 1; }
   touch ~/.ssh/known_hosts
   ssh-keygen -F github.com -f ~/.ssh/known_hosts >/dev/null || cat "$tmp" >> ~/.ssh/known_hosts
   REMOTE
   ```
5. **Add the SSH alias** `github-oasus-v2`. It uses only this key (`IdentitiesOnly yes`), refuses unknown hosts
   (`StrictHostKeyChecking yes`) and never forwards an agent (do not use `ssh -A`):
   ```bash
   ssh -o BatchMode=yes oasusserver 'bash -s' <<'REMOTE'
   set -euo pipefail
   umask 077
   grep -q '^Host github-oasus-v2$' ~/.ssh/config 2>/dev/null || cat >> ~/.ssh/config <<'EOF'
   Host github-oasus-v2
     HostName github.com
     User git
     IdentityFile ~/.ssh/oasus_v2_deploy
     IdentitiesOnly yes
     StrictHostKeyChecking yes
   EOF
   chmod 600 ~/.ssh/config
   REMOTE
   ```

Verify (read-only): `ssh oasusserver 'ssh -o BatchMode=yes -T github-oasus-v2; echo exit=$?'` greets the repo (exit 1 is
normal). `git ls-remote --tags git@github-oasus-v2:itsnurdin/new_oasus_dashboard.git <tag>` prints the tag SHA; note it.
`authorized_keys` is unchanged.

| Rollback of the setup (Group 1) | Command (fresh approval each) |
|---|---|
| Key files | User deletes the deploy key in GitHub first, then `ssh oasusserver 'rm -f ~/.ssh/oasus_v2_deploy ~/.ssh/oasus_v2_deploy.pub'` |
| Host pin | `ssh oasusserver 'ssh-keygen -R github.com'` (touches only the admin `known_hosts`) |
| Alias | `ssh oasusserver 'sed -i "/^Host github-oasus-v2$/,/^  StrictHostKeyChecking yes$/d" ~/.ssh/config'` |

## Group 2: clone the tag into `<checkout>`

Needs an exact approval. The tag must exist on `origin` first (the user approves the push, R1).

```bash
ssh -o BatchMode=yes oasusserver 'bash -s' <<'REMOTE'
set -euo pipefail
cd ~
TAG=<tag>
if [ ! -e oasus-v2 ]; then
  git clone --quiet --branch "$TAG" git@github-oasus-v2:itsnurdin/new_oasus_dashboard.git oasus-v2
else
  git -C oasus-v2 remote get-url origin | grep -q 'github-oasus-v2:itsnurdin/new_oasus_dashboard' || { echo "oasus-v2 exists but is not this repo, abort" >&2; exit 1; }
  git -C oasus-v2 fetch --tags --quiet origin
  git -C oasus-v2 checkout --quiet --detach "$TAG"
fi
git -C oasus-v2 describe --tags --exact-match
git -C oasus-v2 rev-parse HEAD
REMOTE
```

Verify (read-only): `git -C ~/oasus-v2 status --porcelain | wc -l` is 0; the scripts are executable; no `.env` is tracked;
`HEAD` equals the `ls-remote` SHA (for an annotated tag compare with the `<tag>^{}` line).

| Rollback of the setup (Group 2) | Command |
|---|---|
| Before the first deploy | `ssh oasusserver 'rm -rf ~/oasus-v2'` (R7: fresh approval; the folder holds no data yet) |
| After a deploy | Do not delete. Use `./scripts/rollback.sh --stop` (Group 4) |

## Group 3: create `<checkout>/deploy/.env` from the Mac

The user runs the make-env tool in their own Mac terminal. Claude never runs it with a real password. The tool:

- reads the gate password twice with `read -rs` from `/dev/tty` (minimum 20 characters; it refuses a weaker one), so the
  password never enters the chat, argv, the environment of a child process or a log;
- hashes it on the Mac (the VM has no node or bun) with `web/scripts/hash-password.mjs`, which reads the password from stdin;
- draws `FRONTEND_SESSION_SECRET` with `openssl rand -base64 48` (url-safe, 64 characters);
- prints the complete `deploy/.env` body to STDOUT only. Prompts and messages go to stderr. Nothing is written to disk.
  It refuses to print to a terminal.

The exact two-part command (the VM side runs only after the user approved it, R16):

```bash
deploy/scripts/make-env-local.sh | ssh oasusserver "umask 077; cat > /home/admin/oasus-v2/deploy/.env.new && chmod 600 /home/admin/oasus-v2/deploy/.env.new && mv -n /home/admin/oasus-v2/deploy/.env.new /home/admin/oasus-v2/deploy/.env"
```

- `umask 077`, write `.env.new`, `chmod 600`, `mv -n` to `.env`. `mv -n` does not overwrite an existing `.env`; remove a wrong
  one first (rollback table below).
- The hash line is single-quoted so compose keeps the `$` signs.
- Keys: `COMPOSE_FILE=compose.yaml`, `OASUS_WEB_PORT=3001`, `OASUS_WEB_BIND=127.0.0.1`, `FRONTEND_ENVIRONMENT=loopback` (P4 tunnel run only; `production` behind TLS at cutover), `FRONTEND_OASUS_API_URL=http://dashboard2-backend:8000/api/v1`, `OASUS_OLD_STACK_NETWORK=dashboard2-network`, `FRONTEND_OASUS_ACCESS_HASH`, `FRONTEND_SESSION_SECRET`, `FRONTEND_UPSTREAM_TIMEOUT_MS=30000`. No `OASUS_RELEASE_TAG`, no `FRONTEND_AUTH_DISABLED`.
- Tests: `node --test scripts/make-env-local.test.mjs` and `web/tests/unit/lib/auth/make-env-local.test.ts`. They use a
  test-only hook, `OASUS_MAKE_ENV_TEST=1 OASUS_MAKE_ENV_TEST_PASSWORD_FD=3`, which reads the password from fd 3. The script
  refuses the hook unless `OASUS_MAKE_ENV_TEST=1` is set, and accepts only fd 3. Never use it with a real password.

Claude may verify names only (never values):

```bash
ssh oasusserver 'cd ~/oasus-v2/deploy; stat -c "%a %U:%G %s bytes" .env; cut -d= -f1 .env; git status --porcelain --ignored | grep -F deploy/.env'
```

Pass when: mode `600`, owner `admin`, names only, and `.env` shows as ignored (`!!`). Check the secret length (64) and the
`scrypt$` prefix with `awk` or `grep -c` without printing a value.

| Rollback of the setup (Group 3) | Command |
|---|---|
| Wrong or leaked `.env` | `ssh oasusserver 'rm -f ~/oasus-v2/deploy/.env ~/oasus-v2/deploy/.env.new'`, then run the make-env tool again (new password, new hash). Leaked values: also rotate `FRONTEND_SESSION_SECRET` |

## Group 4: deploy in a quiet window (build on the VM)

The host runs `crypto_live` (live engine) with no swap. A `next build` can spike CPU and memory. `nice` and `ionice`
lower only the docker client, not BuildKit inside `dockerd`. So build only in a quiet window (outside trading and
rebalance), watch read-only, and abort on a threshold.

1. **Pre-check (read-only):** `ssh oasusserver 'uptime; docker compose ls; docker image ls oasus-web; ss -ltn | grep -c ":3001 "'`.
   `oasus-v2` is absent (first deploy), port 3001 is free, load is low. The user confirms the quiet window.
2. **Start (exact approval)**, detached from the SSH session:
   ```bash
   ssh -o BatchMode=yes oasusserver 'cd ~/oasus-v2/deploy && nohup nice -n 19 ionice -c3 ./scripts/deploy.sh <tag> > ~/oasus-v2-deploy-<tag>.log 2>&1 < /dev/null & echo started pid=$!'
   ```
3. **Monitor every 30 seconds (read-only):**
   ```bash
   ssh oasusserver 'tail -n 5 ~/oasus-v2-deploy-<tag>.log; uptime; free -m; docker inspect -f "{{.Name}} {{.State.Health.Status}}" crypto_live dashboard2-frontend dashboard2-backend'
   ```
4. **Abort thresholds (any one):** load average (1 min) above **3.5**; available memory below **4 GB**
   (`free -m`, column `available`); `crypto_live` not `healthy`. Abort command (exact approval):
   `ssh oasusserver 'pkill -f scripts/deploy.sh; pkill -f "docker compose -p oasus-v2 build"'`. A build that stops
   before `up` leaves the old stack and `oasus-v2` untouched.
5. **Verify (read-only):**
   ```bash
   ssh oasusserver 'docker ps --filter label=com.docker.compose.project=oasus-v2 --format "{{.Names}} {{.Status}} {{.Ports}}"; ss -ltn | grep 3001; docker logs --tail 20 oasus-v2-web-1; docker inspect -f "{{.HostConfig.Memory}} {{.HostConfig.PidsLimit}}" oasus-v2-web-1'
   ```
   Expect `healthy`, only `127.0.0.1:3001->3000/tcp`, memory `805306368`, pids `128`. Repeat the Group 0 command and diff
   with `baseline-before.txt`: `Id` and `StartedAt` of `dashboard2-*` and `crypto_live` are identical. The only new
   member of `dashboard2-network` is `oasus-v2-web-1`. The old dashboard still answers 200 on `:3000`.

`deploy.sh` refuses a dirty checkout, a missing or wrong-mode `.env`, an empty hash, a secret under 32 characters,
`FRONTEND_AUTH_DISABLED=true`, or a tag that does not exist. It never prints a secret. Each later release repeats
Group 4 with the new `<tag>` (after `git fetch --tags` runs inside the script).

| Rollback of the setup (Group 4) | Command (exact approval) |
|---|---|
| Stop `oasus-v2`, keep image and files | `ssh oasusserver 'cd ~/oasus-v2/deploy && ./scripts/rollback.sh --stop'`. The old dashboard is not affected |
| Remove the project on request | `OASUS_RELEASE_TAG=<tag> docker compose -p oasus-v2 down`, then `docker image rm oasus-web:<tag>`. No `-v`, no prune |

## Group 5: tunnel and smoke

No write to the VM. The user opens the tunnel on the Mac and keeps it open:

```bash
ssh -N -L 127.0.0.1:13001:127.0.0.1:3001 oasusserver
```

Then check:

| Check | Expect |
|---|---|
| `curl -sS -i http://127.0.0.1:13001/api/health` | 200 `{"status":"ok"}` |
| `curl -sS -o /dev/null -w '%{http_code}\n' http://127.0.0.1:13001/api/sst/zones` | 401 (gate fails closed) |
| `curl -sS -m 5 -o /dev/null -w '%{http_code}\n' http://<VM host>:3001/` | fails or times out (not exposed) |
| `ssh oasusserver 'ss -ltn \| grep 3001'` | loopback only |
| `./scripts/smoke.sh` on the VM (exact approval) | `RESULT PASS` |
| Login in Chrome or Firefox at the tunnel address, open 2026-09-08 Zone 1 | 6 charts, 58 records |
| `curl -sS -o /dev/null -w '%{http_code}\n' http://<VM host>:3000/` | 200 and baseline identical |

Record `docker stats --no-stream oasus-v2-web-1` to calibrate the memory limit. The login over `http://` through the
tunnel needs `FRONTEND_ENVIRONMENT=loopback` (decision F6, council fix 6). In `production` the cookie is `Secure`, HSTS is on and the
CSP carries `upgrade-insecure-requests`, so the browser drops the cookie and upgrades subresources to https and the page breaks over http.
`loopback` equals production minus those three settings; the password gate stays required and `FRONTEND_AUTH_DISABLED` is rejected.
`deploy.sh` fails when `loopback` is combined with `OASUS_WEB_BIND` other than `127.0.0.1`. At cutover, behind TLS, set `production`.

Local check (Playwright Chromium, production build, fixture mock, throwaway password; no docker, 2026-11-28):

| Case | Result |
|---|---|
| `loopback` at `http://127.0.0.1` | Login 204, cookie stored without `Secure`, session survives navigation, `/set-story` 2026-09-08 shows 58 records, no console or hydration error, no https request |
| `production` at `http://127.0.0.1` | Works too: Chromium treats `127.0.0.1` as a secure context (Secure cookie accepted, no upgrade). The documented breakage does NOT show on the tunnel address in Chromium |
| `production` at a non-loopback http origin | Breaks: every `/_next/static` asset is upgraded to https and fails with `ERR_SSL_PROTOCOL_ERROR`, the page never hydrates, the Sign in button stays disabled |
| WebKit / Safari | UNVERIFIED (browser not installed). Safari does not accept a `Secure` cookie over http, so P4 there needs `loopback` |

Known gap, not caused by `loopback`: `POST /api/session` answers 403 when a client sends `Origin` but no `Sec-Fetch-Site` (the fallback in `isSameOrigin` compares against the server's own URL). Chromium sends `Sec-Fetch-Site` on loopback, so it passes; a browser that does not may be refused. UNVERIFIED in a real WebKit.

| Rollback of the setup (Group 5) | Command |
|---|---|
| Tunnel | Ctrl+C in the tunnel terminal. No VM write |
| Release | Group 4 rollback |

## Cutover (P6, separate approval)

1. `OASUS_WEB_PORT=3000` needs the old frontend to release `:3000`. That stops the old dashboard, so it is a separate
   user decision, outside the parallel run. Then `./scripts/deploy.sh <same-tag>`.
2. Keep the old images and compose folder for 30 days.
3. Update the hub docs (`SERVER-AND-ACCESS.md`, `WORKSPACE-MAP.md`, `DEPLOYMENT-PLAN.md`, `START-HERE.md`) and sync.

## Rollback

See [../../deploy/ROLLBACK.md](../../deploy/ROLLBACK.md).
