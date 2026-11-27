# docs/deployment/ - migration planning and deployment

This folder holds every planning and deployment document of the move from `new_main_dashboard` to this repo (user,
2026-11-27). Phase status lives in [../PROGRESS.md](../PROGRESS.md) and decisions in [../DECISIONS.md](../DECISIONS.md).
Neither is copied here. The session prompt is [../prompt/PROMPT-NEW-DASHBOARD-DEPLOY-PC.md](../prompt/PROMPT-NEW-DASHBOARD-DEPLOY-PC.md).

| File | What |
|---|---|
| [MIGRATION-BLUEPRINT.md](MIGRATION-BLUEPRINT.md) | The plan: current-state assessment, feature parity matrix (pages + endpoints, keep/fix/drop), target architecture summary, roadmap P0-P7 with exit gates, cutover plan, what stays unchanged |
| [RISKS-AND-BUGS.md](RISKS-AND-BUGS.md) | Bug register B1-B14 of the old dashboard, risk register R1-R14, incident `DASH-INC-001` (security exposure, D13) with its closing checks |
| [deploy-vm.md](deploy-vm.md) | User-run VM procedure: parallel run on :3001, git-tag deploy (D11), smoke, rollback, cutover |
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

### P4 parallel run on the VM (S4, writes run by the user)
- [ ] Read-only pre-checks: networks `dashboard2-network` and `postgresdb_postgres` exist; port 3001 is free; disk has room.
- [ ] `deploy/.env` is filled in on the VM by the user.
- [ ] The release tag is pushed, with the user's approval.
- [ ] The user ran `./scripts/deploy.sh <tag>`; `./scripts/smoke.sh` gives `RESULT PASS`.
- [ ] One week of day-by-day validation on :3001 shows no issue. Rollback: `./scripts/rollback.sh --stop`.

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
