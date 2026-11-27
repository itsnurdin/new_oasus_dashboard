> HISTORICAL / SUPERSEDED (2026-11-12): written for the old Mac oasus_dev layout; current entry points: docs/workspace/START-HERE.md and prompt/NEXT-SESSION-MASTER-PROMPT.md

# new_main_crypto — Rules & Knowledge Base (System A clean refactor)

> Refactor target repo: `<ROOT>/new_main_crypto`.
> Spec/golden source: `reference_main_crypto2/` (the SERVER's production engine — **READ-ONLY**).
> Read this BEFORE touching anything. Companion docs in this folder: `ARCHITECTURE.md`,
> `PLAN-REFACTOR.md`, `MASTER-PROMPT-REFACTOR.md`, `DEPLOYMENT.md`, `PROGRESS.md`, `DECISIONS.md`,
> `LESSONS-LEARNED.md`, `TROUBLESHOOTING.md`.

## Mission

Refactor `reference_main_crypto2` (a 4667-line monolith + supporting modules, ~13,520 LOC) into a
clean-architecture package `new_main_crypto/`, covering **100% of System A**, **excluding the inline
AQ/single-story (System-B) block**, such that the refactor produces **output identical to
`reference_main_crypto2` on June-2026 static data** for all 6 pairs (modulo the per-run UUID `mc_id`).

## Hard Rules (NON-NEGOTIABLE)

| # | Rule |
|---|------|
| **G1** | **COMMIT & PUSH ARE MANUAL — USER ONLY.** No agent/CI auto-commit, no auto-push, no commit hooks, no `git push` by any agent. Every git operation requires an explicit, in-session user instruction. **This OVERRIDES the workspace global auto-push rule for this repo.** (`CONTRIBUTING.md` in the repo must state this prominently.) |
| **G2** | **`reference_main_crypto2/` is READ-ONLY (R13).** It is the golden spec. Never edit/delete it. Never edit the server originals at `oasusserver:/home/nurdin/main_crypto/`. Run it only via the reference harness (monkeypatch + stub), never by modifying it. |
| **G3** | **100% System-A coverage, EXCLUDE the inline single/AQ block.** The AQ pass `modules/cycles/__init__.py:3468–4106` and its helpers are System B — NOT ported (see §Single Exclusion). Everything else in System A IS ported. **OVERRIDE (D-012):** the P12 A+B assembler DOES port the inline AQ block into `new_main_crypto/aq/` (`aq_pass.py`, `aqfn.py`, `emission.py`) to achieve full golden-OUTPUT parity. G3's exclusion defines the System-A CORE scope (verified via CORE-9 gate); D-012 adds the AQ pass back for output assembly only. |
| **G4** | **Parity = identical output on June static, modulo `mc_id`.** Gate = `score_parity.py` row_exact_pct == 100% on all 6 pairs, `mc_id` UUID excluded (structural 8-hex check, D-009). **AUTHORITATIVE System-A gate = the CORE-9 columns** (`score_parity.py --core`): `time, crossnum, MR, EntryType, ExitType, action, route, TpPdLnum, TpPdLtime` — scored on the System-A tracker rows (AQlogic dropped). System-B AQ columns (`AQnum`,`AQGTAtype`) + price/cross cols (`cross`,`open`,`close`,`formula`) are NOT part of the core gate. **STATUS: CORE-9 = 100% on all 6 pairs** (full SCORE_COLS + full-CSV byte-diff also 100%/6 after the P12 A+B assembler). A phase failing any threshold is BLOCKED. |
| **G5** | **No secrets.** Never read/copy `.env` into the new repo source or commit it. SR lines + keys come via injected providers/env at runtime, never hardcoded. (`reference_main_crypto2/.env` is gitignored — do not surface it.) |
| **G6** | **Faithful-first.** The monolith IS the spec. When behavior is unclear, replicate it verbatim (branch ordering, rounding, upsert order) — do NOT "improve" or "fix" it. File a `DECISIONS.md` entry for any deviation. |
| **G7** | **Phase discipline.** Follow `PLAN-REFACTOR.md` phases P0→P11 in order. Each phase has an exit gate; do not advance until the gate is green. Append a phase report to `docs/deployment/phase-reports/`. |
| **G8** | **TDD + test ladder.** Tests-first for each module; unit → integration → parity → static smoke. ≥80% domain coverage. Never weaken a parity test to pass. |

## Single Exclusion (System B — DO NOT PORT)

There is **no `aqsingle.py`** in this engine; the single-story logic is **inline** in
`modules/cycles/__init__.py`:
- **PRIMARY:** `3468–4106` — the `orders_copy` AQ-pass loop (`TPAction` filter → `for o in orders_copy:` …
  ending at `DataDetailTable(...,"AQlogic")`). **Exclude the entire span.**
- **Helpers (only reached from the AQ pass):** `143–265` (VA2Check, FrA, Fpfa, SingleStory, PrePostRange,
  ResetAQGlobalPre/Post, ePQfpFAPink, SSRoute).
- **`DataDetailTable` `elif Flag=="AQlogic":` branch** `1900–1926` — keep only the `'tracker'` branch (`1830–1899`).
- **`misc/C4Buy.py:423–461`** `AQfn_eth`/`AQfn_btc` — called only at `3522` inside the AQ pass.
- Module-level AQ state (`AQglobal`, `XXAQP*`, `FrA`, `SvA`) kept on `EngineState` only as **inert** fields
  (never mutated) to preserve the global-declaration shape.

**STAY IN SCOPE (do not confuse):** `MRCEnd` (`1928–1962`) is DUAL-USE — System-A entry sites `3347/3364/3370`
are load-bearing for the MR column; only its AQ-pass calls (`4043/4096`) are dropped. The `'tracker'`
`DataDetailTable` call `3433` and the `Transferdata` feed `4163–4304` are System A.

**Parity consequence:** AQlogic rows in the golden CSVs (crossnum empty AND AQnum/AQGTAtype set) are
DROPPED before scoring. Only tracker rows are the System-A parity target.

## Dead code — NEVER port

`old_core1.py` (2288) + `old_core2.py` (2116) — zero imports. `percent/`, `twin1/`, `twin2/` — imported but
all call sites commented (dormant). `cycles/variables.py` (top-level) — overwritten by a GCS blob (dead);
the LIVE one is `misc/variables.py`. `news.py` active logic (HTTP, dead bug) — port only a no-op
`NewsCalendar`. `secondary_indicators.py` — not imported by the hot path (optional legacy only).
`GlobalManagerCross` — instantiated, never used. **The spec is `modules/cycles/__init__.py` ONLY** — do not
mistake `old_core1/2` for the live engine.

## Non-obvious facts (cost-to-learn — see LESSONS-LEARNED.md)

- `macd`/`signal` in `base_indicator.py` are **FUNCTIONS**, not stored values. EMA cold-start: only
  `intial_sma`(sic)/`latest_ema12`/`latest_ema26` are state; the flip is one-way and **branch-order-sensitive**.
- **`mc_id` is `uuid4()`** (14 active sites) → non-deterministic (F-010). ALWAYS excluded from parity scoring.
- **Poly (peth/pbtc) must be fed DESCENDING** — the pipeline reverses to ascending via `[::-1]`. tz: amarkets
  `t=unix_s*1000-3h`, fx `+0`, poly ms direct.
- `tracker` must be a `Tracker()` instance (not a list). `types.initialize` == `SRM.setlines` (sees FULL candle
  list). **CROSS sequence is the parity keystone** — one miss cascades into `crossnum` + every row.
- Two distinct `MagRouteGlobal` dicts (cycles-level vs GlobalCore) — keep DISTINCT until every site is traced.
- `idn` starts at 0 per pair (legacy relies on one-process-per-pair). `EngineState.fresh()` makes resets explicit.

## Session Protocol

1. Read this file + `ARCHITECTURE.md` + `PLAN-REFACTOR.md` (current phase) + `LESSONS-LEARNED.md` + `TROUBLESHOOTING.md`.
2. Work the current phase only; tests-first; keep the parity gate green.
3. Update `PROGRESS.md` (phase entry) + file `DECISIONS.md`/`LESSONS-LEARNED.md`/`TROUBLESHOOTING.md` entries as warranted.
4. Append a phase report when a phase completes.
5. **Do NOT commit or push.** Leave changes staged/unstaged; tell the user what to commit.
