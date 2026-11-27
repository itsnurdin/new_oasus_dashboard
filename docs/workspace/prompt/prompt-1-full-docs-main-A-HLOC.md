# MASTER PROMPT: Full Documentation — System A (HLOC Main Trading System)

> HISTORICAL / SUPERSEDED (2026-11-12): written for the old Mac oasus_dev layout; current entry points: docs/workspace/START-HERE.md and prompt/NEXT-SESSION-MASTER-PROMPT.md

> **Purpose:** Run this prompt in a fresh Claude Code session to generate the complete documentation suite for the System A HLOC refactor.
> **Output directory:** `/Users/nurdin/Documents/SERVER_OASUS/oasus_dev/docs/main_A_HLOC/`
> **Estimated time:** 1–2 sessions
> **Prerequisite:** System A parity is at 100% for aeth/fxeth/peth/pbtc, 99.2% abtc, 98.1% fxbtc (247/247 tests pass)

---

## CONTEXT (Read Before Starting)

You are documenting the **System A HLOC Main Trading System** — a completed refactoring of a 4,247-line Python monolith (`main_crypto/modules/cycles/__init__.py`) into clean, modular architecture in `refactor_crypto/`. This system processes HLOC (High-Low-Open-Close) data for 6 currency pairs in parallel and emits trading rows (`Transferdata_tablereal`).

**Three components of OASUS:**
- `main_crypto/` — Legacy production system (SOURCE OF TRUTH, read-only)
- `refactor_crypto/` — Clean architecture rewrite (System A = HLOC Main, COMPLETE)
- `aq_flink_system/` — Next-gen Flink system (out of scope for this doc)

**System A scope:** Everything up to and including `Transferdata_tablereal` row emission. AQ Single Story (System B) and AQ Set Story (System C) are out of scope.

---

## SESSION START PROTOCOL

Before writing any documentation, read ALL of the following files in order:

```
MANDATORY READS (execute Read tool on each):
1.  CLAUDE.md (root)
2.  docs/ECC/PROGRESS.md (last 200 lines — current state)
3.  docs/ECC/LESSONS-LEARNED.md (full)
4.  docs/ECC/ARCHITECTURE.md
5.  docs/deployment/REFACTOR-MAIN-LOGIC-PLAN.md (full — this is the gold standard spec)
6.  docs/ECC/TROUBLESHOOTING.md
7.  main_crypto/modules/cycles/__init__.py (first 300 lines + grep for all def/class)
8.  refactor_crypto/core/engine/cycle_engine.py (full)
9.  refactor_crypto/cycles/processors/tracker_processor.py (first 150 lines + grep key functions)
10. refactor_crypto/cycles/processors/status_processor.py (first 100 lines)
11. refactor_crypto/cycles/strategies/misc_strategies.py (full)
12. refactor_crypto/cycles/strategies/capacity_strategies.py (full)
13. refactor_crypto/cycles/strategies/magnetic_strategies.py (full)
14. refactor_crypto/cycles/state/global_state.py (full)
15. refactor_crypto/cycles/state/cycle_state.py (full)
16. refactor_crypto/indicators/base_indicator.py (full)
17. refactor_crypto/indicators/cross.py (full)
18. refactor_crypto/trading/tracking/tracker_manager.py (full)
19. refactor_crypto/types_setup/managers/sr_manager.py (full)
20. refactor_crypto/core/engine/processing_context.py (full)
21. refactor_crypto/tests/harness/refactor_runner.py (full)
22. refactor_crypto/tests/harness/diff_engine.py (full)
23. refactor_crypto/cycles/strategies/route_engine.py (full)
24. refactor_crypto/cycles/processors/row_builder.py (full)
25. All phase reports in docs/deployment/phase-reports/ (grep summaries)
```

---

## DOCUMENTATION DELIVERABLES

Create ALL of the following files in `/Users/nurdin/Documents/SERVER_OASUS/oasus_dev/docs/main_A_HLOC/`. Every file must be production-grade, comprehensive, and accurate to the actual code.

---

### DOC-01: `00-INDEX.md` — Master Index

A navigable index of all documentation files in this directory.

Contents:
- One-paragraph executive summary of System A
- Table linking to every doc file with a one-line description
- Current parity status (6-pair table: aeth 100%, fxeth 100%, peth 100%, pbtc 100%, abtc 99.2%, fxbtc 98.1%)
- Test suite status (247/247 passing)
- Quick-start: "How to run System A in 3 commands"

---

### DOC-02: `01-architecture-overview.md` — System Architecture

Full architecture documentation with:

**Sections:**
1. **System Purpose** — What System A does, what it produces, why it exists
2. **Repo Relationships** — main_crypto → refactor_crypto → aq_flink_system evolution chain
3. **Clean Architecture Layers** — with Mermaid diagram:
   ```
   Application Layer → Domain Layer → Infrastructure Layer → Data Layer
   ```
4. **Package Structure** — Complete annotated directory tree of `refactor_crypto/` (live files only, exclude archive/)
5. **Key Design Decisions** — Why each architectural choice was made:
   - ProcessingContext as state container (vs module globals)
   - Singleton TrackerManager (why kept, not eliminated)
   - GlobalState singleton (pre-population requirement)
   - Static data via `.npy` files (vs WebSocket for testing)
   - Harness runner design (isolation per pair)
6. **Component Dependency Graph** — Mermaid diagram showing which modules depend on which
7. **State Management Strategy** — How module-level globals from main_crypto were eliminated or managed
8. **Known Architectural Limitations** — tracker_processor.py (3,392 lines), status_processor.py (1,959 lines) — planned Phase 16 refactoring
9. **Gold Standard Compliance Status** — Which standards are met/violated with evidence

---

### DOC-03: `02-data-flow.md` — Complete Data Flow

End-to-end data flow documentation:

**Sections:**
1. **Input Data Sources** — Two `.npy` files per pair:
   - `datastatic/output_ohlc_{pair}_march.npy` — OHLC candles
   - `datastatic/bidask_{pair}_march.npy` — Bid/ask ticks
   - Exact numpy array schemas (field names, dtypes, shapes)
   - Difference between MT5 format pairs (aeth/abtc/fxeth/fxbtc) vs Polygon pairs (peth/pbtc)

2. **Data Transformation Pipeline** — Mermaid flowchart showing:
   ```
   .npy files → convert_mt5_tuples() → combineData() → SR init → writeRequiredProperties() → xlabel_set() → per-candle loop
   ```

3. **OHLC Candle Schema** — Complete dict schema with all fields after each transformation stage:
   - Raw: `{t, o, h, l, c, v, n, vw}`
   - After combine: `+ bid, ask`
   - After SR: `+ SR fields (nextR, nextS, mainSR, breach_status, etc.)`
   - After indicators: `+ macd, signal, xlabel, under_signal, over_signal, PDH, PDL, MDH, MDL`

4. **Transferdata_tablereal Row Schema** — Complete field-by-field documentation:
   - Every field name, type, source function, which phase implemented it, example values
   - Which fields are None/empty in current implementation vs what main_crypto produces

5. **Bid/Ask Merge** — How timestamp alignment works (pandas merge in main_crypto, pure-Python in refactor_crypto), why last tick is used for HCLatest

6. **SR Level Data Flow** — How SR levels flow from hardcoded arrays → SRManager → per-candle breach() → row output

7. **Cross-Pair Isolation** — How the harness ensures each pair gets a clean state (subprocess isolation, reset functions)

---

### DOC-04: `03-process-flow.md` — Complete Process Flow

Detailed per-candle processing flow:

**Sections:**
1. **Three Entry Points** — `runMain()`, `perMinute()`, `process()` — what each does and when called

2. **Per-Candle Sequence Diagram** — Mermaid sequence diagram:
   ```
   Runner → CycleEngine → StatusProcessor → TrackerProcessor → RowBuilder → Output
   ```

3. **CycleEngine.process() Detailed Flow** — Step-by-step what happens for every candle:
   - Index validation (skip if < 36)
   - Cross detection via `cross_pure()`
   - Status processor dispatch
   - Tracker processor dispatch
   - Row collection logic (tracker rows vs cross-event fallback)

4. **Status Machine Flow** — Full C1-C6 state transition diagram (Mermaid stateDiagram):
   - All states: 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12 and what each means
   - All transition conditions
   - Which transitions go to tandem states

5. **TrackerProcessor Flow** — The per-candle track lifecycle loop:
   - Snapshot active tracks
   - addCross globally
   - Dispatch to handlers (is_cap_buy, is_magroute_main, is_magroute, is_stp_f03, is_rr_f02)
   - Accumulate tracks_to_insert, tracks_to_remove
   - Batch removal then batch insertion (key=lambda sort fix — why needed)
   - Return emitted rows

6. **Row Emission Decision Tree** — Mermaid flowchart of when rows get emitted:
   - Tracker-driven path (tracker_rows populated)
   - Cross-event fallback path (tracker_rows empty)
   - Never-emit conditions

7. **Track Lifecycle** — Mermaid diagram of a Track's lifecycle:
   - Creation (insert_track, double_track)
   - Active state transitions
   - Completion (isDone, remove)
   - Key track types: MISC_CAP_BUY, MISC_MAGROUTE, MISC_MAGROUTE_MAIN, MISC_C4_CAP, MISC_STP_F03

---

### DOC-05: `04-business-logic.md` — Business Logic Reference

Deep-dive into every business rule:

**Sections:**
1. **Domain Vocabulary** — Complete glossary:
   - HLOC, OHLC, MACD, Signal, EMA12/26, PDH/PDL, MDH/MDL
   - SR (Support/Resistance), MainSR, NextR, NextS, breach
   - Cross, 1stC/2ndC, sC/nC, ±1stC/±2ndC encoding
   - Sling, Twin, F02, F03 patterns
   - Magnetic Route, Capacity Route, MR field, MP counter
   - Track, Tracker, isDone, DoubleTrack, PrepCap
   - MCEND, MR=1/2/3/END/MCEND values
   - Xpip, VA0/VA1/VA2 (out of scope for System A but referenced)

2. **MACD/Signal Calculation** — Exact formulas:
   - EMA12 = EMA(close, 12, previous_ema12)
   - EMA26 = EMA(close, 26, previous_ema26)
   - MACD = EMA12 - EMA26
   - Signal = EMA(MACD, 9, previous_signal)
   - Warmup: MACD valid at candle ~26, Signal valid at candle ~35

3. **Cross Detection Logic** — Exact rules from main_crypto:
   - What constitutes a cross (bid/ask vs macd/signal thresholds)
   - `+1stC`, `-1stC`, `+2ndC`, `-2ndC` encoding
   - `sC` (same-direction cross) vs `nC` (next-direction cross)
   - How cross_pure() differs from stateful cross()
   - Cross state reset logic between pairs

4. **SR Level System** — Complete business rules:
   - ETH pairs: 96 levels, $1495–$5012
   - BTC pairs: 30 levels, $40k–$83.5k, $1500 spacing
   - `setlines()` behavior (last-match, no break)
   - `breach()` constants (MAIN_SR_BREACHED=0x01, MAIN_SR_BREACHED__NEXTS=0x02)
   - o_* fields populated only after `_updateLines()`

5. **C1-C6 State Machine Rules** — For every state transition, exact conditions:
   - What triggers C1→C2, C2→C3, C3→C4, C4→C5, C5→C6
   - Tandem transitions (C4→C2, C5→C2, C6→C2)
   - Status codes 0-12 and their meaning
   - GlobalState fields that must be set/reset at each transition

6. **Pattern Detection Rules**:
   - **Sling**: qualify(), qualify_c6(), qualify_c2(), sling_type() — exact conditions
   - **Twin**: twin1_qualify(), twin2_qualify() — exact conditions
   - **F02**: formation pattern 2 — conditions (from f02_f03_validator.py)
   - **F03**: formation pattern 3 — conditions including chained MISC_STP_F03

7. **Route Logic Rules**:
   - **Magnetic Route**: n1stC branch exact port. MR field = MP+1 up to MP=2, then 3="MCEND"
   - **Capacity Route**: new_capC52mag() exact port from C4Buy.py lines 522-564
   - **MISC_MAGROUTE lifecycle**: _for=TP_ON_NEXT_2ND_CROSS, sc=1, fires isDone at first sC
   - **MISC_MAGROUTE_MAIN lifecycle**: sc=5, at 5xn1stC creates new MISC_MAGROUTE + MISC_C4_CAP

8. **Row Construction Rules** — RowBuilder internals:
   - HCLatest encoding rules
   - tableinfo() MR field computation
   - tableinfoHC() cross field encoding
   - When each row builder is used (tracker-driven vs fallback)

---

### DOC-06: `05-components.md` — Component Reference

One section per major component:

**Format for each component:**
```
## ComponentName
**File:** path/to/file.py (N lines)
**Purpose:** One sentence
**Imports from:** list of dependencies
**Imported by:** list of consumers
**Key classes/functions:** table with name, signature, purpose
**State it owns:** what state lives in this component
**Known issues/limitations:** any deferred work
```

**Components to document:**
1. `CycleEngine` (core/engine/cycle_engine.py)
2. `ProcessingContext` (core/engine/processing_context.py)
3. `StatusProcessor` (cycles/processors/status_processor.py)
4. `TrackerProcessor` (cycles/processors/tracker_processor.py)
5. `CrossProcessor` (cycles/processors/cross_processor.py)
6. `HardcodeProcessor` (cycles/processors/hardcode_processor.py)
7. `TandemProcessor` (cycles/processors/tandem_processor.py)
8. `RowBuilder` (cycles/processors/row_builder.py)
9. `RouteEngine` (cycles/strategies/route_engine.py)
10. `MiscStrategy` (cycles/strategies/misc_strategies.py)
11. `CapacityStrategy` (cycles/strategies/capacity_strategies.py)
12. `MagneticStrategy` (cycles/strategies/magnetic_strategies.py)
13. `C3Strategy/C4Strategy/C5Strategy` (cycles/strategies/)
14. `SlingValidator` (cycles/validators/sling_validator.py)
15. `TwinValidator` (cycles/validators/twin_validator.py)
16. `F02F03Validator` (cycles/validators/f02_f03_validator.py)
17. `GlobalState` (cycles/state/global_state.py)
18. `CycleState` (cycles/state/cycle_state.py)
19. `BaseIndicator / writeRequiredProperties` (indicators/base_indicator.py)
20. `cross() / cross_pure()` (indicators/cross.py)
21. `SRManager` (types_setup/managers/sr_manager.py)
22. `TrackerManager` (trading/tracking/tracker_manager.py)
23. `AQSingleState` (aq/state/aq_single_state.py)

---

### DOC-07: `06-parity-testing.md` — Parity Testing System

Complete documentation of the test infrastructure:

**Sections:**
1. **Harness Architecture** — How the two runners + diff engine work together
2. **RefactorRunner Flow** — Step-by-step what `refactor_runner.py` does per candle
3. **MainCryptoRunner Flow** — How it captures `Transferdata_tablereal` rows
4. **DiffEngine Scoring** — How parity % is calculated, what "matched" means per field
5. **Test Classes** — All 17 test classes in `test_parallel_parity.py` with method counts
6. **Running Tests** — All commands:
   ```bash
   pytest refactor_crypto/tests/test_parallel_parity.py -v              # full suite
   pytest refactor_crypto/tests/test_parallel_parity.py -v -k aeth      # one pair
   python refactor_crypto/tests/harness/diff_engine.py aeth             # parity score
   python refactor_crypto/tests/harness/refactor_runner.py aeth --rows 3 # quick run
   ```
7. **Current Parity Results** — Detailed table with per-pair scores and known gaps
8. **Adding New Parity Tests** — How to extend the test suite
9. **JSON Snapshot Files** — What `tests/harness/results/*.json` contains and how to use it
10. **GlobalState Contamination Warning** — Why pairs MUST be isolated (subprocess isolation requirement discovered Session 24)

---

### DOC-08: `07-troubleshooting.md` — Troubleshooting Guide

All known errors and their exact fixes:

**Format for each entry:**
```
## ERR-NNN: Short title
**Symptom:** What you see
**Root cause:** Why it happens
**Exact fix:** Code change
**Where documented:** LESSONS-LEARNED.md L-NNN
```

Source all errors from:
- `docs/ECC/TROUBLESHOOTING.md` (existing errors)
- `docs/ECC/LESSONS-LEARNED.md` (all lessons with code implications)
- Phase reports (all bugs tables)

**Must include at minimum:**
- sorted() TypeError when two Track insertions share same insert_idx (Session 26 / L-066)
- GlobalState contamination in multi-pair runs (Session 24)
- Silent exception pattern in TrackerProcessor (runner's try/except catches ALL exceptions)
- WORKSPACE_ROOT parents[4] vs parents[3] bug (Session 3)
- CycleEngine three class definitions — which one is active (line 19)
- TrackerManager iterator bug (Sessions 22)
- None-comparison TypeError in _run_stp_f03 (Session 24 / 4 bugs)
- `sorted(tracks_to_insert, key=lambda x: x[0], reverse=True)` fix
- MP-doublehit timing bug (Session 25)
- MR "END" vs "MCEND" translation (dataTransferDetail mechanism)

---

### DOC-09: `08-integration-connectivity.md` — Integration & Connectivity

**Sections:**
1. **Data Sources (Static Mode)** — `.npy` files, exact paths, how to add new data
2. **Data Sources (Production Mode)** — WebSocket feeds (not yet implemented in refactor_crypto)
3. **Database Integration** — PostgreSQL output (static_runner.py, DB migrations)
4. **How System A Connects to System B** — `Transferdata_tablereal` → AQSingleData flow
5. **How System B/C Use System A Output** — Field dependencies from AQ Single perspective
6. **Runner Modes**:
   - Parity harness (static .npy, subprocess-isolated)
   - Static runner (all 6 pairs, no parity comparison)
   - Production runner (WebSocket + DB — deferred)
7. **Config Files** — All YAML configs in `refactor_crypto/config/` and what they control
8. **Environment Setup** — Required Python packages, numpy version constraints, env setup
9. **Docker Setup** — `docker/` directory, DB migrations, how to start DB for e2e testing

---

### DOC-10: `09-mermaid-diagrams.md` — All Diagrams

A single file containing all Mermaid diagrams from all other docs, collected in one place for easy reference and rendering. Include:

1. **System Overview** (flowchart TD) — All three repos and their relationships
2. **Clean Architecture Layers** (block diagram) — 4 layers
3. **Data Flow Pipeline** (flowchart LR) — Raw data → Transferdata_tablereal
4. **Per-Candle Processing Sequence** (sequenceDiagram) — Full sequence
5. **C1-C6 State Machine** (stateDiagram-v2) — All states + transitions
6. **Track Lifecycle** (stateDiagram-v2) — Track creation → active → done
7. **TrackerProcessor Loop** (flowchart TD) — The main track dispatch loop
8. **Row Emission Decision** (flowchart TD) — When rows are emitted vs skipped
9. **Component Dependency Graph** (graph LR) — Module imports
10. **Parity Harness Architecture** (flowchart LR) — Two runners + diff engine
11. **Pair Isolation Model** (flowchart TD) — How GlobalState contamination is prevented
12. **SR Level Assignment** (flowchart TD) — How setlines() and breach() work

---

### DOC-11: `10-known-gaps-deferred.md` — Known Gaps & Deferred Work

Complete honest accounting of what is NOT done:

**Sections:**
1. **Parity Gaps Table** — All fields that don't match main_crypto, with root cause and impact
2. **abtc 99.2% Gap** — MC_id UUID suffix format, why it differs, fix approach
3. **fxbtc 98.1% Gap** — Post-MCEND MR=2 vs MR=1, root cause, fix approach
4. **Deferred Phase Items** — Everything from REFACTOR-MAIN-LOGIC-PLAN.md marked as deferred
5. **Global State Violations** — cross.py _last_cross, print() statements, file size limits
6. **AQ Single Story** — Why it's deferred, what it needs, where the spec is
7. **AQ Set Story** — Why it's deferred
8. **Production Hardening** — WebSocket, structured logging, metrics, health checks
9. **Unit Test Coverage** — What exists vs what's planned (current: integration tests only)
10. **Phase 16 Refactoring** — tracker_processor.py and status_processor.py splitting plan

---

### DOC-12: `11-session-history.md` — Session History Digest

Digest of all 26 sessions — what changed, what was learned, what was fixed.

Pull from `docs/ECC/PROGRESS.md` and all phase reports. Format as:

```
## Phase N (Sessions X–Y): Phase Title
**Parity before:** X% → **After:** Y%
**Key changes:** bulleted list
**Key discoveries:** bulleted list
**Phase report:** link to docs/deployment/phase-reports/
```

---

## OUTPUT REQUIREMENTS

- All files must be valid Markdown
- All Mermaid diagrams must be valid Mermaid syntax (test mentally before writing)
- All file paths cited must be real paths (verify with Glob/Read tools)
- All function names, line numbers, parity scores must match actual current code
- Write in active voice, present tense (the system "does" X, not "will do" or "did" X)
- Every doc must stand alone — assume the reader hasn't read other docs

## SESSION END PROTOCOL

After creating all docs:
1. Update `docs/ECC/PROGRESS.md` with a session entry noting docs created
2. Update `docs/main_A_HLOC/00-INDEX.md` to confirm all docs are complete
3. Do NOT modify any source code files — this is documentation only

---

*Prompt version: 1.0 — Created 2026-04-19*
