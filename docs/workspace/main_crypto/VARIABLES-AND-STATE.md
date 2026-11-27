# System A — Variables, State & Track Data

**Last Updated:** 2026-06-11  
**Purpose:** Reference for nested dict keys on tracks, global flags, and row fields.

---

## 1. Global Flags (GlobalState)

Legacy monolith globals ported to dataclass groups in `global_state.py`:

| Legacy name | Dataclass field | Meaning |
|-------------|-----------------|---------|
| `Start_Caproute` | `capacity_route.start_caproute` | Allow cap-route initiation |
| `Start_RRcaproute` | `capacity_route.start_rr_caproute` | RR cap route active |
| `MaxCap_number` | `capacity_route.max_cap_number` | Max cap index (0–3) |
| `C5_RR` | `capacity_route.c5_rr` | C5 RR mode flag |
| `ActiveC5_RR` | `capacity_route.active_c5_rr` | Active C5 RR |
| `Cap_RR` | `capacity_route.cap_rr` | Cap RR flag |
| `CB_Flag` | `capacity_route.cb_flag` | Cap-buy flag |
| `C3CapStart` | `c3_capacity.c3_cap_start` | C3 cap start allowed |
| `C3CapNum` | `c3_capacity.c3_cap_num` | C3 cap counter |
| `tandem` | `tandem.tandem` | Tandem mode active |
| `TPAction` | `trading.tp_action` | Pending TP close actions |
| `to_remove_tracker` | `trading.to_remove_tracker` | Tracks marked for deletion |
| `last_cross` | `core.last_cross` | Previous cross float |
| `status` | `core.status` | Current cycle status (5=C3, 7=C4, 9=C5) |

Access via `GlobalState.get_instance()` or injected reference in pipeline.

---

## 2. Cycle Status Codes

| status | Cycle | Description |
|--------|-------|-------------|
| 0–4 | C1–C2 | Early cycle phases |
| 5 | C3 | Third cycle — sling/twin patterns |
| 7 | C4 | Fourth cycle — capacity routes |
| 9 | C5 | Fifth cycle — magnetic routes |
| 11–12 | C6 | Sixth cycle — extended patterns |

`StatusProcessor` advances status; `TrackerProcessor` reads `status` for DoubleTrack / cap insertion.

---

## 3. MISC_MAGROUTE_MAIN Track Data

Typical top-level keys on `track.data`:

```python
{
    "MP": int,                    # Magnetic route number 1–3
    "Last_MP": int,               # MP before last mutation
    "SR": dict,                   # Support/resistance snapshot
    "CapRoute": list,             # Active cap route labels
    "typeCap": str,               # "init" | "double" | ...
    "TpPdLData": dict,            # {TpPdL, type, ...} lineage metadata
    "TpPdLnum": str,              # Row label e.g. "6a", "C5"
    "RMSCode": str | None,        # Pending RMS order route
    "EntryType": str | None,
    "MS/CBS/TP-PdL": str | None,  # Display helper

    "PdLMag": {
        "nPdL": float,            # Running low
        "nnPdL", "nnnPdL", "nnnnPdL": float,  # Higher-order lows
        "MSPdL": float | inf,     # Magnetic support PdL threshold
        "CBSPdL": float | -inf,   # Cap-buy support PdL
        "C5_New": float | None,
        "time_nPdL": str | None,
    },
    "PdHMag": {
        "nPdH", "nnPdH", ... "nnnnnPdH": float,
        "2xCapPdH": float,
    },
    "MdHMag": { "nMdH", "nnMdH", ... "nnnnnMdH": float },
    "MdLMag": dict,

    "TpPdL": {
        "1": {"fn": float, "magbuy": 1|2, "n1stC_route": str, "status": str},
        "RR": {...},
        "C5_New": {"fn": float},
    },
    "Cross": {
        "fC": int, "sC": int,
        "n2ndC": float,
        "TpPdL": float,           # cross value when TpPdL-scoped
    },
    "MP-doublehit": { MP: {"doublehit": int} },
}
```

---

## 4. MISC_RR_F02 Track Data

Created by `_make_fo2_rr_data()` (`_f02_rr.py`) on 5xn2ndC `F024-52PRd`:

```python
{
    "MP": int,
    "AddMaxcap1": bool,
    "Final_TPFake": bool,
    "Void_F01_Check": bool,
    "RMSCode": str,
    "TpPdLData": dict,

    "RR_PdL": {
        "nPdL": float,            # Current low (updated each n1stC range)
        "pPdL": float,            # Previous PdL anchor (4th-order at insert)
        "MSPdL": float,           # Resolved from PdLMag when inf/-inf pair
        "CBSPdL": float,
        "C5_New": float | None,
        "nnPdL": float,           # Set at n2ndC
    },
    "RR_PdH": {
        "Short_PdH": float,
        "PdHMag_nPdH": float,
        "2xCapPdH": float,
        "nPdH", "nnPdH": float,
    },
    "RR_MdH": { "Short_MdH", "MdHMag_nMdH", "nMdH", "nnMdH" },
    "RR_TpPdL": {
        "R4": {"fn": float},      # Key varies: R1/R2/R4 by insert path
        "RR": {"fn": float, "magbuy": 1|2},
    },
    "RR_fn": bool,
    "Cross": {"n2ndC": float},
    "MP-doublehit": dict,
}
```

**RR-hit threshold resolution (`_resolve_rr_pdl_ms_cbs`):** When source `PdLMag` has `MSPdL=inf` AND `CBSPdL=-inf`, insert stores finite thresholds from accumulated `nPdL` + cap-buy sibling anchor (peth 18:15 fix).

---

## 5. MISC_STP_F03 Track Data

Created by `_make_fo3_stp_data(hit_key='RR-hit'|'hit_hit'|'mag_hit')`:

```python
{
    "MP": int,
    "RMSCode": str | None,
    "TpPdLData": dict,
    "CapRoute": list,
    "SR": dict,

    "PdLHit": {
        "pPdL": float,            # Anchor low at STP entry
        "nPdL": float | None,     # Updated on n1stC range
        "MSPdL": float | inf,
        "CBSPdL": float | -inf,
        "C5_New": float | None,
    },
    "PdHHit": {
        "Short_PdH": float,
        "nPdH": float,
        "2xCapPdH": float,
    },
    "MdHHit": { "Short_MdH", "nMdH" },
    "Cross": {
        "fC": int, "sC": int,
        "2ndCPNum": int,          # Double-hit counter for STP chain
    },
    "MP-doublehit": dict,
    "RR_TpPdL": { "R5": {"fn", "magbuy", "n1stC_route"} },  # After n1stC setup
}
```

**F03 STP-hit predicate** (`_stp_hit_c5_valid`):

Standard (ref `__init__.py:790-795`):

```python
(pdh >= MSPdL or pdh >= CBSPdL) and (n_pdl <= MSPdL or n_pdl <= CBSPdL)
```

**Dual-sentinel extension (peth ref[298] @ 20:24):** When both thresholds are finite and `CBSPdL < MSPdL` (signature of Mag-F02 `_resolve_rr_pdl_ms_cbs`), and `n_pdl <= p_pdl` with pdh_ok but n above both floors → treat as c5_ok for STPiv branch → `HITvSTPiv,TPRMS`.

Four-way branch → `HITvSTPv`, `HITivSTPv`, `HITvSTPiv`, `HITivSTPiv`.

---

## 6. MISC_HITFN_F03 Track Data

Similar to STP but uses `PdLHit` from `_make_fo3_hit_data()`; `_for = TP_ON_NEXT_NEXT_2ND_CROSS`.

---

## 7. Cross Variables on Track

| Key | Set when | Used for |
|-----|----------|----------|
| `Cross.fC` | n1stC family | First-cross counter (0→1→2…) |
| `Cross.sC` | n2ndC family | Second-cross counter |
| `Cross.n2ndC` | sC cross captured | Route routing |
| `Cross.2ndCPNum` | STP double-hit | STP terminal at 2 |
| `track.fcrosses` | `addCross()` | Object-level fC index |
| `track.scrosses` | `addCross()` | Object-level sC index |

Handlers gate on `(tFcNum, tScNum)` pairs matching legacy `F02RRTrack` / `F03STPTrack`.

---

## 8. Row Output Variables

| Column | Type | Rule |
|--------|------|------|
| `time` | str | Candle timestamp |
| `crossnum` | str | Display cross; Nx codes when mapper enabled |
| `action` | str | Business action string; may be empty for companion |
| `MR` | str | MP or `MR{n}END` / `MCEND` |
| `TpPdLnum` | str | From track lineage |
| `TpPdLtime` | str | Enriched by `companion_tppdl` |
| `MC_id` | str | `{uuid}:{timestamp}:` track id |
| `mdl,mdh,pdl,pdh` | float\|None | Populated per fC/sC branch in tableinfo |
| `EntryType` | str | e.g. `SA(o)-2` |
| `ExitType` | str | On close rows |
| `AQSingleData` | dict | System B attachment (pipeline only) |

---

## 9. Magnetic Route Keys (C4Buy port)

Used in `MagneticRouteEngine.determine_route()`:

| Key | Meaning |
|-----|---------|
| `route` | Primary route code (`F024`, `F021`, `RR`, …) |
| `2ndAction` | Secondary action (`RR`, `FS`, …) |
| `magexit` | Whether to close magnetic orders |

`tDataRR` overlay passed to route engine:

```python
{
    "PdLMag": {"MSPdL", "nPdL", "CBSPdL"},
    "TpPdL": {"R1": {"fn", "magbuy"}},
}
```

---

## 10. Action String Catalog (common)

| Action | Context |
|--------|---------|
| `MagBuy` | Magnetic buy entry |
| `TPMagBuy,RMS` | TP + mag buy + RMS |
| `to F02RMS` | Insert MISC_RR_F02 |
| `HITivSTPiv,TPRMS,toF03STP` | RR→STP F03 chain |
| `HITvSTPiv,TPRMS,toF03Hit` | RR→Hit F03 chain |
| `ResetValid,RR` | Valid reset, RR cap |
| `ResetValid,RR,TPFS` | Reset + TP full close |
| `ResetInvalid,waitRMS,TPFS` | Invalid + wait RMS |
| `Nothing` | No action (n2ndC hold) |
| `FS` | Full stop / skip |
| `RMS,to F02RMS` | RMS + F02 insert |
| `HITivSTPv,TPRMS` | STP Pv close with MR end |
| `HITvSTPiv,TPRMS` | STP iv hit close |

---

## 11. Enums Quick Reference

**cycle_enums.py:** `MISC_MAGROUTE_MAIN`, `MISC_RR_F02`, `MISC_STP_F03`, …

**action_enums.py:** `TP_ON_NEXT_1ST_CROSS`, `TP_ON_NEXT_2ND_CROSS`, `TP_ON_NEXT_NEXT_2ND_CROSS`, `BUY_CAPACITY_ROUTE`, …

**track_enums.py:** `Track` dataclass, `Tracker` list wrapper.

---

## 12. Inf / Sentinel Values

| Value | Usage |
|-------|-------|
| `inf` | Unset MSPdL upper bound |
| `-inf` | Unset CBSPdL lower bound |
| `None` | Missing optional field |

RR-hit with raw `inf/-inf` always evaluates as HIT at insert; resolution at Mag-F02 insert fixes peth 18:15 STP branch.

STP-hit with resolved finite thresholds where `CBSPdL < MSPdL` uses extended c5 rule (see section 5 above).

See [ARCHITECTURE.md](ARCHITECTURE.md) for where these are read/written.
