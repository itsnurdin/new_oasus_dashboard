# OASUS gold-prod live program (P1 .. P5)

Last verified: 2026-12-14 (ET), status refresh of 2026-12-13 decisions D-39 .. D-43. Owner: hub
`new_main_crypto/docs/workspace/` (mirrored, edit only here).
Source of the work: audit `AUDIT-GOLD-PROD-ABC-2026-12-12.md` (this folder) and operator decisions D-26 .. D-43
(`../Progress/07-DECISIONS-LOG.md`). Every VM write in this program needs the operator's fresh go for THAT write (R16).
VM writes done so far (each with its own go, 2026-12-13): sst migration 108 (~08:55 ET, D-40), DB-SCHEMA-V2 P0_001 /
P0_002 / P1_010 / P1_011 + nightly backup and weekly restore drill (~09:00 ET, D-42), sst load_run 2 + v1 release 2
(~09:23 ET), P1_012 guard hardening (~09:47 ET), P3_030 API read switch marker (15:54 UTC = 10:54 ET). Sources:
`../Progress/10-NEXT-ACTIONS-AND-PENDING.md` (gold-prod block) and `../DEPLOYMENT-PLAN.md`; the P3_030 time is taken
from the lead's session record and was not re-read on the VM by the author of this refresh (UNVERIFIED here).
P3 is in progress per `P3-LIVE-DESIGN.md` (this folder, revision 2; D-43).
Claims marked UNVERIFIED were not checked by the author of this file.

## 0. Goal and phases

Goal: the dashboard shows live A -> B -> C rows (per minute, ET, provisional + revision) from versioned DB tables.
Amended 2026-12-13: history stays on the month-end SR window (D-41, no causal regen; causal only for live + shadow), and
live rows are shown at /set-story from P3 on, before the shadow (D-43; the shadow P4 still gates P5).

| Phase | Name | Content | Status 2026-12-14 |
|---|---|---|---|
| P1 | Foundation | decisions turned into code behind switches, contracts, DB schema prepared, Python 3.13, council fixes | **DONE** (code done in A / B / C / D; G0..G3 answered by D-39..D-42; 108, DB P0/P1, P1_012, backups applied; open code items in section 1) |
| P2 | Causal history regen + structured contract + DB P1/P2 | Sept-Nov regen A -> B -> C with the causal SR window (D-27), hardcodes re-validated, B -> C and C -> DB contracts typed, DB-SCHEMA-V2 P0/P1 applied, first versioned loads | REDUCED by D-41: no causal regen; DB P0/P1 applied, sst run 2 + v1 release 2 published (2026-12-13); open: Pipeline Data load (D-37). P3 no longer depends on P2 |
| P3 | Live workers A / B / C + live dashboard | per-minute workers (D-30), persisted state, replay warm-up, `oasus_live_writer` runs, web live page reads the new tables | **IN PROGRESS** (D-43; design `P3-LIVE-DESIGN.md` revision 2: one `oasus-live` container, stateless per-minute replay, guarded migration `P3_031`, serving switch) |
| P4 | Shadow >= 2 weeks | live A/B/C vs batch recompute A/B/C of the same days, daily parity report, 0 unexplained differences (D-30 as amended by D-31) | NOT STARTED (still gates P5, D-43) |
| P5 | Cutover | D-43 scope: legacy writer off and a rehearsed rollback (the API v1 switch is done: P3_030 applied 2026-12-13; the web live page comes with P3) | NOT STARTED |

## 1. P1 foundation: status per item

| Item | Decision / finding | Where (repo, commit) | Status | Remaining |
|---|---|---|---|---|
| Time contract ET with IANA DST | D-28, X-TIME | A `9c8a564` clock module, `ca29d5e` batch path / xlabels, `a4c7c52` amarkets EU-rule clock + IANA city zones in the MT5 adapter, `c2bf89d` guard test; A `506fd86` (council A-02: aware ISO text converts by its instant in the Postgres sink); DB `4d702e2` ET text views (`oasus.et_text`, offset from the zone rules, no bare timestamptz in the v2 views) | A DONE locally; DB prepared | B / C / web time contract not audited against D-28 (X-TIME stays open); nothing applied |
| Causal SR window | D-27, A-01 | A `1e6818f` (`SRWindowMode`, default `month_end`), `247d60f` row diff preview, `b870e61` preview report `new_main_crypto/docs/test-reports/2026-12-13-d27-causal-sr-preview.md`; A `506fd86` (council A-03: a str mode is coerced, unknown value refused) | code DONE behind the switch; preview DONE | operator answers Q1-Q4 of the preview (section 6), then P2 regen |
| SR level set fail-closed | D-33, A-04 | A `9f1b803` versioned SRConfig + fail-closed edge policy | DONE locally | Nov ETH bottom edge TD 20-21 Nov: extend the level set or accept (operator Q3) |
| B error policy | D-34, B-06 | B `fb3bf96` typed RowError / RowOutcome; A `0087413` runner writes the failing rows with `B_error` and exits 1; C `0d8988d` refuses a B CSV with a non-empty `B_error` (council DEC-07); DB `4d702e2` `pipeline_source` refuses such a file | DONE locally (all three consumers fail closed) | live path: hold the chart + alert (P3) |
| Pink vGVA xPip row | D-35, C-02 | C `c8e6021` (AMB-173), D `e038bd3` `delta --exact-rollback`, D `84fdc12` migration 108, A `6d90ac4` backup `sst_before_108_20261213.csv` | APPLIED 2026-12-13 ~08:55 ET (D-40), `sst` 2730 | none |
| Orphan effects | C-03 | C `cd772af` state-only allow-list + WARNING | PARTIAL | strict mode for the live worker (P3) |
| Versioned DB loads + Pipeline Data table | D-29, D-37, DB-01..05 | D `928f673` DB-SCHEMA-V2 (ledger, roles, load_run / sst_row / pipeline_*, release views, backups); D `4d702e2` council fixes: runs born `loading`, release guard inside the DB (`sst_v1_diff_rows` = `accepted_diff`), pipeline files only into a loading pipeline run, pipeline row revision history + key freeze, P3_030 API switch marker, ET text views | APPLIED 2026-12-13 (D-42): P0/P1 ~09:00 ET, run 2 + release 2 ~09:23 ET, P1_012 ~09:47 ET, P3_030 15:54 UTC | Pipeline Data load (D-37), own go |
| Live finality model | D-32, X-FINAL | B `dbd9ab2` (architecture: live finality + cold-start warm-up of B); DB tables carry `is_final` / `revision` / `emitted_at` (prepared) | schema APPLIED (P1_010) | worker implementation (P3, `P3-LIVE-DESIGN.md` 4.5) |
| Hardcodes batch only | D-36 | no code needed in P1 (no live worker yet) | n/a | P3 worker must never read the hardcode CSVs (test) |
| Python 3.13 runtime | D-38 | A `c2e3d1b`, `436a366`, `0e87faf`, `90094e9`; B `8c02e44`, `e23a910`; C `9ff3fdc`, `71adc61` | DONE locally (byte-identical proofs) | CI on 3.13 not run (nothing pushed) = UNVERIFIED |
| Quality gate green at HEAD | A-05 | A `84c6f45`, `242ee67` pre-commit install | CLOSED for code | CI run UNVERIFIED |
| Legacy live engine stop | D-31 | A `412baa0` (backup of 24 live tables, stop recorded 2026-12-13 01:13 UTC = 2026-12-12 20:13 ET) | SUPERSEDED by D-39 (crypto_live keeps running until P5) | none |
| Web freshness strip | D52 (web repo) | web `c4b00ef` (`LIVE_ENGINE_PAUSED = true`, text 'Live engine paused') | superseded: web D53 `b291804` drops the 'paused' text, deployed as v0.1.26 2026-12-13 ~10:00 ET | WEB-01 (behaviour table) |

Tests of P1 (latest runs, 2026-12-13): A Python 3.13 3763 passed / 123 skipped, GATE A Sept / Oct / Nov identical (month_end);
C Python 3.13 4980 passed / 54 skipped / 19 xfailed, ratchet 0; D `backend/migrations/oasus` 154 passed on Python 3.13 with a
scratch PostgreSQL 14.13 (integration included), branch coverage `oasus_db` 96 %; B per its D-38 report (`e23a910`, not rerun here).

## 2. Acceptance criteria per phase

| Phase | Done when (all of) |
|---|---|
| P1 | every row of section 1 DONE or explicitly deferred by the operator; 108 applied and verified (or rejected); operator questions of section 6 answered; G0 resolved |
| P2 | Sept / Oct / Nov regenerated with the causal window in A (raw rows), B (canonical) and C (sst); each month previewed (chart + TD + ET time per changed row) and approved; hardcodes re-validated or dropped by the operator; DB-SCHEMA-V2 P0 + P1 applied; one versioned `sst` run + release whose `oasus_v1.sst` equals `public.sst` (parity script 0 / 0) and one Pipeline Data run whose files render back byte-identical; nightly backup cron installed and one restore rehearsed on scratch |
| P3 | (detailed gates: `P3-LIVE-DESIGN.md` section 8) live A / B / C workers run per minute for the six charts, a restart is safe (stateless replay window proven equal to the month batch, WINDOW-EQUALITY gate 8.3), idempotent re-emit (same input = same rows), B error = chart held + alert (D-34), SR edge = chart fails closed + alert (D-33), no hardcode read (D-36), every time ET with offset (D-28); web /set-story shows the live rows `LIVE · provisional` behind the serving switch (D-43) |
| P4 | >= 14 consecutive trading days of shadow, a daily parity report live vs batch recompute per chart (rows, tokens, `is_final` revisions), 0 unexplained differences on the last 5 days, every explained difference recorded with chart + TD + ET time |
| P5 | operator go; P4 accepted; legacy writer off; rollback (serving switch off + re-point release + revert API config + P3_031 / P3_030 rollback) rehearsed on scratch; one full trading day observed after cutover. P3_030 itself is already applied (2026-12-13) |

## 3. Dependencies

- P2 needs: P1 operator answers (preview Q1-Q4, section 6), 108 decided (else the C regen is generated against a moving base),
  DB P0/P1 applied (versioned loads), the Python 3.13 runtime on the machine that runs the regen.
- P3 needs: the D-32 tables (applied), P3_030 applied (precondition of `P3_031`, met), broker data feed for fx / amarkets
  (fx down since 2026-12-12 23:22 ET, INC-004: the worker runs 4 charts and picks fx up when the bridge answers). It no
  longer needs P2 history: D-41 keeps history month-end and the live worker replays a stateless causal window
  (`P3-LIVE-DESIGN.md` section 3).
- P4 needs: P3 running for every chart and a batch recompute job of the same days.
- P5 needs: P4 acceptance and a rehearsed rollback (D-43). P3_030 preconditions were met and P3_030 is applied.
- Ordering inside the DB track: P0_001 -> P0_002 (ledger backfill; regenerate it if more legacy migrations were applied
  before P0 goes on, it lists 108 as `not_applied`) -> P1_010 -> P1_011 -> loads -> publish -> P3_030 (applied 2026-12-13, before P5) -> P3_031 (P3, `P3-LIVE-DESIGN.md` section 5).

## 4. VM runbooks of the program (each step = its own operator go, R16)

| Id | Write | Runbook | Rollback |
|---|---|---|---|
| R-108 | `sst` migration 108 (Pink vGVA xPip, +3 rows, 2727 -> 2730) | `../DEPLOYMENT-PLAN.md` top entry | `108_*.rollback.sql` = backup byte for byte |
| R-DB | DB-SCHEMA-V2 P0_001, P0_002, P1_010, P1_011 (expand only; `public.sst` untouched) | `new_main_dashboard/backend/migrations/oasus/README.md` + `docs/DB-SCHEMA-V2.md` section 8 (every file through `ops/oasus_apply_sql.sh`, which passes `file_sha256`; P0 before 108 or regenerate P0_002) | `*.rollback.sql` in reverse order (P1_011, P1_010 with `confirm=drop_oasus_p1`, P0_001) |
| R-BACKUP | nightly `ops/oasus_backup.sh` cron | same README | remove the cron line |
| R-API | API config `OASUS_POSTGRES__SCHEMA=oasus_v1` + API restart, then `P3_030` marker | DB-SCHEMA-V2 section 8 step 8 (DONE 2026-12-13, P3_030 15:54 UTC) | revert config + restart, then `P3_030_*.rollback.sql` |
| R-LIVE | decision on `crypto_live`: keep running until P5 (D-39) | section 5 G0 | `docker update --restart=... crypto_live` / start, as decided |

## 5. Operator gates

| Gate | Question | Blocks | Answer |
|---|---|---|---|
| G0 | `crypto_live` (`python main4.py`, image `main_crypto-app`) is running again: `Up` with restart policy `no`, started 2026-12-13 10:40:44 UTC = 05:40:44 ET (read-only `docker inspect`, 2026-12-13 08:38 ET); D-31 recorded it stopped at 2026-12-12 20:13 ET. Who started it is UNVERIFIED. Stop it again (D-31) or keep it running until P5? | D-31 status, web D52 text, P4 reference | ANSWERED D-39: keep running until P5 |
| G1 | go for migration 108 | P1 close, P2 base | ANSWERED D-40; applied 2026-12-13 ~08:55 ET |
| G2 | preview Q1-Q4 (causal default, Sept hardcodes, Nov ETH edge, SR window movement rule) | P2 | ANSWERED D-41: history stays month-end, causal for live + shadow only |
| G3 | go for DB-SCHEMA-V2 P0/P1 on the VM | P2 loads | ANSWERED D-42; applied 2026-12-13 ~09:00 ET |
| G4 | shadow acceptance + cutover go | P5 | open (P4) |
| G-P3 | P3 operator items O-2 (alert channel), O-3 (env Option A / B), O-11 (D-33 hold semantics), O-12, O-13 | `P3-LIVE-DESIGN.md` steps 9.3 / 9.10 | open (`P3-LIVE-DESIGN.md` section 10); D-43 records Option A until O-3 is answered |

## 6. Operator questions of 2026-12-13 (all answered the same day: Q1 = D-39, Q2 = D-40, Q3..Q6 = D-41, no regen; Q7 moot under D-41)

Kept for the record. Open P3 questions: `P3-LIVE-DESIGN.md` section 10 (O-2, O-3, O-11, O-12, O-13).

1. G0 as above.
2. G1 migration 108: 3 rows added, 1 row re-inserted unchanged (new id): + poly-ethusd TD 13-14 Oct 2026-10-14 01:19 ET
   `Pink vGVA xPip` `#tSP-1 #shadowVoid` 10.7; + amarket-ethusd TD 15-16 Nov 2026-11-16 01:00 ET `Pink vGVA xPip`
   `#tSP-4 #shadowVoid` 10.3; + fx-ethusd TD 15-16 Nov 2026-11-16 01:00 ET `Pink vGVA xPip` `None` 10.2; poly-ethusd
   2026-10-14 01:19 ET `FrA1-cMR AO` `#shadowVoid` (id 42127) deleted and re-inserted after the new row (same-minute order = C).
3. D-27 preview Q1: causal window as the batch default for a full Sept-Nov regen (raw A rows Sept 11274 -> 17572, Oct 9473 ->
   17441, Nov 10499 -> 16416; sst Sept 898 -> 1313, Oct 750 -> 1198, Nov 812 -> 1117)?
4. Q2: Sept hardcodes that do not survive the causal regen (fxeth TD 7-8 Sep 2026-09-08 08:14 ET B hardcode; peth TD 9-10 Sep
   2026-09-10 02:25 ET label + C drop; fxeth TD 7-8 Sep 2026-09-08 02:56 ET time hardcode): re-validate against the sheet after
   the regen, or regen Sept without hardcodes?
5. Q3: Nov ETH bottom edge (TD 20-21 Nov): extend the SR level set first (D-33), or regen with `report` and accept the wrapped window?
6. Q4: keep the faithful setlines movement (525-1272 window moves per chart-month) or ask for a damped rule later (new decision)?
7. The 4 extra `Pink vGVA xPip` rows that appear only in the causal C output (abtc TD 19-20 Oct 2026-10-20 03:03 ET, fxbtc + abtc
   TD 8-9 Nov 2026-11-09 02:21 ET, pbtc TD 23-24 Nov 2026-11-24 01:12 ET) are part of the P2 preview, not of 108: confirm.

## 7. Rollback principles

- History (`sst`): every load is a guarded migration with an exact rollback (`delta --exact-rollback` restores the backup byte
  for byte); with DB-SCHEMA-V2 a rollback = re-point the release (`sst_release`), rows are never deleted.
- DB schema: expand only until P5; each P-file has a rollback that refuses out of order.
- Live (amended by D-43): the live worker writes `kind=live` runs; the API v1 view serves them only for TDs no batch release
  covers and only while the `oasus.live_serving` switch is on. Rollback = switch off (seconds), then stop the worker
  (`P3-LIVE-DESIGN.md` sections 5.5 and 9).
- API: v1 reads `oasus_v1` since P3_030 (2026-12-13); going back is a config value + restart, then the P3_030 rollback.
