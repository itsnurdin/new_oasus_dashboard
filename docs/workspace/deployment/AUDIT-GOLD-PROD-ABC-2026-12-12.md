# OASUS Audit A / B / C / DB / Realtime: 2026-12-12

> **Status 2026-12-12 (after this audit):** issue #1 (`#setjoin`) is RESOLVED: operator chose the running joined-family counter (C AMB-172, sst migration 107 applied, live == C). Section 2.0 and the setjoin decision below are history.


Mode: READ-ONLY. Nothing was edited, committed or pushed in the repos. The VM was only read (docker ps/inspect/logs, psql SELECT). The setjoin issue is **not fixed yet**. A fix needs an operator decision on what setjoin means (section 2.0 and decision D1).

> Note: during the audit, another agent left uncommitted edits in repo C: 6 files (+87/-15) plus an untracked `tests/set_accounting/test_setjoin_running_20261212.py`, which implement a running setjoin counter. With those edits the coverage gate FAILS (94.81%; `thresholds_numbering.py` is at 21%). An untracked `data_source/sst_server_backups/sst_before_107_20261212.csv` also appeared in repo A. Neither one was made by this audit. Neither one has been reviewed. Do not ship either of them before decision D1 and a review.

---

## 1) Ringkasan eksekutif

The three engines A, B and C are **solid, deterministic batch engines**. Their tests are good and their output can be rebuilt byte for byte. They are **not gold-prod yet**, and they are **NOT READY for realtime/live data**. Only the legacy `main4.py` runs live on the VM. The new A/B/C code has no live path. The DB schema also needs a v2 (true UTC, a natural key, provenance, structured tokens) before live data and before the dashboard can show the new facts.

### Scorecard (1 = far from gold-prod, 5 = gold-prod)

| Area | Score | One-line reason |
|---|---|---|
| System A (new_main_crypto) | **2.5 / 5** | Measured green: 3334 tests pass, 88.02% branch coverage, GATE A rebuilds byte for byte. But the SR window looks ahead (the month's history uses month-end SR), the static SR level set wraps at its edges, and the quality gate fails at HEAD. |
| System B (new_main_aqsingle) | **3 / 5** | 1528 tests pass, 95.27% coverage, lint and mypy clean, 0.31 ms per row, byte-identical. But labels are not final when emitted (post-passes look ahead), state cannot be saved, errors fail open, and the B to C contract is free text. |
| System C (new_main_aqset_story-) | **3.5 / 5** | 4907 tests pass, 97.58% coverage, deterministic, 0 differences against VM forex.sst. But setjoin semantics were never confirmed by the operator, pink vGVA xPips are dropped silently (strict=False), and 99/140 AMB defaults are still PROPOSED. |
| DB / schema (forex @ PG 18) | **2 / 5** | Fast enough (0.157 ms per trading-day query) and the read path is safe (oasus_ro). But it has 3 clock conventions, no natural key, delete+insert churn (44,644 inserts for 2,727 rows), no ledger or provenance, no WAL archive, and Pipeline Data lives in CSV files. |
| Realtime / live readiness | **1 / 5** | A, B and C have no live runtime. Live = legacy `main4.py`. Only 49.2% of batch A rows appear in the live table (peth, 16-29 Nov). History contains look-ahead, so "hist == live" is impossible today. |
| Ops / process | **1.5 / 5** | The healthcheck reports HEALTHY on stale or frozen feeds. The cause of crypto_live restarts is unknown. There is no scheduled DB backup. CI status cannot be checked (gh 404). No pre-commit hook is installed. Parallel agents leave uncommitted changes in the repos. |

### Key measurements

| Item | A | B | C |
|---|---|---|---|
| Tests | 3334 passed / 123 skipped, 131 s | 1528 passed / 2663 skipped (63.5% skip), 189 s | 4907 passed / 56 skipped / 19 xfailed, 425 s |
| Branch coverage | 88.02% (floor 80); pipeline/ 76% | 95.27% (floor 93) | 97.58% (gate 95), clean HEAD |
| Lint / types | ruff 2 errors, format 2 files, ratchet 1372 -> 1374 (FAIL) | clean | clean, debt 0 |
| Runtime | about 0.15 ms/candle; peth Sept 6.35 s | 0.31 ms/row; 6 Nov pairs 7.16 s | Nov month 2.10 s, 101.6 MB; 1 trading day 0.05 s |
| Reproducibility | GATE A Sept/Oct/Nov x 6 pairs identical | Sept/Oct/Nov regen byte-identical | md5 stable (PYTHONHASHSEED too); VM parity 0 differences |

- **VM**: sst has 2,727 rows; candles_m1 has 763,138 rows (100 MB); the DB is 175 MB; Pipeline CSVs are 6 files / 31,381 lines.
- **sst churn**: 44,644 inserts against 2,727 live rows.
- **Live *_result tables**: about 1-2k live rows, but 2.1-2.7M inserts each (truncate + reinsert).

---

## 2) Jawaban atas pertanyaan operator

### 2.0 (Issue #1) Why does `#setjoin` stay at 1?

**Root cause (verified):** System C computes setjoin. B does not.

- `aqset_story/processors/set_accounting/set_numbering.py:64` has `SETJOIN_FAMILIES` with **4 separate families**.
  - 0SP pink and 0SP Blue are separate families.
  - RT pink normal and RT Blue VA2 normal are also separate families.
- `set_join()` (`:232-241`) takes `max(BumpSetCounter.join)` **inside one family and one minute only**. `run()` at `:218` sets `join = len(charts)` per family.
- `docs/DECISIONS.md:1094` says it outright: "Decisions taken here (documented, not in the operator text): (a) N = the size of the CONV-04 same-minute group of the family … (e) 0SP is one group per family per minute (pink and Blue separate)". **These were the implementer's own choices.** The operator only wrote "add #setjoin, use join counter".
- The result: a pink + blue join is never counted together, and a chart that joins in a later minute never adds up.

**Evidence (local C = VM, 0 differences):**

- 2026-11-12 01:00: fx-btcusd `0SP Blue cMCE #Set=1 #setjoin=1` and amarket-btcusd `0SP pink cMCE #Set=1 #setjoin=1` in the same minute.
- 2026-11-29 03:40: Blue `#setjoin=1` and pink `#setjoin=2`.
- 2026-10-01 03:59 and 2026-10-27 03:17: the same pattern.
- DB: 4 of 189 setjoin groups (9 rows) mix pink and Blue 0SP cMCE, and each colour is counted on its own.
- Distribution: Sept N=1/2/3 = 41/32/6, Oct 70/12/6, Nov 39/30/6. 242 rows on the VM carry `#setjoin=`.

**Rows affected by each option:**

| Semantics | Sept | Oct | Nov |
|---|---|---|---|
| (A) Same-minute union of pink + blue | 0 | 4 | 5 |
| (B) Running counter per trading day across the union (matches "bertambah") | 34/79 | 41/88 | 30/75 |

The DB lens adds one more case: 25 rows with N=1 share a #Set number with another minute. So the question "per minute, or cumulative within the Set?" is open too.

**Safe fix path (after decision D1):**

1. TDD with a RED test for each example minute above.
2. Add a flag AMB-169b.
3. Re-run Sept, Oct and Nov, then the golden report.
4. Write a guarded sst migration plus rollback, reload the VM, and check parity.
5. Expose `set_join` as its own column (schema v2), not as a `story_action` suffix. The web currently has to parse that suffix.
6. Review the other agent's uncommitted running-counter change against D1. Do not ship it as it is: the coverage gate fails.

### 2.1 (a) Is it best practice / gold-prod 2026?

**Partly.** Strong today:

- Determinism and byte-identical regeneration in all three engines.
- High coverage: A 88%, B 95%, C 97.6%.
- Strict mypy and clean lint in B and C.
- Guarded SQL migrations.
- A safe read path: Go API with parameterised SQL, read-only role, statement_timeout 10 s.

Gold-prod gaps:

1. **Causality.** A's SR window looks ahead (A-01). B post-passes look ahead (B-02). C stamps FSP rows back to the range start (C-05).
2. **Silent failures.** C drops orphan effects without a log (C-03). B blanks a failing row and still exits 0 (B-06). The static SR level set wraps silently (A-04). The healthcheck reports HEALTHY on stale feeds (A-11).
3. **Contracts and provenance.** Labels and tokens are free text parsed by regex. There is no stable row key, no engine/run/ruleset version, and no migration ledger.
4. **Governance.** 99/140 AMB defaults are PROPOSED. Setjoin semantics were never confirmed. Docs are about a month stale.
5. **Process.** The A gate fails at HEAD. CI status cannot be checked. Oct/Nov are not gated in CI. B's "dual oracle" gate never runs. Python 3.10 has been end-of-life since Oct 2026.

### 2.2 (b) Does the DB/table schema need to change?

**Yes.** The dashboard needs facts that today live inside strings: Set, setjoin, tSP, family, status tokens, mc_id, owner day, B labels. The web rebuilds MC ownership with about 640 lines of heuristics (matching sst rows to CSV rows on `timestamp[:16]`).

What is wrong today:

- **Three clock conventions.**
  - `sst.timestamp` holds the ET wall clock labelled +00.
  - `candles_m1.ts` is true UTC.
  - The live `*_result` tables store text with a fixed -5 offset (no DST).
- **No natural key or in-minute order.** The web orders rows by the serial id, and every reload re-issues the ids.
- **Delete+insert loads** with only a count guard. No ledger, no run_id, no engine sha.
- **No scheduled backup.** `archive_mode=off`, no crontab, last `sst_backups` on the VM from 2026-11-02.
- **B results are not in the DB.** They are 17-column CSV files that get replaced whole (43+ backup dirs).
- **Grammar.** `status NOT NULL` holds the literal `'None'` in 2,264 of 2,727 rows. 29 legacy rows from 2025-05 break the status grammar.

**Target schema (sketch, NOT applied, `oasus` schema, expand phase):**

```sql
CREATE SCHEMA oasus;
CREATE TABLE oasus.schema_migration (version int PRIMARY KEY, name text NOT NULL, sha256 text NOT NULL,
  applied_at timestamptz NOT NULL DEFAULT now(), applied_by text NOT NULL, rows_before int, rows_after int);
CREATE TABLE oasus.load_run (run_id uuid PRIMARY KEY, kind text NOT NULL CHECK (kind IN ('batch','hardcode','live')),
  engine_a_sha text, engine_b_sha text, engine_c_sha text, input_sha256 text NOT NULL, flags jsonb NOT NULL,
  td_from date NOT NULL, td_to date NOT NULL, parent_run_id uuid REFERENCES oasus.load_run,
  created_at timestamptz NOT NULL DEFAULT now(), created_by text NOT NULL, note text);
CREATE TABLE oasus.sst_event (
  event_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  run_id uuid NOT NULL REFERENCES oasus.load_run,
  chart text NOT NULL CHECK (chart IN ('peth','pbtc','fxeth','fxbtc','aeth','abtc')),
  ts_utc timestamptz NOT NULL, seq smallint NOT NULL CHECK (seq >= 0),
  ts_et timestamp GENERATED ALWAYS AS (ts_utc AT TIME ZONE 'America/New_York') STORED,
  clock_trading_day date GENERATED ALWAYS AS (((ts_utc AT TIME ZONE 'America/New_York') + interval '7 hours')::date) STORED,
  owner_trading_day date, mc_id text, zone text, detection_zone text, row_type text NOT NULL,
  family text, colour text CHECK (colour IN ('pink','blue','shadowblue')),
  set_n smallint, setjoin_n smallint CHECK (setjoin_n >= 1), join_group_id uuid, tsp_n smallint,
  status_tokens text[] NOT NULL DEFAULT '{}',
  story_action text NOT NULL, status text, glossary text[] NOT NULL,        -- verbatim v1 strings kept
  pips numeric(10,2), aq_num numeric(10,2), aq_type text, action text,
  max_cap numeric, max_cap_cum numeric, CHECK ((max_cap IS NULL) = (max_cap_cum IS NULL)),
  is_hardcode boolean NOT NULL DEFAULT false, hardcode_ref text, grammar_version text NOT NULL,
  event_key text NOT NULL, emitted_at timestamptz, revision int, is_final boolean,
  UNIQUE (run_id, chart, ts_utc, seq), UNIQUE (run_id, event_key));
CREATE TABLE oasus.sst_release (release_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  run_id uuid NOT NULL REFERENCES oasus.load_run, td_from date NOT NULL, td_to date NOT NULL,
  published_at timestamptz NOT NULL DEFAULT now(), published_by text NOT NULL, supersedes bigint);
-- view oasus.sst_current = newest release per trading day; oasus.sst_v1 = v1-compatible projection (D19 parity)
-- oasus.pipeline_row (A/B rows from table instead of CSV), oasus.b_single_story (label_codes, revision, is_final, ruleset_id),
-- oasus.mc_cycle (owner_trading_day), oasus.data_gap (operator-decided gaps), candles_m1 + loaded_run_id, optional candles_h1 MV.
-- Roles: oasus_loader (INSERT/SELECT only), oasus_live_writer, oasus_ro.
```

Notes on the sketch:

- `emitted_at`, `revision` and `is_final` come from B-02 and C-05.
- `timezone(text, timestamptz)` is IMMUTABLE on this server (checked in pg_proc), so the generated columns are valid.
- The conversion is lossless now: 0 sst rows fall in an ambiguous or missing DST hour.

**Safe migration path (expand / contract):**

| Phase | Effort | Content |
|---|---|---|
| P0 | S | COPY backup. Create `schema_migration` and backfill 001-107 from the repo files. Nightly `pg_dump -Fc` to a second disk or object storage. Least-privilege roles. Bind published ports to 127.0.0.1 (exposure UNVERIFIED). |
| P1 | M | Create schema `oasus` (public.sst untouched). One "legacy-import" load_run with `ts_utc = (timestamp AT TIME ZONE 'UTC') AT TIME ZONE 'America/New_York'` and `seq = row_number() OVER (PARTITION BY pair,timestamp ORDER BY id) - 1`. Typed columns come from a tested parser that fails on any unknown token. The 2025-05 rows get `grammar_version='legacy2025'`. |
| P2 | M | C/gen_sst emits seq, mc_id, owner_day, family, set_n, setjoin_n, tsp_n, status_tokens. Dual write: the legacy migration plus an oasus run and release. A CI parity job checks the v1 projection against public.sst byte for byte on 15 columns, plus the setjoin invariant. |
| P3 | M | The Go API v1 reads the `sst_v1` view (golden fixtures check parity). v2 endpoints read oasus. The web drops the `sst-owner.ts` heuristics after one release in which they agree with the server. |
| P4 | S | Freeze public.sst (REVOKE writes). Archive it after the old dashboard retires. Retire the migration-SQL generator. The live writer uses idempotent `INSERT … ON CONFLICT DO NOTHING`. |

### 2.3 (c) Is it ready for realtime / live data?

**Verdict: NOT READY.**

1. **A:** the rewrite has no live runtime. Rows are yielded only after the whole loop (`engine_stream.py:132`). The live adapters have no caller. The VM runs `python main4.py`, the legacy monolith.
2. **B:** library only, batch callers only. Labels are not final when emitted. State cannot be saved. A cold start needs 2 or more trading days. A duplicated row changes later state.
3. **C:** `build_feed` derives over the whole batch. A standalone trading day differs from the month run on 22/31 Oct days and 19/29 Nov days. It becomes identical with 2 days of warm-up. FSP rows are backdated by up to about 100 minutes. Boundary minutes (11:01, 16:59) fire only when later data arrives.
4. **History is not causal.** The SR window looks ahead, so the Sept-Nov history on the VM cannot equal what a live engine would produce.
5. **Time traps.**
   - The MT5 adapter uses a fixed -3 h for amarkets, so live amarkets bars would be 1 h off.
   - There is no guard for 2027 DST (2027-03-14 US, 2027-03-28 EU).
   - Naive clocks in B and C.
6. **Ops.** The healthcheck is blind to stale and frozen feeds. The restart cause is unknown. There are no metrics or alerting.

The good news: everything is cheap. A takes 0.15 ms per candle, B 0.31 ms per row, and C 0.05 s per trading day. So the safe Phase 1 path can use a **replay window** (re-run D-2 to now every minute) instead of a full incremental rewrite.

**Phased plan:**

| Phase | Goal | Exit criteria |
|---|---|---|
| L0: Decide + harden | D1-D8 decided. Backup, ledger, healthcheck per source, restart cause found. Gate A green; CI visible. | All "Now" items done. |
| L1: Causal + time-correct batch | Causal SR (if D2 = causal). Single broker-clock module. UTC timestamps. DST tests. Deterministic ids. Regenerate Sept-Nov through guarded migrations. | Prefix-stability test green for A, B and C on Sept/Oct/Nov. DST-day tests green. |
| L2: Live workers (shadow) | A: per-pair long-running worker, one closed M1 candle per step, checkpoint. B: worker reading a durable a_tracker_rows log, replay 3 TD on restart, upserts with revision/is_final. C: replay window D-2 17:00 to now every minute plus a wall-clock tick, diff and upsert by event_key. All write to oasus tables with `kind='live'`. | Runs without crashes; lag and freshness metrics exported. |
| L3: Parity (≥ 2 weeks) | Daily diff report: (i) live vs a nightly batch recompute of the same day (target identical once final); (ii) live vs crypto_live `main4.py` (explain every A-only / live-only row; today 510/44 on peth). | 0 unexplained differences for 10 consecutive trading days; 0 orphan effects; freshness SLO met. |
| L4: Cutover | Dashboard reads `kind='live'` releases. crypto_live kept read-only as fallback. Rollback = re-point sst_release. | Operator go/no-go; runbook signed off. |

---

## 3) Findings table, ordered by severity (deduplicated across lenses)

| ID | Sev | Area | Title | Evidence (short) | Recommendation | Effort |
|---|---|---|---|---|---|---|
| X-LIVE (B-01, A-02, C-04) | **critical** | A/B/C | No end-to-end live path; live = legacy main4.py | engine_stream.py:132 yields only after the loop; no caller for MT5OHLCProvider/PostgresRowSink; B "Library only"; C build_feed is whole-batch; `docker inspect crypto_live` cmd=[python main4.py]; peth 16-29 Nov 493/1003 A rows match (49.2%) | Phased plan L0-L4; replay-window Phase 1; shadow ≥ 2 weeks | L |
| A-01 | high | A | SR window look-ahead: month history uses month-end SR | sr_manager.py:50-71 last match wins, pipeline.py:30 runs once, breach() never called; Nov peth mainSR 1645.25 vs first close 2255.54; prefix fxeth Sept 301 vs 552 rows, 0 identical; with the full-month SR given to the prefix run: identical | Decide D2; causal SR mode plus prefix-stability property test; regenerate; fix the docs that say "not look-ahead" | L |
| A-04 | high | A | Static SR level set (May 2025) wraps or fails at its edges | ETH_SR 1495.25-5012.27; at ≤1570.25 nnextS=5012.27; ETH 1491 gives mainSR 0; Nov bars below the 3rd level: peth 163 / aeth 167 / fxeth 158; SR coverage 39% | Versioned SRConfig plus range check, fail closed within 2 levels of an edge, alert; decide ownership (D7) | M |
| C-01 / DB-04 | high | C/DB | #setjoin = size of a same-family, same-minute group; pink+blue never add up | set_numbering.py:64, :218, :232-241; DECISIONS.md:1094 (a),(e) implementer-chosen; 2026-11-12 01:00, 11-29 03:40; DB 4/189 groups mixed | Decide D1; TDD fix AMB-169b; re-run, migrate; setjoin_n column | M |
| X-TIME (DB-01, B-04, C-07, A-03) | high | all | No single time contract; naive ET; amarkets offset wrong; no DST guard | sst ts = ET labelled +00, candles UTC, live text with fixed -5 (postgres_row_sink.py:75-76); mt5_ohlc.py:40-43 fixed -3 h (amarkets is UTC+2 since 10-25); no '2027' guard; offset rule in 4 places; B/C strip tz | Decide D3; one broker-clock module plus parity test; ts_utc plus generated ts_et/trading_day; DST tests; fail-closed guard | M |
| X-FINAL (B-02, C-05) | high | B/C | Rows are not final when emitted; FSP backdated | gen_full_columns_csv.py:241-257 post-passes; fsp_label_marker.py:85-92; FSP prefix sweep 16/20 cuts miss; delay median 19/28/14 min, max 80/102 | revision plus is_final plus emitted_at; markers as delayed emissions in B; decide AMB-86 (D6) | M |
| X-STATE (B-03, A-10, C-04) | high | A/B/C | Cold starts at every month seam; no persisted state; warm-up ≥ 2 TD | B: 14/30 cuts differ on day 0, 4 on day +1, 0 from day +2; C: 22/31 Oct days differ standalone, 0 with 2 days of warm-up; A cold start per month | Replay-from-log (B 3 TD, C D-2) plus convergence test; continuous warm run for A; regenerate month seams | M |
| DB-03 | high | DB/ops | No migration ledger, provenance, scheduled backup or WAL | 46 tables, no ledger; 293 migration files (66 MB); guard = count only; archive_mode=off; no crontab; /home/admin/sst_backups last 2026-11-02 | P0: ledger, nightly pg_dump, roles; P1: versioned load_run and sst_release | L |
| A-11 | medium | ops | Healthcheck not trustworthy; restarts unexplained | "HEALTHY … 13.7 min old (forex market closed)" for 24/7 crypto; fx xlabels frozen at 02:19 ET for 6 min; restarts 12-11 08:06Z, 14:08Z, 12-12 07:11Z, RestartCount 0 | Freshness check per source, restart-cause log, alerting | M |
| X-KEY (A-06, DB-02, B-05) | medium | A/B/DB | Non-deterministic ids, no natural key, not idempotent | MC_id = uuid4 (tracker_id.py:22); sink pk = now()+uuid4, plain INSERT; sst seq 44531 for 2727 rows; web orders by id (view-model.ts:155,161); duplicate delivery: 14/82 probes change later state | sha256 ids; seq plus UNIQUE (run_id, chart, ts_utc, seq); ON CONFLICT; dedup at B intake | M |
| X-CONTRACT (B-08, C-06) | medium | B/C/DB | B to C and C to D contracts are free-text strings parsed by regex | views.py:43 unanchored regex; 95 label parts in Nov, 42 with embedded numbers; status '#tSP-2 #shadowVoid'; web parses #Set/#setjoin; about 640 lines of web heuristics | Versioned structured event schema (label_code, family, sp, params) plus consumer contract tests; text kept as display only | L |
| C-02 | medium | C | Pink vGVA xPip processed but never printed | formatter.py:51-56 _XPIP_ROW has no PINK_VGVA; 2026-11-16 01:00 fxeth/aeth and 2026-10-14 01:19 peth: 0 sst rows; Sept 0 / Oct 1 / Nov 2 | Add the row kind (D8), RED test, re-run, reload | M |
| C-03 | medium | C | strict=False drops orphan effects with no log; wrong statuses | set_engine.py:62; orphan minutes Sept 28 / Oct 24 / Nov 29; 2026-11-02 07:47 aeth status None instead of #tSP and fxeth None instead of #isoeGVA; 11-21 08:03 dropped glossary | WARNING log plus count; retarget 'pink' to the nP AQH row; allow-list; month test with 0 orphans; strict by default | M |
| B-06 | medium | B | Fail-open: exception gives a blank row, run continues, exit 0 | gen_full_columns_csv.py:167-185; replay_A_into_B.py raises instead (two policies); OD-b-error-rows open since 2026-11-20 | Exit 1 when errors > 0; live: quarantine per pair plus alert | S |
| X-GATES (A-08, B-09, C-10) | medium | A/B/C | Validation gates are thin outside Sept | CI GATE A Sept only; b-output manual and Sept only; B 63.5% of tests skip; C external oracle for about 7 of 70 TD; Oct/Nov self-pinned | All-month GATE A and B regen nightly; Oct/Nov snapshots in B; invariant checks in C; operator sheet-check a sample of days (D11) | S-M |
| A-05 | medium | A/ops | Quality gate fails at HEAD; no pre-commit; CI unverifiable | ruff PT018/PT012 in test_vm_pipeline_reload_patch.py:69/:87; format 2 files; ratchet 1372 -> 1374 (commit 4ebe5de); .git/hooks only samples; gh 404 | Fix 4 mechanical items; bootstrap installs pre-commit; gh access; green CI required before any VM package | S |
| C-09 | medium | C | AMB governance: 99/140 PROPOSED, 31 ids without a SPEC row | SPEC.md section (g) line 949; blocker list "checked 2026-11-13" | Generated AMB register plus CI check; /grill-me batch ordered by row impact (D10) | M |
| X-HC (B-12, C-08) | medium | B/C | Hardcodes are post-hoc edits; no row marker; live cannot apply them | single_story_time_hc.py:240-262 synthetic row (Sept pbtc 1923 vs 1922); 14 MC rows keep stale state; C HardcodeError exits 2 | Append-only override table plus override_id/hc_applied; live = pure engine | M |
| B-13 | medium | B/DB | B results not in DB; Pipeline Data = whole 17-column CSV replace | /home/admin/dashboard2/data/rows mounted read-only; 43+ backup dirs; AQGTAtype overloaded | oasus.b_single_story / pipeline_row tables, guarded loads, then upserts | M |
| B-10 | medium | B | 18 rule switches; no ruleset or engine version in output | config.py:21-77; 101-column header with no version; CLAUDE.md says "sixteen" | ruleset_id plus git sha per row and run; retire dead switches (D12) | M |
| B-11 | medium | B | B pipeline step lives in repo A; 3 copies of zone/flatten/round logic | gen_full_columns_csv.py 390 lines; tests/scenarios/replay.py:46,66,167 | SingleStoryPipeline facade inside B | M |
| A-07 | low | A | Python 3.10 end-of-life; env drift from the pins | constraints numpy 2.2.6 vs venv 1.26.4; VM numpy 1.21 pickle lock | Move to 3.12, lock file with hashes, record the lock in MANIFEST | M |
| A-09 | low | A | Pickled npy archives in git; allow_pickle=True; no sha check at load | about 33 MB per month; .git 84 MB; static_npy_ohlc.py:66 | Parquet or structured npy; archives outside git; sha256 verify (D13) | M |
| A-12 | low | A | pipeline/ outside the coverage and mypy gates; SR at 39% | pipeline 76%; source=['new_main_crypto']; 123 oracle tests skip | Add pipeline with its own floor; SR property tests; frozen CORE-9 snapshot | M |
| A-13 | low | A | Architecture debt (layer violation, singleton, naming) | cycle_engine.py:122 imports aq; SRM singleton sr_manager.py:162; ruff debt 1372 | import-linter contract; remove the singleton | S |
| B-07 | low | B | pydantic contracts unused in the prod path | AQSingleOutput has no caller outside tests | Validate A rows at intake and B rows at output, fail closed | S |
| B-14 | low | B | Dead or duplicate code | aq_formula.py 46%, dead_ports.py 25% | Delete or move to oracle support | S |
| B-15 | low | B | Unbounded per-run state | MCMRByKey 2674/3355 entries over 3 months; dict copy per row | Prune at TD close; emit deltas | S |
| B-16 | low | B | AO orders dropped, log only | Nov: 97 warnings | Metric or column B_ao_dropped plus alert | S |
| DB-perf | low | DB | 3-month 1h candles query spills its sort to disk | EXPLAIN 267 ms, 7.9 MB sort to disk (work_mem 4MB) | Materialized candles_h1 or a tuned work_mem | S |
| DOCS (B-17, C-11, A-13) | low | all | Docs drift (test counts, contract, switches) | B CLAUDE.md "1441 passed" vs 1528; C contract "verified 2026-11-13" without #setjoin; A CLAUDE.md "456 passed" | Generate numbers and grammar from code; CI check | S |
| OPS-sec | UNVERIFIED | ops | Possible exposure of ports 6544 / 6379 / 5050 | Security group not checked | Bind to 127.0.0.1 or check the security group | S |
| OPS-proc | medium | process | Parallel agents leave uncommitted or untracked changes in the repos | Uncommitted setjoin change in C (6 files, gate FAIL 94.81%); untracked sst_before_107 CSV in A | One-writer rule per repo (worktree per agent); a clean-tree check before builds and migrations | S |

---

## 4) Roadmap (prioritised, with dependencies)

### NOW (this week; safe; mostly S)

1. **Operator decisions D1-D4** (setjoin, SR semantics, time contract, load model), using /grill-me with real example rows. Everything else depends on them.
2. **Setjoin fix** after D1. Depends on D1 and on reviewing the parallel uncommitted change. Steps: TDD, AMB-169b, re-run Sept-Nov, golden report, guarded sst migration plus rollback, VM reload, parity check.
3. **DB P0**: COPY backup, `schema_migration` ledger backfill, nightly `pg_dump -Fc`, least-privilege roles. This is independent work and should come first, before any further migration.
4. **Repair the A gate** (2 ruff, 2 format items), install pre-commit in bootstrap, give gh CI visibility. Independent.
5. **B-06** (exit 1 on B_error), **C-03 logging** of orphan effects (log only, no behaviour change). Independent.
6. **Healthcheck per source plus restart-cause investigation** (read-only first; the fix needs a VM write and an operator go). Independent.
7. **Repo hygiene**: one agent writes to a repo at a time, and a clean-tree check runs before builds.

### NEXT (2-6 weeks; M)

1. **Time contract** (depends on D3): broker-clock module, amarkets EET/EEST, DST tests, fail-closed guard. Hard deadline: before 2027-03-14 / 2027-03-28.
2. **C-02 pink vGVA row kind** (depends on D8) and **C-03 retarget plus allow-list** (depends on D9).
3. **SR**: SRConfig validation plus fail closed (depends on D7). Causal SR mode (depends on D2), then regenerate A/B/C plus migrations.
4. **Deterministic ids, seq, event_key** in A and C. B intake dedup. This is a prerequisite for DB P1/P2.
5. **DB P1 expand** (oasus schema, legacy-import run) and **P2 dual-write plus CI parity** (depends on D4 and item 4).
6. **CI gates for all months** (GATE A and B regen nightly; Oct/Nov B snapshots; C invariants). B commit pinned in the MANIFEST.
7. **AMB register plus /grill-me batch** on the PROPOSED items, ordered by row impact.

### LATER (1-3 months; L)

1. **Structured event contract v2** (B-08/C-06) plus consumer contract tests. The web drops its regex and heuristics. DB P3 (Go v1 view plus v2 endpoints).
2. **Live workers A/B/C** (L2; depends on causal SR, the time contract, ids/keys, the finality model and DB P2).
3. **Shadow parity ≥ 2 weeks** (L3), then **cutover** (L4). After that, DB P4 (freeze public.sst).
4. Override table for hardcodes. Retire dead switches. SingleStoryPipeline facade in B. Python 3.12 plus lock file. Archives outside git (Parquet plus sha256).

Dependency chain: **D1 -> setjoin fix**. **D2 + D3 + ids -> regenerated causal history -> live workers -> shadow -> cutover**. **D4 + DB P0 -> P1 -> P2 -> P3 -> P4**.

---

## 5) Operator decisions needed

> **Answered 2026-12-12:** D1 -> (B) running joined counter (D-26, sst 107 live); D2 -> (a) causal SR (D-27); D3 -> neither option: **all times stay ET with an automatic, dynamic DST switch** (D-28; the UTC proposal is rejected); D4 -> (a) versioned loads (D-29); D5 -> (a) live A/B/C + shadow (D-30). D6 -> provisional + revision (D-32); D7 -> fail closed + alert (D-33); D8 -> 'Pink vGVA xPip' row (D-35); D13 -> versioned table (D-37); D14 -> write then exit 1 (D-34); D15 -> hardcodes stay batch-only, live pure (D-36); Python 3.13 (D-38); legacy live engine stopped 2026-12-13 (D-31, amends D-30). Defaults (not asked): D9 orphan effects = state-only allow-list + WARNING log; D10 AMB batch grill later by row impact; D11 / D12 later.

| # | Question | Options | Recommendation |
|---|---|---|---|
| D1 | What should `#setjoin` count? | (A) charts in the same minute across the pink+blue union (Sept/Oct/Nov rows changed 0/4/5); (B) a running counter of joined charts per trading day across the union, rising on each join (34/79, 41/88, 30/75 change); (C) keep it per family (today) | **(B)** if "bertambah" means cumulative, else (A). Confirm with the minutes 2026-11-12 01:00 and 2026-11-29 03:40. Also decide whether the "to eGVA" rows (AMB-56) and the nP-0SP partner rows take part, and whether the normal pink xPip + Blue VA2 normal xPip pair takes part too. |
| D2 | SR window semantics? | (a) causal: SR at bar i uses only bars ≤ i, so Sept-Nov history is regenerated; (b) keep month-end SR and label the history "batch / month-end SR" | **(a)**. It is required for live and for "hist == live". |
| D3 | Time contract? | (a) store true UTC, ET only for display and trading day (17:00 / 01:00 New York local); (b) keep the ET wall clock labelled +00 | **(a)**, before the first live DST day. v1 keeps its output through a compatibility view. Also confirm amarkets server time = EET/EEST (EU rules). |
| D4 | DB load model? | (a) immutable versioned loads (load_run plus sst_release pointer; rollback = re-point); (b) keep DELETE+INSERT migrations | **(a)**, through expand/contract P0-P4. |
| D5 | Live engine strategy? | (a) build live mode in the rewrite (A/B/C workers), shadow-run ≥ 2 weeks, then cutover; (b) keep main4.py as the live engine and use A/B/C for batch only | **(a)**, with the L3 parity criteria. Keep main4.py as fallback until cutover. |
| D6 | Restart/warm-up and finality? | Warm-up: (a) replay-from-log (B 3 TD, C D-2 17:00) or (b) serialized state snapshots. Finality: (a) show provisional FSP/EZreg rows with revision/is_final or (b) show only final rows. Also decide AMB-86 (FSP timing). | Warm-up **(a)** first (it is cheap: 0.31 ms per row, 0.05 s per TD). Show provisional rows with distinct styling plus `emitted_at`. |
| D7 | SR level set ownership? | (a) fail closed near the edges and the owner extends the levels; (b) auto-extend by a rule; (c) keep the faithful wrap | **(a)**, with an alert. ETH is already within the bottom 3 levels. |
| D8 | Pink vGVA xPip row | Label/type/colour from Lucid or the sheet (for example "pink vGVA xPip") | Add the row. Today 3 real events are hidden. |
| D9 | Orphan state-only effects (11:01 eGVA-holder dePrio, FrA PostZoneExpiration) | (a) visible row or token; (b) state-only on an explicit allow-list | **(b)** plus a WARNING log, unless the operator wants them visible. |
| D10 | AMB PROPOSED defaults | (a) /grill-me batch ordered by measured row impact; (b) accept all as DECIDED | **(a)** |
| D11 | Validation sample | Which Oct/Nov trading days to sheet-validate | 2-3 days per month that include setjoin and pink vGVA minutes |
| D12 | Rule switches / oracle | Retire superseded switches and the monolith parity gate? | Yes, after freezing the oracle outputs as fixtures |
| D13 | Data storage | Archives in git, LFS, or object storage; Pipeline Data CSV -> table; keep the 2025-05 legacy rows visible in v2? | Object storage plus sha256 manifests in git; move Pipeline Data to a table; legacy rows kept with grammar_version='legacy2025' |
| D14 | B error policy (OD-b-error-rows) | (1) blank row and continue, exit 0; (3) write, then exit 1 | **(3)** |
| D15 | Hardcodes | Append-only override overlay (audited, flagged rows), or keep editing in-engine | Override overlay; live = pure engine |

Key file paths:

- C setjoin: `<ROOT>/new_main_aqset_story-/aqset_story/processors/set_accounting/set_numbering.py`
- C decision text: `<ROOT>/new_main_aqset_story-/docs/DECISIONS.md` (line 1094)
- A SR: `<ROOT>/new_main_crypto/new_main_crypto/domain/signals/sr_manager.py`
- A MT5 offset: `<ROOT>/new_main_crypto/new_main_crypto/infrastructure/data_sources/mt5_ohlc.py`

## 7) Status of the findings on 2026-12-13 (gold-prod program P1; `PROGRAM-GOLD-PROD-LIVE.md`)
Local commits only (nothing pushed, nothing applied on the VM). The audit text above is unchanged.

| Finding | Status 2026-12-13 |
|---|---|
| X-LIVE | OPEN (P3); legacy `crypto_live` observed running again on 2026-12-13 08:38 ET (D-31 contradicted, gate G0) |
| A-01 | code DONE behind `SRWindowMode` (default `month_end`), preview DONE; regen PENDING operator (P2) |
| A-04 | DONE locally (D-33 versioned SRConfig, fail-closed edge, A `9f1b803`); Nov ETH bottom edge question open |
| C-01 / DB-04 | RESOLVED (D-26, sst 107 live 2026-12-12) |
| X-TIME | NOT CLOSED: A done (D-28 commits), DB ET text views prepared; B / C / web not audited against D-28 |
| X-FINAL | design + schema prepared (D-32), worker = P3 |
| X-STATE | OPEN (P3 replay warm-up) |
| A-11 | OPEN |
| X-KEY / X-CONTRACT | DB natural keys + pipeline key freeze prepared (DB-SCHEMA-V2); typed B -> C contract = P2 |
| C-02 | FIXED in C (AMB-173 `c8e6021`), PENDING VM load (migration 108) |
| C-03 | PARTIAL (state-only allow-list + WARNING, C `cd772af`); strict mode for live open |
| B-06 | RESOLVED for the batch path (D-34: B `fb3bf96`, A `0087413`, C `0d8988d`, DB `4d702e2`) |
| X-GATES | partly (C and DB refuse failed B runs; DB release guard inside the DB) |
| A-05 | CLOSED for code (A `84c6f45`, `242ee67`); CI run UNVERIFIED |

