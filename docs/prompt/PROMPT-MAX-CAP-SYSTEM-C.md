# Master prompt: Max CAP for the Set Story table (system C writes it, the dashboard shows it)

> Written 2026-11-30 after the Set Story / Single Story column rework of the dashboard. The dashboard already has the
> last column **Max CAP**; it shows a dash because the `sst` record carries no such field yet. This prompt is for a
> development session in the C repo (`new_main_aqset_story-`, folder name WITH the trailing dash on this Mac; check `ls`)
> that defines the Max CAP logic and stores it in the DB. Every VM write stays user-run after a fresh "go" (R16).

## Launcher (paste as-is)

```
GO. Tambahkan logic "Max CAP" di system C (repo new_main_aqset_story-) dan simpan ke DB sst, lalu siapkan kontrak v1
(additive) supaya dashboard new_oasus_dashboard menampilkannya di kolom Max CAP (kolom paling kanan tabel Set Story dan
recap Single Story). Pakai /next-action, /council dan /grill-me untuk keputusan operator. SAFE mode: jangan buka .env
atau key, VM read-only (R16): setiap write ke VM (migration, backfill, restart, copy file) disiapkan sebagai command dan
dijalankan oleh saya setelah "go". Laporan dalam Bahasa Indonesia, setiap baris data menyebut chart + hari trading +
tanggal/jam UTC. Jangan mengarang definisi Max CAP: tanyakan dulu (lihat Open questions).
```

## What exists today (facts, verified 2026-11-30)

- The dashboard table `forex.sst` is read by the Go API (`/api/v1/sst/grouped`, `/api/v1/sst/`, `/api/v1/sst/winners`).
  Record fields: `id, timestamp, date, story_action, type, detection_zone, status, pips, aq_num, aq_type, action,
  glossary[]` (+ optional `zone`). There is **no** max-capacity field.
- `Max CAP` appears today only inside the glossary array as an outcome token, grammar `{MaxCap +V}` or
  `{InV MaxCap +Vp}` (see `web/src/lib/glossary-tokens.ts`, `CONTEXT.md` row "glossary"). Example from the fixtures:
  `{MaxCap +7.1}`. Whether that number IS the max capacity is **unconfirmed**.
- Dashboard seam: `maxCapOf(record)` in `web/src/app/(dashboard)/set-story/_components/sst-subrow.tsx` returns `null`
  (cell shows a dash, header tooltip says "not served yet"). When the field exists, change that one function and the
  zod schema `web/src/schemas/sst/`; the column, the cards ("Max CAP" fact) and the tests are already in place.
- Contract v1 is frozen for the old dashboard: any new field must be **additive and optional** (v1 clients ignore it).

## Open questions (grill the operator BEFORE writing code)

1. **Definition.** What is Max CAP of a story record: the highest pip/value the AQ reached between detection and
   close (maximum favourable excursion), a configured capacity cap of the story, or the number inside the `{MaxCap ..}`
   glossary token? In what unit (pips, price, percent) and sign convention?
2. **Scope.** Which records get a value: every sst record, only records with an AQ number, only `iWinner` / closed
   stories? What is stored for a record that has none: NULL (recommended) or 0?
3. **Source of truth.** Computed in system C at write time from the engine state, or derived from the existing
   glossary token? (Deriving from text is fragile; prefer an explicit value written by the engine.)
4. **History.** Backfill existing rows (count the Sept 2026 sst rows read-only first; the fixtures snapshot `contracts/fixtures/v1/INDEX.json` holds 889 Sept rows; plus the 2025-05 history) or only new rows? Backfill
   must be idempotent, re-runnable and verified against the old path (parity).
5. **Naming.** Proposed column and field name `max_cap` (snake_case, numeric, nullable). Confirm.

## Work plan (after the answers)

1. **Spec first.** Record the decision in `docs/DECISIONS.md` of the C repo (definition, unit, NULL rule, backfill scope) with the constant in `aqset_story/config/thresholds.py`, and add a row to the hub `docs/workspace/Progress/07-DECISIONS-LOG.md`. Add an ADR in the dashboard repo only for the contract field.
2. **DB (additive, reversible).** Migration that adds `max_cap NUMERIC NULL` to `forex.sst` (no default, no rewrite of
   existing rows, no lock-heavy change), plus the down migration. The next migration number is 080 (079 was applied 2026-11-29, see `docs/workspace/DEPLOYMENT-PLAN.md`; re-check read-only). The file goes in `new_main_dashboard/backend/migrations/`; follow the 13c runbook (`docs/workspace/Progress/13c-SST-LOAD-FROM-SYSTEM-C-RUNBOOK.md`): backup, dry-run with ROLLBACK, a fresh "go", apply, read-only verify.
3. **System C logic (TDD).** Write the failing tests first (table-driven, including: no AQ, closed winner, loser, pre/post
   zone boundary, MCEND row, duplicate minute), then implement the calculation where the sst row is built; keep the engine
   locked-parity rules (`docs/workspace/Progress/12-LOCKED-ENGINE-AND-PROCESS-B-SEPT45-CHECK.md`): do not change any other
   column of any row. Run the parity suite; the diff of every other column must be empty.
4. **Backfill script** (if scope says so): dry-run by default, prints per chart + trading day + UTC time how many rows
   would change, `--apply` only after the operator's "go"; writes only `max_cap`; idempotent.
5. **Go API (read-only).** Add `max_cap` to the sst record struct and SELECT list as a nullable number; serialise as
   `null` when NULL; update `contracts/openapi.yaml` (optional property) and put the non-null case in a clearly named synthetic fixture (the golden fixtures are live v1 snapshots, keep their provenance), update `INDEX.json`, and keep `make contract` and `make fixtures-verify` green; the read-only
   DB role needs no new grant if it already has SELECT on `forex.sst` (verify, do not widen).
6. **Dashboard.** Add `max_cap` (nullable number) to the zod sst schema, change `maxCapOf` to format it (same formatter as
   AQ #: tabular, mono), keep the dash for null, update the CSV export columns, the tests and `PRODUCT.md`.
7. **Release.** Deploy order: DB migration, system C, Go API, web (each one a separate "go"); the new field is optional so
   any order is safe for readers, and the old dashboard keeps working. Rollback = previous image tags (migration is additive,
   the column can stay).

## Acceptance

- `max_cap` is stored for new rows (and backfilled rows per the decision) and visible in `/api/v1/sst/grouped`.
- Set Story (by-chart, merged, cards) and the Single Story recap show the value in the last column; null shows a dash.
- No other sst column changed for any row (parity diff empty); old dashboard and FastAPI unaffected.
- Unit + e2e + Go tests green; contract lint green; fixtures refreshed read-only.

## Guardrails

- No secrets in any file or command; no VM write without a fresh "go"; additive migration only; no change to the engine
  outputs of the locked parity set; report outcomes faithfully (failed tests, skipped steps).
