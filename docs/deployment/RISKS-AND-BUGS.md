# Risks and bugs

Persisted registers for the migration from `new_main_dashboard` (the old dashboard) to this repo. Plan context:
[MIGRATION-BLUEPRINT.md](MIGRATION-BLUEPRINT.md). Decisions: [DECISIONS.md](../DECISIONS.md). Status: [PROGRESS.md](../PROGRESS.md).

Evidence paths are relative to the repo `new_main_dashboard` (the old dashboard). Line numbers are from the fact-check of
2026-11-26 and can drift. Nothing here holds a secret, the VM address (`<VM host>`) or a password.

## 1. Bug register B1-B14 (old live dashboard)

Severity: CRITICAL, HIGH, MEDIUM, LOW. "Fixed in" names the phase and the mechanism in v2.

| # | Sev | Bug | Evidence (`new_main_dashboard`) | Fixed in |
|---|---|---|---|---|
| B1 | CRITICAL | A DB password literal sits in git history (commit `5b02c23`) and, per the first audit, in the VM `config.py`. Not rotated. VM-side value UNVERIFIED (not opened, R4). Repo default is now empty | git history `5b02c23`; `backend/app/core/config.py` | P7 rotation (user-run, `DASH-INC-001`); v2 config is env only, `Secret` type, no default |
| B2 | CRITICAL | Postgres `:6544`, pgAdmin `:5050`, API `:8000` are reachable from the internet (TCP connect confirmed 2026-11-26); Redis `:6379` is also published and the only DB role `myuser` is a superuser (2026-11-27). The backend reaches the DB over the public address | [P0 VM facts](../reports/2026-11-27-p0-vm-facts.md); `docker-compose.yml` | P6 (v2 `api` publishes no port, internal network); P7 firewall and SELECT-only role |
| B3 | CRITICAL | The VM runs something other than the repo: 5 files drifted and the bundle hardcodes the API host | `frontend/src/api.js`, `backend/app/core/config.py`, `docker-compose.yml`, `PipelineDataPage.jsx`, `sst.py`; P0 report | P0 documented; D11 deploy from a git tag; BFF same-origin `/api` (ADR 0003) |
| B4 | HIGH | Set Story hides statuses: records of one minute are merged and the first one wins, so fxeth 7-8 Sep 02:55 `regSVA` `#dePrio` shows as `None` (sst ids 31976, 31977, 31978) | `frontend/src/pages/CryptoSetStoryType2.jsx` (reverse to ascending, then `status: first.status`, about lines 88-121) | P2: one sub-row per record (nothing hide) |
| B5 | HIGH | Winners ("Forex Set Story") page is always empty for Sept 2026: the filter uses pre-System-C tokens (`%Winner%`, `eGVA`, `isoeGVA`); only two May 2025 legacy rows match | `backend/app/api/sst.py` (about line 233); `frontend/src/pages/CryptoSetStory.jsx` | D8: behind the `winners` flag until the user defines "winner" |
| B6 | HIGH | Errors come back as HTTP 200 `success:false`, shown as "No data"; `str(e)` leaks to the client (also at four more sites in the same file) | `backend/app/api/sst.py` (about lines 113-118, 207, 323, 348, 371) | Interim: BFF mappers throw `ProblemError`; P5: RFC 9457 problem+json, cause logged only |
| B7 | HIGH | No authentication on the API or the UI | `backend/app/main.py` | D6 password gate in the BFF; API not host-published |
| B8 | MEDIUM | Wrong zone rule (13:00-17:00 New York time called Postzone) and mixed New York / local / UTC clocks | `frontend/src/App.jsx` (about lines 51-56); `frontend/src/pages/CryptoTestPage.jsx` (about line 242) | `web/src/lib/trading-day.ts` and `lib/timezone.ts` (D16) |
| B9 | MEDIUM | No trading-day context on rows. CSS `uppercase` mangles tokens: story-action pills (`#Set=N`, `xPip`) and also status badges (`#dePrio` becomes `#DEPRIO`). Null `aq_num` is shown as `0` | `CryptoSetStoryType2.jsx` (about lines 46, 107-109, 129-131, 470) | Verbatim `TokenPill` / `StatusBadge`; `AqNum` shows an em dash for null; row header names chart, day, date and time |
| B10 | MEDIUM | Pipeline stale merge across date ranges (`setAllData(prev => ({...prev, ...json.data}))`), 5000 rows without virtualization, string-only sort | `frontend/src/pages/PipelineDataPage.jsx` (about line 91) | P3: query keyed by params, virtualized table, typed sort |
| B11 | MEDIUM | Global 30 s polling of pair history on every page | `frontend/src/App.jsx` (about lines 75-92) | Per-route queries; only live pages refetch (D7) |
| B12 | MEDIUM | Sync psycopg2 inside `async def`; `DEBUG=True` default echoes SQL (VM value not checked); N+1 in winners; latent f-string SQL for table names | `backend/app/db/session.py` (`echo=settings.DEBUG`); `backend/app/core/config.py`; `backend/app/services/data_service.py` (about line 41) | P5: pgx pool, level from env, table names from a compile-time allow-list |
| B13 | LOW | `zone=''` leak (sst id 55) in every zone filter; `/sst/dates` lists calendar dates, not trading days | `backend/app/api/sst.py` | D10: legacy rows shown with a "legacy" badge, v1 keeps the quirk for parity, v2 trading-days endpoint |
| B14 | LOW | Single Story footer `Math.min(20)`; dead search/filter controls; favicon 404; duplicate Cache-Control; a11y (clickable divs, hover-only selector); menu copied 5 times in a 992-line `App.jsx` | `frontend/src/App.jsx` | Rebuilt components (P2-P3) |

Also noted, not numbered: `uppercase`-style defects are checked by `web/tests/unit/standards/design-tokens.test.ts`; empty
`mexico` / `rio` variants of `/forex/*` and `/crypto-test/*` look like a bug but are data side (R12).

## 2. Risk register R1-R14

Likelihood and impact: Low, Medium, High, Critical. Owner: User, FE, BE, Ops, Data, Lead. Status as of 2026-11-27.

| # | Risk | Likelihood | Impact | Mitigation | Owner | Status 2026-11-27 |
|---|---|---|---|---|---|---|
| R1 | Design reference wrong | Low | Low | Closed by D1 / ADR 0005 (ciora.id measured); look is token-only, so a change touches `tokens.css` only; user screenshot approval still open at P1 | User / FE | Mitigated, screenshot approval open |
| R2 | Rebuilding loses VM-only changes (drift) | Low | Medium | P0 report: repo is a superset of the VM build; deploy from git tags only (D11); old stack is not reconciled and retires at P6 | BE | Mitigated |
| R3 | New FE shows more detail than the old FE and the user loses trust | Medium | High | Scripted delta list of merged-minute examples ([MIGRATION-BLUEPRINT.md](MIGRATION-BLUEPRINT.md) section 7); day-by-day validation in P4 | FE | Open |
| R4 | The Go port subtly changes semantics (window boundary, tie-break, float format, `+00:00`, empty-pair fill, pair status rule) | Medium | High | Byte-parity fixtures over all dates; boundary unit tests; live dual-run diff ([parity-check.md](parity-check.md)) | BE | Open (P5) |
| R5 | VM writes blocked by the auto-mode classifier or not approved | High | Medium | Prepare scripts and runbooks; the user runs them; read-only verification afterwards (R16) | Ops | Open (standing) |
| R6 | The exposed credential stays live and the data ports stay public (B1, B2), now including Redis `:6379` and a superuser-only role | High | Critical | `DASH-INC-001` (section 3); remediation deferred to the last session by the user (D13) | User | OPEN, accepted by the user until the last session |
| R7 | The compose network to `postgres_container` cannot be shared | Low | Low | Closed by the P0 report (network names read-only); fallback is the host gateway, never the public address | Ops | Closed |
| R8 | Bleeding-edge stack (Next 16, TS 7, Tailwind 4, Vitest 5) breaks on Windows or tooling | Medium | Medium | Pinned versions; TS 7 accepted with the generator on a pinned TS 5.9 side-toolchain (D5); Go tests in the `golang` container; CI on Linux | FE / BE | Mitigated locally, CI run open |
| R9 | Scope creep from the reference | Medium | Medium | The "Not adopted" table in [../ARCHITECTURE.md](../../ARCHITECTURE.md); an ADR per deviation | Lead | Mitigated |
| R10 | Pipeline CSV volume (11k rows) is slow in the browser | Low | Medium | Virtual table; Go mtime cache; server-side limit kept | FE / BE | Open (P3, P5) |
| R11 | The SST migration flow is accidentally coupled to the new stack | Low | High | It stays in `new_main_dashboard/backend/migrations/` (D12); the API owns no table (ADR 0004); hub runbook unchanged | Lead | Mitigated |
| R12 | Empty `mexico` / `rio` variants look like a v2 bug | Medium | Low | Documented as data side; "no data for tz" empty state | FE | Open |
| R13 | Pipeline +1 row (pbtc 1923 vs documented 1922) and legacy statuses confuse parity | Low | Low | Parity against live data, not docs; cause UNVERIFIED | Data | Open |
| R14 | A single-operator password gate is weak while the VM is public over plain HTTP | Medium | Medium | HTTPS via a reverse proxy (later decision); login rate limit; optional VPN-only; closes with `DASH-INC-001` | Ops | Open |

Facts added on 2026-11-27 that change the register:

1. **Redis `:6379` is published on all interfaces** (R6, B2). The old stack's Redis is reachable from outside.
2. **`myuser` is the only DB role and is a superuser** (R6). The API cannot be given a least-privilege role until a
   SELECT-only role exists (D13).
3. **F-080 market time basis.** Market-data `time` is the local wall clock of each timezone variant, not UTC (newyork =
   `America/New_York`, mexico fixed UTC-6, rio fixed UTC-3). A UI that treats it as UTC shows the wrong trading day and
   zone. v2 shows the value verbatim with its zone label and derives the UTC instant (D16, `web/src/lib/timezone.ts`).
   New risk if `lib/timezone.ts` is bypassed; guarded by unit tests.
4. **Fixtures are a snapshot, not a constant.** `contracts/fixtures/v1/INDEX.json.snapshot` records counts at capture time
   (Sept 889, whole table 1159 after sst loads 076 and 077). Each new `sst` load makes the live count differ from the
   fixtures. Parity failures must first be checked against a re-capture (`scripts/verify-fixtures.mjs`, optional pin
   `OASUS_EXPECTED_SEPT_TOTAL`). A count change from a load is not a parity bug.

## 3. Incident `DASH-INC-001`: security exposure of the old stack

- **Status: OPEN.**
- **Scope:**
  1. A database credential is in git history of `new_main_dashboard` (commit `5b02c23`) and has not been rotated.
  2. Public ports on the VM: Postgres `:6544`, pgAdmin `:5050`, API `:8000`, Redis `:6379`.
  3. The only DB role (`myuser`) is a superuser; the old API uses it for reads.
- **Impact:** anyone who finds the host and the credential can read or alter every table, including `sst`.
- **Decision:** the user deferred remediation to the last session ("yes, fixed later in the last session", D13,
  2026-11-26). Until then the exposure is accepted and tracked here. Every fix is a user-run VM write under R16
  (backup, dry-run, fresh "go").
- **Remediation steps (all user-run, none by Claude):**
  1. Rotate the DB password; update the VM `.env` (never in git); remove any literal from VM files.
  2. Create a SELECT-only role for the API and switch `OASUS_POSTGRES__USER` to it.
  3. Close `:6544`, `:5050`, `:8000`, `:6379` to the public (firewall allow-list or unpublish).
  4. Retire `dashboard2-redis` when the old stack stops (D14).
  5. Rotate any other key mentioned in the P7 checklist.
- **Closing condition: all of these re-runnable, read-only checks pass, and the user confirms the rotation.**

| # | Check (read-only, re-runnable) | Pass when |
|---|---|---|
| 1 | TCP connect probe from a machine outside the VM network to `:6544`, `:5050`, `:8000`, `:6379` of `<VM host>` | All four refuse or time out |
| 2 | `\du` through `docker exec -i postgres_container psql ...` (SELECT / meta query only) | The API role exists, has no superuser, no `CREATEDB`, no `CREATEROLE`; it holds only `SELECT` on `sst` and the `*_result` tables (check with `\dp`) |
| 3 | `GET` on the v2 URL `/api/health` and one data endpoint with the new role | Both answer 200 |
| 4 | `docker ps` on the VM | No container publishes the four ports on `0.0.0.0` |
| 5 | Rotation | The user confirms in the session that the password was rotated and the old one no longer works; Claude never reads or prints the value (R4) |
| 6 | History | The old credential stays in git history of `new_main_dashboard`; closure relies on rotation, not on rewriting history (R7) |

Record the closure date and the output of checks 1, 2 and 4 in [PROGRESS.md](../PROGRESS.md) and in the hub
`docs/workspace/SERVER-AND-ACCESS.md` (via the hub).

## 5. Deferred hardening (P5/P6)

None of these blocks P4. Council 2026-11-28, fix 11.

| Item | Where | When |
|---|---|---|
| Pin the base images by digest (`oven/bun`, `node`) | `web/docker/Dockerfile` (FROM lines) | P5/P6 |
| Review HSTS `includeSubDomains` and `max-age` | `web/src/proxy.ts` | P5/P6 |
| Run `bun audit` and `trivy` locally before tagging | release step | before each tag |
| `noexec` on the `/tmp` tmpfs: not proven with Next standalone on a read-only root (no image build possible on the Mac, 2.8 GB free) | `deploy/compose.yaml` | test after the first VM build, UNVERIFIED |
| `web` joins `dashboard2-network` and can reach `dashboard2-redis` (P4 trade-off) | `deploy/compose.yaml` | removed in P5 |
| Build CPU limit on the VM (BuildKit `cgroup-parent` or `cpuset`, or build on the Mac and `docker save \| ssh docker load`) | `deploy/scripts/deploy.sh` | operator choice; today: quiet window plus monitoring |
| `mem_limit` 768m may be too small if scrypt moves to N=131072 (needs maxmem of 256 MiB or more) | `deploy/compose.yaml` | decide with the scrypt parameters |
| First open of Full Month takes 15-20 s (cold `pipeline/all` 16.6 s, BFF timeout 30 s) | `FRONTEND_UPSTREAM_TIMEOUT_MS` | optional 60000 |
