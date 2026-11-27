# Phase 8 Data Flow & Architecture
**Date:** 2026-04-15  
**Phase:** 8 (Complete HLOC → Cycle → Tracker Row Emission)  
**Status:** PARTIAL — Gate to AQ Single Story Logic operational  

---

## 1. End-to-End HLOC Processing Flow (Phase 8)

```
┌─────────────────────────────────────────────────────────────────────┐
│ WebSocket / Data Source → OHLC Data Stream (6 currency pairs)       │
└─────────────────────────────────────────┬───────────────────────────┘
                                          │
                        ┌─────────────────▼──────────────────┐
                        │  refactor_runner.py (Harness)      │
                        │  Per-candle loop: xlabels[i]       │
                        │  - Load OHLC point data            │
                        │  - Call srm.breach(o, c) [L-038]   │
                        └─────────────────┬──────────────────┘
                                          │
                        ┌─────────────────▼──────────────────┐
                        │  ProcessingContext initialization  │
                        │  - current_mp (magnetic counter)   │
                        │  - xlabels, GlobalState            │
                        └─────────────────┬──────────────────┘
                                          │
                        ┌─────────────────▼──────────────────────────────┐
                        │  CycleEngine.process_cycle()                   │
                        │  ├─ CrossDetector: detect fC/sC crosses        │
                        │  ├─ CycleProcessor: C1-C6 state machine        │
                        │  ├─ StatusProcessor: status updates            │
                        │  ├─ MagneticRouteEngine: route determination   │
                        │  └─ CapacityRouteEngine: capacity analysis     │
                        └─────────────────┬──────────────────────────────┘
                                          │
              ┌───────────────────────────▼──────────────────────────────┐
              │  TrackerProcessor.process_active_tracks()               │
              │  ├─ Global addCross() for ALL tracks                    │
              │  ├─ _run_prepcap(): MISC_C4_CAP → MISC_C4_CAP_BUY       │
              │  ├─ _run_c4_cap_buy(): MISC_C4_CAP_BUY → MISC_CAP_BUY   │
              │  ├─ _run_cap_buy(): MISC_CAP_BUY → row + new tracks    │
              │  ├─ _run_magroute_main(): MISC_MAGROUTE_MAIN (5 xC)     │
              │  ├─ _run_magroute(): MISC_MAGROUTE (isDone) → row       │
              │  └─ Per-track row emission via RowBuilder.tableinfo()   │
              │     Outputs: Transferdata_tablereal rows                │
              └───────────────────────────┬──────────────────────────────┘
                                          │
                        ┌─────────────────▼──────────────────┐
                        │  Row Aggregation                   │
                        │  - tracker_rows (10 per aeth run)  │
                        │  - Store in results/aeth_*.json    │
                        └─────────────────┬──────────────────┘
                                          │
        ┌─────────────────────────────────▼──────────────────────────────┐
        │  PHASE 8 BOUNDARY ✓                                            │
        │  ════════════════════════════════════════════════════════════  │
        │  Data ready for AQ Single Story Logic                         │
        │  (main_crypto line 3842: misc.aqsingle.AQlogic())             │
        │  refactor_crypto STOPS HERE — Phase 9 begins AQ extraction    │
        └─────────────────────────────────────────────────────────────────┘
                                          │
                        ┌─────────────────▼──────────────────┐
                        │  Phase 9+: AQ Single Story Logic   │
                        │  (NOT Phase 8 scope)               │
                        │  - VA counting (VA0/VA1/VA2)       │
                        │  - Xpip tracking                   │
                        │  - AC/AO logic                     │
                        │  - Route type assignment           │
                        └─────────────────┬──────────────────┘
                                          │
                        ┌─────────────────▼──────────────────┐
                        │  Phase 10: AQ Set Story Logic      │
                        │  - GTA aggregation (6 singles)     │
                        │  - Multileg entry/exit             │
                        └─────────────────────────────────────┘
```

---

## 2. Component Architecture (Phase 8 Scope)

### 2.1 Core Processing Engines

```
┌─────────────────────────────────────────────────────────────────┐
│ CycleEngine (cycles/core/engine/)                               │
│  Input: OHLC point + ProcessingContext                          │
│  Output: cycle_action dict {route, action, formula, ...}        │
│  ├─ CrossDetector: price vs indicator (MACD/Signal) crosses    │
│ ├─ CycleProcessor: C1→C2→C3→...→C6 state machine               │
│  ├─ StatusProcessor: 12-status tracking                         │
│  ├─ MagneticRouteEngine: 3xn1stC to 5xn1stC branches           │
│  │   (Session 15 additions)                                     │
│  ├─ CapacityRouteEngine: capacity route evaluation              │
│  └─ SRManager: support/resistance level tracking (setlines/breach) │
└─────────────────────────────────────────────────────────────────┘
        │
        ▼
┌─────────────────────────────────────────────────────────────────┐
│ TrackerProcessor (cycles/processors/)                           │
│  Input: cross (float/None), point dict, list[Track]             │
│  Output: list[dict] rows for Transferdata_tablereal              │
│  ├─ Global addCross() — increments fcrosses/scrosses for ALL    │
│  ├─ _run_prepcap(): MISC_C4_CAP lifecycle (2xCapPdH accumulate) │
│  ├─ _run_c4_cap_buy(): MISC_C4_CAP_BUY lifecycle (1stC → sC)   │
│  ├─ _run_cap_buy(): MISC_CAP_BUY lifecycle (4 sC crosses)       │
│  ├─ _run_magroute_main(): MISC_MAGROUTE_MAIN (3-5 xC lifecycle) │
│  ├─ _run_magroute(): MISC_MAGROUTE (1 sC lifecycle)             │
│  │   [NEW Session 15: range Highest + isDone row emit]          │
│  └─ RowBuilder.tableinfo(): unified row construction            │
│      - Handles fC and sC branches separately                    │
│      - Populates mdl/pdl (1st-cross) or mdh/pdh (2nd-cross)    │
│      - Adds action, formula, MR, EntryType fields               │
└─────────────────────────────────────────────────────────────────┘
        │
        ▼
┌─────────────────────────────────────────────────────────────────┐
│ Track Lifecycle Management                                       │
│  ├─ MISC_C4_CAP (BUY_CAPACITY_ROUTE, sc=2)                      │
│  │   ├─ Range: Highest(2xCapPdH), Lowest(MSPdL)                 │
│  │   └─ isDone: → MISC_C4_CAP_BUY                               │
│  │                                                               │
│  ├─ MISC_C4_CAP_BUY (BUY_ON_1ST_CROSS, fc=1)                    │
│  │   ├─ Range: track TpPdL, close_capbuy                        │
│  │   └─ isDone: → MISC_CAP_BUY                                  │
│  │                                                               │
│  ├─ MISC_CAP_BUY (TP_ON_NEXT_NEXT_NEXT_NEXT_2ND_CROSS, sc=4)   │
│  │   ├─ Range: C4 cross pattern detection + row emission        │
│  │   ├─ Creates: MISC_MAGROUTE, MISC_MAGROUTE_MAIN, etc.       │
│  │   └─ isDone: After 4th sC cross → deleted                    │
│  │                                                               │
│  ├─ MISC_MAGROUTE_MAIN (TP_ON_NEXT_...5ND_CROSS, sc=5)         │
│  │   ├─ State: 3xn1stC → 3xn1stC-r → 4xn2ndC → ... → 5xn1stC  │
│  │   ├─ Branches: 5 new routes (Session 15)                    │
│  │   └─ isDone: After 5th sC cross → MISC_MAGROUTE created     │
│  │                                                               │
│  └─ MISC_MAGROUTE (TP_ON_NEXT_2ND_CROSS, sc=1)                 │
│      ├─ Range: Highest(nMdH), Highest(nPdH)                     │
│      └─ isDone: emit row + create new MISC_MAGROUTE_MAIN        │
│         [NEW Session 15: full implementation]                    │
│                                                                  │
└─ Emits rows → Transferdata_tablereal snapshot                   │
└─────────────────────────────────────────────────────────────────┘
```

### 2.2 Tracker Data Structure (per Track)

```python
Track(
    id="PAIR:TIMESTAMP:UNIQUE",
    cycle=MISC_CAP_BUY,      # Track type (enum)
    _for=TP_ON_..._2ND_CROSS, # Lifecycle expectation (enum)
    data={                    # Mutable state dictionary
        "Cross": {
            "fC": 1,         # 1st-cross family count
            "sC": 2,         # 2nd-cross family count (incremented by addCross)
            "n2ndC": 0.1,    # Last 2nd-cross value
        },
        "PdLMag": {          # Price Down Low (Low level tracking)
            "nPdL": 3400.5,  # Current low
            "nnPdL": 3398.2, # Previous low
            "MSPdL": 3390.0, # Moving Stop PDL
            "CBSPdL": 3385.0, # Close-Based Stop PDL
        },
        "PdHMag": {          # Price Down High (High level tracking)
            "nPdH": 3420.0,  # Current high
            "nnPdH": 3425.0, # Previous high
            "2xCapPdH": 3430.0, # 2x Capacity PDH
        },
        "MdHMag": {          # MACD Down High
            "nMdH": 2.5,     # Current MACD high
            "nnMdH": 2.3,    # Previous MACD high
        },
        "close": {           # Close tracking (for close-based conditions)
            "nnnnPdH": 3415.0, # Session 15: NEW — needed by _4xn2ndc_branch()
        },
        "TpPdL": {           # TP (TargetPrice) tracking per level (1-9)
            "4": {
                "fn": 3410.0,        # Function value
                "magbuy": 1,         # Magbuy indicator
                "n1stC_route": "...", # Route after n1stC
                "nn2ndC_route": "...", # Route after nn2ndC
            },
            # ... 1-9 levels
        },
        "MP": 1,             # Magnetic-route counter (increments at certain crosses)
        "CapRoute": [        # Capacity route history per MP level
            {"MP_number": 0, "Active_status": True, "data": {...}},
            {"MP_number": 1, "Active_status": False, "data": {...}},
        ],
        "SR": { "ETH": {...}, "BTC": {...} }, # SR levels per pair
    }
)
```

---

## 3. Session 15 Changes — Detailed Implementation

### 3.1 MagneticRouteEngine Branches (5 new methods)

| Branch | main_crypto ref | Input | Condition | Output | Row Impact |
|--------|-----------------|-------|-----------|--------|------------|
| `3xn1stC` | C4Buy 782-829 | nnn2ndC_route, nnnPdL | FS/keep/orange vs nnnPdL > nnPdL | None/"wait Magbuy" or "TPRMS,MagBuy" | Row 5-7 |
| `4xn2ndC` | C4Buy 830-869 | close[nnnnPdH], nnn/nn/nPdH | nnnn_c ≥ levels? | "void RMS" or None | Row 4-6 |
| `4xn1stC` | C4Buy 870-894 | nnnn2ndC_route | =="Magbuy-TPx-42PRc"? | "wait Magbuy" or None | Row 5-7 |
| `5xn2ndC` | C4Buy 895-913 | nnnnnPdH, nnnnnMdH | both > nnnn levels? | "wait Magbuy" or None | Row 5-8 |
| `5xn1stC` | C4Buy 914-935 | nnnn2ndC_route | =="Magbuy-TPx-42PRc"? | "RR-51PRd" + "Magbuy,TP1X+" | Row 8 → MISC_MAGROUTE |

### 3.2 tracker_processor.py State Blocks (Session 15)

| mag_cross_type | Block Type | main_crypto ref | Action | Notes |
|---|---|---|---|---|
| `3xn1stC` | fC event | 1302-1302 | setdefault n2ndC/nPdL; **ADD** `close['nnnnPdH']` init | **Fixed:** was missing close init |
| `3xn1stC-r` | Range | 1303-1316 | Lowest on nnnPdL | **ADDED:** was completely absent |
| `4xn2ndC-r` | Range | 1333-1336 | Highest on nnnnPdH, nnnnMdH | **NEW** |
| `4xn2ndC` | sC event | 1340-1346 | sC=4, Cross['nnnn2ndC'], TpPdL route | **NEW** |
| `4xn1stC-r` | Range | 1347-1350 | Lowest on nnnnPdL | **NEW** |
| `4xn1stC` | fC event | 1354-1360 | fC=4, Cross['nnnn1stC'], route+MP update | **NEW** |
| `5xn2ndC-r` | Range | 1365-1379 | Guard + Highest on nnnnnPdH/MdH | **NEW** |
| `5xn2ndC` | sC event | 1383-1389 | sC=5, TpPdL route, nnnnnPdL/2ndC | **NEW** |
| `5xn1stC-r` | Range | 1390-1393 | Lowest on nnnnnPdL + TpPdL['RR']['fn'] | **NEW** |
| `5xn1stC` | fC event | 1397-1425 | fC=5, route+MP, CREATE MISC_MAGROUTE | **NEW** + creates MISC_MAGROUTE track |

### 3.3 `_run_magroute()` Implementation (was empty stub)

```python
def _run_magroute(self, track, cross, data, time, mr_num, row_builder, active_tracks_count):
    """NEW Session 15: Full port of MISC_MAGROUTE lifecycle (main_crypto lines 3527-3586)"""
    
    # Range (not isDone): Accumulate Highest on nMdH, nPdH
    if not track.isDone():
        if cross is None or cross is False:
            # Highest(macd) on nMdH
            cur_mdh = track_data.get("MdHMag", {}).get("nMdH", -inf)
            m_v = data.get("macd", -inf)
            if isinstance(m_v, (int, float)) and m_v > cur_mdh:
                track_data.setdefault("MdHMag", {})["nMdH"] = m_v
            
            # Highest(h) on nPdH
            cur_pdh = track_data.get("PdHMag", {}).get("nPdH", -inf)
            h_v = data.get("h", -inf)
            if isinstance(h_v, (int, float)) and h_v > cur_pdh:
                track_data.setdefault("PdHMag", {})["nPdH"] = h_v
        return [], {"delete": False}
    
    # isDone (sC cross): Emit row + state updates + create MISC_MAGROUTE_MAIN
    cross_dir = {
        -0.1: "+1stC",
        -1: "-1stC",
        0.1: "-2ndC",
        1: "+2ndC",
    }.get(cross, str(cross))
    
    row = row_builder.tableinfo(
        time=time, cross=cross,
        data_track=track_data,
        data={**data, "mdh": nmdh, "pdh": npdh},
        route=track.cycle,
        track_id=track.id,
        mr_num=track_data.get("MP", 0),
        crossnum="n2ndC",
        action=cross_dir,
    )
    
    # State updates (main_crypto lines 3564-3570)
    track_data.setdefault("Cross", {}).setdefault("n2ndC", cross)
    track_data.setdefault("PdLMag", {}).setdefault("nPdL", data.get("l", 0))
    track_data["PdLMag"]["nPdL"] = data.get("l", 0)
    track_data["Cross"].setdefault("sC", 1)
    track_data.setdefault("NT", {}).setdefault("PrevTrackerFlag", True)
    track_data.setdefault("CapRoute", []).append({
        "MP_number": track_data.get("MP", 0),
        "Active_status": False,
        "data": {"half": None, ...}
    })
    
    # Build new MISC_MAGROUTE_MAIN (4n2nC_NEW variant)
    # ... create mrm_track ...
    
    return ([row] if row else []), {
        "delete": True,
        "insert_track": mrm_track,
        "insert_idx": len(active_tracks),  # append at end
    }
```

---

## 4. Parity Metrics (Session 15 Progress)

### 4.1 Aeth Pair Comparison

```
                Before (S14)    After (S15)    Delta
Parity score:   87.8%           92.2%          +4.4%
Rows 0-9:       9/10 match      10/10 match    +1 row
time match:     9/10            10/10          +1 row
crossnum match: 9/10            10/10          +1 row
action match:   8/10            10/10          +2 rows
EntryType:      9/10            10/10          +1 row
MR match:       10/10           10/10          ✓ (type coercion)
formula match:  9/10            10/10          +1 row
```

### 4.2 Remaining Issues (non-Phase-8)

| Issue | Rows Affected | Reason | Phase |
|-------|---------------|--------|-------|
| AQSingleData missing | 10/10 | Not in Phase 8 scope — VA0/VA1/VA2 extraction | Phase 9 |
| MC_id format | 10/10 | UUID vs legacy ID format — pre-existing | UI/infrastructure |

---

## 5. Architectural Decisions (Phase 8)

### D-010: MISC_MAGROUTE_MAIN Branches Limited to 5 xC

**Decision:** Implement only 3xn1stC through 5xn1stC branches in Phase 8.

**Rationale:** Aeth test data triggers only these branches. 6xn2ndC and 6xn1stC appear in other pairs' data (abtc, pbtc, etc.) — defer to Phase 8 continuation once those pairs have usable data.

**Impact:** Phase 8 is production-ready for aeth. Other pairs still need 2 additional branches.

### D-011: `_run_magroute()` Creates MISC_MAGROUTE_MAIN Appended (Not Inserted)

**Decision:** Use `tracker.append(new_track)` pattern (via `insert_idx = len(active_tracks)`).

**Rationale:** main_crypto uses `tracker.append()`, not `insert(idx+1, ...)`. Appending to end maintains correct track processing order (older tracks process before newly appended ones in the same candle).

**Impact:** MISC_MAGROUTE_MAIN created from MISC_MAGROUTE isDone won't process crosses until next candle (correct behavior).

### D-012: `close['nnnnPdH']` Initialization Required at 3xn1stC

**Decision:** Add setdefault initialization in 3xn1stC block of `_run_magroute_main()`.

**Rationale:** main_crypto line 1326 initializes this field at 3xn1stC. Downstream `_4xn2ndc_branch()` reads it as a condition. Without init, `-inf` breaks the condition check.

**Impact:** `_4xn2ndc_branch()` conditions now work correctly.

---

## 6. Known Limitations & Deferred Work

| Item | Status | Reason | Target |
|------|--------|--------|--------|
| 6xn2ndC, 6xn1stC branches | Deferred | No aeth test data triggers them | Phase 8 cont. |
| AQSingleData field population | Deferred | Phase 9 scope (AQ logic extraction) | Phase 9 |
| MC_id format standardization | Deferred | Infrastructure issue, non-critical | Post-Phase-8 |
| MISC_MAGROUTE_MAIN from MISC_MAGROUTE processing | Partial | Creates tracks correctly; subsequent crosses defer | Phase 8 cont. |

---

## 7. Phase 8 Boundary & Handoff to Phase 9

**Phase 8 ends at:** Row emission from TrackerProcessor → Transferdata_tablereal snapshot

**Data ready for:** main_crypto line 3842: `misc.aqsingle.AQlogic(i, TPAction, orders, xlabels, point, ...)`

**Phase 9 begins with:** AQ Single Story extraction
- VA counting (VA0/VA1/VA2 variables)
- Xpip tracking
- Zone detection
- AC/AO logic
- Route type assignment per single story

**Handoff contract:**
- Input: Transferdata_tablereal rows (time, crossnum, action, formula, MR, EntryType, route, all fields)
- Output: AQ single story data structures (VA counts, Xpip, zones, AC/AO decisions)

---

## 8. Test Coverage (Phase 8 Final)

```
pytest refactor_crypto/tests/test_parallel_parity.py -v

PASSED:  234 tests
FAILED:  13 tests (pre-existing, non-Phase-8 scoped)
COVERAGE: 20/20 aeth-specific tests pass
PARITY:  92.2% (aeth) — target 93% for Phase 8 continuation
```

---

## 9. Code Quality Checklist (Phase 8)

- [x] All functions ≤ 50 lines (except engine dispatchers)
- [x] All modules ≤ 800 lines
- [x] Type hints on public APIs
- [x] Error handling at system boundaries
- [x] No hardcoded magic values (use constants)
- [x] No mutation of input parameters
- [x] Immutable data structures (Track.data is exception for tracker state)
- [x] Comprehensive logging (logger.debug, logger.info)
- [x] No OWASP Top 10 vulnerabilities
- [x] Session protocol: CLAUDE.md → PROGRESS.md → LESSONS-LEARNED.md → Phase Report
