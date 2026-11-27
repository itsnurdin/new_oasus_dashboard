# tracker/ — TrackerProcessor mixin package

> Last verified: 2026-11-12. Part of the OASUS workspace SSOT `docs/workspace/`: canonical in the hub repo `new_main_crypto`,
> mirrored into the other OASUS repos by `tools/workspace/sync_workspace_docs.py` (edit only in the hub). Historical module
> map of the legacy `main_crypto/` code (old workspace layout, not one of the five OASUS repos); this folder holds only this
> README. Current System A tracker loop: `<ROOT>/new_main_crypto/new_main_crypto/domain/tracker_loop.py`.

**Location:** `main_crypto/cycles/processors/tracker/`
**Created:** Session 93 (2026-06-11) — P3 structural refactor
**Replaces:** `tracker_processor.py` (was 4,793 LOC, single class)

`tracker_processor.py` is now a 9-line backward-compat shim:
```python
from main_crypto.cycles.processors.tracker._core import TrackerProcessor
```

## Module Map

| File | LOC | Contents |
|------|-----|---------|
| `__init__.py` | 4 | Re-exports `TrackerProcessor` |
| `_constants.py` | 22 | Module-level constants: `_FC`, `_SC`, feature flags |
| `_core.py` | 658 | `TrackerProcessor` class: `__init__`, `process_active_tracks`, mixin assembly |
| `_cap_handlers.py` | 1169 | `CapHandlersMixin`: `_run_prepcap`, `_run_c4_cap_buy`, `_run_cap_buy`, `_init_cap`, `_sling_qualify` |
| `_magroute_builders.py` | 660 | `MagrouteBuildersMixin`: guard checks, data builders, cross-code helpers |
| `_magroute_main.py` | 819 | `MagrouteMainMixin`: `_run_magroute_main` (complex magnetic route state machine) |
| `_magroute.py` | 197 | `MagrouteMixin`: `_run_magroute` (simple MISC_MAGROUTE handler) |
| `_f02_rr.py` | 548 | `F02RRMixin`: F02 RR track handlers |
| `_f03_route.py` | 577 | `F03RouteMixin`: `_run_stp_f03`, `_run_hitfn_f03`, hit/stp data builders |
| `_row_emitters.py` | 290 | `RowEmittersMixin`: `_emit_row_for_track`, `_emit_close_row`, `_detect_state_transitions`, `_emit_observation_row` |

## MRO

```python
class TrackerProcessor(
    CapHandlersMixin,
    MagrouteBuildersMixin,
    MagrouteMainMixin,
    MagrouteMixin,
    F02RRMixin,
    F03RouteMixin,
    RowEmittersMixin,
):
```

All `self.method()` calls resolve through MRO — no changes to method bodies.

## Parity status (2026-06-17, Session 118)

- **418/2 pytest** (`PYTHONPATH=. python -m pytest main_crypto/tests/ -q`) — 2 pre-existing
  global-tracker isolation failures (order-dependent, fix-independent)
- **May-2025 5-col (300 rows, vs reference_main_crypto):** peth 100 · **fxbtc 97.3** · **abtc 97.0** ·
  **fxeth 92.7** · **pbtc 87.1** · **aeth 83.3** · MR diffs **82** · TpPdLnum 96.8% · TpPdLtime 99.6% · crossnum 100%
- **`_magroute_main.py:216` (F-024):** the n1stC handler now ports the monolith `Magroute :1099-1106`
  RR-branch (`not _prev_active and magroute['2ndAction']=="RR"` → MP++ + insert MISC_MAGROUTE(RR,n2nC)
  + delete; `_is_rr_transition`/`skip_site_b_close` handle the row-MR + companion). fxeth 86.5→92.7,
  aeth 80.9→83.3, pbtc 86.7→87.1, peth held, MR 99→82, zero regression. TDD `test_f024_n1stc_rr_branch.py`.

### Session 118 change (F-022 — first faithful R-A fix)

- **`_f02_rr.py:726`** (F-022): the nn1stC-range branch (`_run_rr_f02_track`) was gated on `t_fc == 2`
  (porting typo) so the `Lowest` running-low on `RR_PdL['nnPdL']` never ran (`fcrosses == 1` during the
  range) → `nnPdL` frozen at its n2ndC seed → flipped the nn1stC fork (`ResetValid,RR` vs ref
  `ResetInvalid,to F03STP`). Fixed to `t_fc == 1` (== monolith `__init__.py:401` `tFcNum == 1`).
  Result: fxbtc 91.3→97.3, abtc 96.0→97.0, peth 100% held, global MR 125→106, zero regression. TDD:
  `main_crypto/tests/test_f02rr_nn1stc_range_lowest.py`. See finding F-022, `PHASE-B39-SESSION-118-REPORT.md`.
- **`_magroute_main.py:1217`** (F-023): the DoubleTrack capinsert now calls
  `self._magroute_prepare_cap_route_start(_new_cap_id)` (== monolith `:3409`
  `trackActive_delOldDoubleCap`) to mark older `MISC_C4_CAP` caps `invalidCap=True` before inserting the
  new 'double' cap — without it a stale cap (fxeth `0121-0900`) survived and promoted to a spurious
  key-3 MAGROUTE_MAIN. Result: fxeth 83.3→86.5, global MR 106→99, peth 100% held, zero regression. TDD:
  `test_f023_doubletrack_capinsert_invalidcap.py`. See finding F-023.
- **Deferred (blockers to 100%):** F-020 close-combine (gated on the AQ-position close pass
  `MRCEnd_data`) and the aeth/pbtc creation-timing roots. See `docs/ECC/findings/F-020-*` / `F-012-*` §S118.
- **`_f02_rr.py`:** `_resolve_rr_pdl_ms_cbs()` — dual-sentinel MSPdL/CBSPdL at Mag-F02 insert (peth 18:15)
- **`_magroute_builders.py`:** `_stp_hit_c5_valid()` — CBSPdL < MSPdL STP-hit extension (peth 20:24)

### Session 112 changes (FIX-11 + F-012 FIX 1)

- **`_core.py`** (FIX-11): companion (Site-B close) emission now guarded by `_main_row is not None`
  in the `is_magroute_main` block — suppresses a spurious AQlogicAC (MR=1) when a
  MISC_MAGROUTE_MAIN is deleted with `rows=[]` (C5_New DoubleTrack capinsert path). See L-183/L-184.
- **`_magroute_builders.py`** (F-012 FIX 1): added `_track_active_tppdl(check_key)` — port of ref
  `trackActiveTpPdL` (`__init__.py:1059`); True only when `check_key` is the SOLE Active TpPdL key
  across all MISC_CAP_BUY tracks.
- **`_cap_handlers.py`** (F-012 FIX 1): the CapBuy fC[-1] `CBSPdL<=nPdL` key-8 restart branch is now
  gated on `self._track_active_tppdl("8")` (ref `:2929`). Without it the branch over-fired and
  anchored MISC_MAGROUTE_MAIN to TpPdL key 8 ~40 min early. See L-186, finding F-012.
- **Remaining blocker:** MR (89.4%) — cross-depth/MP off-by-one from track-creation timing
  (F-012 FIX 2, deferred). See `docs/ECC/findings/F-012-*` + `PHASE-B38-SESSION-112-REPORT.md`.

## Known oversized methods (future P3 work)

- `_run_cap_buy` (~753 lines in `_cap_handlers.py`) — single method, can be split into named sub-steps
- `_run_magroute_main` (~799 lines in `_magroute_main.py`) — same
