# System A — Complete Guide (main_crypto)

> HISTORICAL / SUPERSEDED (2026-11-12): written for the old Mac oasus_dev layout; current entry points: docs/workspace/START-HERE.md and prompt/NEXT-SESSION-MASTER-PROMPT.md

**Last Updated:** 2026-06-11  
**Audience:** Developers, reviewers, and agents working on cycle/HLOC parity  
**Code SSOT:** `main_crypto/` · **Spec (read-only):** `reference_main_crypto/`

This document is the **single comprehensive reference** for System A. Granular docs remain in linked files; this guide ties them together.

---

## Table of Contents

1. [What System A Does](#1-what-system-a-does)
2. [Code vs Output Parity](#2-code-vs-output-parity)
3. [Repository Map](#3-repository-map)
4. [Architecture & OOP Design](#4-architecture--oop-design)
5. [End-to-End Data Flow](#5-end-to-end-data-flow)
6. [Per-Candle Processing Pipeline](#6-per-candle-processing-pipeline)
7. [Track Types & Lifecycle](#7-track-types--lifecycle)
8. [Variables & State Reference](#8-variables--state-reference)
9. [Cross Encoding & Row Columns](#9-cross-encoding--row-columns)
10. [Module & Script Reference](#10-module--script-reference)
11. [Integration A → B → C](#11-integration-a--b--c)
12. [Testing & Verification](#12-testing--verification)
13. [Development Workflow](#13-development-workflow)
14. [Feature Flags & Constants](#14-feature-flags--constants)
15. [Reference Monolith Mapping](#15-reference-monolith-mapping)
16. [Documentation Index](#16-documentation-index)

---

## 1. What System A Does

System A is the **HLOC / cycle engine**. It:

1. Loads OHLC candles (+ MACD/Signal indicators)
2. Detects price/MACD crosses (C1–C6 cycle state machine)
3. Manages **tracks** — stateful objects for magnetic routes, F02 RR, F03 STP/HIT, capacity buys
4. Emits **tracker rows** (`Transferdata_tablereal` format) consumed by System B

**Output row** = one trading lifecycle event at one candle time (cross, action, MR, TpPdL metadata).

---

## 2. Code vs Output Parity

| Dimension | Status |
|-----------|--------|
| Code identical to reference monolith | **No** — OOP refactor (~342 `.py` files) |
| peth cold-start output @ 300 rows | **Yes — 300/300** |
| All 6 pairs @ 300 rows | **No** — peth only at 100% |

Full analysis: [CODE-AND-OUTPUT-PARITY.md](CODE-AND-OUTPUT-PARITY.md)

---

## 3. Repository Map

```
oasus_dev/
├── main_crypto/              ← SSOT implementation (System A)
├── refactor_crypto/          ← import shim: from main_crypto.X import Y
├── reference_main_crypto/    ← READ-ONLY legacy spec (never edit)
├── main_aqsingle/            ← System B
├── main_aqset/               ← System C
├── pipeline_runs/may_2025_A_to_B/   ← cold-start integration runner
│   ├── run_a_to_b_may2025.py
│   ├── rows/{pair}_orginal_main.csv   ← reference baseline
│   └── rows/{pair}_may2025_rows.csv   ← pipeline output
└── docs/main_crypto/         ← this documentation mirror (R10)
```

### main_crypto/ top-level layout

| Directory | Purpose |
|-----------|---------|
| `core/engine/` | `CycleEngine`, `ProcessingContext` — orchestration |
| `cycles/processors/` | Status, Cross, Hardcode, Tandem, Tracker, RowBuilder |
| `cycles/processors/tracker/` | Decomposed TrackerProcessor mixins (Session 93+) |
| `cycles/state/` | `GlobalState`, `CycleStateManager`, `StatusTracker` |
| `cycles/strategies/` | Magnetic route, C3–C5, capacity logic |
| `cycles/validators/` | Sling, twin, F02/F03 validation |
| `cycles/models/` | Typed C1–C6 structures |
| `cycles/hardcode/` | HC AO/AC definitions |
| `indicators/` | Cross detection, MACD, Signal |
| `trading/tracking/` | Global `tracker` singleton, Track factory |
| `types_setup/` | Enums, SRManager, constants |
| `datastatic/` | NPY OHLC inputs |
| `tests/` | pytest + parity CLI |
| `run.py` | Production async launcher (live deployment) |

---

## 4. Architecture & OOP Design

### 4.1 Layer diagram

```
┌─────────────────────────────────────────────────────────────┐
│  Entry: run_a_to_b_may2025.py  OR  main_crypto/run.py        │
└───────────────────────────┬─────────────────────────────────┘
                            │ refactor_crypto.* → main_crypto.*
                            ▼
┌──────────────┐  ┌──────────────┐  ┌─────────────────────────┐
│ indicators/  │  │ types_setup/ │  │ core/engine/            │
│ cross, MACD  │  │ SRManager    │  │ CycleEngine             │
└──────┬───────┘  └──────┬───────┘  └───────────┬─────────────┘
       └─────────────────┴──────────────────────┘
                            ▼
┌─────────────────────────────────────────────────────────────┐
│ cycles/                                                      │
│  processors/  Status → Cross → HC → Tandem → Tracker        │
│  strategies/  MagneticRouteEngine, C4Buy port                │
│  state/       GlobalState, CycleStateManager                │
└───────────────────────────┬─────────────────────────────────┘
                            ▼
┌─────────────────────────────────────────────────────────────┐
│ trading/tracking/  tracker singleton, Track objects       │
└───────────────────────────┬─────────────────────────────────┘
                            ▼
                    row dicts → CSV → System B
```

### 4.2 CycleEngine

**File:** `main_crypto/core/engine/cycle_engine.py`

- Validates warm-up (`i >= 36`)
- Runs processor chain per candle
- Delegates magnetic row emission to `TrackerProcessor` (pipeline runs tracker **before** `process_cycle` body for track mutations)
- Legacy `_process_active_tracks` still handles some track types inside engine loop

### 4.3 TrackerProcessor (mixin composition)

**Assembly:** `main_crypto/cycles/processors/tracker/_core.py`

```python
class TrackerProcessor(
    CapHandlersMixin,       # PrepCap, RestartCap, C4 cap renew
    MagrouteBuildersMixin,  # FO2/FO3 builders, _stp_hit_c5_valid
    MagrouteMainMixin,      # MISC_MAGROUTE_MAIN 3n–6n handlers
    MagrouteMixin,          # MISC_MAGROUTE outer routes
    F02RRMixin,             # MISC_RR_F02 F02RRTrack
    F03RouteMixin,          # MISC_STP_F03 / MISC_HITFN_F03
    RowEmittersMixin,       # Site A/B/C/D/E row emission
):
```

**Design rationale:** Legacy `reference_main_crypto/modules/cycles/__init__.py` is ~4,247 lines. Session 93+ split into mixins by track type / legacy function region. Method bodies preserve legacy control flow; MRO resolves `self._run_stp_f03()` etc.

Detail: [cycles/processors/tracker/README.md](cycles/processors/tracker/README.md)

### 4.4 RowBuilder

**File:** `main_crypto/cycles/processors/row_builder.py`

Stateless classmethods porting `datacollect.py` / `tableinfo`:

| Method | Use |
|--------|-----|
| `tableinfo()` | Main tracker rows |
| `tableinfo_hc()` | Hardcode rows |
| `hc_latest()` | HC AO/AC events |
| `patch_mr_close()` | `MR1END`, `MR2END`, `MCEND` |
| `effective_mr_num()` | MR from track MP / close state |

### 4.5 GlobalState

**File:** `main_crypto/cycles/state/global_state.py`

Replaces scattered globals (`Start_Caproute`, `tandem`, `TPAction`, …) with grouped dataclass fields. One instance per pipeline subprocess.

### 4.6 Track object

**File:** `main_crypto/types_setup/enums/track_enums.py` (via shim)

```python
Track(id, cycle, _for, data)
  .fcrosses / .scrosses  # updated by addCross()
  .isDone()              # trigger condition met (_for cross count)
  .data                  # nested dict — see VARIABLES-AND-STATE.md
```

Global list: `main_crypto/trading/tracking/tracker_manager.py` → `tracker`

---

## 5. End-to-End Data Flow

```mermaid
flowchart LR
    NPY[NPY OHLC] --> LOAD[Load May 2025]
    LOAD --> IND[MACD + Signal]
    IND --> LOOP[Per-candle loop]
    SR[SR levels] --> SRM[SRManager.breach]
    LOOP --> SRM
    LOOP --> TP[TrackerProcessor]
    LOOP --> CE[CycleEngine]
    TP --> ROWS[Row dicts]
    CE --> ROWS
    ROWS --> AQ[AQSingleEngine B]
    ROWS --> CSV[may2025_rows.csv]
```

Expanded diagram: [DATA-FLOW.md](DATA-FLOW.md)

---

## 6. Per-Candle Processing Pipeline

Order in `run_a_to_b_may2025.py`:

| Step | Component | Output |
|------|-----------|--------|
| 1 | `cross_pure(last, curr)` | `cross: float \| None` |
| 2 | `SRManager.breach(c)` | SR rotation |
| 3 | `StatusProcessor` | `status`, `current_mp` |
| 4 | **`TrackerProcessor.process_active_tracks()`** | magnetic/F02/F03 rows |
| 5 | `CycleEngine.process_cycle()` | HC/tandem + engine track handlers |
| 6 | `companion_tppdl.enrich_rows()` | TpPdLtime on companion rows |
| 7 | `AQSingleEngine.process(row)` | `AQSingleData` attached |
| 8 | Append to CSV buffer | final output |

**Critical:** Step 4 before step 5. Duplicate `addCross` in `process_cycle` was removed (Session 102) to fix F02 cross poisoning.

---

## 7. Track Types & Lifecycle

### 7.1 Cycle enum constants

From `types_setup/enums/cycle_enums.py`:

| Constant | Role |
|----------|------|
| `MISC_MAGROUTE_MAIN` | Primary magnetic route MP 1→3 |
| `MISC_MAGROUTE` | Secondary RR/restart routes |
| `MISC_RR_F02` | F02 RR reset track |
| `MISC_STP_F03` | STP F03 chained track |
| `MISC_HITFN_F03` | Hit F03 track |
| `MISC_C4_CAP` / `MISC_C4_CAP_BUY` | Capacity routes |
| `MISC_MAG_TP` | Magnetic take-profit orders |

### 7.2 Typical magnetic → F02 → STP chain (peth evening example)

```
5xn2ndC to F02RMS
    → insert MISC_RR_F02 (_make_fo2_rr_data, dual-sentinel resolve)
-1stC RR-hit (n_pdl <= p_pdl)
    → HITivSTPiv,TPRMS,toF03STP → insert MISC_STP_F03
-2ndC
    → Nothing (2ndCPNum++)
-1stC STP-hit (isDone, n_pdl <= p_pdl)
    → HITvSTPiv,TPRMS → insert MISC_HITFN_F03, delete STP
```

### 7.3 F03 four-way route matrix (STP-hit)

`_compute_f03_stp_hit()` in `_magroute_builders.py`:

| c5_ok | n_pdl > p_pdl | Route |
|:-----:|:-------------:|-------|
| T | T | `HITvSTPv` |
| F | T | `HITivSTPv` |
| T | F | `HITvSTPiv` |
| F | F | `HITivSTPiv` |

**c5_ok** from `_stp_hit_c5_valid()` — ports ref `__init__.py:790-795` plus dual-sentinel extension (when finite `CBSPdL < MSPdL`, pdh_ok but n above both floors → c5_ok for STPiv branch).

---

## 8. Variables & State Reference

Full key-by-key reference: [VARIABLES-AND-STATE.md](VARIABLES-AND-STATE.md)

### Quick reference — track.data top keys

| Track type | Key sections |
|------------|--------------|
| MISC_MAGROUTE_MAIN | `PdLMag`, `PdHMag`, `MdHMag`, `TpPdL`, `Cross`, `MP` |
| MISC_RR_F02 | `RR_PdL`, `RR_PdH`, `RR_MdH`, `RR_TpPdL`, `Cross` |
| MISC_STP_F03 | `PdLHit`, `PdHHit`, `MdHHit`, `Cross.2ndCPNum` |
| MISC_HITFN_F03 | Similar to STP via `_make_fo3_hit_data` |

### Sentinel values

| Value | Meaning |
|-------|---------|
| `inf` | MSPdL not yet bound |
| `-inf` | CBSPdL not yet bound |

**Dual-sentinel resolve** (`_resolve_rr_pdl_ms_cbs`): when **both** `MSPdL=inf` AND `CBSPdL=-inf` at Mag-F02 insert → finite thresholds from `nPdL` + cap-buy sibling.

---

## 9. Cross Encoding & Row Columns

### Cross floats → display strings

| Float | crossnum | Family |
|-------|----------|--------|
| `-0.1` | `+1stC` | fC |
| `-1` | `-1stC` | fC |
| `0.1` | `-2ndC` | sC |
| `1` | `+2ndC` | sC |

Nx codes (`2xn2ndC`, …): `CrossCodeMapper` when `_USE_NX_CROSS_CODES=True`.

### Parity columns

```
time | crossnum | action | MR | TpPdLnum | TpPdLtime
         ↑ compared on triple-key aligned rows ↑
```

Alignment key: `(time, crossnum, action)`.

---

## 10. Module & Script Reference

Complete file-by-file listing: [MODULE-REFERENCE.md](MODULE-REFERENCE.md)

### Primary scripts

| Script | When to use |
|--------|-------------|
| `pipeline_runs/.../run_a_to_b_may2025.py` | Cold-start parity dev (primary) |
| `main_crypto/tests/compare_5col_coldstart.py` | Verify 5-col parity |
| `main_crypto/run.py` | Live production deployment |
| `pipeline_runs/.../run_orginal_main.py` | Regenerate reference CSV (rare) |

### Key implementation files (recent parity work)

| File | Function |
|------|----------|
| `_f02_rr.py` | F02 RR track; `_resolve_rr_pdl_ms_cbs`, RR-hit F03 |
| `_magroute_builders.py` | FO2/FO3 data builders; `_stp_hit_c5_valid`, `_compute_f03_stp_hit` |
| `_f03_route.py` | `_run_stp_f03`, `_run_hitfn_f03`, terminal action strings |
| `_magroute_main.py` | 3n–6n magnetic handlers, F024 insert |
| `cycle_engine.py` | Orchestrator; duplicate addCross fix |
| `magnetic_strategies.py` | C5 phantom guards |

---

## 11. Integration A → B → C

```
System A (main_crypto)
    tracker rows CSV
        ↓
System B (main_aqsingle) — AQSingleEngine per pair
    AQSingleData on each row
        ↓
System C (main_aqset) — Flink, composite key {currency}_{task}_{zone}
    GTA set aggregation
```

May pipeline runs B **in-process** on each A row (D-053 gate: snapshot-only).

Full boundary doc: [INTEGRATION.md](INTEGRATION.md)

### refactor_crypto shim

```python
from refactor_crypto.core.engine.cycle_engine import CycleEngine
# → from main_crypto.core.engine.cycle_engine import CycleEngine
```

New A logic always in `main_crypto/`; update shim re-exports as needed.

---

## 12. Testing & Verification

### Test ladder (R12)

| Layer | Command | Expected |
|-------|---------|----------|
| Unit/integration | `pytest main_crypto/tests/ -q --ignore=test_parallel_parity.py` | 108+ pass |
| Cold-start parity | `compare_5col_coldstart.py peth --limit 300 --verbose` | 300/300 |
| Integration | `run_a_to_b_may2025.py --pairs peth --silent` | CSV regenerated |

### Key test modules

| Test file | Covers |
|-----------|--------|
| `test_stp_hit_c5_dual_sentinel.py` | STP-hit c5 @ ref[298] |
| `test_f02_rr_pdl_ms_cbs_resolve.py` | Mag-F02 RR thresholds @ ref[282] |
| `test_magc5_double_guard.py` | C5 phantom @ ref[262] |
| `test_mr_close_lifecycle.py` | MR1END/MR2END/MCEND |
| `test_f03_signed_crossnum.py` | +1stC/+2ndC crossnum |
| `compare_5col_coldstart.py` | Parity CLI |

---

## 13. Development Workflow

```bash
cd /Users/nurdin/Documents/SERVER_OASUS/oasus_dev

# 1. Edit main_crypto/ (never reference_main_crypto/)

# 2. Re-run pair
python pipeline_runs/may_2025_A_to_B/run_a_to_b_may2025.py --pairs peth --silent

# 3. Verify parity (must run pipeline first!)
python main_crypto/tests/compare_5col_coldstart.py peth --limit 300 --verbose

# 4. Tests
python -m pytest main_crypto/tests/ -q --ignore=main_crypto/tests/test_parallel_parity.py

# 5. Update docs mirror (R10) + ECC PROGRESS if session end
```

More commands: [HOW-TO-RUN.md](HOW-TO-RUN.md)

---

## 14. Feature Flags & Constants

**File:** `main_crypto/cycles/processors/tracker/_constants.py`

| Flag | Effect |
|------|--------|
| `_USE_NX_CROSS_CODES` | Nx crossnum via CrossCodeMapper |
| `_STP_ROUTE_EXIT_ENABLED` | Full F03STPTrack terminals (HITv/HITiv + TPRMS) |
| `_MAGROUTE_MP_PROGRESSION_ENABLED` | MP increment on mag confirmations |
| `_EMIT_SITE_B_PURE_CLOSE` | Site B pure-close companion rows |
| `_FC`, `_SC` | Cross float tuples for fC/sC family |

---

## 15. Reference Monolith Mapping

| Legacy region | main_crypto module |
|---------------|-------------------|
| `__init__.py` main loop | `cycle_engine.py` + `tracker/_core.py` |
| `F02RRTrack` | `_f02_rr.py` |
| `F03STPTrack` | `_f03_route.py` + `_magroute_builders.py` |
| `F03HITTrack` | `_f03_route.py` |
| 3n–6n mag handlers | `_magroute_main.py` |
| `variables.FO2_DATA` | `_make_fo2_rr_data` |
| `variables.FO3_STP_DATA` | `_make_fo3_stp_data` |
| `C4Buy.magnetic_route` | `strategies/route_engine.py` |
| `datacollect.tableinfo` | `row_builder.py` |

Structural comparison: [CODE-ARCHITECTURE-COMPARISON.md](CODE-ARCHITECTURE-COMPARISON.md)

---

## 16. Documentation Index

| Document | Content |
|----------|---------|
| [README.md](README.md) | Hub + quick status |
| **This file** | Complete guide |
| [CODE-AND-OUTPUT-PARITY.md](CODE-AND-OUTPUT-PARITY.md) | 100% match answer |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Layers & OOP detail |
| [DATA-FLOW.md](DATA-FLOW.md) | Candle → row flow |
| [MODULE-REFERENCE.md](MODULE-REFERENCE.md) | Every module/script |
| [VARIABLES-AND-STATE.md](VARIABLES-AND-STATE.md) | Track dict keys |
| [INTEGRATION.md](INTEGRATION.md) | A→B→C boundaries |
| [HOW-TO-RUN.md](HOW-TO-RUN.md) | Commands |
| [PARITY-RESULTS.md](PARITY-RESULTS.md) | Current parity tables |
| [cycles/processors/tracker/README.md](cycles/processors/tracker/README.md) | Mixin map |

**Do not modify:** `reference_main_crypto/`, `reference_static_data_aqsingle/`
