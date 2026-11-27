# System B — AQ Single Story Architecture

> **2026-11-22 restructure:** the flat module folders were regrouped by business meaning (A `domain/{signals,vocabulary,state,tracking,cycles}` + `domain/routes/{model,buy,f02_f03,magnetic}`, B `aq/processors/{foundation,aq_math,triggers,zones,label_families,cycle_day}`, C `aqset_story/processors/{rt_candidate,set_egva,rtq,interrupts,lockouts,set_prio,set_accounting,sp_scan}`). Old paths in dated reports below are history; the old-to-new maps are `new_main_crypto/docs/architecture/module-path-map.md`, `new_main_aqsingle/aq/processors/README.md` and `new_main_aqset_story-/aqset_story/processors/README.md`.

**Last updated:** 2026-05-18 (Session 52 / Phase B20)
**Package:** `main_aqsingle/`
**Source spec:** `reference_main_crypto/modules/cycles/misc/aqsingle.py` (2,105 lines)

---

## 1. Overview

System B is a standalone Python package that ports the AQ Single Story logic from the legacy
`aqsingle.py` monolith. It consumes per-pair tracker rows from System A and produces a stateful
`aqsingledata` snapshot after each candle.

```
System A (main_crypto / refactor_crypto)
  CycleEngine + TrackerProcessor
  → emits tracker rows: action, route, mc_id, mr, tppdlnum, aqsingledata
  → publishes to: Kafka topic aq_single_input (production)
                  reference_static_data_aqsingle/*.csv (testing)
         │
         │  ← Kafka boundary (NOT an in-process call)
         ↓
System B (main_aqsingle/)      ← THIS DOCUMENT
  AQSingleEngine (per-pair, stateful)
  → one engine call per candle (or per tracker row in some cases)
  → mutates _state dict in-place
  → returns snapshot dict = current aqsingledata
         │
         ↓
System C (future — AQ Set Story)
  Aggregates all 6 pair snapshots → set-level GTA
```

**Key invariant:** `main_aqsingle` is completely isolated. It NEVER imports from
`main_crypto/` or `refactor_crypto/` modules. Its only external references are:
- `reference_main_crypto/modules/cycles/misc/aqsingle.py` — read-only spec
- `reference_static_data_aqsingle/*.csv` — golden parity reference for testing

---

## 2. Before vs After Refactoring

### Before: monolithic aqsingle.py (2,105 lines)

```
reference_main_crypto/modules/cycles/misc/aqsingle.py (2,105 lines)
│
├── AQSingleStory() — main entry (ln 1-40)
├── dataTemp() — state initializer (ln 41-145)
├── VA0/VA1/VA2 counting logic (ln 146-490)
├── Zone check dispatch (ln 491-700)
├── Zone12Check (ln 700-900)
├── Zone3Check  (ln 900-1100)
├── Zone6Check + eGVA (ln 1100-1320)
├── Xpip accumulation (ln 1321-1450)
├── AC trigger (ACProcessor, ln 1450-1620)
├── AO trigger helpers (ln 1620-1840)
│   ├── IsoSafeValidation (ln 1624)
│   ├── GhostValidation (ln 1646)
│   ├── NVValidation (ln 1631)
│   ├── matchAOTS (ln 1665)
│   ├── GhostCheck (ln 1686)
│   ├── FirstAQHShadowHit (ln 1700)
│   ├── FirstAOFpfaHit (ln 1716)
│   ├── FirstAOeGVAHit (ln 1849)
│   ├── FirstAOeGVA (ln 1861)
│   └── FirstAOFrAHit (ln 1867)
├── AO dispatch gate (ln 2069)
└── AQSingleStory main loop (ln 2073-2105)
```

All logic in one function with shared mutable state (`DomainAQ`, `AQcnt`, `route`, etc.).
Impossible to unit-test individual branches without running the full pipeline.

### After: main_aqsingle clean architecture

```
main_aqsingle/
├── aq/
│   ├── engines/
│   │   └── aq_single_engine.py     (≤400L) — AQSingleEngine orchestrator
│   ├── processors/                 (one class per logical domain)
│   │   ├── va_processor.py         (≤400L) — VAProcessor: VA0/VA1/VA2, cCycle init
│   │   ├── zone_processor.py       (≤400L) — ZoneProcessor: Zone02Check, activeMRMC
│   │   ├── zone12_processor.py     (≤400L) — Zone12Processor: Zone12Check, Zone12eGVACheck
│   │   ├── zone3_processor.py      (≤400L) — Zone3Processor: Zone3Check (3 branches)
│   │   ├── zone6_processor.py      (≤400L) — Zone6Processor: Zone6Check + eGVA counters
│   │   ├── fra_processor.py        (≤400L) — FrAProcessor: FrA/SvA/ValidFrAPreCheck
│   │   ├── ac_processor.py         (≤400L) — ACProcessor: AC trigger
│   │   ├── ao_processor.py         (≤400L) — AOProcessor: AO dispatch + FrA/eGVA paths
│   │   └── ao_fpfa_processor.py    (≤400L) — AOFpfaProcessor: Fpfa helpers + fpfa_hit
│   └── state/
│       └── aq_single_state.py      (≤400L) — AQSingleState.data_temp() verbatim port
└── tests/
    ├── test_*.py                   (552 tests, all GREEN)
    ├── integrity_check.py          (Layer 2: 47 rules)
    └── compare_output.py           (Layer 3: field-by-field vs reference)
```

---

## 3. Component Responsibility Map

| Component | Phase | Source Lines | Responsibility |
|-----------|-------|-------------|----------------|
| `AQSingleState.data_temp()` | B0 | ln 41-145 | Full state initializer — 9 nested dicts, ~60 fields |
| `VAProcessor` | B4 | ln 146-490 | VA0/VA1/VA2 counters, cCycle initialization, zone offset detection, route type, ID locking |
| `ZoneProcessor` | B4.6 | ln 491-700 | Zone02Check dispatch, `check_active_mrmc`, `pre_fra_update` |
| `Zone12Processor` | B4.7 | ln 700-900 | Zone12Check: eGVA/Z6 branch, cMCEHit branch, Z1/Z1.1 cMCELanding, `reset_data_global` |
| `Zone3Processor` | B10.1 | ln 900-1100 | Zone3Check: Branch 1 cMCEHit, Branch 2 MRE2nMR, Branch 3 activeMRMC ganti_fra |
| `Zone6Processor` | B9 | ln 1100-1320 | Zone6Check: PreZone Case1/Z1, PostZone eGVA path, Z1.1 unconditional AQH, eGVA counter updates |
| `FrAProcessor` | B8 | ln 1321-1450 | Xpip accumulation, `valid_fra_pre_check`, SvA FrA zone logic |
| `ACProcessor` | B6 | ln 1450-1620 | AC trigger: `should_ac`, `fra_reach_check`, `ac_exit`, `emit_ac` |
| `AOFpfaProcessor` | B7.3 | ln 1624-1839 | Fpfa classification helpers + `fpfa_hit` (FirstAOFpfaHit) |
| `AOProcessor` | B7 | ln 1700-2079 | AO dispatch gate, `aqh_shadow_hit`, `egva_hit`, `egva_update`, `fra_hit`, `emit_ao` |
| `AQSingleEngine` | B3 | ln 2069-2105 | Orchestrates one engine call per candle. Stateful (`_state` dict). Calls processors in order. |

---

## 4. B20.2 Split: ao_processor.py 570L → Two Files ≤400L

| Before (Session 51) | After (Session 52) |
|--------------------|--------------------|
| `ao_processor.py` 570 lines — **violated 400L rule** | `ao_fpfa_processor.py` 295 lines (new) |
| Everything in one class `AOProcessor` | `ao_processor.py` 309 lines (kept AO-only methods) |
| | `AOProcessor` exposes class-level aliases to `AOFpfaProcessor` — zero callers changed |

**Backward-compatibility strategy (zero import changes required):**
```python
# ao_processor.py — aliases forward to AOFpfaProcessor
class AOProcessor:
    iso_safe_validation = AOFpfaProcessor.iso_safe_validation
    ghost_validation    = AOFpfaProcessor.ghost_validation
    nv_validation       = AOFpfaProcessor.nv_validation
    match_ao_ts         = AOFpfaProcessor.match_ao_ts
    ghost_check         = AOFpfaProcessor.ghost_check
    fpfa_hit            = AOFpfaProcessor.fpfa_hit
    # ... AO-only methods (emit_ao, fra_hit, egva_hit, etc.) remain here
```

---

## 5. State Machine

The engine holds a single `_state: dict` containing ~60 nested fields:

```
engine._state
├── cCycle         — Z0 | Z1 | Z1.1 | Z3 | Z6 | None
├── DomainName     — None | 'FSP' | 'FHR' | 'FHR-EZreg' | 'SvAFrAZone' |
│                    'cMCELanding' | 'SvAFpZone' | 'FpfaHR' | 'waitFpfaHR' |
│                    'AQH-SP' | 'eGVA' | 'SVA'
├── GTAtype        — free-text string e.g. 'FHR', 'GTA MR1-FpFA1', 'SvA 2'
├── vGVAFlag       — bool
├── VA2Flag        — bool
├── cMC-id         — UUID of current magnetic cycle
├── cMR-id         — MR number string
├── setPrioTimestamp — datetime string
├── MCEPreZone / MCEPostZone — bool
├── SingleType     — string
├── AQcnt          — {VA0num, VA1num, VA2num, Xpip, FrA, MaxCapAQSingle,
│                     PreTotal, PostTotal,
│                     SvA: {VA}, Fpfa: {Fpcnt, SVAcnt, AQnum, NV, IsoSafe}}
├── route          — {type, Xpip2FraTime: {start, end}}
├── GTA            — {single}
├── DomainAQ       — {GhostFlg, eGVA: {status, cid}}
├── MRFlag         — {cMR, nMR}
└── TpPdLHist      — list of {time: str} entries
```

**cCycle state transitions (aqsingle.py dispatch):**

```
None ──────────── init_ccycle (VAProcessor) ──────────► Z0
Z0   ──────────── Zone02Check (hit) ──────────────────► Z1 | None
Z1   ──────────── Zone12Check ────────────────────────► Z1.1 | Z0 | None
Z1.1 ──────────── Zone6Check (AQH unconditional) ─────► Z1.1 (reset)
     └──────────── Zone3Check ──────────────────────► Z3 | Z1.1
Z3   ──────────── Zone3Check (still Z3) ──────────────► Z3 | Z0 | None
Z6   ──────────── Zone6Check ─────────────────────────► Z1.1 | Z6
```

---

## 6. Processor Call Chain (one engine call)

```
AQSingleEngine.process(row, process_orders, aq_data, timestamp, tmp_orders)
│
├── [AO dispatch gate] should_ao(state, process_orders, tmp_orders)
│   ├── Z1.1: aqh_shadow_hit(state, orders, zone)
│   ├── egva_update(state, orders)
│   ├── fpfa_hit(state, orders, timestamp)      ← AOFpfaProcessor
│   ├── egva_hit(state, orders, zone, timestamp)
│   └── fra_hit(state, orders, zone, timestamp, pre_time, post_time)
│
├── ACProcessor.should_ac()
│   ├── fra_reach_check(state, process_orders, timestamp)
│   ├── ac_exit(state, aq_data, timestamp)
│   └── emit_ac(fra_hit, fpfa_hit)
│
├── [PreTotal / PostTotal accumulation]
│   └── VAProcessor: aq_pre / aq_post counting
│
├── VAProcessor.init_ccycle() — initialize cCycle from None → Z0
│   └── set_route_type() + lock_ids()
│
├── cCycle dispatch
│   ├── Z0 / Z1:  ZoneProcessor.zone02_check()
│   │             → Zone12Processor.zone12_check()
│   ├── Z1.1:     Zone12Processor.zone12_check() (eGVA path)
│   ├── Z3:       Zone3Processor.zone3_check()
│   └── Z6:       Zone6Processor.zone6_check()
│
└── return copy of engine._state
```

---

## 7. Parity Validation Layers

| Layer | Tool | Current result |
|-------|------|---------------|
| **L1** Unit tests | `pytest main_aqsingle/tests/` | **552 GREEN** |
| **L2** Integrity check | `python tests/integrity_check.py` | **47/47 rules PASS** |
| **L3** Reference parity | `python tests/compare_output.py all` | aeth=30.8%, abtc=25.2%, peth=30.5%, pbtc=26.3%, fxeth=25.1%, fxbtc=29.1% |
| **L4** Parity harness | `pytest refactor_crypto/tests/test_parallel_parity.py` | 552 PASS |

**Target:** ≥95% L3 parity per pair.

**Known root causes of remaining gap (B20.4 finding):**
1. `AQcnt.PreTotal`/`PostTotal` accumulation logic (~61% diff rate at mid-file offset)
2. `GTAtype` string formatting (~52% diff rate)
3. `AQcnt.Xpip` / `AQcnt.FrA` accumulation (~29%)
4. `DomainName` state machine transitions (~12%)

Warm-start seeding hypothesis was **disproved** in Session 52 (see L-120 in LESSONS-LEARNED.md):
reference CSVs start cold at every offset tested.

---

## 8. Code Quality Gates (as of Session 52)

| Check | Status |
|-------|--------|
| `print()` in `aq/` package | **NONE** (audit clean) |
| Forbidden cross-package imports | **NONE** (grep clean) |
| Type annotations on all public functions | **100%** (AST scan 0 missing) |
| `isort` applied | **ALL files** |
| `black` applied | **ALL files** |
| Max 400L per file | **ALL files** (ao_processor.py split B20.2) |
| Docstrings citing aqsingle.py line numbers | **All new/modified processors** |

---

## 9. File Line Counts (Session 52)

| File | Lines | Phase | Status |
|------|-------|-------|--------|
| `aq/engines/aq_single_engine.py` | ~340 | B3-B14 | Complete |
| `aq/processors/va_processor.py` | ~330 | B4 | Complete |
| `aq/processors/zone_processor.py` | ~310 | B4.6 | Complete |
| `aq/processors/zone12_processor.py` | ~380 | B4.7 | Complete |
| `aq/processors/zone3_processor.py` | ~260 | B10.1 | Complete |
| `aq/processors/zone6_processor.py` | ~340 | B9 | Complete |
| `aq/processors/fra_processor.py` | ~360 | B8 | Complete |
| `aq/processors/ac_processor.py` | ~280 | B6 | Complete |
| `aq/processors/ao_processor.py` | **309** | B7 | Complete (was 570L — split B20.2) |
| `aq/processors/ao_fpfa_processor.py` | **295** | B7.3 | NEW (Session 52 B20.2 split) |
| `aq/state/aq_single_state.py` | ~180 | B0 | Complete |
| Total `aq/` production code | ~3,380L | — | All processors complete |

---

## 10. Non-Negotiable Rules

1. **Never import from `main_crypto/aq/` or `refactor_crypto/aq/`** — System B is standalone
2. **Max 400 lines per file** — enforced; ao_processor.py split is the canonical example
3. **TDD** — test written before implementation, RED confirmed before GREEN
4. **Type annotations on all function signatures**
5. **Docstrings must cite aqsingle.py line numbers** (source traceability)
6. **No `print()`** in `aq/` package — use `logging.getLogger(__name__)`
7. **Reference spec is immutable** — `reference_main_crypto/modules/cycles/misc/aqsingle.py`
   is read-only; behavioral equivalence is the port contract

---

*For data flow details see `docs/SYSTEM-B-DATA-FLOW.md`.*
*For session history see `main_aqsingle/docs/ECC/PROGRESS.md`.*
