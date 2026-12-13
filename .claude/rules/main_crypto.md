# Repo Rules — main_crypto (System A, PRIMARY REFACTOR)

> Shared knowledge base (hub canonical, mirrored). Written for the old Mac workspace: `main_crypto/`, `refactor_crypto/`, `reference_*` and `docs/ECC/...`, `docs/main_crypto/...` refer to that layout (today: `docs/workspace/ECC/...`, `docs/workspace/main_crypto/...`; the legacy repos are not part of the six OASUS repos). The current System A repo is `new_main_crypto` (see `hloc-domain.md` there and `docs/workspace/WORKSPACE-MAP.md`).

> Knowledge base for `main_crypto/`. Read this before touching anything in that repo.
> Planning: `docs/ECC/planning/main_crypto.md` · Docs mirror: `docs/main_crypto/`

## Role

- **Primary refactor repo.** Clean-architecture rewrite of the legacy cycle engine
  (System A: HLOC → MACD/signal → cross → C1–C6 cycles → tracker rows).
- **Parity target: 100% match** (5 columns: time, crossnum, mr, tppdlnum, tppdltime)
  against `reference_main_crypto/` — run both on the same cold-start npy input.
- **NEW TRACK (`new_main_crypto/`, vs `reference_main_crypto2`):** the authoritative System-A parity gate is the
  **CORE-9 columns** (`score_parity.py --core`): `time, crossnum, MR, EntryType, ExitType, action, route,
  TpPdLnum, TpPdLtime` — scored on the System-A tracker rows (AQlogic dropped), `MC_id` uuid excluded. System-B
  AQ columns (`AQnum`,`AQGTAtype`) + price/cross cols (`cross,open,close,formula`) are NOT part of the core gate.
  **STATUS (2026-06-27): CORE-9 = 100% on all 6 pairs** (and full SCORE_COLS + full-CSV byte-diff also 100%/6
  after the P12 A+B assembler ported the System-B AQ pass — F-060 resolved). Plan/rules live under
  `docs/main_crypto/new_main_crypto/` (CLAUDE.md G4, PLAN-REFACTOR.md §2, DECISIONS D-009/D-011/D-012).
- **DO NOT compare main_crypto output against `reference_static_data_aqsingle/*.csv`.**
  Production CSVs have warm EMA state; cold-start comparison is meaningless (F-001).
  The only valid comparison is `main_crypto` vs `reference_main_crypto` on the same npy.
- Spec = `reference_main_crypto/` (READ-ONLY legacy). Legacy code IS the spec (R5).

### PARITY SCOPE — EXCLUDE the AQ-pass block (System B / aqsingle.py is DEFERRED) — user, 2026-06-18

The System-A refactor target is `reference_main_crypto/modules/cycles/__init__.py` **EXCLUDING the
aqsingle-connected AQ-pass block, lines 3847–3874**:
- `3847-3848` `PrePostRange(i)` + `SingletonAQtimeConfig` (AQ Pre/Post time ranges)
- `3851` `misc.aqsingle.AQlogic(...)` — the **System B** pass (→ `resultAQ`, `flgAQSS`)
- `3865` `DataDetailTable_new(... "AQlogicAC" ...)` — AQ close/companion rows (gated `flgAQSS`)
- `3874` `DataDetailTable_new(... "AQlogicAO" ...)` — AQ open rows (gated `resultAQ['MainSS']['OA']`)

**ALL `aqsingle.py` / System B logic is done LATER and must NOT be ported into `main_crypto`** — incl.
`MRCEnd_data` (the AQ-position close counter / MCMR), the close-MR combine, and the **aqsingletype**
column. `MRCEnd_data` lives in System B (`main_aqsingle/aq/processors/aq_formula.py:176-221`) and as of
S120/B33 is **WIRED + exposed** as `MCMR` in `AQSingleEngine.snapshot()` (LEVER-1 RESOLVED — the close-MR
now has a clean System-B source; see `.claude/rules/main_aqsingle.md`).
- **Consequence (out of System-A scope):** the close-row `mr` AQ-MCMR combine (**F-020**) and the
  history-half of the companion TpPdLnum (**F-026**; faithful rule = route-first→history→None,
  `datacollect.py:622-629`). System A emits route-MP close MR + route-first companion TpPdL; matching
  the monolith's AQ-fused close columns is System B's job (F-001-analogous: don't measure across the
  A/B boundary). Line `3858` (the `"tracker"` `DataDetailTable_new`) STAYS in scope — only its
  AQ-derived inputs (`data_single`/`history` MCMR) are deferred.
- **Parity harness:** drop reference rows emitted by the `AQlogicAC`/`AQlogicAO` flags + the AQ-MCMR
  close-combine before scoring main_crypto vs reference (the "true" System-A parity).

## Key Paths

| Path | What |
|------|------|
| `main_crypto/cycles/processors/tracker_processor.py` | Tracker emission (3,392 LOC) — parity hotspot |
| `main_crypto/tests/test_parallel_parity.py` | Parity suite vs reference |
| `main_crypto/tests/harness/` | main_crypto_runner harness |
| `pipeline_runs/may_2025_A_to_B/run_a_to_b_may2025.py` | May 2025 full pipeline runner |
| `reference_main_crypto/modules/cycles/__init__.py` | THE MONOLITH spec (4,247 lines) — NEVER modify |

## Non-Obvious Facts (cost sessions to learn — do not re-learn)

- `macd`/`signal` in `base_indicator.py` are FUNCTIONS, not state. Only reset
  `intial_sma=True`, `latest_ema12=None`, `latest_ema26=None`.
- `types.initialize` IS `SRM.setlines` (module-level alias); mutates candles in-place.
- `reference_static_data_aqsingle/*.csv` are production exports with warm EMA — do NOT
  use them to measure main_crypto parity (F-001). Only compare main_crypto vs reference_main_crypto.
- First `Transferdata_tablereal` row appears ~candle 322; process 400+ candles minimum.
- Non-poly pairs store OHLC as raw MT5 tuples (convert to dicts); poly pairs are dicts.
- Time (D-28, 2026-12-13): every stored and shown time is ET (America/New_York, IANA rules). Broker clocks:
  amarkets MT5 labels = Europe/Athens wall clock (EU DST rules), fx = UTC, poly = UTC epoch; convert only through
  `new_main_crypto/domain/clock/` (never a fixed offset; the legacy live constants amarkets `-7200000`, fx `+3600000`
  are history). See INC-001 before touching any tz code.

## Session Requirements

1. Read `docs/ECC/planning/main_crypto.md` + `docs/ECC/LESSONS-LEARNED.md` (latest entries).
2. Run the standing tests (see `.claude/rules/testing.md`) before AND after changes.
3. Any parity number you report MUST state dataset + row count + harness command (L-157).
   Comparison target = reference_main_crypto (NOT production CSVs).
4. Update `docs/main_crypto/PARITY-RESULTS.md` when parity changes (main_crypto vs reference_main_crypto only).
