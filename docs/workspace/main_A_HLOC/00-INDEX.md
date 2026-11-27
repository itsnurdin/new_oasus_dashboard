# System A — HLOC Main Trading System — Documentation Index

> **Status:** COMPLETE (as of 2026-04-19, Session 26)
> **Parity:** 4/6 pairs at 100%, 2 pairs at ≥98%
> **Tests:** 247/247 passing
> **Location:** `refactor_crypto/` (HLOC refactor of `main_crypto/modules/cycles/__init__.py`)

---

## Executive Summary

System A is the clean-architecture refactoring of the OASUS HLOC Main Trading System. It ingests High-Low-Open-Close candle data for 6 currency pairs in parallel, runs a C1–C6 cycle state machine with cross detection, pattern matching (sling/twin/F02/F03), and routing (magnetic/capacity), then emits `Transferdata_tablereal` rows. These rows flow to System B (AQ Single Story) and System C (AQ Set Story), both of which are downstream (out of scope for this docset). System A replaces a 4,247-line Python monolith with modular, testable, type-annotated packages while preserving exact behavioral equivalence — enforced by a parallel-run harness that compares outputs field-by-field against `main_crypto`.

---

## Documentation Map

| # | Document | Purpose |
|---|---------|---------|
| 00 | [00-INDEX.md](00-INDEX.md) | This file — navigate all System A docs |
| 01 | [01-architecture-overview.md](01-architecture-overview.md) | Clean architecture layers, package structure, design decisions |
| 02 | [02-data-flow.md](02-data-flow.md) | `.npy` files → indicators → SR → `Transferdata_tablereal` row schema |
| 03 | [03-process-flow.md](03-process-flow.md) | Per-candle sequence: CycleEngine → StatusProcessor → TrackerProcessor → RowBuilder |
| 04 | [04-business-logic.md](04-business-logic.md) | Domain vocabulary, MACD formulas, C1–C6 rules, patterns, routes, row builders |
| 05 | [05-components.md](05-components.md) | Detailed reference for all 23 live components with signatures and dependencies |
| 06 | [06-parity-testing.md](06-parity-testing.md) | Harness architecture, diff engine scoring, 17 test classes, how to run tests |
| 07 | [07-troubleshooting.md](07-troubleshooting.md) | All known errors with exact fixes (E-001 through E-035, L-001 through L-066) |
| 08 | [08-integration-connectivity.md](08-integration-connectivity.md) | Data sources, DB integration, runner modes, config, Docker setup |
| 09 | [09-mermaid-diagrams.md](09-mermaid-diagrams.md) | All 12 diagrams collected: architecture, data flow, state machines, dependencies |
| 10 | [10-known-gaps-deferred.md](10-known-gaps-deferred.md) | Honest gap accounting — what's NOT done and why |
| 11 | [11-session-history.md](11-session-history.md) | Digest of all 26 development sessions with parity deltas |

---

## Current Parity Status (Session 26 — True Isolated Baseline)

| Pair | Platform | Currency | Parity | Status | Known Gap |
|------|----------|----------|--------|--------|-----------|
| aeth  | amarkets | ETH-USD | **100.0%** | ✅ COMPLETE | None |
| fxeth | fx       | ETH-USD | **100.0%** | ✅ COMPLETE | None |
| peth  | poly     | ETH-USD | **100.0%** | ✅ COMPLETE | None |
| pbtc  | poly     | BTC-USD | **100.0%** | ✅ COMPLETE | None |
| abtc  | amarkets | BTC-USD | **99.2%**  | ✅ NEAR-COMPLETE | MC_id UUID suffix format (1 row) |
| fxbtc | fx       | BTC-USD | **98.1%**  | ✅ FUNCTIONAL | Post-MCEND MR=2 vs MR=1 (2 rows) |

**Test suite:** `pytest refactor_crypto/tests/test_parallel_parity.py -v` → **247 passed, 0 failed** (2026-04-19)

---

## Quick Start — Run System A in 3 Commands

```bash
# 1. Run parity harness for one pair (captures 3 rows, produces JSON snapshot)
python refactor_crypto/tests/harness/refactor_runner.py aeth --rows 3

# 2. Measure parity score vs main_crypto
python refactor_crypto/tests/harness/diff_engine.py aeth

# 3. Run full test suite (all 6 pairs, 247 tests)
pytest refactor_crypto/tests/test_parallel_parity.py -v
```

**Note on pair isolation:** Each pair MUST run in its own Python process. Never run multiple pairs in one process — `GlobalState` is a singleton that contaminates results (see [07-troubleshooting.md](07-troubleshooting.md) E-032).

---

## System A Boundaries

**In scope:**
- Data ingestion from `.npy` static files (OHLC + bidask)
- MACD, Signal, EMA12/EMA26 indicator calculation
- Secondary indicators (PDH, PDL, MDH, MDL)
- SR level management (96 ETH levels, 30 BTC levels)
- Cross detection (stateless `cross_pure()` + stateful `cross()`)
- C1–C6 cycle state machine + tandem transitions
- Pattern detection (sling, twin, F02, F03)
- Route engines (magnetic, capacity)
- Track lifecycle (insert_track, double_track, isDone)
- Row building (HCLatest, tableinfo, tableinfoHC)
- `Transferdata_tablereal` row emission
- **Initial `AQSingleData` state attached to every row** (placeholder for System B)

**Out of scope (System B/C):**
- `AQlogic()` — AQ Single Story VA counting, Xpip, AC/AO (downstream — see [prompt-2-refactor-AQ-single.md](../prompt/prompt-2-refactor-AQ-single.md))
- AQ Set Story (all 6 pairs combined)
- Multileg GTA aggregation
- Order execution, position management
- WebSocket production data feeds (static-only currently)

---

## Non-Negotiable Rules (from CLAUDE.md)

1. `main_crypto/` is **read-only** — never modified
2. Behavior must match `main_crypto` exactly — legacy is the spec
3. Claude never commits — user commits
4. All documentation lives under `docs/`
5. Composite key format `{currency}_{task}_{zone}` is canonical for `aq_flink_system` (not System A)
6. No destructive operations without explicit authorization
7. Update `docs/ECC/PROGRESS.md` every session

---

## Key Entry Points

| Purpose | File | Description |
|---------|------|-------------|
| Parity harness (refactor) | `refactor_crypto/tests/harness/refactor_runner.py` (671 lines) | Runs the System A pipeline and captures output |
| Parity harness (reference) | `refactor_crypto/tests/harness/main_crypto_runner.py` (555 lines) | Runs the legacy `main_crypto` pipeline for comparison |
| Parity scoring | `refactor_crypto/tests/harness/diff_engine.py` (380 lines) | Field-by-field comparison with tolerance |
| Cycle engine | `refactor_crypto/core/engine/cycle_engine.py` (1,152 lines) | Orchestrates per-candle processing |
| Track lifecycle | `refactor_crypto/cycles/processors/tracker_processor.py` (3,392 lines) | All track types (cap_buy, magroute, magroute_main, stp_f03) |
| Status machine | `refactor_crypto/cycles/processors/status_processor.py` (1,959 lines) | C1–C6 transitions + tandem logic |
| Row output | `refactor_crypto/cycles/processors/row_builder.py` (449 lines) | Three row builders — exact ports of main_crypto |
| Route logic | `refactor_crypto/cycles/strategies/route_engine.py` (974 lines) | Magnetic + capacity route determination |

---

## Related Documents (Outside This Docset)

- [`docs/ECC/PROGRESS.md`](../ECC/PROGRESS.md) — Append-only session history
- [`docs/ECC/LESSONS-LEARNED.md`](../ECC/LESSONS-LEARNED.md) — Non-obvious discoveries (L-001 through L-066)
- [`docs/ECC/TROUBLESHOOTING.md`](../ECC/TROUBLESHOOTING.md) — Error catalog (E-001 through E-035)
- [`docs/deployment/REFACTOR-MAIN-LOGIC-PLAN.md`](../deployment/REFACTOR-MAIN-LOGIC-PLAN.md) — Gold-standard refactoring plan
- [`docs/deployment/phase-reports/`](../deployment/phase-reports/) — All 15+ phase reports
- [`refactor_crypto/CLAUDE.md`](../../refactor_crypto/CLAUDE.md) — Per-repo developer guide
- [`main_crypto/CLAUDE.md`](../../main_crypto/CLAUDE.md) — Legacy system reference

---

*Index version: 1.0 — Created 2026-04-19 (Session 27)*
