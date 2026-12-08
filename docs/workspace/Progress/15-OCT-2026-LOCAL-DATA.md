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

## 8. Oct review batch (APPLIED 2026-12-05/06, operator "go selesaikan di batch ini semua the fixing")
Operator findings on the Oct output (fxbtc 30-01 MC-2, abtc 1-2 Oct pink xPip, fxeth/peth 1-2 Oct, FSP label, FSP range length, 6-7 Oct blue normal xPip, peth 7 Oct 08:07 gate) were fixed in B / A / C and carried to the VM in the same turn (OA-INC-14).
- **B `415ce05` + `c9d6b19`**: P30 `pink normal xPip | cMCE` (abtc 2 Oct 07:04 and 5 more rows, abtc 2 Oct 11:26 gains `1.SP cMCE`), P31 `FSP` label on the empty rows of an FSP range, P32 `FrA1-nMR AO {FSP range = N minutes}` (N = inclusive minutes `B_FSPStart .. B_FSPEnd`, EZreg text shape; peth 2 Oct 02:23 = 32). **A `2e07527`**: canonical B Sept + Oct regenerated, only label cells (Sept 216 rows, Oct 192 rows).
- **C `b6e955c` + `7820f42`**: FSP start minute visited (peth 2 Oct 01:50 Blue vGVA now `fail RT - {RT Scan}`), empty FSP range enters FHR (FRA-11), `#shadowVoid` on every SV row (AMB-156), ` | EZreg` on the FrA AC that enters EZreg unless the landing is in the same minute (AMB-157), `FRA_RE` accepts the range text, AMB-158 (blue normal xPip without AQH never passes the RT Scan; abtc 6 Oct 03:07, fxbtc 7 Oct 01:59, aeth 7 Oct 03:23 / 27 Oct 11:31), AMB-159 (a family void also prints `pass Gate - {F.RTQ-N}`; peth 7 Oct 08:07), no MaxCap token on a ShadowVoid FrA AC (review fix). C Sept 876 rows (22 changed vs the previous output), Oct 720 -> 713 rows.
- **VM rows**: `vm_pipeline_reload.py --canonical <sept> <oct>`, tag `aqgta_fsp_20261205`, 408 rows changed (only `AQGTAtype`), backup `rows_backup_pre_aqgta_fsp_20261205` (6 files), md5 verified.
- **VM `sst`**: 090 (Sept update, 22 rows: 6 `#shadowVoid`, 3 ` | EZreg`, 13 glossary `pass Gate`), 091 (Oct replace 720 -> 713), 092 (Max CAP backfill, 68 rows with the Sept ones re-set unchanged); `sst` 1866 -> 1859, next migration 093. `compare` Sept 876 = 876, Oct 713 = 713, Max CAP `verify` 0 differences. Backups `sst_before_090 / 092 / after_092_20261205.csv`. Dry-run (ROLLBACK) before each apply.
- Answer to finding 1 (fxbtc 30-01 MC-2 03:59 -> 03:59): cold-start artifact, Oct starts at 30 Sep 17:00 without the earlier MC state; no data defect.
- Open: Oct is cold-start / no hardcodes and not sheet-validated: 12 Oct abtc 06:24 (same-minute landing counts as SVA zone), 19 Oct `{FSP.3-1}`, 23 Oct `{SVA.3-1regSVA}`, 30 Oct fxeth 01:21; 8 FrA1 AO rows without an FSP range get no text; `fail RTQ` next to a void not shown; web shows `#shadowVoid` as a 'Legacy' badge and ` | EZreg` as a lone `|` pill; VM `/tmp/oct_fetch` still there.
- **Later 2026-12-06**: D-17 10-decimal rounding (OA-INC-15, canonical B 5986 noise cells, VM needed no write) and D-18 / P33 blocked AQH label without ` (after vGVA)` (OA-INC-16, 7 rows, VM rows reload `aqgta_p33_20261206`, no `sst` migration). Final read-only audit the same day: all suites / ratchets green, VM `sst` compare 0 differences (Sept 876, Oct 713), Max CAP verify 0, rows md5 = canonical projection.

## 9. Seam gap fill (APPLIED on the VM 2026-12-07; OA-INC-18)
Operator 2026-12-07: "tidak mengubah detection yang sudah ada sebelumnya dan telah di load untuk data oct ataupun sept! jadi hanya filling gap issue MC cycle yang terpotong ... lakukan dengan SAFE!".
- **Problem**: the Oct A run starts COLD at 2026-09-30 17:00 ET. Each Oct file lacks its first rows and its first MC is cut (fxbtc 1 Oct 03:59 and abtc 03:58 read as a lone MCEND); four Sept cycles are open at the Sept end (aeth `f9c5764e`, abtc `0fccb90e`, peth `f88d3291`, fxeth `ed25e769`).
- **Method (additive)**: warm run = N days of Sept bars as lead-in (the Sept archive wins the overlap) + Oct bars after the last Sept bar (+1 minute guard). SR window: Sept window until the last Sept bar, fresh Oct window after it (engine code untouched). GAP = warm rows strictly between the last real Sept row (anchor: >= 12 strictly equal aligned rows) and the first printed Oct row (anchor on identity columns). B = `gen_full_columns_csv.run` on the FULL warm rows without Sept hardcodes, then the GAP rows are cut out. MC ids: Sept id, cold Oct id, or a deterministic fresh id (`sha256("seamgap|pair|time|ordinal")[:8]`).
- **Files**: `pipeline/seam_gapfill/` + `pipeline/sept_runners/gen_seam_gapfill.py` (output `data_source/rows_seam_gapfill_A_raw/`, `rows_seam_gapfill_B/` with `MANIFEST.md` / `.csv`); `vm_pipeline_reload.py --gapfill <B gap dir>` merges Sept + GAP + Oct (add-only, fail closed; default output byte-identical to the previous version).
- **Result** (lead-in 3 days): GAP rows aeth 27, abtc 10, peth 40, pbtc 4, fxeth 42, fxbtc 5 (128). VM artefact tag `seam_gap_20261207`: the live rows are kept in order byte for byte, only rows are added; time order, 0 duplicates, 0 cells with more than 10 decimals.
- **Proofs**: (a) warm Sept part = committed Sept A raw cell by cell (0 differing cells, all 6); (c) cycle audit before / after: fixed aeth `f9c5764e` + `0716579f`, abtc `0fccb90e` + `686a96d4`, peth `f88d3291` + `12291691`, pbtc `848456d8`, fxeth `ed25e769` + `108ca623`, fxbtc `833683d6` (now 5 rows, 03:59 = last row of a multi-row cycle with TpPdLtime on its tracker rows); (e) sha256 of the four canonical folders (36 files) before = after; C and `sst` unaffected by design; (f) lead-in 3 / 7 / 14 / full give identical GAP rows; lead-in 1 day is refused by the Sept-anchor guard (aeth, abtc, fxeth).
- **Still cut (reasons)**: the 6 first-day Sept cycles (no data before 31 Aug); Oct month-end open cycles aeth `7fdf23c8`, fxeth `f5d2f0c3` (no data after 31 Oct) and three MID-FILE MCs without MCEND, checked 2026-12-07 (not at the seam, untouched): Sept fxeth `3d82ee22` (28 Sep 06:14-06:29 ET, TD 27-28) and Oct aeth `637f8ad6` (30 Oct 18:15-18:46, TD 30-31) are superseded silently by a newer MC key (reference rule trackActive -> DeleteTrack, no close row; the Sept case is byte-identical to the server script output `sept_2026/vm_results`); Oct abtc `1c0ae6a6` (15 Oct 07:04-12:16, TD 14-15) closes as `BA(c)-3` because the MRCEnd order-count rule is hit by an unclosed order (inferred, same orphan rule as in the Sept server output). None swallows later rows (each sits in one trading day); the web shows them as 'still running' and the Chart page has no MCEND marker for them. Oct has no independent reference run; lone Void_F01 pairs `4f4a2ee9` (abtc), `014ed107` (fxbtc), `5012cb07` (pbtc) are existing Sept rows (not at the seam, untouched).
- **Applied 2026-12-07** (operator "yes go, bawa gap fill dan fix No MC id ke VM"): deploy.sh guards ok (6 live md5 = build), 6 files replaced, md5 verified, backup `rows_backup_pre_seam_gap_20261207`; live line counts abtc 3242, aeth 3680, fxbtc 2943, fxeth 3330, pbtc 3489, peth 4198 (header + rows). No canonical file replaced, no `sst` migration, no VM write. Web v0.1.18 (D35) shows the added id-less placeholder rows (abtc 03:58, fxbtc 03:59) inside their MC.
- **Rollback (when applied)**: the generated `deploy.sh` copies the live rows files to `/home/admin/dashboard2/data/rows_backup_pre_seam_gap_20261207/` before the atomic move, and prints the restore command: `cp -a /home/admin/dashboard2/data/rows_backup_pre_seam_gap_20261207/. /home/admin/dashboard2/data/rows/`. The md5 guard compares the live files with the files the package was built from (a fresh copy of the VM files must be used if anything touched the VM rows since); no sst change, nothing else to undo.
- **Caveats the operator should know (disclosed, all additive)**: (1) cold Oct rows AFTER the first printed row stay as they are; in TD 10-01 five charts have 7 such rows that differ from a warm run (abtc / fxbtc: the AQGTAtype cell), so a few cold-derived labels sit right after warm-derived GAP rows; the pill VA1SP-Blue on aeth / peth / fxeth starts in the GAP and stops at the junction (10:41), the warm run would carry it to 11:46. (2) The canonical Oct B was produced cold, so it differs from a warm B after the first trading day on some charts (abtc 3, fxbtc 5 rows in cCycle / AQcnt columns; fxeth 1037 rows, 193 in the VM projection); not touched. (3) fx lead-in uses the Sept live-built bars in the 181-minute overlap (Oct bars are revised server history, about 0.045 % lower): the Sept bars are the only basis that reproduces the committed Sept file. (4) Web effect (replayed with the real web code): on TD 10-01 the MC-n card titles are positional and shift when a cycle is added (aeth `0716579f` MC-1 becomes MC-3, now 09:51 with 27 rows instead of 10:41 with 20), the Chart page gets more cycle markers (aeth 4 to 8, abtc 6 to 8, peth 8 to 13, fxeth 7 to 13, fxbtc 7 to 8; no marker lost), one existing pbtc row (21:05, cycle `848456d8`) is no longer grey because the added rows carry its TpPdLtime, and abtc 03:58 / fxbtc 03:59 each gain one id-less placeholder row before the MCEND row (the normal shape, see the no-MC-id adoption in the web D35). (5) The MANIFEST id table omits that id-less row (abtc 9 of 10, fxbtc 4 of 5).

## 10. Decision batch 2026-12-08: pink vGVA label, AMB-161..164, web D37 (OA-INC-19; local DONE, VM waits for the operator go)
Operator answers 2026-12-08 (D-1 .. D-4) on the Oct review. Everything below is local and uncommitted at the time of writing; no VM write was made.
- **B D-20** (switch `pink_vgva_label_enabled`, label only, no FrA route change): the pink vGVA now reads `pink vGVA xPip`. Exactly one row in Sept + Oct: peth 14 Oct 01:19 ET (TD 13-14, MC `82660f68`, `SA(c)-1`, AQ 10.74). Blue vGVA unchanged (Lucid has no AO-zone split for Blue; B equals Lucid on 65 Blue VA1 xPips; two Blue findings kept as open: no `>= 89.5p -> eGVA`, and B zeroes the whole MaxCap on a Blue vGVA with AQ >= 10 where Lucid says 'void >= 15p' / 'divide by 2 at >= 9.5'). Canonical Oct peth replaced (OA-INC-19): 1 row, 4 label cells; md5 `881e4c5e...` -> `c085d316...`.
- **C AMB-161..164** (all default True, SPEC (g) rows 161-164): Sept 876 -> 879 rows (only abtc 28 Sep 06:59 cascade 06:59-09:20 by AMB-163; 4-10 Sep and golden g1..g5 identical), Oct 712 -> 719 rows (fxeth 14 Oct 03:46 group 7 rows, fxeth 16 Oct 09:43 chain +4, fxeth / pbtc 19 Oct 05:30 rows with `{MaxCap +17.5}` for pbtc 06:07). Report of the C lane: C suite 4765 passed; new C output on the new canonical B equals the lane's `c_*_new.csv` byte for byte.
- **Web D37** (v0.1.19 = D36 + D37, display only): on a split pair the post-RT chain tokens and the status badge are shown on the AQH row; stored `sst` unchanged.
- **VM steps (R16, each needs the operator's go)**: (1) rows reload tag `aqgta_pinkvgva_20261208`, peth file only (1 cell: AQGTAtype of 14 Oct 01:19); (2) `sst` migrations 094 (Oct, delta) and 095 (Sept, delta), `sst` 1858 -> 1868; (3) web v0.1.19. Runbook in `DEPLOYMENT-PLAN.md` (top entry).
- **Applied 2026-12-08 (operator go)**: rows reload `aqgta_pinkvgva_20261208` and `sst` migrations 094 + 095 (`sst` 1868; state backup `sst_before_096_20261208.csv`, md5 `8daefe1699c334f6ddd45c3eb9285403`, 1868 rows).
- **F-1 RESOLVED by C AMB-165 (operator 2026-12-08)**: fxeth 15-16 Oct, 16 Oct 09:43 `Inversion-nP-1SP #iSP` (MC `9b6b902a`, a complete cycle: TpPdL C5 + time; its `0.SP pink MCE` is 17 Oct 09:48 = TD 16-17) was lost at the 17:00 day roll. C now carries ONLY the open iSP holder record (with its MC id) into the next trading day, where it ends with `#dePrio #iSP` at the first cMCE-family event of the same chart and MC (no InV FrA in that day; never carries phase, `isp_history`, Set.Prio, counters; not carried a second time). Explicit narrow exception to the per-day isolation (SPEC (d) step 1 / P24 / TIME-08); Lucid `r9ZNo0k3vqRp` has no time limit. Measured: Sept 879 rows 0 changed, Oct 719 rows 1 changed (fx-ethusd 17 Oct 09:48 `None` -> `#dePrio #iSP`, max_cap unchanged). Migration `096_update_sst_oct2026_amb165_isp_carry.sql` (1 group, `sst` stays 1868) PREPARED, NOT applied (operator go, R16). The Oct gate in C is strict again (pair-based: an iSP of TD N closes in TD N or N+1).
- **Accepted by the operator 2026-12-08**: the AMB-163 fxbtc 28 Sep 06:59 `fail IQ - {InV-Qual.1}` side effect and the two AMB-164 exceptions (a HOLDER_ISO `{FSP.2-1}` rule without btSP and the FrA-xPip `FHR-EZreg` takes keep interrupting although the detection lost its RT scan).

## 11. cMCE label fix in B: MR 3 companion rows (OA-INC-20; local DONE 2026-12-09, VM waits for the operator go)
Operator 2026-12-08 ('yes go, terapkan fix label cMCE di B lalu deploy ke VM'; principle 'every MC cycle has TpPdL time, TpPdL number and a cMCE'). Nothing below touched the VM.
- **Cause**: System A prints the MCEND tracker row and then the order close row of the same MC and minute with MR `3` (ExitType `SA(c)-3` / `BA(c)-3`). B `_label_phase` read the MR of the close row, so the preMCE label, the MC counter and the 0.SP / 1.SP ordinal were lost. **B P36 / D-21** (commit `29d2442`, switch `mr3_companion_mce_label_enabled`, PROD True): the close row reads MR `MCEND` exactly when it has an ExitType, MR `3` and its (MC, minute) already had an MCEND tracker row.
- **Canonical B** (OA-INC-20): 7 rows, 4 label cells each, 5 of 12 files (Sept peth 23 Sep 12:26, Sept fxeth 23 Sep 12:31; Oct peth 16 Oct 00:14 and 21:53, Oct pbtc 9 Oct 07:17, Oct fxeth 9 Oct 10:56 and 12 Oct 10:31); md5 table in `docs/INCIDENTS.md`.
- **C** (commit `359c260`, rules unchanged): Sept 879 -> 881, Oct 719 -> 721 rows; `max_cap` rows identical. **D**: migrations `097` (Oct, 3 groups, +2) and `098` (Sept, 5 groups, +2), `sst` 1868 -> 1870 -> 1872, `max_cap` rows 68; backup 097 was generated against: `data_source/sst_server_backups/sst_before_097_20261209.csv` (md5 `cb07b1639f999f9821a69514b74a7f7b`, = live dump after 096). Scratch PostgreSQL 14: `compare --max-cap` Sept 881 / Oct 721 = 0 differences, untouched ids identical, re-apply aborts, rollbacks restore the content.
- **Rows package** `aqgta_cmce_mr3_20261209` (peth, pbtc, fxeth; `vm_pipeline_reload.py --gap-applied --pairs peth pbtc fxeth`, built from fresh live copies: old md5 peth `5cdc1d365cc85d06b8b3f04b43cda4b5`, pbtc `a8d92f06fdcb9f0a96cd588160f26a53`, fxeth `3f1da0163e84d4da06c4f4bf8244d5fe`; new md5 peth `f63a2ff1402a35818fee6fe31702d7b2`, pbtc `5b7c6a894197137bb4354165a2add1fc`, fxeth `e9594fb655b8491e4ca0c88ff54fedb8`; changed cells `AQGTAtype` only: peth 3, pbtc 1, fxeth 3). Not uploaded.
- **VM steps APPLIED 2026-12-09 (operator go)**: (1) rows reload, (2) `097`, (3) `098` (live == C, 0 differences incl. Max CAP: Sept 881, Oct 721; sst 1872, Max CAP 68); runbook, dry-run commands and rollbacks in `DEPLOYMENT-PLAN.md` (top entry).
