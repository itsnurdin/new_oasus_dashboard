# Decisions

Open and closed decisions of the migration. Status: DECIDED (user said so), PROPOSED (the default applies until the
user decides), DEFERRED (decided to do later). A decided item with architectural weight has an ADR in `adr/`.

| ID | Topic | Status | Decision / default | ADR |
|---|---|---|---|---|
| D1 | Design reference | DECIDED 2026-11-26 | ciora.id measured tokens (neutral grey, orange primary, Geom + JetBrains Mono, radius 14 px, pills, OS-following theme); tokens only, no brand assets | 0005 |
| D2 | Backend sequencing | DECIDED 2026-11-26 | Strangler: new FE on FastAPI first, Go API second behind the frozen contract; switch = `FRONTEND_OASUS_API_URL` | 0002 |
| D3 | Repo layout | DECIDED 2026-11-26 | One repo `new_oasus_dashboard` (`web/`, `api/`, `contracts/`, `deploy/`, `docs/`, `.github/`); migrations stay in `new_main_dashboard` | 0001 |
| D4 | Package manager | DECIDED 2026-11-27 (repo fact) | bun 1.3.14, pinned in `web/package.json` `packageManager` and in `web/docker/Dockerfile` (`oven/bun:1.3.14`); CI reads the version from `package.json` | 0006 |
| D5 | TypeScript major | DECIDED 2026-11-27 | TS 7.0.2 as in the reference (typecheck, build and tests green); the type generator keeps its pinned TS 5.9 side-toolchain | 0006 |
| D6 | Auth | DECIDED 2026-11-27, amended 2026-11-27 | Single-operator password gate in the Next BFF (scrypt hash in env, signed httpOnly cookie); API not host-published. **Fail-closed** (supersedes "empty hash = gate disabled"): every environment needs `FRONTEND_OASUS_ACCESS_HASH` and `FRONTEND_SESSION_SECRET` (32 characters or more), else the app refuses to start (`src/config/env.ts` at load, `src/instrumentation.ts` at server start, `deploy/compose.yaml` `:?` guards, `deploy.sh` pre-check). The only opt-out is `FRONTEND_AUTH_DISABLED=true`, accepted only with `FRONTEND_ENVIRONMENT=development` and no hash or secret set. The proxy matcher has no prefetch-header exemption, and `requireSession()` repeats the check in the `(dashboard)` layout and in `axiosServer`. Note (P4 exposure): compose publishes `${OASUS_WEB_BIND:-127.0.0.1}:${OASUS_WEB_PORT}:3000`; the target is a TLS reverse proxy in front of the loopback port | - |
| D7 | Realtime | PROPOSED | No push in v1; 30 s refetch on live pages only; WebSockets dropped; SSE poll publisher later if wanted | - |
| D8 | Winners view | DECIDED 2026-11-27 | Hidden behind the `winners` flag in `web/src/config/behaviour.ts` (off) until the user defines "winner" on current tokens; code and v1 endpoint kept | - |
| D9 | `/crypto/{tz}`, `/forex/{tz}` | PROPOSED | Not ported to Go unless a consumer outside the FE exists (check nginx/backend logs read-only first) | - |
| D10 | Data quirks | DECIDED 2026-11-27 | Nothing hide: legacy rows (zone `''` such as id 55, May 2025 statuses such as `iWinner-1`) are SHOWN with a "legacy" badge + tooltip; `''` is not its own zone tab; v1 keeps `OR zone=''` for parity; trading days derived from timestamps; no row deletion | - |
| D11 | Delivery | DECIDED 2026-11-27 | VM builds from a git tag checkout via `deploy/scripts/deploy.sh <tag>`, run by the user (no registry credential on the VM; the VM folder becomes a git checkout, which ends drift) | - |
| D12 | Migrations folder home | PROPOSED | Stays in `new_main_dashboard/backend/migrations` | 0001 |
| D13 | Security remediation (DB password rotation, SELECT-only role, close :6544/:5050/:8000/:6379) | DEFERRED 2026-11-26 | User: "yes, fixed later in the last session". All steps are user-run VM writes (R16). 2026-11-27: Redis `:6379` is also published on all interfaces; `myuser` is the only role and is a superuser (`docs/reports/2026-11-27-p0-vm-facts.md`) | - |
| D17 | Workspace registry | DECIDED 2026-11-27 | `new_oasus_dashboard` is the sixth REQUIRED repo in the hub `tools/workspace/repos.json` (every PC clones it); it receives the `docs/workspace/` mirror and the shared rules | - |
| D14 | Redis | DECIDED 2026-11-27 (repo fact) | Not used by v2: no code in `web/` or `api/` reads Redis (in-process cache and login limiter). Retire `dashboard2-redis` at P7 (user-run) | - |
| D15 | Pipeline columns | PROPOSED | Repo state: 13 display columns incl. `DomainName`, `PIPELINE_ALL_COLUMNS=1` = all columns; the VM serves 12 today | - |
| D16 | Display timezone | DECIDED 2026-11-27 | Set Story and Pipeline in UTC with the trading-day label; Crypto Test / Single Story show the selected tz (newyork / mexico / rio) with an explicit label and the UTC time as secondary text; header clock UTC. Corrected 2026-11-27: market-data `time` is the local wall clock of the variant (newyork = `America/New_York`, mexico fixed UTC-6, rio fixed UTC-3), shown verbatim with its zone label and the derived UTC; trading day and zone use the derived UTC instant (`web/src/lib/timezone.ts`, VM facts report). 2026-11-27 DECIDED keep: the `?tz=` switch stays on Single Story and the derived UTC label never disappears when `tz` changes (unit test in `tests/unit/single-story/time-cell.test.tsx`, e2e in `tests/e2e/single-story.spec.ts`). Code fact: the Single Story default zone is `newyork` (`SINGLE_STORY_DEFAULT_TZ`), not UTC; the UTC time is always shown as the secondary line | - |
| D18 | Preview / screenshot data | DECIDED 2026-11-27 | Local fixture mock server (`scripts/mock-api.mjs` over `contracts/fixtures/v1`), no VM connection; also the daily dev mode | - |
| D19 | Time basis | DECIDED 2026-11-28 | The clock values in `sst` and pipeline data are used AS-IS and labelled "ET" (New York time); no conversion. Evidence: all Prezone records fall in clock hours 18-00 and Postzone in 01-16 with zero exceptions, so a trading day starts at 17:00 of that clock ([report](reports/2026-11-28-time-basis-conflict.md)). **Conflict:** this contradicts F-080 / D16 ("sst is UTC"). Mark UNVERIFIED on the VM; the user checks read-only (R16) and confirms. UI labels say ET (header "Time (ET)", filters, tooltips); never "UTC" for sst / pipeline times. The market-quote zone variants (newyork / mexico / rio in `lib/timezone.ts`, Crypto Test) are a separate feature and keep their behaviour | 0007 |
| D20 | Row caps | DECIDED 2026-11-28 | No 150-row, 40-MC or 60-MC caps anywhere. Render every row and every MC group with `VirtualTable` (`components/virtual-table`) or equivalent windowing, the PAGE as scroller; the total N is always visible; every row stays reachable | - |
| D21 | Design system = hybrid | DECIDED 2026-11-28 | Take the layout and interaction model of the user's v13 mockup; keep the repo colour tokens (neutral grey + orange accent, `tokens.css`). Add only six fixed pair identity colours (peth, pbtc, fxeth, fxbtc, aeth, abtc; each distinct from the orange primary and from success / destructive; user-editable in Setting) and one neutral "not in Prezone yet" grey. Pair colour = identity only, never pass / fail. The contrast test covers the new tokens (AA 4.5:1 for text on the tinted rows, light and dark) | 0007 (amends 0005) |
| D22 | KPI strip | DECIDED 2026-11-28 | 4 left-aligned stat tiles, no decorative corner icon badges, no centered tiles. Set Story tiles: Total records ("N of M" when filtered), Active status count, Prezone / Postzone split, Last record (time ET + chart). No sigma / avg-pips filler. Pages: single top bar nav (no left sidebar, no bottom dock): Set Story, Single Story, TSP Log, Chart, Setting | 0007 |

Note on D19 vs D16 / F-080: D16 (2026-11-27) records "Set Story and Pipeline in UTC". D19 (2026-11-28) supersedes that
label for `sst` and pipeline times only, on the evidence of the clock-hour windows. The VM has not been checked
(UNVERIFIED). The user is asked to run the read-only check in
[reports/2026-11-28-time-basis-conflict.md](reports/2026-11-28-time-basis-conflict.md). Until then the ET label is the
binding display rule, and D16 stays valid for Crypto Test / Single Story market quotes.

## How to record a decision

1. Change the row: status, date, the user's words in short.
2. Architectural decision: add `adr/NNNN-<slug>.md` (context, decision, consequences) and link it here.
3. Update `PROGRESS.md` when the decision moves a phase.
