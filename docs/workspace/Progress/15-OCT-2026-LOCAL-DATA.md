# 15 — October 2026 local data archive (HLOC + spread): fetch, validation, reload commands
> Part of the `docs/Progress/` set (see `00-INDEX.md`). Run 2026-12-04 / 05. Status: DATA + A + B DONE locally; C only to a
> local `out/` folder; **VM `candles_m1` loaded with Oct on 2026-12-05 (section 5), then the web data (VM rows files + `sst`, section 7).**

## 1. What was decided (operator, 2026-12-04)
- Fetch now via the VM (throw-away containers of the `main_crypto-app` image; MT5 bridges are only reachable from there).
- Window = trading days TD 10-01 .. TD 10-31 = **2026-09-30 17:00 ET .. 2026-10-31 17:00 ET** (end exclusive), true UTC
  2026-09-30 21:00 .. 2026-10-31 20:59, same window for all six charts (44,640 minutes), nothing of 1 Nov (US DST ends then).
- Outputs now: Oct data + A rows + B rows committed in repo A (like Sept); System C only to a local `out/` folder with `--no-hardcodes`.
- VM `candles_m1` untouched at first. 2026-12-05 the operator chose "prepare + dry-run only", then gave the go for the load ("sampai load
  tambah ke VM"): this one write was applied the same day (section 5). No rows reload, no `sst` migration.

## 2. Where everything is
| What | Where |
|---|---|
| Data archive (raw npy + csv + manifests + gaps) | `new_main_crypto/data_source/oct_2026/` (README there: quality, label bases, gaps) |
| Raw fetch copy (read-only) | `~/Documents/SERVER_OASUS/oasus_dev/data_archive/oct_2026_fetch_raw/` (12 `*_octraw.npy`, `SHA256SUMS.txt`, both fetch scripts) |
| A rows / A+B rows | `data_source/rows_oct_nmc_A_raw/`, `data_source/rows_oct_nmc_newaq_full_B/` (aeth 1795, abtc 1531, peth 1895, pbtc 1561, fxeth 1468, fxbtc 1223) |
| C output (not committed) | `new_main_aqset_story-/out/oct_2026_regen/set_story_oct2026_no_hardcodes.csv` (720 rows) |
| Pipeline code | `pipeline/month_data/` (windows, slice, export, manifest, 15 gates), A runners `--month oct`, D `load_candles_m1.py --month oct` |

## 3. Reload at any time (no internet, no broker)
```bash
# repo A root, python3.10 (numpy 1.x only for slice_month)
python3.10 -m pipeline.month_data.validate_month --month oct            # exit 2 = PASS with the documented degradation
python3.10 pipeline/sept_runners/gen_nmc_sept_csv.py --month oct ...     # A rows (see pipeline/README.md)
python3.10 pipeline/sept_runners/gen_full_columns_csv.py --src data_source/rows_oct_nmc_A_raw \
    --out data_source/rows_oct_nmc_newaq_full_B --no-single-story-hardcodes
# repo C
python -m aqset_story --b-dir ../new_main_crypto/data_source/rows_oct_nmc_newaq_full_B --no-hardcodes \
    --out out/oct_2026_regen/set_story_oct2026_no_hardcodes.csv --from "2026-09-30 17:00" --to "2026-10-31 16:59"
# repo D (writes only out/, never connects to a database)
python3.10 backend/migrations/load_candles_m1.py --month oct [--report-only]
```
`--no-single-story-hardcodes` / `--no-hardcodes` are mandatory for Oct: all Single Story and Set Story hardcodes are Sept-only (sheet 'sept 2026').

## 4. Data quality (kept exactly as fetched; nothing filled, nothing dropped)
1. **fx (fxeth, fxbtc) before Sat 2026-10-17 10:34 UTC is the broker server history**, not the stream the live engine saw: no weekend bars
   (TD 10-03, 10-04, 10-10, 10-11 have 0 bars), spread 0 on 17,235 of 17,279 bars, prices about 0.044 % below the live-built Sept bars in
   the overlap probe. From 10-17 10:34 UTC fx looks like Sept. Cause is an unproven hypothesis (terminal re-sync). No other source exists.
   **The Sept fx archive in git is the only copy of the live-built bars: never lose it.**
2. **amarkets (aeth, abtc) label basis switches inside the month**: UTC+3 up to label 10-25 03:59, UTC+2 from label 10-25 04:00 (EU summer time
   ended 2026-10-25 01:00 UTC). The engine adapter (`static_npy_ohlc.py`) and the D loader now carry this switch; a unit test keeps the two
   equal. True UTC 10-25 01:00-01:59 has no amarkets bar (the repeated server hour is stored once).
3. abtc spread is 0 on all but 2 bars (31 Oct 08:20 and 08:26 UTC = 1), as in Sept (1 bar).
4. The CSV header of the MT5 files keeps the name `time_broker_utc+2` for parity with Sept although the label is UTC+3/UTC+2 (amarkets) or UTC (fx).
5. MT5 `MaxBars=100000`: a later re-fetch of the first Oct bars becomes impossible around 2026-12-09 07:40 UTC; the archive is the copy.

## 5. Loading Oct into the VM `candles_m1` (APPLIED 2026-12-05 05:13 WIB)
- Oct overlapped **724 rows** already in `candles_m1` as Sept rows (the Oct window starts 3 h before the end of Sept's last minute).
  `ON CONFLICT (chart, ts) DO NOTHING` kept the Sept rows; **362 of them (all fx) differ** from the Oct fetch (revised server history).
- Dry-run (BEGIN..ROLLBACK, 05:10): `COPY 254516`, would insert 253792, overlap 724 / 362 differ, count before = after = 259169.
- Apply: guards (dry-run passed, COPY sha = report, count unchanged since the dry-run, staged 254516, to-insert 253792) then `INSERT 0 253792`,
  `COMMIT`. `candles_m1` 259169 -> **512961**. Per chart: peth 87660, pbtc 87660, fxeth 81078, fxbtc 81067, aeth 87752, abtc 87744 (= Sept + Oct - overlap).
- Read-only checks after: aeth 2257.95 / peth 2255.71 / fxeth 2259.21 at 2026-10-29 21:00 UTC (aligned after the EU-DST switch), abtc 80670.0 / pbtc 80538.23
  at 2026-10-28 15:00 UTC; 0 rows with NULL OHLC or high < low; the overlap fxeth 2026-09-30 21:00 UTC keeps the Sept close 2683.16;
  `oasus_ro` SELECT only; `sst` still 1146 rows. No backup was needed (insert-only, no existing value changed).
- The upload is gzip-compressed over ssh with a stall timeout (a first attempt over the unstable link hung 16 min; its transaction was never committed).
- Scripts (outside the repos): `oct_finish.sh` (push + dry-run, retries offline) and `apply_candles_oct.sh` (guarded apply) in `SERVER_OASUS/oasus_dev/autopilot/`.
- Rows files and `sst` for Oct: section 7 (done later the same day).

## 7. Oct on the web: Pipeline Data rows + `sst` (APPLIED 2026-12-05, operator "Rows A+B + sst dari C")
Why the web showed no Oct after section 5: the day picker lists `SELECT DISTINCT date FROM sst`, Pipeline Data / Single Story read the VM rows files (Sept only);
the candles API reads `candles_m1` per request. So the candles alone could not be reached through a picker.
- **Rows files** (`/home/admin/dashboard2/data/rows/*_V5_maincrypto.csv`): `vm_pipeline_reload.py --canonical <sept B> <oct B>` (new: several folders, time order checked across
  the seam) built `Sept rows + Oct rows` per pair (abtc 1700+1531, aeth 1857+1795, fxbtc 1714+1223, fxeth 1819+1468, pbtc 1923+1561, peth 2262+1895). Each new file starts with the
  live file byte for byte (Sept untouched). No time overlap: Oct rows start at 1 Oct 03:58-10:41 ET (cold-start warm-up), except pbtc whose first 20 Oct rows are dated 30 Sep 21:05-23:11.
  `deploy.sh` guards (live md5 = build, uploads intact), backup `rows_backup_pre_oct2026_20261205` (6 files), atomic mv, md5 verified. Restore: `cp -a <backup>/. <rows dir>/`.
- **`sst`**: migration 088 (D) inserted the 720 Oct rows of C (`e167cfb`, `--no-hardcodes`, B rows without single-story hardcodes), `sst` 1146 -> 1866; the 1146 old rows are unchanged
  (compared by id). 089 set Max CAP for 72 rows (36 Sept re-set unchanged + 36 Oct; the window has to hold the Sept rows because the guards count every non-NULL row). `compare`: Oct 720 = 720,
  Sept 876 = 876, `verify` 0 differences. Backups `sst_before_088_20261205.csv`, `sst_before_089_20261205.csv` (in `data_source/sst_server_backups/`).
- Review: two independent read-only reviewers + skeptics (workflow) found no blocker; dry-runs (ROLLBACK) before each apply.
- **Oct has no hardcodes and no sheet comparison**: Single Story / Set Story hardcodes are Sept-only (sheet 'sept 2026'), so Oct rows are what the engine prints, and 5 FrA AC rows have no MaxCap token (not
  investigated). Treat Oct like a first engine pass, not a sheet-verified month.
- The v1 parity golden test stays red (VM `sst` differs from the fixture snapshot, open item D-6 of `10-NEXT-ACTIONS-AND-PENDING.md`).

## 6. Verification state (2026-12-05)
- Archive manifests: sept 18/18 and oct 18/18 sha256 match; `git diff` of `data_source/sept_2026/` is empty.
- A suite 3095 passed / 122 skipped; D loader tests 132 passed; Sept COPY file sha256 unchanged (`520750c7…`); ratchet unchanged.
