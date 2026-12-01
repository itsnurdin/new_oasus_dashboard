# Deployment checklist — one VM `sst` load (copy per trading day / per migration)

> Canonical in the hub `new_main_crypto/docs/workspace/` (mirrored). Commands: `Progress/13c-SST-LOAD-FROM-SYSTEM-C-RUNBOOK.md`.
> Status per day: `DEPLOYMENT-PLAN.md`. Mark items in the session report / `Progress/13` entry, not in this template.

## Gate 0 — workspace ready (any PC)
- [ ] `bootstrap_workspace.py --fetch`: 6 repos present, on `main`, clean, not behind; mirrors in sync
- [ ] `ssh oasusserver` works (read-only probe: `docker ps`); dashboard `GET /api/v1/sst/dates` = 200
- [ ] Python 3.10 runs the C suite green: `py -3.10 -m pytest tests -q` in `new_main_aqset_story`

## Gate 1 — validate the day (MODE 2, local only)
- [ ] Inputs fixed and named: B CSV folder (canonical `rows_sept_nmc_newaq_full_B` or `_regen/rows_sept_B_noHC`), hardcode CSV
      rows used (or `--no-hardcodes`), C commit id
- [ ] C run for the window `D-1 17:00 .. D 16:59` -> local CSV; row count noted
- [ ] Compared with the sheet block (raw sheet text, not the derived fixture) and with Lucid for every non-matching row
- [ ] Every diff reported to the user with chart + trading day + time + reason; decisions recorded (`DEPLOYMENT-PLAN.md` section 4)
- [ ] No glossary/label typed by hand; every token parses (`tokens.parse_token`), action label present

## Gate 2 — prepare the migration (local)
- [ ] `NNN_*.sql` + `.preview.csv` generated from the C CSV; header states window, source, hardcodes, row counts, C commit
- [ ] Guards: window count before, ids (for UPDATEs: old value), total after; one transaction; aborts on mismatch
- [ ] Local check: preview rows == C CSV rows (15 columns; the loader `gen_sst_from_c.py` compares the first 13, Max CAP is loaded by `gen_sst_max_cap_backfill.py`); `audit_sst_standard.py` on the preview = 0 deviations

## Gate 3 — VM read-only steps
- [ ] Backup: `COPY (SELECT * FROM sst ORDER BY id) TO STDOUT CSV HEADER` -> `sst_before_NNN_YYYYMMDD.csv`; rows + md5 noted
- [ ] Dry-run `BEGIN; <migration>; <counts>; ROLLBACK;` -> expected counts, table unchanged afterwards
- [ ] Show the user: preview table, dry-run counts, backup name -> **wait for the explicit "go" for this write** (R16)

## Gate 4 — apply + verify
- [ ] Apply with `psql -v ON_ERROR_STOP=1` (or the user runs the prepared script if the classifier blocks the write)
- [ ] VM window == C output exactly (the 13 loader columns; `max_cap` / `max_cap_cum` checked by the Max CAP backfill step); other days identical to the backup; total as expected
- [ ] `audit_sst_standard.py` on the VM rows of all C-loaded days = 0 deviations (documented HC rows listed, not failed)
- [ ] `GET /api/v1/sst/grouped?date_filter=<D>` = 200 and shows the rows
- [ ] Rollback path written down (backup name + inverse statement)

## Gate 5 — record + hand-off
- [ ] `Progress/13-SERVER-CRYPTO-SET-STORY-SEPT-LOAD.md` entry (migration, counts, backup + md5, verification, rollback)
- [ ] `DEPLOYMENT-PLAN.md` day table + next free migration number
- [ ] `audit_sst_standard.py` `C_DAYS` / `HC_DOC` updated when a new day or hardcode is loaded
- [ ] Commits: dashboard (migration + preview + docs), hub (docs), C (if changed); mirrors synced; push after approval
