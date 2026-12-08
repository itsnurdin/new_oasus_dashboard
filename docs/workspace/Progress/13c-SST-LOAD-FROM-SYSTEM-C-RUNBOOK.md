# 13c — Runbook: load System C Set Story rows into the VM `sst` table (any PC)

> Part of `docs/workspace/Progress/` (R15), canonical in the hub `new_main_crypto`, mirrored. Written 2026-11-12 from the
> procedure used for migrations 029-040 (2026-11-10..11). Supersedes the gsheet-loader SOP of `13b-*.md` for every day loaded
> from System C (13b stays the history of the 4-7 Sep gsheet loads). Gate list: `../DEPLOYMENT-CHECKLIST.md`.
> Status per day + next migration number: `../DEPLOYMENT-PLAN.md`. Load log: `13-SERVER-CRYPTO-SET-STORY-SEPT-LOAD.md`.

All commands run from the workspace root `<ROOT>` (the folder holding the five repos; its path differs per PC) unless a
`cd` is shown. Windows: `py -3.10`; Linux/macOS: `python3.10`. Example day: **8-9 Sep 2026** = window
`2026-09-08 17:00` .. `2026-09-09 17:00` (end exclusive), migration number **045** in the examples (the live next number: `../DEPLOYMENT-PLAN.md`, 083 on 2026-12-01).

## 0. Preconditions
```powershell
py -3.10 new_main_crypto/tools/workspace/bootstrap_workspace.py --fetch     # 5 repos, clean, not behind; mirrors in sync
ssh oasusserver "docker ps --format '{{.Names}} {{.Status}}'"              # read-only probe
cd new_main_aqset_story; py -3.10 -m pytest tests -q; cd ..                 # C suite green
```

## 1. Choose and record the inputs (decided with the user)
| Input | Default | Alternative |
|---|---|---|
| B Single Story CSVs | canonical `new_main_crypto/data_source/rows_sept_nmc_newaq_full_B/` (with `single_story_hardcodes.csv`) | "original" B without single-story hardcodes (7-8 Sep, 039): step 1a |
| Set counter / label hardcodes | `new_main_crypto/data_source/gsheet_packages_mvp/set_story_hardcodes.csv` (found next to `--b-dir`) | `--no-hardcodes`, or `--hardcodes <csv with selected rows>` (7-8 Sep, 040: G4-07 only) |
| C commit | `git -C new_main_aqset_story rev-parse --short HEAD` | — |

1a. Original B replay (only when decided; writes the gitignored `_regen/` folder, ~1 min per pair):
```powershell
cd new_main_crypto
py -3.10 pipeline/sept_runners/gen_full_columns_csv.py --no-single-story-hardcodes --out data_source/_regen/rows_sept_B_noHC
cd ..
```
A subset of pairs is allowed (`... gen_full_columns_csv.py peth fxeth --no-single-story-hardcodes --out ...`); then copy the
other pairs' CSVs from `rows_sept_nmc_newaq_full_B/` into the same folder. Check (2026-11-12): the default run reproduces
the canonical B files byte for byte; the original run reproduces `_regen/rows_sept_B_noHC` byte for byte.

1b. A hardcode subset: copy the header + chosen rows of `set_story_hardcodes.csv` to `new_main_aqset_story/out/hc_<day>.csv`
(`out/` is gitignored) and pass `--hardcodes out/hc_<day>.csv`.

## 2. Run System C for the window (local CSV only)
```powershell
cd new_main_aqset_story
py -3.10 -m aqset_story --b-dir ../new_main_crypto/data_source/rows_sept_nmc_newaq_full_B --out out/c_89.csv --from "2026-09-08 17:00" --to "2026-09-09 16:59"
#   + --no-hardcodes  |  --hardcodes out/hc_89.csv  |  --b-dir ../new_main_crypto/data_source/_regen/rows_sept_B_noHC
cd ..
```
Output: 15 columns since System C commit 545eeb1 (2026-12-01): the 13 columns
`timestamp,date,pair,story_action,type,zone,detection_zone,status,pips,aq_num,aq_type,action,glossary`
(glossary tokens joined by `, `) plus `max_cap,max_cap_cum` at the end (D25 / D26 of `new_oasus_dashboard`; filled only on rows that print
`{MaxCap +V}` / `{InV MaxCap +Vp}`). Record the row count.

**Max CAP columns (2026-12-01):** the VM `sst` has `max_cap` and `max_cap_cum` since migration 081. `gen_sst_from_c.py` still reads and writes the
13 columns and does NOT write `max_cap` / `max_cap_cum`: a `replace` of a Sept day inserts those rows with both columns NULL. After re-loading a
Sept day, re-run `gen_sst_max_cap_backfill.py` for that window (backup first, dry-run, the user's "go"; migration 082 is the example) and
verify the window again.

**Trap:** without a hardcode flag, C looks for `<b-dir>/../gsheet_packages_mvp/set_story_hardcodes.csv`. With
`--b-dir ../new_main_crypto/data_source/_regen/rows_sept_B_noHC` that file does not exist, so ALWAYS pass `--no-hardcodes` or
`--hardcodes <csv>` explicitly when the B folder is not the canonical one.

## 3. Validate the day (MODE 2) — before anything touches the VM
- Compare `out/c_89.csv` with the sheet block (raw text: `new_main_aqset_story/docs/spec/examples/sheet_set_story_actions_sept2026.csv`;
  live sheet "packages mvp" tab `sept 2026`, right-hand Story-Actions table) and, for every non-matching row, with Lucid
  (`new_main_aqset_story/docs/spec/lucid/stage5_setstory.md`, live doc `7d4d5eba-4df4-4540-b1e5-6b31e9859e7c`).
- The golden fixture of a block (`tests/fixtures/golden/g5.json` for 8-9 Sep) is derived from B, not from the sheet: use the raw sheet text for `#Set`.
- Report every difference with chart + trading day + time + reason; get the user's decisions; record them in `../DEPLOYMENT-PLAN.md`.

## 4. Backup the VM table (read-only COPY, tracked in the hub)
```bash
# bash / Git Bash (byte-exact)
echo "COPY (SELECT * FROM sst ORDER BY id) TO STDOUT WITH CSV HEADER;" | ssh oasusserver 'docker exec -i postgres_container psql -U myuser -d forex' > new_main_crypto/data_source/sst_server_backups/sst_before_045_YYYYMMDD.csv
```
```powershell
# PowerShell 5.1: go through cmd so the file is written byte-exact (no UTF-16 / BOM)
cmd /c "echo COPY (SELECT * FROM sst ORDER BY id) TO STDOUT WITH CSV HEADER; | ssh oasusserver ""docker exec -i postgres_container psql -U myuser -d forex"" > new_main_crypto\data_source\sst_server_backups\sst_before_045_YYYYMMDD.csv"
Get-FileHash new_main_crypto\data_source\sst_server_backups\sst_before_045_YYYYMMDD.csv -Algorithm MD5
```
Note the row count (`(Get-Content <file>).Count - 1`) and the md5 for the log.

## 5. Generate the migration (committed tool)
```powershell
cd new_main_dashboard/backend/migrations
py -3.10 gen_sst_from_c.py replace --c-csv ../../../new_main_aqset_story/out/c_89.csv `
  --vm-csv ../../../new_main_crypto/data_source/sst_server_backups/sst_before_045_YYYYMMDD.csv `
  --from "2026-09-08 17:00" --to "2026-09-09 17:00" --out 045_update_sst_sept89_from_c.sql `
  --title "Set Story 8-9 Sep 2026 from System C (<B source>, <hardcodes>, C <commit>)"
```
- Writes `045_*.sql` (one transaction; guards: window count, ids, total before and after), `045_*.preview.csv`, and
  `045_*.dryrun.sql` (same statements, ends in `ROLLBACK`; gitignored).
- Glossary / label fix of an already-loaded day (same row set): `gen_sst_from_c.py update ...` -> UPDATE by id with an
  old-value guard (reproduces 037 / 038 / 040). If the row set differs it refuses: use `replace`.
- Check (2026-11-12): `replace` regenerates 039 line-identical; `update` regenerates 037 and 040.
- **`delta` (2026-12-08, migrations 094 / 095): the mode for a month that already holds Max CAP values.** `gen_sst_from_c.py delta --c-csv <c.csv> --vm-csv <backup> --from ... --to ... --out 094_<name>.sql --title "..."` deletes by id and re-inserts, in C order, only the (pair, minute) groups whose rows differ from the VM window (13 columns + `max_cap` / `max_cap_cum`), with the Max CAP values of the C CSV in the INSERT; every other row keeps its id and its Max CAP value, so no backfill step follows. Guards: total rows, `max_cap` row count before / after, old values of every deleted row, row count of every group before / after. Writes `.sql`, `.preview.csv` (`-` / `+` rows), `.dryrun.sql` and a content-keyed `.rollback.sql` (deletes the groups by pair + timestamp and re-inserts the backup rows; valid only right after the migration). Exit 1 and no file when the window already equals C. Two deltas on one table must be generated in apply order (the second against the state after the first). Verify with `gen_sst_from_c.py compare --max-cap ...` (also checks the two Max CAP columns).
- Edit the generated header comment if needed (decisions, sheet ids); never edit the data lines by hand.

## 6. Dry-run on the VM (read-only in effect: ROLLBACK)
```bash
ssh oasusserver 'docker exec -i postgres_container psql -U myuser -d forex -v ON_ERROR_STOP=1' < new_main_dashboard/backend/migrations/045_update_sst_sept89_from_c.dryrun.sql
```
PowerShell (byte-exact stdin through cmd; PowerShell's own `<` is not supported and its pipe re-encodes text):
```powershell
cmd /c "ssh oasusserver ""docker exec -i postgres_container psql -U myuser -d forex -v ON_ERROR_STOP=1"" < new_main_dashboard\backend\migrations\045_update_sst_sept89_from_c.dryrun.sql"
```
Expect `DELETE n`, `INSERT 0 m`, `window_rows m`, `total_rows <total - n + m>`, `ROLLBACK`; afterwards
`select count(*) from sst` = the backup's row count. A guard failure (`RAISE EXCEPTION`) means the VM changed: take a new backup and regenerate.

## 7. Ask, then apply (R16)
Show the user: preview table (or summary), dry-run counts, backup name + md5. Apply ONLY after an explicit "go" for this
migration:
```bash
ssh oasusserver 'docker exec -i postgres_container psql -U myuser -d forex -v ON_ERROR_STOP=1' < new_main_dashboard/backend/migrations/045_update_sst_sept89_from_c.sql
```
PowerShell: `cmd /c "ssh oasusserver ""docker exec -i postgres_container psql -U myuser -d forex -v ON_ERROR_STOP=1"" < new_main_dashboard\backend\migrations\045_update_sst_sept89_from_c.sql"`.
If the session's permission classifier refuses the remote write, hand the user this exact command and verify afterwards.
Never apply `036_update_sst_sept78_from_c.sql` (superseded by 039; it has a RAISE guard).

## 8. Verify (read-only)
PowerShell: take the after-COPY with the same `cmd /c "echo COPY (...) ... | ssh ... > <scratch>\sst_after_045.csv"` form as step 4.
```bash
echo "COPY (SELECT * FROM sst ORDER BY id) TO STDOUT WITH CSV HEADER;" | ssh oasusserver 'docker exec -i postgres_container psql -U myuser -d forex' > <scratch>/sst_after_045.csv
cd new_main_dashboard/backend/migrations
py -3.10 gen_sst_from_c.py compare --c-csv ../../../new_main_aqset_story/out/c_89.csv --vm-csv <scratch>/sst_after_045.csv --from "2026-09-08 17:00" --to "2026-09-09 17:00"   # 0 differences
# audit only the System C days (the gsheet-era and B-script days still fail the new grammar by design, ~443 deviations):
py -3.10 -c "import csv,sys; r=list(csv.DictReader(open(sys.argv[1],encoding='utf-8-sig'))); w=csv.DictWriter(open(sys.argv[2],'w',newline='',encoding='utf-8'),fieldnames=list(r[0])); w.writeheader(); [w.writerow(x) for x in r if sys.argv[3]<=x['timestamp'][:16]<sys.argv[4]]" <scratch>/sst_after_045.csv <scratch>/cdays.csv "2026-09-05 17:00" "2026-09-09 17:00"
py -3.10 audit_sst_standard.py <scratch>/cdays.csv               # add '2026-09-08' to C_DAYS (and HC_DOC rows) first; expect 0 deviations
curl -s -o NUL -w "%{http_code}" "http://54.183.150.92:3000/api/v1/sst/grouped?date_filter=2026-09-09"   # 200 (Linux/macOS: -o /dev/null)
```
Also confirm the other days are unchanged: compare the backup and the after-file outside the window (row sets equal).

## 9. Record and commit
- `13-SERVER-CRYPTO-SET-STORY-SEPT-LOAD.md`: section "YYYY-MM-DD: migration 045, ..." (inputs, rows replaced, backup + md5,
  dry-run counts, verification, rollback).
- `../DEPLOYMENT-PLAN.md`: day table, next migration number, decisions.
- A Sept day re-load also needs the Max CAP backfill step of section 2 (`gen_sst_max_cap_backfill.py`), else the day loses its `max_cap` values.
- Dashboard repo: `045_*.sql` + `.preview.csv` (+ audit changes); hub: backup CSV + docs; then `sync_workspace_docs.py --apply`,
  commit each repo (`feat: Set Story 8-9 Sep from System C (migration 045)`), push after approval.

## Rollback (per migration)
Restore the window from the backup: generate the inverse with
`gen_sst_from_c.py replace --c-csv <window rows of sst_before_045 converted to the C column order> ...` or delete the window
rows by id and re-insert the backup rows of that window inside one guarded transaction. Same approval rules as a load (R16, R7).
Never `TRUNCATE` / `DROP`.

## Pitfalls seen (2026-11-10..12)
| Pitfall | Avoid it |
|---|---|
| `rows_sept_nmc_A_raw/*_V5_maincrypto.csv` are 23-24-byte symlink placeholders on Windows -> replay of 0 rows | runner reads `*_new_maincrypto.csv` automatically; `bootstrap_workspace.py` warns |
| Golden fixture g5 is derived from B, not the sheet | compare `#Set` with the raw sheet text |
| A remote write refused by the classifier after approval | prepare the command, the user runs it, verify read-only |
| PowerShell `>` writes BOM/UTF-16 | `cmd /c ... > file` or Git Bash for byte-exact CSV |
| f-string in a generator with `{tag}` text | the committed generator has no f-string around data; do not reintroduce scratch generators |
| Same-minute rows shuffled on the page | API orders by `id DESC` within a minute (KP-004): insert rows in C order |
