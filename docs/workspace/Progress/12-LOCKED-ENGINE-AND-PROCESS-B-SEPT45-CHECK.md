# 12 — Locked engine decision + Process-B check (Sept 4–5 2026)

> Created 2026-10-18 (R15). Companion to `11-SEPT-2026-LOAD-AND-COMPARE.md`.

## 1. DECISION (user, 2026-10-18): LOCK `new_main_crypto` + `new_main_aqsingle`

The active production-candidate pipeline is **`new_main_crypto` (System A, ref2 lineage) + `new_main_aqsingle`
(System B)**. `main_crypto` + `main_aqsingle` is the legacy/frozen lineage (ref1) — kept only for comparison.

### Similarity: locked pipeline vs legacy pipeline (Sept 2026, 6 pairs, 11,274 locked-pipeline rows)
Harness: `sept_runners/compare_sept.py rows_sept_nmc_newaq rows_sept_mc_ab` (MC_id excluded).

| Metric | Value |
|---|---|
| Full CORE-row match (all 9 core cols identical) | **7.89 %** |
| Detection-time match, as-is | **38.19 %** (peth 92.04, pbtc 93.65; aeth 6.03, abtc 7.12, fxeth 4.78, fxbtc 6.07) |
| Detection-time match after best shift (amarkets −1h, poly 0, fx +2h) | 88–93 % |
| Row count ratio | legacy emits ~1.6–2.4x more rows |
| Locked pipeline vs LIVE server dashboard | **100 %** (11,274 rows, 0 cell diffs) |
| Legacy pipeline vs LIVE server dashboard | 7.89 % |

Cause: different time basis + engine lineage (ref1 vs ref2), not a load bug.

## 2. Process-B check, 4 Sep 17:00 → 5 Sep 17:00 (local, `rows_sept_nmc_newaq`)
User list: 58 lines (peth/pbtc/fxbtc/aeth/abtc; fxeth empty). AQ rounded half-up to 1 decimal.
Script: `sept_runners/check_b_sept45.py <rows_dir>` (expected list in `b_check_expected.py`).

| Result | Count |
|---|---|
| AQ value matches at the stated minute | **30** |
| AQ value mismatch | 2 — PBTC 00:41 (exp 1.1, no AQ row), PETH 10:22 (exp 0, no AQ value) |
| ABTC 11:06 (−0.3) | value matches but row is at **11:07** (1 min later; fxbtc 11:06 exact) |
| Lines with no AQ number (AO / FSP / cMCE / postMCE markers) | not AQ-verifiable |

Per-pair: PETH 6/7, PBTC 5/6 numeric, FXBTC 7/7 numeric, AETH 5/5, ABTC 6/7 (1 min off).

### Key finding: Single-Action LABELS are not produced
The replay (`tools/replay_A_into_B.py`, xlabels=[] ) leaves B state empty at the checked minutes:
`SingleType=None`, `Xpip=None`, `FrA=None`, `DomainAQ.FSP/AQHFlg=False`, `VA1num=None`. So preAQ / VA1 /
eGVA / FSP / FrA / AQH labels in the list **cannot be confirmed** yet; only the AQ numbers can.
Also `new_main_aqsingle` raises `IndexError` in `ZoneProcessor.check_zone02 → va_processor._to_hour`
(TpPdLtime without a time part) — peth 6 rows, aeth 31 rows in Sept; the pipeline swallows it (snap={}).
`snap_b_state.py <pair>` dumps the full B snapshot per row for the window.

## 3. Next
- Wire real xlabels/price context into the B replay, then re-verify Single-Action labels.
- Investigate the `_to_hour` IndexError in `new_main_aqsingle` (no code changed yet).

## 4. Local dashboard with ALL columns (2026-10-18)
- Data: `rows_sept_nmc_newaq_full/` (90 cols/pair) from `sept_runners/gen_full_columns_csv.py` = every
  `new_main_crypto` column (incl. cross/open/close/formula) + `AQnum_calc`, `SingleType`, `cCycle`, `B_error`
  + every flattened `new_main_aqsingle` snapshot field (`B_*`). Rows: peth 2262, pbtc 1922, aeth 1857, abtc 1700, fxeth 1819, fxbtc 1714.
- Dashboard (local only, server untouched): backend `PIPELINE_ALL_COLUMNS=1` returns all CSV columns (default unchanged);
  `PipelineDataPage.jsx` appends API columns beyond the base 13. Run: backend `PIPELINE_ROWS_DIR=<dir> PIPELINE_ALL_COLUMNS=1 .venv/bin/python -m uvicorn app.main:app --port 8000`, frontend `VITE_API_URL=http://localhost:8000 npm run dev -- --port 3000`; set page dates to 2026-09-01..2026-09-30.
- Finding: B_Xpip/VA1/FrA/SingleType/FSP/AQH/DomainName are **empty on all rows** → engine gets no price/xlabels context in replay. Populated: cCycle (Z1), GTAtype, vGVAFlag, route.type, cMC-id, MCMR.
- B errors (IndexError `_to_hour`): peth 6, aeth 31, fxeth 30 rows.

## 5. AQGTAtype / DomainName vs VM (read-only scp of /home/admin/dashboard2/data/rows/*.csv, 2026-10-18)
NOTE: the VM dashboard API returns only 11 columns (no AQGTAtype/DomainName); values come from the CSV files on the VM.
| Candidate vs VM (Sept 2026, 11,274 rows) | AQnum | AQGTAtype | DomainName |
|---|---|---|---|
| `new_main_crypto` alone (built-in AQ pass), `rows_sept_nmc` | 100% | **100%** | 100% (VM DomainName is blank on all rows) |
| `new_main_crypto` → replay → `new_main_aqsingle`, `rows_sept_nmc_newaq(_full)` | 100% | **2–6%** (peth 56/2262 …) | 100% (blank both) |
VM GTA values at the user's minutes line up with their labels (xpip-blue @PETH 1:42, sva_CME-blue @fxbtc/abtc 2:11,
frA-blue @6:03, fpfa-lt5 @AQH-xPip/FrA AC, sva_CME-pink @aeth cMR, GVAHit25Set-/FS-GVA @cMCE); local replay yields only "GVA-Post".
=> The replay layer (`replay_A_into_B`, xlabels=[]) is what loses GTAtype; it is NOT a new_main_crypto problem.
Correction to §1: "locked pipeline = 100% vs server" holds for CORE cols + AQnum for both variants, but AQGTAtype only for nmc alone.

## 6. VM download + "local is 100% from static files" proof (2026-10-18)
- Downloaded (read-only scp + GET) to `data_archive/sept_2026/vm_results/`: 6 `*_V5_maincrypto.csv` from `/home/admin/dashboard2/data/rows/`, `vm_dashboard_api_all.json`, `SHA256SUMS.txt`.
- CAVEAT: those VM CSVs were generated LOCALLY by running the server's engine code (ref2) on the archived HLOC and deployed to the VM on 2026-10-10 (not produced by the live `crypto_live` container). So "VM" = server-engine output on the same static data.
- Static-source proof: `main_crypto/datastatic` + `data_archive/sept_2026/raw_npy` npy match SHA256 manifest (24 files, 0 mismatch); with network sockets blocked (monkeypatched), pbtc A-stage (`gen_nmc_sept_csv.py`) and B-stage (`gen_full_columns_csv.py`) reran OK with 0 cell diffs (excl. per-run uuid cols). B/AQ is computed by `replay_A_into_B` purely from the A tracker rows (CSV) — no broker/API/DB calls.

## 7. preAQ single-action label + reload (2026-10-22)
- User rule: VA0 / positive close in the preAQ zone → label **"preAQ"**. Implemented in `new_main_aqsingle` (engine-side, snapshot key `SingleAction`; `data_temp()` untouched → P0 parity intact): `aq/processors/preaq_label.py` + wiring in `aq_single_engine.process()` (tracks MC first-seen from `row["MC_id"]`).
- Rule: `aq_num > 0` AND strict PreZone (17:00 < t < 01:00, SingleStory bounds; exactly 01:00:00 is NOT preAQ) AND MC started in the same 17:00-17:00 cycle day (an MC running at 17:00 = previous-day detection, waits for MCEND → no label). Verified: reproduces the user's 4–5 Sep list 8/8 (PETH 22:38/23:16/23:52/00:55, FXBTC 00:09/00:54, ABTC 00:09/00:54), 0 extra rows; month totals peth 80, pbtc 25, aeth 40, abtc 38, fxeth 43, fxbtc 36 (262).
- Tests: `tests/test_p6_preaq_label.py` (12) ; whole `new_main_aqsingle` suite 2689 pass (P4 parity test drops `SingleAction` as an augmentation key, like MCMR).
- Local dashboard data `rows_sept_nmc_newaq_full/` regenerated (93 cols): `AQGTAtype` = "preAQ" on those rows (original in `AQGTAtype_engine`), plus `SingleAction`. B now fed the pipeline's own `AQnum` (the accumulator's `compute_aq_num` returns 0.0 for CSV-replayed orders → B previously saw aq_num=0 everywhere).
- Known gaps: closes whose MC opened before the data start (3 aeth + 2 fxeth rows on 31 Aug/1 Sep) get no label (replay has no open order); `_to_hour` IndexError rows unchanged (peth 6, aeth 31, fxeth 30). Other single-actions (FrA/FSP/VA1/VA2/eGVA/cMCE…) are still NOT produced.
- Dashboard reloaded: backend :8000 `PIPELINE_ALL_COLUMNS=1`, frontend :3000; set dates 2026-09-01..30.

## 8. Live-server DB check for PBTC 0:41 "general-preMCE 1.1" (2026-10-23)
- R16 added (`.claude/rules/server-access.md`): `oasusserver` SSH authorized READ-ONLY by the user (SELECT/GET/scp-from only).
- Live DB `forex.poly_btc_result` retention: **min time 2026-09-25 01:17, max 2026-10-23 06:22 (2015 rows)** → 5 Sep 2026 is NOT in the server DB (also none in `_utcmin3`), so 1.1 cannot be confirmed/denied from the live DB.
- Pattern check on live data: `MCEND` + `void_F01` rows (e.g. 2026-10-22 05:26 `3xn2ndC | MCEND | void_F01`) carry NO aqnum / NO aqgtatype — same as local & VM PBTC 0:41. So the server engine itself emits no AQ on this row type; "general-preMCE 1.1" is not an engine output for that row (needs the user's definition/derivation).
- Table columns (28): pk,time,crossnum,mr,mc_id,entrytype,exittype,aqnum,aqgtatype,formula,action,ms_cbs_tppdl,cross_data,open,close,bid,ask,macd,signal,mdl,pdl,mdh,pdh,route,tppdlnum,tppdltime,aqsingledata,aqsingledataaqh.

## 9. TEST hardcode PBTC 5 Sep 00:41 AQnum=1.1 (local only, 2026-10-23)
`gen_full_columns_csv.py` `HARDCODE_AQ` forces AQnum=1.1 on that row (column `AQnum_hardcoded=1`). Result: the row shows `AQGTAtype=preAQ` / `SingleAction=preAQ` (positive AQ + PreZone + same-day MC), **not** `general-preMCE` — that label exists nowhere in the code (grep: 0 hits in new_main_aqsingle / new_main_crypto / reference_main_crypto2). A distinct `general-preMCE` rule (MCEND, PreZone, positive, no close?) must be defined by the user. TEST ONLY — remove the dict entry after.

## 10. general-preMCE label (2026-10-23)
- Definition (user): **general-preMCE = a preMCE that is NOT the #1-preMCE.** Source of "preMCE hit": Lucid doc "Horokono" (copy `7d4d5eba-…`, page 2 "Stage 5 :::: SetStory"): *"Prezone MCE hit — req. TpPdL SIM/post 17:00, req. cMCE pre 01:00"*; `g-preMCE`/`general-preMCE` appear only as Set-level counts (`Set=Nct`) gating `{p-offPre.RTQ-1…7}`; no textual definition exists (pages 5–6 are images, 6 of ~24 opened, none define it).
- Implemented (`new_main_aqsingle/aq/processors/preaq_label.py::pre_mce_label` + engine wiring, snapshot key `SingleAction`): `MR == 'MCEND'` in strict PreZone (17:00<t<01:00) of an MC started in the SAME 17:00-17:00 cycle day → `"general-preMCE"`; row-driven (also on the AO path); **overrides preAQ** on the same row. #1-preMCE rules (personal/non-personal 0.SP/1.SP AQH conditions) are NOT implemented → every preMCE is general for now (assumption).
- Verified on the six charts, Sept 2026: general-preMCE rows peth 29 / pbtc 14 / aeth 19 / abtc 19 / fxeth 21 / fxbtc 16 = equal to an independent pandas expectation (0 missing/extra). 4–5 Sep window: only **PBTC 00:41** (with the HARDCODE AQnum 1.1) → `AQGTAtype=general-preMCE`; preAQ rows unchanged (8). Month preAQ counts dropped by the MCEND closes now labelled general-preMCE (peth 80→74, pbtc 25→22…).
- Tests: `tests/test_p7_general_premce.py` (9); suite 2698 pass. Dashboard data `rows_sept_nmc_newaq_full/` regenerated (94 cols).
- Open: what makes a preMCE the "#1" one (needs the user's rule); the AQ 1.1 is still a hardcode (`HARDCODE_AQ` in `gen_full_columns_csv.py`).

## 11. Google Sheet "packages mvp" → tab "sept 2026" (2026-10-23) — ground truth for Single-Actions
- Source: gsheet `1jM9y2Qci_10NhSzMv9NMOxQhjvCiXC3nEEkoEEKxcyI` (read via the Google Drive MCP; connector authenticated by the user). Tabs: packages, march 24, may 25, single, SST, **sept 2026**, Nurdin Journal, MoM, Adrian Journal, Checklist. Local snapshot: `data_archive/gsheet_packages_mvp/` (`sept_2026_sheet.json` committed; the `.xlsx` exports are local-only — they contain personal journal tabs).
- `sept 2026` = 6 daily 17:00-17:00 blocks starting 4 Sep (4-5 … 9-10): columns Chart / Time / Single-Action / AQ (+ Legend, Status). NOTE: Sheets typed some AQ values as dates (1.10 → 1 Oct); decoded as `day.month`.
- Findings from the sheet: (1) `general-preMCE` and `preAQ` COEXIST at the same minute (e.g. FXETH 22:11 preAQ 1.3 + general-preMCE) — my earlier "general overrides preAQ" was wrong, fixed. (2) `#1-preMCE marker` always sits on the `preAQ turn eGVA trigger` row (PETH 22:21, FXETH 00:02, AETH 22:48) — cumulative preAQ per chart/day crosses 25p (doc: `|preAQ Sum >= 25p|`) → hypothesis: #1-preMCE = the preMCE where the eGVA trigger fires; all other preMCEs = general (NOT implemented). (3) PBTC 5 Sep 00:41 "general-preMCE 1.10": the next block has PBTC 23:34 `preAQ` 1.1 (our AQ 1.128) — the 1.1 may belong to that row (to confirm).
- Engine change: `SingleAction` = `" | "`-joined labels; general-preMCE emitted once per (MC, minute) on the MCEND tracker row, else on the MCEND close row; preAQ unchanged. Tests `test_p7` (10), suite 2699 pass.
- Score vs the sheet (`sept_runners/compare_sheet_sept.py`): **general-preMCE 11/11, preAQ 71/76** (AQ 1dp). The 5 misses: 1-min shifts / rounding (PETH 19:35 sheet 2.7 vs ours 2.76; FXETH 18:29 3.3 vs 18:28 3.25; FXBTC 22:11 7.5 vs 7.572) and one close missing in A (PETH 22:40). 19 local labels are not in the sheet (sheet incomplete for 9-9..9-10, plus the PBTC 00:41 hardcode's preAQ).
- Not yet covered by any label: FSP range, FrA1-4 AO/AC, nMRE/cMRE-Landing, regSVA, pink/Blue vGVA xPip, SB VA1, #1/#2-postMCE, cMCE, 1.SP cMCE, eGVA triggers, Legend/Status columns.


## 2026-10-28 - status pointer
Process-B label coverage is now judged by `compare_all_sept.py` (261/275 vs gsheet on 2026-10-28; 255/275 since P18 rule 2, `04` 2026-11-13); the "labels unverified" status in section 2 is superseded by `04-SYSTEM-B-new_main_aqsingle.md` (P15) and its 2026-10-28 entry.
