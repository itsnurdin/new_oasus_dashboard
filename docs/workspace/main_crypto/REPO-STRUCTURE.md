# OASUS Workspace — Repo Structure

**Last updated:** 2026-06-15

## Workspace Overview

```
oasus_dev/                              # Workspace root (this git repo)
├── main_crypto/                        # System A — Cycle engine (PRIMARY REFACTOR)
├── main_aqsingle/                      # System B — AQ Single Story
├── main_aqset/                         # System C — AQ Set Story (Flink)
├── refactor_crypto/                    # Thin shim: re-exports A+B for harness
├── reference_main_crypto/              # READ-ONLY golden spec (R13 — never modify)
├── reference_static_data_aqsingle/     # READ-ONLY golden CSV exports (R13)
├── pipeline_runs/                      # Integration runners (A→B May 2025)
├── docs/                               # All documentation (workspace root)
│   ├── ECC/                            #   Knowledge base (SSOT)
│   ├── main_crypto/                    #   Docs mirror for System A
│   ├── main_aqsingle/                  #   Docs mirror for System B
│   ├── main_aqset/                     #   Docs mirror for System C
│   └── deployment/phase-reports/       #   Session phase reports
└── CLAUDE.md                           # Workspace rules index
```

---

## System A — main_crypto (Cycle Engine, PRIMARY REFACTOR)

**Role:** Consumes OHLC + MACD/Signal candles; emits tracker rows (`Transferdata_tablereal`).  
**Target:** 100% 5-column parity with `reference_main_crypto/` on same cold-start npy input.  
**Status:** Active refactor. 277/277 cold-start parity tests green. May 2025 full-output: 38–48% per pair.

### Key directories

```
main_crypto/
├── run.py                          # Entry point (async, 185 lines)
├── core/engine/                    # CycleEngine, ProcessingContext
├── indicators/                     # MACD, EMA, SMA, Signal, Cross, PDH/PDL/MDH/MDL
├── cycles/
│   ├── processors/
│   │   ├── status_processor.py     # C1–C6 state machine (1,953 lines — split target)
│   │   └── tracker/                # OOP route sub-package (7,253 lines total)
│   │       ├── tracker.py          #   TrackerQuery
│   │       └── routes/             #   RouteBase, CapRoute, MagF01/F02/F03 (OOP stubs)
│   ├── strategies/                 # Capacity/magnetic/C3–C5 strategies
│   ├── validators/                 # Cycle, F02/F03, BBB, sling validators
│   └── state/global_state.py       # Singleton state (700 lines — replace with DI)
├── trading/tracking/               # TrackerManager, track_factory, track_processor
├── types_setup/                    # Enums, dataclasses, SRManager, TimeAQConfig
└── tests/                          # 39 test files + harness (9,467 lines)
```

### File-size budget (gold standard: ≤400 lines)

| File | Current | Status |
|------|---------|--------|
| `status_processor.py` | 1,953 | OVER — split target |
| `tracker/_cap_handlers.py` | 1,439 | OVER — extract to CapRoute |
| `tracker/_magroute_main.py` | 1,291 | OVER — extract to MagF01 |
| `tracker/_f02_rr.py` | 960 | OVER — extract to MagF02 |
| `tracker/_f03_route.py` | 767 | OVER — extract to MagF03 |
| `cycles/state/global_state.py` | 700 | OVER — replace with DI |
| `indicators/cross.py` | 507 | OVER — simplify |

---

## Reference — reference_main_crypto (READ-ONLY Golden Spec, R13)

**Role:** Production monolith. The spec. NEVER modify without explicit user approval.  
**Status:** Untracked (not pushed). All `main_crypto` behavior must match this exactly.

### Key files

```
reference_main_crypto/
├── modules/
│   ├── cycles/
│   │   ├── __init__.py             # THE MONOLITH — 4,238 lines, all cycle logic
│   │   │                           # Functions: Magroute, F02RRTrack, F03HITTrack,
│   │   │                           #   F03STPTrack, F03, PrepCap, InitCap, DoubleTrack,
│   │   │                           #   DataDetailTable, process (main entry)
│   │   ├── misc/
│   │   │   ├── aqsingle.py         # AQ monolith — 2,105 lines (handled by main_aqsingle)
│   │   │   ├── variables.py        # Data builders: FO2_DATA, MAGROUTE_DATA, FO3_HIT_DATA,
│   │   │   │                       #   FO3_STP_DATA
│   │   │   └── aq_service.py       # Full AQ service interface (218 KB)
│   │   └── hardcode/hc.py          # Hardcoded constants (11.5 KB)
│   ├── types.py                    # Type system: Cross, Track, Tracker, OrderFactory,
│   │                               #   SRManager, TrackEnum (34 KB — IS the OOP spec)
│   └── base_indicator.py           # MACD, EMA12/26, SMA (11 KB)
```

### What to extract (source of truth for main_crypto refactor)

| Source function/class | Target OOP class | Lines |
|-----------------------|-----------------|-------|
| `Magroute()` | `MagF01.process()` | 585 |
| `F02RRTrack()` | `MagF02.process()` | 198 |
| `F03HITTrack()`, `F03STPTrack()`, `F03()` | `MagF03.process()` | 450 |
| `PrepCap()`, `InitCap()`, `DoubleTrack()` | `CapRoute.process()` | 250 |
| `process()` global entry | `CycleEngine.run()` | ~1,200 |
| `trackActive()`, `trackActive_delOldDouble()` | `TrackerQuery.*` | 85 |
| Global vars: C1–C6, AQglobal, MagRouteGlobal | `CycleState` dataclass | — |
| `SRManager` in types.py | `SRManager` (keep) | 104 |
| `Track`, `Tracker` in types.py | `Track`, `TrackerManager` (keep) | 150 |

---

## System B — main_aqsingle (AQ Single Story)

**Role:** Standalone port of `reference_main_crypto/modules/cycles/misc/aqsingle.py`.  
**Consumes:** System A tracker rows (CSV in test, Kafka `aq_single_input` in prod).  
**Produces:** AQ Single Story: cCycle, VA0/VA1/VA2, Xpip, zones, AC/AO.  
**Status:** 781+ tests. Parity capped by System A timing (F-012).  
**MUST NOT import from main_crypto/aq/**. Source spec: `reference_main_crypto/modules/cycles/misc/aqsingle.py`.

```
main_aqsingle/
├── aq/engines/aq_single_engine.py  # Core engine — process() returns deepcopy of state
└── tests/                          # 781+ unit/integration, integrity_check.py,
                                    # compare_emission_timestamps.py
```

---

## System C — main_aqset (AQ Set Story, Flink)

**Role:** Apache Flink stream processing. Consumes all 6 AQ Single stories → GTA aggregation.  
**Status:** Designed & structured; NOT production-ready.  
**Key rule:** Composite key `{currency}_{task}_{zone}` is canonical (R6).

---

## refactor_crypto (Thin Shim Harness)

**Role:** Re-exports `main_crypto` modules for the parity harness and pipeline runners.  
**NOT a separate implementation.** Thin `import` bridge only.  
**DO NOT grow this.** All business logic lives in `main_crypto`.

---

## Data Flow

```
OHLC candles (npy / WebSocket)
        │
        ▼
System A — main_crypto
  HlocProcessor (MACD/EMA/Signal)
        │ CrossEvent
  CrossDetector
        │ CycleState
  CycleEngine (C1–C6 state machine)
        │ TrackerRow
  TrackerProcessor → [CapRoute | MagF01 | MagF02 | MagF03]
        │
  Transferdata_tablereal rows (CSV / Kafka aq_single_input)
        │
        ▼
System B — main_aqsingle
  AQSingleEngine → AQ Single Story (VA0/VA1/VA2, Xpip, zones, AC/AO)
        │
  aq_single_output (Kafka / CSV)
        │
        ▼
System C — main_aqset
  Flink jobs → GTA Set aggregation
```

---

## Parity Ground Truth

| Comparison | Tool | Valid |
|------------|------|-------|
| `main_crypto` vs `reference_main_crypto` (cold npy) | `pytest main_crypto/tests/ -q` | YES |
| `main_crypto` vs `reference_static_data_aqsingle/*.csv` | ANY | NO — warm EMA, F-001 |
| May 2025 full-output 5-col | `python main_crypto/tests/compare_output.py all` | YES |

5-col parity columns: `time, crossnum, mr, tppdlnum, tppdltime`

---

## Development Rules (critical)

| Rule | Summary |
|------|---------|
| R3/R13 | `reference_main_crypto/` and `reference_static_data_aqsingle/` are READ-ONLY |
| R5 | Legacy code IS the spec — behavioral equivalence required |
| R6 | Composite key `{currency}_{task}_{zone}` canonical in main_aqset |
| R12 | Full test ladder every session before session end |
| R14 | Per-repo CLAUDE.md gitignored (never pushed) |
