# Redeploy (VM, user-run)

Operator runbook for shipping a tagged version of `oasus-v2` to the VM. Claude prepares; the user runs every step on
the VM (R16). Detail: [docs/deployment/deploy-vm.md](docs/deployment/deploy-vm.md). Rollback:
[deploy/ROLLBACK.md](deploy/ROLLBACK.md).

This stack owns no data. A redeploy never touches table `sst`, the `*_result` tables or the pipeline CSVs. Never run
`docker compose down -v` or a prune on the VM (R7).

## Before

1. CI is green on the commit; the commit carries a tag `vX.Y.Z` pushed with the user's approval.
2. Read-only check of the VM: `docker ps` (old stack `dashboard2-*` healthy), free disk, the current `oasus-v2` tag
   (`git -C <checkout> describe --tags`).
3. The VM checkout has a `.env` beside `deploy/compose.yaml` that the user maintains (names in `deploy/env.example`).

## Steps (on the VM, by the user)

```bash
cd <vm-checkout>/deploy
./scripts/deploy.sh vX.Y.Z     # fetch, checkout tag, compose build + up -d for project oasus-v2
./scripts/smoke.sh             # GET web /api/health, api /ready via docker exec, 3 sample endpoints
```

## After

1. Smoke prints `RESULT PASS`.
2. Open the web port, check Set Story for one known day (e.g. 7-8 Sep = D 2026-09-08 = 58 rows, 8-9 Sep = D 2026-09-09 = 55 rows).
3. Record the tag, time and smoke result in `docs/PROGRESS.md` (and the hub deployment docs at cutover).

## If anything fails

`./scripts/rollback.sh <previous-tag>` or, during the FE-only phase, `docker compose -p oasus-v2 down` (the old stack
keeps serving :3000). See [deploy/ROLLBACK.md](deploy/ROLLBACK.md).
