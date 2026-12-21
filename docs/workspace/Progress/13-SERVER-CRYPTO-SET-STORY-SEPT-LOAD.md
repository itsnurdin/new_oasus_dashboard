# 13 — Server "Crypto Set Story" (sst table): Sept 2026 loads (gsheet era 021-026, B script 025-028, System C 029+)

> Created 2026-10-23 (R15, R16). Chronological deployment log (newest at the end). Current procedure:
> `13c-SST-LOAD-FROM-SYSTEM-C-RUNBOOK.md`; gsheet-era SOP: `13b-*.md`; live state + next step: `../DEPLOYMENT-PLAN.md`.
> Path note (2026-11-12): `dashboard/backend/migrations/` below = `<ROOT>/new_main_dashboard/backend/migrations/`;
> `data_archive/server_backups/` and the old machine-local backup folder = `<ROOT>/new_main_crypto/data_source/sst_server_backups/`.


## 2026-11-25: migrations 073, 074, 075 - HC6 (7-8 Sep) + B D1-D4 from System C (APPLIED, user go "073 + 074 + 075")
- Inputs: canonical B of A `43dc329` (B `d35ca7f`: P18 rule 2 superseded, P25 EZreg / regSVA display, P26 blue VA2 AQH; HC6 Single Story
  + Set Story hardcodes), C `94c0d34` ({FHR-EZreg.3-2} SIM/before, RT Scan zones a holder landing in the minute by its pre-landing EZ phase).
- 073 7-8 Sep: 49 -> 58 rows, sst 1150 -> 1159 (backup `sst_before_073_20261125.csv` md5 79cb5ee9f967a994db2ed16b8c7479db). pbtc 8 Sep 02:55
  `Blue vGVA xPip #tSP-4` `pass RT / btSP {vGVA.btSP-7} / atSP {vGVA.atSP-2a} / pass interrupt - {FHR-EZreg.3-2}`; fxeth 01:50 `#tSP-3`
  `pass RTQ - {p-offPre.RTQ-3or6}`; fxeth 02:55 `FrA1-cMR AC` + `cMRE-Landing` + `regSVA #dePrio` `fail interrupt - {FHR-EZreg.3-2}`;
  pbtc 7 Sep 23:31 `general-preMCE #Set=2`; HC5 rows (peth 05:05 `2-postMCE`, aeth 03:05 / 03:22 / 08:02, pbtc FSP.2-1) gone.
- 074 17-18 Sep: 15 -> 16 rows, sst 1159 -> 1160 (backup `sst_before_074_20261125.csv` md5 fd5ba151cd96a43690ebd8277a82c7b1). peth 18 Sep 02:17
  `RT Blue VA2 normal xPip #Set=1` (no status) + `nP-0SP AQH xPip` `pass RT - {RT Scan}, fail RTQ - {nonP-0SP.RTQ}`; fxeth / aeth 05:24
  `eGVA #tSP-3` -> `#tSP-2`, fxbtc / abtc 10:27 `eGVA #tSP-5` -> `#tSP-4`.
- 075 29-30 Sep: 16 -> 17 rows, sst 1160 -> 1161 (backup `sst_before_075_20261125.csv` md5 4510b0ac6fb16b25e12fc5e28e861292). pbtc 30 Sep 04:59
  `RT Blue VA2 normal xPip #Set=1` + `nP-0SP AQH xPip` `pass RT, fail RTQ - {nonP-0SP.RTQ}`.
- Each: fresh backup, dry run (window / total rows, ROLLBACK), apply (`ON_ERROR_STOP`). Verify: `gen_sst_from_c.py compare` whole month C 891 =
  VM 891, 0 differences; `audit_sst_standard.py` (4 Sep .. 30 Sep) 0 deviations; `/api/v1/sst/grouped?date_filter=2026-09-08` 200.
  Pipeline Data reload #21 in the same session (`11-SEPT-2026-LOAD-AND-COMPARE.md`). Next migration: 076.

## What the page reads
`http://54.183.150.92:3000` → Crypto Set Story → backend `app/api/sst.py` → Postgres `forex.sst` (columns: timestamp, date, pair, story_action, type, zone, detection_zone, status, pips, aq_num, aq_type, action, glossary[]). Trading day filter = 17:00 UTC (D-1) → 17:00 UTC (D). Convention: one SQL migration per day (`dashboard/backend/migrations/0NN_*.sql`, DELETE day-range then INSERT).

## Day 4–5 Sep 2026 (done 2026-10-23)
- Source: gsheet "packages mvp" (`1jM9y2Qci_10NhSzMv9NMOxQhjvCiXC3nEEkoEEKxcyI`) tab `sept 2026`, block 1, **right-hand "Story-Actions" table** (the curated Set-Story, with `x.SET=N` counters, Legend, Status).
- Generator: `dashboard/backend/migrations/gen_sst_from_gsheet.py <block> <out.sql>` → `021_add_sst_sept4_sept5_data.sql` (28 rows: peth 7, pbtc 2, fxbtc 11, aeth 1, abtc 7, fxeth 0).
- Mapping: pair peth/pbtc/fxeth/fxbtc/aeth/abtc → poly-ethusd/poly-btcusd/fx-ethusd/fx-btcusd/amarket-ethusd/amarket-btcusd; `x.SET=N`→`#Set=N`; type from label (preAQ→preAQ, general-preMCE→preMCE, *MCE/cmce→cMCE, blue-vgva→Blue, SB/ShadowBlue VA1→shadowblue, Blue VA2→VA2, pink normal→pink/normal, AQH→AQH, FrA AO→FSP, FrA AC→FrA-n); detection_zone Prezone 17:00–00:59 / Postzone else; zone `Zone 1`; status = sheet Status or `None`; glossary = Legend text as one element; action `Action Close` iff AQ present. Sheet AQ typed as dates by Sheets was already decoded (the right table stores real text).
- Safety: backup `data_archive/server_backups/sst_before_sept_20261023.csv` (270 rows, sha256 `9412412a…`); dry-run inside `BEGIN … ROLLBACK` (DELETE 0 / INSERT 28); then `BEGIN … COMMIT`. Only Sept rows touched; May rows unchanged. Result: table 270 → 298 rows; API `GET /api/v1/sst/?date_filter=2026-09-05&zone=Zone 1` returns 28, `/sst/dates` lists 2026-09-04 / 2026-09-05.
- Rollback: `DELETE FROM sst WHERE timestamp >= '2026-09-04 17:00' AND timestamp < '2026-09-05 17:00';`
- Not touched: dashboard code/containers, any server script, CSV rows for Pipeline Data.

## Open
- Days 5–6 … 9–10 (blocks 2–6) not loaded yet (`gen_sst_from_gsheet.py 2 …`); block 6 in the sheet is incomplete.
- PBTC 5 Sep 00:41 "general-preMCE x.SET=1" carries AQ 1.10 as written in the sheet (see 12 §11: likely belongs to PBTC 23:34 of the next block — confirm).
- Type/aq_type/glossary mapping is by convention, not by a documented spec — adjust if the page shows any row wrongly.


## Update 2026-10-23 (2nd pass) — day 4–5 re-loaded to the May-2025 naming standard
- User asked to conform to the May 2025 reference (batch 9–14 May is the cleanest). Standard applied (generator `gen_sst_from_gsheet.py::expand`, rule-based, raises on unknown labels): `story_action` e.g. `general-preMCE #Set=N` / `ShadowBlue VA1 #Set=N` / `1-postMCE #Set=N` / `2-postMCE #Set=N` / `1SP cMCE #Set=N` / `RT pink normal xPip #Set=N` (+ own row `nP-0SP AQH xPip`) / `Blue-VA2-XPip to eGVA` / `(Personal-offPost)-AQH-xpip` (+ own row `Inversion`) / `InV FrAn-nMR AO|AC`; every cMCE-type row `Action Close` (no pips), FrA AO `Action Open`; glossary = tokens (`{X}` valid, `invalid-{X}` failed, e.g. `invalid-{nonP-0SP.RTQ}`, `invalid-{p-offPost.RTQ-1}`, `{InV-iSP.SIM-1a}`, `{vGVA.btSP-00}`); status short (`InV MaxCap +1.3p`, `dePrio #1 iSP-cC`).
- Decisions taken (user: "yes go"): `dePrio # tSP-cC` → `dePrio #1 tSP-cC` (pairs with `turn #1 tSP-cC` at the same minute — confirm); ABTC Inversion lost → `invalid-{InV-iSP.SIM-1a}`; PBTC 00:41 general-preMCE keeps pips 1.1 (sheet value; likely belongs to PBTC 23:34 next block — confirm); extra rows split like May.
- Applied: 32 rows (was 28 → 25 old rows would have remained because of a **generator bug: DELETE range used 00:00 instead of 17:00** — caught by the post-count (57), fixed, re-run `DELETE 57 / INSERT 32 / COMMIT`; dry-run `BEGIN…ROLLBACK` first). Table now 302 rows (270 May + 32 Sept 4–5). Backups: `data_archive/server_backups/sst_before_sept_20261023.csv` (270) and `…sst_before_sept45_standardize_20261023.csv` (298).
- Verified via `GET /api/v1/sst/?date_filter=2026-09-05&zone=Zone 1` → 32 rows. Rollback of the whole day: `DELETE FROM sst WHERE timestamp >= '2026-09-04 17:00' AND timestamp < '2026-09-05 17:00';`
- Next: blocks 2–6 (`gen_sst_from_gsheet.py 2 …`) after the user OKs the day 4–5 result; extend `expand()` for new labels (FSP range, cMRE/nMRE-Landing + regSVA, Blue vGVA xPip w/ eGVA trigger, 0.SP Blue MCE, 1.SP cMCE, #1-preMCE, general preMCE spelled with a space, etc.).

## Update 2026-10-23 (3rd pass) — status + personal naming corrected (user feedback)
- User: `status` must be only the short `#tSP`-style tokens — **never the word "turn"**; `(Personal-offPost)…` is wrong. Re-read May 2025 (270 rows): final statuses = `#tSP`, `#iSP`, `#dePrio`, `#eGVA`, `#isoeGVA`, `eGVA #tSP`; newest personal naming = `P-offPre AQH xPip` (9 May) → Sept uses **`P-offPost AQH xPip`**.
- Generator `norm_status()`: any `eGVA`+`tSP` → `eGVA #tSP`; `dePrio` → `#dePrio`; `iSP` → `#iSP`; `tSP` → `#tSP`; anything else (e.g. `InV MAXCAP +1.3`) → `None` (the MaxCap text is dropped, it is not a status in the May standard — tell me if it should live elsewhere).
- Re-applied (`DELETE 32 / INSERT 32`, dry-run first, backup `data_archive/server_backups/sst_before_status_fix_20261023.csv`): Sept 4–5 statuses now `None`×26, `eGVA #tSP`×2, `#dePrio`×2, `#iSP`×1, `#tSP`×1; 0 rows contain "turn" or "Personal-offPost". May rows untouched (270). 

## Update 2026-10-23 (4th pass, FINAL for 4–5 Sep) — audit vs May 2025 + "no data loss / rows equal to gsheet"
- Audit vs May 2025 (field by field): 24/32 rows match May patterns fully; 8 deviate only where May has no exact equivalent (decisions taken = my proposals): `RT pink normal xPip #Set=N` (analog of `RT Blue VA2 normal xPip`), `P-offPost AQH xPip` (analog of `P-offPre AQH xPip`, 9 May), `{vGVA.btSP-00}` and `{InV-iSP.SIM-1a}` kept (official terms in the sheet's Checklist tab), cMCE pips 2.7 kept as in the sheet.
- No-data-loss fixes: `1sp cmce` AQ **0.0 kept** (verifier caught it empty); `InV MAXCAP +1.3/+7.9` kept as glossary token `InV MaxCap +x.xp` (status stays token-only); `pass gate to {p-offPost.RTQ-1} fail RTQ …` → both `{p-offPost.RTQ-1}` and `invalid-{p-offPost.RTQ-1}`.
- Verifier `dashboard/backend/migrations/verify_sst_vs_gsheet.py <block> <db.csv> [mapping.csv]`: every sheet row has its DB row at the same pair+timestamp, AQ==pips, `x.SET=N`→`#Set=N`, no extra DB row except the 4 documented split rows, no "turn"/"Personal-offPost". **Result: PASS** (28 sheet rows → 32 DB rows). Per-row mapping: `data_archive/gsheet_packages_mvp/sst_sept45_row_mapping.csv`.
- Known, user-mandated, lossy-by-design: status numbers (`turn #1 tSP-cC`→`#tSP`, `turn eGVA #3 tSP-cC`→`eGVA #tSP`, `dePrio # tSP-cC`→`#dePrio`); original text is in the mapping CSV.
- Applied: backup `sst_before_final45_20261023.csv` (302 rows), dry-run ROLLBACK, `DELETE 32 / INSERT 32 / COMMIT`; May rows 270 untouched (count + backup compare identical). Final server rows: `data_archive/server_backups/sst_sept45_final_20261023.csv`.

## Day 5–6 Sep 2026 (done 2026-10-23) + standard clarifications
- User rulings: (1) `InV` = inversion detected before → `InV FrA…`; otherwise normal `FrA1-nMR AO` (no `FHR`); (2) split `FrAn AC | nMRE-Landing | regSVA` into 3 rows; (3) `FSP range` → one `FSP` row; (4) HC (`x.SET=1 --> HC x.SET=0`) = sheet value → `#Set=0`; (5) no word "Interrupt" → interrupted regSVA = `regSVA` + `#dePrio` + glossary `{SVA.3-1regSVA}`; (6) glossary `{X}` = pass, `invalid-{X}` = fail (no "pass"/"fail" words); (7) `#isoeGVA`; (8) 1SP cMCE etc. — **`#Set=N` = running count of that action per trading day across all charts** (rule recorded in `.claude/rules/sst-set-story.md`, CLAUDE.md, memory). Generator computes Set (placeholder → cumulative count) and cross-checks the sheet: all sheet `x.SET` agree with the rule except the 2 HC rows (kept as sheet).
- Applied `022_add_sst_sept5_sept6_data.sql`: backup `sst_before_sept56_20261023.csv` (302), dry-run ROLLBACK, `DELETE 0 / INSERT 32 / COMMIT`. Table 334 = 270 May + 32 (4–5) + 32 (5–6). Verifier on server rows: 5–6 PASS (23 sheet rows → 32 DB rows, 9 split rows); 4–5 still PASS; May unchanged.
- Open: PBTC 5 Sep 00:41 `general-preMCE` pips 1.1 (block 4–5) vs PBTC 23:34 `preAQ` 1.1 (block 5–6) — decide whether to blank the 00:41 value (would differ from the sheet).

## Day 6–7 Sep 2026 (done 2026-10-23)
- `023_add_sst_sept6_sept7_data.sql` (11 rows from 8 sheet rows). New mappings (May reference): `preAQ turn eGVA trigger` → `preAQ to eGVA` (status `eGVA #tSP`); `#1-preMCE marker x.SET=1` → `1-preMCE #Set=1` (type cMCE); the sheet's `[MR1]` tag is kept in the story (`RT pink normal xPip [MR1] #Set=3`) so nothing is lost (Set counting ignores the tag); `1.SP cMCE` → `1SP cMCE #Set=N`. All sheet `x.SET` agree with the per-day cumulative rule.
- Applied: backup `sst_before_sept67_20261023.csv` (334), dry-run ROLLBACK, `DELETE 0 / INSERT 11 / COMMIT`; table 345 = 270 + 32 + 32 + 11. Verifier on server rows: 6–7 PASS, 4–5 and 5–6 still PASS, May unchanged.

## Standardization pass over 4–5, 5–6, 6–7 (2026-10-23) — all rows now conform
- Independent audit of the 75 loaded rows found 8 glossary values in free text (`InV MaxCap +x.xp`, `MaxCap +0`, `interrupt fxbtc's regSVA`, `via peth`). User approved: all glossary values are `{…}` tokens → `{InV MaxCap +1.3p}`, `{InV MaxCap +7.9p}`, `{MaxCap +0}`, `{regSVA fxbtc}` (no word "interrupt"), `{via peth}`. User also asked to blank the pips on PBTC 5 Sep 00:41 `general-preMCE` (1.1 belongs to PBTC 23:34, next day) → `PIPS_BLANK` override (generator + verifier).
- New tool: `dashboard/backend/migrations/audit_sst_standard.py <rows.csv>` (status tokens, forbidden words, glossary `{}`/`invalid-{}` only, action Open/Close, zones, aq_num==pips, `#Set=N` recomputed per day across charts; documented HC rows reported separately). **Run it before AND after every load** (pre-load: dry-run `BEGIN; migrations; COPY (select…) TO STDOUT WITH CSV HEADER; ROLLBACK;` and audit that CSV).
- Applied in ONE transaction (backup `sst_before_standardize_all_20261023.csv`, 345 rows): `DELETE 32/INSERT 32, DELETE 32/INSERT 32, DELETE 11/INSERT 11, COMMIT`. Result: 345 = 270 May + 75 Sept; audit **0 deviations** (Set# rule: 25 rows OK + 2 documented HC `#Set=0`); verifier PASS for all three blocks; May rows unchanged.
- Incident: a zsh array-index slip while regenerating wrote the migration files to the wrong names (caught before any server write; files regenerated with explicit names and re-verified). Lesson: no shell-array indexing for file names — spell them out.

## Fix 2026-10-23: FXBTC 5 Sep 10:57 `P-offPost AQH xPip` was missing status `#iSP` (user-reported)
- Cause: the sheet has ONE combined row (`Personal-offPost AQH xPip InVersion …`, status `turn #1 iSP-cC`); when split into `P-offPost AQH xPip` + `Inversion` the status was put only on `Inversion`. Rule now: the status of the combined sheet row goes on BOTH split rows (May 6 precedent: `(nP-1SP)-AQH-xpip` and `Inversion nP-1SP` both `#iSP`). ABTC (no status in the sheet) stays `None`.
- Why the verifier missed it: it only checked AQ/Set. Added check (7) to `verify_sst_vs_gsheet.py`: every non-empty sheet Status must be present (normalized) on the PRIMARY DB row (not a split row); it now FAILS on the previously loaded state (proof) and PASSES after the fix.
- Applied block 4–5 only (backup `sst_before_isp_fix_20261023.csv`, dry-run+audit, `DELETE 32/INSERT 32/COMMIT`); 5–6 and 6–7 untouched; audit 0 deviations; all 3 verifier PASS; May unchanged. Open question: FXBTC 11:30 `InV FrA2-nMR AC` sheet status `… dePrio #1-iSP-cC` is loaded as `#dePrio` only — add `#iSP` there too?

## Fix 2026-10-23 (b): FXBTC 5 Sep 11:30 `InV FrA2-nMR AC` status → `#dePrio #iSP`
- User confirmed ("yes GO"): the sheet status `InV MAXCAP +7.9 dePrio #1-iSP-cC` carries both `dePrio` and `iSP` → two space-separated tokens `#dePrio #iSP` (May has two-token statuses such as `#tSP #5`). Rule is deliberately narrow: only dePrio+iSP combos; analogous `dePrio #N tSP-cC` rows (4–5 PETH 01:42 cMCE, 5–6 PETH 06:37 cMCE, 5–6 FXBTC 04:06 regSVA) remain `#dePrio` — **open question: should those also become `#dePrio #tSP`?** `audit_sst_standard.py` allows `#dePrio #iSP`.
- Applied block 4–5 only (backup `sst_before_isp1130_20261023.csv`, dry-run+audit, `DELETE 32/INSERT 32/COMMIT`); other days untouched; audit 0 deviations; verifier PASS ×3; May unchanged.

## Fix 2026-10-23 (c): 5–6 Sep glossary of 4 rows set exactly as the user specified
- PETH 04:06 `RT pink normal xPip #Set=5` → `{nonP-0SP.RTQ-3or3}`, `{SVA.3-1regSVA}`; FXBTC 01:21 → `{nonP-0SP.RTQ-3or3}`, `{AQH.btSP-1a}`; FXBTC 04:06 `regSVA` → `{SVA.3-1regSVA}`; ABTC 01:21 → `{nonP-0SP.RTQ-3or3}`, `invalid-{AQH.btSP-1a}`, `invalid-{InV-Qual.1}`.
- Rule derived (generator `rtq_tokens`): when the legend has `pass RTQ {X-3or3}`, the superseded `invalid-{nonP-0SP.RTQ}` and generic `{btSP}`/`invalid-{btSP}` tokens are not stored; no `interrupt`/`via` text; FXETH/AETH 03:02 (`fail RTQ fail RT-Scan`) unchanged.
- Applied block 5–6 only (backup `sst_before_gloss56_20261023.csv`, dry-run+audit, `DELETE 32/INSERT 32/COMMIT`). 4–5 and 6–7 content identical before/after; May unchanged; audit 0 deviations; verifier PASS ×3.
- Note: a mid-edit slip deleted `norm_status` from the generator (caught by the first test run, before any server write); `git checkout` was blocked, so the file was rebuilt from `git show HEAD:…` + the new edits.

## UI: pair order + Type 1 (Winners) moved to Forex page (2026-10-23) — prepared, NOT deployed to the server
- Finding: the server backend (`dashboard2-backend`, image from 2026-06-26) is an OLDER `sst.py` — `/api/v1/sst/grouped` returns pairs alphabetically (`ORDER BY pair`) → the UI order differs from the gsheet. Local source already has `PAIR_ORDER` (peth, pbtc, fxeth, fxbtc, aeth, abtc). Minimal patch for the server file: `dashboard/deploy/sst_pair_order.patch` / `sst_server_patched.py` (adds PAIR_ORDER + sorts `/grouped`).
- UI change (user: "halaman 1 type winner pindahkan ke halaman forex untuk sementara"): `dashboard/frontend/src/App.jsx` — Crypto Set Story now shows only Type 2 (Pairs; toggle removed); the Type 1 (Winners) component renders on the **Forex Set Story** page (temporary banner). `vite build` OK. Backup `App.jsx.pre_forexmove_20261023`; deploy copy `dashboard/deploy/App.jsx.forex_move`.
- Server `frontend/src/App.jsx` md5 == the local pre-change App.jsx (`35c09af0…`) → safe to replace.
- Deploy: `dashboard/deploy/deploy_server_20261023.sh` (md5 guards, file backups, image tags `pre_pairorder_20261023`/`pre_forexmove_20261023`, `docker compose up -d --build backend frontend`, post-check, rollback). Writing to the server (files/docker) was blocked by the permission classifier ("Remote Shell Writes") → user must run it or allow the rule. DB writes via psql were allowed earlier.

## DEPLOYED 2026-10-23 (by the user, via `dashboard/deploy/deploy_server_20261023.sh`) — verified read-only by Claude
- Server now runs: backend `sst.py` md5 `dbe3d3e0…` (pair order patch) and frontend `App.jsx` md5 `380828d5…` (Crypto Set Story = Type 2 only; Type 1 Winners on Forex Set Story). Containers `dashboard2-backend`/`dashboard2-frontend` rebuilt 2026-10-23 14:12–14:13 UTC; redis untouched.
- Backups on the server: `backend/app/api/sst.py.bak_20261023`, `frontend/src/App.jsx.bak_20261023`; previous images tagged `dashboard2-backend:pre_pairorder_20261023` (a421b8ee5d58) and `dashboard2-frontend:pre_forexmove_20261023` (7456e587e367).
- Verified: `/api/v1/sst/grouped?date_filter=2026-09-05` → pairs in order `poly-ethusd, poly-btcusd, fx-btcusd, amarket-ethusd, amarket-btcusd` (fx-ethusd has no rows that day) with 32 records; served JS bundle contains the Forex-page banner "Temporary: Type 1 (Winners)" and no longer the "Type 2 (Pairs)" toggle. Other endpoints still respond.
- Not changed: `/winners` ordering (still `ORDER BY pair`).


## Update 2026-10-28 - feedback on days 4-7 Sep: numbered tSP, failed-gate token, typed Inversion (+ same-minute order)
- Trigger: user review list (same-minute label order / tSP number order / gate-pass label / inversion type / glossary pass-fail). Check of the 75 loaded rows found: same-minute order is not deterministic on the page (API `/grouped` had no tie-break; 5 of 18 same-minute groups reversed, e.g. PETH 6 Sep 04:43 `FrA3-nMR AO | FrA2-nMR AC`), tSP numbers were dropped, a failed gate was stored as `{X}` AND `invalid-{X}`, the Inversion row had no type. User approved points 1, 2, 4, 5 ("yes"); point 3 ("mt data still show chart") was not understood by the user and is left open.
- Rules now (generator `gen_sst_from_gsheet.py`, tests `backend/migrations/test_sst_rules.py`, 6 pass): status carries the sheet's tSP sequence number - `#tSP-1`, `eGVA #tSP-3`; a blank sheet number stays `#tSP` / `eGVA #tSP`; `dePrio ... tSP-cC` rows stay `#dePrio` (open: `#dePrio #tSP-N`?). A failed RTQ is stored only as `invalid-{X}` (May template), never next to `{X}`. The type of an inversion is in **story_action** (not in the glossary), as in the sheet: `Inversion-P-offPost`.
- Applied 2026-10-28 (the user ran the write - the permission classifier blocked Claude's remote write; Claude did backup, dry-run and verification): backup `data_source/sst_server_backups/sst_before_tsp_20261028.csv` in repo A (345 rows, sha256 `C200185F...AB75A14`); dry-run `BEGIN...ROLLBACK` (`DELETE 32 / INSERT 32` x2, total 345, May 270); real run = ONE transaction with a count guard (blocks 1 and 2 = migrations 021, 022), `COMMIT`, `total_after 345`. Verified on the real rows: only 9 Sept rows differ from the backup, 66 unchanged, May (270) identical, verifier PASS x3, audit 0 deviations, API `/sst/` 32/32/11. After-state: `sst_after_tsp_20261028.csv`.
- The 9 rows: PETH 5 Sep 01:42 `#tSP-1`; FXBTC + ABTC 5 Sep 02:11 `eGVA #tSP-3` (the sheet has no `#2`, both rows say `#3` - kept as written); FXBTC + ABTC 5 Sep 10:57 `P-offPost AQH xPip` glossary only `invalid-{p-offPost.RTQ-1}` and `Inversion` -> `Inversion-P-offPost`; FXBTC 6 Sep 01:21 `#tSP-1`; PETH 6 Sep 04:06 `#tSP-2`. Rollback: restore those 9 rows from the backup CSV (or re-run the previous 021/022 from git history).
- Same-minute order (point 1): `sst.py` `/` and `/grouped` get `, id DESC` (`deploy/sst_server_patched_20261028.py`, `deploy/deploy_server_20261028_sst_tiebreak.sh`: md5 guard `dbe3d3e0...`, backup `sst.py.bak_20261028`, image tag `pre_tiebreak_20261028`, backend only). **DEPLOYED 2026-10-28 by the user** (the classifier blocked Claude's remote write; upload md5 and guard checked first): server `sst.py` md5 now `94d9a890...`, backup `sst.py.bak_20261028`, image tag `dashboard2-backend:pre_tiebreak_20261028`, backend rebuilt only (frontend/redis untouched). Verified read-only on the live API `/grouped` (5, 6, 7 Sep): all 18 same-minute groups now in sheet/insert order (before: 5 reversed), `/sst/` still 32/32/11, `/sst/dates` and `/sst/zones` fine. The backend container healthcheck still reads `health: starting` (old `requests`-missing bug, row 14 in 13b).
- Not loaded yet: blocks 4-5 (generator stops on `preAWQ` in block 4 and `Blue vGVA xPip` in block 5), block 6 has no Story-Actions in the sheet yet.

## Update 2026-10-28 (b) - template deep check: `[MR1]` removed from the pink-normal story name
- User: FXBTC 6-7 Sep `RT pink normal xPip [MR1] #Set=3` does not follow the template, and asked for a deep check of all action-story and glossary values. Template = May 2025 (cleanest batch 8-14 May: `RT Blue VA2 normal xPip #Set=N`, no sheet tag) + the earlier loads (4-5 and 5-6 Sep have no tag). Rule: the sheet's `[MRn]` tag is NOT stored in `story_action` (any pair, any block); the original text stays in the row-mapping CSV. Open question 3 in 13b section 8 is therefore answered ("dibuang"). The same fix applies to PBTC and ABTC 04:20 (all three rows had the tag).
- Deep check: new tool `backend/migrations/audit_sst_template.py` (vocabulary, type/aq_type/action per family, split-row completeness, FrA chains, glossary format and pass/fail pairs, status, pips, same-minute order) -> on the planned state 0 ERROR, 3 WARN (pink split status, see below). An independent reviewer (fresh agent, read-only) checked all 75 rows against the sheet and the May template: no new ERROR; its WARN/INFO items are listed under "Decisions pending".
- Migration 023 (PBTC, FXBTC, ABTC 6-7 Sep 04:20 -> `RT pink normal xPip #Set=3`) dry-run on the server: `DELETE 11 / INSERT 11`, only those 3 rows differ, `[MR` rows 3 -> 0, ROLLBACK. **APPLIED 2026-10-28 by the user** (`apply3.sql`: count guard 345 / 270 / 75, no `[MR` tag left, 3 rows `#Set=3`; `DELETE 11 / INSERT 0 11 / COMMIT`). Verified on the real rows: only those 3 rows differ from the previous state (72 unchanged), May 270 identical, verifier PASS x3, `audit_sst_standard` 0 deviations, `audit_sst_template` 0 ERROR / 3 WARN (pink split status, pending decision 2), API `/grouped` 5/6/7 Sep = 32/32/11 records with no `[MR` text. Backups in repo A `data_source/sst_server_backups/`: `sst_before_mr1_20261028.csv`, `sst_after_mr1_20261028.csv`. Rollback: re-run the old 023 from git history or restore the 3 rows from the backup.
- Decisions pending: (1) `dePrio ... tSP-cC` rows (PETH 5 Sep 01:42 cMCE blank number, PETH 6 Sep 06:37 `#2`, FXBTC 6 Sep 04:06 regSVA `#1`) stay `#dePrio` - add `#tSP-N`? (2) pink splits (FXBTC 01:21 `#tSP-1`, PETH 04:06 `#tSP-2`, ABTC 01:21 `#isoeGVA`): the `nP-0SP AQH xPip` row has `None`; the doc said "status on BOTH split rows" but only the AQH+Inversion pair does it (May precedent for pink = status on the primary row only) - copy to the AQH row or narrow the doc? (3) PETH 5 Sep 10:22 `1SP cMCE` carries pips `0.00` (sheet AQ `0.0`; all 9 May and the 5 other Sept `1SP cMCE` are blank) - keep or blank? (4) glossary MaxCap spelling: `{InV MaxCap +1.3p}` has the `p`, `{MaxCap +0}` does not - normalise?

## Update 2026-11-02 - AQH RTQ gates shown as `pass {X}` / `fail {X}` (user request) - APPLIED on the VM 2026-11-02
- Rule (user 2026-11-02, replaces the `invalid-{X}` gate rule of 2026-10-28): every AQH RTQ gate in the glossary as `pass {X}` / `fail {X}`, names as in the sheet (`{p-offPost.RTQ-1..3}`, `{p-offPre.RTQ-1..3}`, `{nonP-1SP.RTQ-1..3}`, sheet `{nonP-0SP.RTQ-..}`); placed on the AQH row (`nP-0SP AQH xPip`, `P-offPost AQH xPip`, `P-offPre AQH xPip`); pink row keeps btSP/IQ/SVA/RT Scan. Unnumbered `fail RTQ` -> `fail {nonP-0SP.RTQ}` (sheet gives no number). Standard: `.claude/rules/sst-set-story.md`.
- Code (dashboard repo, `backend/migrations/`): `gate_tokens()` + P-offPre mapping in `gen_sst_from_gsheet.py`; `gen_sst_glossary_update.py` (glossary-only UPDATEs, guarded by old glossary, one transaction); verifier check (8); both audits accept gate tokens and reject `invalid-` on gates. Tests 30/30 (after review fixes: gate state machine, stricter verifier check (8), bundle checks) (`test_sst_rules.py`, `test_sst_gates.py`, `test_sst_glossary_update.py`).
- `024_update_sst_sept4_to_sept7_aqh_gates.sql`: 22 rows (4-5 Sep 6, 5-6 Sep 10, 6-7 Sep 6), sha256 `1511bc2e...b1a2`. VM `sst` for 4-7 Sep = 021-023 exactly (75 rows, 0 diff) before the change.
- Checks: local Postgres restore of the full VM table (345 rows, identical) + 024 -> `verify_sst_vs_gsheet.py` PASS x3, `audit_sst_standard.py` Sept 12 -> 0 deviations, `audit_sst_template.py` 12 -> 0 ERROR (3 old T6 WARN unchanged); re-run aborts and rolls back. VM dry-run (BEGIN ... ROLLBACK): 22/22 matched, VM unchanged.
- Backup (read-only COPY): `new_main_crypto/data_source/sst_server_backups/sst_before_024_20261102.csv` (345 rows, sha256 `431f81ec...7553`). Apply: `deploy/deploy_server_20261102_sst_aqh_gates.sh` (needs fresh approval, R16).
- Day 7-8 Sep (block 4) has the first `Personal-offPre AQH` (FXETH 8 Sep 01:50): mapping ready (`fail {p-offPre.RTQ-3}`, `pass {p-offPre.RTQ-3or6}`), day not loaded.

- **APPLIED 2026-11-02 14:10 UTC** (user: "go apply 024 ke VM"): bundle OK - VM backup `/home/admin/sst_backups/sst_before_024_20261102T141023Z.csv` (345 rows), 12 gate tokens pass/fail, 0 old-style, 345 rows. Read-only re-check: VM 4-7 Sep = 021-023 + 024 exactly (75 rows, 0 diff), `verify_sst_vs_gsheet.py` PASS x3, `/api/v1/sst/` shows the 12 gate tokens.

## 2026-11-02 (b) - Set Story Sept 2026 from the B script output (migration 025, APPLIED)
- User: Set Story "pure dari script" - no gsheet, no System C, no Set-Story logic. Generator `backend/migrations/gen_sst_from_b_output.py` (tests `test_sst_from_b.py`): each B `SingleAction` label part -> one `sst` row (story = label, pips/aq_num = row AQnum, status `None`, glossary empty, no `#Set`, detection Prezone/Postzone; FrA AO = Action Open).
- Window: 1 Sep 00:00 - 4 Sep 17:00 and 7 Sep 17:00 - 1 Oct 00:00 (the gsheet days 4-7 Sep = migrations 021-024, 75 rows, kept). Sheet blocks 4-6 were not loaded (block 6 has no Set-Story table; script replaces them).
- `025_add_sst_sept_from_b_script.sql`: 1,193 rows (peth 253, pbtc 206, fxeth 203, aeth 195, abtc 184, fxbtc 152); insert-only, aborts if the window holds rows. Local restore test + VM dry-run (ROLLBACK) 345 -> 1538.
- Applied with `deploy/deploy_server_20261102_sst_from_b_script.sh`: backup `/home/admin/sst_backups/sst_before_025_20261102T150947Z.csv` (345 rows), after 1,538 rows, 4-7 Sep still 75. VM rows = B output 1,193/1,193 (0 diff). API `/api/v1/sst/?date_filter=2026-09-08&pair=fx-ethusd` = 11 rows.
- Note: a label that shares a close row (e.g. `#1-postMCE marker`) carries that row's AQ (pure row data).

## 2026-11-03 - Set Story 4-7 Sep: btSP pass/fail, no nonP-0SP gates, p-offPost pass-then-fail (migration 026, APPLIED)
- User rules: btSP/atSP results `pass {X}` / `fail {X}`; `nP-0SP AQH xPip` carries no gates; a reached-then-failed gate shows `pass {X}` then `fail {X}` (FXBTC/ABTC 5 Sep 10:57). Standard: `.claude/rules/sst-set-story.md`.
- `026_update_sst_btsp_gates_pass_fail.sql`: 15 glossary-only UPDATEs (4-5 Sep 5 rows, 5-6 Sep 7, 6-7 Sep 3). Local restore of the VM table + 026: verify PASS x3, audits 0 deviations, re-apply aborts. VM dry-run OK, then applied with `deploy/deploy_server_20261103_sst_btsp_gates.sh` (user: "implement show di VM"): backup `/home/admin/sst_backups/sst_before_026_20261102T182827Z.csv` (1538 rows), post-check 4 RTQ pass/fail / 3 btSP pass/fail / 0 nonP-0SP gates / 0 old btSP / 1538 rows.
- API check: FXBTC 5 Sep 10:57 `P-offPost AQH xPip` = `pass {p-offPost.RTQ-1}`, `fail {p-offPost.RTQ-1}`; PETH 5 Sep 01:42 = `pass {vGVA.btSP-00}`; AETH 5 Sep 01:54 and PBTC 5 Sep 10:38 `nP-0SP AQH xPip` glossary empty; verify_sst_vs_gsheet PASS x3 on the VM rows.

## 2026-11-08 - sst delta from the B script (migration 027, APPLIED) + Single Story reload #8
- User ('yes update VM single dan sst'): B P13b/P13c/P19 (Blue VA1 not re-run after a void VA2, `invalid-RT Blue VA2 normal xPip`, VA2 xPip alone >= 10p = Set-eGVA, Personal-offPost AQH xPip) and the sheet day 7-8 hardcodes (PETH 8 Sep 02:03 AQ 5, FXETH 8 Sep 08:14 AQ 6; repo A `single_story_hardcodes.csv`).
- `gen_sst_b_delta.py` (new; tests `test_sst_b_delta.py`) builds ONLY the rows that changed between two B outputs: `027_update_sst_p13b_p19_from_b_script.sql` = -15 / +14 rows (1527 -> 1526), one transaction, count guards, each removed row deleted by id (abort if missing). `gen_sst_from_b_output.py` now knows `invalid-RT Blue VA2 normal xPip`.
- VM `sst` Sept is the B-script load (025), NOT System C output; 4-7 Sep stay the gsheet rows (64 rows after the 11-04 change). 112 rows still carry the old `InV FrA..` prefix that B withdrew (B 1de0179): NOT touched, pending a decision.
- Backup (read-only COPY) `new_main_crypto/data_source/sst_server_backups/sst_before_027_20261108.csv` (1527 rows, sha256 `5D3CC5AB...F8B4F`). Dry-run BEGIN..ROLLBACK first (15 removed / 14 added, table unchanged), then applied. Verified: May 270 identical, 4-7 Sep identical, removed 15 / added 14, API `/sst/` shows the new rows. Restore: re-insert the 15 removed rows from the backup and delete the 14 added (preview CSV lists both).
- Single Story CSVs on the VM (6 files, md5 guards, backup `/home/admin/dashboard2/data/rows_backup_pre_p19_20261108/`): `AQGTAtype` PETH 8 Sep 02:03 = `Personal-offPost AQH xPip | #2-postMCE marker`; `AQnum` PETH 5, FXETH 6 on the two hardcoded rows. Restore: `cp -a .../rows_backup_pre_p19_20261108/. /home/admin/dashboard2/data/rows/`.

## 2026-11-08 (b) - `InV` prefix is a System C result: stripped from the B-script rows (migration 028, APPLIED)
- User: `InV` = Inversion active = a System C result, not a B label. Lucid Flowchart.InV (`sNZNj._jfGYq` -> `.6ZNYxwUlLxc` -> `n.ZN.pO~RhPI` [FSP.InV] -> `4d0NNsBQhXsI` [FHR.InV-1]): an InV FrA exists only after an AQH turned the chart iSP (max InV FrA1/FrA2).
- Check of the 116 Sept `InV FrA` rows on the VM against the C engine: 20 active (iSP: fxbtc 5 Sep, fxeth 8 Sep, pbtc 15 Sep, abtc 27 Sep, abtc 28 Sep), 4 beyond FrA2, 92 with no iSP. C bug fixed (C 1d31341): the feed flag (AQH type is personal) alone printed InV; now `storyline.inversion_entered`.
- `028_strip_inv_prefix_from_b_script_rows.sql`: 112 B-script rows renamed (`InV FrA..` -> `FrA..`), count guards 112 / 1526, one transaction; the 4-7 Sep gsheet rows (incl. fxbtc 5 Sep InV FrA) and May 2025 untouched. Backup `new_main_crypto/data_source/sst_server_backups/sst_before_028_20261108.csv` (1526 rows, sha256 `0C47DB56...93DE2`). Dry-run ROLLBACK first. After: VM B-script window == generator(B now), 0 diff. Restore: re-add `InV ` to the 112 rows listed by diffing against the backup.
- InV rows of the Set Story (System C output, 20 rows) are NOT loaded into the VM `sst` (it holds the B script).

## 2026-11-10: migration 029, Set Story 5-6 Sep from System C with the sheet counter hardcodes
- User: blue `--> HC x.SET=0` cells are counter hardcodes; the script output must equal the sheet; nothing hidden; `{MaxCap +0}` kept (sheet omission). Approved the VM update.
- C (`new_main_aqset_story` 9ee3222) reads repo A `set_story_hardcodes.csv` (381be69): pbtc 6 Sep 01:08 ShadowBlue VA1 and 03:44 0SP Blue cMCE, 1 -> 0. fxbtc then wins btSP at 01:21 and the tSP story rows appear.
- `029_update_sst_sept56_from_c_hc_counter.sql` (+ `.preview.csv`): window 5 Sep 17:00 - 6 Sep 17:00, 21 rows (ids 4197..4217) replaced by 41 rows; `sst` 1526 -> 1546. Guards: window count, ids, total.
- VM procedure: read-only COPY backup `new_main_crypto/data_source/sst_server_backups/sst_before_029_20261110.csv` (1526 rows, md5 98B69339...), dry-run `BEGIN ... ROLLBACK` (41 / 1546, then 21 / 1526 again), apply with ON_ERROR_STOP, verify.
- Verified: all 32 sheet rows (kolom kanan) are in the VM window; 9 extra engine rows (abtc FSP/FrA1 5 rows, plain cMCE fxbtc 05:28, abtc 05:57, fxeth and aeth 08:36) are not in the sheet; other days unchanged (1505 = 1505); `/api/v1/sst/grouped` answers 200.
- Not loaded: 19 Sep amarket-ethusd 05:25 (AMB-110 changes it in C output; no sheet to check).

## 2026-11-10: migration 030, Set Story 6-7 Sep from System C
- User: the sheet leaves the tSP number blank (`eGVA #tSP`) and omits the plain cMCE rows; the engine output is right ("gsheet kurang menambahkan"). Approved the VM update.
- `030_update_sst_sept67_from_c.sql` (+ `.preview.csv`): window 6 Sep 17:00 - 7 Sep 17:00, 11 gsheet-loaded rows (ids 1779..1789) replaced by 14 rows of C (9ee3222): the same 11 with `eGVA #tSP-1` instead of `eGVA #tSP`, plus plain cMCE pbtc 07:56, fxbtc 09:12, abtc 09:15; `sst` 1546 -> 1549.
- Procedure: read-only COPY backup `new_main_crypto/data_source/sst_server_backups/sst_before_030_20261110.csv` (1546 rows, md5 54857D35...), dry-run ROLLBACK (14 / 1549, then 11 / 1546), apply with ON_ERROR_STOP, verify: VM window identical to C output, other days 1535 = 1535, `/api/v1/sst/grouped` 200.

## 2026-11-10: migration 031, RTQ gate token on the nP-0SP AQH rows of 5-6 and 6-7 Sep
- User: an `nP-0SP AQH xPip` row must show its RTQ result ("jangan ada label missing"); reverses the 2026-11-03 rule. C (new_main_aqset_story b1d7fbf, c88a526) prints the passed gate alone (`pass {nonP-0SP.RTQ-3or3}`) or one unnumbered `fail {nonP-0SP.RTQ}`.
- `031_update_sst_sept57_nonp0sp_rtq_glossary.sql` (+ `.preview.csv`): glossary only, 8 rows by id with an old-value guard: 5-6 Sep fxbtc / abtc 01:21 and peth 04:06 `pass {nonP-0SP.RTQ-3or3}`, fxeth / aeth 03:02 `fail {nonP-0SP.RTQ}`; 6-7 Sep pbtc / fxbtc / abtc 04:20 `fail {nonP-0SP.RTQ}`. The other 47 window rows already equal the C output. `sst` stays 1549.
- Procedure: read-only COPY backup `new_main_crypto/data_source/sst_server_backups/sst_before_031_20261110.csv` (1549 rows, md5 10E42C2F...), dry-run ROLLBACK (8 updated, then 8 empty again, 1549), apply with ON_ERROR_STOP, verify: only the 8 ids changed, the 55 window rows equal the C output, `/api/v1/sst/grouped` 200.

## 2026-11-11: migration 032, Set Story 5-6 Sep glossary pass / fail (no invalid-)
- User 2026-11-10: every outcome token is `pass {X}` / `fail {X}`, the `invalid-` prefix is gone (Lucid words are pass / fail, Win / Lose); only `{MaxCap +V}` / `{InV MaxCap +Vp}` stay plain. Interrupter that takes = pass, holder that loses = fail. Rules: `.claude/rules/sst-set-story.md` (update 2026-11-10), System C `docs/spec/examples/sst_naming_standard.md`.
- `032_update_sst_sept56_glossary_pass_fail.sql` (+ `.preview.csv`): glossary only, 5 rows by id with an old-value guard: abtc 01:21 `fail {InV-Qual.1}` (was `invalid-`), fxeth / aeth 03:02 `fail {RT Scan}` (was `invalid-`), peth 04:06 `pass {SVA.3-1regSVA}`, fxbtc regSVA 04:06 `#dePrio` `fail {SVA.3-1regSVA}`. `sst` stays 1549.
- Procedure: read-only COPY backup `new_main_crypto/data_source/sst_server_backups/sst_before_032_20261111.csv` (1549 rows, md5 ED2F080B...), dry-run ROLLBACK (5 updated, then 3 invalid- rows again, 1549), apply with ON_ERROR_STOP, verify: only the 5 ids changed, the 41 rows of 5-6 Sep equal the C output, `/api/v1/sst/grouped` 200.
- `audit_sst_standard.py`: the C-loaded trading days 5-6 and 6-7 Sep are checked with the new grammar (outcome `pass/fail {X}`, plain MaxCap only); 0 deviations there (before 032: 5). The other days keep the old grammar check (443 deviations, unchanged, mostly B-loaded rows without `#Set`).

## 2026-11-11: migration 033, `pass {AQH.btSP-2}` on 5-6 Sep peth 04:06; 6-7 Sep validated
- User: the btSP result must show (`pass {btSP..}`). System C AMB-115 (Lucid JItaP1DVCZmL `{AQH.btSP-2}`): peth 04:06 hits strict-before the 1st Winner fxbtc's cMCE (05:28) and fxbtc has its FrA1 hit (02:42) -> atSP-currChart.
- `033_update_sst_sept56_btsp2_pass.sql` (+ `.preview.csv`): id 4308 glossary `pass {SVA.3-1regSVA}` -> `pass {AQH.btSP-2}`, `pass {SVA.3-1regSVA}`; guarded old value; `sst` stays 1549. Backup `new_main_crypto/data_source/sst_server_backups/sst_before_033_20261111.csv` (md5 C1E399FB...), dry-run ROLLBACK, apply, verify: only id 4308 changed, 5-6 (41) and 6-7 (14) windows equal the C output, `/sst/grouped` 200, audit 0 deviations on 5-7 Sep.
- 6-7 Sep validated against the sheet (G3): 11 sheet rows all present; differences = `eGVA #tSP-1` vs sheet `eGVA #tSP` (AMB-58) and the 3 plain cMCE rows (pbtc 07:56, fxbtc 09:12, abtc 09:15), both accepted by the user on 2026-11-10. No VM change needed for 6-7.

## 2026-11-11: migration 034, no `fail {RT Scan}` on 5-6 Sep 03:02
- User: `fail {RT Scan}` on the pink row is the same fact as the AQH row's `fail {nonP-0SP.RTQ}` (RT scan = RTQ). System C AMB-116.
- `034_update_sst_sept56_drop_rt_scan_token.sql` (+ `.preview.csv`): ids 4297 (fxeth) and 4299 (aeth) `RT pink normal xPip #Set=4` glossary `fail {RT Scan}` -> empty; the AQH rows keep `fail {nonP-0SP.RTQ}`. Backup `new_main_crypto/data_source/sst_server_backups/sst_before_034_20261111.csv` (md5 8F5F2778...), dry-run ROLLBACK, apply, verify: only the 2 ids changed, total 1549, 5-6 (41) and 6-7 (14) windows equal the C output, `/sst/grouped` 200.

## 2026-11-11: migration 035, RT Scan pass / fail on 5-6 and 6-7 Sep
- User: RT Scan is its own stage (Lucid 'RT-anoChart detection Scan', class boxes); the box Win / Lose decides `pass {RT Scan}` / `fail {RT Scan}`. Reverts 034's removal. System C AMB-117.
- `035_update_sst_sept57_rt_scan_pass_fail.sql` (+ `.preview.csv`), glossary only, 8 pink rows: 5-6 Sep 01:21 fxbtc / abtc `pass {RT Scan}` (Draw), 03:02 fxeth / aeth `fail {RT Scan}` (Lose {FHR.3}), 04:06 peth `pass {RT Scan}` (Win); 6-7 Sep 04:20 pbtc / fxbtc / abtc `pass {RT Scan}` (CSP Share eGVA, RTQ then fails). Backup `new_main_crypto/data_source/sst_server_backups/sst_before_035_20261111.csv` (md5 CF69A432...), dry-run ROLLBACK, apply, verify: only the 8 ids changed, total 1549, the 55 rows of 5-7 Sep equal the C output, `/sst/grouped` 200, audit 0 deviations on 5-7 Sep.

## 2026-11-11: migration 037, action label before every glossary tag (5-6 Sep); 036 (7-8 Sep) prepared
- User: every outcome token names its action: `<pass|fail> <ACTION> - {tag}`, e.g. `pass RTQ - {nonP-0SP.RTQ-3or3}`, `pass btSP - {AQH.btSP-2}`, `pass interrupt - {SVA.3-1regSVA}`, `fail RT - {RT Scan}`, `fail IQ - {InV-Qual.1}`. System C d55181d (`tokens.action_of`).
- `037_update_sst_sept56_glossary_action_label.sql` (+ `.preview.csv`): glossary only, 11 rows of 5-6 Sep (ids 4289-4292, 4297-4300, 4308-4310). Backup `new_main_crypto/data_source/sst_server_backups/sst_before_037_20261111.csv` (md5 9ACA94B2...), dry-run ROLLBACK (11 labelled, 0 after rollback, 1549), apply, verify: only those 11 ids changed (glossary only), the 41 rows of 5-6 Sep equal the C output, `/sst/grouped` 200, audit 0 deviations on 5-7 Sep (audit: `interrupt` allowed only as the glossary action label; per-day grammar map `C_DAYS`).
- 6-7 Sep on the VM still carries the 2026-11-10 form (`pass {X}`), pending a reload.
- `036_update_sst_sept78_from_c.sql` (7-8 Sep, 55 B-script rows -> 60 C rows) is prepared, NOT applied (the VM write was refused by the session permission check). It was generated before the action label; regenerate it from C d55181d before applying.

## 2026-11-11: migration 038, action label on 6-7 Sep
- `038_update_sst_sept67_glossary_action_label.sql` (+ `.preview.csv`): glossary only, 6 rows of 6-7 Sep (04:20 pbtc / fxbtc / abtc: pink `pass RT - {RT Scan}`, AQH `fail RTQ - {nonP-0SP.RTQ}`). Backup `new_main_crypto/data_source/sst_server_backups/sst_before_038_20261111.csv` (md5 E06BC480...), dry-run ROLLBACK (0 labelled after rollback, 1549), apply, verify: only those 6 ids changed (glossary only), the 14 rows of 6-7 Sep equal the C output. 5-6 and 6-7 Sep now both carry `<pass|fail> <ACTION> - {tag}`.

## 2026-11-11: migration 039, Set Story 7-8 Sep ORIGINAL from System C (036 superseded, never applied)
- User: 7-8 Sep loaded "original first": no single-story hardcode (peth 8 Sep 02:03 AQ -1.4 instead of HC 5, fxeth 8 Sep 08:14 AQ -6.28 instead of HC 6) and no Set counter hardcode (general-preMCE 23:31 `#Set=5`, natural). B for peth / fxeth replayed without `single_story_hardcodes.csv` into `new_main_crypto/data_source/_regen/rows_sept_B_noHC/` (other 4 pairs copied from the canonical B); a control replay WITH the hardcodes equals the canonical B CSVs (0 differing rows of 2262 / 1819), so the replay is faithful. C run: `--b-dir <_regen/rows_sept_B_noHC> --no-hardcodes`.
- Effect vs the HC run: no `P-offPost AQH xPip` row at peth 02:03 (the -1.4 close is no AQH), general-preMCE 23:31 `#Set=5`; fxeth 08:14 changes no Set-story row.
- `039_update_sst_sept78_from_c_original.sql` (+ `.preview.csv`): the 55 B-script rows of 7-8 Sep (ids 3076..4234) replaced by the 59 C rows (Inversion fxeth 01:50 with FSP 01:51, FSP `#isoeGVA fail interrupt - {FSP.3-4}` 02:03, InV FrA1-cMR AC `#dePrio #iSP` 02:56; `<pass|fail> <ACTION> - {tag}` glossary). `sst` 1549 -> 1553. Backup `new_main_crypto/data_source/sst_server_backups/sst_before_039_20261111.csv` (md5 66468532...), dry-run ROLLBACK (59 in the transaction, 55 / 1549 after), apply, verify: other days identical (1494), the 59 rows equal the C output, `/sst/grouped` 200, audit 0 deviations on 5-8 Sep (audit fix: `FrA\d-[cn]MR AO` is Action Open).
- `036_update_sst_sept78_from_c.sql` is superseded by 039 and must not be applied.

## 2026-11-11: migration 040, HC G4-07 on 7-8 Sep (label scope)
- User: apply the sheet hardcode `general preMCE x.SET=5 --> HC x.SET=2` (pbtc 7-8 Sep 23:31) and validate against the gsheet mapping. Label scope (user decision, Lucid r31LQQgjWTQJ / d34IiduxcIz9): only the `#Set` label changes, the gates keep the natural 5 (fxeth 01:50 RTQ fails -> Inversion, as the sheet). B stays without the single-story hardcodes; C `--hardcodes <G4-07 only>`.
- `040_update_sst_sept78_hc_g4_07_label.sql`: id 4437 `general-preMCE #Set=5` -> `#Set=2`. Backup `new_main_crypto/data_source/sst_server_backups/sst_before_040_20261111.csv` (md5 69048E5F...), dry-run ROLLBACK, apply, verify: only id 4437 changed, the 59 rows of 7-8 Sep equal the C output, `/sst/grouped` 200; audit knows the documented HC (`HC_DOC`), 0 deviations on 5-8 Sep.
- Validation vs the gsheet mapping (fixture G4, 57 mapped rows from the 56 sheet lines): 52 exact, 3 differ only by the tSP number (`eGVA #tSP-N` vs `eGVA #tSP`, accepted), G4-P02 peth 19:35 preAQ 2.8 vs sheet 2.7 (B 2.76, one-decimal half-up), G4-17 lacks the sheet's HC glossary `pass {p-offPre.RTQ-3or6}` (not reproduced: no HC glossary), engine-only aeth 14:02 `3-postMCE` (C counts the 3rd post MC end, AMB-24) and pbtc 16:29 `1SP cMCE #Set=3` (B 1.SP cMCE), both absent from the sheet. The sheet has no peth 02:03 AQH row, which matches the original B (no single-story HC).

## 2026-11-12: hand-off to another PC — VM state confirmed, tooling committed (no VM write)
- Read-only check of the VM: `sst` = 1553 rows, identical in content to the state after migration 040 (row-set compare of a fresh
  `COPY ... ORDER BY id` with the post-040 snapshot: 0 rows differ; only the line endings of the old local copy differed).
  Rows per trading day: 4-5 Sep 32 (gsheet era), 5-6 Sep 41, 6-7 Sep 14, 7-8 Sep 59 (System C), 8-9 Sep 71 and 9-10 Sep 52 (B script).
- Backups 024-040 (+ `sst_before_56sep_nonhardcode_20261104.csv`) moved from the machine-local folder into the tracked hub
  folder `new_main_crypto/data_source/sst_server_backups/` (18 files, 3.7 MB, md5 verified after copy). 036 and 037 backups are
  identical (036 was never applied).
- The scratch generators of 029-040 were replaced by the committed `new_main_dashboard/backend/migrations/gen_sst_from_c.py`
  (modes `replace`, `update`, `compare`; writes `.preview.csv` and a ROLLBACK `.dryrun.sql`; tests `test_sst_from_c.py`).
  Regression: `replace` regenerates the data lines of 039 identically (60/60), `update` regenerates 037 (11 UPDATEs) and 040,
  `compare` gives 0 differences between the post-039 VM rows and the C output of 7-8 Sep.
- B replay options now committed in `new_main_crypto/pipeline/sept_runners/gen_full_columns_csv.py` (`--out`,
  `--no-single-story-hardcodes`, placeholder-symlink fallback): reproduces the canonical B files and `_regen/rows_sept_B_noHC`
  byte for byte (peth, fxeth checked).
- Next: 8-9 Sep (migration 041) after the user's decisions (`../DEPLOYMENT-PLAN.md` section 4).
- Gap closed: the out-of-band VM write of **2026-11-04** (5-6 Sep from System C WITHOUT the sheet hardcodes, DELETE window +
  INSERT 21 rows, ids 4197..4217 — "the 11-04 change" mentioned in the 2026-11-08 entry; backup
  `sst_before_56sep_nonhardcode_20261104.csv`) had no migration file. Its SQL is now archived in
  `new_main_dashboard/backend/migrations/out_of_band/2026-11-04_sst_sept56_from_c_no_hardcode.sql` (never re-apply; superseded by 029).

## 2026-11-12: migration 041, 7-8 Sep FXETH 02:03 `#isoeGVA #dePrio` (APPLIED)
- Three-way check of 7-8 Sep (sheet F-K live, C re-run with the 039/040 inputs, VM read-only COPY): VM = C output, 59/59 rows, 13
  columns, id order = C order. Live sheet: 48 lines, all present in the VM; the PBTC 8 Sep 03:03-04:48 storyline (8 rows) is no longer
  in the sheet (DEPLOYMENT-PLAN item 12).
- User 2026-11-12: FXETH 8 Sep 02:03 must show 'turn iSOeGVA anoChart' + 'dePrio # tSP-cC'. Cause: the AMB-118 path turned the iSP
  chart ISO without the dePrio of its tSP (fxeth `eGVA #tSP-2` since 00:02 stayed holder all day). System C ebec25f adds the dePrio
  (as FSP-19 HOLDER_ISO, Lucid {FSP.3-1}/{FSP.3-3}) and the status `#isoeGVA #dePrio`. Natural: same row with `--no-hardcodes`; with
  the G4-07 HC as `counter` the gate p-offPre.RTQ-3or6 passes and the hit disappears (Lucid r31LQQgjWTQJ or*6), so G4-07 stays `label`.
  Month: only this row changes. C suite 3615 / 0 failed; dashboard 0c8f421 (audit allows the status), migrations 71 passed.
- `041_update_sst_sept78_fxeth_0203_isoegva_deprio.sql` (+ `.preview.csv`): UPDATE id 4453 status `#isoeGVA` -> `#isoeGVA #dePrio`,
  guards on total 1553 and the old row. Backup `new_main_crypto/data_source/sst_server_backups/sst_before_041_20261112.csv`
  (1553 rows, md5 4826CC979B9B334DB42DC009D6091405). Local simulation: audit 0 deviations on 5-8 Sep (114 rows), compare 0 differences.
- First dry-run attempt refused by the session permission classifier (KP-008). User 2026-11-12: 'go, selalu allow untuk lakukan dry-run
  dan apply ke server' -> dry-run (`UPDATE 1`, window 59, total 1553, ROLLBACK; id 4453 unchanged after), apply (`UPDATE 1`, COMMIT).
- Verified read-only: VM 7-8 Sep = C output (59 / 59, 0 differences); full table vs backup: 1553 = 1553, only id 4453 status changed;
  audit 0 deviations on 5-8 Sep (114 rows); `GET /api/v1/sst/grouped?date_filter=2026-09-08` = 200 with `#isoeGVA #dePrio`.
- Rollback: `UPDATE sst SET status = '#isoeGVA' WHERE id = 4453 AND status = '#isoeGVA #dePrio';` (same approval rules).

## 2026-11-13: migration 042, Set Story 7-8 Sep with the HC G4-07 as COUNTER (APPLIED)
- User 2026-11-13 ("GW MAU PAKAI HC"): pbtc 7 Sep 23:31 general-preMCE `x.SET=5 --> HC x.SET=2` counts 2 in the gates (counter scope,
  reverses the label scope of 2026-11-11; repo A `set_story_hardcodes.csv` 4cd2548). Lucid r31LQQgjWTQJ or*6 (general-preMCE 0/2ct.):
  fxeth 8 Sep 01:50 passes `p-offPre.RTQ-3or6`, BTSP-17 valid -> `#tSP-3`, no Inversion; peth #2-postMCE 02:03 hits its FSP ({FSP.3-4}).
- System C aa0068f: engine fixes found on the way - the feed's `inversion` flag of a personal-AQH FSP is only a candidate (normal FSP
  phase unless the engine made the chart iSP), and the btSP status of a personal AQH targets its AQH row (three more labels appear on
  13 / 22 / 24 Sep, days not loaded from C yet).
- `042_update_sst_sept78_from_c_hc_g4_07_counter.sql` (+ `.preview.csv`): the 59 rows of 7-8 Sep (ids 4415..4473) replaced by 58 C rows
  (fxeth 01:50 `#tSP-3` `pass RTQ - {p-offPre.RTQ-3or6}`, no `Inversion-P-offPre`, 02:03 FSP `#isoeGVA #dePrio` `fail interrupt - {FSP.3-4}`,
  FrA1-cMR AO 02:06 / AC 02:56 plain, aeth 03:22 `eGVA #tSP-4`). Backup `sst_before_042_20261113.csv` (1553 rows, md5
  CA8BE13999ADB293964280DB20DCEEA7). Dry-run DELETE 59 / INSERT 58 / window 58 / total 1552 / ROLLBACK (VM unchanged 1553 / 59 after);
  apply COMMIT (standing approval of 2026-11-12). Verified: 7-8 Sep = C output (58 / 58, 0 differences), other days identical (1494),
  audit 0 deviations on 5-8 Sep (113 rows), `/sst/grouped?date_filter=2026-09-08` 200. New window ids 4532..4589.
- Rollback: restore the 59 rows of the window from the backup (gen_sst_from_c.py replace with the backup rows), same approval rules.

## 2026-11-13: migration 043, 7-8 Sep no FXETH FrA1 after the 02:03 dePrio (AMB-119, APPLIED)
- User: "kenapa masih ada FrA1-cMR AO jam 2:06, bukankah sudah deprio?!". System C 7af9090 (AMB-119 DECIDED): a tSP holder dePrio'd AND turned
  ISO-eGVA in one minute leaves the Set storyline; its later FrA / landing / regSVA rows are no Set-story rows (Lucid "turn current tSP's FSP
  Interrupted Lose"); an iSP chart keeps its Inversion (AMB-118). Month: only fxeth 8 Sep 02:06 FrA1-cMR AO and 02:56 FrA1-cMR AC disappear.
- `043_update_sst_sept78_fxeth_no_fra_after_deprio.sql` (+ `.preview.csv`): 58 rows of 7-8 Sep replaced by 56. Backup `sst_before_043_20261113.csv`
  (1552 rows, md5 7832D400D6B349C845F82EE3F8E57395). Dry-run DELETE 58 / INSERT 56 / total 1550 / ROLLBACK (VM unchanged after); apply COMMIT.
  Verified: window = C output (56 / 56, 0 differences), other days identical, audit 0 deviations on 5-8 Sep (111 rows), `/sst/grouped` 200.
  fxeth 7-8 Sep from 01:50: P-offPre AQH xPip `#tSP-3`, FSP 01:51, FSP 02:03 `#isoeGVA #dePrio`, then 1-postMCE 05:13 / 2-postMCE 08:14 only.

## 2026-11-13: migration 044, 7-8 Sep FXETH 01:50 `pass Gate - {p-offPre.RTQ-3}` (APPLIED)
- User: fxeth 1:50 glossary must be `pass Gate - {p-offPre.RTQ-3}`, `pass RTQ - {p-offPre.RTQ-3or6}` (sheet 'Gate {p-offPre.RTQ-3}' then
  'pass RTQ {p-offPre.RTQ-3or6}'). System C e1e0e95: the reached gate bracket is its own token `pass Gate - {F.RTQ-N}` (only pass, only a
  numbered gate), then the RTQ result; a failed gate prints `pass Gate - {G}`, `fail RTQ - {G}`; nonP-0SP keeps its passed gate alone.
  Dashboard 9085814: audit accepts the Gate token on C days. Among the loaded C days only this row changes (5-6 / 6-7 Sep are nonP-0SP).
- `044_update_sst_sept78_fxeth_0150_gate_token.sql`: UPDATE id 4680 glossary (old-value guard). Backup `sst_before_044_20261113.csv` (1550 rows,
  md5 0AB8095FC82A62EEC53E144E757D1575). Dry-run UPDATE 1 / 56 / 1550 / ROLLBACK (unchanged after), apply COMMIT. Verified: only id 4680
  glossary changed, 7-8 Sep = C output (56 / 56, 0 differences), audit 0 deviations on 5-8 Sep, `/sst/grouped` 200 with the Gate token.

## 2026-11-13: migrations 045 (5-6 Sep) and 046 (7-8 Sep), AMB-120 phase rows only for the Set Prio holder (APPLIED)
- User: "kenapa di pbtc show FrA ... logic single FrA detections hanya di show saat oleh TSP chart active saja". System C df21e96 (AMB-120
  DECIDED): FSP / FrA / landing / regSVA rows only for the active tSP / ShadowVoid tSP / cSP / iSP holder; an ISO-only anoChart shows none
  (supersedes AMB-111). Loaded days: 5-6 Sep abtc 6 Sep 01:22 FSP .. 03:43 regSVA (5 rows) and 7-8 Sep pbtc 8 Sep 03:03 FSP .. 03:36 regSVA
  (7 rows) go; 6-7 Sep unchanged; every other row equal. Plain MCE rows stay (pbtc 8 Sep 04:48 cMCE).
- 045 `045_update_sst_sept56_no_abtc_phase_rows.sql`: 41 -> 36 rows. Backup `sst_before_045_20261113.csv` (1550 rows, md5
  B3AA270B2B61727151091B046376003F). Dry-run DELETE 41 / INSERT 36 / 1545 / ROLLBACK. The first apply was refused by the session classifier
  (KP-008); after the user's renewed "yes go ... run for me now" the apply ran (COMMIT). Verified: 5-6 Sep = C output 36 / 36, other days identical.
- 046 `046_update_sst_sept78_no_pbtc_phase_rows.sql` (generated against the post-045 state, guard total 1545): 56 -> 49 rows. Backup
  `sst_before_046_20261113.csv` (1545 rows, md5 81A06B1F2C6C768B910CC0187A8BCE8D). Dry-run DELETE 56 / INSERT 49 / 1538 / ROLLBACK, apply
  COMMIT. Verified: 7-8 Sep = C output 49 / 49, 5-6 Sep still 36 / 36, other days identical, audit 0 deviations on 5-8 Sep (99 rows),
  `/sst/grouped` 200 for 2026-09-06 and 2026-09-08. `sst` = 1538.

## 2026-11-13: migration 047, Set Story 7-8 Sep HC2 (APPLIED)
- User: "m-p adalah HC2 ... lakukan edit HC, dan running lagi system C, pastikan hasilnya natural! tidak ada Hardcode di glossary!, dan
  push hasilnya ke VM". HC2 = sheet 'sept 2026' columns M-P (Single Story, cyan cells = HC: peth 8 Sep 02:03 AQ -1.4 -> 5, fxeth 08:14
  AQ -6.28 -> 6 = `single_story_hardcodes.csv`, sheet_ref now names HC2), Set Story mapping = columns R-W. Input: canonical B
  `rows_sept_nmc_newaq_full_B` (built with that CSV) + `set_story_hardcodes.csv` (G4-07 counter); before 047 the day used the no-HC B (039).
- System C `b1ccdf7`: AMB-121 (an AQH on the MC-end close row takes the MR its MC ran in; the HC row has MR `MCEND`), personal AQH
  interrupter on its own AQH row (CONV-09), AMB-122 (interrupter turned ISO by the FSP validation in its btSP minute never held tSP).
  Month run: only the peth 8 Sep 02:03 AQH row changes. Glossary computed by the engine, no hardcode in it.
- 047 `047_update_sst_sept78_hc2_from_c.sql` (`gen_sst_from_c.py replace`): 49 -> 50 rows, the only difference = peth 8 Sep 02:03
  `P-offPost AQH xPip` 5.0 `#isoeGVA` `pass Gate - {p-offPost.RTQ-2}, pass RTQ - {p-offPost.RTQ-2or3}, fail interrupt - {FSP.3-8}`.
  Backup `sst_before_047_20261113.csv` (1538 rows, md5 8C0F323AD6409992C1AD87EABE0DBF0A). Dry-run window 50 / total 1539 / ROLLBACK;
  apply DELETE 49 / INSERT 50 / COMMIT (standing approval for prepared sst migrations + the user's "push hasilnya ke VM").
- Verified (after-COPY md5 A55B1BECE70F4BBF6381A8C8FCBB7F36, 1539 rows): 7-8 Sep = C output 50 / 50 (`compare` 0 differences), the 1489
  rows outside the window identical, audit 0 deviations on the C days, `/sst/grouped?date_filter=2026-09-08` 200 with the new tokens.
- Against sheet R-W: every HC2 row matches except (a) the sheet's untagged `pass btSP` (user 2026-11-13: an always-valid btSP prints no
  token), (b) status `#isoeGVA` on the peth AQH row (Lucid {FSP.3-8} 'turn FSP-INTer to ISOeGVA anoChart'; sheet cell empty), (c) the
  grammar `fail interrupt - {FSP.3-8}` for the sheet's `fail FSP {FSP.3-8}`. R-W still lists pbtc FSP / FrA rows and the fxeth Inversion
  path, which F-K (HC1) dropped / the user decided earlier (AMB-120, G4-07 counter, AMB-119).

## 2026-11-13: migration 048, 7-8 Sep peth 8 Sep 02:03 RT Scan token (APPLIED); 049 for 8-9 Sep prepared (NOT applied)
- User: "1. yes mengikuti logic, tapi pastikan ... sesuai lucid 2. yes DECIDED (AMB-121 / AMB-122)". Lucid check of the peth row: RT Scan
  (Win) -> RTQ `p-offPost.RTQ-2or3` -> btSP always valid (no token) -> FSP lane {FSP.3-8} (cB-6cKiF9UI-: fxeth = P-offPre tSP in FSP.3,
  peth = P-offPost interrupter = different personal-off type -> Lockout FSP, interrupter ISO-eGVA) => `#isoeGVA` is Lucid. The RT Scan token
  of a personal AQH was an orphan (pink target); System C `e331b21` puts it on the AQH row (CONV-09).
- 048 `048_update_sst_sept78_peth_rt_scan.sql` (`gen_sst_from_c.py update`, 1 cell): id 4958 glossary -> `pass RT - {RT Scan}, pass Gate -
  {p-offPost.RTQ-2}, pass RTQ - {p-offPost.RTQ-2or3}, fail interrupt - {FSP.3-8}`. Backup `sst_before_048_20261113.csv` (1539 rows, md5
  A55B1BECE70F4BBF6381A8C8FCBB7F36 = the after-047 dump). Dry-run 1539 / ROLLBACK, apply UPDATE 1 / COMMIT. Verified: after-COPY md5
  47AF47099710B955B7EDEE2D48F1BA1F, only id 4958 changed, 7-8 Sep = C 50 / 50, audit 0 on the C days.
- 049 `049_update_sst_sept89_from_c.sql` (`replace`, C `e331b21`, canonical B; no hardcode row in the window; the no-HC B + `--no-hardcodes`
  gives the same file, md5 b17e94155ca064519e6ecaafb2910c75): 71 B-script rows -> 59 C rows, `sst` 1539 -> 1527. Backup
  `sst_before_049_20261113.csv` (= after-048). Dry-run DELETE 71 / INSERT 59 / window 59 / total 1527 / ROLLBACK. Waiting for the user's
  answers on the 8-9 Sep differences (DEPLOYMENT-PLAN section 4 items 1, 2, 9) before the apply.

## 2026-11-13: migration 049, Set Story 8-9 Sep from System C (APPLIED)
- User: "semuanya sesuai LUCID logic untuk hasil glossary!" for the four 8-9 Sep differences with the live sheet F-K:
  (B) abtc 8 Sep 22:11 general-preMCE (B: MC end in PreZone on a non-eGVA chart, same as fxbtc) -> `#Set` 3 at 22:11 (fxeth / fxbtc / abtc)
  and 5 at 9 Sep 00:25 (peth / aeth); sheet 2 / 4. (C) abtc eGVA trigger 8 Sep 23:58 (Lucid tl4vph9AGgpel 'preAQ Sum >= 25p', sum 26.6);
  sheet 00:31. (D) fxbtc / abtc 9 Sep 01:53 Blue vGVA 31.7 (Lucid tl4vph9AGgpel 'allow pre+AQ to hit after eGVA hit to set up Blue VA1
  Search') `#isoeGVA fail btSP - {vGVA.btSP-6}` (=2ct eGVA triggers, =0ct #1-postMCE); not in the sheet. (E) peth 9 Sep 11:01 Blue vGVA
  `#isoeGVA pass RT - {RT Scan}, fail btSP - {vGVA.btSP-10a}` (3 eGVA triggers, general-preMCE >= 3), hence no FrA1 AO 11:22 (AMB-120).
  Also data-level: preAQ minutes from A (peth 19:53 / 22:24, fxeth 18:28 vs sheet 19:54 / 22:40 / 18:29), fxbtc 22:11 7.6 (B 7.572 half-up).
- 049 `049_update_sst_sept89_from_c.sql` (C `e331b21`): DELETE 71 B-script rows / INSERT 59 C rows / COMMIT; backup
  `sst_before_049_20261113.csv` (1539 rows, md5 47AF47099710B955B7EDEE2D48F1BA1F). Verified: after-COPY md5 9B7A3537DEDE98A1D140A798CEDEDC34,
  `sst` = 1527, 8-9 Sep = C 59 / 59, 7-8 Sep still 50 / 50, 1468 rows outside the window identical, audit (C_DAYS + 2026-09-08) 0
  deviations on 5-6 .. 8-9 Sep, `/sst/grouped?date_filter=2026-09-09` 200.

## 2026-11-13: migrations 050 + 051, the whole of September 2026 from System C (APPLIED)
- User: "GO lanjutkan full sampai sisa data semua sept 2026 ... sesuai dengan LOGIC LUCID ... verify ... confirm verify gsheet".
- Engine before the load: System C `37324de` (CONV-09 row targets: a Blue VA2 normal xPip's RT Scan / btSP status on its `va2` row, a FrA
  interrupter's status / token on its FrA row; month orphan scan: 7 rows regained their label on 12, 16, 18, 26, 28, 30 Sep). 5-6 .. 8-9 Sep
  unchanged (compare 0). C output `out/c_sept_full.csv` 31 Aug 17:00 .. 30 Sep 16:59: 931 rows, md5 af7f48c6e604cdcc50f457985d33fbde,
  every glossary token parses (`tokens.parse_token`).
- gsheet check (live 'sept 2026' F-K): 4-5 Sep matches except A-timing (fxbtc #2-postMCE 14:04 vs 13:47 -> abtc `#Set=1` vs 2, FrA2 AO 11:06
  vs 11:10) and extra MCE / FSP rows; 9-10 Sep matches except peth 10 Sep 01:29 (B has a preAQ 3.42 at 00:44 the sheet lacks -> VA2 + VA1 +
  preAQ = 22.4 >= 20 -> `Blue-VA2-XPip to eGVA`, sheet `RT Blue VA2 normal xPip`) and fxbtc / abtc 10 Sep 08:24 `nonPersonal-1.SP AQH xPip`
  1.1 `Void RTQ {VoidRTQattempt.nonP1SP-3}` (B has no AQH label there -> no C row; B gap). Other days have no sheet block (Lucid + audit only).
- Audit: `audit_sst_standard.py` C_DAYS = every Sept trading day; `0SP pink cMCE` is a Set carrier (Lucid '0.SP pink/Blue-MCE', C AMB-78);
  'Never FHR' applies to story names, not to Lucid tags such as `{FHR-EZreg.1-1}`. Simulated after-state 0 deviations on Sept 2026.
- 050 `050_update_sst_sept01_to_05_from_c.sql` (31 Aug 17:00 - 5 Sep 17:00, incl. the gsheet-era 4-5 Sep rows): DELETE 125 / INSERT 110,
  `sst` 1527 -> 1512. Backup `sst_before_050_20261113.csv` (md5 9B7A3537DEDE98A1D140A798CEDEDC34).
- 051 `051_update_sst_sept10_to_30_from_c.sql` (9 Sep 17:00 - 30 Sep 17:00): DELETE 973 / INSERT 662, `sst` 1512 -> 1201. Backup
  `sst_before_051_20261113.csv` (md5 11FD5ACF73A0DDD599EE93DB10DCBFB8).
- Both: dry-run (counts + ROLLBACK), apply COMMIT, verify. After-COPY md5 C60CA18325C58EC8A96EF858AD4DB7D9: `sst` = 1201 (270 May 2025
  reference rows untouched + 931 Sept rows); 31 Aug 17:00 .. 30 Sep 17:00 = C 931 / 931, 0 differences; audit 0 deviations on Sept 2026;
  `/sst/grouped` 200 for 1, 5, 10, 16, 26, 30 Sep.
- Open (not hidden, no row to carry them): the daily 11:01 eGVA-share-end dePrio; peth 18 Sep 05:24 dePrio + `fail atSP - {eGVA.atSP-xPip}`
  (holder since 02:17 without a phase row); peth 24 Sep 14:41 dePrio at an MC end B leaves unlabelled. B gaps above (10 Sep 08:24).

## 2026-11-14: migration 052, Sept 2026 after the B P20 eGVA lock (APPLIED)
- User: "if hit any eGVA trigger in pre or post zone, then lock any kind of trigger action but 1premce or 1postmce or 2premce or 2postmce
  or AQH xpip" and "8-9 single story abtc / fxbtc: setelah preAQ turn eGVA seharusnya ga ada lagi preAQ dan vgva". Not yet a Lucid block.
- B `d23f0a9` (P20 `egva_lock_gate.py`, output column `B_SingleActionLocked`), A `eb7841b` (B output regenerated, 101 columns), C `ff7948d`
  (DRV-16 entry reads the locked parts). Single Story vs sheet `compare_all_sept.py` unchanged 255 / 275; B dropped preAQ 23, Blue vGVA 7 and
  their FrA routes. Set Story: 8-9, 10-11, 15-16, 19-20, 20-21, 21-22, 26-27 Sep change; 8-9 Sep fxbtc / abtc now 23:54 preAQ, 23:58 eGVA
  `eGVA #tSP-2`, 06:42 `1-postMCE #Set=2`, 11:55 `2-postMCE #Set=2` (no 00:31 preAQ, no 01:53 vGVA, as in the sheet F-K).
- 052 `052_update_sst_sept_b_p20_egva_lock.sql` (31 Aug 17:00 - 30 Sep 17:00): DELETE 931 / INSERT 899, `sst` 1201 -> 1169. Backup
  `sst_before_052_20261114.csv` (md5 C60CA18325C58EC8A96EF858AD4DB7D9). Dry-run counts + ROLLBACK, apply COMMIT. Verified: after-COPY md5
  27A42245865DADF7D18DBDB7BE287C3E, Sept = C 899 / 899, audit 0 deviations on Sept, May 2025 270 rows untouched, `/sst/grouped` 200.

## 2026-11-14: migration 053, `pass btSP - {neutral}` (APPLIED)
- User: "jika tidak ada kondisi yang masuk untuk if ... maka tetap show pass btsp: pass btSP - {neutral}" (reverses 'tanpa token' of
  2026-11-13). System C `0851cec`. `053_update_sst_sept_btsp_neutral.sql` (`gen_sst_from_c.py update`): 7 glossary cells (peth 2 Sep 04:56,
  4 Sep 01:43, fxeth 8 Sep 01:50, peth 8 Sep 02:03, peth 18 Sep 02:17, aeth 22 Sep 02:27, peth 24 Sep 10:38). Backup
  `sst_before_053_20261114.csv` (md5 27A42245865DADF7D18DBDB7BE287C3E). Dry-run 7 x UPDATE 1 / ROLLBACK, apply COMMIT. Verified: after-COPY
  md5 353B997FF3E1C4069AA59DBE3A9EC2A3, 7 ids changed, Sept = C 899 / 899, audit 0, `/sst/grouped` 200.

## 2026-11-14: migration 054, Sept after B P21 nonPersonal-1.SP AQH (APPLIED)
- User 'yes go NOW' for P21 (1.SP AQH = the AQH of the next active cycle, MR1, AQ < 9.3). B P21 + C formatter (nP-1SP AQH keeps its AQ when
  no pink row). `054_update_sst_sept_nonp1sp_aqh.sql` (`gen_sst_from_c.py replace`, window 31 Aug 17:00 - 30 Sep 17:00): DELETE 899 /
  INSERT 946, `sst` 1169 -> 1216 (9-10 Sep 36 -> 49, 10-30 Sep 598 -> 632; 4-9 Sep unchanged). Backup `sst_before_054_20261114.csv`
  (1169 rows, md5 353B997FF3E1C4069AA59DBE3A9EC2A3 = after 053). Dry-run window 946 / total 1216 / ROLLBACK; apply COMMIT. Verified:
  after-COPY 1216 rows md5 C946F9FC6F7B494C9E3A3851784390E3, Sept C = VM 946 / 946 (0 differences), audit 0 Sept deviations (179 = the
  unchanged May 2025 baseline), `/sst/grouped` 200.

## 2026-11-16: migration 055, 9-10 Sep HC2 + void tag + nP-1SP Inversion route (APPLIED)
- Sheet 'sept 2026' 9-10 Sep HC2 (live read 2026-11-16; block header row 303, PETH row 304; no cyan cell, HCs written as text): R-W T311
  peth 10 Sep 2:25 `#1-postMCE Set=1--> HC Set=0` (M-P O311 'HC empty'), R-W V341 fxbtc 8:24 `HC Void RTQ {VoidRTQattempt.nonP1SP-3}`,
  R-W V369 abtc 8:24 `Void RTQ {VoidRTQattempt.nonP1SP-3}`; sheet abtc 8:24 AQ 1.1 (data 1.4).
- User decisions 2026-11-16: (1) Set HC peth 10 Sep 02:25 family `1-postMCE` 1 -> 0, counter scope (new `hardcodes.FAMILY_EVENT_KIND`
  entry); the B label stays ('lakukan natural'); (2) single-story HC abtc 10 Sep 08:24 AQ 1.4 -> 1.1 -> fxbtc 1.121 wins
  {InV-iSP.SIM-1a} and turns #iSP; (3) a family-void RTQ prints its Lucid tag `fail RTQ - {VoidRTQattempt.<rule>}` (allAQH-0a/0b,
  nonP1SP-1..4; `rtq_gates.VOID_TAG`, `tokens.void_rtq`); (4) the INV-19 dePrio prints `fail interrupt - {FHR.InV-AQdePrio}`.
- Fixes found while validating: an nP-1SP AQH has an Inversion type and starts the Inversion FrA route (`derive_sequence._aqh_inversion`;
  only nonP-0SP has none, Lucid INV-15 / sNZNj._jfGYq); the INV-19 dePrio ([FHR.InV-AQdePrio] WthQUuFJjtRW) ends the Inversion like
  INV-17 and the first end is kept (a later FrA2 AC no longer moves it; `storyline.ISP_END_RULES`).
- Result 9-10 Sep = R-W except two Lucid-consistent differences: fxbtc Inversion token `pass InV - {InV-iSP.SIM-1a}` (two SIM candidates;
  sheet `pass IQ {InV.nonP-1SP.AQH}`) and the abtc loser row `Inversion-nP-1SP` `fail InV - {InV-iSP.SIM-1a}` (nothing hidden).
- `055_update_sst_sept_hc2_9_10_void_inversion.sql` (replace, window 31 Aug 17:00 - 30 Sep 17:00): DELETE 946 / INSERT 924, `sst` 1216 -> 1194.
  Backup `sst_before_055_20261116.csv` (1216 rows, md5 C946F9FC6F7B494C9E3A3851784390E3 = after 054). Dry-run window 924 / total 1194 /
  ROLLBACK; apply COMMIT. Verified: after-COPY 1194 rows md5 F3960B191D48FA32DE13A64E785A1F13, Sept C = VM 924 / 924 (0 differences),
  audit 0 Sept deviations (179 = May 2025 baseline), `/sst/grouped` 200.

## 2026-11-16: migration 056, 7-8 Sep HC3 (APPLIED)
- User 2026-11-16 'HC3 jadi produksi': 7-8 Sep follows the sheet's HC3 (Y-AB Single Story, AD-AI Set Story, header row 171; live read).
  HC3 = cyan Y-AB row 181 EMPTY (the single-story HC peth 8 Sep 02:03 AQ -1.4 -> 5 of HC2 is removed), cyan row 209 fxeth 8:14 AQ 6 (kept),
  AD 'general preMCE x.SET=5' (the G4-07 counter HC 5 -> 2 of HC1 / HC2 is removed) and AE182 'PETH 2:03:00 HC 03:05 #2-postMCE marker'.
- New Set-hardcode scope `time` (`set_story_hardcodes.csv` column `hc_time`; `hardcodes.shift_mce_events`, feed `extra_minutes`): the
  marker event moves to 03:05 for every reader. Natural results (Lucid): pbtc 03:02 Blue vGVA is no longer after a #2-postMCE marker,
  {vGVA.btSP-13} stays silent, `pass btSP - {vGVA.btSP-7}`, `#tSP-3`, FSP 03:03, FrA1 / FrA2-nMR, nMRE-Landing / regSVA, 04:48 cMCE `#dePrio`
  (AD-AI rows 186-195); fxeth 01:50 fails RTQ-3 and enters the Inversion (`#iSP`, `pass InV - {InV.p-offPre.AQH}`, InV FrA1 AO / AC
  `#dePrio #iSP`, AD-AI row 205), no {FSP.3-4} at 02:03.
- Open: AD-AI 3:05 'FSP Interrupt via peth {FSP.2-3} turn Shadowvoid' - the live Lucid has no {FSP.2-3} (FSP.2 box K1.32vjXzIqx lists
  0a / 0b / 1 / 1a / 2 / eGVAtrig; eGVAtrig names the #1-postMCE marker); the engine shows no ShadowVoid at 03:05 (user question).
- `056_update_sst_sept_hc3_7_8.sql` (replace, window 31 Aug 17:00 - 30 Sep 17:00): DELETE 924 / INSERT 932, `sst` 1194 -> 1202 (7-8 Sep 50 -> 58).
  Backup `sst_before_056_20261116.csv` (1194 rows, md5 F3960B191D48FA32DE13A64E785A1F13 = after 055). Dry-run window 932 / total 1202 /
  ROLLBACK; apply COMMIT. Verified: after-COPY 1202 rows md5 EC9D4096D43C6C3503FB2FA15A776D3B, Sept C = VM 932 / 932 (0 differences),
  audit 0 Sept deviations (179 = May 2025 baseline), `/sst/grouped` 200.

## 2026-11-16: migration 057, drop HC / VoidRTQattempt step / RT Scan token (APPLIED)
- User 2026-11-16 (after the 9-10 Sep HC2 rerun): "kalau ct=0, artinya di single tidak ada (hardcode), dan di set story tidak tampilkan
  any 1-postMCE" - peth 10 Sep 02:25 (sheet M-P row 311 'HC empty', R-W T311 `--> HC Set=0`): repo A `single_story_label_hardcodes.csv`
  (new, B label '#1-postMCE marker' -> empty; runner `gen_full_columns_csv.py`) + `set_story_hardcodes.csv` scope `counter` -> `drop`
  (C removes the event). "VoidRTQattempt di check setelah RT scan dan sebelum RTQ yang biasanya": C `rtq_gates` VoidRTQattempt step
  (p-offPost gate voids print `fail RTQ - {VoidRTQattempt.PoffPost-N}`; abtc 28 Sep 16:40 PoffPost-3b). Fix: the RT Scan token of 8 nP-1SP
  AQH rows without an RT pink row was dropped by the formatter (fxbtc / abtc 10 Sep 08:24 now `pass RT - {RT Scan}, fail RTQ - {VoidRTQattempt.nonP1SP-3}`).
- `057_update_sst_sept_void_scan_drop_hc.sql` (replace, window 31 Aug 17:00 - 30 Sep 17:00): DELETE 932 / INSERT 931, `sst` 1202 -> 1201.
  Backup `sst_before_057_20261116.csv` (1202 rows, md5 EC9D4096D43C6C3503FB2FA15A776D3B = after 056). Dry-run window 931 / total 1201 /
  ROLLBACK; apply COMMIT (standing user approval). Verified: after-COPY 1201 rows md5 BA5125EE273ABD3CFBF7105869805831, Sept C = VM 931 / 931
  (0 differences), audit 0 Sept deviations (179 = May 2025 baseline), `/sst/grouped` 200 (10 Sep, 28 Sep).

## 2026-11-18: migration 058, {FSP.2-3} also on the #2-postMCE (7-8 Sep HC3 pbtc 03:05) (APPLIED)
- User 2026-11-18: "cek lagi di lucid! logic ini sudah ada" + "yes, berlaku juga untuk #2-postMCE, lanjutkan". The Lucid K1.32vjXzIqx clause
  (text tag {FSP.2-eGVAtrig}, user tag {FSP.2-3}) names the #1-postMCE marker; peth's #2-postMCE (HC3 03:05) inside pbtc's Blue vGVA FSP.2
  range 03:03-03:06 matched no rule. System C AMB-123: tag {FSP.2-3} and the #2-postMCE too. Month 931 -> 932 rows: pbtc 8 Sep 03:05 `FSP`
  `#tSP-3` `pass interrupt - {FSP.2-3}` (sheet AD-AI row 190); FrA1-nMR AC 03:31 / FrA2-nMR AC 03:36 lose `{MaxCap +0}` (ShadowVoid, AMB-21).
- `058_update_sst_sept_hc3_fsp_2_3.sql` (replace, window 31 Aug 17:00 - 30 Sep 17:00): DELETE 931 / INSERT 932, `sst` 1201 -> 1202.
  Backup `sst_before_058_20261118.csv` (1201 rows, md5 BA5125EE273ABD3CFBF7105869805831 = after 057). Pre-check: VM window = C before
  (931 / 931, 0 differences). Dry-run window 932 / total 1202 / ROLLBACK; apply COMMIT (standing user approval). Verified: after-COPY
  1202 rows md5 F16F813BB9A342A7DF5600C9E85CBB25, Sept C = VM 932 / 932 (0 differences), audit 0 Sept deviations (179 = May 2025 baseline),
  `/sst/grouped?date_filter=2026-09-08` 200 with the {FSP.2-3} row. No Pipeline Data reload (System B unchanged).

## 2026-11-18: migration 059, VoidRTQattempt `valid void` / `invalid void`; a valid void skips the Inversion (APPLIED)
- User 2026-11-18 (sheet 9-10 Sep HC1 F-K abtc 08:24 'Void RTQ {VoidRTQattempt.nonP1SP-3}' without Inversion): "label ganti jadi : valid
  void - {VoidRTQattempt.nonP1SP-3}, jika pass ... invalid void ... jika not pass ... jika valid void, seharusnya tidak scan inversion
  logic"; invalid void = the AQH family's own rules; 9-10 Sep stays HC2. System C AMB-124. Month 932 -> 910 rows: 9 AQH rows `valid void`,
  22 Inversion rows gone (10, 23, 26, 28, 29 Sep), 8 AQH rows gain `invalid void` tokens.
- `059_update_sst_sept_void_valid_invalid.sql` (replace, window 31 Aug 17:00 - 30 Sep 17:00): DELETE 932 / INSERT 910, `sst` 1202 -> 1180.
  Backup `sst_before_059_20261118.csv` (1202 rows, md5 F16F813BB9A342A7DF5600C9E85CBB25 = after 058). Pre-check VM = C before (932 / 932,
  0 differences). Dry-run window 910 / total 1180 / ROLLBACK; apply COMMIT (standing user approval). Verified: after-COPY 1180 rows md5
  728BFCF8DC828ABC743ABA5E3955CBE8, Sept C = VM 910 / 910 (0 differences), audit 0 Sept deviations (179 = May 2025 baseline; the audit now
  accepts `valid|invalid void - {VoidRTQattempt.X}`), `/sst/grouped?date_filter=2026-09-10` 200 (fxbtc / abtc 08:24 valid void, no Inversion).

## 2026-11-18: migration 060, deep-audit fixes (one FSP row; no previous-day sequence rows after 17:00) (APPLIED)
- System C audit fixes (report `new_main_aqset_story/docs/reports/lucid_stage5_semantic_audit_20261118.md`): 1-2 Sep peth 2 Sep 04:57 duplicate
  `FSP` and 27-28 Sep abtc 28 Sep 17:12-19:04 (FrA2 AC, FrA3 AO / AC, cMRE-Landing, regSVA) removed. Month 910 -> 904.
- `060_update_sst_sept_audit_fsp_dup_postzone.sql`: DELETE 910 / INSERT 904, `sst` 1180 -> 1174. Backup `sst_before_060_20261118.csv` (md5
  728BFCF8DC828ABC743ABA5E3955CBE8 = after 059); pre-check VM = C before (0 differences); dry-run ROLLBACK; apply COMMIT (standing approval).
  Verified: after md5 40EEF7D1B86FBFB1FFED29D16C213CE8, Sept C = VM 904 / 904, audit 0 Sept deviations, `/sst/grouped` 200.

## 2026-11-22: dashboard deploy, Crypto Set Story lists every chart (APPLIED)
- User 2026-11-22: "untuk poly-btc, atau actually untuk anychart. kalau tidak ada data, tetap show di set story dashboard. tapi drop down detailnya hanya show 'no data' ... go update dan implement di VM dashboard".
  Case: 15-16 Sep poly-btcusd has no rows (no event that day).
- Dashboard `eaf2308`: backend `/api/v1/sst/grouped` adds an empty entry (count 0, `records []`, status `None`) for each of the 6 charts without rows (`PAIR_ORDER`); page `CryptoSetStoryType2.jsx` shows
  "No data" under the chart name and in its dropdown, the date of an empty chart = the selected date. Backend tests `backend/tests/test_sst_grouped_empty_pairs.py` (4).
- `deploy/deploy_server_20261122_sst_no_data_charts.sh` on the VM: md5 guards (sst.py 94d9a890... = the 2026-10-28 file, page aab1cd03... = repo), backups `*.bak_20261122` and images `pre_nodata_20261122`,
  `docker compose up -d --build backend frontend` (redis / DB untouched). Verify: containers up, `/sst/grouped?date_filter=2026-09-16` = 6 charts (poly-btcusd 0), bundle contains "No data". Rollback in the script.

## 2026-11-22: migration 070, 15-16 Sep HC1 (APPLIED)
- User 2026-11-22: "HC1 Sep 15-16 is done. HC injections in peth, fxbtc, aeth and abtc ... pastikan implement dan test NATURAL dari SCRIPT dari single dan set story". Sheet 'sept 2026'
  L-O / P-U (table 'HC1 15 to 16SST'); Lucid `r31LQQgjWTQJ` {p-offPre.RTQ-2or3}, `JItaP1DVCZmL` {AQH.btSP-6}, `XsZNC975VskJ` {IQ.9} / {InV-Qual.6}. A `03aa7ca` (OA-INC-07), B `3e26288`, C `7f83b84`.
- `070_update_sst_sept1516_hc1_from_c.sql`: window 15 Sep 17:00 .. 16 Sep 17:00, DELETE 25 / INSERT 26, `sst` 1152 -> 1153. Backup `sst_before_070_20261122.csv` (1152 rows, md5
  0b3ba1be8698847b963d7a53bea4e878). Before: VM = C before the HC (0 differences); new C vs VM = exactly 2 rows (aeth 01:59 `#Set=0`, peth 03:35 AQH). Dry-run + ROLLBACK (window 26, total 1153),
  apply COMMIT; compare C 26 = VM 26, 0 differences; outside the window unchanged (1126 rows identical); audit Sept 0 deviations; API 200.

## 2026-11-21: migration 069, Sept after B P24 final - no 17:00 carry, 1.SP AQH-only (APPLIED)
- User 2026-11-21: "wait yang tadi pink normal adalah benar, karena 2026-09-16 01:59:00 MCEND ... adalah day yang sebelumnya ... my bad!" and
  "cabut revert, tapi untuk 1sp tetap allowance hanya AQH. dan (normal dan vgva) hanya di 0sp!". B `abe2737`, canonical B A `309a959` (OA-INC-06,
  hardcodes back to P23), C `85a40e0`. vs 067: -12 / +6 rows in 11-12 Sep (pbtc 03:17), 22-23 Sep (fxeth / peth / aeth 09:00-13:42), 28-29 Sep
  (fxbtc 04:30); no sheet day.
- `069_update_sst_sept_b_p24_final_no_carry.sql`: DELETE 813 / INSERT 882, `sst` 1083 -> 1152. Backup `sst_before_069_20261121.csv` (1083 rows,
  md5 713dff9902a26cf6e6ad782b4d65ef46). Before: VM = migration 068 (0 diffs). Dry-run + ROLLBACK, apply COMMIT; C 882 = VM 882, 0 differences;
  audit 0 deviations; outside window unchanged; API 200.

## 2026-11-21: migration 068, Sept after B P24 - 1.SP carry, only AQH in 1.SP (APPLIED)
- User 2026-11-21: "normal dan vGVA xpip hanya bisa di 0sp (next cycle), 1sp hanya untuk AQH" (AETH / FXETH 16-17 Sep 17 Sep 06:09) and on the
  sheet conflict "take note di md untuk semua impact ke sheet day berapa, akan cek nanti ! implement now first di VM!". B `795240c`, canonical
  B A `a2dd3d2` (OA-INC-05), C `8c37686`. C month 888 -> 813 rows (-143 / +68, 35 chart-days; list: C `docs/reports/p24_sheet_impact_20261121.md`).
- `068_update_sst_sept_b_p24_one_sp_carry.sql`: window 31 Aug 17:00 .. 30 Sep 17:00, DELETE 888 / INSERT 813, `sst` 1158 -> 1083. Backup
  `sst_before_068_20261121.csv` (1158 rows, md5 0b1cd3e7b8372da41247a79239093da1). Before: VM = C before P24 (888, 0 diffs). Dry-run + ROLLBACK
  (1083 inside, 1158 after), apply COMMIT; compare C 813 = VM 813, 0 differences; audit Sept 0 deviations; outside window unchanged (270); API 200.

## 2026-11-21: migration 067, Sept after B P23 - Personal AQH only in MR1 (APPLIED)
- User 2026-11-21: "untuk AQH tidak valid XPIP jika bukan di MR1" (B `54f1a36`, canonical B A `34fc905`, OA-INC-04). C month 903 -> 888 rows:
  14 `P-off… AQH xPip` rows (all `fail RTQ`) and 1 `Inversion-P-offPre` (pbtc 27 Sep 15:00) removed, in 3-4, 11-12, 15-16, 17-18, 23-24, 26-27,
  29-30 Sep; no sheet day touched.
- `067_update_sst_sept_b_p23_personal_aqh_mr1.sql` (dashboard `260b9c8`): window 31 Aug 17:00 .. 30 Sep 17:00, DELETE 903 / INSERT 888, `sst`
  1173 -> 1158. Backup `sst_before_067_20261121.csv` (1173 rows, md5 bf6c492ecab90d241dc68c3f805fa75e). Before: VM = C before P23 (0 diffs).
  Dry-run + ROLLBACK, apply COMMIT; compare C 888 = VM 888, 0 differences; audit Sept 0 deviations; API 200.

## 2026-11-21: migration 066, 16-17 Sep AMB-131 - a plain cMCE is no 0.SP MCE (APPLIED)
- User 2026-11-21 (operator decision D-6): 0.SP pink / Blue MCE = no eGVA, no normal xPip, no SIM vGVA; a plain cMCE (MC hit an xPip) is
  no 0.SP MCE (System C AMB-131, `efc5736`). pbtc 17 Sep 10:31 `nP-0SP AQH xPip` `pass RTQ - {nonP-0SP.RTQ-1}` (was `fail RTQ - {nonP-0SP.RTQ}`;
  the peth 06:21 cMCE no longer counts), RT pink xPip `#tSP-3` + `pass btSP - {neutral}`, new FrA1-cMR AO / AC `{MaxCap +74}`, FrA2-cMR AO / AC
  `{MaxCap +1.1}`, cMRE-Landing, regSVA (11:14), 15:42 cMCE `#dePrio`.
- `066_update_sst_sept1617_amb131_xpip_cmce_not_0sp.sql` (dashboard `39fa7b9`): DELETE 10 / INSERT 16, `sst` 1167 -> 1173. Backup
  `sst_before_066_20261121.csv` (1167 rows, md5 d03b51238bbf7c3801cdc0670104f5c1). Before: VM Sept 897 = C before AMB-131, 0 differences.
  Dry-run + ROLLBACK (1173 inside, 1167 after), apply COMMIT; compare Sept C 903 = VM 903, 0 differences; audit Sept 0 deviations; API 200.

## 2026-11-20: migration 065, 7-8 Sep AMB-130 - {vGVA.atSP-1} without an AQH / vGVA tSP-cC (APPLIED)
- User 2026-11-20: 'atsp ct=0, memang saat tidak ada holder AQH atau vGVA'. pbtc 8 Sep 03:02 Blue vGVA xPip `#tSP-3` `pass atSP - {vGVA.atSP-1}`
  (was {2b}); everything else unchanged. `065_update_sst_sept78_amb130_vgva_atsp1_no_holder.sql`: DELETE 52 / INSERT 52, `sst` 1167. Backup
  `sst_before_065_20261120.csv`. Dry-run + ROLLBACK, apply COMMIT; compare Sept C 897 = VM 897, 0 differences; audit Sept 0.

## 2026-11-20: migration 064, 7-8 Sep AMB-129 - cMCE SIM a vGVA xPip is no 0.SP MCE (APPLIED)
- User 2026-11-20: fxbtc / abtc 8 Sep 01:07 cMCE hit SIM their Blue vGVA xPip -> no 0.SP pink/Blue-MCE (System C AMB-129). fxeth 01:50
  `fail RTQ - {p-offPre.RTQ-3}` + `pass InV - {InV.p-offPre.AQH}` `#iSP`, InV FrA1 02:06 / 02:56 back (sheet HC4); pbtc 03:02 `#tSP-3`
  `{vGVA.atSP-2b}`, aeth 03:04 `#tSP-4`; pbtc 03:04 `fail interrupt - {FSP.2-1a}` unchanged. Replaces the 063 cascade.
- `064_update_sst_sept78_amb129_vgva_cmce_not_0sp.sql`: DELETE 52 / INSERT 52, `sst` 1167. Backup `sst_before_064_20261120.csv`. Dry-run 1167 +
  ROLLBACK, apply COMMIT; compare Sept C 897 = VM 897, 0 differences; audit Sept 0; API 8 Sep 200.

## 2026-11-19: migration 063, 7-8 Sep HC4 strikethrough - aeth drop hardcodes (APPLIED)
- User: the struck cells of HC4 (AD-AI rows 294 / 295 / 298 / 299) do not exist -> System C `drop` hardcodes (repo A
  `set_story_hardcodes.csv`, 4 rows; C `docs/DECISIONS.md` 2026-11-19). Cascade accepted: fxeth 01:50 P-offPre AQH `#tSP-3`
  `pass RTQ - {p-offPre.RTQ-3or5}` (no RT ShadowBlue VA1), pbtc 03:02 `#tSP-4` `pass atSP - {vGVA.atSP-2a}` `pass interrupt - {FSP.3-1a}`,
  fxeth 03:02 FSP `#isoeGVA #dePrio` `fail interrupt - {FSP.3-1a}`, pbtc 03:04 `fail interrupt - {FSP.2-1a}` kept, aeth 03:22 cMCE `#dePrio`.
- `063_update_sst_sept78_hc4_strikethrough.sql` (window 7-8 Sep): DELETE 57 / INSERT 52, `sst` 1172 -> 1167. Backup `sst_before_063_20261119.csv`
  (md5 5fe8349581e9441061d4e55324393f07 = after 062). Dry-run total 1167 + ROLLBACK, apply COMMIT; compare Sept C 897 = VM 897, 0
  differences; audit 179 deviations (May baseline), Sept 0; API 8 Sep 200.

## 2026-11-19: migration 062, 7-8 Sep audit D3 - vGVA atSP PostAQ progress of the current tSP-cC (APPLIED)
- User: "yes hasil harus sesuai dengan logic, yang pasti untuk test : fail interrupt - {FSP.2-1a}". System C 59714ac: AMB-127 (Lucid
  s0c-eZwWGlw7: {vGVA.atSP-1} / {2a} count only the current AQH / vGVA xPip tSP-currChart, Lucid if/elif order) and AMB-128 (a 'turn
  ShadowVoid' lane rule skips an already ShadowVoid holder). Month 903 -> 902, only 7-8 Sep: aeth 8 Sep 03:04 `pass atSP - {vGVA.atSP-1}`
  (was 2a) and still `pass interrupt - {FSP.2-1a}`; pbtc 03:04 `FSP #isoeGVA #dePrio fail interrupt - {FSP.2-1a}` unchanged; aeth 03:05
  `FSP #tSP-4 pass interrupt - {FSP.2-3}` gone (one plain FSP row = HC4 row 297); pbtc 03:02 `{vGVA.atSP-2a}` -> `{vGVA.atSP-2b}`.
- `062_update_sst_sept78_d3_vgva_atsp1.sql` (window 7-8 Sep): DELETE 58 / INSERT 57, `sst` 1173 -> 1172. Backup `sst_before_062_20261119.csv`
  (md5 1DA0E5A21A302F14B7C5087784BACB27 = after 061); dry-run ROLLBACK (total 1172); apply COMMIT (standing approval). Verified: after md5
  5FE8349581E9441061D4E55324393F07, Sept C = VM 902 / 902 and 7-8 Sep 57 / 57 (0 differences), audit 0 Sept deviations (179 = May 2025
  baseline), `/sst/grouped` 7 / 8 Sep 200 (8 Sep shows `{vGVA.atSP-1}` and pbtc `fail interrupt - {FSP.2-1a}`, no `{FSP.2-3}`).

## 2026-11-19: migration 061, eGVA Set Prio share (D1 / D2) + 7-8 Sep HC4 insert hardcode (APPLIED)
- User: "yes kerjakan D1 dan D2 dulu sesuai Lucid" and "update 7-8 dengan SST dari HC4, yaitu AD-AI, dari baris 240" (aeth 03:04 HC row:
  "Hardcode di C"). System C cc06eef: AMB-125 (CzRxN42jyYBi take-Share, XHG~oU4dpIWX CSP Share) and AMB-126 (`insert` scope, 3 rows in
  `data_source/gsheet_packages_mvp/set_story_hardcodes.csv`, column `hc_aq`). Month 904 -> 903: D1 / D2 change 6 rows (3-4 Sep peth 4 Sep
  02:55 / 05:03 dePrio moves to the cMCE; `pass RT - {RT Scan}` gone on peth 16 Sep 04:46, fxeth 22 Sep 08:58, fxbtc / abtc 27 Sep 01:31);
  7-8 Sep HC4: aeth 8 Sep 03:04 Blue vGVA `#tSP-4` + `{FSP.2-1a}` on pbtc (`#isoeGVA #dePrio`), aeth 03:05 FSP, 03:22 cMCE, 08:02
  `1SP cMCE #Set=3`; pbtc 03:05 {FSP.2-3} and pbtc FrA / landing / regSVA 03:07-03:36 gone (AMB-119/120), pbtc 16:29 `#Set=4`.
- `061_update_sst_sept_egva_share_hc4_insert.sql`: DELETE 904 / INSERT 903, `sst` 1174 -> 1173. Backup `sst_before_061_20261119.csv` (md5
  40EEF7D1B86FBFB1FFED29D16C213CE8 = after 060); dry-run ROLLBACK (window 903, total 1173); apply COMMIT (standing approval).
  Verified: after md5 1DA0E5A21A302F14B7C5087784BACB27, Sept C = VM 903 / 903 (0 differences), audit 0 Sept deviations (179 = May 2025
  baseline), `/sst/grouped` 200 (8 Sep shows aeth 03:04 / {FSP.2-1a}).

## 2026-11-22: migration 071 - 7-8 Sep HC5 (APPLIED, standing approval 2026-11-12 + "reload VM selalu")
- Inputs: canonical B A `763422a` (aeth only changed: engine-fed AQ 0 at 7 Sep 21:55 / 22:20, 8 Sep 00:02; aeth xPip moved to 03:05 by `single_story_time_hardcodes.csv`), set_story_hardcodes without the 7 HC4 aeth rows, peth 2-postMCE hc_time 05:05; B `3fc2ae0` (month fixture rebuilt), C `2286c76` (golden g4 re-derived, no engine change). Gates: A 2809 / 121, B 864 / 2663, C 4038 / 54 / 13 xfailed; GATE A identical; 6 CSVs identical.
- Backup `new_main_crypto/data_source/sst_server_backups/sst_before_071_20261122.csv` (1153 rows, md5 586fddfb8bd152ce3259ddacbf858413). Dry-run: window 54, total 1155, ROLLBACK. Apply: DELETE 52, INSERT 0 54, COMMIT. Verify: `gen_sst_from_c.py compare` 0 differences; audit_sst_standard on the 885 Sept rows 0 deviations; rows outside the window unchanged (1101); API `/api/v1/sst/grouped` 7 and 8 Sep = 200.
- Rows out (VM before): aeth 21:55 / 22:20 / 00:02 preAQ, aeth 03:04 Blue vGVA xPip `#tSP-4`, aeth 03:05 FSP, aeth 03:22 `cMCE #dePrio`, pbtc 03:04 FSP `#isoeGVA #dePrio`, pbtc 04:48 `cMCE`, peth 03:05 `2-postMCE`. Rows in: aeth 01:03 `ShadowBlue VA1 #Set=1`, aeth 03:05 `RT Blue VA2 normal xPip #Set=1` (`fail RT - {RT Scan}`), aeth 03:22 `cMCE`, pbtc FrA1-nMR AO 03:07 / FrA1 AC + FrA2 AO 03:31 / FrA2 AC + nMRE-Landing + regSVA 03:36, pbtc 04:48 `cMCE #dePrio`, peth 05:05 `2-postMCE #Set=1`.
- Rollback: re-apply the 070-era window rows from the backup CSV (same generator, `replace` mode with the backup window rows), not a blind restore.

## 2026-11-23: migration 072 - 7-8 Sep {FSP.2-1} narrow btSP-exempt interrupt (APPLIED, standing approval 2026-11-12)
- Inputs: C `1b10fcb` (AMB-143, DECISIONS, golden g4: G4-41 divergence resolved, golden report 880 rows), canonical B unchanged. Gates: C 4063 passed / 54 skipped / 12 xfailed with AQSET_B_DIR, ruff / format / mypy 0; month 885 -> 880 rows, only the 7-8 Sep window changes (rows outside identical).
- Backup `sst_before_072_20261123.csv` (1155 rows, md5 630be79e6ad8b6fde01659dad1ab3376). Dry-run: window 49, total 1150, ROLLBACK. Apply: DELETE 54, INSERT 0 49, COMMIT. Verify: `gen_sst_from_c.py compare` 0 differences; audit_sst_standard on 880 Sept rows 0 deviations; rows outside the window unchanged; API `/api/v1/sst/grouped` 7 and 8 Sep = 200.
- Rows out: pbtc 03:07 FrA1-nMR AO, 03:31 FrA1-nMR AC / FrA2-nMR AO, 03:36 FrA2-nMR AC / nMRE-Landing / regSVA, 04:48 `cMCE #dePrio`; in: pbtc 03:05 `FSP` `#isoeGVA #dePrio` (`fail interrupt - {FSP.2-1}`), 04:48 `cMCE` (status None). Rollback: re-apply the window rows of the backup CSV with the generator (`replace`), not a blind restore.


### Migrations 076 + 077 (2026-11-26)
- 076 (21-22 Sep, replace 44 -> 42, sst 1161 -> 1159): fxeth / aeth 22 Sep 08:58 `P-offPost AQH xPip` with
  `valid void - {VoidRTQattempt.PoffPost-2}`, `pass Gate - {p-offPost.RTQ-2}`; the two `Inversion-P-offPre` rows are gone (valid void, no IQ scan).
- 077 (27-28 Sep, update 1 cell): abtc 28 Sep 16:40 adds `pass Gate - {p-offPost.RTQ-3}` after `valid void - {VoidRTQattempt.PoffPost-3b}`
  (C rule: a p-offPost gate void is shown in tandem with its gate, Lucid OuXLV9PvHB6X).
- First 077 was built from the pre-076 backup and its count guard refused (no change); rebuilt from `sst_before_077_20261126.csv`.
  Lesson: build each migration from a backup taken after the previous apply.
- Verify: compare Aug 31 17:00 .. Sep 30 17:00 C 889 = VM 889, 0 differences; audit_sst_standard 0 Sept deviations (179 old May lines, unchanged).
- Next migration: 078.

### Migration 078 (2026-11-27, Sept month replace)
- Window 31 Aug 17:00 .. 30 Sep 17:00: DELETE 889 / INSERT 873, sst 1159 -> 1143 (backup `sst_before_078_20261127.csv`, dry-run, user go).
- Content: B rules above + C AMB-145 (no `invalid void` tokens) and AMB-146 ({FrA.PostZoneExpiration} strictly after 11:00, AO row status
  `#shadowVoid`: peth 2 Sep 12:00 / 13:00, fxbtc 5 Sep 11:06 InV, pbtc 17 Sep 11:13, peth 24 Sep 12:16); new rows `Blue-VA1-XPip to eGVA`,
  `cMCE-Landing`; natural cascade of the removed pink AQHs (aeth 28 Sep 06:16 nP-1SP fails {InV-Qual.6}, no Inversion).
- Verify: compare C 873 = VM 873, 0 differences; audit_sst_standard 0 Sept deviations (179 old May lines unchanged; `#shadowVoid` added to
  ALLOWED); API 24 Sep shows `Blue-VA1-XPip to eGVA`, `#shadowVoid`, no `invalid void`.
- Next migration: 079.

### Migration 079 (2026-11-29, Sept month replace, C Wave 2 flags)
- Window 31 Aug 17:00 .. 30 Sep 17:00: 873 -> 869 rows, sst 1143 -> 1139 (backup `sst_before_079_20261129.csv`, after-copy `sst_after_079_20261129.csv`,
  dry-run clean, user "go", the user ran the apply, COMMIT). Content: C Wave 2 flags AMB-136..140 on (user 2026-11-29): FrA-xPip ReScan, pre-AQH search
  timeline, personal AQH >= 65p void, xpip_value feed, btSP rivals from the feed (C `8462df8`).
- Verify: `gen_sst_from_c.py compare` C 869 = VM 869, 0 differences; rows outside the window unchanged.
- Not verified against the sheet: the sheet has no 25-26 Sep rows, so AMB-136 / AMB-140 rows there are Lucid-only (user kept the flags).
- 2026-11-30: no load. The B `DayResetTracker` fix changed 94 B state rows (abtc / fxbtc 8 Sep) and left C byte-identical (869 rows, same sha256): no migration.
- Next migration: 080.

### Migrations 080 + 081 + 082 (2026-12-01, candles table, Max CAP columns, Max CAP backfill; ET clock for times)
- User "go" for each write; each after a clean `BEGIN..ROLLBACK` dry-run. No change to the 869 Sept rows or the 270 May rows: `sst` stays 1139.
- 080 `candles_m1` (D23 of `new_oasus_dashboard`): new table for 1-minute candles. Candle load from the System A 1-minute archive of Sept 2026
  (dry-run first): 259,169 rows = peth 43200, pbtc 43200, fxeth 43198, fxbtc 43195, aeth 43191, abtc 43185 (35 missing minutes in total, gaps
  stay gaps). MT5 volume stays NULL (operator choice). Spot checks: peth 1 Sep 12:37 ET open 2420.6 close 2425.77; fxeth 1 Sep 13:10 ET;
  aeth 31 Aug 22:49 ET.
- 081 adds `sst.max_cap` and `sst.max_cap_cum` with two CHECKs (both set or both NULL; both >= 0; the operator chose to keep the CHECKs).
  Backup `sst_before_081_20261201.csv` (1139 rows, md5 391049a200759670d47939ec19df00bc), taken before 081.
- 082 backfills the Sept rows that print `{MaxCap +V}` / `{InV MaxCap +Vp}`: 34 rows (7 of them InV) from System C commit 545eeb1 (D25 / D26).
  Regenerated from the fresh backup, 082 was byte-identical. 081 + 082 dry-ran together clean. Apply: 34 x `UPDATE 1`, `sst` 1139.
  Example: fxbtc and abtc, trading day 25-26 Sep, 26 Sep 09:22 ET, FrA4-nMR AC, V 22.8, Sigma 0 (the CAP-01 gate rejects the event: it prints V,
  adds 0).
- Verify (read-only): 0 differences in the window 2026-08-31 17:00 .. 2026-09-30 17:00; rows outside the window unchanged.
- Release `new_oasus_dashboard` v0.1.9 (tag = commit 1b868ca, api and web) went to the VM the same day after the DB steps; details in
  `new_oasus_dashboard/docs/deployment/go-api-deploy-plan.md`.
- Process lesson (R4 slip, nothing printed or stored): during the deploy one command run by the session ran `grep` on the VM file `deploy/.env` with its
  output discarded. Take the edge hostname from `docker logs oasus-v2-edge-1`, never from `.env`.
- Open: visual check of the Chart page and the Max CAP column with a real login (operator). v1 parity golden test stays red because the VM `sst`
  drifted (1139 rows vs the 1159-row fixture snapshot); unchanged by this work.
- Next migration: 083.

### Migrations 083 + 084 (2026-12-01/02, whole Sept month from System C after the 2026-12-01 issues 1-6; Max CAP backfill)
- User "go" for each write; each after a clean `BEGIN..ROLLBACK` dry-run. Cause: user issues 1-6 of 2026-12-01 (24-25 / 25-26 Sep); fixes in B `cdb5945` (D-7 first POSITIVE MR1 close; D-8 FrA ends at the EZreg start) and C `7489f70` (AMB-147..153, AMB-136 off), canonical B regenerated from A `7d44705` (OA-INC-11, backup `4aba838`). Operator answers: C `docs/DECISIONS.md` 2026-12-01 entries and B `docs/DECISIONS.md`.
- 083 `083_update_sst_sept_month_20261201_from_c.sql` (+ `.preview.csv`): window 2026-08-31 17:00 .. 2026-09-30 17:00 replaced from C 897 rows (hardcodes from `set_story_hardcodes.csv`): DELETE 869, INSERT 897; `sst` 1139 -> 1167. Backup `sst_before_083_20261201.csv` (1139 rows, md5 d622c5888eda011c2db86c0fc3eaca90); after-copy `sst_after_083_20261201.csv`. `gen_sst_from_c.py compare`: C 897 = VM 897, 0 differences.
- Changed rows of the month (the rows of `sst` that differ from the pre-083 table, summed by chart): abtc 2, aeth 43, fxbtc 35, fxeth 17, pbtc 27, peth 73 (the same 197 rows as Pipeline Data reload #26). Examples: fxeth 25 Sep 01:28 Blue vGVA xPip now `pass RT` + `pass btSP - {vGVA.btSP-4}` + `pass btSP - {vGVA.btSP-00}`, FrA1 / FrA2 / cMRE-Landing / regSVA rows 01:28-04:55; fxbtc and abtc 25 Sep 03:46 RT pink normal xPip `fail RT`; new nP-1SP AQH rows (peth / fxeth / aeth 20 Sep 02:58, pbtc 21 Sep 09:02, peth 27 Sep 06:01 `fail RTQ - {nonP-1SP...}`); abtc 26 Sep FrA5 rows gone; full list in C `docs/DECISIONS.md` 2026-12-01.
- 084 `084_backfill_sst_max_cap_sept.sql`: `max_cap` / `max_cap_cum` on 40 Sept rows (13 InV) from the after-083 COPY (`gen_sst_max_cap_backfill.py`; 083 itself writes no max_cap). `sst` stays 1167. Dry-run clean; after apply `gen_sst_max_cap_backfill.py verify` = 0 differences and `gen_sst_from_c.py compare` = 0 differences; after-copy `sst_after_084_20261201.csv`.
- Audit: `audit_sst_standard.py` on the after-084 copy = 0 deviations on the Sept rows (the 179 deviations are all in the 270 May 2025 rows, unchanged).
- Pipeline Data reload #26 (see `11-SEPT-2026-LOAD-AND-COMPARE.md`) was applied for the same B; the `sst` rows and the Pipeline Data rows now come from the same canonical B.
- Next migration at that time: 086 (note 2026-12-04: 085 was taken on 2026-12-02 by `085_add_candles_m1_spread.sql`, column `candles_m1.spread`,
  dashboard-v2 v0.1.12 / D29, `new_oasus_dashboard/docs/PROGRESS.md`; it does not touch `sst`).

### Migrations 086 + 087 (2026-12-04, Sept month from System C on the new canonical B; Max CAP backfill) and Pipeline Data reload #27
- User "Go, reload VM (Rek.)" (2026-12-04); each write after a read-only backup and a clean `BEGIN..ROLLBACK` dry-run. Cause: user reports of 2026-12-04 on 26-29 Sep (`ECC/PROGRESS.md` SST-SINGLE-FIXES-20261204): B `a1667b6` (P27 / P28 = D-10 / D-11), A `930bd4b` (canonical B regenerated, OA-INC-12), C `40a1ac4` (AMB-155 / D-12 + month re-pins, 876 rows).
- 086 `086_update_sst_sept_month_20261204_from_c.sql` (+ `.dryrun.sql`, `.preview.csv`; `new_main_dashboard/backend/migrations/`): generated by `gen_sst_from_c.py replace` from the C month CSV (C `40a1ac4`, sha256 `9d71f462889030822181331e8d3f7ba5163d5d56004fd848df1b647ba3ec80bb`, 876 rows) and the read-only COPY backup `new_main_crypto/data_source/sst_server_backups/sst_before_086_20261204.csv` (1167 rows). Pre-check: `gen_sst_from_c.py compare` of the old C month (897) vs the VM = 0 differences. Window 2026-08-31 17:00 .. 2026-09-30 17:00: 897 rows replaced by 876; `sst` 1167 -> 1146. Dry-run (ROLLBACK) clean, then applied.
- Verify: `compare` = C 876 / VM 876 / 0 differences; the 270 rows outside the window are byte-identical to the backup. Rows per trading day (`date` column): 19-20 Sep 33 -> 20, 20-21 Sep 38 -> 37, 26-27 Sep 54 -> 53, 27-28 Sep 49 -> 43.
- 087 `087_backfill_sst_max_cap_sept.sql` (+ `.dryrun.sql`, `.preview.csv`): generated by `gen_sst_max_cap_backfill.py backfill` from the same C CSV and a COPY of the after-086 table (086 itself writes no `max_cap`). 36 rows set, 9 of them InV (was 40 / 13 after 084). The 4 InV rows that are gone with 086: aeth 27-28 Sep, 28 Sep 06:20 / 06:25 `InV FrA1-cMR AC` / `InV FrA2-cMR AC`, and fxeth 19-20 Sep, 20 Sep 03:37 / 03:47 `InV FrA1-nMR AC` / `InV FrA2-nMR AC`. Dry-run clean, then applied; `gen_sst_max_cap_backfill.py verify` = 0 differences; `compare` = 0 differences; `sst` stays 1146.
- Audit: `audit_sst_standard.py` DEVIATIONS 179 before and 179 after, all the pre-existing legacy May 2025 rows (unchanged). Set# follows rule 333 -> 329 (fewer rows).
- Pipeline Data reload #27 (tag `aqgta27_20261204`, 95 rows, md5 verified 6/6; see `11-SEPT-2026-LOAD-AND-COMPARE.md`) was applied for the same B; the `sst` rows and the Pipeline Data rows come from the same canonical B.
- VM health after the changes: `/api/health` 200 on the edge; containers healthy: oasus-v2-api / web / edge, dashboard2-backend, crypto_live. `crypto_live` started 19:32 UTC, before the reload was applied (about 19:46 UTC), so it was not caused by this work; no errors in its logs.
- Open: the visual check by the operator; `compare_vm_sept.py` could not run (HTTPS v2 edge on :3000, pipeline endpoint 401 without a login; its `BASE` is stale), so reload #27 was verified by md5 only.
- Next migration: 088

### Migration 099 (2026-12-09, Oct 2026: fxeth cMCE hardcoded to 06:55, OA-INC-21) and Pipeline Data rows reload `aqgta_fxeth_cmce0655_20261209`
- Note: the loads 088 .. 098 (Oct 2026 insert / Max CAP, AMB-161..165, cMCE MR 3 companion label 097 / 098) are logged in `../DEPLOYMENT-PLAN.md` and `10-NEXT-ACTIONS-AND-PENDING.md`, not in this file.
- Operator go for each step 2026-12-09 (decision 'hardcode agar cmce di 06:55'; evidence `15-OCT-2026-LOCAL-DATA.md` section 12 update, incident `docs/INCIDENTS.md` OA-INC-21). Order: rows reload, then `sst`.
- Rows reload (fxeth only): live `fxeth_V5_maincrypto.csv` md5 `e9594fb655b8491e4ca0c88ff54fedb8` -> `16e1413136f3b14e5690df1baf293f50`, 3329 rows -> 3329, 2 rows moved 17 Oct 09:48 -> 06:55; `deploy.sh` guards ok; backup folder `rows_backup_pre_aqgta_fxeth_cmce0655_20261209` on the VM (restore: `cp -a` the folder contents back into `rows/`), upload folder `upload_aqgta_fxeth_cmce0655_20261209`; the other five V5 files untouched (peth `f63a2ff1...`, pbtc `5b7c6a89...`).
- 099 `099_update_sst_oct2026_fxeth_cmce_0655.sql` (+ `.dryrun.sql`, `.rollback.sql`; `new_main_dashboard/backend/migrations/`): psql `ON_ERROR_STOP`, dry-run `BEGIN..ROLLBACK` first (`DELETE 1` / `INSERT 0 1` / window 721 / total 1872), then applied. Backup `sst_before_099_20261209.csv` md5 `058e2707b6af66e892200cbf201a4e1f` (1872 rows) = the live table before. After: 1872 rows (Oct 721, Sept 881, May 2025 270), exactly one row replaced: id 42107 fx-ethusd `0SP pink cMCE #Set=1` 17 Oct 09:48 removed, id 42125 the same row at 06:55 added, 0 other changes, Max CAP rows 68; `gen_sst_from_c.py compare --max-cap` vs C: Oct 721 rows 0 differences, Sept 881 rows 0 differences; after-dump md5 `ec582deb70f8ddcb65e0b26a26ccd5a5`. Rollback: `099_*.rollback.sql` is valid right after the migration.
- Web v0.1.21 (D39 `data gap` pill, display only) is live the same day (tag `v0.1.21`, commit `63410f8`; container `oasus-web:v0.1.21` healthy; `.release-previous` = v0.1.20).
- Honest scope: the gap 16 Oct 16:53 .. 17 Oct 06:49 itself is NOT filled (fxbtc has the same 814-min hole, not touched); the MC end 06:55 is an operator decision (the live log has no MCEND line).
- Next migration: 100.

## 2026-12-10: rows reload `aqgta_pinkvgva_route_20261209` + migrations 100 and 101 (APPLIED)

APPLIED ON THE VM 2026-12-10 (operator go: 'Ya, terapkan ketiganya'): pink vGVA route (OA-INC-22) rows reload `aqgta_pinkvgva_route_20261209` + `sst` migration 100, then `sst` migration 101 (C AMB-166, `InV-Qual.4a` same chart only). Rows: live peth md5 `f63a2ff1402a35818fee6fe31702d7b2` (guard ok) -> `6e540f774c4cdee0d7cca4240747c650`, other five files unchanged; upload folder `/home/admin/upload_aqgta_pinkvgva_route_20261209`, backup `rows_backup_pre_aqgta_pinkvgva_route_20261209`. Migration 100: backup COPY md5 `ec582deb70f8ddcb65e0b26a26ccd5a5` (1872 rows), dry-run window 722 / total 1873 + ROLLBACK, apply COMMIT, after-COPY first 1873 lines md5 `ec582deb...` (old rows untouched), new row id 42127 (poly-ethusd 14 Oct 01:19 `FrA1-cMR AO`; the sequence had advanced over the dry-run), `compare --max-cap` Oct 722 (C pink-route output) 0 differences, Sept 881 0 differences. Migration 101: backup = the after-100 COPY (tracked as `sst_before_101_20261210.csv`, now a REAL copy, md5 `a4459aaa8782d62d4a710bf82297d2dc`), dry-run DELETE 4 / INSERT 9, window 727 / total 1878 + ROLLBACK, apply COMMIT (md5 `b7a544f0d2784a59b997ab5c9916f68a`), after-COPY md5 `1fc358041a59c1f9636451576aba15a6` (1878 rows), `compare --max-cap` Oct 727 rows 0 differences and Sept 881 rows 0 differences against the C output of AMB-166. Live `sst` now 1878 rows (Oct 727, Sept 881, May 2025 270), Max CAP rows 69. Rollbacks: rows `cp -a <backup>/. /home/admin/dashboard2/data/rows/`; sst `101_*.rollback.sql` first, then `100_*.rollback.sql`. Still open (operator): pink vGVA MaxCap, C row shape for the pink vGVA, dePrio'd same-chart personal tSP for 4a.

## 2026-12-10: rows reload `aqgta_np0sp_mcend_20261210` + migration 102 (APPLIED)

APPLIED ON THE VM 2026-12-10 (operator go: 'go terapkan opsi A ke VM'): nP-0SP AQH label at the first strict-PostZone MC end (OA-INC-23, B P38 / D-23): Pipeline Data rows reload `aqgta_np0sp_mcend_20261210` + `sst` migration 102. Rows (the first SSH attempt dropped before anything ran; retried): live md5 abtc `47ece019672b342bfb1aee4bb1ff1d8b`, fxbtc `8854bc8e395dbb039189f9b81c7e8d85`, fxeth `16e1413136f3b14e5690df1baf293f50` (guards ok) -> abtc `c69d22d1ad1a661ef095919cc17fd86c`, fxbtc `434df4599b813af87fa0d67bd0b53710`, fxeth `fb90aa9b67c326a1db2f0b049a824011`; aeth, pbtc, peth unchanged; upload folder `/home/admin/upload_aqgta_np0sp_mcend_20261210`, backup `rows_backup_pre_aqgta_np0sp_mcend_20261210`. Migration 102: fresh backup COPY md5 `1fc358041a59c1f9636451576aba15a6` (1878 rows, identical to the tracked `sst_before_102_20261210.csv`), dry-run DELETE 18 / INSERT 24, window 733 / total 1884 + ROLLBACK, apply COMMIT (md5 `8e1b973826869bdbbbc94441a1a62aa9`), after-COPY md5 `e1da6faff94eb3c4238cafeb7d6c34c4` (1884 rows); `compare --max-cap` Oct 733 rows 0 differences (C rerun by the lead on the committed canonical B) and Sept 881 rows 0 differences. Live `sst` now 1884 rows (Oct 733, Sept 881, May 2025 270), Max CAP rows 69. Rollbacks: rows `cp -a /home/admin/dashboard2/data/rows_backup_pre_aqgta_np0sp_mcend_20261210/. /home/admin/dashboard2/data/rows/`; sst `102_*.rollback.sql` (content-identical, ids differ). Still open (operator): the 2 `RT Blue VA2 normal xPip | cMCE` Oct rows (abtc 6 Oct 03:07, fxbtc 7 Oct 01:59), pink vGVA MaxCap, C row shape for pink vGVA, dePrio'd same-chart personal tSP for 4a.

## 2026-12-13 — migration 108: 'Pink vGVA xPip' rows Oct + Nov 2026 (C AMB-173, operator D-35 / D-40)
- Rows added: poly-ethusd TD 13-14 Oct 2026-10-14 01:19 ET `Pink vGVA xPip` `#tSP-1 #shadowVoid` 10.7 (id 44536);
  amarket-ethusd TD 15-16 Nov 2026-11-16 01:00 ET `#tSP-4 #shadowVoid` 10.3 (id 44538); fx-ethusd TD 15-16 Nov 2026-11-16 01:00 ET `None` 10.2 (id 44539).
  poly-ethusd 2026-10-14 01:19 `FrA1-cMR AO` `#shadowVoid` re-inserted unchanged (42127 -> 44537) to keep the C same-minute order.
- Backup `sst_before_108_20261213.csv` (2727 rows, md5 41e8cbcb...); dry-run 2460 / 2730 / ROLLBACK; apply COMMIT; after 2730 rows, max_cap 103,
  md5 cb2280b4856e1acbcfa20a10c6c53837; compare --max-cap 0 differences Sept 898 / Oct 750 / Nov 812; audit 179 deviations (May 2025 only).
- Rollback (operator go only): `108_update_sst_octnov2026_pink_vgva_xpip_row.rollback.sql` (md5 8b20a58c) restores the backup byte for byte.

## 2026-12-13 — DB-SCHEMA-V2 P0 / P1 + nightly backup on the VM (operator D-42)
- Read-only pg_dump first (15 MB, 46 tables). Chained dry-run of P0_001..P1_011 in one transaction = all applied inside, ROLLBACK, nothing persisted.
- Applied one by one through `ops/oasus_apply_sql.sh`: ledger shows oasus P0_001 / P0_002 / P1_010 / P1_011 and legacy_sst 107 / 108 applied; `sst` stays 2730.
- Backups: systemd user timers (01:30 ET nightly, Sunday 03:00 ET restore drill), first runs OK (restore: 57 count lines identical incl. sst md5).

## 2026-12-13 — oasus sst load_run 2 + v1 release 2, P1_012 (operator go)
- load_run 2 = `legacy_import` of `public.sst` after 108 (2730 rows, COPY TEXT sha256 70486246...); dry-run then apply; v1 release 2 -> run 2 (guard 0 / 0); parity 2730 = 2730, md5 250566d7... both sides. Ids 1 were consumed by rolled-back dry-runs.
- P1_012 guard hardening (after a read-only verification found 6 latent gaps; council review folded in): backup 09:46 ET, dry-run, apply ~09:47 ET (sha256 214463f0...). `public.sst` 2730 unchanged, API v1 still reads `public.sst`.

## 2026-12-14 — migration 109 PREPARED (NOT APPLIED): Nov 2026 D-45 Personal AQH strict-before + D-46 gate scan (OA-INC-26)
- Operator 2026-12-14 'Go: MR1-only + reload' (canonical Nov B write + VM reload approved; each VM step still needs its own fresh go, R16).
- Order: rows patch `aqgta_personal_aqh_strict_before_20261214` (pbtc `d61d63eb` -> `cfb4959f`, peth `774ea46d` -> `457dd87a`, 1 `AQGTAtype` cell each),
  then `109_update_sst_nov2026_personal_aqh_strict_before_gate_scan.sql` (md5 afd6e3fb..., 5 groups, 10 out / 6 in, sst 2730 -> 2726, max_cap 103),
  then a new `legacy_import` load run + v1 release (API v1 reads `oasus_v1.sst`).
- Rows (ET): poly-ethusd TD 24-25 Nov 25 Nov 03:19 `P-offPost AQH xPip` `#iSP` + `Inversion-P-offPost` -> `P-offPre AQH xPip` `#tSP-2`
  (`pass Gate - {p-offPre.RTQ-1}`, `pass RTQ - {p-offPre.RTQ-1or1}`, `pass btSP - {neutral}`), `1-postMCE #Set=1` None -> `#dePrio`; poly-btcusd 04:27
  `eGVA #tSP-2` -> `#tSP-3`; poly-ethusd 06:43 `FSP` removed; poly-btcusd TD 29-30 Nov 30 Nov 01:12 `P-offPost AQH xPip` removed, 16:57 `4-postMCE` removed.
- Backup `sst_before_109_20261213.csv` (= after-108 COPY, 2730 rows, md5 cb2280b4...); scratch PG 18.7 simulation clean (DEPLOYMENT-PLAN top entry).
- Rollback (operator go only): `109_*.rollback.sql` (md5 5168de7e, exact) then re-publish v1 run 2; rows `cp -a` from `rows_backup_pre_aqgta_personal_aqh_strict_before_20261214`.

## 2026-12-14 — migration 110 PREPARED (NOT APPLIED): Sept + Oct + Nov 2026 D-49 Personal-offPost needs the chart's own preMCE (OA-INC-27)
- Operator 2026-12-14 (D-49 final): 'Yang di sheet keliru then, logic untuk offpost aqh wajib ada preMCE! Lucid logic selalu benar!'. Sheet override: 'sept 2026' fxbtc / abtc TD 4-5 Sep 10:57 `P-offPost AQH xPip` + route are wrong by this rule (Lucid wins).
- Order: rows patch `aqgta_personal_offpost_needs_premce_20261214` (six charts, `AQGTAtype` / `DomainName` cells), then `110_update_sst_sept_nov2026_personal_offpost_needs_premce.sql`
  (md5 e3a33145..., 64 groups, 84 out / 21 in, sst 2726 -> 2663, max_cap 103 -> 91), then a new `legacy_import` run + v1 release.
- Removed `P-offPost AQH xPip` (ET): fx-btcusd + amarket-btcusd 5 Sep 10:57; poly-btcusd 13 Sep 06:17, 15 Sep 08:45; poly-ethusd 24 Sep 10:38; amarket-btcusd 28 Sep 06:59, 16:40;
  poly-ethusd 19 Oct 10:28, 25 Oct 12:31, 30 Oct 08:58; poly-btcusd 24 Oct 06:28; amarket-ethusd 3 Nov 10:10, 24 Nov 05:06; amarket-btcusd + fx-btcusd 15 Nov 10:54; poly-ethusd 15 Nov 11:04; fx-ethusd 21 Nov 16:20.
- Backup `sst_before_110_20261214.csv` (= after-109 COPY, 2726 rows, md5 8c72a820...); scratch PG 18 simulation clean (DEPLOYMENT-PLAN top entry).
- Rollback (operator go only): `110_*.rollback.sql` (md5 5be30e1c, exact) then re-publish v1 run 10; rows `cp -a` from `rows_backup_pre_aqgta_personal_offpost_needs_premce_20261214`.

## 2026-12-20: migrations 116-120 + rows package + ledger reload PREPARED (OA-INC-28), NOT APPLIED
- Cause: B D-53 / D-54 and C AMB-176 / AMB-177 change the output (see the DEPLOYMENT-PLAN entry). Files (dashboard repo `backend/migrations/`): 116 `.sql` md5 `b1484fef204cc38f1023f27e81bbcc21`, 117 `f1f36e5a2470dd8658896d67d8cd294f`, 118 `5bbe7843861692deccef1ed7adc8f606`, 119 `6bed842c04f705e80a04db3d5005c116`, 120 `1a3c43f4ff6f000becca37a40b82c08a`; exact rollbacks beside them.
- Row deltas: 116 3 out / 1 in, 117 10 / 6, 118 10 / 6, 119 9 / 7, 120 23 / 11; sst 4487 -> 4463 (Z1 2663 -> 2653, Z2 1824 -> 1810), max_cap rows 123 -> 116; the changed rows equal the OA-INC-28 regen lists (test report).
- VM surfaces read-only 2026-12-20: public.sst 4487 (ids md5 `0f8905b80436c20ec82bd00d465499db`), release v1 = run 14, v1_z2 = run 90, api_v1 = run 4, api_v1_z2 = run 92, zone_control Zone 2 serve_sst / serve_pipeline = t. Pipeline rows package `aqgta_d53_d54_20261220`.
- Order for the operator (each its own go): push B + C + A; backup; rows package; 116, 117, 118; Zone 1 ledger run + v1; 119, 120; Zone 2 sst run + v1_z2; Zone 2 pipeline run + api_v1_z2; worker image in a flat window; Dec backfill `--supersede-final` TD 12-07, 12-08, 12-15, 12-16, 12-17; read-only watch. Details and rollbacks: the runbook named in the DEPLOYMENT-PLAN entry.

## 2026-12-20 (later): rows package + migrations 116, 117, 118 APPLIED (OA-INC-28, Zone 1)
- Operator go for the rows package and 116, then for 117 and 118 (R16, each dry-run first). Rows package `aqgta_d53_d54_20261220`: guards ok (4 live md5 = build), applied, new md5 aeth `8d0c2f20`, fxeth `c4ce3a5a`, pbtc `65c62152`, peth `b5a36cb5`, line counts unchanged, backup folder `rows_backup_pre_aqgta_d53_d54_20261220` on the VM.
- sst: 116 (3 rows out, 1 in) 4487 -> 4485; 117 -> 4481; 118 -> 4477 (Zone 1 2653, Zone 2 1824, max_cap 119). Backups `sst_before_117_20261220.csv`, `sst_before_118_20261220.csv`, `sst_before_119_20261220.csv` (after 118) tracked in `data_source/sst_server_backups/`.
- Verify: `gen_sst_from_c.py compare --max-cap` with the new C outputs: Sept 865 / Oct 729 / Nov 789 rows, 0 differences; `audit_sst_standard.py` deviation list identical to the one on the pre-116 backup (no new deviation). Hub tests: `D54_RETRACTED_ON_THE_VM` and `CONVENTIONS_DIFFER` emptied (no raw / served difference left on the refreshed backup).
- Open: Zone 1 ledger run + v1 publish, 119 / 120, Zone 2 ledger, image v0.1.6 + Dec backfill.

## 2026-12-20 (later): Zone 1 ledger run 96 published on v1 (OA-INC-28, step 3)
- Operator go for this step (R16). COPY of the Zone 1 rows after 118 = 2653 lines; `sst-load --kind legacy_import` -> run 96 (`complete`, 2653 rows, run_key `35fcb78d..`); dry-run `ROLLBACK` clean, apply `COMMIT`; `publish_sst_release.sql -v run_id=96` dry-run clean, applied: release 11 on `v1` = run 96 (previous run 14, release 10 was the dry-run row rolled back); `v1_z2` unchanged (run 90).
- Verify: `parity_sst_v1_history.sql` = history 2653 | 2653 | 0 | 0, md5 equal (`fa934173..`); 609 live Dec rows served as before; six `oasus-trade-watch` units active, armed, kill=false, no alert. Rollback: `publish_sst_release.sql -v run_id=14 -v reason=rollback`.
- Open: sst 119 / 120 (Zone 2), Zone 2 ledger (v1_z2 + api_v1_z2), image v0.1.6 + Dec backfill.

## 2026-12-20 (later): sst 119 + 120 (Zone 2) APPLIED (OA-INC-28, step 4)
- Operator go; each migration dry-run `ROLLBACK` clean first, then applied. 119: 4477 -> 4475 (Zone 2 1822, max_cap 118); 120: 4475 -> 4463 (non-Zone-2 2653 = 2652 `Zone 1` + legacy row id 55 with empty zone, Zone 2 1810, max_cap 116), all equal to the runbook table. Backups `sst_before_120_20261220.csv` (= after 119) and `sst_after_120_20261220.csv`.
- Verify: `gen_sst_from_c.py compare --zone 2 --max-cap` with the new Zone 2 C outputs: Sept 682 / Oct 521 / Nov 607 rows, 0 differences; `audit_sst_standard.py --zone 2` deviation list identical before 119 and after 120. Hub oasus_trade tests 1104 passed.
- Open: Zone 2 ledger (sst batch 1810 + pipeline 23866 rows, v1_z2 / api_v1_z2 publish = point of no return, fix-forward), image v0.1.6 + Dec backfill. Zone 2 pages that read the ledger still show the old Zone 2 data until that step.

## 2026-12-20 (later): Zone 2 ledger run 98 (sst) + run 100 (pipeline) published (OA-INC-28, step 5)
- Operator go (R16), every write dry-run `ROLLBACK` first. sst: COPY of the 1810 Zone 2 rows -> `sst-load --zone 2 --kind batch` -> run 98 (`complete`, 1810 rows, run_key `95833b20..`); `publish_sst_release.sql -v channel=v1_z2` -> release 13 = run 98 (previous run 90). Parity `parity_sst_v1_history.sql -v zone=2` = 1810 | 1810 | 0 | 0, md5 equal (`3ce3fc20..`).
- Pipeline: 18 files (6 charts x 2026-09/10/11 from `_regen/zone2_d53_d54_20261220`) -> `pipeline-load --zone 2` -> run 100 (`complete`, 23866 rows); `publish_pipeline_release.sql -v channel=api_v1_z2` -> release 6 = run 100 (previous run 92). The generated SQL md5 is `28b6175ce775f5f9c8b033fc12402111` only with Python 3.10 AND the file order chart-alphabetical, month ascending (abtc, aeth, fxbtc, fxeth, pbtc, peth); an order peth-first or a Python 3.13 run gives another md5 (order in the `COPY` and `importer_python` in `load_run.params`), the data is identical (same run_key `369a2f7a..`, input sha256 `79cfb4c1..`). The first attempt (3.13, other order) was NOT applied.
- Metadata note: Zone 1 run 96 and Zone 2 run 98 were generated with Python 3.13.3 (`load_run.params.importer_python`); append-only, harmless (run_key and rows do not depend on it). Run ids 95 / 97 / 99 are consumed by the dry-runs (sequence).
- Verify (read-only): `pipeline_release_current` api_v1 4 / api_v1_z2 100, `sst_release_current` v1 96 / v1_z2 98; peth Zone 2 TD 2026-09-11: run 92 had `FrA2-nMR AO` 08:04 and `FrA2-nMR AC | EZreg` 08:05, run 100 has only `FrA1-nMR AC | EZreg` 08:04 and a plain `EZreg` at 08:05; view `oasus.pipeline_v1_row_zone` = 55241 rows (31375 Zone 1 + 23866 Zone 2), 0 rows `FrA2-nMR AO` on that day; Zone 2 FrA AO rows 183 -> 171. The Go API itself was not queried (web :3001 needs a login, API container not exposed); the view is what it reads.
- Rollback: `publish_sst_release.sql -v run_id=90 -v channel=v1_z2 -v reason=rollback` and `publish_pipeline_release.sql -v run_id=92 -v channel=api_v1_z2 -v reason=rollback` (releases are append-only; the old runs stay as history) - but then the public.sst Zone 2 rows (120 / 119) no longer match the served ledger, roll those back first.
- Open: image `oasus-live` v0.1.6 + Dec backfill (flat window ~17:20 ET), optional connector unit for `vanished_open`, Step 7 watch.

## 2026-12-20 (later): image `oasus-live:v0.1.6` BUILT on the VM, NOT deployed (OA-INC-28, step 6.1)
- Operator go for the BUILD only (R16). Read-only baseline first (runbook 9.0): `oasus-live-live-1` on v0.1.5 (healthy), 88 GB disk free, tag v0.1.6 free, builder `oasus-build` running (memory cap 2 GiB, as for v0.1.0-v0.1.5).
- Pins (label `org.oasus.commits`): A `aa53ef0f9c7d` (hub HEAD, pushed), B `957adbad5345` (D-53 `b0e2df2` + D-54 `957adba`), C `dc454737c4ff` (AMB-176 + AMB-177), D `995702f4889c` (HEAD, `oasus_db` only). v0.1.5 was A `59d9904c514f` / B `90636c479ded` / C `d1508f91e062` / D `39deccdeb0b2`.
- DECISION recorded: A is pinned at HEAD, not at the v0.1.5 commit, because HEAD is the only A + B + C combination the hub CI tested together. Consequence: v0.1.6 also carries the Zone 2 live worker code of A (`66d9837`, `3a2d23e`, ADR-002). It stays DARK: `oasus.zone_control` Zone 2 `write_enabled` = false (read-only SELECT 2026-12-20), so per cycle the worker probes the fence once and neither computes nor writes Zone 2; Zone 1 is unchanged. Opening that fence is a separate operator go. If the operator wants an image WITHOUT the Zone 2 pass, rebuild as v0.1.7 with `--a 59d9904c514f` after a compatibility test (that combination was never tested).
- Context built locally by `deploy/live/build-context.sh --b 957adba --c dc45473 --tag v0.1.6` (B header template check passed: 101 columns), copied to `/home/admin/live-build/v0.1.6` (new folder, `sha256sum -c SHA256SUMS` all OK), built with `docker buildx build --builder oasus-build --load` -> image id `46131d7d7328`, 227 MB, `EXIT=0`, log `/home/admin/live-build/build-v0.1.6.log`.
- Checks: label as above, user 10001, entrypoint `python -m oasus_live`; the build's own compileall, import and no-hardcode steps passed; offline throwaway container (`--network none`) imports `oasus_live.__main__`, `backfill.__main__`, `health`, `zone`; the only non-py `*hardcode*` file is the `.pyc` of C's code module (same in v0.1.5). The running container is untouched (v0.1.5, Up, healthy); nothing served changed.
- Rollback of the build: `docker rmi oasus-live:v0.1.6` (nothing runs it). Deploy = next step: flat window (~17:20 ET), connector disarmed or verified flat, `live.vars` to v0.1.6 + compose up (README step 9.7 / 9.8), then Dec backfill per runbook Step 6.3; each its own go.

## 2026-12-20 (later): `oasus-live` v0.1.6 DEPLOYED (OA-INC-28, step 6.2)
- Operator go: "yes go, deploy v0.1.6 di jendela 17:20 ET", then "actually GO deploy NOW!" (the operator moved it ahead of the window; a scheduled 17:12 ET task was cancelled so it could not fire twice). Deployed 2026-12-20 08:20 ET = 13:20 UTC (mid TD 12-20, a Sunday).
- Flat check right before (read-only): armed t / kill f; `oasus_v1.trade_orders` no row other than closed / not_filled; 0 filled opens without a filled close (36 filled intents = 18 open + 18 close); last intent 2026-12-19 14:58 UTC; six connector units active, 120 cycles of the last 10 min with unsettled 0, no `failure=bridge`, alerts 0. The MT5 terminal itself was not queried (outside the ledger an open position is invisible).
- Switch: `cp -p live.vars live.vars.v0.1.5`, `live.vars` = `OASUS_LIVE_TAG=v0.1.6`, `docker compose -p oasus-live ... config --quiet`, `up -d` (container `oasus-live-live-1` recreated, image id 46131d7d7328; compose.yaml unchanged and identical to the repo copy). Rollback = `cp -p live.vars.v0.1.5 live.vars` + the same `up -d` (image v0.1.5 stays on the VM); the database needs no rollback (runs are append-only).
- Verify: healthy after about 70 s; smoke `--secret --tmpfs --db --sr` all ok (`failed: []`, role `oasus_live_writer`, 6 charts SR levels 96 / 50); 82 MiB of 1 GiB, 4 pids; first v0.1.6 cycle 9615 (13:21:05 UTC) `ok`, 11.8 s, inserted 31 sst rows + 509 pipeline rows, `c_rows` 31 (same as v0.1.5); log `Zone 2: write fence closed (oasus.zone_control): Zone 2 does not run`, 0 `live_cycle_zone` rows; TD 12-20 live runs 93 / 94 of the old worker went `failed` (superseded once, expected for every image) and runs 101 / 102 are `loading`; six connector units active, 36 cycles after the deploy with alerts 0, failure -, sent 0, unsettled 0, `rows_sst` per chart unchanged (peth 15, pbtc 11, fxeth 16, fxbtc 7, aeth 22, abtc 6).
- The one `ALERT C orphan not on the allow-list (C-03): aeth 2026-12-20 03:48 ET TurnTsp(aeth, target='pink')` in the new log is NOT new: the same text is in 271 v0.1.5 cycles and C-03 alerts are in 4053 v0.1.5 cycles since 2026-12-17 (known, not a rollback trigger).
- Consequence: from the TD 12-20 rows on, the live path applies D-53 / D-54 / AMB-176 / AMB-177 (and still serves nothing for Zone 2). The Dec history (TD 12-07, 12-08, 12-15, 12-16, 12-17: 7 AO / AC-EZreg pairs) still holds the OLD rule until the backfill. Open: Dec backfill (grant per TD, 24 h, dry-run first), optional connector unit for `vanished_open`, Step 7 watch of the first D-54 / D-53 minute.

## 2026-12-20 (later): Dec backfill under `oasus-live` v0.1.6 - TD 12-07 + 12-08 DONE, TD 12-15 / 12-16 / 12-17 HELD (OA-INC-28, step 6.3)
- Operator go: "yes go continue, backfill Desember" (five TDs, one by one, oldest first, each grant -> dry-run -> apply). Method per TD: `ops/live_grant_supersede.sql` dry-run then `-v apply=yes` (24 h grant on the final sst + pipeline run), then `docker compose run --rm --no-deps -T --entrypoint python live -m oasus_live.backfill --td-from TD --td-to TD --supersede-final TD --dry-run`, then without `--dry-run`. A gate (script) stopped before the apply when the dry-run had an alert, a candle revision, an ERROR log line, or a row count different from the old final run. Outputs on the VM: `/home/admin/live-build/backfill-v016-{dryrun,apply}-<TD>.{out,log}`.
- TD 12-07 APPLIED: old sst 45 / pipeline 46 -> `retired`; new sst run 105 + pipeline run 106 `complete` (v0.1.6+d995702f4889c); rows 54 / 744 unchanged. Diff of the base tables (`oasus.sst_row` keeps the rows of a retired run, the view `sst_v2` does not): sst 0 differences; pipeline 2 rows: aeth 12-07 03:17 `FrA3-cMR AO` removed and the `FrA3-cMR AC |` label gone from the 03:30 AC row (D-54).
- TD 12-08 APPLIED: old sst 47 / pipeline 48 -> `retired`; new sst 109 + pipeline 110 `complete`; rows 38 / 594 unchanged. sst 0 differences; pipeline: aeth + fxeth 12-08 04:05 `FrA3-nMR AO` removed and the `FrA3-nMR AC` label gone from both 04:18 AC rows (D-54).
- TD 12-15 / 12-16 / 12-17 NOT APPLIED (gate STOP, nothing retired). Dry-run vs the old final run (rows sst / pipeline): 12-15 53 vs 47 / 694 vs 673; 12-16 52 vs 48 / 595 vs 593; 12-17 51 vs 57 / 837 vs 865 (12-17 also carries `ALERT C orphan not on the allow-list (C-03): fxeth 02:17 EmitGlossary ... fail atSP - {eGVA.atSP-xPip}`, the same text as in the v0.1.5 worker log). Read-only analysis (rolled-back dry-runs with the rows dumped, v0.1.5 image with the idempotent skip bypassed): the difference is NOT the v0.1.6 logic. Replay v0.1.5 -> v0.1.6 differs by 0 rows on 12-15 and 12-17 and by 2 sst / 2 pipeline rows on 12-16 (fxeth 07:14 `FrA2-nMR AO` and the `| EZreg` labels removed = D-54, as expected), while the OLD live final -> replay differs by 22-27 sst rows and 88-159 pipeline rows per TD with BOTH images. The three peth pairs behind the backfill (12-15 05:36, 12-16 07:25, 12-17 06:20) have no FrA row at all in either replay. Candles are complete in the DB (1440 per chart per TD) and all poly revisions (peth 21 / 19 / 35, pbtc 5 / 13 / 17 bars) were fetched before the final cut; cause of live-final vs replay not proven (candidate: Polygon history differs from the live-captured bars, as the v0.1.5 backfill of 12-13 logged for peth). Scratch: `regen/dump_replay.py`, `dump_replay_force.py`, `cmp3.py` in the session scratchpad.
- The grants for TD 12-15 / 12-16 / 12-17 (made today, 24 h, unused) expire by themselves; running the script again grants anew.
- Open operator decision: apply none of the three, only TD 12-16 (the one real D-54 effect), or all three (history becomes replay-based, about 25 sst rows per TD move for reasons unrelated to this update).


## 2026-12-20 (later): Zone 2 Pipeline Data reloaded with the Zone 1 projection (APPLIED, operator go "reload dan perbaiki agar script zone 2 sama")
- Finding: Single Story of Zone 2 (pbtc 29-30 Nov, Image #98) showed engine values `GTA MRn-SVAk`, `emptySVA`, `regSVA`, `eGVA`, `cMCEhit`. Cause: run 100 (`api_v1_z2`) was loaded from the full canonical B csv (101 `cells` keys, `AQGTAtype` = engine `GTAtype`), while Zone 1 (run 4) is loaded from the 17-column VM projection (`vm_pipeline_reload.project()`, `AQGTAtype` := `SingleAction` label). The logic of both zones is the same; only the load skipped the projection.
- Inputs: the 18 files recorded in run 100 (located by sha256 across the scratchpad), projected with `project()` to the Zone 1 header (17 columns), LF line ends, 23866 rows (= run 100). Check on Zone 1: projection of canonical B equals the VM package rows 1964/1964 (Nov), 1923/1923 (Sept), Oct 1561 of 1562 (one 30 Sep 21:05 row outside the file window).
- `pipeline-load --zone 2` (Python 3.10, chart-alphabetical x month order) -> run 130 (`complete`, 23866 rows, 17 `cells` keys, 0 engine values), dry-run ROLLBACK ok, applied. Cell-by-cell vs run 100: 0 rows only in 100, 0 rows where any of the 16 shared cells differs, `AQGTAtype` equals run 100 `SingleAction` on 23866/23866. Published on `api_v1_z2` (release 8, run 130); `api_v1` unchanged (run 4). Rollback = publish run 100 (or 92) again. Read-only API check pbtc 30 Nov: 0 engine-valued rows.
- Tooling: RB-07 step 9 now names the projection as the required first step (same tool for both zones).
- Open (read-only, not yet checked): `api_v1` = run 4 (loaded 2026-12-13) may lack the 2026-12-20 D-53/D-54 row patches that the legacy VM files got; needs its own go.

## 2026-12-20 (later still): Zone 1 pipeline ledger `api_v1` refreshed (run 132) and web v0.1.40 deployed (operator go "cek api_v1 ... deploy NOW")
- Check (read-only): ledger run 4 (`api_v1`, loaded 2026-12-13) was stale against the six served VM CSV files: 411 rows differ in `AQGTAtype` / `DomainName` (aeth 53, fxeth 36, pbtc 74, peth 119, fxbtc 40, abtc 89; Sept-Nov). The Zone 1 page does NOT read run 4 (default zone = CSV files + live rows above the horizon); run 4 only gives `horizon_td` = its `td_to` 2026-11-30 (`oasus_v1.pipeline_live_serving`). abtc / fxbtc files (mtime 12-14) needed no D-53 / D-54 rewrite.
- Fix-forward: `pipeline-load --zone 1 --file vm_live=<chart>_V5_maincrypto.csv x6 --kind batch` (Python 3.10) from the six files as scp'd from the VM -> run 132 (31375 rows, 17 cells keys, td 2026-09-01..2026-11-30), dry-run ROLLBACK, applied, 0 differences cell by cell vs the files, published on `api_v1` (release 10, horizon unchanged 2026-11-30). Rollback = publish run 4. Independent read-only audit (3 lenses + skeptics): consistent; note: `single_action` column of the Zone 2 run 130 is NULL (the label lives in `cells->>'AQGTAtype'` and `aqgta_type`), nothing reads that column.
- Web: tag `v0.1.40` = `147d15f` deployed on the VM (D66 + D67); live check with headless Chromium after sign-in: TSP Log clean, no sideways page scroll, 0 console errors; Single Story Zone 2 / Zone 1 pbtc 29-30 Nov: 0 engine values. Details: `new_oasus_dashboard/docs/PROGRESS.md`.

## 2026-12-20 (evening): Dec backfill TD 12-15, 12-16, 12-17 with oasus-live v0.1.6 (operator go "yes go backfill")
- Decision: all three held TDs backfilled (grants of 2026-12-19/20 were still valid, so the grant step reported "already holds an unexpired, unused grant" and the existing grant was used). Per TD: dry-run, gate, apply (`oasus_live.backfill --supersede-final`), old runs retired.
- TD 12-15: sst 61 -> 135 (47 -> 53 rows), pipeline 62 -> 136 (673 -> 694), alerts none. TD 12-16: sst 81 -> 139 (48 -> 52), pipeline 82 -> 140 (593 -> 595), alerts none. TD 12-17: sst 83 -> 143 (57 -> 51), pipeline 84 -> 144 (865 -> 837); ONE alert accepted: `ALERT C orphan not on the allow-list (C-03): fxeth 2026-12-17 02:17 ET EmitGlossary(fxeth, target='pink', fail atSP - {eGVA.atSP-xPip})` (a glossary token without its row; open for the operator, not a pipeline alert, 0 candle revisions). The gate of `backfill_td.sh` was relaxed for this single known C-03 alert only (any other alert still stops it).
- Effect (CORRECTED later the same evening; the first wording 'D-54, expected' was NOT verified and was wrong): the old runs held `#iSP` rows (pbtc 12-15 05:21 P-offPre AQH + Inversion + InV FrA2-cMR AC; peth 12-17 05:24 Inversion-nP-1SP + 06:06 InV FrA2-nMR AC) that the new runs do not. These are not D-54 pairs. Read-only diff of pipeline run 84 vs 144 (TD 12-17): fxeth / fxbtc / aeth / abtc identical at A level (crossnum, MR, Entry, Exit); only the poly charts pbtc and peth differ (129-136 rows each), and the poly candle bars of those days carry revision > 0, so the replay uses the final (revised) Polygon bars while the old live final used the bars of its own cut. Likely cause, UNVERIFIED beyond this. Consequence: TSP Log 16-17 Dec (TD 12-17) now has 0 non-eGVA tSP / iSP windows (run 143 holds only eGVA #tSP-1..3), so 0 rows (it had 1 iSP window before).
- Web: TSP Log 16-17 Dec now 58 rows, 3 tSP windows, 0 iSP windows, total -10.80 pips; verified in the operator's own Chrome (claude-in-chrome connected this session): no sideways page scroll after scrolling the table to its right end, 0 console errors/warnings.

## 2026-12-20 (night): Dec backfill completed to the whole month + web v0.1.41 (operator go "backfill semua ... zone 1 ataupun zone 2", "implement dan deploy")
- Never-loaded days TD 12-01..12-06 (no run existed; candle_m1 only starts 12-03 22:00, the backfill fetches history from the worker feeds): dry-run clean (0 alerts, 1440 bars per chart, REV 0), then applied: sst 157/159/161/163/165/167, pipeline 158/160/162/164/166/168 (rows 24/53/38/33/33/34 sst, 659/418/562/671/776/741 pipeline).
- Remaining live TDs replaced with the v0.1.6 replay (grant, dry-run, gate, apply, one at a time): TD 12-09 (sst 187 / pipe 188), 12-10 (191/192), 12-11 (195/196), 12-12 (199/200), 12-13 (203/204), 12-14 (207/208), 12-18 (211/212), 12-19 (215/216). Row counts moved little: 12-09/10/11/18 identical, 12-12 sst 39 -> 38, pipe 480 -> 485, 12-13 33 -> 29 / 370 -> 360, 12-14 pipe 618 -> 589, 12-19 pipe 687 -> 685. Accepted alerts: C-03 orphans that live in the replay lead window (peth 12-06 04:00 TurnTsp on 12-09; fxeth 12-17 02:17 on 12-18 and 12-19); pipeline alerts 0. Read-only check: every TD 12-01..12-19 has exactly one complete live run per dataset, all `oasus-live/v0.1.6`; served live pipeline rows per TD equal the run row counts; TD 12-20 stays the live run.
- Sept / Oct / Nov: already regenerated and loaded under the new logic (Zone 1 sst run 96, Zone 2 sst run 98, pipeline runs 132 / 130); TSP Log read live per zone and month: Zone 1 days with windows 15 / 18 / 17, Zone 2 15 / 4 / 7, equal to the count from `oasus.sst_v2_zone` (non-eGVA tSP or iSP record per TD). Zone 2 December has no data: the Zone 2 fence is closed (operator gate), so the page shows 0 rows there.
- Web v0.1.41 (D68, `15ae988`): the smoke-order warning (position key `smoke-<stamp>-<leg>`), the `none in this range` note and the Zone 2 not-traded note are gone; deployed on the VM, `deploy.sh` ok, previous v0.1.40; verified in the operator's Chrome (17-18 Dec and 16-17 Dec: no notices, no console error, no page overflow).

## 2026-12-20 (night, later): Zone 2 December opened (operator go "yes go buka Zone 2 Desember sekarang") + MT5 demo check
- Fence: `ops/live_zone_control.sql` dry-run then apply, Zone 2 `write_enabled` false -> true (serve_sst / serve_pipeline unchanged true / true), reason `Zone_2_December_live_write_and_backfill_operator_go_2026_12_20`, zone_control_event 4, 10:52 ET. The live worker (v0.1.6) then wrote Zone 2 TD 12-20 (sst run 220 loading, `Zone 2 cycle ok`). Rollback = the same script with write_enabled=false.
- Zone 2 backfill `--zone 2 --td-from 2026-12-01 --td-to 2026-12-19`: dry-run clean (0 pipeline alerts, 1080 bars per chart of the Zone 2 window, the C-03 orphan aeth 12-16 09:59 TurnTsp in the lead window accepted), then applied: 19 complete sst runs 237..255 (rows 40/18/21/38/30/35/32/35/34/39/35/12/22/41/40/35/38/23/41). Zone 2 has no live Single Story, so no Zone 2 pipeline run exists (by design); Zone 1 untouched (19 complete runs). Web read in the operator's Chrome: TSP Log Zone 2 1-19 Dec = 4 tSP windows, 3 iSP windows, 35 rows (rows come from the sst records, no pipeline transactions), Set Story Zone 2 shows 19 trading days; 0 console errors.
- MT5 demo (operator question: no BTC / ETH in the terminal): the terminal shows OPEN positions only, all EURUSD of another party (tickets up to 333432763, 12.17), none of ours is open. The ledger `oasus_v1.trade_orders` holds 18 orders, all `closed`: 3 smoke on ETHUSD (12-18, tickets 333513586/600/605) and 15 hardcode-scenario fixture orders FrA90539..FrA90580 (2026-12-19 16:00-16:41 server label, 3 per chart: buy, buy, sell; ETHUSD for peth/fxeth, BTCUSD for pbtc/fxbtc/abtc, aeth via smoke), with broker fill price, volume, deal tickets and profit. The web terminal's History tab stayed empty even with Period = All History and balance 0.00, so the closed deals could not be shown there (limit of the web terminal, UNVERIFIED in the desktop MT5 History); BTCUSD is in its symbol list.

## 2026-12-20 (late): AMB-178 pink status fallback live - sst 121 / 122, ledger runs 258 / 259, `oasus-live` v0.1.7 (alert C-03 aeth 20 Dec 03:48)
- Cause: alert `TurnTsp(aeth, target='pink')` (aeth 20 Dec 03:48 ET): the chart had only an `nP-1SP AQH xPip` row (no pink row), so a pink-targeted STATUS was an orphan and the row showed status None. Fix = C `e88e81f` (AMB-178, display rule: a pink-targeted status or glossary falls back to the chart's ONLY non-personal AQH row; with a pink row, two nP rows, a personal AQH or another chart nothing changes).
- What-if on the real months before any write: Zone 1 Sept 865 / Oct 729 rows 0 changes, Nov 789 rows 2 cells (2 Nov 07:47 fxeth `#isoeGVA`, aeth `#tSP-3`); Zone 2 Sept / Oct 0, Nov 607 rows 1 cell (3 Nov 10:10 fxeth `#tSP-3`).
- Applied (each with backup + dry-run first): sst 121 (Zone 1 Nov, 3 rows replaced, 4463 total) and sst 122 (Zone 2 Nov, 2 rows); backups `sst_before_121_20261220.csv` / `sst_before_122_20261220.csv`. `compare` = 0 differences after both. Manifest 116-122 marked applied.
- Ledger: Zone 1 history run 258 (`legacy_import`, 2653 rows) published on `v1` (was 96), Zone 2 run 259 (`batch`, 1810 rows) on `v1_z2` (was 98); parity Zone 1 history 2653 / 2653 / 0 / 0 with equal md5, Zone 2 equal md5. Pipeline ledgers unchanged (only sst status cells moved). Rollback: `publish_sst_release.sql` back to run 96 / 98 after the migration rollbacks.
- Image `oasus-live:v0.1.7` = v0.1.6 pins (A aa53ef0f9c7d, B 957adbad5345, D 995702f4889c) + C `e88e81fd3b9d`; built with the capped builder, `live.vars` = `OASUS_LIVE_TAG=v0.1.7` (backup `live.vars.v0.1.6`), healthy, smoke ok. First cycles ok, `live_cycle.alerts` = {}; aeth 20 Dec 03:48 row now `#tSP-4`; Chrome check: no alert on Single Story, console 0 errors. Rollback: `cp -p live.vars.v0.1.6 live.vars` + `compose up -d`.
- Dec replay under v0.1.7 (forced dry-run dumps TD 12-01..12-19, both zones) vs the live runs: Zone 1 NO row change; Zone 2 only TD 12-16 aeth 09:59 `nP-1SP AQH xPip` status None -> `#tSP-5`. Not applied: a Zone 2 final run is never superseded by the backfill (`--supersede-final` is not available for Zone 2), so that one historic cell stays until the operator decides (code change or leave).
- Still open (separate decision, not part of AMB-178): glossary orphan `fail atSP - {eGVA.atSP-xPip}` on a pink target with no pink row and no nP AQH row (fxeth 17 Dec 02:17 Zone 1; Nov 21 08:03 aeth). It still logs as alert C-03 in replays of TD 12-17..12-19.

## 2026-12-21: AMB-179 + Zone 2 supersede path live - P3_040, `oasus-live` v0.1.8, Dec backfills, sst 123, web v0.1.42 / v0.1.43
- Operator go (R16), every write dry-run `ROLLBACK` first. C `cd72034` (AMB-179: a pink-targeted glossary / status with no pink row and no lone nP AQH row falls back to the chart's lone `RT Blue VA2 normal xPip` row; fxeth 17 Dec 02:17, aeth 21 Nov 08:03). Month runs identical 3.10 vs 3.13 (Sept 865, Oct 729, Nov 789).
- P3_040 applied: `oasus.live_grant_supersede_zone(date, zone, note)` (owner-only, filtered by `load_run.zone`, Zone 2 needs an open `zone_control`); backfill `--supersede-final` now allowed for Zone 2. Rollback: `P3_040_live_supersede_zone.rollback.sql`.
- Image `oasus-live:v0.1.8` (A `826669257d03`, B `957adbad5345`, C `cd72034b496c`, D `2432fa647cf1`) built and deployed, smoke ok, healthy (backup `live.vars.v0.1.7`).
- Dec backfills: Zone 1 TD 12-17 fxeth 02:17 (grants 75 / 76, runs 143 / 144 retired -> sst 268 / pipeline 269); Zone 2 TD 12-16 aeth 09:59 `#tSP-5` (grant 77, run 252 retired -> sst 271). Grant notes 75 / 76 were truncated to "AMB-179" by a quoting quirk (audit text only).
- sst 123 (Zone 1 Nov, 1 glossary cell, id 44083, 4463 total) applied, backup `sst_before_123_20261221.csv`, compare = 0 differences; Zone 1 ledger run 273 published on `v1` (release 19, was run 258), parity history md5 equal. Zone 2 Nov unchanged (`v1_z2` stays run 259). Rollback: `publish_sst_release.sql -v run_id=258 -v channel=v1 -v reason=rollback` after the migration rollback.
- Web v0.1.42 / v0.1.43 (D69): TSP Log counts pips for FrA records only, Status column bullet `FrA` / `xPip` (no data change).
- 2026-12-21 (later): TSP Log MT5 equity / margin / lot unit (web D71). P3_041 applied on the VM (dry-run then apply): five nullable columns on `oasus.trade_exec` (`account_balance`, `account_equity`, `account_margin`, `position_margin`, `contract_size`) and `oasus_v1.trade_orders` extended to 47 columns (`lot_unit`, `margin`, `equity`, `margin_pct_equity`, `equity_close`, `account_margin_open`); 18 older ledger rows keep NULL. Hub `edb47f4`: the executor reads account_info / order_calc_margin / contract size from amarkets right after each fill (best effort, never changes the outcome), `history-mimic` command (replays the real order events of a past trading day through the real executor on the demo account with the historical chart / minute / position key), `ArmGatedGateway` now delegates the three snapshot reads (without it `watch` would have lost them silently). Connector build `repo-edb47f4` active for the `oasus-trade-watch` (aeth) unit; the five `@chart` template units still ran the old `repo-e1ba834` build at that time. Web + API v0.1.45 live. Rollback: aeth drop-in `10-build.conf.before-edb47f4`; web `scripts/rollback.sh`; P3_041 rollback file (columns kept unless `-v drop_columns=1`).
