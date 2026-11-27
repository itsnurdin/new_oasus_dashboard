# Master prompt: new dashboard `new_oasus_dashboard`, phases P2-P6 on the deployment PC

> Canonical in this repo: `new_oasus_dashboard/docs/prompt/` (user, 2026-11-27). The hub keeps only a pointer file, at
> `docs/workspace/prompt/PROMPT-NEW-DASHBOARD-DEPLOY-PC.md`. Planning docs: `docs/deployment/` (index `docs/deployment/README.md`).
> Written 2026-11-27 at the end of the reference / design / planning session (P0 DONE, P1 DONE except the first CI run and
> the screenshot approval).
>
> **How to use:** on the deployment PC, finish `NEW-PC-SETUP.md` first, including the section 9 checks. Then open Claude Code
> in `<ROOT>/new_oasus_dashboard`, paste the **Launcher** below, and paste the **Session blocks** one per session, in order.
> Every VM write stays user-run (R16).

## Launcher (paste as-is)

```
GO. Lanjutkan migrasi dashboard OASUS di repo new_oasus_dashboard (PC deployment). Jalankan dengan /next-action, /council
dan /grill-me untuk keputusan operator. SAFE mode: jangan grep ke credential, jangan buka .env/key, VM read-only (R16):
setiap write ke VM (compose up, restart, copy file, SQL) disiapkan sebagai command dan dijalankan oleh saya setelah "go".
Pakai dynamic workflow; Sonnet/Haiku untuk pekerjaan ringan. Laporan dalam Bahasa Indonesia, setiap baris data menyebut
chart + hari trading + tanggal/jam UTC.

Baca dulu, urut:
1. docs/workspace/START-HERE.md, lalu CLAUDE.md repo ini dan .claude/rules/*.
2. docs/PROGRESS.md (tabel fase P0-P7, log terbaru), docs/DECISIONS.md (D1-D18), docs/deployment/README.md (index + phase checklist),
   docs/deployment/MIGRATION-BLUEPRINT.md, docs/deployment/RISKS-AND-BUGS.md, docs/reports/2026-11-27-p0-vm-facts.md.
3. docs/runbooks/local-dev.md, docs/deployment/{deploy-vm,parity-check}.md, REDEPLOY.md, deploy/README.md, deploy/ROLLBACK.md.
4. Hub: docs/workspace/Progress/10-NEXT-ACTIONS-AND-PENDING.md (section "New dashboard"), docs/workspace/ECC/findings/F-080*.md.

Fase 0 (wajib, read-only): git pull --ff-only di 6 repo; py -3.10 ../new_main_crypto/tools/workspace/bootstrap_workspace.py --fetch;
sync_workspace_docs.py --check = in sync; baseline gate repo ini (lihat blok S0). STOP dan lapor kalau ada yang merah.
Lalu kerjakan blok sesi berikutnya yang statusnya belum DONE di docs/PROGRESS.md. Satu sesi = satu fase.
Akhir sesi: update docs/PROGRESS.md + DECISIONS + test report + hub (ECC/PROGRESS, Progress/06, Progress/10), sync mirror,
commit per area (conventional, tanpa atribusi), push setelah saya setujui.
```

## Session blocks

### S0: baseline (start of every session, read-only)
Gate commands and the expected state on 2026-11-27:

| Command | Expected |
|---|---|
| `cd web && bun install --frozen-lockfile && bun run check && bun run typecheck && bun run test` | 346 tests or more, all passing |
| `cd web && bun run build` | build succeeds |
| `cd web && E2E_PORT=3127 bunx playwright test` | 21 or more passing. Run it alone; on Windows a concurrent Docker build makes it flaky |
| `docker run --rm -v "<ROOT>/new_oasus_dashboard/api:/src" -w /src -e GOFLAGS=-buildvcs=false golang:1.27.4-trixie go test -race ./...` | 24 packages ok |
| `node scripts/verify-fixtures.mjs` | RESULT PASS; snapshot total equals the Sept total on the VM. If they differ, refresh the fixtures (D-4) |
| `node --test scripts/mock-api.test.mjs scripts/lib/fixture-counts.test.mjs` | 12 passing |

Also check the first GitHub Actions run of `web.yml`, `api.yml` and `contract.yml`. Ask the user for the result: this PC may have
no `gh` CLI.

### S1: close P1 (design approval)
- Start the fixture mock with `cd web && bun run dev:mock`, then run `bun run screenshots`. That is 4 pages in light and dark,
  plus the mobile Set Story view.
- Show the screenshots to the user, as an artifact or as files. The user's approval of the look is the P1 exit gate.
- Record the approval in `docs/PROGRESS.md`.
- Fix the first-CI-run findings.

### S2: P2, Set Story on the new web against the existing FastAPI (local)
- Run the BFF against the live FastAPI. This is read-only GET; set `FRONTEND_OASUS_API_URL` to the dashboard API `/api/v1`
  base, with the host from `SERVER-AND-ACCESS.md`.
- Exit gates (docs/PROGRESS.md P2):
  - Rendered sub-rows per trading day and chart equal the fixture counts, for every Sept 2026 day.
  - fxeth 7-8 Sep, 2026-09-08 02:55 UTC shows 3 sub-rows: None / None / `#dePrio`.
  - axe is clean.
- Produce the delta list of minutes where the old UI hid statuses, with chart, trading day and time per row, for the user to
  sign off.

### S3: P3, remaining pages
- Single Story: it reads New York time (F-080), and the `?tz=` switch re-expresses that time. Decide with the user whether
  to keep the switch (open D16 note).
- Crypto Test, Pipeline and the auth gate (D6).
- Exit gate: the parity checklist in `docs/deployment/MIGRATION-BLUEPRINT.md` is fully ticked, and the Pipeline Sept total equals
  `snapshot.pipelineSeptTotal`.
- Open question: confirm which tables the crypto-test keys read (eurusd/usdcad vs btc/eth; see the facts report).

### S4: P4, parallel run on the VM at :3001 (user-run writes)
1. Read-only pre-checks: `docker network ls` should show `dashboard2-network` and `postgresdb_postgres`; port 3001 should be
   free; the disk should have room.
2. Prepare `deploy/.env` on the VM from `deploy/env.example`. The user fills in the secrets, on the VM only.
3. Tag a release, e.g. `v0.1.0`, and push the tag. The user approves this push.
4. The user runs `./scripts/deploy.sh v0.1.0`, then `./scripts/smoke.sh`, which should print `RESULT PASS`
   (docs/deployment/deploy-vm.md). Claude gives the exact commands and verifies the result read-only afterwards.
5. The user validates Sept day by day on :3001 against the gsheet and Lucid. One week with no issues closes P4.
   Rollback: `./scripts/rollback.sh --stop`; the old stack on :3000 is untouched.

### S5: P5, the Go API (local first, then VM)
- Seed a throwaway test database (its name must contain "test") from a read-only COPY of `sst` and the `*_result` tables. The
  parity integration test then stops skipping.
- Run the live parity harness: FastAPI vs Go on every endpoint and every date, with a diff of 0.
- Measure the FastAPI latency baseline first. P5 needs Go to be better than it.
- The user flips `FRONTEND_OASUS_API_URL` to `http://api:8080/api/v1` and adds `compose.api.yaml`.
- Decide D7, D9, D12, D14 and D15.

### S6: P6 cutover, and P7 hardening (the last session, D13)
- P6: `web` takes :3000 and the old stack stops, with its images kept for 30 days. Update the hub SSOT: `SERVER-AND-ACCESS`,
  `WORKSPACE-MAP`, `DEPLOYMENT-PLAN` and the `START-HERE` table.
- P7 (D13 / DASH-INC-001), all user-run:
  - rotate the DB password;
  - create a SELECT-only API role;
  - close `:6544`, `:5050`, `:8000` and `:6379` to the public;
  - rotate the `oasus-m0` key.

## Stop conditions (report, do not improvise)
- `pull --ff-only` fails, or there are unknown local changes.
- A gate is red.
- The fixture snapshot is not the VM total and the cause is unclear.
- A VM write is needed. Prepare it, then wait for "go".
- A credential would be needed.
- A decision (D-number) is open and blocks the phase.
