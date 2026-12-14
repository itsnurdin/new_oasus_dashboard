# 10 — Next Actions & Pending Items

> Part of the `docs/Progress/` progress-tracking set (see `00-INDEX.md`). Living document — every item here
> should be checked off (or moved to a per-track file) as it's resolved, and new items added the moment they're
> discovered (see `.claude/rules/progress-docs.md`). Last updated: 2026-12-14 (D-49 Sept-Nov reload block, OA-INC-27 / sst 110 prepared; D-45 / D-46 Nov reload block, OA-INC-26 / sst 109 prepared; earlier the same day P3 block added: D-43, `../deployment/P3-LIVE-DESIGN.md`); before that 2026-12-11 (OA-INC-24 batch APPLIED on the VM: rows reload `aqgta_pink_postoa_edge_20261211` + sst migration 103, live == C 0 differences; web v0.1.24 deployed (D45 MC start = TpPdL, D46 date rows, D47 `#setjoin=N` pill, D48 tail rule in two steps, D49 Set Story owner day = TpPdL); web F4 / F5 closed).

Prioritized checklist of everything currently open, blocked, or stale across the workspace. Each item names why
it matters and a next step.

---

## D-49 Sept-Nov reload (OA-INC-27; `../DEPLOYMENT-PLAN.md` top entry) - local DONE 2026-12-14, NOT applied on the VM
- [x] DONE locally 2026-12-14 (D-49 final, operator 'Yang di sheet keliru then, logic untuk offpost aqh wajib ada preMCE! Lucid logic selalu benar!'): B P42 broad rule, canonical B 11 files, C Sept 867 / Oct 733 / Nov 793, rows patch `aqgta_personal_offpost_needs_premce_20261214`, `sst` migration 110 + tests, scratch PG 18 simulation.
- [ ] VM (each its own go, R16): rows patch -> sst 110 (dry-run, apply, verify) -> new `legacy_import` run + v1 release -> parity. Then `ledger_manifest.csv` 110 -> `applied`.
- [ ] Operator to see: peth TD 18-19 Oct also loses the FSP / FrA1-cMR route of its next MC (12:02 .. 13:22, the FSP started at 10:29 from the removed offPost); C moves two Inversions to another chart (fx-btcusd 28 Sep 06:59, fx-ethusd 24 Nov 05:06).
- [ ] Separate: live TD 12-13 pbtc 06:16 `P-offPost AQH xPip` withdrawal (P3_033 path).

## D-45 / D-46 Nov reload (OA-INC-26; `16-NOV-2026-LOCAL-DATA.md` section 11, `../DEPLOYMENT-PLAN.md` top entry) - local DONE 2026-12-14, NOT applied on the VM
- [x] DONE locally 2026-12-14 (operator 'Go: MR1-only + reload'): canonical Nov B pbtc + peth (B `b8f1ad5`), C Nov 808 rows (C `c3c92b8`), rows patch package `aqgta_personal_aqh_strict_before_20261214`, `sst` migration 109 + tests, scratch PG 18 simulation incl. the v1 re-publish.
- [ ] VM (each its own go, R16): rows patch -> sst 109 (dry-run, apply, verify) -> new `legacy_import` run + v1 release (API v1 reads `oasus_v1.sst`) -> parity. Then flip `ledger_manifest.csv` 109 to `applied`.
- [ ] Open: no ledger record path for legacy migrations after P0_002 was applied (109 is not in `oasus.schema_migration` after the apply).

## fx live feed DOWN since 2026-12-12 23:22 ET (INC-004, `../ECC/incidents/INC-004-fx-mt5-build-6410-debugger-detected.md`) - OPEN, needs operator go
- Broker KIRAMarkets enforces MT5 build 6410 ("Old version" 2026-12-13 04:53 UTC). Build 6410 installed 15:29 UTC but hangs on
  "A debugger has been found running" under the image's Wine 10.0. Prefix backup (gpg, verified) + 36 result tables backed up.
- Fix = new MT5 image (WineHQ devel >= 11.7, fresh 64-bit prefix, win11, 64-bit Windows Python for mt5linux), fx first, then
  amarkets (same image: its 6410 update is CANCELLED until then). Changes the Nomad job / image: operator go required.
- Until then: the bridge keeps spawning hung terminal instances on oasusserver2 (stop them by hand; automatic loop refused).

## Gold-prod live program P3 (D-43, operator 2026-12-13 'GO for P3 now ... realtime live rows visible at /set-story now'; design `../deployment/P3-LIVE-DESIGN.md` revision 2) - LIVE 2026-12-13 16:18 ET (serving on; log `../deployment/P3-LIVE-DESIGN.md` section 12)
- [x] Design revision 2 (2026-12-14) after three adversarial reviews (engine / DB / ops, review log section 11); P3_030 API read switch applied 2026-12-13 15:54 UTC (precondition of P3_031 met; time from the lead's session record, not re-read on the VM = UNVERIFIED here, re-check with a read-only `oasus.migration_applied('P3_030')` before runbook step 9.4, the P3_031 dry-run); P2 dependency removed by D-41.
- [x] Local build per the design's work packages: `oasus_live` worker in repo A (stateless per-minute A -> B -> C replay, `oasus-live` compose project in `deploy/live/`), guarded migration `P3_031` + rollback (D), `live-writer-login.sh` ops script, web / API 30 s live poll + `LIVE · provisional` badge (contract first), tests and gates of design section 8 (unit, scratch Postgres 18, WINDOW-EQUALITY 8.3, v1 parity 8.4).
- [x] OPERATOR O-3 (before runbook step 9.3): env Option A (binding today: the crypto_live env file via compose `env_file`, the superuser `myuser` password is visible through `docker inspect` of `oasus-live`, recorded in D-43) or Option B (filtered copy made by the operator).
- [x] OPERATOR O-2 (gate for step 9.10): external alert channel fed by a separate process (WP10 watchdog), or an explicit 'no push' acceptance recorded in D-43.
- [x] OPERATOR O-11 (before step 9.10): D-33 hold semantics (a) stateless resume or (b) held until operator action. Optional: O-12 pg_hba line for `oasus_live_writer`, O-13 `chmod 600` of the crypto_live env file (safe only with Option B).
- [x] VM runbook design section 9: every step = its own operator go (R16); serving switch off = rollback in seconds.
- [ ] Follow-ups: O-8 batch load of TD 12-01 .. the TD before go-live (page gap), O-10 P4 recompute job on `oasus.candle_m1`, O-5 deterministic `MC_id` before live Pipeline Data rows, O-6 fall-back hour (next 2027-11-07).
- [ ] After go-live: ETH SR levels (peth / aeth held on SR edge since 9 Dec 17:00 ET, low ~1500 < 1570.25; operator env values); 8.5 acceptance 2 h watch; image v0.1.1 with the smoke `--db` fix (A `69e5967`); fx INC-004.

## Gold-prod live program P1 (2026-12-13; `../deployment/PROGRAM-GOLD-PROD-LIVE.md`) - local DONE + pushed; G0..G3 answered 2026-12-13 (D-39..D-42); 108 + DB P0/P1 + backups APPLIED
- [x] DONE locally (commits in A, B, C, D; none pushed): D-27 causal SR switch + preview, D-28 time contract in A, D-33, D-34 (A / B / C / DB fail closed), D-35 (C), D-38 Python 3.13 (A / B / C), DB-SCHEMA-V2 + council fixes, council nits A-02 / A-03.
- [x] G0 answered (D-39 'Biarkan jalan'): crypto_live keeps running until P5; web D53 `b291804` drops the false 'paused' text (DEPLOYED as v0.1.26 2026-12-13 ~10:00 ET). Was: `crypto_live` is running again (`Up`, started 2026-12-13 05:40:44 ET, restart policy `no`; seen 08:38 ET) although D-31 recorded it stopped at 2026-12-12 20:13 ET. Stop it again or keep it until P5? The web D52 text 'Live engine paused' (`new_oasus_dashboard` `c4b00ef`, `web/src/config/live-engine.ts`) is wrong while it runs: decide before the next web release.
- [x] G1 DONE: 108 APPLIED 2026-12-13 ~08:55 ET (D-40), `sst` 2730, compare 0 diff. Was: go for sst migration 108 (runbook `../DEPLOYMENT-PLAN.md` top entry; backup md5 re-checked 08:38 ET = `41e8cbcb...`).
- [x] G2 answered (D-41): history stays month-end, causal only for live + shadow; no regen. Was: D-27 preview Q1-Q4 (`new_main_crypto/docs/test-reports/2026-12-13-d27-causal-sr-preview.md` section 6) and whether the 4 extra causal-only `Pink vGVA xPip` rows belong to the P2 preview.
- [x] G3 DONE (D-42): P0_001 / P0_002 (108 applied) / P1_010 / P1_011 APPLIED 2026-12-13 ~09:00 ET; nightly backup 01:30 ET + weekly restore drill (systemd user timers, `new_main_dashboard/docs/DB-SCHEMA-V2.md` section 9). sst load_run 2 (2730, = public.sst after 108) + v1 release 2 PUBLISHED 2026-12-13 ~09:23 ET (parity md5 equal); P1_012 guard hardening (G-01..G-06, council-reviewed) APPLIED ~09:47 ET. Next: Pipeline Data load (D-37), P3 API switch (P3_030 + env, own go), off-VM backup copy, move API off the superuser `myuser`. Was: go for DB-SCHEMA-V2 P0 / P1 on the VM (apply P0 before 108, or regenerate P0_002 after 108).
- [ ] Open code: D-28 time contract for B / C / web (X-TIME, = P3 O-9); C strict orphan mode for live (C-03, = P3 O-4); WEB-01 move `LIVE_ENGINE_PAUSED` into the behaviour table (after G0); DR-04 content guards in the 108 rollback (generator change, not a hand edit); CI runs on 3.13 after the push.
- [ ] Hub mirrors: `sync_workspace_docs.py --apply` + `--check` (the lead), then pushes after the operator's approval.

## Pink PostOA eGVA edge 9.5 inclusive + C AMB-167..170 (B P39 / D-24, OA-INC-24; `Progress/15-OCT-2026-LOCAL-DATA.md` section 16) - local DONE 2026-12-11 (package + migration 103 prepared), NOT applied on the VM
- [x] DONE locally 2026-12-11 (operator item 11, answer 'Approve, edge 9.5 inclusive'): B switch `pink_postoa_egva_lucid_edge` (tests RED first, 15 failed / 24 passed -> 39 passed), canonical Sept pbtc / Oct fxbtc / Oct peth regenerated (4 trigger rows + 15 label knock-ons), other 9 files byte-identical, sheet-validated Sept days untouched.
- [x] DONE locally 2026-12-11: C AMB-167..170 (items 12, 2/3, 10, 5/6; C `c84b5fa`), C rerun on the new canonical (Sept 881, Oct 732 rows), rows package `aqgta_pink_postoa_edge_20261211` (pbtc / fxbtc / peth, scratch), `sst` migration 103 (D `831091b`, 132 rows out / 131 in, scratch PostgreSQL compare 0 differences, audit 0 deviations).
- [ ] VM: rows reload `aqgta_pink_postoa_edge_20261211`, then `sst` migration 103, each with the operator's fresh go (R16). Runbook: `DEPLOYMENT-PLAN.md` top entry.
- [x] Operator answered 2026-12-11: '#setjoin' defaults -> "Print on every row (N=1 too)" (C `56080ca`, every row of the four families, N = 1 included; migration 103 regenerated, D `8ca4230`: 298 rows out / 297 in, +111 ` #setjoin=1` rows, simulation compare 0 differences, audit 0 deviations); item 10 note -> "Keep '{vGVA.btSP-9}'" (no glossary change). The 'to eGVA' exclusion was not asked this time (still the C default: no `#Set`, no `#setjoin`).
- [ ] Web: `SET_TOKEN` regex to accept ` #setjoin=N` (cosmetic: shown as a generic pill until then).

## nP-0SP AQH part on the pink normal xPip of the first MCEND close (B P38 / D-23, OA-INC-23; `Progress/15-OCT-2026-LOCAL-DATA.md` section 15) - local DONE 2026-12-10, NOT applied on the VM
- [x] DONE locally 2026-12-10 (operator 'Opsi A, label saja, termasuk abtc 2 Okt.'): B switch `mcend_np0sp_aqh_enabled` (tests RED first), canonical Oct abtc / fxbtc / fxeth regenerated (6 rows), Sept byte-identical, C Oct 727 -> 733 rows / Sept 881 identical, rows package `aqgta_np0sp_mcend_20261210`, migration 102 + scratch PostgreSQL 14 simulation, backup `sst_before_102_20261210.csv`.
- [ ] VM, each step needs the operator's fresh go (R16): rows reload `aqgta_np0sp_mcend_20261210` (guards on the live md5), then migration 102 (fresh backup must equal md5 `1fc358041a59c1f9636451576aba15a6`, dry-run 733 / 1884, apply, compare 0 differences). Runbook: `DEPLOYMENT-PLAN.md` top entry. After the VM apply sync the hub mirrors (the lead).

## InV-Qual.4a same chart only (C AMB-166; `Progress/15-OCT-2026-LOCAL-DATA.md` section 14) - local DONE 2026-12-10, NOT applied on the VM
- [x] DONE locally 2026-12-10 (operator 'hanya personal chart, tidak cek another chart', web row aeth 17 Oct 08:11): C flag `AMB_166_IQ4A_SAME_CHART_ONLY` (True), tests RED first, Sept 881 byte-identical, Oct 722 -> 727 rows (aeth 17 Oct 08:11 `pass InV #iSP` chain, abtc 17 Oct 09:22 `fail InV-Qual.3`), migration 101 + simulated backup `sst_before_101_20261210.csv`, scratch PostgreSQL simulation (100 then 101) 0 differences.
- [ ] VM, each step needs the operator's fresh go (R16), strictly after migration 100: fresh backup COPY (first 1873 lines md5 `ec582deb70f8ddcb65e0b26a26ccd5a5`, 1873 rows), dry-run, apply `101_update_sst_oct2026_iq4a_same_chart.sql`, `compare --max-cap` Oct 727 / Sept 881 = 0. Runbook: `DEPLOYMENT-PLAN.md` top entry. No Pipeline Data rows reload is needed for 101 (no B change).
- [ ] Open (operator): whether a same-chart personal tSP that was dePrio'd earlier should still count for 4a ('yes-historical'; kept as is). After the VM apply sync the hub mirrors (the lead).

## Pink vGVA xPip FSP / FrA route (B P37 / D-22; OA-INC-22; `Progress/15-OCT-2026-LOCAL-DATA.md` section 13) - local DONE 2026-12-10, NOT applied on the VM
- [x] DONE locally 2026-12-10 (operator 2026-12-09 'sama seperti logic biasanya FSP, FrA dan lainnya!'): B P37 / D-22 (commit `66c22b4`), canonical Oct peth (17 rows), C measured (Oct 721 -> 722: poly-ethusd 14 Oct 01:19 `FrA1-cMR AO`; Sept 881 identical; no C change), migration 100 + backup `sst_before_100_20261209.csv` + scratch PostgreSQL simulation 0 differences, peth rows package `aqgta_pinkvgva_route_20261209`, OA-INC-22.
- [ ] VM, each step needs the operator's fresh go (R16): (1) rows reload `aqgta_pinkvgva_route_20261209` (fresh scp copy of the live peth rows, md5 must be `f63a2ff1402a35818fee6fe31702d7b2`; `bash deploy.sh --dry-run`, then apply); (2) `sst` migration 100 (fresh backup COPY, md5 must be `ec582deb70f8ddcb65e0b26a26ccd5a5` else regenerate; dry-run, apply, `compare --max-cap` Oct 722 / Sept 881 = 0). Runbook: `DEPLOYMENT-PLAN.md` top entry.
- [ ] Open (operator): the pink vGVA MaxCap rule (Lucid 'by half' vs 'by 0 / void'; unchanged: AQ / 2); a Set Story row shape for the pink vGVA (C prints none; text / colour); after the apply sync the hub mirrors.

## fx candle holes (finding 2026-12-09; `Progress/15-OCT-2026-LOCAL-DATA.md` section 12) - nothing changed in data, `sst` or API
- [ ] **Operator 2026-12-09: 'gunakan saja langsung hardcode!, pastikan detection setelahnya tidak berubah!'**: hardcode the missing detections of the fxeth gap 16 Oct 16:53 .. 17 Oct 06:49 (last row before / first row after the hole) directly; rows from 06:49 on must stay unchanged. The CONTENT of the hardcode (which rows, from which evidence) is still to be decided with the operator; additive file like the seam gap fill (OA-INC-18), no canonical file overwritten, R13 incident + R16 go before any VM write.
- [x] DECIDED + DONE locally 2026-12-09 (operator: 'hardcode agar cmce di 06:55'): the content of that hardcode = the fxeth MC `9b6b902a` MCEND rows moved 17 Oct 09:48 -> 06:55 (OA-INC-21, section below); no gap rows are added.
- [ ] Real fx bars for fxeth / fxbtc: 16 Oct 21:00 UTC .. 17 Oct 10:33 UTC (boundary hole) and the weekends 2-4 Oct and 9-11 Oct (ET 17:00 .. 16:59). Ask the operator for a source; the rescaled Polygon proxy was measured against the live log and rejected (cross +-1 recall 0.66 / precision 0.37). With real bars: rerun A / B / C, dry-run, migration under R16.
- [ ] Decide the iSP rule at an unlabelled PreZone MCEND (fxeth 16 Oct 09:43 iSP is closed only at 17 Oct 09:48 by AMB-165 because the MC `9b6b902a` spans the hole).
- [x] Web D39 (`data gap` pill on MCs / rows hit by a candle hole, display only, decision in the web repo): DEPLOYED 2026-12-09 as web v0.1.21 (tag `v0.1.21`, commit `63410f8`; container `oasus-web:v0.1.21` healthy; `.release-previous` = v0.1.20). The gap itself is not filled (see the OA-INC-21 section below).

## fxeth cMCE hardcoded to 06:55 (OA-INC-21; `Progress/15-OCT-2026-LOCAL-DATA.md` section 12 update) - local DONE 2026-12-09, APPLIED on the VM 2026-12-09
- [x] DONE locally 2026-12-09: time-hardcode mode `row_earlier_mc` + month scoping + `gen_full_columns_csv.py --time-hardcodes-only` + `vm_pipeline_reload.py --time-moved` (tests first), hardcode row, canonical Oct fxeth (2 rows, time cell), C Oct 721 rows (1 row: fx-ethusd 0SP pink cMCE 17 Oct 09:48 -> 06:55), migration 099, rows package `aqgta_fxeth_cmce0655_20261209`, scratch PostgreSQL simulation 0 differences, OA-INC-21.
- [x] APPLIED 2026-12-09 (operator go, each step), in this order: (1) rows reload `aqgta_fxeth_cmce0655_20261209` (fxeth only; live md5 `e9594fb655b8491e4ca0c88ff54fedb8` -> `16e1413136f3b14e5690df1baf293f50`, 3329 rows -> 3329, 2 rows moved 17 Oct 09:48 -> 06:55; `deploy.sh` guards ok; backup `rows_backup_pre_aqgta_fxeth_cmce0655_20261209`, upload `upload_aqgta_fxeth_cmce0655_20261209`; the other five V5 files untouched); (2) `sst` 099 (backup `sst_before_099_20261209.csv` md5 `058e2707b6af66e892200cbf201a4e1f` = live before; dry-run `BEGIN..ROLLBACK` DELETE 1 / INSERT 0 1 / window 721 / total 1872, apply; after 1872 rows, exactly one row replaced (id 42107 -> 42125), `max_cap` rows 68, `compare --max-cap` vs C Oct 721 / Sept 881 = 0 differences; after-dump md5 `ec582deb70f8ddcb65e0b26a26ccd5a5`). Runbook: `DEPLOYMENT-PLAN.md` top entry.
- [ ] STILL OPEN (honest scope): the gap 16 Oct 16:53 .. 17 Oct 06:49 itself is NOT filled (fxbtc has the same 814-min hole, not touched); the MC end 06:55 is an operator decision (the live log has no MCEND line); real fx bars are still wanted (item above).
- [x] Hub mirrors synced (`sync_workspace_docs.py --apply` + `--check`) 2026-12-09 after the apply.

## cMCE label fix in B, MR 3 companion rows (B P36 / D-21; OA-INC-20) - local DONE 2026-12-09, APPLIED on the VM 2026-12-09
- [x] DONE locally 2026-12-09: B P36 / D-21 (commit `29d2442`), canonical B 5 files / 7 rows, C row-count pins (commit `359c260`; Sept 881 / Oct 721 rows), `sst` migrations 097 (Oct) and 098 (Sept) with simulation (0 differences), rows package `aqgta_cmce_mr3_20261209` (peth, pbtc, fxeth; 7 cells), OA-INC-20. Details `Progress/15-OCT-2026-LOCAL-DATA.md` section 11.
- [x] APPLIED 2026-12-09 (operator go), in this order: (1) rows reload `aqgta_cmce_mr3_20261209` (`deploy.sh --dry-run`, then apply); (2) `sst` 097 (dry-run, apply, `compare --max-cap` Oct 721 = 0); (3) `sst` 098 (fresh backup first, dry-run, apply, compare Sept 881 / Oct 721 = 0). Runbook: `DEPLOYMENT-PLAN.md` top entry.
- [x] Hub mirrors synced 2026-12-09 after the apply.

## Decision batch 2026-12-08 (pink vGVA label, AMB-161..164, AMB-165, web D37; OA-INC-19) - VM rows reload + 094 / 095 APPLIED 2026-12-08, 096 APPLIED 2026-12-09
- [x] DONE locally 2026-12-08: B D-20 (pink vGVA label), canonical Oct peth (1 row), C AMB-161..164 (Sept 879 / Oct 719 rows), web D37, migrations 094 / 095 (delta), peth rows package `aqgta_pinkvgva_20261208`, OA-INC-19.
- [x] APPLIED 2026-12-08 (operator go): VM rows reload `aqgta_pinkvgva_20261208` (peth, 1 cell), `sst` 094 then 095 (`sst` 1858 -> 1868; backup of the state after 095 `sst_before_096_20261208.csv`, md5 `8daefe1699c334f6ddd45c3eb9285403`). Web v0.1.19: see DEPLOYMENT-PLAN.
- [x] APPLIED 2026-12-09 (operator go, dry-run + commit, live == C output, 0 diffs): `sst` migration 096 (`096_update_sst_oct2026_amb165_isp_carry.sql`, C AMB-165: fxeth 17 Oct 09:48 `0SP pink cMCE #Set=1` `None` -> `#dePrio #iSP`; 1 group, 1 row out / 1 in, `sst` stays 1868, `max_cap` rows stay 68; prepared, simulated on a PostgreSQL 14 scratch copy, 0 differences vs C incl. Max CAP). Steps in `../DEPLOYMENT-PLAN.md` (top entry).
- [x] RESOLVED 2026-12-08: F-1 (fxeth 16 Oct 09:43 `Inversion-nP-1SP #iSP` never closed) by C AMB-165 (the iSP holder record crosses the day roll and ends at its own MC's 0.SP pink MCE, 17 Oct 09:48). The AMB-163 fxbtc 28 Sep 06:59 side effect (`fail IQ - {InV-Qual.1}`) and the two AMB-164 exceptions (HOLDER_ISO `{FSP.2-1}` without btSP, FrA-xPip `FHR-EZreg` takes) are ACCEPTED by the operator 2026-12-08.
- [ ] Open Blue findings (not approved to change): no Blue VA1 `>= 89.5p -> eGVA`; Blue vGVA MaxCap handling (B zeroes at AQ >= 10, Lucid voids >= 15p / divides by 2 at >= 9.5; 13 rows 10 <= AQ < 15 in Sept + Oct).

## Seam gap fill (OA-INC-18, APPLIED on the VM 2026-12-07)
- [x] DONE 2026-12-07 (operator go): VM rows reload `seam_gap_20261207`: build the package from a FRESH copy of the live rows files (`vm_pipeline_reload.py --canonical <sept> <oct> --gapfill data_source/rows_seam_gapfill_B --vm-dir <fresh copy> --out <dir> --tag seam_gap_20261207`), upload, `deploy.sh --dry-run`, `deploy.sh`; rollback = restore `rows_backup_pre_seam_gap_20261207` (see `15-OCT-2026-LOCAL-DATA.md` section 9). No sst migration, no canonical replacement.
- [ ] Decide later (not part of the fill): warm canonical Oct B / the 6 Sept first-day cycles (no data before 31 Aug) / month-end open cycles (aeth `7fdf23c8`, fxeth `f5d2f0c3`).


## VM steps of the 2026-12-04 batch (B P27 / P28, C AMB-155; added 2026-12-04, V-1..V-4 DONE 2026-12-04)
Applied under the user's "Go, reload VM (Rek.)" of 2026-12-04; each write after a read-only backup and a clean `BEGIN..ROLLBACK`
dry-run (`../DEPLOYMENT-CHECKLIST.md`, `13c`). Commits (all pushed to main): B `a1667b6`, A `930bd4b`, C `40a1ac4`; mirror syncs
new_main_dashboard `03e05b5`, new_main_aqset `3f5f9cb`, new_oasus_dashboard `df9104f`.

| # | Item | Status |
|---|---|---|
| V-1 | Pipeline Data reload #27 from the regenerated canonical B (OA-INC-12: 95 rows / 345 cells, 5 charts, fxbtc unchanged) | **DONE 2026-12-04**: tag `aqgta27_20261204`, changed rows abtc 2, aeth 16, fxbtc 0, fxeth 19, pbtc 25, peth 33 (95); md5 verified 6/6 (`11`) |
| V-2 | `sst` migration 086: Sept month window 31 Aug 17:00 .. 30 Sep 17:00 replaced from C on the new canonical B, 897 -> 876 rows | **DONE 2026-12-04**: C 876 = VM 876, 0 differences; 270 rows outside the window byte-identical to the backup; `sst` 1167 -> 1146 (`13`) |
| V-3 | `sst` migration 087: Max CAP backfill for the same window (`gen_sst_max_cap_backfill.py`, item D-7 below) | **DONE 2026-12-04**: 36 rows set, 9 InV (was 40 / 13); `verify` and `compare` 0 differences; `sst` stays 1146 (`13`) |
| V-4 | After V-1..V-3: log them in `13`, `11` and `../DEPLOYMENT-PLAN.md` section 2; commit B, C, A (canonical B + docs) and the hub mirrors | **DONE 2026-12-04**: logged; B / A / C and the mirrors committed and pushed (hashes above) |
| V-5 | Visual check of the new Sept rows on the dashboard by the operator (e.g. peth 26-27 Sep, 27 Sep 06:01 ET `invalid-nonPersonal-1.SP AQH xPip` (no `(after vGVA)` any more since D-18; live on the VM since reload `aqgta_p33_20261206`); abtc 26-27 Sep, 27 Sep 02:21 ET nMRE-Landing `#dePrio #iSP`) | open (operator) |
| V-6 | `pipeline/sept_runners/compare_vm_sept.py` has a stale `BASE` (the old HTTP `:3000` address; `:3000` is now the HTTPS v2 edge and the pipeline endpoint answers 401 without a login): point it at the current edge and add a login, then re-run it for #27 (verified by md5 only so far) | open (session) |

Later 2026-12-04: D-13 (B P29, every MR<n>+0 of the FrA route is an MR landing) is DONE: B `d6a1975`, canonical B regenerated in A `23cb5ae` (OA-INC-13), Pipeline Data reload #28 (tag `aqgta28_20261204`, abtc 13 + aeth 14 rows, md5 verified 6/6); C unchanged, so no `sst` migration (`sst` 1146, next migration 088). No open item was added; V-5 (the operator's visual check, which may include abtc 28-29 Sep 29 Sep 04:02 ET `FrA2-cMR AC | cMRE-Landing | regSVA`) and V-6 stay open.

2026-12-06 DONE (B D-18 / P33, operator: the StoryChar `invalid-<AQH label> (after vGVA)` lost ` (after vGVA)`): B `7ec4e74`, C `616d761`, A `a9ae151`; canonical B regenerated (7 rows: Sept 5, Oct 2, label cells only); VM Pipeline Data reload tag `aqgta_p33_20261206` (7 `AQGTAtype` cells, backup `rows_backup_pre_aqgta_p33_20261206`, md5 verified); no `sst` migration (C byte-identical, Sept 876 / Oct 713). C still reads the legacy tail until the hash-pinned frozen Oct fixture is refreshed. Open (web, report only): the doc comment of `pipeline-columns.ts` line 69 still quotes the old 46-character text.

## New dashboard `new_oasus_dashboard` (added 2026-11-27)
| # | Item | Owner |
|---|---|---|
| D-1 | P1 close-out: first GitHub CI run green; user approves the look on the fixture-mock screenshots (`bun run dev:mock` + `bun run screenshots`). The web cleanups and the market time basis fix (F-080) are DONE (2026-11-27). Start the deployment-PC session with `new_oasus_dashboard/docs/prompt/PROMPT-NEW-DASHBOARD-DEPLOY-PC.md` (planning: `new_oasus_dashboard/docs/deployment/`) | deployment-PC session in `new_oasus_dashboard` |
| D-2 | P2-P4: Set Story on the new FE against FastAPI, parallel run on VM `:3001`; every VM write user-run (R16, D11) | user + session |
| D-3 | D13 (deferred to the last session): rotate the DB password, create a SELECT-only role, close `:6544` / `:5050` / `:8000` / `:6379` | user |
| D-5 | v0.1.9 (2026-12-01): visual check of the Chart page (candles from `candles_m1`) and the Set Story Max CAP column with a real login | user |
| D-6 | v1 parity golden test is red because the VM `sst` drifted (1146 rows vs the 1159-row fixture snapshot); refresh the fixtures (D-4) when the user approves, unchanged by migrations 080-087 | session |
| D-7 | After re-loading a Sept day with `gen_sst_from_c.py`, re-run `gen_sst_max_cap_backfill.py` for that window (the generator writes 13 columns and no `max_cap`, `Progress/13c`) | session |
| D-4 | After every approved `sst` load: refresh the golden fixtures with `scripts/capture-fixtures.mjs` (read-only GET); `INDEX.json.snapshot` then holds the new totals | session |

## Priority 0 — 2026-10-27 hand-off (standalone repos)
| # | Item | Owner |
|---|---|---|
| 1 | **Rotate the `oasus-m0` SSH key** (a key file was committed to repo A history 540b824, deleted 78a8b65; repo is private, history keeps it). Then update `~/.ssh/config` on both laptops. | user |
| 2 | Decide: rewrite A history (force-push, destructive) or rely on rotation only | user |
| 3 | Laptop-2: dashboard source now in `new_main_dashboard`; run via Docker on free ports (3000 is taken there), `PIPELINE_ROWS_DIR` → repo A `data_source/rows_sept_nmc_newaq_full_B`, `PIPELINE_ALL_COLUMNS=1` | laptop-2 session |
| 4 | Provide oracle repos (`reference_*`, legacy `main_aqsingle`, ~1.1 GB, USB/zip, never GitHub) for Tier-2 tests (B 2775 pass) | user |
| 5 | Decisions for the 14 sheet diffs: cMCE beside postMCE marker; Set-level eGVA trigger order FXBTC→ABTC; PETH 00:44 preAQ 3.42 | user / Adrian |
| 6 | SSH to `oasusserver` from the main laptop returned `Connection refused` (port 22) on 2026-10-28 while HTTP :3000 = 200 — investigate (sshd / security group / key rotation) | user |

## Priority 1 — commit hygiene (things sitting on disk, not in git)

- [ ] **Sweep the F-077 poly-order fix in `new_main_crypto/` into a workspace commit.**
  The fix (guard-sort ascending in `static_npy_ohlc.bars()` / `probe_ref_may._build_ohlc`) is applied on disk and
  verified (May now byte-identical to ref2 on 4/6 pairs, identical-to-crash on the other 2 — see
  `docs/Progress/09-PARITY-RESULTS-CURRENT.md` §1.3). `new_main_crypto/` is manual-commit-only (guardrail G1:
  Claude never auto-commits it) — **only the user can commit it.** Why it matters: until committed, this
  correctness fix is one `git clean`/reset away from being lost. Next step: user reviews and commits
  `new_main_crypto/` when ready; Claude should not attempt to commit this directory even if asked to "commit
  everything" without an explicit carve-out confirmation.

- [ ] **~191 entries in the main workspace `git status` are uncommitted** (count as of 2026-07-25; recheck with
  `git status --short | wc -l` — it will have grown further from this session's own `docs/Progress/` and rule
  files, which is expected and fine to include in the next commit). Breakdown at last check: 111 new `docs/*.md`
  files (phase reports, System A/B/C architecture docs, `docs/REFACTOR-DOCS-AND-REPORTS/`), 40 `pipeline_runs/`
  derived artifacts (these are working data, not necessarily meant to be tracked — confirm with user before
  adding), untracked `dashboard/`, `docker/`, `pipeline_dashboard/` directories, a handful of modified tracked
  files (`CLAUDE.md`, `.claude/rules/main_crypto.md`, `docs/ECC/DECISIONS.md`, `docs/ECC/planning/main_crypto.md`,
  etc.), and one deletion (`docs/main_crypto/MASTER-PROMPT-OOP-REFACTOR.md`, superseded by the new doc set). Why
  it matters: the workspace's own R1 (mandatory auto-commit) is not being honored for this backlog. Next step:
  a dedicated commit pass, staging specific files (never `git add -A`), split into logical commits (docs vs
  dashboard tooling vs rule changes), explicitly excluding `new_main_crypto/`/`main_crypto/`/`main_aqsingle/`/
  `main_aqset/`/`reference_*` (nested/untracked-by-design repos, see `.claude/rules/non-negotiables.md` R13/R14).

---

## Priority 2 — stale documentation

- [ ] **`docs/ECC/planning/main_crypto.md` is STALE.** Its "Next 3 Sessions" section still describes Phase-4
  C1–C6 cycle-engine work (Session 112-era framing: FIX 2a/2b, `trace_track_creation.py`) with no mention of the
  `new_main_crypto` pivot or the frozen-since-2026-06-30 decision. Why it matters: a reader following this file
  literally would not know `main_crypto` is frozen and effort moved to `new_main_crypto`. Next step: rewrite the
  top of the file to state the frozen status up front, keep the Phase-4 detail as historical/reference material
  below a fold, and point to `docs/Progress/01-SYSTEM-A-main_crypto-legacy.md` / `02-SYSTEM-A-new_main_crypto.md`
  as the current-state view.

- [ ] **`docs/ECC/planning/main_aqsingle.md` is STALE.** Its "Next 3 Sessions" section still lists Session
  101-103 (P4 triple-key 5-col target) and a "Blockers/Deferred" table with `BLOCK-1..3`/`DEFER-1..2` that predate
  the cold-oracle gate (D-007), `main_aqsingle`'s F-062 100% result, and the entire `new_main_aqsingle`
  from-scratch rewrite (F-067..F-070, P0-P5 complete). Why it matters: same risk as above — a reader would miss
  that System B has TWO tracks now, both at 100% on their real gate. Next step: rewrite to reflect current
  status, point to `docs/Progress/03-SYSTEM-B-main_aqsingle.md` / `04-SYSTEM-B-new_main_aqsingle.md`.

---

## Priority 3 — known latent bugs (not gate-blocking, but real)

- [ ] **`reference_main_crypto2` (ref2) itself crashes at `mag_route.py:671` (`'AQ' in None`) in the
  beyond-crash tail region on fresh pbtc/peth May regens** (noted S124, 2026-07-03, "Secondary — NOT fixed, G1
  manual-commit"). This is a 3rd unguarded latent site in ref2 itself, distinct from the main F-061 crash sites
  (`Magroute :1287`, `F02RRTrack :363/375`). Why it matters: it's beyond the crash boundary so it does not affect
  any gate number (pre-crash rows are unaffected and match), but it means `new_main_crypto`'s "beyond-crash tail"
  output for pbtc/peth has no reference ground-truth to compare against at all for that region. Next step: no
  action required unless the crash boundary itself needs to move earlier; track only.

---

## Priority 4 — System C (`main_aqset`)

- [ ] **No recent session activity found** for `main_aqset` in the S120-125 window covered by this audit. Per
  `.claude/rules/main_aqset.md` it remains "designed & structured, NOT production-ready." See
  `docs/Progress/05-SYSTEM-C-main_aqset.md` for whatever narrative detail that file captures; if it has no
  concrete next-step beyond "not yet started," the honest next step is: System C work resumes only after System
  A/B parity work stabilizes further (it consumes System B's `aq_single_output`, which only recently got a
  Pydantic contract via `new_main_aqsingle` P5).

---

## Priority 5 — operational / dashboard

- [ ] **The dashboard backend is an ephemeral local process, not a persistent service.** Every prior session that
  served results on `:3000`/`:8000` (or the separate `pipeline_dashboard` stack on `:8801`/`:8800`) ran
  `uvicorn`/`vite` as a foreground or backgrounded local process that **dies when the session ends** — there is
  no supervisor (systemd/pm2/docker `restart: unless-stopped` is only configured for the *separate*
  `pipeline_dashboard/` docker-compose stack, not the `dashboard/` app used for the `new_main_crypto` +
  `new_main_aqsingle` combination). Why it matters: "the dashboard is live" is never true across sessions unless
  re-verified. Next step: see `docs/Progress/06-PIPELINE-INTEGRATION-AND-DASHBOARD.md` for the current
  (2026-07-25) rerun/reload status and exact restart commands; if a persistent dashboard is wanted, dockerizing
  the `dashboard/` app (mirroring `pipeline_dashboard/`'s `docker-compose.yml` with `restart: unless-stopped`) is
  the natural next step but has not been requested or done yet.

---

## Housekeeping note on this file

Items should be **removed** (not just checked off and left) once genuinely resolved, to keep this file a true
"what's open" view rather than an accumulating changelog — the changelog role belongs to `docs/ECC/PROGRESS.md`
and the per-track files (`01`–`06`). If an item needs to persist as historical record, move its final line into
the relevant per-track file's own history section instead of leaving it here.

## Cross-references

`docs/Progress/09-PARITY-RESULTS-CURRENT.md` (numbers behind the commit-hygiene caveats) ·
`docs/Progress/00-INDEX.md` (file map) · `.claude/rules/non-negotiables.md` (R1 auto-commit, R13/R14 untracked
repos, R15 this-file's-own update mandate) · `docs/ECC/planning/main_crypto.md`, `docs/ECC/planning/main_aqsingle.md`
(the stale files themselves).


## 2026-10-28 additions (laptop 2)
- [ ] **Rotate the key committed as `oasus-m0.pem`** (A commits 540b824 / 78a8b65, present in GitHub history); decide on history purge (owner approval needed).
- [x] **Step B1 not reproducible standalone** (machine path in `static_sr_config.py`). **Closed 2026-11-13** (A `52429f1`): no
  machine path left; `sr_config.py` is found via env `OASUS_SR_CONFIG_DIR`, then `data_source/sr_config/` (vendored copy, not
  committed yet), then `<workspace root>/pipeline_runs/may_2025_A_to_B/`; a clear `FileNotFoundError` otherwise. Vendoring the
  SR levels (96 ETH + 50 BTC) stays optional.
- [x] **Windows symlinks** (V5 placeholders -> empty replay). **Closed 2026-11-13** (fixed 2026-11-12, A `52429f1`):
  `gen_full_columns_csv.py` `source_file()`, `replay_A_into_B.py` `a_rows_file()` / `read_a_rows()` and `snap_b_state.py` read
  `<pair>_new_maincrypto.csv` when the V5 file is under 200 bytes (placeholders are 23-24 bytes) and refuse an input without rows
  (`../ECC/TROUBLESHOOTING.md` E-037).
- [x] **A tests need oracles.** **Closed 2026-11-13:** no test hardcodes `/Users/nurdin` any more; oracle-dependent tests skip
  without the references (`tests/_paths.py`); `py -3.10 -m pytest tests -q -p no:cacheprovider` = 456 passed, 119 skipped,
  0 failed (2026-11-13).
- [x] `pyproject.toml` (A) `build-backend` invalid. **Closed 2026-11-13** (fixed 2026-11-12): `setuptools.build_meta`.
- [x] Docs/deploy copies drifting between A, B and C. **Closed 2026-11-13:** workspace docs and shared rules are canonical in
  the hub and mirrored by `tools/workspace/sync_workspace_docs.py` (`--check` gate, no-data-loss guard; `../../.claude/rules/workspace-ssot.md`).

- [ ] Local dashboard compose publishes on `0.0.0.0`; bind to `127.0.0.1` (`"127.0.0.1:${FRONTEND_PORT}:80"`) if the laptop is on an untrusted network.

## 2026-11-12 additions (hand-off to another PC) — current open items
Deployment (details and recommendation in `../DEPLOYMENT-PLAN.md` section 4):
- [ ] 8-9 Sep: decide B-vs-sheet differences (abtc 22:11 general-preMCE, abtc eGVA trigger 23:58 vs 00:31, preAQ minute offsets, fxbtc 00:31 preAQ) and the fxbtc/abtc 01:53 vGVA 31.7p rows (their FSP / FrA rows are gone since AMB-120, 2026-11-13); then migration 047.
- [ ] AMB-118 confirmation; `{vGVA.btSP-12b}` name; G4-P02 rounding (2.76 -> 2.8 vs sheet 2.7); AMB-114 (FrA.PostZoneExpiration); 4-5 Sep reload from C (grammar consistency).
- [ ] 9-10 Sep sheet block incomplete; 10-30 Sep and 1-4 Sep have no sheet examples (phase D2 in the plan).
Security / repo hygiene (user decisions):
- [ ] Rotate the SSH key once committed as `oasus-m0.pem` (still open since 2026-10-27).
- [ ] Rotate the dashboard DB password (literal was in tracked files of `new_main_dashboard`, the `deploy/dashboard/` copies of A and B, and 34 files of `new_main_aqset`; redacted 2026-11-12/13, still in git history: DASH-INC-001, AQSET-INC-001).
- [ ] `new_main_aqset_story` commit 5d408ce has a Claude co-author trailer (R1): pushed 2026-11-12, kept and logged as `SETSTORY-INC-001` (`new_main_aqset_story/docs/INCIDENTS.md`); a rewrite would change the C commit ids cited by migrations 029-038 (user decision).
- [ ] `data_source/gsheet_packages_mvp/packages_mvp*.xlsx` in repo A contain personal journal tabs (tracked since 2026-10-27): untrack/replace?
- [ ] Add `"includeCoAuthoredBy": false` to `~/.claude/settings.json` on every PC (missing on the first laptop).
Resolved by the hand-off (2026-11-12): Windows symlink stubs (runner fallback), `docs/workspace` drift (hub + sync), machine paths in rules/docs/scripts (R17 pass), committed C->migration generator (`gen_sst_from_c.py`), VM backups tracked in the hub.
- 2026-11-13: `compare_all_sept.py` (local B vs sheet Single-Action list) = **255/275** on the current B output; classified
  (`04`, 2026-11-13 entry): the same 14 open diffs as 2026-10-28 + 6 sheet parts dropped by design by P18 rule 2 (EZreg-0
  landings FXBTC / ABTC 7 Sep 06:42, FXETH 8 Sep 02:56). Open user decisions stay those of Priority 0 item 5.
