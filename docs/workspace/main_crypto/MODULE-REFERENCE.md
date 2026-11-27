# System A — Module & Script Reference

> HISTORICAL / SUPERSEDED (2026-11-12): written for the old Mac oasus_dev layout; current entry points: docs/workspace/START-HERE.md and prompt/NEXT-SESSION-MASTER-PROMPT.md

**Last Updated:** 2026-06-11  
**Code root:** `main_crypto/`  
**Import shim:** `refactor_crypto/` (always delegates to `main_crypto`)

---

## Entry Points

| Script | Path | Purpose |
|--------|------|---------|
| Production launcher | `main_crypto/run.py` | Async `TradingSystemApp` wrapper (live deployment path) |
| May 2025 A→B pipeline | `pipeline_runs/may_2025_A_to_B/run_a_to_b_may2025.py` | Cold-start parity runner (primary dev entry) |
| Reference baseline gen | `pipeline_runs/may_2025_A_to_B/run_orginal_main.py` | Generates `{pair}_orginal_main.csv` from legacy orginal_main |
| Parity CLI | `main_crypto/tests/compare_5col_coldstart.py` | 5-col cold-start comparison vs reference CSV |
| Pytest | `main_crypto/tests/` | Unit + integration tests |

---

## core/

| Module | Class / symbol | Function |
|--------|----------------|----------|
| `core/engine/cycle_engine.py` | `CycleEngine` | Main per-candle orchestrator; processor chain |
| `core/engine/processing_context.py` | `ProcessingContext` | Candle + SR + index bundle passed to processors |
| `core/config.py` | config constants | Runtime configuration |
| `core/exceptions.py` | exception types | Engine errors |

---

## cycles/state/

| Module | Class | Function |
|--------|-------|----------|
| `cycle_state.py` | `CycleStateManager` | C1–C6 lifecycle buckets (`start`, `end`, mdl/mdh/pdl/pdh) |
| `global_state.py` | `GlobalState` | Thread-safe aggregated globals (tandem, cap flags, row arrays) |
| `status_tracker.py` | `StatusTracker` | Status transition history |

---

## cycles/processors/

| Module | Class | Function |
|--------|-------|----------|
| `status_processor.py` | `StatusProcessor` | C1→C6 status machine; exposes `current_mp` (MR) |
| `cross_processor.py` | `CrossProcessor` | Cross bookkeeping on cycle state |
| `hardcode_processor.py` | `HardcodeProcessor` | HC AO/AC hardcode tracks |
| `tandem_processor.py` | `TandemProcessor` | Tandem MDL/PDL pairing logic |
| `tracker_processor.py` | `TrackerProcessor` | Shim re-export → `tracker/_core.py` |
| `row_builder.py` | `RowBuilder` | `tableinfo`, `patch_mr_close`, row formatting |
| `companion_tppdl.py` | enrichment fns | Copy TpPdLnum/time to companion rows |
| `cross_code_mapper.py` | `CrossCodeMapper` | Nx crossnum generation (`2xn2ndC`, …) |

### cycles/processors/tracker/ (decomposed TrackerProcessor)

| File | Mixin | Legacy region | Responsibility |
|------|-------|---------------|----------------|
| `_core.py` | `TrackerProcessor` | main loop | Public API, track iteration, PrepCap dispatch |
| `_constants.py` | flags | — | `_FC`, `_SC`, feature toggles |
| `_cap_handlers.py` | `CapHandlersMixin` | PrepCap, RestartCap | Cap-buy lifecycle, sling qualify |
| `_magroute_builders.py` | `MagrouteBuildersMixin` | variables.py FO2/FO3 | `_make_fo2_rr_data`, `_make_fo3_stp_data`, `_stp_hit_c5_valid`, `_compute_f03_stp_hit` |
| `_magroute_main.py` | `MagrouteMainMixin` | 3n–6n handlers | MISC_MAGROUTE_MAIN cross handlers |
| `_magroute.py` | `MagrouteMixin` | outer magroute | MISC_MAGROUTE secondary routes |
| `_f02_rr.py` | `F02RRMixin` | `F02RRTrack` | MISC_RR_F02 n1stC/n2ndC; `_resolve_rr_pdl_ms_cbs` |
| `_f03_route.py` | `F03RouteMixin` | `F03STPTrack`, Hit-F03 | STP/HIT F03 terminal branches |
| `_row_emitters.py` | `RowEmittersMixin` | Site A–E | Companion row emission sites |

---

## cycles/strategies/

| Module | Key symbols | Function |
|--------|-------------|----------|
| `route_engine.py` | `MagneticRouteEngine`, `mr_field_value` | Port of `C4Buy.magnetic_route` |
| `magnetic_strategies.py` | C5 guards, magroute rules | `should_start_c5_magnetic`, route helpers |
| `capacity_strategies.py` | cap route logic | Capacity buy/short decisions |
| `c3_strategies.py` … `c5_strategies.py` | cycle-specific | C3/C4/C5 pattern helpers |
| `misc_strategies.py` | utilities | Shared misc helpers |

---

## cycles/validators/

| Module | Function |
|--------|----------|
| `cycle_validator.py` | Cycle transition validation |
| `sling_validator.py` | Sling qualify (C3/C4 MDL vs SR) |
| `twin_validator.py` | Twin pattern validation |
| `f02_f03_validator.py` | F02/F03 route validation |
| `bbb_validator.py` | BBB short pattern |

---

## cycles/models/

| Module | Classes | Function |
|--------|---------|----------|
| `cycle_models.py` | `CycleState`, `CycleData` | Typed C1–C6 structure |

---

## cycles/hardcode/

| Module | Function |
|--------|----------|
| `hc.py` | Hardcode AO/AC definitions |

---

## indicators/

| Module | Function |
|--------|----------|
| `cross.py` | `cross()`, `cross_pure()`, `reset_cross_state()` |
| `base_indicator.py` | `writeRequiredProperties`, MACD/Signal EMA state |
| `calculators/macd_calculator.py` | MACD computation |
| `calculators/signal_calculator.py` | Signal line computation |
| `secondary_indicators.py` | Secondary indicator helpers |

---

## trading/

| Module | Function |
|--------|----------|
| `tracking/tracker_manager.py` | Global `tracker` singleton, `TrackerManager` |
| `tracking/track_factory.py` | Track object construction |
| `tracking/track_processor.py` | Low-level track mutations |
| `tracking/track_validator.py` | Track data validation |
| `models/f02_models.py` | F02 data structures |
| `models/capacity_models.py` | `CapacityData` |
| `models/route_models.py` | Route decision models |
| `models/order_models.py` | Order payloads |

---

## types_setup/

| Module | Function |
|--------|----------|
| `enums/cycle_enums.py` | `MISC_*` cycle constants, cross labels |
| `enums/action_enums.py` | `TP_ON_NEXT_*` trigger enums |
| `enums/track_enums.py` | `Track`, `Tracker` types |
| `enums/status_enums.py` | Status codes |
| `managers/sr_manager.py` | `SRManager` — support/resistance lines |
| `managers/global_manager.py` | Global type helpers |
| `managers/time_config.py` | Time window config |
| `constants.py` | Shared numeric constants |
| `models/*.py` | Pydantic/dataclass models for tracks, orders, state |

---

## utils/

| Module | Function |
|--------|----------|
| `helpers.py` | `get_xlabels`, `PrePostRange` |
| `calculations.py` | Math helpers |
| `formatters.py` | String/number formatting |
| `validators.py` | Input validation |

---

## refactor_crypto/ (shim layer)

Every module follows the pattern:

```python
"""Shim — delegates to main_crypto.X."""
from main_crypto.X import Y
__all__ = ["Y"]
```

**Why it exists:** Pipeline and tests import `refactor_crypto.*` for stable paths while implementation evolves in `main_crypto/`.

**Exceptions (native in refactor_crypto):**

| Module | Notes |
|--------|-------|
| `aq/engines/aq_single_engine.py` | System B engine (used in A→B pipeline) |
| `aq/orders/accumulator.py` | Order accumulation for B boundary |
| `aq/processors/*` | AQ processors (B domain) |

---

## tests/ (selected)

| Test file | Covers |
|-----------|--------|
| `compare_5col_coldstart.py` | Parity CLI + baseline report |
| `test_5col_coldstart.py` | Parity harness structure tests |
| `test_stp_hit_c5_dual_sentinel.py` | STP-hit c5 when CBSPdL < MSPdL (ref[298]) |
| `test_f02_rr_pdl_ms_cbs_resolve.py` | Mag-F02 MSPdL/CBSPdL sentinel resolution |
| `test_magroute_track_active.py` | Stale track cleanup |
| `test_f03_signed_crossnum.py` | F03 +1stC/+2ndC crossnum |
| `test_mr_close_lifecycle.py` | MR1END/MR2END/MCEND |
| `test_prepcap_restart_cap.py` | PrepCap RestartCap |
| `test_magc5_double_guard.py` | C5 phantom guards |

Run all:

```bash
cd /Users/nurdin/Documents/SERVER_OASUS/oasus_dev
python -m pytest main_crypto/tests/ -q --ignore=main_crypto/tests/test_parallel_parity.py
```

---

## logs/

| File | Function |
|------|----------|
| `logs/trading_system.py` | Legacy logging config (deployment) |

---

## Related docs

- [ARCHITECTURE.md](ARCHITECTURE.md) — layers and OOP
- [VARIABLES-AND-STATE.md](VARIABLES-AND-STATE.md) — track dict keys
- [INTEGRATION.md](INTEGRATION.md) — A→B→C boundaries
- [cycles/processors/tracker/README.md](cycles/processors/tracker/README.md) — tracker mixin detail
