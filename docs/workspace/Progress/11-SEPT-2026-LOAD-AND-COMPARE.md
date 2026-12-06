# 11 — September 2026: data capture, 3-way load, server-vs-local comparison
> Part of the `docs/Progress/` set (see `00-INDEX.md`). Run 2026-10-10. Status: DONE (loaded + compared). Read-only toward
> server scripts: **no server script was modified**; only new files/dirs were added on the server (see "Server writes").

## 1. Data capture (stored locally, broker-independent)
- Fetched with new scripts `pipeline_runs/may_2025_A_to_B/sept_2026_fetch/{fetch_mt5_sept,fetch_poly_sept}.py` (derived from the June scripts),
  executed in throw-away containers of the server's `main_crypto-app` image (MT5 bridges are reachable only from the server).
- MT5 fix: `mt5linux.copy_rates_range()` builds a remote `datetime` literal the Windows side cannot eval → call remote `mt5.copy_rates_range`
  via `m.eval()` with epoch-second ints.
- Archive: `data_archive/sept_2026/` — `raw_npy/` (pipeline-native, also copied to `main_crypto/datastatic/*_sept.npy`), `csv/` (HLOC + **spread**),
  `SHA256_MANIFEST.json`, README. Bars: aeth 43191, abtc 43185, fxeth 43198, fxbtc 43195 (MT5, spread col present: aeth 260–310), peth/pbtc 43200 (Polygon, no spread).
  Bid/ask ticks are a None stub (as May/June). Re-run needs no broker access.

## 2. Three pipelines, same Sept data
| # | Pipeline | Runner | Output dir | Loaded to |
|---|---|---|---|---|
| 1 | Server crypto script (ref2 engine; md5-identical to live server, differs from `reference_main_crypto2` only by DBG logging) | `sept_runners/gen_server_sept_csv.py` | `rows_sept_server/` | **http://54.183.150.92:3000 → Pipeline Data** |
| 2 | `new_main_crypto` + `new_main_aqsingle` | `sept_runners/gen_nmc_sept_csv.py` + `tools/replay_A_into_B.py` (`AQ_ENGINE=new_main_aqsingle`) | `rows_sept_nmc/` → `rows_sept_nmc_newaq/` | local http://localhost:3000 |
| 3 | `main_crypto` + `main_aqsingle` | `run_a_to_b_sept2026.py` (one pair at a time) | `rows_sept_mc_ab/` | local http://localhost:3001 (backend :8001) |
Rows (1 = 2): aeth 1857, abtc 1700, peth 2262, pbtc 1922, fxeth 1819, fxbtc 1714 = 11,274. Pipeline 3: 4532/4076/5418/4822/4615/4044 (dashboard caps 5000/pair → peth truncated at 09-28).

## 3. Comparison (`sept_runners/compare_sept.py`; MC_id uuid excluded)
- **Server script vs `new_main_crypto`: 100.00%** on all 12 columns incl. AQnum/AQGTAtype/DomainName, all 6 pairs (11,274 rows).
- **Server script vs `new_main_crypto`+`new_main_aqsingle`**: 100% on all detection columns (time/crossnum/MR/TpPdLnum/TpPdLtime/action/route/Entry/Exit/AQnum/DomainName);
  `AQGTAtype` differs (1–5% equal) — System B is ref1-lineage label set (known, F-078/F-079).
- **Server script vs `main_crypto`+`main_aqsingle`: NOT a match** — detection-row time match 38% raw. Cause = different time basis + more rows:
  best hour shift vs server: amarkets −1h, poly 0h, fx +2h, giving 88–93% of the server's detection times; `main_crypto` also emits ~1.6x more detections and starts earlier
  (e.g. peth first detection 09-01 02:47 vs server 12:37) — ref1 vs ref2 engine/offset lineage, consistent with the May finding.

## 4. Server writes (all additive)
Backup `/home/admin/dashboard2/data/rows_backup_pre_sept_20261010/` (previous June files); six `{pair}_V5_maincrypto.csv` replaced atomically in
`/home/admin/dashboard2/data/rows/`. Temp fetch files in `/tmp` removed. `crypto_live` untouched (0 restarts, healthy).
**Restore:** `cp -a /home/admin/dashboard2/data/rows_backup_pre_sept_20261010/. /home/admin/dashboard2/data/rows/`

## 5. VM `AQGTAtype` replaced with local B labels (2026-10-25, user-approved server write)
- `AQGTAtype` in the six VM `{pair}_V5_maincrypto.csv` (Pipeline Data page) now = local `new_main_aqsingle` AQGTAtype (sheet-matching action labels, P12–P15; engine type where no label). All 11,274 Sept rows (4–10 Sep, 6 pairs); other columns unchanged (verified row-by-row vs local; only `DomainName` differs — server keeps its own, not requested).
- Built locally from the VM CSVs + `rows_sept_nmc_newaq_full/*` (join on time, lengths asserted equal); uploaded as `.new` then `mv` (atomic); md5 server == local build; API `/api/v1/pipeline/peth` serves the new labels.
- Backup: `/home/admin/dashboard2/data/rows_backup_pre_aqgta_20261025/` · Restore: `cp -a .../rows_backup_pre_aqgta_20261025/. /home/admin/dashboard2/data/rows/`. No server script modified.
- **Correction (same day):** the first replace also carried raw engine GTA types (emptySVA, Fpfa-SVA, cMCEhit, regSVA…, 4,992 rows) that the gsheet does not list. VM `AQGTAtype` is now ONLY the sheet-style action label (local `SingleAction`; blank elsewhere): aeth 175 / abtc 180 / peth 236 / pbtc 193 / fxeth 193 / fxbtc 154 labelled rows. Only that column changed (other columns == previous VM). Backup `rows_backup_pre_aqgta2_20261025/`. VM backend/frontend now show the column (dashboard2 rebuilt; `*.bak_20261025` of pipeline.py + PipelineDataPage.jsx). Engine type stays local as `AQGTAtype_engine`.


## 2026-10-28 - local-vs-server re-verification (read-only)
`compare_vm_sept.py` (HTTP GET `/api/v1/pipeline/<pair>?date_from=2026-09-01&date_to=2026-09-30&limit=5000`): aeth 1849, abtc 1699, peth 2262, pbtc 1922, fxeth 1819, fxbtc 1714 rows; 100% on time, crossnum, MR, TpPdLnum, TpPdLtime, action, route, EntryType, ExitType, AQGTAtype; AQnum 99.95% on PBTC only (row 137, 2026-09-05 00:41, server blank vs local TEST HARDCODE 1.1). Total mismatching cells = 1 of 11,265 x 11. AQGTAtype matches because the VM column was loaded from local `SingleAction` on 2026-10-25 - a load check, not independent evidence. Nothing was written to the server.

## 2026-11-02 - VM `AQGTAtype` reload #3 (user-approved): B P16 post-11:00 gate + P17 FSP range
- Built locally from the VM CSVs (read-only scp, md5 == server) + `rows_sept_nmc_newaq_full_B/*` (B `2016234`, A `4134f28`): ONLY `AQGTAtype` replaced by local `SingleAction`; guards = VM round-trip byte-identical, rows equal (11,274), `time` identical row by row, every other column unchanged.
- Changed cells: aeth 9, abtc 14, peth 19, pbtc 9, fxeth 27, fxbtc 14 (= `FSP | ` token removed + P16 post-11:00 labels dropped, e.g. FXETH trading day 4-5 Sep 5 Sep 11:46-15:25 story).
- Deploy `/tmp/aqgta3_20261102/deploy_aqgta3_20261102.sh`: md5 guard of the current and uploaded files, backup `/home/admin/dashboard2/data/rows_backup_pre_aqgta3_20261102/`, atomic `mv`, md5 verified 6/6. Restore: `cp -a /home/admin/dashboard2/data/rows_backup_pre_aqgta3_20261102/. /home/admin/dashboard2/data/rows/`. No script/container changed or restarted.
- Verify (GET): `compare_vm_sept.py` local vs server 100% on 11 cols x 11,265 rows except the known PBTC 5 Sep 00:41 AQnum test hardcode (1 cell); 0 labels with an `FSP` token; FXETH 5 Sep has no label after 11:00. Sheet vs server for trading days 4-5 / 5-6 Sep = sheet vs local (4-5: 59 same minute + 3 other minute + 2 missing cMCE-beside-marker; 5-6: 44 + ABTC cMCE 05:28 vs 05:57).
- Note: `dashboard2-backend` reported `Up 4 days (unhealthy)` before/after (no restart by this load; API answered every GET).

## 2026-11-02 VM AQGTAtype reload #4 - test hardcode removed (user: "pastikan bukan hc")
- Hardcode scan: B package `new_main_aqsingle/aq/` has none (only docstring examples). Repo A runner `pipeline/sept_runners/gen_full_columns_csv.py` had the 2026-10-23 TEST HARDCODE `HARDCODE_AQ = {('pbtc', '2026-09-05 00:41:00'): '1.1'}`, fed into B as AQnum -> extra `preAQ` on PBTC 5 Sep 00:41 (trading day 4-5 Sep), copied to the VM by reload #3. Removed together with column `AQnum_hardcoded`.
- Fresh A->B replay (6 pairs, 0 B errors, B @2016234): vs the previous output only PBTC changed - 6 cells at 5 Sep 00:41 (`SingleAction`/`AQGTAtype` `preAQ | general-preMCE` -> `general-preMCE`, AQnum 1.1 -> blank) + 25 internal `B_AQcnt.PreTotal` cells 5 Sep 10:23-12:55 (1.1 -> 0.0). Other 5 pairs: 0 diff cells. Raw A rows untouched.
- VM: only `pbtc_V5_maincrypto.csv` replaced (md5 69ecbefc... -> cc219456...; 1 AQGTAtype cell), backup `/home/admin/dashboard2/data/rows_backup_pre_aqgta4_20261102/`. `compare_vm_sept.py`: 11,265 rows x 11 cols, **0 mismatching cells** (no exception any more).

## 2026-11-02 VM AQGTAtype reload #5 - B P18 (no VA2 label on an already-eGVA chart)
- B P18 (see Progress 04): 7 labels change in the Sept replay (AETH/FXETH 22 Sep 03:09, ABTC/FXBTC 27 Sep 02:19, PETH 16 Sep 04:49, PBTC 27 Sep 02:07, FXETH 8 Sep 02:56); 0 other column diffs; sheet recall 261/275 unchanged.
- VM: 6 files, AQGTAtype only (7 cells); backup `/home/admin/dashboard2/data/rows_backup_pre_aqgta5_20261102/`; `compare_vm_sept.py` 11,265 rows x 11 cols, 0 mismatching cells.

## 2026-11-02 VM AQGTAtype reload #6 - B P18 rules 2+3 (script over sheet, user decision)
- 132 AQGTAtype cells over 6 files (121 `InV FrA..`, 11 EZreg-0 landings removed); backup `/home/admin/dashboard2/data/rows_backup_pre_aqgta6_20261102/`; `compare_vm_sept.py` 11,265 x 11, 0 mismatching cells.

## 2026-11-03 VM AQGTAtype reload #7 - B without the InV prefix (Inversion is Set-Story logic, user decision)
- B `1de0179`: P18 rule 3 withdrawn (FrA after a Personal-off AQH keep the plain label); A output regenerated `1383ec2` (124 labels = pure prefix removal, 0 other column diffs).
- VM: 6 files, AQGTAtype only (124 cells); backup `/home/admin/dashboard2/data/rows_backup_pre_aqgta7_20261103/`; `compare_vm_sept.py` 11,265 x 11, 0 mismatching cells; 0 `InV` in the VM Single Story.

## 2026-11-14 VM AQGTAtype reload #9 - B P20 eGVA lock (APPLIED by the user; the session's auto-mode classifier refused the remote apply)
- Found by the user: VM Pipeline Data FXBTC 8-9 Sep (9 Sep 00:31, AQ 19.444) still showed `preAQ` after the 23:58 `preAQ turn eGVA
  trigger`; local B (d23f0a9, A eb7841b) has it in `SingleActionLocked`. The VM CSVs were from reload #8 (2026-11-08, before P20).
- Built from the VM CSVs (read-only scp, md5 == server) + `rows_sept_nmc_newaq_full_B/*`: ONLY `AQGTAtype` replaced by local
  `SingleAction`; guards = VM round-trip byte-identical, rows and `time` identical, every other column unchanged. 64 cells: aeth 11,
  abtc 15, peth 11, pbtc 1, fxeth 11, fxbtc 15 (all P20 drops: preAQ, Blue vGVA xPip and the FrA / landing / regSVA route of a locked
  xPip, e.g. ABTC/FXBTC 9 Sep 00:31-03:01, AETH/FXETH 21 Sep 00:23-03:20); AQnum 0 diffs.
- Deploy `/tmp/aqgta9_20261114/deploy_aqgta9_20261114.sh` (md5 guards of current + uploaded files, backup
  `/home/admin/dashboard2/data/rows_backup_pre_aqgta9_20261114/`, atomic `mv`, md5 verify). Dry run on the VM: guards ok.
  Apply: `ssh oasusserver 'bash /tmp/aqgta9_20261114/deploy_aqgta9_20261114.sh apply'`. Restore:
  `cp -a /home/admin/dashboard2/data/rows_backup_pre_aqgta9_20261114/. /home/admin/dashboard2/data/rows/`.
- Applied by the user (guards ok, backup made, md5 verified 6/6). Verify (GET): `compare_vm_sept.py` 11,265 rows x 11 cols,
  0 mismatching cells; FXBTC / ABTC 9 Sep 00:31 (AQ 19.444 / 19.4) and 01:53 `AQGTAtype` empty, 8 Sep 23:58 `preAQ turn eGVA trigger`.

## 2026-11-14 VM AQGTAtype reload #10 - B P21 nonPersonal-1.SP AQH (APPLIED)
- Built from the VM CSVs (read-only scp, md5 == the reload #9 result) + local B (P21): ONLY `AQGTAtype` replaced, guards as #9. 56 cells:
  aeth 16, abtc 11, pbtc 3, fxeth 15, fxbtc 11, peth 0. Deploy `/tmp/aqgta10_20261114/deploy_aqgta10_20261114.sh` (md5 guards, backup
  `/home/admin/dashboard2/data/rows_backup_pre_aqgta10_20261114/`, atomic `mv`, md5 verified 6/6). Verify (GET): `compare_vm_sept.py`
  11,265 rows x 11 cols, 0 mismatching cells; FXBTC / ABTC 10 Sep 08:24 `nonPersonal-1.SP AQH xPip | FrA1-cMR AO`. Restore:
  `cp -a /home/admin/dashboard2/data/rows_backup_pre_aqgta10_20261114/. /home/admin/dashboard2/data/rows/`.

## 2026-11-16 VM AQnum reload #11 - abtc 10 Sep 08:24 AQ 1.4 -> 1.1 (user single-story HC; APPLIED by the user, the auto-mode classifier refused the apply)
- Built from the VM CSVs (= reload #10 result) + local B (A runner with the new `single_story_hardcodes.csv` row): 1 cell (abtc AQnum),
  every other column unchanged. Deploy `/tmp/aqgta11_20261116/deploy_aqgta11_20261116.sh` (md5 guards, backup
  `/home/admin/dashboard2/data/rows_backup_pre_aqgta11_20261116/`, atomic `mv`). Dry run: guards ok. Apply:
  `ssh oasusserver 'bash /tmp/aqgta11_20261116/deploy_aqgta11_20261116.sh apply'`.
- Applied by the user (guards ok, backup made, md5 verified 6/6). Verify (GET): `compare_vm_sept.py` 11,265 rows x 11 cols, 0 mismatching
  cells; abtc 10 Sep 08:24 AQnum 1.1 `nonPersonal-1.SP AQH xPip | FrA1-cMR AO`. Restore:
  `cp -a /home/admin/dashboard2/data/rows_backup_pre_aqgta11_20261116/. /home/admin/dashboard2/data/rows/`.

## 2026-11-16 VM reload #12 - 7-8 Sep HC3: peth 8 Sep 02:03 back to the natural B row (APPLIED by the user)
- 2 cells (peth 8 Sep 02:03 `AQGTAtype` 'Personal-offPost AQH xPip | #2-postMCE marker' -> '#2-postMCE marker', `AQnum` 5 -> -1.4); the
  single-story HC of HC2 left `single_story_hardcodes.csv`. Deploy `/tmp/aqgta12_20261116/deploy_aqgta12_20261116.sh` (md5 guards, backup
  `/home/admin/dashboard2/data/rows_backup_pre_aqgta12_20261116/`). Dry run: guards ok. Apply:
  `ssh oasusserver 'bash /tmp/aqgta12_20261116/deploy_aqgta12_20261116.sh apply'`.
- Applied by the user (guards ok, backup made, md5 verified 6/6). Verify (GET): `compare_vm_sept.py` 11,265 rows x 11 cols, 0 mismatching
  cells; peth 8 Sep 02:03 AQnum -1.4 `#2-postMCE marker`. Restore:
  `cp -a /home/admin/dashboard2/data/rows_backup_pre_aqgta12_20261116/. /home/admin/dashboard2/data/rows/`.

## 2026-11-16 VM reload #13 - 9-10 Sep HC2 label HC: peth 10 Sep 02:25 '#1-postMCE marker' -> empty (APPLIED on the user's instruction)
- 1 cell (peth 10 Sep 02:25 `AQGTAtype`), from the new single-story label hardcode (sheet M-P row 311 'HC empty', user 'ct=0 = di single tidak
  ada'). Deploy `/tmp/aqgta13_20261116/deploy_aqgta13_20261116.sh` (md5 guards, backup `/home/admin/dashboard2/data/rows_backup_pre_aqgta13_20261116/`).
  Dry run: guards ok. Apply (user): `ssh oasusserver 'bash /tmp/aqgta13_20261116/deploy_aqgta13_20261116.sh apply'`; then verify with
  `compare_vm_sept.py` (expect 0 mismatching cells).
- Applied 2026-11-16 (user typed the apply command; guards ok, backup made, md5 verified 6/6). Verify (GET): `compare_vm_sept.py` 11,265 rows
  x 11 cols, 0 mismatching cells; peth 10 Sep 02:25 both MCEND rows `AQGTAtype` empty (AQ 8.67 row included). Restore:
  `cp -a /home/admin/dashboard2/data/rows_backup_pre_aqgta13_20261116/. /home/admin/dashboard2/data/rows/`.

## 2026-11-21 VM reload #14 - B P22 #k-preMCE marker (APPLIED on the user's go)
- User (dashboard Pipeline Data, PETH 15-16 Sep 21:46: `general-preMCE` next to `preAQ turn eGVA trigger`): a preMCE after a PreZone eGVA
  trigger is `#k-preMCE marker`. B `5f2d49c`, canonical B CSVs A `b4ea9df` (OA-INC-03).
- Built from the VM CSVs (read-only scp, md5 == the reload #13 result) + local B: ONLY `AQGTAtype` = local `SingleAction`; guards as #9
  (VM round-trip byte-identical, rows and `time` identical, other columns unchanged). 87 cells: aeth 17, abtc 12, peth 22, pbtc 8,
  fxeth 18, fxbtc 10 (17 new markers, e.g. PETH 15 Sep 21:46 close row `preAQ turn eGVA trigger | #1-preMCE marker`, 16 Sep 00:48
  `#2-preMCE marker`; other preMCEs of an MC with an open order moved from the MCEND tracker row to its close row).
- Deploy `/tmp/aqgta14_20261121/deploy_aqgta14_20261121.sh` (md5 guards of current + uploaded files, backup
  `/home/admin/dashboard2/data/rows_backup_pre_aqgta14_20261121/`, atomic `mv`, md5 verified 6/6). Dry run: guards ok; apply on the user's go.
- Verify (GET): `compare_vm_sept.py` 11,265 rows x 11 cols, 0 mismatching cells; API peth 15 Sep 21:46 / 16 Sep 00:48 as above. Restore:
  `cp -a /home/admin/dashboard2/data/rows_backup_pre_aqgta14_20261121/. /home/admin/dashboard2/data/rows/`.

## 2026-11-26 VM reload #22 - EZreg range marker in the Single Story label (APPLIED, user "reload VM setelah EZreg label selesai")
- B `9dc536e` (P25/D5) + A runner wiring: one `EZreg` marker per minute of an EZreg range in the label (labelled row ` | EZreg`, unlabelled
  minute `EZreg`), 60 rows in 6 pairs, e.g. pbtc 17 Sep 11:10 `FrA1-cMR AC | EZreg`, 11:13 `FrA2-cMR AO | EZreg`. C output identical (891),
  so no sst migration. Built with `vm_pipeline_reload.py` from the reload #21 VM files; dry run, backup
  `/home/admin/dashboard2/data/rows_backup_pre_aqgta22_20261126/`, md5 verified 6/6 (abtc eaf4147a, aeth c2df1a05, fxbtc 629b27b3, fxeth f9df1522,
  pbtc 565d69bc, peth c1ee08a0). `compare_vm_sept.py`: 11,266 rows x 11 cols, 0 mismatching cells; API shows the markers.
  Restore: `cp -a /home/admin/dashboard2/data/rows_backup_pre_aqgta22_20261126/. /home/admin/dashboard2/data/rows/`.

## 2026-11-25 VM reload #21 - full projection: 7-8 Sep HC6 + B D1-D4 (APPLIED, user "lanjutkan reload VM")
- First FULL reload: each VM file = projection of the canonical B CSV of A `43dc329` onto the 17 VM columns (`AQGTAtype` = `SingleAction`,
  `DomainName` = B display domain, `MC_id` = canonical run id), built by the committed tool `pipeline/sept_runners/vm_pipeline_reload.py`
  (tests `tests/unit/pipeline/test_vm_pipeline_reload.py`). Recipe proof: the projection of A `b9502f8` equals the reload #20 VM files in
  every cell except `MC_id` (old run ids) and `DomainName` (empty on the VM until now).
- Content: HC6 replaces HC5 for 7-8 Sep (aeth 1858 -> 1857 rows, pbtc 1922 -> 1923, fxeth / pbtc 02:55 rows), B D1 (EZreg-0 landing back,
  12 rows), D2 / D3 display ranges (EZreg / regSVA in `DomainName`), D4 (peth 18 Sep 02:17 and pbtc 30 Sep 04:59 blue VA2 AQH + FrA route).
- Deploy `/tmp/aqgta21_20261125/deploy.sh` (md5 guards on the 6 live files and the 6 uploads, dry run first, backup, atomic `mv`, md5
  verified 6/6), backup `/home/admin/dashboard2/data/rows_backup_pre_aqgta21_20261125/`. New md5: abtc 1818946b, aeth ab8aba57, fxbtc 91ca4b0f,
  fxeth 0bfff624, pbtc 6c1c8b8f, peth 7ee53dc4. `compare_vm_sept.py`: 11,266 rows x 11 cols, 0 mismatching cells.
- Open: the running VM API does not serve `DomainName` (response keys lack it although repo dashboard `DISPLAY_COLS` lists it), so the
  EZreg / regSVA ranges are in the files but not on the page until the dashboard backend is updated (server change, needs the user).
  sst (Set Story) not yet migrated for these changes.
  Restore: `cp -a /home/admin/dashboard2/data/rows_backup_pre_aqgta21_20261125/. /home/admin/dashboard2/data/rows/`.

## 2026-11-23 VM reload #20 - 7-8 Sep HC5 peth MC-end row 02:03 -> 05:05 at the Single Story layer (APPLIED, standing instruction "reload VM selalu")
- Built from the VM peth CSV (read-only scp, md5 a3a9ea89... = reload #18 result) + canonical B A `4de9fe6`: ONE cell changed, the `time` of the peth MC-end row (MR MCEND, ExitType BA(c)-MCEND, AQnum -1.4): 2026-09-08 02:03:00 -> 05:05:00; row count 2262, row order unchanged (no peth row between 02:03 and 17:51). Guards: VM round trip (AQGTAtype / AQnum of all 2262 rows = the previous canonical), time aligned, other 5 files untouched (md5 = #19).
  `/tmp/aqgta20_20261123/deploy_aqgta20_20261123.sh`, backup `/home/admin/dashboard2/data/rows_backup_pre_aqgta20_20261123/`, new peth md5 18ac46d30c3b87eb4ef3103bc1cc0601. `compare_vm_sept.py`: 11,266 rows x 11 cols, 0 mismatching cells. sst unchanged (C identical). Restore: `cp -a /home/admin/dashboard2/data/rows_backup_pre_aqgta20_20261123/. /home/admin/dashboard2/data/rows/`.

## 2026-11-22 VM reload #19 - 7-8 Sep HC5 aeth (APPLIED, standing instruction "reload VM selalu")
- Built from the VM aeth CSV (read-only scp, md5 21c8dcf3... = reload #18 result) + canonical B A `763422a`: AQGTAtype and AQnum replaced from the local B (5 existing cells changed) and ONE inserted row (8 Sep 03:05 `RT Blue VA2 normal xPip`, AQ 0.6, copy of the previous VM row with action / route / EntryType / ExitType blank), aeth 1857 -> 1858 rows. Guards: VM round trip (AQGTAtype / AQnum of all 1857 rows = the previous canonical SingleAction / AQnum), `time` aligned, other 5 files untouched (md5 = #18).
  `/tmp/aqgta19_20261122/deploy_aqgta19_20261122.sh`, backup `/home/admin/dashboard2/data/rows_backup_pre_aqgta19_20261122/`, new aeth md5 fab372b641e8af5f959b19ccb371d909. `compare_vm_sept.py`: 11,266 rows x 11 cols, 0 mismatching cells. Restore: `cp -a /home/admin/dashboard2/data/rows_backup_pre_aqgta19_20261122/. /home/admin/dashboard2/data/rows/`.

## 2026-11-22 VM reload #18 - 15-16 Sep HC1 peth personal AQH (APPLIED, standing instruction "reload VM selalu")
- Built from the VM peth CSV (read-only scp, md5 aefe1e99... = reload #17 result) + canonical B A `03aa7ca`: AQGTAtype replaced by local `SingleAction` (6 cells: peth 16 Sep 03:35 `Personal-offPre AQH xPip | FrA1-cMR AO`, 03:44 FrA2 AO / FrA1 AC,
  03:49 FrA2 AC, ...) and AQnum 03:35 -1.6 -> 0.6 (the HC). Guards: VM round trip (AQGTAtype and AQnum of all 2262 rows = the previous local B), rows and `time` identical, other 5 files untouched (md5 = #17).
  `/tmp/aqgta18_20261122/deploy_aqgta18_20261122.sh`, backup `/home/admin/dashboard2/data/rows_backup_pre_aqgta18_20261122/`, new md5 a3a9ea89d92139e1459d682e5e67d484.
  `compare_vm_sept.py`: 11,265 rows x 11 cols, 0 mismatching cells. Restore: `cp -a /home/admin/dashboard2/data/rows_backup_pre_aqgta18_20261122/. /home/admin/dashboard2/data/rows/`.

## 2026-11-21 VM reload #17 - B P24 final, no 17:00 carry (APPLIED; user withdrew the carry of #16)
- Built from the VM CSVs (md5 == the reload #16 result) + canonical B A `309a959`: ONLY `AQGTAtype`, guards as #9. 133 cells (aeth 36, abtc 16,
  peth 19, pbtc 9, fxeth 38, fxbtc 15): the #16 carry labels go back (e.g. AETH / FXETH 17 Sep 06:09 `pink normal xPip turn eGVA trigger`
  again) and the 8 in-day 1.SP labels of P24 final are set. `/tmp/aqgta17_20261121/deploy_aqgta17_20261121.sh`, md5 verified 6/6, backup
  `/home/admin/dashboard2/data/rows_backup_pre_aqgta17_20261121/`. `compare_vm_sept.py`: 11,265 rows x 11 cols, 0 mismatching cells.

## 2026-11-21 VM reload #16 - B P24 1.SP carry, only AQH in 1.SP (APPLIED on the user's instruction "implement now first di VM!")
- Built from the VM CSVs (read-only scp, md5 == the reload #15 result) + the canonical B (A `a2dd3d2`): ONLY `AQGTAtype`, guards as #9.
  139 cells: aeth 39, abtc 16, peth 19, pbtc 8, fxeth 39, fxbtc 18 (e.g. AETH / FXETH 17 Sep 06:09 `pink normal xPip turn eGVA trigger` -> empty).
- Deploy `/tmp/aqgta16_20261121/deploy_aqgta16_20261121.sh`: the first apply stopped after the backup (a `tmp15` temp name left in the
  script; no row file changed, md5 checked); script fixed (accepts the existing backup only when its md5 = reload #15) and re-applied,
  md5 verified 6/6. Backup `/home/admin/dashboard2/data/rows_backup_pre_aqgta16_20261121/`.
- Verify (GET): `compare_vm_sept.py` vs the canonical B: 11,265 rows x 11 cols, 0 mismatching cells. VM = repo A again. Restore:
  `cp -a /home/admin/dashboard2/data/rows_backup_pre_aqgta16_20261121/. /home/admin/dashboard2/data/rows/`.

## 2026-11-21 VM reload #15 - B P23 Personal AQH only in MR1 (APPLIED on the user's instruction "lanjutkan reload")
- User (PETH 15-16 Sep 16 Sep 04:46 MR2END 2.63 `Personal-offPre AQH xPip`): "untuk AQH tidak valid XPIP jika bukan di MR1". B `54f1a36`
  (local commit; pushed together with A once the canonical B CSVs are replaced).
- Built from the VM CSVs (read-only scp, md5 == the reload #14 result) + the B P23 replay (repo A runner, scratch folder; the canonical
  `rows_sept_nmc_newaq_full_B` is replaced after the running Wave 2 workflow): ONLY `AQGTAtype`, guards as #9. 58 cells: aeth 7, abtc 3,
  peth 10, pbtc 28, fxeth 7, fxbtc 3 (the 13 non-MR1 personal AQHs and their FrA / landing / regSVA labels; pbtc 27 Sep 15:00 via P16).
- Deploy `/tmp/aqgta15_20261121/deploy_aqgta15_20261121.sh` (md5 guards, backup `/home/admin/dashboard2/data/rows_backup_pre_aqgta15_20261121/`,
  atomic `mv`, md5 verified 6/6). Dry run: guards ok; applied.
- Verify (GET): `compare_vm_sept.py` against the P23 replay: 11,265 rows x 11 cols, 0 mismatching cells; PETH 16 Sep 04:46 / 04:48-05:08
  `AQGTAtype` empty. Until the canonical B CSVs are replaced the VM is AHEAD of repo A. Restore:
  `cp -a /home/admin/dashboard2/data/rows_backup_pre_aqgta15_20261121/. /home/admin/dashboard2/data/rows/`.

### Reload #23 (2026-11-26, tag `aqgta23_20261126`)
B personal-origin fix (user 2026-11-26): a Personal AQH SIM/after the chart's Set-eGVA cMCE is `offPost`. Changed cells: fxeth and aeth
21-22 Sep (22 Sep 08:58) `AQGTAtype` `Personal-offPre AQH xPip | FrA1-cMR AO` -> `Personal-offPost AQH xPip | FrA1-cMR AO`; the other
4 pairs md5-identical. Applied by the user after guards + dry-run; md5 verified. Restore:
`cp -a /home/admin/dashboard2/data/rows_backup_pre_aqgta23_20261126/. /home/admin/dashboard2/data/rows/`

### Reload #24 (2026-11-27, tag `aqgta24_20261127`)
B label rules of 2026-11-27 (user): `Blue VA1 turn eGVA trigger` (peth 24 Sep 02:07), `cMCE` on a later MC end that closes its regSVA
(peth 24 Sep 14:41), a pink normal xPip off MR1/MR1+0 |0.1p<=AQH<9.3p| is no AQH and opens no FrA route (12 rows, e.g. fxbtc / abtc 25 Sep
03:46), a FrA route ending on the MC end lands as `cMCE-Landing | regSVA {EZreg range}` (aeth 1 Sep 01:29). All 6 pairs changed; applied
after guards + dry-run with the user's go; the 6 live md5 equal the build. Restore:
`cp -a /home/admin/dashboard2/data/rows_backup_pre_aqgta24_20261127/. /home/admin/dashboard2/data/rows/`

### Reload #25 (2026-11-30, NO-OP: no file written, VM already identical)
After the B `DayResetTracker` fix (B `af93c9a`, canonical B abtc / fxbtc regenerated in A `834dbd2`; 94 `B_*` state rows, `SingleAction` 0 changed) the
user asked ("go reload Pipeline Data di VM") for a reload with detection, AQnum, action close / open, MR num, TpPdLnum and TpPdLtime unchanged.
Read-only check: the 6 live VM files copied with `scp`, the projection rebuilt with `pipeline/sept_runners/vm_pipeline_reload.py` from the new
canonical B. Result: the projection is byte-identical to the live files, 0 differing cells in all 17 VM columns (`time, crossnum, MR, TpPdLnum,
TpPdLtime, MC_id, action, route, EntryType, ExitType, AQnum, AQGTAtype, DomainName, cross, open, close, formula`), so the requested columns are
unchanged by construction: the fix touches only `B_*` state columns and `cCycle`, which the VM files do not carry. Live md5 (unchanged since #24):
abtc 22000db8, aeth 7e806d62, fxbtc 3deebbbd, fxeth 3d31730d, pbtc 888a2914, peth 48450c7c; rows 1700 / 1857 / 1714 / 1819 / 1923 / 2262.
No backup, no `deploy.sh`, no VM write, no sst migration (C output byte-identical, next migration 080).

### Reload #26 (2026-12-01/02, tag `aqgta26_20261201`)
Built with `pipeline/sept_runners/vm_pipeline_reload.py` from the new canonical B (B `cdb5945` D-7 / D-8, A `7d44705`). Dry-run guards ok; applied by the user's go; md5 verified 6/6.
Changed rows: abtc 2, aeth 43, fxbtc 35, fxeth 17, pbtc 27, peth 73 (197 rows). Only `AQGTAtype` and `DomainName` change; detection, AQnum, action, MR, TpPdLnum and TpPdLtime are unchanged; row counts unchanged (abtc 1700, aeth 1857, fxbtc 1714, fxeth 1819, pbtc 1923, peth 2262).
New md5 prefixes: abtc 2447bfd1, aeth 1d2a6da8, fxbtc 0f658908, fxeth 9a78c2fa, pbtc a809034c, peth 45adda88.
VM backup `/home/admin/dashboard2/data/rows_backup_pre_aqgta26_20261201/`; restore: `cp -a /home/admin/dashboard2/data/rows_backup_pre_aqgta26_20261201/. /home/admin/dashboard2/data/rows/`.
The same day `sst` migrations 083 + 084 were applied (`Progress/13`).

### Reload #27 (2026-12-04, tag `aqgta27_20261204`)
Built with `pipeline/sept_runners/vm_pipeline_reload.py` from the new canonical B (B `a1667b6` P27 / P28 = D-10 / D-11, A `930bd4b` OA-INC-12) against a read-only copy of the 6 live VM files; the live md5 equalled the reload #26 values. Dry-run guards ok; applied under the user's "Go, reload VM (Rek.)" of 2026-12-04; md5 verified 6/6, and still the same on a later recheck.
Changed rows vs live: abtc 2, aeth 16, fxbtc 0, fxeth 19, pbtc 25, peth 33 (95 rows). Only `AQGTAtype` (35) and `DomainName` (67) change; row counts unchanged (abtc 1700, aeth 1857, fxbtc 1714, fxeth 1819, pbtc 1923, peth 2262). Examples (ET): aeth / fxeth / peth 19-20 Sep, 20 Sep 02:58 and pbtc 20-21 Sep, 21 Sep 09:02 and peth 26-27 Sep, 27 Sep 06:01 `nonPersonal-1.SP AQH xPip` -> `invalid-nonPersonal-1.SP AQH xPip` (the cell read `... (after vGVA)` until B D-18, 2026-12-06) with the FrA / landing followers emptied (D-10); abtc 28-29 Sep, 29 Sep 09:50 / 13:30 `#1-postMCE marker` / `#2-postMCE marker` -> `cMCE` / `1.SP cMCE` (D-11).
New md5 prefixes: abtc 0abf3418, aeth c984217a, fxbtc 0f658908 (unchanged), fxeth f66e4da4, pbtc cbb7711f, peth edef9ff3.
VM backup `/home/admin/dashboard2/data/rows_backup_pre_aqgta27_20261204/`; restore: `cp -a /home/admin/dashboard2/data/rows_backup_pre_aqgta27_20261204/. /home/admin/dashboard2/data/rows/`.
The pipeline API check (`compare_vm_sept.py`) could not run: port 3000 is now the HTTPS v2 edge and the pipeline endpoint answers 401 without a login. Verification was by md5 only, the same method as #26. Open: the script's `BASE` is stale (the old `:3000` HTTP address).
The same day `sst` migrations 086 + 087 were applied (`Progress/13`).

### Reload #28 (2026-12-04, tag `aqgta28_20261204`)
Built with `pipeline/sept_runners/vm_pipeline_reload.py` from the new canonical B (B `d6a1975` P29 = D-13, A `23cb5ae` OA-INC-13) from the live files; the live md5 equalled the reload #27 values. Dry-run guards ok; applied under the user's standing rule "always carry an output-changing fix to the VM"; md5 verified 6/6.
Changed rows vs live: abtc 13 (AQGTAtype 7, DomainName 12), aeth 14 (AQGTAtype 9, DomainName 13); fxbtc, fxeth, pbtc, peth unchanged; row counts unchanged. Examples (ET): abtc 28-29 Sep, 29 Sep 04:02 `FrA2-cMR AC` -> `FrA2-cMR AC | cMRE-Landing | regSVA` with the 04:08-06:51 FrA / landing rows emptied; aeth 27-28 Sep, 28 Sep 06:53 `FrA4-cMR AC` -> `FrA4-cMR AC | cMRE-Landing | regSVA` with the 07:03-08:17 rows emptied (D-13).
New md5 prefixes: abtc dc2bc7d8, aeth 53afec7b, fxbtc 0f658908, fxeth f66e4da4, pbtc cbb7711f, peth edef9ff3.
VM backup `/home/admin/dashboard2/data/rows_backup_pre_aqgta28_20261204/`; restore: `cp -a /home/admin/dashboard2/data/rows_backup_pre_aqgta28_20261204/. /home/admin/dashboard2/data/rows/`.
No `sst` migration: C is unchanged (window C 876 = VM 876, 0 differences by a read-only COPY check; Max CAP verify 0 differences). `sst` stays 1146, next migration 088. VM health: `/api/health` 200, containers healthy.
