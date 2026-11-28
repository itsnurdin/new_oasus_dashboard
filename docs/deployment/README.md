# docs/deployment/ - migration planning and deployment

This folder holds every planning and deployment document of the move from `new_main_dashboard` to this repo (user,
2026-11-27). Phase status lives in [../PROGRESS.md](../PROGRESS.md) and decisions in [../DECISIONS.md](../DECISIONS.md).
Neither is copied here. The session prompt is [../prompt/PROMPT-NEW-DASHBOARD-DEPLOY-PC.md](../prompt/PROMPT-NEW-DASHBOARD-DEPLOY-PC.md).

| File | What |
|---|---|
| [MIGRATION-BLUEPRINT.md](MIGRATION-BLUEPRINT.md) | The plan: current-state assessment, feature parity matrix (pages + endpoints, keep/fix/drop), target architecture summary, roadmap P0-P7 with exit gates, cutover plan, what stays unchanged |
| [RISKS-AND-BUGS.md](RISKS-AND-BUGS.md) | Bug register B1-B14 of the old dashboard, risk register R1-R14, incident `DASH-INC-001` (security exposure, D13) with its closing checks |
| [deploy-vm.md](deploy-vm.md) | User-run VM procedure: parallel run on :3001, git-tag deploy (D11), smoke, rollback, cutover |
| [panduan-tunnel-dashboard-lama.md](panduan-tunnel-dashboard-lama.md) | Panduan Indonesia: akses dashboard lama lewat SSH tunnel, ganti password dan token DuckDNS. |
| [parity-check.md](parity-check.md) | Parity levels: fixtures, Go vs fixtures, live FastAPI vs Go dual run, UI sub-row counts |
| [../reports/2026-11-27-p0-vm-facts.md](../reports/2026-11-27-p0-vm-facts.md) | Read-only VM facts: PG 18, `public.sst`, docker networks, exposed ports, drift, market time basis (F-080) |
| [../../deploy/](../../deploy/README.md) | Compose project `oasus-v2`, `env.example`, `scripts/{deploy,smoke,rollback}.sh`, `ROLLBACK.md` |

## Phase checklist (deployment laptop)

Tick each item only with a re-runnable PASS. The evidence goes into `../test-reports/<date>-<phase>.md`.

### P1 close-out (S1)
- [ ] First GitHub Actions run of `web.yml`, `api.yml` and `contract.yml` is green.
- [ ] `bun run dev:mock` and `bun run screenshots` produce 4 pages in light and dark plus the mobile Set Story view.
- [ ] The user has approved the look.

### P2 Set Story on the new web, FastAPI upstream (S2)
- [ ] Every Sept 2026 trading day: rendered sub-rows per chart equal the fixture count (total = `INDEX.json`
  `snapshot.sstSeptTotal`).
- [ ] fxeth, 7-8 Sep, 2026-09-08 02:55 UTC shows 3 sub-rows: None / None / `#dePrio`.
- [ ] axe is clean.
- [ ] The user has signed off the delta list (minutes where the old UI hid statuses), with chart, trading day and time per row.

### P3 remaining pages (S3)
- [ ] Single Story, Crypto Test, Pipeline and the auth gate (D6) are done.
- [ ] Pipeline Sept total equals `snapshot.pipelineSeptTotal`.
- [ ] The crypto-test table mapping is confirmed.
- [ ] The Single Story `?tz=` switch is decided (D16 note).

### P4 parallel run on the VM (S4, VM writes run only after exact approval, R16)
Binding decisions: the old dashboard (`:3000`, `dashboard2`) stays up and untouched. The new web binds `127.0.0.1:3001`
and is reached by an SSH tunnel. The VM builds from a git tag cloned over SSH with a read-only deploy key. Runbook with
every command and the per-group rollback: [deploy-vm.md](deploy-vm.md).
- [ ] Group 0: baseline evidence (read-only) saved; old dashboard answers 200; port 3001 is free; disk has room.
- [ ] Group 1: dedicated ed25519 deploy key, registered in GitHub as read-only (no write access); github.com host key
  pinned from `api.github.com/meta`; alias `github-oasus-v2` (`IdentitiesOnly`, `StrictHostKeyChecking yes`, no agent forwarding).
- [ ] Group 2: the release tag is pushed (user approval, R1) and cloned with `--branch <tag>` into `<checkout>` = `/home/admin/oasus-v2`.
- [ ] Group 3: the user created `deploy/.env` on the Mac with `deploy/scripts/make-env-local.sh` and piped it over ssh
  (mode 600, hash single-quoted). Nobody ran `docker compose config` without `--quiet`.
- [ ] Group 4: `./scripts/deploy.sh <tag>` ran in a quiet window with read-only monitoring. Abort thresholds: load above 3.5,
  available memory under 4 GB, `crypto_live` not healthy. Build on the VM is the operator choice. Afterwards `dashboard2-*` and `crypto_live` have the same `Id` and `StartedAt` as the baseline.
- [ ] Group 5: tunnel `ssh -N -L 127.0.0.1:13001:127.0.0.1:3001 oasusserver`; health 200, no-session API 401, `:3001` not
  reachable from outside; `./scripts/smoke.sh` gives `RESULT PASS`; login shows 6 charts and 58 records on 2026-09-08.
- [ ] One week of day-by-day validation on :3001 shows no issue. Rollback: `./scripts/rollback.sh --stop`.
- Never `docker compose -p dashboard2 down` while `oasus-v2` uses `dashboard2-network`. `OASUS_WEB_BIND=0.0.0.0` is forbidden. P4 uses `FRONTEND_ENVIRONMENT=loopback` (http tunnel only); `production` behind TLS at cutover.
- P4 trade-off: `web` joins `dashboard2-network`, so it can also reach `dashboard2-redis`. P5 removes the join.
- The old dashboard is never stopped during P4 or P5.
- UX note: the first open of Full Month can take 15-20 s (cold `pipeline/all` 16.6 s; BFF timeout 30 s). Optionally set
  `FRONTEND_UPSTREAM_TIMEOUT_MS=60000`. Deferred hardening: [RISKS-AND-BUGS.md](RISKS-AND-BUGS.md#5-deferred-hardening-p5p6).

### Optional public HTTPS edge on port 3000 (user decision 2026-11-28, VM writes run only after exact approval, R16)
Only port 3000 is open in the AWS security group; 80 and 443 are not available. The new dashboard is public at
`https://<OASUS_EDGE_HOST>:3000`, certificate by DNS-01 through DuckDNS (token in `deploy/secrets/duckdns_token` on the VM,
file secret, never an env var). Order: (1) move the old dashboard to `127.0.0.1:3000` (approved step; tunnel
`ssh -N -L 13000:127.0.0.1:3000 oasusserver`, `http://127.0.0.1:13000`), (2) DuckDNS record, (3) token with
`deploy/scripts/put-duckdns-token.sh | ssh ...`, (4) edge `.env`, (5) `deploy.sh`, (6) Let's Encrypt staging then production.
Port 3000 is down between step 1 and the edge coming up. Runbook, rollback of the move and token rotation:
[deploy-vm.md](deploy-vm.md) Group 3b.
- [ ] Old dashboard moved to `127.0.0.1:3000`; backup of its compose file kept; tunnel to it works.
- [ ] `deploy/secrets/duckdns_token` written (mode 600, owner = `OASUS_EDGE_UID`); the token exposed in chat was rotated.
- [ ] `./scripts/deploy.sh <tag>` passed the token and port 3000 checks; staging certificate verified with `smoke.sh --edge <host> --insecure`.
- [ ] Production CA set; `smoke.sh --edge <host>` ends `RESULT PASS`.

### P5 Go API (S5)
- [ ] The parity integration test runs against a seeded throwaway database (its name contains "test").
- [ ] Live dual-run diff is 0 on every endpoint and date.
- [ ] Latency is better than the measured FastAPI baseline.
- [ ] Trivy and hadolint are clean.
- [ ] The user flipped `FRONTEND_OASUS_API_URL`, and one week on Go shows no issue.

### P6 cutover and P7 hardening (S6, the last session)
- [ ] `web` serves on :3000 and the old stack is stopped, with its images kept 30 days.
- [ ] Hub SSOT is updated.
- [ ] `DASH-INC-001` is closed (D13: rotation, SELECT-only role, `:6544` / `:5050` / `:8000` / `:6379` closed). Every step is
  user-run.

After every approved `sst` load, refresh the golden fixtures (`scripts/capture-fixtures.mjs`, read-only GET) and commit them
with the migration number in the commit message.
