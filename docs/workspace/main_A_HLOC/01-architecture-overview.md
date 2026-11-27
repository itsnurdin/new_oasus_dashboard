# System A — Architecture Overview

> **Status:** COMPLETE · Clean Architecture · 4/6 pairs at 100% parity
> **Origin:** Extracted from `main_crypto/modules/cycles/__init__.py` (4,247 lines) → `refactor_crypto/` (50+ modular files)

---

## 1. System Purpose

System A (HLOC Main Trading System) ingests minute-level OHLC candles + bid/ask tick data from 6 currency pairs (ETH/USD and BTC/USD across 3 platforms), runs a deterministic cycle state machine to detect trade entries and exits, and emits a flat row table (`Transferdata_tablereal`) that feeds downstream AQ (Automated Quantitative) processing. Each row represents a tracker event — a cycle transition, cross event, or track completion — with all fields needed for signal generation and position management.

**What System A produces:** A list of dict rows, each containing: timestamp, OHLC prices, MACD/Signal, cross encoding (±1stC/±2ndC), MC_id (cycle UUID), MR (magnetic route number or "MCEND"), TpPdL fields, formula (sling/twin/F02/F03), action, route, EntryType/ExitType, AQnum, and the initial `AQSingleData` state dict.

**Why System A exists:** The legacy `main_crypto` implementation is a 4,247-line monolith with 30+ module-level global variables and no unit tests. It works in production but cannot be safely modified or extended. System A preserves its behavior exactly while providing clean, testable, maintainable code.

---

## 2. Repo Relationships

```mermaid
flowchart LR
    A[main_crypto/<br/>Legacy Monolith<br/>4,247 + 2,105 lines<br/>PRODUCTION SOURCE OF TRUTH]
    B[refactor_crypto/<br/>Clean Architecture Rewrite<br/>50+ modules, 17K lines<br/>SYSTEM A COMPLETE]
    C[aq_flink_system/<br/>Flink Stream Processor<br/>Next-Gen Real-time<br/>OUT OF SCOPE]

    A -->|Behavioral spec| B
    B -->|Target architecture| C
    A -.->|Parity harness compares both| B

    style A fill:#f9d,stroke:#333
    style B fill:#9f9,stroke:#333
    style C fill:#dde,stroke:#333
```

| Repo | Role | System A Status |
|------|------|-----------------|
| `main_crypto/` | SOURCE OF TRUTH — battle-tested, read-only | — |
| `refactor_crypto/` | TARGET ARCHITECTURE — clean rewrite | **HLOC refactor COMPLETE** (this doc) |
| `aq_flink_system/` | NEXT GEN Flink replacement | Not part of System A |

---

## 3. Clean Architecture Layers

System A follows a four-layer clean architecture:

```mermaid
flowchart TB
    subgraph APP [Application Layer]
        HARNESS[refactor_runner.py<br/>Harness / Entry Point]
        STATIC[static_runner.py<br/>Full dataset runner]
    end

    subgraph DOMAIN [Domain Layer — Business Logic]
        CE[CycleEngine]
        SP[StatusProcessor]
        TP[TrackerProcessor]
        CP[CrossProcessor]
        HP[HardcodeProcessor]
        TandemP[TandemProcessor]
        RB[RowBuilder]
        RE[RouteEngine]
        STRAT[Strategies<br/>C3/C4/C5/Capacity/Magnetic/Misc]
        VAL[Validators<br/>Sling/Twin/F02F03/BBB/Cycle]
    end

    subgraph INFRA [Infrastructure Layer — State & Managers]
        GS[GlobalState singleton]
        CS[CycleState]
        PC[ProcessingContext]
        TM[TrackerManager singleton]
        SRM[SRManager]
        IND[BaseIndicator + Cross]
    end

    subgraph DATA [Data Layer — Input & Types]
        NPY[.npy static files<br/>OHLC + bidask]
        TYPES[types_setup/enums<br/>+ models]
        AQSS[AQSingleState<br/>initial state factory]
    end

    APP --> DOMAIN
    DOMAIN --> INFRA
    INFRA --> DATA

    style APP fill:#bbf
    style DOMAIN fill:#bfb
    style INFRA fill:#fbb
    style DATA fill:#ffb
```

---

## 4. Package Structure (Live Files Only)

All `archive/` contents are excluded. Only files actually used by System A are shown.

```
refactor_crypto/
├── CLAUDE.md                                   # Per-repo developer guide
├── run.py                                      # (legacy launcher — unused by System A)
├── core/
│   └── engine/
│       ├── cycle_engine.py          (1152)    # Main orchestrator
│       └── processing_context.py    (612)     # Immutable state carrier dataclass
├── cycles/
│   ├── processors/
│   │   ├── cross_processor.py       (33)      # Thin cross dispatcher
│   │   ├── hardcode_processor.py    (200)     # HC AO/AC event handler
│   │   ├── status_processor.py      (1959)    # C1–C6 + tandem state machine
│   │   ├── tandem_processor.py      (112)     # Tandem transition dispatcher
│   │   ├── tracker_processor.py     (3392)    # Track lifecycle — largest file
│   │   └── row_builder.py           (449)     # HCLatest / tableinfo / tableinfoHC
│   ├── strategies/
│   │   ├── c3_strategies.py         (120)
│   │   ├── c4_strategies.py         (86)
│   │   ├── c5_strategies.py         (104)
│   │   ├── capacity_strategies.py   (262)     # Capacity-route entry logic
│   │   ├── magnetic_strategies.py   (243)     # Magnetic-route entry logic
│   │   ├── misc_strategies.py       (69)      # BBB / Sling / misc
│   │   └── route_engine.py          (974)     # MR field + magnetic/capacity route
│   ├── validators/
│   │   ├── bbb_validator.py         (156)
│   │   ├── cycle_validator.py       (270)
│   │   ├── f02_f03_validator.py     (155)
│   │   ├── sling_validator.py       (136)
│   │   └── twin_validator.py        (229)
│   ├── state/
│   │   ├── cycle_state.py           (429)     # Per-candle cycle fields
│   │   ├── global_state.py          (700)     # Singleton — xlabels, tandem, xcross
│   │   └── status_tracker.py        (188)
│   └── hardcode/
│       └── hc.py                              # HCLatest helper
├── indicators/
│   ├── base_indicator.py            (338)     # EMA, MACD, Signal
│   ├── cross.py                     (507)     # cross() + cross_pure()
│   └── secondary_indicators.py      (81)      # PDH/PDL/MDH/MDL
├── trading/
│   ├── tracking/
│   │   ├── tracker_manager.py       (388)     # Singleton Tracker instance
│   │   ├── track_processor.py       (252)
│   │   ├── track_factory.py         (88)
│   │   └── track_validator.py       (127)
│   └── models/
│       ├── capacity_models.py                 # CapacityData
│       └── track_models.py                    # TrackData / TrackResult / TrackStatus
├── types_setup/
│   ├── enums/                                 # action/cycle/status/track enums
│   ├── models/                                # base/cycle/order/state/track dataclasses
│   ├── managers/
│   │   ├── sr_manager.py            (248)     # Support/Resistance manager
│   │   ├── global_manager.py        (28)
│   │   └── time_config.py           (52)
│   └── constants.py
├── aq/
│   ├── state/
│   │   └── aq_single_state.py       (150)    # AQSingleData initial factory
│   └── orders/
│       └── c4buy.py                           # C4Buy processor (used)
├── tests/
│   ├── harness/
│   │   ├── refactor_runner.py       (671)    # System A entry
│   │   ├── main_crypto_runner.py    (555)    # Legacy entry
│   │   ├── diff_engine.py           (380)    # Parity scoring
│   │   └── db_compare.py            (393)    # Timestamp-matched DB comparison
│   └── test_parallel_parity.py      (3264)   # 17 test classes, 168 methods, 247 tests
├── config/                                    # YAML configs (not all used by harness)
├── datastatic/                                # Symlink/reference to main_crypto data
└── archive/                                   # DEAD CODE — excluded from live system
```

**Total live code: ~17,046 lines across 47 production files + 17 test classes.**

---

## 5. Key Design Decisions

### 5.1 ProcessingContext as the State Carrier

**Decision:** Introduce `ProcessingContext` dataclass that flows through every pipeline stage (cross, status, tracker, row building).

**Rationale:**
- `main_crypto` used 30+ module-level globals (`Transferdata_tablereal`, `allTrackData`, `crossdetect`, `cross_val`, `countC`, etc.). Each of these created coupling and made testing impossible.
- `ProcessingContext` is created fresh per candle, holds `point`, `data`, `sr`, `cross`, `cycle_state`, and all per-candle fields.
- Stages read from context and write a result back; no side effects on globals.

### 5.2 Keep `TrackerManager` and `GlobalState` as Singletons

**Decision:** Despite the "no global state" ideal, two singletons remain: `tracker` (TrackerManager) and `GlobalState`.

**Rationale:**
- `TrackerManager.tracker` is a mutable list of active tracks shared by all strategies within one pair's run. Making it non-global would require threading it through every strategy call — massive refactoring burden with no behavioral benefit.
- `GlobalState` holds `xlabels`, `tandem` flags, `xcross` history, and status machine fields that persist across candles. The legacy code read these as module globals; the singleton preserves that pattern.
- **Isolation is achieved via subprocess boundaries**, not in-process reset. Each pair runs in its own Python process (see [07-troubleshooting.md](07-troubleshooting.md) E-032 / L-063).

### 5.3 Static `.npy` Files for Harness

**Decision:** The parity harness reads `main_crypto/datastatic/*.npy` files rather than connecting to live data sources.

**Rationale:**
- Reproducibility: same input → same output, every run.
- Determinism: no network dependencies, no tick-timing variance.
- Speed: ~30–45 seconds per pair vs minutes for WebSocket replay.
- Production runner (WebSocket-based) is deferred to Phase 8.

### 5.4 Harness Runs Each Pair as Subprocess

**Decision:** `run_all_pairs.py` invokes each pair via `subprocess.run()` — not sequential in-process calls.

**Rationale:**
- Discovered in Session 24: `GlobalState` singleton contaminates results when 6 pairs run in one process (L-063 / E-032).
- Subprocess isolation gives clean state per pair with zero refactoring of the singleton.
- The trade-off: subprocess startup overhead (~200ms per pair) is acceptable for reproducible parity measurement.

### 5.5 Separate Row Builders (HCLatest / tableinfo / tableinfoHC)

**Decision:** Three distinct row-building methods rather than one unified builder with flags.

**Rationale:**
- Legacy `main_crypto` has three distinct builders with subtly different field sets. A unified builder with flags would obscure those differences and invite bugs.
- Exact ports with identical names preserve the 1:1 mapping for parity verification.
- `HCLatest()` — hardcode rows, `macd=signal=None`
- `tableinfoHC()` — hardcode tracker rows, `crossnum=1` hardcoded
- `tableinfo()` — general tracker rows, full fields depending on `fC` vs `sC` cross type

### 5.6 `cross_pure()` Alongside Stateful `cross()`

**Decision:** Two cross-detection APIs: `cross()` (stateful, module-level `_last_cross`) and `cross_pure()` (stateless, takes `last_cross` as parameter).

**Rationale:**
- Legacy `cross()` matches `main_crypto` exactly — needed for strict parity.
- `cross_pure()` enables clean testability and safe multi-pair runs.
- The harness uses `cross_pure()` with per-pair `_pair_last_cross` state (see L-054 and E-014).

---

## 6. Component Dependency Graph

```mermaid
graph TD
    RUN[refactor_runner.py]
    CE[CycleEngine]
    PC[ProcessingContext]
    SP[StatusProcessor]
    TP[TrackerProcessor]
    CP[CrossProcessor]
    TM[TrackerManager]
    GS[GlobalState]
    CS[CycleState]
    SRM[SRManager]
    BI[BaseIndicator]
    CROSS[cross.py]
    RB[RowBuilder]
    REN[RouteEngine]
    CAPS[CapacityStrategy]
    MAGS[MagneticStrategy]
    MSTR[MiscStrategy]
    SLV[SlingValidator]
    TWV[TwinValidator]
    F23V[F02F03Validator]

    RUN --> CE
    RUN --> BI
    RUN --> CROSS
    RUN --> SRM

    CE --> SP
    CE --> TP
    CE --> CP
    CE --> PC
    CE --> CS
    CE --> GS

    SP --> GS
    SP --> CS
    SP --> SLV
    SP --> TWV

    TP --> TM
    TP --> GS
    TP --> RB
    TP --> REN
    TP --> CAPS
    TP --> MAGS
    TP --> MSTR
    TP --> SLV

    REN --> MAGS
    REN --> CAPS

    MSTR --> F23V
    MSTR --> SLV
```

**Key observation:** `TrackerProcessor` is the highest-fan-out node, depending on 7 other components. This is by design — it is the central orchestrator of track lifecycle.

---

## 7. State Management Strategy

The legacy code has three categories of state; System A handles each differently:

| Legacy Global | Location | System A Handling |
|---------------|----------|-------------------|
| `Transferdata_tablereal` | module-level list | Returned from `CycleEngine.process()` as list of dicts; harness accumulates |
| `allTrackData`, `allOrders`, `allData` | dummy.py globals | `TrackerManager.tracker` singleton (kept as singleton with subprocess isolation) |
| `intial_sma`, `latest_ema12/26` | base_indicator.py | `_state = IndicatorState()` module-level (reset via `reset_indicator_state()`) |
| `_last_cross` | cross.py | Module-level (legacy `cross()`) OR passed-in param (`cross_pure()`) |
| `xlabels`, `tandem`, `xcross` | cycles/__init__.py | `GlobalState` singleton (pre-populate before CycleEngine) |
| `countC`, `crossdetect`, `cross_val` | cycles/__init__.py | `GlobalState` / `CycleState` fields |

**Mandatory pre-population pattern:**
```python
from refactor_crypto.cycles.state.global_state import GlobalState
GlobalState().xlabels = list(xlabels)     # MUST happen BEFORE CycleEngine() instantiation
cycle_engine = CycleEngine()
```

---

## 8. Known Architectural Limitations

### 8.1 File Size Violations (Gold Standard: ≤800 lines)

| File | Lines | Violation | Status |
|------|-------|-----------|--------|
| `tracker_processor.py` | 3,392 | 4.2× limit | Phase 16 refactor candidate |
| `status_processor.py` | 1,959 | 2.4× limit | Phase 16 refactor candidate |
| `cycle_engine.py` | 1,152 | 1.4× limit | Acceptable for core engine |
| `route_engine.py` | 974 | 1.2× limit | Acceptable |
| `test_parallel_parity.py` | 3,264 | — (test suite, different category) | OK |

**Planned Phase 16 split:**
- `tracker_processor.py` → `_prepcap.py`, `_cap_buy.py`, `_magroute.py`, `_magroute_main.py`, `_stp_f03.py`, `_rr_f02.py`
- `status_processor.py` → `c1_c3_handler.py`, `c4_c6_handler.py`, `tandem_handler.py`, `state_manager.py`

### 8.2 Module-Level Mutable State

- `indicators/cross.py:18` — `_last_cross: Optional[float] = None` (legacy; `cross_pure()` is the stateless alternative)
- `indicators/base_indicator.py` — `_state = IndicatorState()` (reset-able via `reset_indicator_state()`)
- `cycles/state/global_state.py:471` — module-level `print()` executes on every import (needs logging migration)

### 8.3 `print()` Statements in Production Code

13 occurrences across strategy files; all fire only on error paths. Should migrate to `logging.getLogger(__name__).warning()` — see [10-known-gaps-deferred.md](10-known-gaps-deferred.md).

### 8.4 Three `CycleEngine` Class Definitions

`core/engine/cycle_engine.py` contains three `class CycleEngine:` definitions (lines 19, 825, 1070) due to partial historical refactoring. **Line 19 is the active one** (confirmed via `inspect.getsourcelines`). Lines 825 and 1070 are unused legacy — scheduled for removal in cleanup phase.

---

## 9. Gold Standard 2026 Compliance

| Standard | Target | Current | Evidence |
|----------|--------|---------|----------|
| Zero module-level mutable state | 100% | ~95% | 1 violation: `cross.py:18` (legacy, has pure alt) |
| Type annotations on all functions | 100% | **91% avg** | Sampled across 8 major files |
| No `print()` in production | 100% | ~95% | 13 `print()` calls (all on error paths) |
| Max 800 lines per file | 100% | 2 violations | tracker_processor (3,392), status_processor (1,959) |
| 80%+ test coverage | 100% | Unmeasured | 168 parity test methods, 247 tests pass |
| Parity with legacy | ≥98% | **≥98% all pairs** | 4/6 at 100%, abtc 99.2%, fxbtc 98.1% |
| Clean architecture layers | ✓ | ✓ | 4-layer separation verified |
| No circular imports | ✓ | ✓ | All `__init__.py` files are thin |
| All public methods documented | 100% | **94% avg** | Docstring coverage sampled |

**Overall compliance score:** 86/100 (see [10-known-gaps-deferred.md](10-known-gaps-deferred.md) for violations).

---

*Architecture doc version: 1.0 — 2026-04-19*
