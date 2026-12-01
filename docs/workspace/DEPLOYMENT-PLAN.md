# OASUS Deployment Plan — Set Story into the VM `sst` table

**APPLIED 2026-12-01/02: migrations 083 + 084 and Pipeline Data reload #26.** (1) 083 (`new_main_dashboard/backend/migrations/083_update_sst_sept_month_20261201_from_c.sql`, +`.preview.csv`; dry-run `BEGIN..ROLLBACK` clean first, user "go") replaces the Sept month window 2026-08-31 17:00 .. 2026-09-30 17:00 from System C `7489f70` on the canonical B of A `7d44705` (user issues 1-6 of 2026-12-01, 24-25 / 25-26 Sep): DELETE 869, INSERT 897; `sst` 1139 -> 1167. Backup `sst_before_083_20261201.csv` (1139 rows, md5 d622c5888eda011c2db86c0fc3eaca90); after-copy `sst_after_083_20261201.csv`; `gen_sst_from_c.py compare`: C 897 = VM 897, 0 differences. (2) 084 (`084_backfill_sst_max_cap_sept.sql`, from the after-083 copy) sets `max_cap` / `max_cap_cum` on 40 Sept rows (13 InV); `sst` stays 1167; `gen_sst_max_cap_backfill.py verify` and `compare`: 0 differences; after-copy `sst_after_084_20261201.csv`. `audit_sst_standard.py` on the after-084 copy: 0 deviations on the Sept rows (the 179 deviations are all in the 270 May 2025 rows, unchanged). (3) Pipeline Data reload #26 (tag `aqgta26_20261201`, from the new canonical B): 197 rows change (abtc 2, aeth 43, fxbtc 35, fxeth 17, pbtc 27, peth 73); only `AQGTAtype` and `DomainName` change; md5 verified 6/6. Row-level examples and the full list: C `docs/DECISIONS.md` 2026-12-01 entries. Next migration: 085.

**APPLIED 2026-12-01 (ET clock for times): migrations 080 + 081 + 082** (new_main_dashboard/backend/migrations; each after a clean `BEGIN..ROLLBACK` dry-run, user "go"). `sst` stays 1139 rows. (1) 080 creates the table `candles_m1` (D23 of new_oasus_dashboard) and the candle load fills it: 259,169 rows from the System A 1-minute archive of Sept 2026 (peth 43200, pbtc 43200, fxeth 43198, fxbtc 43195, aeth 43191, abtc 43185; 35 minutes missing in total; MT5 volume stays NULL, operator choice). Spot checks: peth 1 Sep 12:37 ET open 2420.6 close 2425.77; fxeth 1 Sep 13:10 ET; aeth 31 Aug 22:49 ET. (2) 081 adds `sst.max_cap` and `sst.max_cap_cum` with two CHECKs (both set or both NULL; both >= 0; operator kept the CHECKs). Backup `sst_before_081_20261201.csv` (1139 rows, md5 391049a200759670d47939ec19df00bc). (3) 082 backfills 34 Sept rows (7 of them InV) from System C commit 545eeb1; 082 regenerated from the fresh backup was byte-identical; 081 + 082 dry-ran together clean; apply = 34 x `UPDATE 1`; verify = 0 differences in the window 2026-08-31 17:00 .. 2026-09-30 17:00. Example: fxbtc and abtc, trading day 25-26 Sep, 26 Sep 09:22 ET, FrA4-nMR AC, V 22.8, Sigma 0 (the CAP-01 gate rejects the event: it prints V and adds 0). The dashboard-v2 release v0.1.9 (api + web) reads these on the VM (`new_oasus_dashboard/docs/deployment/go-api-deploy-plan.md`). Next migration: 083.

**APPLIED 2026-11-29: migration 079** (dry-run clean, user "go", COMMIT; `compare`: window C 869 = VM 869, 0 differences; rows outside the window unchanged; `sst` = 1139; after-copy `sst_after_079_20261129.csv`) (`new_main_dashboard/backend/migrations/079_update_sst_sept_month_20261129_from_c.sql`, +`.preview.csv`, +`.dryrun.sql`): Sept month, C Wave 2 flags AMB-136..140 on (user 2026-11-29). Window 873 -> 869 rows, `sst` 1143 -> 1139. Backup `sst_before_079_20261129.csv` (1143 rows, md5 6fe776cbe59ef0207793ebf8dea2d7c4, read-only COPY after 078). Changed rows: fxbtc 26 Sep 09:22 FrA4 + 10:02 / 10:11 x3 removed + 11:18 cMCE (AMB-136); peth 9 Sep 11:01, abtc 26 Sep 06:55 and 07:24 / 07:38 / 07:46 (AMB-140). Not compared with the sheet (no 25-26 Sep rows in `sept2026v2`). Next migration at that time: 080 (superseded by the 2026-12-01 entry above).

> Canonical in the hub `new_main_crypto/docs/workspace/` (mirrored). Living document: update it in the same turn as any VM
> load, validation result or user decision (R15). Last verified 2026-11-12 (VM read-only check; migrations 037-046 verified, 2026-11-13).
> Procedure: `Progress/13c-SST-LOAD-FROM-SYSTEM-C-RUNBOOK.md`. Gate: `DEPLOYMENT-CHECKLIST.md`. History: `Progress/13-*.md`.

## 1. What "deployment" means here
One **trading day** (17:00 -> 17:00) at a time, the Set Story rows of System C (`new_main_aqset_story`) replace the rows of that
day in the VM table `forex.sst` (VM alias `oasusserver`, dashboard page "Crypto Set Story"). Each load is one SQL migration
in `new_main_dashboard/backend/migrations/NNN_*.sql` (+ `.preview.csv`) applied in one guarded transaction after a read-only
backup and a `BEGIN..ROLLBACK` dry-run, and only after the user approved that write (R16). Glossary/label-only fixes follow the
same path (UPDATE by id with an old-value guard).

Phases:
| Phase | Scope | Status |
|---|---|---|
| D1 | Sept 2026 days with gsheet examples: sheet blocks G1..G6 = 4-5, 5-6, 6-7, 7-8, 8-9, 9-10 Sep | DONE: every day is loaded from System C (migrations 050-079); the sheet has no rows for 25-26 Sep, so those two days are Lucid-only (unverified against a sheet) |
| D2 | Remaining Sept 2026 days (1-4 Sep, 10-30 Sep) without sheet examples: run C, review against Lucid, load per user decision | DONE: whole September month from C (window 31 Aug 17:00 .. 30 Sep 17:00), last load = migration 084 (2026-12-01/02; 083 = whole month from C 897 rows) |
| D3 | Next months / live feed | not planned yet |

## 2. VM `sst` state — CURRENT (2026-12-02, after migrations 080-084): total 1167 rows = 270 May 2025 + 897 Sept 2026
This section is the single current statement of the VM state; every other file points here (never restate the totals). Window of the
last load: 31 Aug 17:00 .. 30 Sep 17:00 (C 897 = VM 897, 0 differences by `gen_sst_from_c.py compare`). Next migration number: **085**
(none pending). Since 2026-12-01 `sst` has two more columns, `max_cap` and `max_cap_cum` (CHECK: both set or both NULL, both >= 0; 34 Sept rows filled, 7 of them InV, every other row NULL), and the VM holds the table `candles_m1` (259,169 rows, Sept 2026, 6 charts). Rows of the window changed by 083 (869 -> 897 rows) and 084 (Max CAP columns only); C 897 = VM 897. Per-trading-day rows of the Sept 2026 window (counted from the VM copy `sst_after_084_20261201.csv` in `data_source/sst_server_backups/`, = C 897 rows; trading day = 17:00 .. 17:00):

| Trading day | Rows | Trading day | Rows | Trading day | Rows |
|---|---|---|---|---|---|
| 31 Aug-1 Sep | 18 | 10-11 Sep | 12 | 20-21 Sep | 38 |
| 1-2 Sep | 15 | 11-12 Sep | 46 | 21-22 Sep | 42 |
| 2-3 Sep | 12 | 12-13 Sep | 38 | 22-23 Sep | 13 |
| 3-4 Sep | 23 | 13-14 Sep | 5 | 23-24 Sep | 44 |
| 4-5 Sep | 37 | 14-15 Sep | 23 | 24-25 Sep | 34 |
| 5-6 Sep | 36 | 15-16 Sep | 26 | 25-26 Sep | 43 |
| 6-7 Sep | 14 | 16-17 Sep | 14 | 26-27 Sep | 54 |
| 7-8 Sep | 58 | 17-18 Sep | 16 | 27-28 Sep | 49 |
| 8-9 Sep | 55 | 18-19 Sep | 24 | 28-29 Sep | 21 |
| 9-10 Sep | 37 | 19-20 Sep | 33 | 29-30 Sep | 17 |

(sum 897 over the 30 trading days of the September window.) 2026-11-30: B `DayResetTracker` fix (abtc / fxbtc 8 Sep reset 18:10 / 18:09,
was 22:12) changed 94 B state rows (`B_*`, `cCycle`; no `SingleAction`) and left the C output byte-identical, so NO migration was needed.

### 2a. History: state after migration 069 (2026-11-21) and earlier — superseded by the table above, kept for the load log
Total was 1152 rows (270 May 2025 + 882 Sept 2026) after 069. Per-day counts query: `prompt/NEXT-SESSION-MASTER-PROMPT.md` section 4. The table below is the
state after migration 044 (2026-11-13), not the current state.
| Trading day | Sheet block | Rows now in VM | Source / migrations | Status |
|---|---|---|---|---|
| May 2025 | - | 270 | reference batch | never touched |
| 31 Aug 17:00 - 4 Sep 17:00 | - | 72 | C: **050 (2026-11-13, C 37324de)** | DONE (no sheet block; Lucid + audit) |
| 4-5 Sep | G1 | 37 | C: **050** (replaces the gsheet-era rows 021 / 024 / 026) | DONE: matches the sheet F-K except A-timing (fxbtc #2-postMCE 14:04 vs 13:47, FrA2 AO 11:06 vs 11:10) and extra MCE / FSP rows |
| 5-6 Sep | G2 | 36 | C: out-of-band load 2026-11-04 (no HC, archived in `backend/migrations/out_of_band/`), then 029 (with counter HC G2-02 / G2-16), 031, 032, 033, 035, 037 (034 reverted by 035) + **045 (2026-11-13, AMB-120: no abtc FSP / FrA after its 01:21 btSP-1a loss)** | DONE, grammar `<pass|fail> <ACTION> - {tag}` |
| 6-7 Sep | G3 | 14 | C: 030, 031, 035, 038 | DONE |
| 7-8 Sep | G4 | 54 | C: 039 .. 048, **056 (2026-11-16, HC3: sheet Y-AB / AD-AI, time HC peth #2-postMCE 02:03 -> 03:05, no peth 02:03 AQ HC, no G4-07)**, **058 (2026-11-18, AMB-123: pbtc 8 Sep 03:05 `FSP` `#tSP-3` `pass interrupt - {FSP.2-3}`)**, **061 (2026-11-19, HC4 AD-AI 239-305: insert hardcode aeth 8 Sep 03:04 Blue vGVA xPip AQ 17 / 03:22 cMCE / 08:02 1.SP cMCE, AMB-126; eGVA share D1/D2, AMB-125)**, **062 (2026-11-19, audit D3 AMB-127 / AMB-128: aeth 03:04 `{vGVA.atSP-1}` ShadowVoid, aeth 03:05 `{FSP.2-3}` row gone, pbtc 03:02 `{vGVA.atSP-2b}`)**, **065 (2026-11-20, AMB-130: pbtc 8 Sep 03:02 `pass atSP - {vGVA.atSP-1}`, no AQH / vGVA tSP-cC = 0ct.)**, **064 (2026-11-20, AMB-129: fxbtc / abtc 01:07 cMCE SIM vGVA xPip = no 0.SP MCE -> fxeth 01:50 `fail RTQ - {p-offPre.RTQ-3}` + Inversion, pbtc 03:02 `#tSP-3` `{vGVA.atSP-2b}`, aeth 03:04 `#tSP-4`)**, **063 (2026-11-19, HC4 strikethrough: drop aeth 01:03 ShadowBlue VA1 / 03:22 VA2 eGVA trigger / 03:22 #1-postMCE / 08:02 #2-postMCE; cascade: fxeth 01:50 `pass RTQ - {p-offPre.RTQ-3or5}` `#tSP-3`, pbtc 03:02 `#tSP-4` `{vGVA.atSP-2a}` + `pass interrupt - {FSP.3-1a}`, fxeth 03:02 FSP `fail interrupt - {FSP.3-1a}`)** | DONE (HC4 + strikethrough): aeth 03:04 `Blue vGVA xPip` `#tSP-4` `pass btSP - {vGVA.btSP-7}` `pass atSP - {vGVA.atSP-1}` (ShadowVoid) `pass interrupt - {FSP.2-1a}` (shared tSP next to the peth / fxeth eGVA holders); pbtc 03:04 `FSP` `#isoeGVA #dePrio` `fail interrupt - {FSP.2-1a}`, 04:48 cMCE no dePrio; aeth 03:22 cMCE, 08:02 `1SP cMCE #Set=3`. aeth 03:05 one plain FSP row. Open: pbtc 03:02 `{vGVA.atSP-2b}` (sheet lists no atSP token, AMB-05 sum reading); pbtc FrA / landing / regSVA rows after its 03:04 loss not shown (AMB-119/120; HC4 rows 259-262 list them, user question) |
| 8-9 Sep | G5 | 55 | C: 049, **052 (2026-11-14, B P20 eGVA lock)**, 049 (2026-11-13, C e331b21, canonical B; no hardcode in the window)** | DONE: differences with the sheet F-K decided by the user 2026-11-13 ('semuanya sesuai LUCID logic'): abtc 22:11 general-preMCE (`#Set` 3 / 5), abtc eGVA 23:58 (sum >= 25p), fxbtc / abtc 01:53 Blue vGVA `fail btSP - {vGVA.btSP-6}`, peth 11:01 `fail btSP - {vGVA.btSP-10a}` without FrA1 11:22 (`Progress/13`, 049) |
| 9-10 Sep | G6 | 37 | C: 051, 052, 054 (B P21), **055 (2026-11-16, HC2)**, **057 (2026-11-16: peth #1-postMCE 02:25 `--> HC Set=0` = not shown / B label empty; RT Scan token before the void on fxbtc / abtc 08:24)**, **059 (2026-11-18, AMB-124 valid void)** | DONE: HC2 hardcodes (peth 02:25 1-postMCE Set 1 -> 0, abtc 08:24 AQ 1.4 -> 1.1): fxbtc / abtc 08:24 `pass RT - {RT Scan}, valid void - {VoidRTQattempt.nonP1SP-3}` and no Inversion (user 2026-11-18: a valid void does not scan the Inversion; sheet HC1 F-K abtc 08:24 'Void RTQ' without Inversion). The HC2 R-W fxbtc #iSP / InV FrA1 08:24-08:32 route is superseded |
| 10-30 Sep | - | 594 | C: 051, 052 (B P20), 054 (B P21), **055 (2026-11-16)**, **059 (2026-11-18, valid / invalid void; 18 Inversion rows gone)** | DONE (no sheet block; Lucid + audit 0 deviations) |

**2026-11-23, migration 072 (applied):** 7-8 Sep {FSP.2-1} (user decision 2026-11-23, C AMB-143, C `770a986` / `1b10fcb`): Lucid {FSP.2-1} 'if RT pink/Blue normal xPip hit during current tSP-cC pink/Blue vGVA xPip's [FSP.2] range, then dePrio current tSP-cC vGVA xPip to turn ISOeGVA anoChart' is implemented as a NARROW, btSP-exempt interrupt ('aeth ga perlu pass btsp untuk FSP 2.1'; 'aeth 3:05 interupt tidak tsp karena fail RT scan'): the aeth normal xPip keeps its own RT Scan result (`fail RT - {RT Scan}`), takes NO tSP; only the holder is dePrio'd. One new IntRule row (HOLDER_ISO, needs_btsp=False, guarded by 'interrupter did not pass btSP') in front of the old FSP-10; the RT Scan class box RTS-026 (normal xPip loses vs FSP.2) is NOT changed: documented tension, the specific rule wins.
Window 7 Sep 17:00 .. 8 Sep 17:00: 54 -> 49 rows, `sst` 1155 -> 1150, Sept C 880 = VM 880, audit 0 deviations, month: ONLY 7-8 Sep changes. pbtc 8 Sep 03:05 `FSP` `#isoeGVA #dePrio` `fail interrupt - {FSP.2-1}`; pbtc FrA1 / FrA2 / nMRE-Landing / regSVA 03:07-03:36 gone; pbtc 04:48 `cMCE` status None (was `#dePrio`); aeth rows unchanged. Backup `sst_before_072_20261123.csv` (md5 630be79e6ad8b6fde01659dad1ab3376). Pipeline Data unchanged (B unchanged). Next migration: 073 (superseded 2026-11-25: 073/074/075 applied - HC6 7-8 Sep + B D1-D4, sst 1161, C 891 = VM 891; Pipeline reload #21; next 076). 2026-11-26: reload #23 (fxeth / aeth 22 Sep 08:58 Personal-offPost) + 076 (21-22 Sep) + 077 (abtc 28 Sep void pass Gate) applied, sst 1159, C 889 = VM 889; next 078. 2026-11-27: reload #24 (B Sept 24-25 label rules) + 078 (Sept month, AMB-145 / AMB-146) applied, sst 1143, C 873 = VM 873; next 079.
**2026-11-22, migration 071 (applied):** 7-8 Sep = sheet block HC5 (sheet 'sept 2026' AL-AO Single Story, AP-AU Set Story, header row 240; user: "7-8 HC5 done. Testing for {FSP.2-1}. HC inject from single story layer ... Especially Aeth inspection").
Window 7 Sep 17:00 .. 8 Sep 17:00: 52 -> 54 rows, `sst` 1153 -> 1155, Sept C 885 = VM 885, audit 0 deviations. Injected at the SINGLE STORY layer (repo A data, A `763422a` / `4a33e52`): aeth AQ -> 0 (engine-fed, existing AQnum hardcode) at 7 Sep 21:55 / 22:20 and 8 Sep 00:02, which removes the aeth eGVA trigger (the sheet's two-line cells are 'raw label / label after the HC': 03:22 trigger -> `RT Blue VA2 normal xPip`, marker -> `cMCE`, 08:02 marker -> `1.SP cMCE`);
new runner step `single_story_time_hardcodes.csv` moves the aeth xPip to 8 Sep 03:05 (synthetic B row); the 7 HC4 aeth rows of `set_story_hardcodes.csv` removed; peth `2-postMCE` time HC 03:05 -> 05:05 (both give the same Set rows except that row). OA-INC-08. Natural result: aeth 01:03 `ShadowBlue VA1 #Set=1` back, 03:05 `RT Blue VA2 normal xPip #Set=1` `fail RT - {RT Scan}`, 03:22 `cMCE`; pbtc 03:04 FSP interrupt gone, FrA1 / FrA2 / landing / regSVA 03:07-03:36 back, 04:48 `cMCE #dePrio`.
**Decided by the user 2026-11-22:** {FSP.2-1} is NOT forced: per the live Lucid class box (page 2 region 14, box CxiLuXxg1IqX) a NORMAL_XPIP loses against FSP.2 and against `OMNI.Set-eGVA tSP-cSP`, so the aeth xPip never reaches btSP (every interrupter taking tSP must pass btSP); divergence G4-41 stays a decided strict xfail and the {FSP.2-1} rule text is ambiguous in Lucid (user to fix at the source). Aeth preAQ rows (0 pips) are not shown (natural), fxeth 05:13 stays `#Set=2` (sheet x.SET=3). Backup `sst_before_071_20261122.csv` (md5 586fddfb8bd152ce3259ddacbf858413). Pipeline Data reload #19 (aeth: 5 cells + the new 03:05 row, 1857 -> 1858 rows; `compare_vm_sept` 11,266 rows x 11 cols, 0 mismatching cells). Next migration: 072. **2026-11-23 follow-up (user: 'HC dari B, geser pindahkan sesuai HC, dan biarkan natural'):** the peth `#2-postMCE marker` (HC 05:05) moved from the C time hardcode to the Single Story layer: new mode `row` of `single_story_time_hardcodes.csv` (A `4de9fe6`, B `85a546a`, C `f5b61d9`, OA-INC-09) relocates the whole MC-end row of peth 8 Sep 02:03 -> 05:05; the C time hardcode is removed, C stays natural: 54 rows for 7-8 Sep and 885 for the month IDENTICAL, so NO sst migration. Hardcodes of C for 7-8 Sep: none (Set Story is natural from B). Pipeline Data reload #20 (peth, one cell: time of the MC-end row).

**2026-11-22, migration 070 (applied):** 15-16 Sep = sheet block HC1 (sheet 'sept 2026' L-O Single Story, P-U Set Story, table 'HC1 15 to 16SST'; user: "HC1 Sep 15-16 is done"). Window 15 Sep 17:00 .. 16 Sep 17:00: 25 -> 26 rows,
`sst` 1152 -> 1153, Sept C 883 = VM 883. Hardcodes (repo A data, A `03aa7ca`): Single Story peth 16 Sep 03:35 AQ -1.6 -> 0.6; Set Story aeth 16 Sep 01:59 `0SP Blue cMCE` 1 -> 0, eGVA trigger count 3 -> 2 (new
counter family, fxbtc / abtc 15 Sep 23:49). Natural result: peth 03:35 `P-offPre AQH xPip` `#isoeGVA` `pass Gate - {p-offPre.RTQ-2}` `pass RTQ - {p-offPre.RTQ-2or3}` `fail btSP - {AQH.btSP-6}` `fail IQ - {IQ.9}`;
aeth `0SP Blue cMCE #Set=0`. C AMB-142 (InV-Qual.6 also fails after 2 non-eGVA tSP; month output unchanged). Open with the user: fxeth 16 Sep 06:28 `cMCE` (B label, not on the sheet), the stray sheet row ABTC '11;55 #2-postMCE'
(no A data), and the Lucid text of InV-Qual.6 (not saved in the live doc). Pipeline Data reload #18 (peth AQGTAtype 6 cells + AQnum 1 cell). Next migration: 071.

**2026-11-21, migration 066 (applied):** pbtc 16-17 Sep from C AMB-131 (operator decision D-6, C `efc5736`): 10 -> 16 rows
(17 Sep 10:31 `pass RTQ - {nonP-0SP.RTQ-1}`, `#tSP-3`, FrA1/FrA2-cMR, 15:42 cMCE `#dePrio`). Sept C 903 = VM 903.
**2026-11-21, migration 069 (applied):** B P24 final (user withdrew the 17:00 1.SP carry; 1.SP stays AQH-only inside the trading day):
813 -> 882 rows; Sept C 882 = VM 882. vs migration 067 only 11-12, 22-23, 28-29 Sep differ; NO sheet day changes. Next migration: 070 (applied, see 2026-11-22 below: next is 071).
**2026-11-21, migration 068 (applied, superseded by 069):** whole September after B P24 (1.SP cycle carries over 17:00, only AQH xPips in 1.SP): 888 -> 813 rows;
Sept C 813 = VM 813. Sheet days 6-7 Sep (fxbtc / abtc 7 Sep 04:20, abtc 10:34) and 9-10 Sep (peth 10 Sep 01:26 / 01:29) now differ from the
sheet (carry withdrawn by the user the same day, see 069).
**2026-11-21, migration 067 (applied):** whole September after B P23 (Personal AQH only in MR1): 903 -> 888 rows; Sept C 888 = VM 888.

Migrations 041 (2026-11-12), 042-051 (2026-11-13), 052 (2026-11-14, B P20 eGVA lock), 053 (2026-11-14, `pass btSP - {neutral}`), 054 (2026-11-14, B P21 nonPersonal-1.SP AQH), 055 (2026-11-16, 9-10 Sep HC2 / void tag / nP-1SP Inversion), 056 (2026-11-16, 7-8 Sep HC3), 057 (2026-11-16, drop HC / VoidRTQattempt step / RT Scan token), 058 (2026-11-18, {FSP.2-3} with #2-postMCE), 059 (2026-11-18, valid / invalid void, no Inversion after a valid void), 060 (2026-11-18, audit fixes: one FSP row, no previous-day sequence rows after 17:00), 061 (2026-11-19, eGVA share D1/D2 + 7-8 Sep HC4 insert hardcode), 062 (2026-11-19, 7-8 Sep audit D3 vGVA atSP-1), 063 (2026-11-19, 7-8 Sep HC4 strikethrough drops), 064 (2026-11-20, AMB-129), 065 (2026-11-20, AMB-130) applied; `sst` = 1167; **every Sept 2026 trading day is System C**; next free number: **066**. Audit decisions (D1 / D2 / D3 done 2026-11-19, D4-D11 open): `new_main_aqset_story/docs/reports/lucid_stage5_semantic_audit_20261118.md`. Backups taken before every write: `new_main_crypto/data_source/sst_server_backups/sst_before_0NN_YYYYMMDD.csv`
(tracked; 024-060 present; see `SERVER-AND-ACCESS.md`).

## 3. Next step (exact)
**CURRENT (2026-12-02):** no VM write is pending; the next migration number is 085. Open items live in `Progress/10-NEXT-ACTIONS-AND-PENDING.md`
and section 4 below (AMB-136 / AMB-140 rows are unverified against the sheet: it has no 25-26 Sep rows). Any new load starts at
`DEPLOYMENT-CHECKLIST.md` and `Progress/13c-SST-LOAD-FROM-SYSTEM-C-RUNBOOK.md` (backup, dry-run, the user's "go" for THAT write).

**History (the 8-9 Sep step of 2026-11-13, done by migration 049 and superseded by 079):**
0. Migration 041 is applied and verified (2026-11-12, `Progress/13`). Standing user approval (2026-11-12): Claude may run the dry-run and the
   apply of a prepared `sst` migration itself, always after backup + dry-run and with read-only verification afterwards.
   The rule files do not state this yet (section 4 item 14): until the user confirms it, ask for the go of each migration.
Reference candidate of 2026-11-12 (local only, not committed): C run of 8-9 Sep from the "original" B
(`_regen/rows_sept_B_noHC`, `--no-hardcodes`, C `d55181d`) = 74 rows, md5 of the CSV with LF line endings
`977C5745A5357E30EA83EEF4A7F7825B` (8047 bytes). Regenerating it on another PC with the same inputs must give the same md5.
Reproduced on a second PC 2026-11-12: same md5 with the no-HC B, with the canonical B and `--no-hardcodes`, and with the canonical
B + `set_story_hardcodes.csv` (the 8-9 Sep window does not depend on these inputs; C ebec25f .. e1e0e95 leave it unchanged, re-checked 2026-11-13).
1. Ask / re-confirm the 8-9 Sep decisions (section 4, items 1-2, 8-9).
2. Re-run C for 8-9 Sep with the agreed inputs (runbook step 2), regenerate the comparison vs the sheet text
   (`new_main_aqset_story/docs/spec/examples/sheet_set_story_actions_sept2026.csv`, block 5) and report every diff with chart + day + time.
3. Generate `049_update_sst_sept89_from_c.sql` (done 2026-11-13, dry-run OK) (+ `.preview.csv`) replacing the B-script rows of 8 Sep 17:00 - 9 Sep 16:59.
4. Backup, dry-run, user "go", apply, verify (checklist), update this file + `Progress/13`, commit, push with approval.

## 4. Open user decisions (do not decide them silently)
| # | Topic | Detail | Where |
|---|---|---|---|
| 1 | ~~8-9 Sep: B Single Story vs sheet~~ RESOLVED 2026-11-13 (user: Lucid logic; 049) | B gives abtc 22:11 a general-preMCE (sheet: preAQ only) -> `#Set` 3/5 instead of the sheet's 2/4 (fxeth/fxbtc 22:11, peth/aeth 00:25); abtc eGVA trigger B 23:58 (2.6) vs sheet 00:31 (19.4) (known B diff "2 ABTC eGVA-trigger (set-level)"); preAQ minute offsets (fxeth 18:28 vs 18:29, peth 19:53 vs 19:54, peth 22:24 vs 22:40); fxbtc 00:31 preAQ engine-only. Load as B gives, or fix B / decide the Set-level trigger rule first? | `Progress/04-*`, `Progress/13-*` |
| 2 | ~~8-9 Sep: fxbtc/abtc 01:53 Blue vGVA xPip 31.7p (MR2)~~ RESOLVED 2026-11-13 (user: Lucid logic, shown; 049) | engine `#isoeGVA fail btSP - {vGVA.btSP-6}` + FSP 01:54, FrA1-cMR AO 02:28, AC/cMRE-Landing/regSVA 03:01 - none in the sheet. Show all ("nothing hide") or check B first? | C run of 2026-11-12 |
| 3 | AMB-118 | `{FSP.3-4}` also on an Inversion FSP, once per FSP - confirm; tighten "#2-postMCE must belong to the Set-eGVA tSP-currChart"? | `new_main_aqset_story/docs/DECISIONS.md` |
| 4 | `{vGVA.btSP-12b}` | engine-invented name (Lucid BTSP-53 has no tag): keep or rename | C `docs/spec/` |
| 5 | ~~G4-P02 rounding~~ | RESOLVED 2026-11-13 (user 'yes bulatkan'): one decimal half-up stays, peth 7 Sep 19:35 B 2.76 -> 2.8 (sheet 2.7); VM already 2.8 | C `docs/DECISIONS.md` |
| 6 | AMB-114 | `fail FrA - {FrA.PostZoneExpiration}` (PROPOSED) | C `config/thresholds.py` |
| 7 | ~~4-5 Sep reload~~ | RESOLVED 2026-11-13: loaded from C by 050 (user 'full ... semua sept 2026'). | this file |
| 8 | ~~8-9 Sep inputs~~ | RESOLVED 2026-11-13: no single-story or Set hardcode falls inside 8-9 Sep and the live sheet F-K block has no blue HC cell; canonical B + HC files and the no-HC B + `--no-hardcodes` give the same 59 rows (md5 b17e94155ca064519e6ecaafb2910c75). | runbook 13c step 1 |
| 9 | ~~8-9 Sep rows~~ RESOLVED 2026-11-13 (user: Lucid logic; 049) | G5-15 abtc 11:55 `2-postMCE` engine `#Set=2` vs derived `#Set=1` (AMB-24 post-MC-end ordinal); G5-13 peth 11:01 Blue vGVA `#isoeGVA fail btSP - {vGVA.btSP-10a}` (sheet has no status) — accept? | C `docs/reports/golden_report.md` |
| 10 | AMB status | AMB-110 (on), 111/112 (off), 113, 115 (on) still PROPOSED in `config/thresholds.py`; SPEC.md AMB-104 says PROPOSED though decided 2026-11-03; review_2026-11-03 section 6 Q2/Q6/Q7/Q9/Q10 unanswered — confirm / decide | C `docs/spec/SPEC.md`, `docs/blockers/active/` |
| 12 | ~~7-8 Sep PBTC storyline~~ | RESOLVED 2026-11-13 by AMB-120 (user: FrA rows only for the active tSP chart): pbtc 8 Sep 03:03-03:36 removed (046), also abtc 5-6 Sep 6 Sep 01:22-03:43 (045). pbtc 8 Sep 04:48 cMCE stays by decision (every MCE type is shown, 2026-11-13). Open: 8-9 Sep peth 9 Sep 11:22 FrA1 AO (sheet) vs engine ISO at 11:01 (G5-13, item 9). | C `docs/DECISIONS.md` 2026-11-13 |
| 13 | ~~7-8 Sep FXETH 01:50 HC glossary~~ | RESOLVED 2026-11-13: the user chose the HC as COUNTER (migration 042); the engine now prints `pass RTQ - {p-offPre.RTQ-3or6}` naturally and fxeth takes `#tSP-3` (no Inversion). The sheet's natural-count Inversion rows (G4-17/18/21/22) are decided divergences. | C `CLAUDE.md` 2026-11-13 |
| 14 | Approval rule for `sst` writes | `memory/feedback_vm_write_needs_go_each_time.md` records a standing approval of 2026-11-12 (user: "go, selalu allow untuk lakukan dry-run dan apply ke server") for prepared `sst` migrations, but the rules still say one go per migration (`.claude/rules/non-negotiables.md` R16, `server-access.md` "Approval of one migration does not cover the next", `START-HERE.md` mode 1, `DEPLOYMENT-CHECKLIST.md`). Until the user confirms, the stricter rule applies; if confirmed, update those four files in the hub (one edit, then sync). | hub rules |
| 11 | VM Pipeline Data CSVs | the Single Story CSVs on the VM (reload #8, 2026-11-08) carry the single-story hardcodes (PETH 8 Sep 02:03 AQ 5, FXETH 08:14 AQ 6) and since 047 (2026-11-13, user 'HC2') the 7-8 Sep `sst` rows use the same HC B: consistent (RESOLVED). 2026-11-14: they still carry the pre-P20 labels (64 cells, e.g. FXBTC 9 Sep 00:31 `preAQ`); reload #9 APPLIED 2026-11-14 (64 cells, VM = local B 11,265 x 11, 0 mismatches; RESOLVED); reload #10 (B P21, 56 cells) APPLIED 2026-11-14 (`Progress/11`). | `Progress/11`, `Progress/13` |

| 15 | Holder dePrio without a row | 11:01 eGVA-share-end dePrio (daily), peth 18 Sep 05:24 dePrio + `fail atSP - {eGVA.atSP-xPip}`, peth 24 Sep 14:41 dePrio at an MC end B leaves unlabelled: no Set-story row exists at that minute, so the effect is not shown. Show it on a synthetic row (which name?) or keep? | `Progress/13` 050/051 |
| 16 | B gaps seen in the sheet blocks | ~~fxbtc / abtc 10 Sep 08:24 `nonPersonal-1.SP AQH xPip` 1.1 has no B label~~ RESOLVED 2026-11-14 (B P21, migration 054). Its glossary must be `Void RTQ {VoidRTQattempt.nonP1SP-3}` (user 2026-11-16); with AMB-07 DECIDED (#1-preMCE + #1-postMCE = 0ct., user 2026-11-16) C voids it only when peth has no `1-postMCE` at 10 Sep 02:25, i.e. after the peth 00:44 preAQ below is resolved; peth 10 Sep 00:44 preAQ 3.42 (B) is not in the sheet and turns 01:29 into an eGVA VA2 xPip. Fix B (new_main_aqsingle) and reload 9-10 Sep? | `Progress/04`, `Progress/13` |

Decided 2026-11-13: every MCE type (MCE / cMCE / 1SP cMCE / 0SP cMCE / #1-postMCE / #2-postMCE ...) is shown (AMB-112 off, e.g. pbtc 8 Sep 04:48 cMCE stays); rounding one decimal half-up confirmed (item 5).
Decided 2026-11-13: HC G4-07 is counter scope (gates read 2), migration 042; AMB-119 a holder dePrio'd + ISO leaves the storyline (no later FrA / landing / regSVA rows), migration 043; the reached RTQ gate is `pass Gate - {F.RTQ-N}` before the RTQ result, migration 044; AMB-120 FSP / FrA / landing / regSVA rows only for the active Set Prio holder (an ISO-only anoChart shows none), migrations 045 (5-6 Sep) and 046 (7-8 Sep). Item 12 resolved by it.
Decided 2026-11-12: FXETH 7-8 Sep 8 Sep 02:03 status `#isoeGVA #dePrio` (AMB-118 holder dePrio, natural engine logic, migration 041).
Agreed (no action): G4-17 sheet HC glossary `pass {p-offPre.RTQ-3or6}` is not reproduced; `eGVA #tSP-N` numbering vs sheet `eGVA #tSP`; plain cMCE rows the sheet omits are kept.

## 5. Rules that apply to every load
- Validate first (MODE 2), deploy second (MODE 1). Every diff vs the sheet is reported with chart + trading day + time and a reason
  (engine follows Lucid / B differs from sheet / sheet omits / needs a decision).
- Natural output only: no glossary or label is typed by hand; a hardcode is a row in `set_story_hardcodes.csv` (scope `counter` or
  `label`) or `single_story_hardcodes.csv` that the user approved, and the migration header says which one was used.
- One trading-day window per migration; guards on window count, ids and total; `ON_ERROR_STOP`; never `TRUNCATE`/`DROP`.
- After apply: the VM window equals the C output exactly, other days unchanged, `audit_sst_standard.py` 0 deviations on the C days,
  `GET /api/v1/sst/grouped?date_filter=<D>` = 200.
