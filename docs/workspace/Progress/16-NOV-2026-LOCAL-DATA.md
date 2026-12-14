# 16 — November 2026 local data archive (HLOC + spread), A / B / C rows, `candles_m1` and `sst` 104 PREPARED (not applied)
> **Status 2026-12-12: ALL APPLIED on the VM (candles_m1 +250177, rows append `aqgta_nov2026_append_20261212`, sst 104 1883 -> 2682); details `DEPLOYMENT-PLAN.md` top entry.**
> Part of the `docs/Progress/` set (see `00-INDEX.md`). Run 2026-12-11. Status: DATA + A + B DONE locally and committed in repo A; C only to a local
> `out/` folder; `candles_m1` load, the Pipeline Data rows append and `sst` migration 104 are **PREPARED, NOT APPLIED** (every VM write needs the
> operator's fresh go, R16). No VM write was made in this work (read-only ssh only: SELECT, `COPY ... TO STDOUT`, `ls`, `md5sum`, `scp` FROM).

## 1. What was decided (operator, 2026-12-11, verbatim answers)
- Window: **'TD 11-02 (Rekomendasi)'** = true UTC 2026-11-01 22:00 .. 2026-11-30 21:59 (Sun 1 Nov 17:00 EST .. Mon 30 Nov 16:59 EST, TD 11-02 .. TD 11-30,
  29 x 1440 = 41,760 minutes per chart), ET = America/New_York with real DST = **EST UTC-5** for the whole window (trading-day boundary 17:00 ET = 22:00 UTC;
  in Oct it was 21:00 UTC). The 25 h TD 11-01 (2026-10-31 21:00 .. 2026-11-01 21:59 UTC, 1500 minutes, repeated 01:00 ET hour) is in no archive.
- TD 11-01 handling: **'Cold start + pill (Rekomendasi)'**: the Nov A run starts cold at 2026-11-01 17:00 ET, the missing trading day is shown on the web as a pill (web repo, not part of this work).
- Scope: **'Plus rows dan sst ke VM'**, then "yes go lanjut execute for me sampai load ke VM!". This work covers everything up to the VM boundary (prepare + local proof);
  each VM write (candles load, rows append, `sst` 104) is its own fresh go.
- Evidence for the clock rule (discovery, read-only 2026-12-11): the live engine writes the New York wall clock (`docker logs crypto_live` xlabels `-05:00` in Nov), the live
  `*_result` base tables are New York DST-aware, amarkets bars are UTC+2 from 2026-10-25 04:00 label on, `candles_m1` ts is true UTC.

## 2. Where everything is
| What | Where |
|---|---|
| Data archive (raw npy + csv + manifests + `GAPS.csv` + `PER_TRADING_DAY.csv` + 3 READMEs) | `new_main_crypto/data_source/nov_2026/` (README: quality, label bases, gaps, spread regimes) |
| Raw fetch (12 npy + `SHA256SUMS`, verified; not in git) | operator archive folder `data_archive/nov_2026_fetch_raw/` (+ the fetch scripts); session copy in the scratchpad |
| A rows / A+B rows | `data_source/rows_nov_nmc_A_raw/`, `data_source/rows_nov_nmc_newaq_full_B/` (abtc 1475, aeth 1793, fxbtc 1551, fxeth 1681, pbtc 1964, peth 2035 = 10,499) |
| C output (not committed) | `new_main_aqset_story/out/nov_2026/set_story_nov2026_no_hardcodes.csv` (799 rows, sha256 `58cf9291...d99a`) |
| `candles_m1` COPY file + report (gitignored) | `new_main_dashboard/backend/migrations/out/candles_m1_nov2026.csv` (250,177 rows, sha256 `47c30bbd8f2b4bc468da5fddea635b25ad5db441a2e7428c49cd7c054d206b23`) + `.report.txt` |
| `candles_m1` guarded dry-run / apply script (outside every repo) | operator folder `SERVER_OASUS/oasus_dev/autopilot_nov/candles_nov.sh` (`dry-run` / `apply`, state in its `state/`) |
| `sst` migration 104 | `new_main_dashboard/backend/migrations/104_load_sst_nov2026_from_c.sql` (+ `.rollback.sql`, `.preview.csv`, gitignored `.dryrun.sql`); backup `data_source/sst_server_backups/sst_before_104_20261211.csv` |
| Pipeline code | `pipeline/month_data/` (windows with the piecewise ET rule, slice, export, manifest, 13 gates), A runners `--month nov`, rows append `vm_pipeline_reload.py --append-month`, D `load_candles_m1.py --month nov` |

## 3. Reload at any time (no internet, no broker)
```bash
# repo A root, python3.10 with numpy 1.x (slice_month only; the others run on any 3.10)
python3.10 -m pipeline.month_data.validate_month --month nov --raw-dir <raw fetch folder>     # exit 2 = PASS with the documented degradation (4 weekend chart-days)
python3.10 pipeline/sept_runners/gen_nmc_sept_csv.py --emit <pair> --month nov                # then copy to data_source/rows_nov_nmc_A_raw; gate: gate_a_rows.py --month nov
python3.10 pipeline/sept_runners/gen_full_columns_csv.py --src data_source/rows_nov_nmc_A_raw \
    --out data_source/rows_nov_nmc_newaq_full_B --no-single-story-hardcodes
# repo C
python -m aqset_story --b-dir ../new_main_crypto/data_source/rows_nov_nmc_newaq_full_B --no-hardcodes \
    --out out/nov_2026/set_story_nov2026_no_hardcodes.csv --from "2026-11-01 17:00" --to "2026-11-30 16:59"
# repo D (writes only out/, never connects to a database)
python3.10 backend/migrations/load_candles_m1.py --month nov [--report-only]
```
`--no-single-story-hardcodes` / `--no-hardcodes` are mandatory for Nov (all hardcodes are Sept, one Oct item). Session interpreter: uv Python 3.10 venv with numpy 1.26.4.

## 4. Validation of the archive (gates G1-G13, 2026-12-11, exit 2 = PASS with documented degradation)
| Gate | Result |
|---|---|
| G1 npy format / canonical stubs | PASS |
| G2 window (0 bars outside; first 2026-11-01 22:00 UTC = 17:00 ET, last 2026-11-30 21:59 UTC = 16:59 ET; none inside TD 11-01) | PASS |
| G3 ascending, no duplicate, whole minutes | PASS |
| G4 bars per chart-day vs expected and vs the nov live-log proxy | FLAG: 174 chart-days = 170 ok + 4 explained + 0 unexplained (see below) |
| G5 gaps add up, causes | PASS: 358 gaps, all 1-4 minutes (`isolated_minute_gap`); missing aeth 104, abtc 5, fxeth 86, fxbtc 188, peth 0, pbtc 0; Polygon holds all 383 missing minutes |
| G6 OHLC sanity, moves > 5 % | PASS (0 violations, 0 moves) |
| G7 spread: fx zero-spread share | PASS: fxeth 0.00 %, fxbtc 0.00 %, aeth 0.00 %, abtc 100 % (normal at that broker); **no relapse into the Oct fx server-history state** |
| G8 lag scan between brokers | PASS: best lag 0 for all four pairs, whole month and late period (amarkets UTC+2 rule holds; median close diff aeth 0.029 %, abtc 0.129 %, fxeth 0.082 %, fxbtc 0.030 %) |
| G9 overlap probe, raw fetch vs the Oct archive (about 2 days, 2696-2809 common minutes per chart) | PASS: 0 field differences on all six charts |
| G10 CSV parse-back == npy | PASS (Sept export oracle 6/6 byte-identical) |
| G11 D loader dry run | SKIP in the validator (message predates the loader); the loader itself ran: 250,177 rows, 0 refused, 0 overlap, 0 TD 11-01 rows |
| G12 manifest sha256 + md5 | PASS 18/18 |
| G13 READMEs | PASS |
Weekend bars: fxeth / fxbtc have bars on every weekend trading day (1347-1440 each). fxbtc spread regimes (UTC): 5010 up to 2026-11-04 15:45, constant 6500 from 2026-11-04 15:46 to 2026-11-23 07:03 (short 200 stretches around 11:02 UTC on the Saturdays), 200 from 2026-11-23 07:04.
**The one thing this work had to decide itself**: G4 first FAILed on 4 chart-days that were not in the pre-fetch plan: aeth TD 11-07 (1350 / 1440), fxeth TD 11-07 (1364), fxbtc TD 11-07 (1352) and TD 11-08 (1347), all scattered 1-4 minute holes on a weekend trading day. Evidence: 75 of fxeth's 76 missing minutes on TD 11-07 are also missing in aeth (two independent brokers), peth / pbtc / abtc complete, Polygon holds every minute, the bar before an aeth gap has median tick volume 3 (day median 9): thin quoting, no tick, no bar. Cause not proven (hypothesis: thin weekend liquidity at the price source). They were put on `MonthSpec.known_short_days` (reason text in `windows.py`, tests first: `tests/unit/pipeline/month_data/test_nov_month.py`) so the gate calls them *explained*; nothing was filled. The operator can veto this classification; the data are unchanged either way.

**MC-level effect of the weekend gaps (review DQ-2, scratch what-if 2026-12-12, nothing committed, canonical rows unchanged)**: aeth prints no row from 11-05 18:44 to 11-09 00:08 ET (77.4 h, the longest silence of Oct and Nov; fxeth 11-07 08:44 -> 11-09 00:08, both resume at the same minute) and aeth / fxeth print 0 MCs on TD 11-08 while peth prints 6. Tested whether the missing minutes cause this: aeth and fxeth replayed (`gen_nmc_sept_csv.py` engine, same npy) with EVERY missing minute filled, two ways (flat = previous close; proxy = previous close times the peth minute return). The baseline replay equals the committed A rows (ignoring the random MC_id). Results: aeth proxy fill keeps the 77 h silence exactly (11-05 18:44 -> 11-09 00:08); fxeth with either fill still resumes at 11-09 00:08; aeth flat fill ends the silence at 11-07 08:10 but flat bars are artificial. So the TD 11-08 zero-MC silence is NOT caused by the gaps. Separate finding, honest: the engine output IS sensitive to missing minutes in general: filling changes the rows from the first gap on (aeth 11-03 / 11-04, fxeth 11-04 18:18; aeth 1793 -> 1773 (proxy) / 1815 (flat) rows, fxeth 1681 -> 1636 rows). That is the same behaviour as every earlier month (gaps stay gaps; the Oct decision rejected proxy fill as canonical), so the canonical rows stay on the real bars. Oct also has single-TD MC divergences between broker and Polygon charts (e.g. 10-18 peth 4 vs aeth 0).

## 5. A / B / C results
- **A** (`gen_nmc_sept_csv.py --month nov`, cold start 2026-11-01 17:00 ET): first printed rows (ET): fxbtc 11-02 00:05 (lone `MCEND` of a cut cold-start MC), peth 02:11, abtc 02:40, pbtc 03:15, aeth / fxeth 05:57; last row of every pair 11-30 16:59. `gate_a_rows.py --month nov` 6/6 identical (and `--month oct` still 6/6 identical). Checks: times non-decreasing (several rows per minute, as Sept / Oct), 0 duplicate rows, no row before 2026-11-01 17:00 ET, every row's `close` equals the bar close at (row time + 5 h) in 10,499 / 10,499 rows (at + 4 h in 7): ET is EST.
- **B** (`--no-single-story-hardcodes`): 101 columns, 0 B errors, two replays byte-identical; zone check: all 80 pre-MCE labels at hours 17-00, all 86 post-MCE labels at 01-16, 0 violations.
- **C** (`--no-hardcodes`, C HEAD `4d4cd99`): **799 rows** (rows per TD: 11-02 19, 11-03 33, 11-04 18, 11-05 38, 11-06 4, 11-07 13, 11-08 24, 11-09 14, 11-10 14, 11-11 42, 11-12 29, 11-13 33, 11-14 15, 11-15 23, 11-16 21, 11-17 34, 11-18 40, 11-19 23, 11-20 21, 11-21 49, 11-22 36, 11-23 31, 11-24 40, 11-25 25, 11-26 24, 11-27 20, 11-28 48, 11-29 13, 11-30 55); per chart poly-eth 166, amarket-eth 166, fx-btc 138, fx-eth 125, poly-btc 111, amarket-btc 93; **32 rows with Max CAP** (11-02 1, 11-03 4, 11-05 1, 11-08 2, 11-11 5, 11-14 2, 11-17 1, 11-18 3, 11-19 2, 11-22 1, 11-24 4, 11-28 5, 11-30 1).
- **New pattern in C, rule-derived, acknowledge before 104 (review DQ-1)**: fx-btc 2026-11-12 10:08 prints TWO `FSP` / `Action Open` rows in one minute (`#isoeGVA` with `fail interrupt - {FSP.3-4}`, then status `None`). Trace: `Inversion-nP-1SP` AQH at 10:07 makes fx-btc the iSP; its FSP opens 10:08; in that same minute amarket-btc prints `1SP cMCE #Set=4` (a non-eGVA chart's 1.SP cMCE), which is exactly the AMB-118 / FSP-19 `{FSP.3-4}` trigger (`inversion.py::_fsp_3_4_on_isp_fsp`; `thresholds_fsp.py` AMB-118). FSP-01 opens a phase and the interrupts run in the same minute, so a hit in the opening minute is by construction. It is NOT the stale row that AMB-160 removed (that one was an iSP kept alive after its cMCE; here the iSP is 1 minute old and its own cMCE at 10:35 prints `#dePrio #iSP`). The `FSP.3-4` grammar itself has precedent (sheet G4-11, 7-8 Sep fxeth 02:03; Nov 11-25 poly-eth and 11-30 fx-btc print it in a later minute than the FSP AO), the same-minute pair has none (Sept 897 / Oct 720 rows: 0 duplicate (time, pair, story_action) keys; this is the only one in Nov). Cosmetic: the interrupt row precedes the AO row in emission order. Tooling caveat: `gen_sst_glossary_update.py` keys on (timestamp, pair, story_action) and would ABORT on a future glossary update of the Nov block; `audit_sst_standard.py` does not flag it (0 deviations is correct, the tokens are standard). No sheet decision exists for same-minute merging; the operator may ask for a merged row or a swapped order (C change, then regenerate C, preview, 104 and rollback; before the apply this is free, after it `104.rollback.sql` removes the window).
- Token audit: D `audit_sst_standard.py` (`C_DAYS` extended to 2026-11-29, test first) on the post state of the scratch PostgreSQL: C days 2412 rows and the 799 Nov rows alone = **0 deviations**, exit 0 (Set# rule ok, 4 documented Sept HC rows); whole table 179 = the legacy May 2025 deviations, unchanged. Nov is a cold-start, no-hardcode, not sheet-validated month, like Oct.

## 6. `candles_m1` Nov (APPLIED 2026-12-12: 512961 -> 763138, see DEPLOYMENT-PLAN top entry; rows append + sst 104 applied the same night)
- Loader report: 250,177 rows = peth 41760, pbtc 41760, fxeth 41674, fxbtc 41572, aeth 41656, abtc 41755 (= rows to insert per chart); missing minutes 383; spread rows 166,657; 0 cells rounded; Sept / Oct COPY files unchanged (sha `520750c7...` / `02ba11e3aa177f21...`); two runs give the same Nov sha.
- Seam report: first Nov minute of every chart 2026-11-01 22:00 UTC, last Oct minute 2026-10-31 20:59 UTC, hole **1500 minutes = TD 11-01** on all six, **0 overlap rows, 0 rows inside TD 11-01** (so, unlike Oct, there is no overlap difference to expect).
- Read-only precheck on the VM (2026-12-11): `candles_m1` **512,961** rows, max ts per chart 2026-10-31 20:59 UTC (abtc 87744, aeth 87752, fxbtc 81067, fxeth 81078, pbtc 87660, peth 87660), `sst` 1883 rows.
- Guarded script `candles_nov.sh` (same design as the Oct `apply_candles_oct.sh`): guards COPY sha, count 512961, every chart's max ts, staged 250177, to-insert 250177 (= no overlap), no staged row outside the window, `dry-run` = BEGIN..ROLLBACK (writes `state/dry_run.done`), `apply` needs it, `INSERT ... ON CONFLICT (chart, ts) DO NOTHING`, after-count **763,138** and per chart abtc 129499, aeth 129408, fxbtc 122639, fxeth 122752, pbtc 129420, peth 129420. Tested against a scratch PostgreSQL 14 built to the VM's 512,961 rows (Sept + Oct COPY files): dry-run clean (table unchanged), apply `INSERT 0 250177`, second apply refused. NOT run against the VM.

## 7. `sst` migration 104 (PREPARED, NOT APPLIED)
- Fresh read-only COPY of `sst` 2026-12-11: 1883 rows, md5 `36eb4bd9903b8d78683792672767f674` = byte-identical to the dump after 103 -> `sst_before_104_20261211.csv`.
- `gen_sst_from_c.py delta`, window 2026-11-01 17:00 .. 2026-11-30 17:00 over an empty VM window: 671 (pair, minute) groups, **0 rows out / 799 in, `sst` 1883 -> 2682, `max_cap` rows 67 -> 99**. `.sql` md5 `2e0086f2f51cf793573fd41c1cbee853`, `.rollback.sql` `9d909a90d7a9a58d8c306cb22e568c88`.
- Scratch PostgreSQL 14: restore byte-identical; dry-run clean (window 799 / total 2682, table unchanged after the ROLLBACK); apply; `compare --max-cap` Nov 799 / 799 = **0 differences**; the 1883 old rows byte-identical (Sept 881, Oct 732, May 2025 270 unchanged), 799 ids added; re-apply aborts on the row-count guard; rollback restores the backup byte for byte; audit 0 deviations (section 5). Note: a ROLLBACK dry-run still consumes sequence values, so the real new ids start above 42788.

## 8. Rows append (PREPARED, NOT APPLIED; code from section 17 of `15-OCT-2026-LOCAL-DATA.md`)
Smoke on a fresh read-only copy of the 6 live files (2026-12-11, `scp` FROM, md5 equal to the earlier copy; package only in the scratchpad, never uploaded) with the REAL Nov folder: every guard passes. Live md5 (guards) -> new md5, rows:
abtc `c69d22d1ad1a661ef095919cc17fd86c` -> `781ec1d9d5cbab7f05a651793240d8d4` (3241 -> 4716, +1475); aeth `a1c9190b8f701900dca3b3b5368de8d9` -> `34b9db7e28115ecb69a2796a90062115` (3679 -> 5472, +1793);
fxbtc `c57d0c0387ed720b188bb1422ae987f6` -> `bc62fbc550b4622c5db2e7474b689308` (2942 -> 4493, +1551); fxeth `fb90aa9b67c326a1db2f0b049a824011` -> `c3e53a4ebb3e49c769cd6961e6107ae7` (3329 -> 5010, +1681);
pbtc `4aa4e4d5dfa7fce37419c3ec962b7b5b` -> `9ec9c275526dca3a1dd726e2c1ba0762` (3488 -> 5452, +1964); peth `0002556467463dd0337f9793ad995a86` -> `e645623790d4fe2323a8b15927808951` (4197 -> 6232, +2035).
The live file is a byte prefix of each new file; first new row per chart as in section 5, last live row 2026-10-31 16:59. The real package must be rebuilt from a NEW copy of the live files on the day of the apply (the md5 guard refuses otherwise); tag suggestion `aqgta_nov2026_append_<date>`.

## 9. Runbook order and guards (each step needs its own fresh go, R16; full text in `DEPLOYMENT-PLAN.md` top entry)
1. `candles_m1` Nov: `candles_nov.sh dry-run`, go, `candles_nov.sh apply` (guards in section 6; 2026-12-12: state per target and target-bound `*.done`, per-chart counts checked before the COMMIT, 'already applied' only when the live count is 763138).
2. Pipeline Data rows append: `vm_pipeline_reload.py --vm-dir <fresh copy> --out <dir> --tag <tag> --append-month data_source/rows_nov_nmc_newaq_full_B`, upload, `deploy.sh --dry-run`, `deploy.sh` (guards: 6 live md5 as in section 8, `head -c` of each upload = live md5). Before any upload the rebuilt package must match the six new md5 and the MANIFEST appended-row counts of the `DEPLOYMENT-PLAN.md` top entry (`md5 -r *_V5_maincrypto.csv` in the out dir); any difference = stop. Rollback `cp -a <backup>/. <rows dir>/`.
3. `sst` 104: fresh backup COPY must have md5 `36eb4bd9...` (else regenerate 104), dry-run `104_*.dryrun.sql` (expect `window_rows 799`, `total_rows 2682`, ROLLBACK), apply `104_*.sql` (expect COMMIT), after-COPY, `compare --max-cap` Nov (`--from "2026-11-01 17:00" --to "2026-11-30 17:00"`) = 0 differences, old 1883 rows identical. Rollback `104_*.rollback.sql` right after.
Then (the lead) `sync_workspace_docs.py --apply` / `--check`. The web needs its Nov / TD 11-01 pill release; not part of this work.

## 10. Honest limits
- Nov is a **cold-start, no-hardcode, not sheet-validated** month: the first MC of each chart can be cut; TD 11-01 (1500 minutes) is unknown to the engine, so the first Nov day starts without the Oct MC state.
- 4 weekend chart-days (76-93 missing minutes each) are classified by this session, cause not proven (section 4); the gaps were shown NOT to cause the aeth / fxeth TD 11-08 zero-MC silence, but the engine output is sensitive to missing minutes in general (section 4, what-if).
- fx-btc 11-12 10:08 carries two same-minute FSP rows (section 5), a rule-derived pattern without precedent.
- fxbtc spread is a constant 6500 for 19 days (a broker spread cap or a feed change); any spread-dependent logic sees three regimes in one month.
- No Oct-style hole documentation was needed (no fx server-history state, no holes longer than 4 minutes).

## 11. D-45 / D-46 Nov regen (OA-INC-26, 2026-12-14; PREPARED, NOT APPLIED on the VM)
- Operator 2026-12-14 'Go: MR1-only + reload'. B `b8f1ad5` (P41 / D-45: Personal AQH counts only MC-end markers strictly before the row), C `c3c92b8` (AMB-174 / D-46).
- Canonical Nov B regenerated (`--no-single-story-hardcodes`): only pbtc and peth change, 1 row each, the 4 label cells: peth TD 24-25 Nov 25 Nov 03:19
  `Personal-offPost AQH xPip | #2-postMCE marker` -> `Personal-offPre AQH xPip | #2-postMCE marker`; pbtc TD 29-30 Nov 30 Nov 01:12 -> `#2-postMCE marker`.
  md5 pbtc 6967386a.. -> 6955dc811449222a37961f35b20ca2d6, peth 072cbdec.. -> d4412bfe063bd656d2bdc2ff7f69f78c; other 16 canonical files byte-identical.
- C Nov 812 -> 808 rows (6 rows in, 10 out, list in `DEPLOYMENT-PLAN.md` top entry); Sept 898 / Oct 750 unchanged.
- VM: rows patch `aqgta_personal_aqh_strict_before_20261214`, `sst` migration 109, v1 re-publish; each step its own go (R16).

## 12. D-49 Nov regen (OA-INC-27, 2026-12-14; PREPARED, NOT APPLIED on the VM)
- B P42 / D-49 (operator 'Yang di sheet keliru then, logic untuk offpost aqh wajib ada preMCE! Lucid logic selalu benar!'): canonical Nov B peth, fxeth, fxbtc, aeth, abtc regenerated (`--no-single-story-hardcodes`), 138 rows, label-derived columns only; pbtc byte-identical.
  6 Personal-offPost AQH gone (ET): aeth TD 02-03 Nov 3 Nov 10:10, fxbtc + abtc TD 14-15 Nov 15 Nov 10:54, peth 15 Nov 11:04, fxeth TD 20-21 Nov 21 Nov 16:20 (route past 17:00), aeth TD 23-24 Nov 24 Nov 05:06. md5 in `rows_nov_nmc_newaq_full_B/README.md`.
- C Nov 808 -> 793 rows (Inversion of 24 Nov 05:06 moves to fx-ethusd); VM: rows patch + `sst` 110 (`DEPLOYMENT-PLAN.md` top entry).
- Section 11 (OA-INC-26) was APPLIED on the VM 2026-12-13 (ledger_manifest 109 applied).

