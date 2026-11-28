# Runbook: local development

Everything here runs on your machine. Nothing writes to the VM.

## Prerequisites

| Tool | Version source | Check |
|---|---|---|
| bun | `web/package.json` `packageManager` | `bun --version` |
| Go | `api/go.mod` `toolchain` | `go version` |
| Node | 22 or newer (repo scripts, Redocly via npx) | `node --version` |
| Docker | Desktop or Engine (Go tests on Windows, image checks) | `docker version` |
| pre-commit | optional | `pre-commit --version` |

## First run

```bash
make setup                       # cd web && bun install --frozen-lockfile; cd api && go mod download
cp web/.env.example web/.env.local   # then set FRONTEND_OASUS_API_URL (see below); never commit .env.local
cp api/.env.example api/.env         # then set OASUS_POSTGRES__* for a LOCAL test database only
pre-commit install                   # optional
```

## Password gate (decision D6, fail-closed)

- The app needs `FRONTEND_OASUS_ACCESS_HASH` and `FRONTEND_SESSION_SECRET` (32 characters or more) in every environment.
  Without them it refuses to start.
- For local work, set `FRONTEND_AUTH_DISABLED=true` in `web/.env.local`. The app accepts it only with
  `FRONTEND_ENVIRONMENT=development` and with no hash or secret set.
- `bun run dev:mock`, `deploy/compose.local.yaml` and the Playwright default project set the opt-out themselves.
- The Playwright `gate-on` project starts a second dev server on port 3001 with a dummy password, hash and secret
  generated at test time. Nothing is committed.

## Web against an upstream

The BFF forwards `/api/*` to `FRONTEND_OASUS_API_URL`. Choose one upstream:

| Upstream | Value | Notes |
|---|---|---|
| Local FastAPI CSV viewer (`new_main_dashboard/docker-compose.local.yml`) | `http://localhost:8100/api/v1` | Pipeline Data works; sst/market return errors locally by design (no DB) |
| Local Go API | `http://localhost:8080/api/v1` | needs a local test Postgres seeded from fixtures |
| Fixture stub (e2e) | not needed | Playwright stubs `**/api/**` from `contracts/fixtures/v1` |
| Live FastAPI, read-only | the VM API base | GETs only; ask before using it for a long session |

```bash
make dev-web     # http://localhost:3000
```

## Local dev against fixtures (no VM)

`scripts/mock-api.mjs` serves the golden fixtures in `contracts/fixtures/v1` on `127.0.0.1:8799` (GET only; the
route is matched by path + query, parameter order ignored; an unknown route answers 404 problem JSON, a non-GET 405).
It needs Node 22 or newer and no packages. Nothing leaves your machine.

One terminal (works in Windows PowerShell and bash):

```bash
cd web
bun run dev:mock        # starts the mock on :8799 and next dev on :3000; the gate is off for this process (FRONTEND_AUTH_DISABLED=true)
```

Or two terminals:

```bash
# terminal 1
cd web && bun run mock:api                     # MOCK_API_PORT overrides 8799
# terminal 2 (PowerShell)
cd web
$env:FRONTEND_ENVIRONMENT = 'development'; $env:FRONTEND_OASUS_API_URL = 'http://127.0.0.1:8799/api/v1'; $env:FRONTEND_AUTH_DISABLED = 'true'
bun run dev
```

Check the mock and run its tests:

```bash
curl http://127.0.0.1:8799/api/v1/sst/zones
curl "http://127.0.0.1:8799/api/v1/sst/grouped?date_filter=2026-09-08&zone=Zone%201"
node --test scripts/mock-api.test.mjs           # from the repo root
```

Screenshots (light and dark; set-story also at 390x844) of a running app, default `web/test-results/screens`
(gitignored):

```bash
cd web
bun run screenshots                             # SCREENSHOT_BASE_URL defaults to http://127.0.0.1:3000
bun run screenshots -- --out ../scratch/screens # another folder
```

Playwright browsers must be installed once (`bunx playwright install chromium`).

## Local Docker stack

Menjalankan web (image produksi, `deploy/compose.local.yaml`, project `oasus-v2-local`) di Docker Desktop terhadap mock
fixture. Tidak menyentuh VM, tidak ada network eksternal, port hanya di loopback.

```bash
# 1. mock fixture, dengar di semua interface agar container bisa menjangkaunya (default tetap 127.0.0.1)
MOCK_API_HOST=0.0.0.0 node scripts/mock-api.mjs            # MOCK_API_PORT mengganti 8799

# 2. web
OASUS_RELEASE_TAG=local docker compose -f deploy/compose.local.yaml up -d --build --wait
curl http://127.0.0.1:3100/api/health

# upstream di port lain: FRONTEND_OASUS_API_URL=http://host.docker.internal:<port>/api/v1 docker compose ... up
# berhenti (tanpa -v):
docker compose -f deploy/compose.local.yaml down
```

Catatan:

- Gate mati lewat `FRONTEND_AUTH_DISABLED=true` (hanya diterima bersama `FRONTEND_ENVIRONMENT=development`).
- `FRONTEND_ENVIRONMENT=development` disengaja. `production` memaksa cookie Secure, HSTS dan `upgrade-insecure-requests`
  (`web/src/config/behaviour.ts`, `web/src/proxy.ts`), yang rusak lewat http. Stack ini cek fungsional, bukan latihan produksi.
- Build gagal dengan `exec format error` bila builder buildx aktif bukan bawaan Docker Desktop: jalankan dengan
  `BUILDX_BUILDER=desktop-linux DOCKER_DEFAULT_PLATFORM=linux/arm64` (Apple Silicon).
- `next/font/google` butuh HTTPS keluar saat build image.
- Mock dengan `MOCK_API_HOST=0.0.0.0` terbuka bagi jaringan lokal Anda; hentikan setelah selesai.
- Screenshot: `cd web && SCREENSHOT_BASE_URL=http://127.0.0.1:3100 bun run screenshots`.
- Rute yang dicek 200 (nav atas): `/set-story`, `/single-story`, `/tsp-log/peth`, `/chart`, `/setting`; juga `/api/health`
  dan BFF `/api/sst/zones`. `/crypto-test`, `/pipeline` (redirect ke `/single-story`), `/status` tetap ada, di menu More.
- Mock di port lain (mis. 8798) dan container: `FRONTEND_OASUS_API_URL=http://host.docker.internal:8798/api/v1`.
- Verifikasi browser stack lokal: `node scripts/verify-local-stack.mjs` (env `VERIFY_BASE_URL`, default `http://127.0.0.1:3100`).
  Exit 0 = lulus. Periksa 5 halaman x light/dark x range default/eksplisit pada 1440 dan 390 px (lihat
  `docs/test-reports/2026-11-28-ui-port.md`). Hitungan tetap (58, 3, 231, 36, 26) bergantung pada fixture snapshot.
- Mock fallback: GET `/api/v1/pipeline/all` dengan rentang tanpa fixture hasil capture diturunkan dari fixture pair Sept
  (`derivePipelineAll`), header respons `x-mock-degraded: pipeline-all-derived-from-pair-fixtures`. Itu bukan capture live.
  Rute lain tanpa fixture menjawab 404 problem JSON.
- Mock harus dimulai ulang bila `scripts/mock-api.mjs` lebih baru dari proses (`ps -o lstart -p <pid>` vs `stat`):
  `MOCK_API_HOST=0.0.0.0 MOCK_API_PORT=8798 node scripts/mock-api.mjs`.
- Masalah yang diketahui: build image perlu HTTPS keluar (font); ruang disk bisa turun ke sekitar 1.8 GB saat build
  (cek `df -h /` dulu, berhenti bila di bawah 2.5 GB); `FRONTEND_ENVIRONMENT=development` berarti CSP dev (bukan latihan produksi);
  Cmd-F hanya melihat blok yang termuat (windowing, D20); Playwright e2e tidak dijalankan oleh skrip ini.
- Cek keamanan produksi: `docker run --rm -e FRONTEND_ENVIRONMENT=production oasus-web:local` tanpa hash/secret harus exit 1.

## API

```bash
make dev-api            # go run ./cmd/server on :8080
make test-api           # native
make test-api-docker    # in golang container (Windows Smart App Control workaround)
```

The API never needs the VM. Integration tests (`//go:build integration`) use a throwaway Postgres container whose
database name contains `test`; the guard refuses any other name.

## Contract and fixtures

```bash
make contract-lint      # Redocly (pinned in Makefile)
make contract-types     # regenerate web/src/types/generated, fails on diff
make fixtures-verify    # RESULT PASS expected (counts equal the INDEX.json snapshot)
```

Re-capturing fixtures (read-only GETs against a live FastAPI) is a deliberate step:
`OASUS_FIXTURE_BASE_URL=http://<host>:<port> node scripts/capture-fixtures.mjs`. Commit a re-capture only with a note
of what changed.

## Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `gofmt -l` lists untouched files on Windows | CRLF checkout | `.gitattributes` sets eol=lf; run `git add --renormalize .` once |
| Go test binary blocked | Windows Smart App Control | `make test-api-docker` |
| Set Story shows errors locally on the CSV viewer | that stack has no DB on purpose | use the fixture stub or a read-only upstream |
| `bun install --frozen-lockfile` fails | lockfile out of date | run `bun install` in `web/`, commit `bun.lock` with the change |

## Edge HTTPS lokal (Caddy, CA sementara)

`node scripts/verify-edge-local.mjs` membuktikan edge HTTPS end to end di mesin ini tanpa VM, DNS, token DuckDNS, sertifikat
internet maupun secret di disk: web produksi (password dan session secret acak, hanya di memori), lalu image edge yang
DIBANGUN dari `deploy/Dockerfile.edge` (xcaddy + plugin DuckDNS; tag sementara `oasus-edge:local-verify`, dibuang lagi bila
script yang membuatnya; `EDGE_LOCAL_IMAGE` memakai image siap pakai) dijalankan dengan hardening yang sama dengan
`compose.edge.yaml` (uid 10001, root read-only, `cap_drop ALL` tanpa `cap_add`, `no-new-privileges`, batas memori/cpu/pid, volume
`/data` dan `/config`). `deploy/Caddyfile` asli hanya ditukar di bagian ACME: `acme_ca`, `acme_dns` dan blok `tls` (DNS-01)
diganti `tls internal`; ditambah alamat situs `localhost:3000` (port 3000 di dalam container, sama dengan edge asli supaya
catch-all `:3000` berbagi listener yang sama) dan upstream `host.docker.internal:<port web>`; divergensi lain membuat script gagal.
Script mengecek versi Caddy dan plugin sama dengan pin, `dns.providers.duckdns` ada, hardening container (`docker inspect`),
proses berjalan sebagai non-root, tidak ada listener di 80/443 (hanya 3000 dan admin 2019 di loopback), root read-only, lalu
Playwright Chromium dan request mentah: login, cookie Secure/HttpOnly/SameSite, HSTS, CSP `upgrade-insecure-requests`, 58 record
Set Story, 401 tanpa sesi, 421 untuk Host asing, XFF palsu tidak melewati limiter, dan log akses JSON tanpa query/cookie.
Edge asli hanya mendengar di port 3000; di sini ia dipublikasikan ke 127.0.0.1:8443 yang harus kosong; `EDGE_LOCAL_HTTPS_PORT`
dan `EDGE_LOCAL_MOCK_PORT` (default 8798) bisa diganti. Hanya yang dijalankannya yang dihentikan (container `--rm`, dua volume
sementara, web, mock bila ia yang menyalakan). Exit 0 = lulus. Tes unit helper: `node --test scripts/lib/edge-local.test.mjs`.

Jalur galat DNS-01 (token palsu, tanpa DuckDNS) dicoba dengan tangan, bukan oleh script: jalankan image dengan `deploy/Caddyfile`
asli, file token palsu (semua angka nol) di `/run/secrets/duckdns_token`, `--add-host www.duckdns.org:127.0.0.1` dan CA staging.
Hasil yang diharapkan: galat `presenting for challenge ... DuckDNS unable to make request`, satu percobaan lalu `will retry`
(60 detik), container tetap berjalan tanpa restart, dan log tidak memuat token. Plugin DuckDNS menaruh URL permintaan lengkap
(`token=<nilai>`) di teks galatnya; `log` global di Caddyfile menutupnya jadi `token=REDACTED`.
