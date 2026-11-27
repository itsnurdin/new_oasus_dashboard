# MASTER-ULTIMATE PROMPT — Refactor `reference_main_crypto2` → `new_main_crypto`

> HISTORICAL / SUPERSEDED (2026-11-12): written for the old Mac oasus_dev layout; current entry points: docs/workspace/START-HERE.md and prompt/NEXT-SESSION-MASTER-PROMPT.md

> Paste this entire block as the FIRST message of a FRESH Claude Code session in
> `/Users/nurdin/Documents/SERVER_OASUS/oasus_dev`. Self-contained. Execute the phased refactor in
> `docs/main_crypto/new_main_crypto/PLAN-REFACTOR.md`. Recommended: enable ultracode + use dynamic
> workflows with **Sonnet subagents for light/parallel work**.

---

## ROLE & GOAL
Refactor the SERVER's production cycle engine — `reference_main_crypto2/` (a 4667-line monolith +
supporting modules, ~13,520 LOC) — into a clean-architecture package `new_main_crypto/` that covers
**100% of System A**, **EXCLUDES the inline AQ/single-story (System-B) block**, and produces **output
identical to `reference_main_crypto2` on June-2026 static data for all 6 pairs, modulo the per-run UUID
`mc_id`**. This is a multi-session, parity-gated engineering effort.

## ABSOLUTE RULES (read, then never break)
1. **COMMIT & PUSH ARE MANUAL — USER ONLY.** No agent/CI auto-commit, no auto-push, no git hooks. Every
   git op needs an explicit user instruction this session. This OVERRIDES the workspace global auto-push rule.
   Put this rule prominently in `new_main_crypto/CONTRIBUTING.md`.
2. **`reference_main_crypto2/` is READ-ONLY** (golden spec). Never edit it or the server originals
   (`oasusserver:/home/nurdin/main_crypto/`). Run it only via the reference harness (monkeypatch + stub).
3. **100% System A, EXCLUDE the inline single/AQ block** — `modules/cycles/__init__.py:3468–4106` (the
   `orders_copy` AQ pass) + helpers `143–265` + `DataDetailTable 'AQlogic'` branch `1900–1926` + `C4Buy.py:423–461`
   (AQfn). Keep `MRCEnd` (dual-use; System-A sites 3347/3364/3370), the `'tracker'` `DataDetailTable` (3433),
   and the `Transferdata` feed (4163–4304).
4. **Parity = byte-identical on June static, modulo `mc_id`** (uuid, F-010). Gate = `score_parity.py`
   row_exact_pct == 100% on all 6 pairs (SCORE_COLS), `extra_rows == 0`. `MC_id` is a pure 8-hex uuid
   (F-010); scored STRUCTURALLY (present/empty + 8-hex match), never by value (D-009). A phase failing
   any threshold is BLOCKED.
4b. **FLOW EQUIVALENCE — verify every route logic minute-by-minute.** Output parity is necessary but NOT
   sufficient. Build `harness/trace_flow.py` and, at P3/P6/P7/P9, diff the per-candle FLOW (CROSS, status,
   C1..C6, tracker dispatch + which route branch fired: Magroute n1stC/2xn2ndC/2xn1stC/3xn2ndC/4xn1stC/6x*,
   F02RRTrack/F03HITTrack/F03STPTrack/F03, InitCap/DoubleTrack/PrepCap, sling, MRCEnd, OrderBook open/close)
   between reference and new for EVERY candle, all 6 pairs. **A flow diff at any minute is a hard fail even if
   the output row matches.** All flow logic and processes must remain IDENTICAL. See PLAN-REFACTOR.md §3.5.
4c. **Load output to `localhost:3000` ONLY — NOT the production server.** Validate the new output on the LOCAL
   dashboard (point the local backend `PIPELINE_ROWS_DIR` at `rows_june_new/`; vite proxies `/api`). Pushing to
   `54.183.150.92:3000` is OUT OF SCOPE for this refactor (separate, explicitly user-authorized step). See DEPLOYMENT.md §5.
5. **Faithful-first** — the monolith IS the spec. Replicate branch ordering / rounding / upsert order
   verbatim. Don't "fix" or "optimize". File a `DECISIONS.md` entry for any unavoidable deviation.
6. **No secrets** — never read/commit `.env`; SR lines/keys via injected providers/env only.
7. **TDD + test ladder** — tests-first; unit → integration → parity → static smoke; ≥80% domain coverage;
   never weaken a parity test.

## START: read these first
- `docs/main_crypto/new_main_crypto/CLAUDE.md` (rules + non-obvious facts + single-exclusion + dead code)
- `docs/main_crypto/new_main_crypto/ARCHITECTURE.md` (target layout + interfaces + output contract)
- `docs/main_crypto/new_main_crypto/PLAN-REFACTOR.md` (phases P0–P12, scoring rubric, gate thresholds)
- `docs/main_crypto/new_main_crypto/LESSONS-LEARNED.md` + `TROUBLESHOOTING.md` + `DECISIONS.md`
- The spec: `reference_main_crypto2/modules/cycles/__init__.py` (4667 lines — System A core) + `main1.py`/`main2.py`
- Working reference-harness template: `pipeline_runs/may_2025_A_to_B/gen_v2_dashboard_csv.py`

## KEY FACTS (cost-to-learn — do not re-discover)
- Entry: `main1.process_message` → `main2.Getdata.getDataHloc` → `processDataRaw` (**poly reversed `[::-1]`**;
  tz amarkets −3h / fx +0 / poly ms) → `types.initialize`(=SRM.setlines) → `runMain` → `perMinute` →
  `modules.cycles.process()` → `modules.cycles.Transferdata_tablereal` (the parity sink).
- `macd`/`signal` are FUNCTIONS not stored values; EMA cold-start (`intial_sma`/`latest_ema12/26`) flips
  one-way and is branch-order-sensitive.
- **CROSS sequence is the parity keystone** — one miss cascades into `crossnum` + every row.
- `mc_id` is a pure 8-hex uuid (F-010; 14 active sites) → ALWAYS excluded from scoring; scored STRUCTURALLY (present/empty + 8-hex match), never by value (D-009).
- **Poly (peth/pbtc) MUST be fed DESCENDING** so the pipeline `[::-1]` restores ascending. June npy:
  `main_crypto/datastatic/output_ohlc_{pair}_june.npy`.
- `tracker` must be a `Tracker()` (not list). Two distinct `MagRouteGlobal` dicts — keep separate.
- DEAD (never port): `old_core1/2.py`, `percent/`, `twin1/`, `twin2/`, `cycles/variables.py`(top-level),
  `news.py` active logic, `secondary_indicators.py`, `GlobalManagerCross`. Spec = `__init__.py` ONLY.
- Golden reference CSVs (frozen in P0): `pipeline_runs/may_2025_A_to_B/rows_june_v2/{pair}_V5_maincrypto.csv`
  (expected rows aeth 1440 · abtc 1457 · peth 1811 · pbtc 1541 · fxeth 1450 · fxbtc 1391 — VERIFY).

## EXECUTE (phase-gated — full detail in PLAN-REFACTOR.md)
Work P0→P12 in order; do NOT advance until the phase exit gate is green. **P0–P12 are ALL COMPLETE.**
- **P0** Skeleton + `CONTRIBUTING.md` (manual-commit) + author `harness/gen_ref_dashboard_csv.py` + generate
  the 6 frozen golden CSVs + build `harness/score_parity.py` **and `harness/trace_flow.py`** (per-candle flow
  tracer, §3.5). Exit: `score_parity` self-check 100%/6; `trace_flow` ref-vs-ref self-check = 0 divergences/6.
- **P1** Indicators (EMA/MACD/signal) — exit: macd/signal identical all 6.
- **P2** SRManager — exit: SR bracket identical end + sampled mid-stream.
- **P3** Cross detector — exit: full CROSS sequence identical (keystone).
- **P4** State substrate (constants, Track/Tracker, OrderBook, GlobalCore, tracker_id uuid-isolation,
  EngineState.fresh(), NewsCalendar no-op) — exit: structural units green, fresh() contamination-free.
- **P5** Route builders + sling + MRCEnd (leaf, no dispatch) — exit: builder outputs identical on captured inputs.
- **P6** Cycle state machine (status 0→12, C1..C6) — exit: per-candle state identical modulo uuid.
- **P7** Tracker loop + F02/F03 + Magroute + cap (minus AQ pass) — exit: LatestData/orders/history/TPAction/tracker identical to System-A-only reference, modulo uuid.
- **P8** Table emission ('tracker' rows) — exit: tracker-row 5-col parity 100%/pair, no dup/missing.
- **P9** Full integration via `EngineRunner` + `StaticNpyOHLCProvider` (NO monkeypatch) — exit: `score_parity` 100%/6 + `trace_flow` 0 divergences/6 + determinism + **output loaded to `localhost:3000`** (all 6 render clean; NOT the production server).
- **P10** Live adapters (Polygon/MT5/Postgres) parity-neutral — exit: static gate still 100%/6.
- **P11** Hardening + determinism guard + no-excluded-code test + docs + full ladder — exit: release-ready (tag only on user instruction).
- **P12** A+B assembler — ports the inline AQ pass into `new_main_crypto/aq/` (`aq_pass.py`, `aqfn.py`,
  `emission.py`); toggle `aq=True`. Root cause: golden rows are System-B-seeded (F-060); full golden-OUTPUT
  parity requires the AQ pass (D-012, overrides G3 for output assembly; G3/CORE-9 remains the System-A
  behavioral gate). Exit: CORE-9 = 100%/6 + full SCORE_COLS = 100%/6 + full-CSV 0 cell-diff modulo uuid + full suite pass (748/0 as of 2026-07-02; was 741 at P12).

## PARITY GATE COMMAND (each phase report must paste the table)
```
python3.10 new_main_crypto/harness/score_parity.py aeth abtc peth pbtc fxeth fxbtc
```
Thresholds (ALL, 6 pairs): row_exact_pct==100 · per-column==100 · MC_id structural check (8-hex) · extra_rows==0 · (P9+) two-run determinism.

## ORCHESTRATION (per user: dynamic workflow + Sonnet for light jobs)
- Use dynamic workflows; assign **Sonnet subagents to light/parallel work** (reference probes per pair,
  per-module ports, unit-test scaffolding, dead-code/exclusion audits). Keep heavier reasoning (state-machine
  & tracker-loop diffs, root-causing parity gaps) on the main model.
- Heavy reference probes / full-month runs are OOM-prone — run a **fresh subprocess per pair**.

## SESSION END (every session)
- Update `docs/main_crypto/new_main_crypto/PROGRESS.md` (phase entry, parity numbers).
- File `DECISIONS.md` / `LESSONS-LEARNED.md` / `TROUBLESHOOTING.md` entries as warranted.
- Append a phase report on phase completion (`docs/deployment/phase-reports/`).
- Run the test ladder for what you touched; report pass/fail honestly.
- **DO NOT commit or push.** List exactly what changed and what you recommend committing; the USER commits.

## DO NOT
- Modify `reference_main_crypto2/` or the server originals.
- Port `old_core1/2`, `percent/twin1/twin2`, the AQ pass, or any excluded code.
- Auto-commit, auto-push, or add any git hook/CI push.
- Compare `mc_id` uuid by value in parity scoring (scored STRUCTURALLY only — present/empty + 8-hex format; D-009).
- "Fix"/optimize monolith behavior — replicate it faithfully.
- **Push the new output to the production server (`54.183.150.92:3000`)** — localhost:3000 only this refactor.
- Pass an output gate on row-parity alone — `trace_flow.py` must show 0 flow divergences (every route, every minute).
- Feed poly (peth/pbtc) ascending — they MUST be fed DESCENDING (engine reverses `[::-1]`); amarkets/fx are fed as-is.
