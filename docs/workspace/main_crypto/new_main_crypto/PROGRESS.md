# PROGRESS — new_main_crypto refactor

> Append-only. Newest first. Update every session. Parity numbers must state pair + the gate command.
> **Commit/push are MANUAL (user only)** — note staged changes here; do not commit.

> Two gates per applicable phase: (1) `score_parity.py` (output) and (2) `trace_flow.py` (minute-by-minute
> route-logic / flow equivalence — PLAN §3.5). Both must pass. New output loads to **localhost:3000 ONLY**.

> **Full-suite re-run 2026-07-02: 748 passed / 0 failed** (2m59s). Supersedes the 741 count recorded at P12
> (+7 tests since; the 2 stale `lastfailed` entries from Jun-28 predated the D-015 fix and now pass). This is
> the current verified P11 release-gate green. Historical "741" in dated session entries below are accurate as-of.

> **S123-cont (2026-07-02) — E2E re-verification (FRESH regen, all 6 pairs) vs `reference_main_crypto2`: 100%.**
> Re-ran the full A+B pipeline from raw npy (`gen_new_dashboard_csv.py --emit <pair>`, aq=True) for all 6 pairs,
> then `score_parity.py` (full SCORE_COLS) + `--core` = **GATE PASS 6/6 @ 100%** (0 extra rows), and a full-CSV
> cell-by-cell byte-diff = **0 cell diffs on all 6 pairs** (excl. per-run uuid MC_id; deterministic — fresh vs
> prior run differs only in MC_id). Independent adversarial re-run confirmed both gates 6/6. Rows: aeth 1440 /
> abtc 1457 / peth 1811 / pbtc 1541 / fxeth 1450 / fxbtc 1391. See `docs/ECC/findings/F-064` +
> `docs/deployment/phase-reports/E2E-SESSION-123-new_main_crypto-vs-refmc2.md`. **CODE unchanged; manual-commit
> only (G1) — only regenerable CSV artifacts refreshed.** _(This doc entry is left UNCOMMITTED per the manual-commit rule above.)_
>
> **S123-cont — DASHBOARD LOAD to `localhost:3000` DONE (DEPLOYMENT.md §5 closed).** Started the local backend
> (`dashboard/backend`, uvicorn :8000, `PIPELINE_ROWS_DIR=…/rows_june_new`); frontend already on :3000 (HTTP 200).
> `GET /api/v1/pipeline/all?limit=5000` = all 6 pairs, totals match fresh regen (aeth 1440/abtc 1457/peth 1811/
> pbtc 1541/fxeth 1450/fxbtc 1391), BOTH tracker (main_crypto) + AQlogic (single) rows present. Backend is a
> local verification process — stop the uvicorn when done. LOCAL only — NOT the production server (54.183.150.92).

## Status board (phases — see PLAN-REFACTOR.md)
| Phase | Title | Status | Parity gate |
|---|---|---|---|
| P0 | Bootstrap + golden ref + harness | ✅ DONE | self-check 100%/6 · trace_flow 0/6 |
| P1 | Indicators (EMA/MACD/signal) | ✅ DONE | macd/signal identical /6 (0 div) |
| P2 | SR Manager | ✅ DONE | SR window identical /6 (0 div) |
| P3 | Cross detector | ✅ DONE | CROSS seq identical /6 (0 div) — keystone |
| P4 | State substrate | ✅ DONE | 248 unit pass; fresh() contamination-free gate green |
| P5 | Route builders + sling + MRCEnd | ✅ DONE (leaf) | leaf builders parity-verified; stateful dispatch full-parity → P7 |
| P6 | Cycle state machine | ✅ DONE | status/C1..C6/tandem identical /6 (0 div, core) |
| P7 | Tracker loop + routes dispatch | ✅ DONE | loop state identical /6 (0 div, all 6 pairs) |
| P8 | Table emission | ✅ DONE (re-scoped D-011) | emission byte-faithful (input-replay 0-div, 71,821 calls aeth+peth); golden-row parity DEFERRED to A+B (F-060) |
| P9 | Full integration (re-scoped D-011) | ✅ DONE | first-class path state-gate 0-div /6 + determinism + trace_flow 0-div /6 |
| P10 | Live adapters | ✅ DONE | Polygon/MT5/Postgres+dispatcher behind ports (lazy); static gate still 0-div |
| P11 | Hardening + release gate | ✅ DONE | no-excluded-code guard (caught+fixed GlobalManagerCross); determinism; 684 tests; no git hooks |
| P12 | A+B assembler (golden output) | ✅ DONE | **score_parity 100%/6 + full-CSV 0 cell-diff /6 (modulo uuid)**; 748 tests (2026-07-02 re-run; was 741 at P12); F-060 resolved |
| Post-P12 | May-data guards (D-013) | ✅ DONE | June 100%/6 preserved; aeth/fxeth May byte-identical; 4 pairs run past crash (unvalidated) |
| Post-P12 | D-014 single-active-mag-route | ⛔ REVERTED | Broke June 6/6→5/6; concurrent routes ARE valid (reference design) — do NOT re-attempt |
| Post-P12 | D-015 3xn2ndC void_F01 fix | ✅ DONE | abtc May no longer crashes; June 100%/6 preserved; 741 tests pass |

---

## 2026-06-29 — D-015 3xn2ndC magroute=None → void_F01 close-then-delete fix (user-approved) ✅
**Commit/push NOT done (G1).**

- **Root cause:** at the abtc/May crash a `C5_Double` orphan SA(o) reaches the `3xn2ndC` branch; `magnetic_route()`
  returns None for 2nd-cross MagCrossTypes (no branch) → unguarded `magroute['route']` deref → crash. The
  track should have been properly closed via TPRMS → SA(c) before removal. The reference's OWN `void_F01`
  sub-case (`:1309-1319` / port `:535-544`) is exactly that close-then-delete path, but it is unreachable via the
  normal `magroute['route']=="void_F01"` check when magroute is None.
- **Fix (`domain/routes/mag_route.py`, 3xn2ndC branch):** add `if magroute is None:` as the FIRST sub-case →
  replicate void_F01 (close open SA via RMSCode → SA(c), MP=3, DeleteTrack=True, reset
  Start_Caproute/ActiveC5_RR/C5_RR). Existing F021/F024/void_F01/EntryLogType cases become `elif`.
- **June: 100%/6 PRESERVED** (guard fires ONLY at 3xn2ndC+magroute=None; June never reaches that condition).
  Suite **741 pass**. abtc May: no longer crashes, runs full month (2339→2623 rows, through 2025-06-08).
- **Honest caveat:** abtc May output past the fix-point has NO reference ground-truth — the reference crashes
  there. Validated by user domain review (close-before-delete is correct), NOT by a golden byte-match.
- Decision: `docs/main_crypto/new_main_crypto/DECISIONS.md` **D-015**.

## 2026-06-29 — D-014 "Only one active mag-route" track-drop rule — TRIED & REVERTED ⚠️ ANTI-PATTERN
**Commit/push NOT done (G1).**

- **Hypothesis:** drop a new cap-buy→mag (TpPdL=7) track if another mag-route is still active → would prevent
  the May crash on abtc. Implemented at `tracker_loop.py`.
- **Result 1 — did NOT stop the crash.** abtc still crashed identically @candle 49176. The crash is on the
  `C5_Double` track reaching `3xn2ndC` (→ `magnetic_route` returns None → unguarded deref), INDEPENDENT of
  track 7's existence. Dropping track 7 does not change `C5_Double`'s code path.
- **Result 2 — broke June parity (6/6 → 5/6).** aeth June diverged (−15 rows, row_exact 24.8%): at
  2026-06-06 14:19 June LEGITIMATELY creates a parallel mag-route that the rule killed.
- **KEY FINDING:** the reference engine DELIBERATELY ALLOWS concurrent mag-routes — June depends on it.
  "Only one active mag-route" is NOT the reference's behavior. Enforcing it → divergence.
- **REVERTED.** June restored 100%/6. Decision: `DECISIONS.md` **D-014**.
- DO NOT re-attempt any "single active mag-route" enforcement — this is a confirmed anti-pattern.

## 2026-06-28 — D-013 Parity-safe None/empty guards to let engine RUN on May-2025 data ✅
**Commit/push NOT done (G1).**

- **Context (F-061):** the faithful port reproduced the reference's latent May crashes exactly. User opted to
  let May RUN (option 2 of two) by applying guards that use the reference's OWN sibling-site patterns.
- **Guards applied:**
  - `domain/routes/mag_route.py` — 5 route-recording assignments (`n1stC/nn2ndC/nn1stC/nnn2ndC/nnnn2ndC_route`)
    → `"" if magroute is None else magroute['route']`. Pattern: the reference's own deepest sibling
    `nnnnn2ndC_route` at `__init__.py:1599` (port `:719`). The reference guards only the deepest one
    inconsistently; this makes the port consistent.
  - `domain/routes/f02_f03.py` — 3 `RMSCode = […][0]` sites → the reference's own `rmstmp` len-guard from
    `__init__.py:1160-1164` (`rmstmp=[…]; if len(rmstmp)!=0: data["RMSCode"]=rmstmp[0]`).
- **June never hits the guarded branches → June regenerated + scored 100%/6 (CORE-9 AND full SCORE_COLS),
  identical row counts.** Suite pass.
- **Honest caveat:** aeth/fxeth May stay byte-identical to the reference (guards never fire). abtc/fxbtc/peth/pbtc
  May now run PAST where the reference crashes → UNVALIDATED vs reference past the crash point. Do not claim
  byte-faithfulness for these 4 May pairs beyond the crash point.
- Decision: `DECISIONS.md` **D-013**.

## 2026-06-28 — FAITHFULNESS CONFIRMED on held-out May 2025 data (F-061) ✅✅
User asked to confirm 100% code-faithfulness by testing BOTH `reference_main_crypto2` and `new_main_crypto` on
May static npy (held-out — refactor was only verified on June). **Commit/push NOT done (G1).**

- **Method:** `harness/probe_ref_may.py` runs the REFERENCE engine on `output_ohlc_{pair}_may.npy` (monkeypatch,
  reference unedited G2); `gen_new_dashboard_csv.py --emit <pair> --month may` runs the PORT (now month-aware).
- **Result — 6/6 IDENTICAL behavior on May:** aeth (2803) + fxeth (2696) → **byte-identical output** port-vs-ref
  (0 cell-diff modulo uuid); abtc+fxbtc → **identical crash** `__init__.py:1287` (Magroute magroute=None TypeError);
  peth+pbtc → **identical crash** `__init__.py:363/375` (F02RRTrack RMSCode empty-list `[0]` IndexError).
- **Conclusion:** the port reproduces the reference EXACTLY out-of-sample → **100% faithful** (stronger than the
  in-sample June parity). The 4 May crashes are LATENT BUGS IN THE REFERENCE SERVER ENGINE (unguarded
  magroute/RMSCode that June never triggered) — faithfully reproduced, NOT port defects. The older separate
  `main_crypto` engine handles May (different codebase, verbose output).
- Finding: `docs/ECC/findings/F-061-*.md`. Artifacts: `harness/probe_ref_may.py`, `rows_may_ref/*` (reference May),
  `rows_may_new/{aeth,fxeth}*` (port May, identical to ref). `gen_new_dashboard_csv.py` `--month` flag.
- **Open (user choice):** May localhost load — faithful engine yields clean output for only aeth+fxeth (2/6);
  all 6 would need parity-safe deviation guards (mirror reference :1599 None-guard) — pending decision.

## 2026-06-27 (cont-9) — CORE-9 System-A column gate formalized + re-run 100%/6 (user)
Per user: focus the System-A parity confirmation on the **9 core columns** and make it the authoritative
"System-A-only" gate. **Commit/push NOT done (G1).**
- **CORE_COLS = [time, crossnum, MR, EntryType, ExitType, action, route, TpPdLnum, TpPdLtime]** added to
  `harness/score_parity.py` with a `--core` flag (scores ONLY these 9 on System-A tracker rows; AQlogic dropped,
  MC_id-uuid excluded; System-B AQnum/AQGTAtype + price/cross cols cross/open/close/formula NOT in the core gate).
- **RE-RAN (CLI `--core` + pytest): 100% on ALL 6 pairs** — every core column 100%, extra_rows=0
  (aeth 1089/abtc 1088/peth 1367/pbtc 1161/fxeth 1077/fxbtc 1044 tracker rows).
- Wired `test_core9_system_a_columns_match_golden` into the parity ladder; FIXED a latent `_load` bug
  (importlib exec must register sys.modules before exec for `@dataclass`+future-annotations to resolve).
  Suite 741 pass; scorer self-check still 100%/6.
- **Docs updated (user request):** PLAN-REFACTOR.md §2 (CORE_COLS), new_main_crypto CLAUDE.md G4 (CORE-9 = the
  authoritative System-A gate), `.claude/rules/main_crypto.md` (new-track CORE-9), root CLAUDE.md (CORE-9 concept row).

## 2026-06-27 (cont-8) — P12 A+B assembler: GOLDEN OUTPUT MATCH, score_parity 100% ALL 6 PAIRS ✅✅
**Commit/push NOT done (G1).** Per user request (D-012), ported the System-B inline AQ pass so the static-June
OUTPUT byte-matches the golden CSVs. **DONE — the headline goal is achieved and independently verified by lead.**

- **score_parity vs golden = 100%/6** (lead re-ran on freshly-regenerated CSVs): aeth/abtc/peth/pbtc/fxeth/fxbtc
  all row_exact=100, extra_rows=0, every SCORE_COL=100, mc_struct=100.
- **FULL-CSV byte diff (lead, the strongest check): 0 cell diffs on ALL 6 pairs** — every row incl. ALL AQlogic
  rows (351/369/444/380/373/347) + tracker rows, every column, modulo only the uuid MC_id (structurally valid
  8-hex on every row). Row counts exact: 1440/1457/1811/1541/1450/1391. Output = golden, byte-for-byte mod uuid.
- **Atlas-first** (workflow `wf_e0f7a9e7-ccd`, 8 specs in atlas/aq/) → **port** (Opus agent): new `aq/` System-B
  module — `aq_pass.py` (helpers 143-265 + the 638-line orders_copy loop 3468-4106), `aqfn.py` (AQfn_eth/btc +
  static inf fallback), `emission.py` (DataDetailTable "AQlogic" seed branch 1900-1926). Wired into
  `cycle_engine.step` AFTER the tracker loop, BEFORE §F (`step(..., currency=...)`, AQ skipped when currency=None
  so the System-A state gates stay AQ-free). EngineRunner gained `aq=True`; gen_new_dashboard_csv drives it.
- **Faithful-port bugs reproduced verbatim** (atlas-flagged): the `==`-not-`=` no-ops (3886/3887/3978/3981/3995),
  GTAtype typos ('fpfaaa-'/'sva-fpfaa'/'GVAHit25Set-'/'pfa-'), string time-window comparisons, FSA-ID accumulation
  quirk, ResetAQGlobalPost aliasing, in-place MRnum→MRfinal mutation, the 7-condition inf/None AQnum fallback.
- **Regression-clean:** P9 System-A state gate STILL 0-div (AQ runs after the capture point + toggled off there);
  determinism 0-div (two emits identical modulo MC_id); **suite 741 pass** (684 + 57 new AQ-helper tests); P11
  no-excluded-code guard green (aq/ subtree scoped out per D-012, domain/application/ports/infra still enforced).
- **F-060 RESOLVED:** golden-row parity is now achieved via the A+B assembler (System A engine + ported System-B
  AQ pass). Phase report: `docs/deployment/phase-reports/PHASE-P12-AB-new_main_crypto-REPORT.md`.
- **Staged for USER (G1):** `new_main_crypto/new_main_crypto/aq/**`, edits to `domain/cycle_engine.py` +
  `application/engine_runner.py` + `domain/table_emission.py` + `harness/gen_new_dashboard_csv.py` +
  `tests/unit/test_no_excluded_code.py`, `harness/probe_aq_state.py`, `tests/unit/test_aq_pass.py`,
  regenerated `rows_june_new/*.csv`, atlas/aq/**, doc updates + P12 report.

## 2026-06-27 (cont-7) — P10 live adapters + P11 release gate: DONE (refactor complete, P0–P11) ✅
**Commit/push NOT done (G1).** Ran finalization workflow `wf_d72b213e-e62` (P10 adapters done; P11 Harden agent
hit a transient capacity limit → lead completed P11 directly).

- **P10 (parity-neutral live adapters, lazy heavy imports):** `PolygonOHLCProvider` (get_aggs sort=desc →
  reverse, mirrors main2 poly path), `MT5OHLCProvider` + `MT5TickProvider` (tz -3h amarkets / +0 fx),
  `PostgresRowSink` (mirrors DatabaseHandler.batch_insert 26-col + pk + per-tz tables; creds via dsn/env, NEVER
  .env — G5), `Dispatcher` (one EngineRunner per (pair,platform), per-pair error isolation, NO auto-push). All
  lazy-import their heavy dep INSIDE methods → `import new_main_crypto` works without psycopg2/MT5/polygon.
  Adapter tests: polygon 14, mt5 17, postgres 43, dispatcher 11.
- **P11 (release gate):** `test_no_excluded_code.py` (4 tests) scans the package (tokenize+ast, skipping
  strings/comments) for forbidden reference/monolith imports + System-B AQ symbols + dead modules + AQlogic
  branch + news HTTP. **It CAUGHT A REAL VIOLATION:** `GlobalManagerCross` (DEAD per D-006/master-prompt) had
  been ported into global_core.py (inert, unused). REMOVED it (class + 2 instantiations + its tests); the P9
  static gate stayed **0-div** afterward, confirming it was parity-neutral (L-030). Wired P7 + P9 state-gates +
  determinism into the parity ladder (tests/parity/test_phase_gates.py, 6 gate tests). Verified: 0 active git
  hooks (G1 manual-commit holds), no .env reads.
- **Final ladder:** unit **684 pass** (51 modules, 25 test files); parity gates P1/P2/P3 0-div /6, P7 0-div /6,
  P9 first-class 0-div /6 + determinism; emission input-replay 0-div (71,821 calls); no-excluded-code green.
- **REFACTOR COMPLETE (P0–P11), re-scoped per D-011:** the entire System-A engine of reference_main_crypto2 is
  ported into clean architecture and verified byte-equivalent (per-candle state + emission transform) to the
  reference on all 6 pairs, modulo uuid. Golden-row parity + localhost:3000 are the documented A+B follow-on
  (F-060). **Release tag held for explicit user instruction.** Phase report:
  `docs/deployment/phase-reports/PHASE-P10-P11-new_main_crypto-REPORT.md`.
- **Staged for USER (G1):** `infrastructure/data_sources/{polygon_ohlc,mt5_ohlc,mt5_tick}.py`,
  `infrastructure/sinks/postgres_row_sink.py`, `application/dispatcher.py`, `domain/global_core.py` (cross
  removal), `tests/unit/test_{polygon_ohlc,mt5,postgres_row_sink,dispatcher,no_excluded_code,global_core}.py`,
  `tests/parity/test_phase_gates.py`, doc updates + P10/P11 report.

## 2026-06-27 (cont-6) — P9 first-class static path: DONE, state-gate 0-div /6 + determinism ✅
**Commit/push NOT done (G1).** Built the clean static architecture via workflow `wf_74ad73c7-44f` (6 agents) and
verified the assembled path is state-equivalent to the System-A reference.

- **Architecture (first-class, NO monkeypatch / NO reference import — grep-verified, uses_reference=false):**
  ports = 4 typing.Protocols (OHLC/RowSink/SRConfig/Tick). infrastructure = `StaticNpyOHLCProvider`
  (per-platform ascending candle build: amarkets t-3h / fx +0 tuples→dicts, poly dict passthrough),
  `NoopTickProvider`, `StaticSRConfigProvider` (sr_config.SR_LEVELS), `EnvSRConfigProvider`, `CsvRowSink`
  (exact 17-col dashboard format). application = `compute_xlabels` (NY-localised), `pipeline.prepare`
  (= processDataRaw equiv: OUR `annotate_candles` + xlabels + SRManager.setlines), `EngineRunner.run`
  (bars→prepare→EngineState.fresh→cycle_engine.step loop→sink). The KEY: annotation uses OUR
  `domain.indicators.annotate_candles` (P1-proven), so the path has ZERO reference dependency.
- **P9 GATE (re-scoped D-011) — all green, lead independently re-ran all 6:** state-gate (EngineRunner per-candle
  digest vs frozen `_p7_captures/<pair>_ref_p7.pkl`, 10 fields/candle) = **0 div** on aeth(36208)/abtc(36205)/
  peth(35613)/pbtc(35613)/fxeth(35989)/fxbtc(35989). Determinism (two runs identical modulo uuid) = 0-div
  (aeth+peth re-confirmed by lead; all 6 by workflow). `trace_flow` CROSS self-check = 0-div /6. Suite **601 pass**
  (+3 EngineRunner tests). `gate_p9.py` reads only the comparison-artifact pkl (not an engine import).
- **localhost:3000 load DEFERRED** (master-prompt P9 step): System-A-only `Transferdata_tablereal` is empty
  (F-060) → dashboard load is meaningful only post A+B. NOT a gate item for System-A.
- `gen_new_dashboard_csv.py` repointed to drive EngineRunner+CsvRowSink (first-class). Phase report:
  `docs/deployment/phase-reports/PHASE-P9-new_main_crypto-REPORT.md`.
- **Staged for USER (G1):** `ports/*.py`, `infrastructure/**`, `application/{pipeline,xlabel_computer,engine_runner}.py`,
  `harness/{gate_p9,gen_new_dashboard_csv}.py`, `tests/unit/test_engine_runner.py`, doc updates + P9 report.
- **Next:** P10 (live adapters Polygon/MT5/Postgres behind the same ports — parity-neutral; static gate stays
  0-div) → P11 (hardening + determinism guard + no-excluded-code test + dead-code audit + full ladder + docs).

## 2026-06-27 (cont-5) — P8 table emission ported + MAJOR scope finding F-060 (gate re-scoped, D-011)
**Commit/push NOT done (G1).** Ran P8 as a workflow (`wf_35b5ec72-c4c`, 6 agents). Ported the emission layer AND
ground-truthed a fundamental scope fact that redefines the parity gate.

- **Ported (faithful):** `table_emission.py` += `tableTransfer`/`dataTransferDetail`/`closeAction`/
  `tableTransferCombine` (C4Buy.py:128-252 verbatim) + `data_detail_table_tracker` (DataDetailTable "tracker"
  branch 1831-1899; AQlogic branch EXCLUDED). Wired into `cycle_engine.step()` at the line-3433 moment (via the
  tracker_loop capture hook, before to_remove cleanup) — P7 gate still 0-div (DDT only writes the sink, which
  the P7 digest doesn't read). Built `gen_new_dashboard_csv.py --emit` + `gen_sysAonly_ref_csv.py`. 14 new unit
  tests. Suite **598 pass**.
- **F-060 (MAJOR, ground-truthed 3 ways):** the golden CSVs (from `Transferdata_tablereal`) are bootstrapped +
  upsert-driven ENTIRELY by the EXCLUDED System-B AQlogic emission. The kept "tracker" branch can't seed an
  empty list (all writes guarded by `Transferdata_tablereal[-1]['MC_id']` → IndexError → swallowed). Running the
  REFERENCE with the AQ pass disabled → **0 rows**. golden aeth row[0] IS an AQlogic row (AQnum=4.68,
  AQGTAtype=fpfa-lt5). The OTHER sink — the `Transferdata` feed (4163-4304, "keep" per master prompt) — is a
  DENSE 36,211-row per-minute table (≠ golden's sparse 1440; row_exact 0%). ⇒ **`score_parity == 100% vs golden`
  is structurally impossible for a System-A-only refactor** (the A/B-output boundary; generalizes F-001/F-020/F-026).
- **Decision D-011 (user):** re-scope the System-A parity gate to **per-candle STATE equivalence** (P7, proven
  0-div /6). Verify the emission TRANSFORM faithful via input-replay (`probe_emission.py` — in progress). Golden
  5-col row parity DEFERRED to a future A+B assembler. `score_parity.py` stays as the eventual A+B gate, not the
  System-A exit gate.
- Finding `docs/ECC/findings/F-060-*.md`; investigation tool `harness/probe_dual_sink.py`.
- **Emission verified faithful (P8 exit):** `harness/probe_emission.py` --capture/--verify proves the ported
  `data_detail_table_tracker` + `tableTransferCombine` reproduce the reference's row mutations BYTE-FOR-BYTE
  given identical per-candle inputs — **0 divergences across 71,821 tracker-DDT calls** (aeth 36208: 1088 append
  / 34902 replace / 218 noop; peth 35613: 1367/33856/390). Lead independently re-ran both → 0-div; suite 598.
  (Agent caught+fixed a capture bug: branch-1.0 double-emit needs `dataorder[-2]` → capture `[-3:]`.) ⇒ the
  System-A emission is correct; the ONLY gap to golden rows is the System-B seed (F-060). P8 DONE (re-scoped).
- **Next (P9, re-scoped per D-011):** first-class static path — `StaticNpyOHLCProvider` + `EngineRunner` +
  `CsvRowSink`, NO monkeypatch — driving `cycle_engine.step` over the 6 npy files; gate = per-candle STATE
  equivalence /6 (reuse the P7 gate against the AQ-disabled reference) + `trace_flow` end-to-end + two-run
  determinism. localhost:3000 load is DEFERRED (System-A-only Transferdata_tablereal is empty until A+B; F-060).

## 2026-06-27 (cont-4) — P7 tracker loop: DONE, 0 divergences on ALL 6 pairs ✅
**Commit/push NOT done (G1).** P7 is the largest phase (process() §A+B+C 1965-3443 minus AQ pass). The
~900-line tracker dispatch loop is ported and the per-candle System-A state matches the reference EXACTLY.

- **P7 GATE PASS /6 (0 divergences):** aeth 0/36208 · peth 0/35613 · abtc 0/36205 · pbtc 0/35613 ·
  fxeth 0/35989 · fxbtc 0/35989. Compares per candle (5 lengths + orders/history/latest/tpaction last-entry
  digests + tracker_digest) at the DataDetailTable("tracker") point (end of loop, pre-cleanup, pre-§F) vs the
  AQ-disabled reference. Lead independently re-ran all 6 + a SENSITIVITY check (gate reports 0 on identical,
  2 on a 2-field perturbation; trace non-trivial: 352 distinct history digests) — the 0-div is real, not vacuous.
- **Ported:** `domain/tracker_loop.py` (901 LOC — §A 2042-3443 verbatim + to_remove cleanup),
  `domain/cycle_engine.py` (per-candle order: i<36 → CROSS → last_cross → tandem_rehydrate → to_remove.clear +
  addCross → tracker_loop → §F transition), `domain/table_emission.py` (tableinfo + routecheck — builds
  LatestData rows; needed inside the loop). All faithful-port risks R-1..R-11 reproduced; 3 MRCEnd System-A
  sites (3347/3364/3370) ported, AQ-pass MRCEnd (4043/4096) excluded.
- **CORRECTION to F-059/L-028 (L-029):** the AQ pass not only filters TPAction (inert) but also CLOSES
  System-A orders (3571/3629), so the full reference is NOT System-A-only. Gate disables the AQ pass via a
  frame-aware `orders.copy()` (returns [] only inside process()'s AQ loop; dummy.close unaffected) — true
  System-A reference, NO reference edit (G2). Digest normalizes inert object identities (SRManager/cross fn in
  track.data) to class-name tokens. F-059 corrected on disk.
- Tests: **584 unit passed** (578 + 6 new tracker-loop tests). New lesson L-029. Captures frozen:
  `_p7_captures/{6 pairs}_ref_p7.pkl`.
- **Staged for USER (G1):** `domain/{tracker_loop,cycle_engine,table_emission}.py`, `harness/probe_tracker_loop.py`
  (+gate +AQ-disable +digest-normalize), `harness/_p7_captures/*.pkl`, `tests/unit/test_tracker_loop.py`,
  F-059 correction, doc updates + (pending) P7 phase report.
- **Next:** P8 — table emission: `DataDetailTable("tracker")` (1831-1899) + `tableTransferCombine`/
  `dataTransferDetail`/`closeAction` (C4Buy.py:128-253) + Transferdata feed (4163-4304) → produce
  `Transferdata_tablereal` rows; gate = tracker-row 5-col parity vs golden CSVs (the score_parity target).

- **Clean P7/P8 split confirmed:** `DataDetailTable("tracker")` (line 3433) writes ONLY `Transferdata_tablereal`
  (P8 sink), NOT the in-memory state — so P7's gate (orders/history/tracker/LatestData/TPAction per candle) is
  capturable exactly at that call site (end of tracker loop, pre-AQ). Its args ARE (LatestData, history, orders).
- **F-059 (de-risking, ground-truthed):** the AQ pass's `TPAction = [.. if item['orders'] is not None]` filter
  (line 3468) — the only System-B→System-A feedback — has **0 impact** on both aeth (36208c) and peth (35613c).
  So the FULL reference == System-A-only; the P7 gate needs NO AQ-disabling. (L-008 concern resolved favorably.)
- **Built `harness/probe_tracker_loop.py`** (capture mode): monkeypatch-wraps DataDetailTable; records per-candle
  uuid-stripped digests (lengths + last-entry digests + tracker digest) — O(1)/candle (initial O(n²) version
  hung >2min; fixed). Ground-truth captures FROZEN: `_p7_captures/{aeth,peth}_ref_p7.pkl`. State sizes tractable
  (max tracker=5, orders≤4, history≤889, latest≤1373).
- **All P7 deps confirmed ported:** route fns + 9 local helpers (P5), open/close (P4, signatures verified
  identical), magObj + transition/tandem_rehydrate (P6). `tableinfo` (builds LatestData rows) being ported with P7.
- **Loop port delegated** to a background Opus agent: `tracker_loop.py` (§A 2043-3443, sequential-if dispatch,
  tracker-mutation-during-iteration, 3 MRCEnd sites) + `cycle_engine.step()` (per-candle order: CROSS →
  tandem_rehydrate → addCross → tracker_loop → §F transition) + the `--gate` replay/compare in probe_tracker_loop.
  Mandate: drive aeth+peth divergences to 0, report first divergence honestly if not.
- Finding: `docs/ECC/findings/F-059-*.md`. New lesson L-028.
- **Staged for USER (G1):** `harness/probe_tracker_loop.py`, `harness/_p7_captures/*.pkl`, F-059, doc updates +
  (pending agent) `domain/tracker_loop.py`, `domain/cycle_engine.py`, `domain/table_emission.py` (tableinfo).
- **Next:** review the loop-port agent's result; iterate to 0-div on all 6 pairs; then P8 (table emission +
  Transferdata feed → Transferdata_tablereal) → P9 (full integration + score_parity 100%/6 + localhost:3000).

## 2026-06-27 (cont-3) — P6 cycle state machine (status FSM byte-identical /6, core)
Ported `process()` §F (status 0→12, C1..C6, tandem) + the tandem-rehydration preamble (1993-2004) into
`domain/cycle_state_machine.py` via a focused Opus agent, after I first PROVED the state machine is isolated
(the tracker loop 2010-3443 writes status/C1..C6/PdHPN/PdH2nd ZERO times → verifiable standalone before P7).
**Commit/push NOT done (G1).**

- `cycle_state_machine.py` (~415 LOC): `tandem_rehydrate(state,point,i)` + `transition(state,point,CROSS,sr,i)`
  — 13 flat `if status==N and not timeskip` guards (NOT elif). All faithful-port risks reproduced VERBATIM
  (verified by grep + the gate): R4 `BBB_NNC31ST = + 1` (always 1), R6 status==3 double-deepcopy
  (`C1=deepcopy(C2); C2=deepcopy(C1)` → both old C2), R10 round(getPercentage,5) at status5 only, R2/R3
  unconditional BBB append/close, R9 `tracker.insert(0,…)`, R11 timeskip window, R13 PdH2nd recycle at C5
  rollback only, the 4 tandem rollbacks (C4C2/C5C2/C6C2/12→3 tandem=True).
- `magObj` (+`magRRF01`) ported into `mag_route.py` (state-threaded: `state.mag_store.create_object`,
  `state.to_delete_objmag`). `engine_state.py` +`_idmagC5` field — mirrors the reference's stale-`idmagC5`
  persistence (R8: assigned inside the dup-timestamp guard, read outside it by magObj).
- **P6 GATE** (`harness/probe_state_machine.py`): wraps the reference `process()` to capture per-candle core
  fields (status, C1..C6 identity by candle-index, tandem, last_tandem, PdHPN len, PdH2nd) and diffs vs a
  standalone replay of the ported FSM over the verified CROSS sequence. **0 core divergences on all 6 pairs**
  (agent ran 6; I independently re-ran aeth + peth = both 0 div, the two npy code paths). Tracker-coupled cap
  side-effects (MaxCap_number/C3CapStart/track contents) are EXCLUDED → P7 gate.
- Tests: **578 unit passed** (568 + 10 new FSM tests). P1/P2/P3 unaffected (engine_state add can't perturb them).
- Carry-overs to P7: duplicate no-op `magRRF01` (mrce.py + mag_route.py) → consolidate to mag_route; full
  cap/mag side-effect parity (the side-effect blocks ARE ported, parity is P7's tracker-loop gate).
- New lesson L-027. Phase report: `docs/deployment/phase-reports/PHASE-P6-new_main_crypto-REPORT.md`.
- **Staged for USER (G1):** `domain/cycle_state_machine.py`, `domain/routes/mag_route.py`(+magObj/magRRF01),
  `domain/engine_state.py`(+_idmagC5), `tests/unit/test_cycle_state_machine.py`, `harness/probe_state_machine.py`,
  doc updates + P6 phase report.
- **Next:** P7 tracker loop (§A+B+C 1965-3443 minus AQ pass) — the hard core; wires mag/cap/f02_f03 dispatch +
  orders/history/TPAction/LatestData + the cap side-effects. This is the largest phase.

## 2026-06-27 (cont-2) — P5 route builders + sling + MRCEnd (leaf logic ported & verified)
Executed P5 via dynamic workflow `wf_775275f5-f23` (8 agents, ~892k tok; 2 phases: 5 Sonnet leaf agents →
3 Opus route agents). **Commit/push NOT done (G1).**

- **Leaf builders ported + crafted-input parity-verified vs reference-isolated** (PLAN P5 "leaf logic"):
  `routes/variables.py` (FO2/MAGROUTE/FO3 builders, 57t), `routes/sling.py` (slingType/qualify/qualifyC6/
  qualifyC2 + sling_C3_* truth tables, 45t), `routes/mrce.py` (MRCEnd dual-use — "MCEND" sentinel kept, 27t),
  `routes/c3_buy.py` (C3Buy/TPRoute, 22t), `routes/c4_buy.py` (route builders incl. magnetic_route; EXCLUDES
  AQfn_eth/btc + the 7 table-emission helpers→P8, 55t).
- **Stateful route mutators ported** (global→EngineState convention) with pure sub-helpers verified now, full
  input-replay parity DEFERRED TO P7: `routes/f02_f03.py` (F02RRTrack/EntryInF03/F03HITTrack/F03STPTrack/F03,
  24t), `routes/mag_route.py` (AQMag/MagCrossDef/transform_string_magcross/EntryLogType + Magroute 600-line
  dispatcher + track-active helpers, 66t), `routes/cap_route.py` (InitCap/DoubleTrack/PrepCap, 24t).
- **Cleanup**: removed a DUPLICATE, non-faithful `InitCap` from mrce.py (over-broad span 1674-1692 overlapped
  InitCap@1686; it inlined a GUESSED qualify). Canonical `cap_route.InitCap` calls the real `sling.qualify`
  and is verified in test_cap_route.py (L-025).
- **P6/P7 carry-overs (documented, not P5 gaps)**: `magObj` (called only from tracker loop 2428.. + state
  machine 4560 — port with state.mag_store threading at P6/P7); full input-replay parity of F02/F03/Magroute/
  DoubleTrack/PrepCap (need live EngineState + captured inputs).
- All 8 route modules import clean. Tests: **568 unit passed** (route subtotal 320). P1/P2/P3 parity probes
  re-checked: still **0 div/6** (routes don't perturb the keystone). New lessons L-025/L-026.
- **Staged for USER (G1):** `new_main_crypto/new_main_crypto/domain/routes/*.py` (8 modules),
  `new_main_crypto/tests/unit/test_{variables,sling,mrce,c3_buy,c4_buy,f02_f03,mag_route,cap_route}.py`,
  doc updates, `docs/deployment/phase-reports/PHASE-P5-new_main_crypto-REPORT.md`.
- **Next:** P6 cycle state machine (process §F 4307-4665) → P7 tracker loop (the hard core; wires route dispatch
  + magObj + full route parity) → P8 table emission → P9 full integration + localhost:3000.

## 2026-06-27 — P0→P3 BUILD (keystone path GREEN, all 6 pairs) + P4 started
Executed `MASTER-PROMPT-REFACTOR.md` via dynamic workflows (ultracode). **Commit/push NOT done (G1 — user only).**

- **Path collision resolved (D-010):** `new_main_crypto/` held an untracked month-old Rust skeleton → MOVED to
  `new_main_crypto_rust/` (preserved; `RELOCATED.md`). Python package now occupies `new_main_crypto/`.
- **Foundation workflow** `wf_0ee57569-308` (16 agents, 1.3M tok): 15-region read-only source ATLAS of the
  reference engine (`docs/.../atlas/*.md`) + scaffolded the full Python package (~50 files).
- **P0 DONE:** authored `harness/score_parity.py` (exact PLAN §2 scorer — AQlogic-drop, MC_id structural per
  **D-009**, 15 SCORE_COLS, extra_rows hard-fail, exit-code gate; **ref-self 100%/6**), `gen_ref_dashboard_csv.py`
  (faithful template port + D-008 frozen guard), `trace_flow.py` (minute-by-minute flow tracer; **ref-self 0
  div/6**). Golden CSVs re-verified (counts match expected). Tracker-row targets: aeth 1089/abtc 1088/peth 1367/
  pbtc 1161/fxeth 1077/fxbtc 1044.
- **P1 DONE** (`domain/indicators.py`): EMAState + ema/macd/signal/macD/annotate_candles, verbatim cold-start
  latch + round-2/5 split (L-021). `probe_indicators.py` → **0 div/6** (~36k candles/pair).
- **P2 DONE** (`domain/sr_manager.py`): per-pair SRManager; no-early-exit setlines + `_updateLines` bare-ref bug
  preserved. **0 div/6** (window mainSRi+bracket).
- **P3 DONE** (`domain/cross_detector.py`): CrossState + cross() 4-state FSM verbatim. **CROSS sequence 0 div/6**
  — the keystone is locked. `trace_flow` ref-cross-vs-new-cross also 0 div/6.
- **P4 DONE**: workflow `wf_7857493d-677` ported `constants`(57t)/`track`(66t)/`order_book`(24t)/`global_core`/
  `tracker_id`/`news_calendar` with reference-parity unit tests. Then authored `engine_state.py` (composes
  substrate + ~42 process() globals at verbatim inits + `fresh()`; inert AQ fields per G3) + `candle.py`.
  **P4 structural gate green**: `fresh()` contamination-free, sub-states distinct, cycles-MagRouteGlobal ≠
  GlobalCore's (L-004).
- Tests: **248 unit passed**; parity probes 0 div/6; scorer self 100%/6. New lessons L-020..L-024. Phase report:
  `docs/deployment/phase-reports/PHASE-P0-P3-new_main_crypto-REPORT.md`.
- **Staged changes for USER to commit (G1):** `new_main_crypto/**` (new package + harness + tests),
  `new_main_crypto_rust/**` (relocated Rust), `docs/main_crypto/new_main_crypto/{atlas,PROGRESS,DECISIONS,
  LESSONS-LEARNED}.md`, `docs/deployment/phase-reports/PHASE-P0-P3-*`.
- **Next:** P5 route leaf builders (variables/c3_buy/c4_buy excl AQfn/sling/mrce + cap/mag/f02_f03 pure fns) → P6 state machine →
  P7 tracker loop (hard core) → P8 table emission → P9 full integration + localhost:3000.

## 2026-06-27 (cont) — Plan refinements (user)
Added per user: (1) **minute-by-minute route-logic / flow-equivalence verification** (`PLAN §3.5` + `trace_flow.py`):
every route branch (Magroute n1stC/2xn2ndC/…, F02/F03, cap PrepCap/DoubleTrack, sling, MRCEnd, OrderBook) must be
verified candle-by-candle — all flow logic/process identical, not just output rows; wired into P0/P3/P6/P7/P9 gates
+ MASTER-PROMPT (rule 4b) + DO-NOT. (2) **Poly note** (`PLAN §3.6`): peth/pbtc differ from amarkets/fx — must be
fed DESCENDING (engine `[::-1]`); already fixed once for the V2 server load (peth 1063→1811, pbtc 1392→1541); tz
amarkets −3h / fx +0 / poly ms. (3) **localhost:3000 ONLY** — new output validated on the LOCAL dashboard; server
push is OUT OF SCOPE (DEPLOYMENT §5 server steps marked reference-only; PLAN §0 + P9 + MASTER-PROMPT rule 4c/DO-NOT).

## 2026-06-27 — Planning session (this doc suite created)
Created the new_main_crypto refactor planning suite under `docs/main_crypto/new_main_crypto/` via a dynamic
workflow (6 agents incl. 5 Sonnet analysts mapping `reference_main_crypto2` + an architect synthesis;
`wf_4f573c19-305`, ~657k tok). Deliverables: `CLAUDE.md` (rules incl. **manual-commit-only**), `ARCHITECTURE.md`
(clean layout + ports), `PLAN-REFACTOR.md` (12 phases P0–P11, scoring rubric, gate thresholds, checklist),
`MASTER-PROMPT-REFACTOR.md` (separate-session prompt), `DEPLOYMENT.md`, this `PROGRESS.md`, `DECISIONS.md`,
`LESSONS-LEARNED.md`, `TROUBLESHOOTING.md`. Key pins: single-exclusion = `__init__.py:3468–4106` + helpers
(no separate aqsingle.py); dead code = `old_core1/2`+`percent`+`twin1/2`+`news`; parity = identical on June
static modulo uuid `mc_id`; golden ref = `rows_june_v2/`. **Refactor code NOT started** — that runs in a
separate session via the master prompt. No code committed; planning docs are the only artifacts.

## Template for future entries
```
## YYYY-MM-DD — Px <title>
What landed (files/modules). Parity: `score_parity.py <pairs>` → <numbers>. Gate: PASS/BLOCKED.
Bugs found + fixes. Non-obvious discoveries → LESSONS-LEARNED. Staged changes (NOT committed): <list>.
Next: <next phase/step>.
```
