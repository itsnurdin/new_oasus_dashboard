# Runbook: deploy to the VM (parallel run on 127.0.0.1:3001)

Notation: `<checkout>` = `/home/admin/oasus-v2` on the VM. `<ROOT>` = the workspace checkout of this repo on the Mac.
`<tag>` = the release git tag. `<VM host>` = the public address of `oasusserver`.

Run a VM write only after the user approved that exact command (R16). Claude runs only the approved list. Read-only
checks (HTTP GET, `docker ps/logs/inspect`, `SELECT`) need no approval. Never `down -v`, never prune, never `rm -rf` data
(R7). Never print a secret (R4).

## Decisions this runbook follows

- The old dashboard (project `dashboard2`, `:3000`) stays up and untouched. Both dashboards run side by side. Nothing
  here stops, restarts or rebuilds it.
- The new web binds `127.0.0.1:3001` only. The operator reaches it through an SSH tunnel (P4), or, with the optional
  edge overlay (user decision 2026-11-28), over HTTPS on `https://<host>:3000` (DuckDNS hostname) through a Caddy `edge`
  container (Groups 3b and 5b). Only port 3000 is open in the AWS security group (ports 80 and 443 are NOT available), so
  the certificate uses the DNS-01 challenge through the DuckDNS API. The edge is the only public part of `oasus-v2`; `web`
  itself never leaves loopback. For this the OLD dashboard must first move to `127.0.0.1:3000` (Group 3b, step 1).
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

With the edge overlay (`COMPOSE_FILE=compose.yaml:compose.edge.yaml`) one more row exists:

| Project | Service | Host port | Upstream |
|---|---|---|---|
| `oasus-v2` | `edge` (Caddy + DuckDNS plugin, optional) | `0.0.0.0:3000` (or `OASUS_EDGE_BIND:3000`) | `web:3000` on `oasus-v2-internal` only (not on `dashboard2-network`) |

With the edge the old dashboard is no longer public: it listens on `127.0.0.1:3000` and is reached through the tunnel
`ssh -N -L 13000:127.0.0.1:3000 oasusserver`, then `http://127.0.0.1:13000`.

## Warnings

- **Never** run `docker compose -p dashboard2 down` (or `down -v`) while `oasus-v2` uses `dashboard2-network`. The
  network cannot be removed while a container is attached, and the old stack must keep serving.
- **Never** stop, restart or rebuild the old dashboard during the parallel run. Cutover (P6) is a separate approval.
- `OASUS_WEB_BIND=0.0.0.0` is **forbidden**. The login limiter trusts `X-Forwarded-For`. `deploy.sh` warns on any
  value other than `127.0.0.1`.
- **Session incident response.** Rotate `FRONTEND_SESSION_SECRET` in `<checkout>/deploy/.env`, then
  `docker compose -p oasus-v2 up -d web` (an R16 write: needs approval). All sessions end.
- With the edge overlay `FRONTEND_ENVIRONMENT` MUST be `production` (Secure cookie, HSTS). `loopback` must never face the
  internet. `deploy.sh` fails on `loopback` + edge, on a bad `OASUS_EDGE_HOST`, on `OASUS_WEB_BIND` other than
  `127.0.0.1`, on a missing, unreadable or malformed `deploy/secrets/duckdns_token`, and when host port 3000 is bound by
  something else (for example the old dashboard still on `0.0.0.0:3000`).
- **PORT 3000 IS DOWN between the move of the old dashboard and the edge coming up.** The old dashboard stops serving on
  the public address the moment it moves to `127.0.0.1:3000`, and the edge answers only after `deploy.sh` finished and
  Caddy obtained its certificate (a few minutes: build, then the DNS-01 wait). Do the move in a quiet window, have the
  token file and `.env` ready first, and run `deploy.sh` right after. The old dashboard stays reachable through the tunnel.
- The DuckDNS token is a runtime secret (R4): only in `deploy/secrets/duckdns_token` on the VM (mode 600, git-ignored),
  never in `.env`, an env var, a build arg, the image, a log or the chat.
- **Never** remove the volume `oasus-v2-caddy-data` (ACME account and certificates). No script does; never `down -v`.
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
- Keys: `COMPOSE_FILE=compose.yaml`, `OASUS_WEB_PORT=3001`, `OASUS_WEB_BIND=127.0.0.1`, `FRONTEND_ENVIRONMENT=loopback` (P4 tunnel run only; `production` behind TLS, and always with the edge), `FRONTEND_OASUS_API_URL=http://dashboard2-backend:8000/api/v1`, `OASUS_OLD_STACK_NETWORK=dashboard2-network`, `FRONTEND_OASUS_ACCESS_HASH`, `FRONTEND_SESSION_SECRET`, `FRONTEND_UPSTREAM_TIMEOUT_MS=30000`. No `OASUS_RELEASE_TAG`, no `FRONTEND_AUTH_DISABLED`.
- With a hostname argument (Group 3b) the body switches to the edge variant (`production`, overlay, `OASUS_EDGE_HOST` / `OASUS_EDGE_ACME_CA` / `OASUS_EDGE_ACME_EMAIL`). It never holds the DuckDNS token.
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

## Group 3b: edge on port 3000 with DNS-01 (optional, HTTPS)

Only for the public HTTPS edge at `https://<host>:3000`. The AWS security group already opens 3000 and nothing else is
needed there (no rule for 80 or 443; ports 80 and 443 are unreachable, so there is no HTTP-01 and no TLS-ALPN-01).
Caddy proves control of the name by writing a TXT record through the DuckDNS API (DNS-01), using a Caddy build with the
`caddy-dns/duckdns` plugin (`deploy/Dockerfile.edge`, built by `docker compose build` inside `deploy.sh`).

**Order of operations (do not reorder):**

1. Write the DuckDNS token to the VM (step 3) and `deploy/.env` with the edge variant (step 4).
2. **Prebuild, port 3000 still serves the old dashboard:** `./scripts/deploy.sh --build-only <tag>` (quiet window, Group 4
   thresholds apply). It checks the `.env`, checks out the tag and builds the images, one service at a time (web, then
   edge), skips the port check, starts nothing and writes no release file.
3. Move the OLD dashboard to `127.0.0.1:3000` (separate approved step, below). Port 3000 is down from here on.
4. `./scripts/deploy.sh <tag>` (Group 4). The images are cached, so this only starts them. It refuses to run while anything
   else holds port 3000.
5. Staging certificate, then production (step 5).

**Warning: between step 3 and the edge coming up, nothing answers on port 3000.** Do step 2 first (the long build:
`xcaddy` compiles Caddy with Go, `next build` compiles web), then do step 3 and step 4 back to back.

**1. Move the old dashboard to `127.0.0.1:3000` (approved step, run by the user; UNVERIFIED here, no VM access).**
The old nginx container `dashboard2-frontend` publishes `0.0.0.0:3000` from the old compose file. Back the file up, change
only the host side of that port mapping to `127.0.0.1:3000:<container port>`, and recreate only that service
(`<old compose dir>` and the container port come from a read-only look at the old compose file):

```bash
cd <old compose dir>
cp -p docker-compose.yml docker-compose.yml.bak-before-3000-move     # the backup is the rollback
# edit the frontend ports entry: "3000:<container port>" -> "127.0.0.1:3000:<container port>"
docker compose up -d --no-build --no-deps frontend
```

Rollback of the move: restore the file from the backup and recreate the service:

```bash
cd <old compose dir>
cp -p docker-compose.yml.bak-before-3000-move docker-compose.yml
docker compose up -d --no-build --no-deps frontend
```

(Stop the edge first with `docker compose -p oasus-v2 stop edge`, or the restore fails on the busy port.) Reach the old
dashboard through the tunnel while it sits on loopback:

```bash
ssh -N -L 13000:127.0.0.1:3000 oasusserver      # then open http://127.0.0.1:13000
```

**Linux bind conflict.** With the old dashboard on `127.0.0.1:3000`, a bind of `0.0.0.0:3000` by the edge FAILS on Linux
(a wildcard bind cannot coexist with a bind on `127.0.0.1` for the same port; checked with a socket test in a Linux
container on 2026-11-28, not on the VM). If `deploy.sh` or `up` reports it, set `OASUS_EDGE_BIND=<VM private address>` in
`deploy/.env` (the address the security group traffic arrives on, from `ip -4 addr` read-only) so the edge binds only that
address and the two coexist. Whether the VM needs this is UNVERIFIED until the first run.

**2. DuckDNS record, from the operator's Mac.** The record must point the name to the VM public IP. The token belongs to
the operator's DuckDNS account. **Blast radius:** a DuckDNS token is account-wide. Whoever holds it can repoint every name
on that account (including this host's A record to their own server) and can pass DNS-01 for a valid production certificate.
So use a dedicated DuckDNS account that holds only this one subdomain, never an account with other names. It is typed on the Mac only, never in a file, a commit, the chat or the shell history.
`printf` is a shell builtin, so the token is not in any process argument list; `curl -K -` reads its config from stdin.

```bash
# <sub> = the DuckDNS name without .duckdns.org. The IP is the VM public IP (see the Elastic IP warning below).
read -rs DUCKDNS_TOKEN </dev/tty; printf '\n'
printf 'url = "https://www.duckdns.org/update?domains=%s&token=%s&ip=%s"\n' "<sub>" "$DUCKDNS_TOKEN" "<VM public IP>" | curl -sS --max-time 20 -K -
unset DUCKDNS_TOKEN
```

Expect `OK` (`KO` = wrong token or name; do not retry in a loop). Check with `dig +short <sub>.duckdns.org`: it must print
the VM public IP. **Warning: the Elastic IP status of the VM public IP is UNVERIFIED.** If it is an ordinary public IP it
changes when the instance is stopped and started; rerun this step with the new IP. Port 3001 stays closed (loopback only).

**3. The DuckDNS token on the VM (`deploy/secrets/duckdns_token`).** Run on the Mac, in your own terminal. The script
reads the token with `read -rs` from `/dev/tty`, refuses anything that is not a UUID, and prints it to stdout only. The
VM side runs only after approval (R16). The file ends mode 600 in a git-ignored folder:

```bash
deploy/scripts/put-duckdns-token.sh | ssh oasusserver "umask 077; mkdir -p /home/admin/oasus-v2/deploy/secrets && cat > /home/admin/oasus-v2/deploy/secrets/duckdns_token.new && chmod 600 /home/admin/oasus-v2/deploy/secrets/duckdns_token.new && mv -f /home/admin/oasus-v2/deploy/secrets/duckdns_token.new /home/admin/oasus-v2/deploy/secrets/duckdns_token"
```

The edge container runs non-root and reads the file through a compose file secret (`/run/secrets/duckdns_token`, read by
Caddy as `{file./run/secrets/duckdns_token}`; never an env var). With every capability dropped, the file must belong to the
uid the container runs as (`OASUS_EDGE_UID`, default `10001`). The `admin` user is usually uid 1000 (check read-only with
`ssh oasusserver id -u`): then set `OASUS_EDGE_UID=1000` in `deploy/.env` (step 4). `deploy.sh` checks existence, regular
file, mode 600, owner uid, not empty, exactly one UUID line, and never prints the content. Read-only check by Claude:
`ssh oasusserver 'stat -c "%a %u %s" /home/admin/oasus-v2/deploy/secrets/duckdns_token'` (mode, owner, size; no content).
A volume `oasus-v2-caddy-data` created earlier by a root-run edge would be root-owned; if the edge cannot write `/data`,
the fix is one approved `chown` of that volume to `OASUS_EDGE_UID` (UNVERIFIED whether such a volume exists).

**If the token may be exposed** (chat, log, screen share, a backup of the VM): rotate it first (below), then read the A record
(`dig +short <sub>.duckdns.org`) and compare it with the VM public IP; rerun the record update (step 2) if it differs. Also
look for unknown certificates for the name (certificate transparency search, e.g. crt.sh). The token file sits under the same
uid as the edge container; compose does not expose it, and a Caddy `{file.}` placeholder keeps the placeholder text, not the
value, in the admin API (checked with a fake token and stock Caddy; the duckdns provider path is UNVERIFIED).

**Token rotation.** If the token was exposed (for example in a chat): rotate it at duckdns.org (generate a new token), then re-run the
`put-duckdns-token.sh | ssh ...` command above (atomic `mv -f`), then `OASUS_RELEASE_TAG=$(cat .release-current) docker compose -p oasus-v2 restart edge`
(approved). Caddy reads the file at start. The old token stops working at DuckDNS immediately.

**4. `.env`.** Group 3 may already have written a loopback `deploy/.env`, and `mv -n` below keeps an existing file and still
exits 0. So first check and remove the old file (exact approval; it only holds values the tool generates):

```bash
ssh oasusserver 'rm -f ~/oasus-v2/deploy/.env ~/oasus-v2/deploy/.env.new'
```

```bash
deploy/scripts/make-env-local.sh <sub>.duckdns.org | ssh oasusserver "umask 077; cat > /home/admin/oasus-v2/deploy/.env.new && chmod 600 /home/admin/oasus-v2/deploy/.env.new && mv -n /home/admin/oasus-v2/deploy/.env.new /home/admin/oasus-v2/deploy/.env"
```

With a host the body has `COMPOSE_FILE=compose.yaml:compose.edge.yaml`, `FRONTEND_ENVIRONMENT=production`,
`OASUS_EDGE_HOST=<host>`, `OASUS_EDGE_ACME_CA=` the Let's Encrypt STAGING directory and an empty `OASUS_EDGE_ACME_EMAIL`. It holds
no token. By hand on the VM (approved edit, names only): `OASUS_EDGE_UID` (owner uid of the token file, if not 10001),
`OASUS_EDGE_BIND` (only for the Linux bind conflict above), `OASUS_EDGE_ACME_EMAIL`, `OASUS_EDGE_ALLOW_CIDR`. The hostname must
match `^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$`, hold no scheme and no port, and not be an IP.

**5. Staging first, then production certificate.**

1. Deploy with the staging CA (the default): `./scripts/deploy.sh <tag>` (Group 4). `deploy.sh` prints a NOTE that the CA is staging.
   The first start waits at least 30 s (propagation delay) for the TXT record, up to 5 min.
2. Verify the staging certificate (read-only): `openssl s_client -connect <host>:3000 -servername <host> </dev/null 2>/dev/null | openssl x509 -noout -issuer`
   must name a Let's Encrypt STAGING issuer. Browsers show a warning for it; that is expected. `curl -k https://<host>:3000/api/health` answers 200.
   The smoke for this phase is `./scripts/smoke.sh --edge <host> --insecure` (adds `-k`; certificate not verified, so it ends
   `RESULT PARTIAL (staging certificate not verified)`, exit 2, with every check `PASS`). A plain `--edge <host>` fails on the staging certificate (curl exit 60).
   Logs: `docker logs oasus-v2-edge-1 2>&1 | grep -i -E 'certificate obtained|error'`.
3. Only after the staging certificate worked, switch (approved edit of `deploy/.env`): `OASUS_EDGE_ACME_CA=https://acme-v02.api.letsencrypt.org/directory`, then
   `OASUS_RELEASE_TAG=$(cat .release-current) docker compose -p oasus-v2 up -d edge`. Caddy stores certificates per CA, so it requests a fresh production certificate; the staging one stays in the volume.
4. Verify the production issuer is not STAGING and the browser shows a normal lock. Then `./scripts/smoke.sh --edge <host>` (no `--insecure`) must end `RESULT PASS`.
5. If issuance fails, read the log first. Do not loop restarts: production Let's Encrypt allows a handful of failures per hour per name.

## Group 4: deploy in a quiet window (build on the VM)

The host runs `crypto_live` (live engine) with no swap. A `next build` can spike CPU and memory. `nice` and `ionice`
lower only the docker client, not BuildKit inside `dockerd`. The edge image also compiles Caddy with Go (`xcaddy`, run with
`GOFLAGS=-p=1`); its peak memory is UNVERIFIED, so watch it with the same thresholds as `next build`. `deploy.sh` builds one
service at a time. With the edge, prebuild with `./scripts/deploy.sh --build-only <tag>` before moving the old dashboard
(Group 3b). So build only in a quiet window (outside trading and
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

## Group 5b: verify the public HTTPS edge (optional)

No write to the VM. Run from the Mac (or `./scripts/smoke.sh --edge <host>` on the VM, exact approval; add `--insecure` while the certificate is the staging one):

| Check | Expect |
|---|---|
| `curl -sS -i https://<host>:3000/api/health` | 200 `{"status":"ok"}` (staging: add `-k`) |
| `curl -sS -o /dev/null -w '%{http_code}\n' https://<host>:3000/api/sst/zones` | 401 (the gate fails closed) |
| `curl -sS -D - -o /dev/null https://<host>:3000/login` | header `strict-transport-security` present (set by `proxy.ts` in production on page routes; `/api/*` is excluded by its matcher and carries none) |
| `curl -sk -o /dev/null -w '%{http_code}\n' https://<VM public IP>:3000/` | no reply or 421 (a name other than the host is refused) |
| `curl -sS -m 5 -o /dev/null -w '%{http_code}\n' http://<VM public IP>:3001/` | fails (3001 is loopback only) |
| `ssh oasusserver "ss -ltn \| grep -E ':(3000\|3001)\b'"` | 3000 on `0.0.0.0` (the edge; nothing on 80 or 443), 3001 on `127.0.0.1` |
| `docker inspect -f '{{.State.Health.Status}}' oasus-v2-edge-1` | `healthy` |
| `curl -sS -m 5 -o /dev/null -w '%{http_code}\n' http://<VM host>:3000/` | no valid reply (plain http to the TLS port); the old dashboard now answers only through the tunnel `ssh -N -L 13000:127.0.0.1:3000 oasusserver`, `http://127.0.0.1:13000` |
| Login in a browser at `https://<host>` (production certificate), open 2026-09-08 Zone 1 | 6 charts, 58 records; the cookie is `Secure` |
| `docker logs oasus-v2-edge-1 2>&1 \| tail -n 20` | JSON access lines without a query string, cookie or Authorization header |

What the edge does: it overwrites `X-Forwarded-For` with the real client address (a client cannot spoof the app's login
limiter), sets `X-Forwarded-Proto: https`, removes the `Server` header, caps request bodies at 1 MB, applies read/write/idle
timeouts, and answers 421 for any Host other than `OASUS_EDGE_HOST`. It does not set HSTS (the app does).

Local proof (Mac, Docker Desktop, the built `deploy/Dockerfile.edge` image, throwaway `tls internal` copy of the Caddyfile on port 3000, `node scripts/verify-edge-local.mjs`, 2026-11-28): spoofed
`X-Forwarded-For: 6.6.6.6` arrived upstream as the real peer address, `Server` header absent, other Host header answered 421,
a 2 MB body answered 413, `OASUS_EDGE_ALLOW_CIDR=10.0.0.0/8` answered 403,
and a query string, cookie and Authorization value never appeared in the container log. The edge image was built and run
non-root with `cap_drop: ALL`, a read-only root and a fresh volume (it listens only on 3000 plus the loopback admin port).
A real Let's Encrypt DNS-01 issuance through DuckDNS was NOT tried (UNVERIFIED until the staging run on the VM).
With a dummy token and DuckDNS unreachable the edge logs one DNS-01 error class (`DuckDNS unable to make request`), retries after 60 s and does not restart. The plugin writes `token=<value>` into that error text, so the Caddyfile masks it as `token=REDACTED`; check `docker logs` of the edge once for the real token pattern after the first staging run.

### Public exposure risk statement

Once the edge is up, the dashboard is reachable by anyone on the internet who knows the name. The password gate is the only
app-level protection. Keep it strong: a random password of at least 20 characters (the tool enforces the minimum), the app
limiter of 10 login attempts per minute per client address (an IPv6 client is counted by its /64; the table holds at most 10,000 keys), and scrypt N=16384 hashing. The data shown (the Set Story, pipeline
rows) is trading analytics. There is no per-user account, no second factor and no audit trail beyond the edge log.
The certificate name appears in public Certificate Transparency logs, so the hostname is discoverable.

Optional hardening, in order of value:

1. **IP allow list.** Set `OASUS_EDGE_ALLOW_CIDR` in `deploy/.env` to space-separated CIDRs (for example `203.0.113.7/32`), then
   `OASUS_RELEASE_TAG=$(cat .release-current) docker compose -p oasus-v2 up -d edge`. The Caddyfile answers 403 to every other address. Default empty = open (`0.0.0.0/0 ::/0`).
   DNS-01 needs no inbound connection from Let's Encrypt, so the allow list may also be applied in the security group source for port 3000.
2. Restrict the security group source for port 3000 to your addresses (issuance and renewal use outbound DNS calls only).
3. Rotate the gate password and `FRONTEND_SESSION_SECRET` on a schedule (re-run the make-env tool; approved write).
4. Watch the edge log for repeated 401 on `/api/session`.

### Rollback of the edge

Stops only the edge. `web`, `api` and the old dashboard keep running; the named volumes (certificates) are kept.

| Step | Command (approved) |
|---|---|
| Stop public access | `OASUS_RELEASE_TAG=$(cat .release-current) docker compose -p oasus-v2 stop edge` (port 3000 is freed) |
| Start again | `OASUS_RELEASE_TAG=$(cat .release-current) docker compose -p oasus-v2 start edge` |
| Remove the container only | `OASUS_RELEASE_TAG=$(cat .release-current) docker compose -p oasus-v2 rm -f edge` (volume stays) |
| Give port 3000 back to the old dashboard | stop the edge (first row), then restore the old compose file from `docker-compose.yml.bak-before-3000-move` and `docker compose up -d --no-build --no-deps frontend` in `<old compose dir>` (Group 3b, step 1) |
| Return to the tunnel-only run | in `deploy/.env` set `COMPOSE_FILE=compose.yaml` and `FRONTEND_ENVIRONMENT=loopback`, then `OASUS_RELEASE_TAG=$(cat .release-current) docker compose -p oasus-v2 up -d --remove-orphans web` (without the tag prefix compose refuses: `OASUS_RELEASE_TAG is missing a value`) |

Never `docker volume rm oasus-v2-caddy-data` and never `down -v`: a lost volume means a new ACME account and new
certificates, which can hit the Let's Encrypt rate limits (5 duplicate certificates per week per name).

## Cutover (P6, separate approval)

1. `OASUS_WEB_PORT=3000` needs the old frontend to release `:3000`. That stops the old dashboard, so it is a separate
   user decision, outside the parallel run. Then `./scripts/deploy.sh <same-tag>`.
2. Keep the old images and compose folder for 30 days.
3. Update the hub docs (`SERVER-AND-ACCESS.md`, `WORKSPACE-MAP.md`, `DEPLOYMENT-PLAN.md`, `START-HERE.md`) and sync.

## Rollback

See [../../deploy/ROLLBACK.md](../../deploy/ROLLBACK.md).
