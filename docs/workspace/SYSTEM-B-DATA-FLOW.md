# System B — AQ Single Story Data Flow

**Last updated:** 2026-05-18 (Session 52 / Phase B20)
**Package:** `main_aqsingle/`

---

## 1. End-to-End Data Path

```
                  SYSTEM A (main_crypto)
┌────────────────────────────────────────────────────────┐
│  CycleEngine processes one HLOC candle                  │
│  → TrackerProcessor emits one or more tracker rows      │
│    Each row has: action, route, mc_id, mr, tppdlnum,    │
│                  tppdltime, aqnum, close, open, time    │
└──────────────────────┬─────────────────────────────────┘
                       │ Kafka: aq_single_input
                       │ (CSV in test: reference_static_data_aqsingle/)
                       ▼
                  SYSTEM B (main_aqsingle)
┌────────────────────────────────────────────────────────┐
│  OrdersAccumulator (per pair, stateful)                 │
│  ├── _open(norm, ts)  — registers a new order           │
│  ├── tpaction.append() — registers TP event             │
│  └── _close(norm, ts) — removes closed order            │
│                                                         │
│  build_aq_data(idx) → {orders: [...], tpaction: [...]}  │
│  build_process_orders(aq_data, norm, idx)               │
│    → None  (if no TP event this candle)                 │
│    → {OA: {...}, CA: {...}}  (if TP event)              │
│                                                         │
│  AQSingleEngine.process(                                │
│    row, dataindex, xlabels, time_config,                │
│    process_orders, aq_data, aq_num, timestamp,          │
│    tmp_orders                                           │
│  ) → snapshot dict (copy of engine._state)             │
└──────────────────────┬─────────────────────────────────┘
                       │ aqsingledata snapshot
                       │ Kafka: aq_single_output
                       ▼
                  SYSTEM C (future)
                  AQ Set Story aggregator
```

---

## 2. Row Classification and Accumulator Routing

Each tracker row is classified by `compare_output.py::_intercept_ref_row()` (test harness)
or the equivalent production consumer:

| Row Type | Conditions | Accumulator Action |
|----------|-----------|-------------------|
| **Open** | `entrytype` present | `acc._open(norm, ts)` |
| **TP** | `"TP" in action` | `acc.tpaction.append(...)` |
| **2ndC** | `"+2NDC" in action` | `acc.tpaction.append(...)` (TP semantics) |
| **RMS** | `"RMS" in action` | `acc._close(norm, ts)` |
| **MCEND** | `mr == "MCEND"` | `acc.tpaction.append(...)` + `acc._close(norm, ts)` |
| **MRXEND** | `mr == "MR{X}END"` | `acc.tpaction.append(...)` |
| **ResetInvalid** | `"RESETINVALID" in action` | `acc.tpaction.append(...)` |
| **to F0X** | `"TO F" in action`, no RMS/open | `acc.tpaction.append(...)` |
| **void+MCEND** | `action.startswith("void")` AND `mr=MCEND` | NO tpaction (silent) |
| **Combined** | e.g. `TPRMS,Magbuy` | TP on old order → RMS close → new _open |

**Critical ordering for combined rows** (L-117 / L-119):
- TP event on the OLD order is fired BEFORE the RMS close
- This ensures `build_process_orders` can see the order while it is still alive
- `process_orders` is built, engine fires, THEN the deferred close removes the order

---

## 3. Engine Input Construction

```
OrdersAccumulator.build_aq_data(idx) produces:
{
  "orders": [
    {
      "route": "...",
      "orderdata": {
        "OpenTime": "YYYY-MM-DD HH:MM:SS",
        "id_mag":   "uuid-...",
        "MRnum":    "1",
        "TpPdLData": {"TpPdL": "2", "time": "..."},
        ...
      }
    },
    ...
  ],
  "tpaction": [
    {
      "orders":    "TP_1x+_{id_mag}",
      "CloseTime": "YYYY-MM-DD HH:MM:SS",
      "cMP": 1,
      "lMP": 1,
      "id_mag": "uuid-..."
    },
    ...
  ]
}

OrdersAccumulator.build_process_orders(aq_data, norm, idx) produces:
  None   — when tpaction is empty (no TP event this candle)
  {
    "OA": { "route": "...", "orderdata": {...} },
    "CA": None   — or close-action dict
  }
```

The `process_orders` dict drives the AC/Zone3 path:
- `process_orders is not None` → `check_active_mrmc` can return `cMCEHit` / `MRE2nMR` / True
- `process_orders is None` → AO dispatch path may fire (see Section 5)

---

## 4. Engine Processing Sequence (one candle)

```
AQSingleEngine.process()
│
│ # 1. Detect zone offset
│ current_zone = VAProcessor.detect_zone_offset(timestamp)
│   → "PreZone"  (17:00–00:59)
│   → "PostZone" (01:00–16:59)
│
│ # 2. AO dispatch gate (aqsingle.py:2069-2073)
│ if should_ao(state, process_orders, tmp_orders):
│   if cCycle == "Z1.1":
│     aqh_shadow_hit(state, tmp_orders, zone)
│   egva_update(state, tmp_orders)
│   fpfa_hit(state, tmp_orders, timestamp)     ← AOFpfaProcessor
│   egva_hit(state, tmp_orders, zone, timestamp)
│   fra_hit(state, tmp_orders, zone, timestamp, pre_time, post_time)
│
│ # 3. AC trigger (aqsingle.py:ACCheck section)
│ if should_ac(state, process_orders):
│   fra_reach_check(state, process_orders, timestamp)
│   ac_exit(state, aq_data, timestamp)
│   ac_result = emit_ac(fra_hit_result, fpfa_hit_result)
│
│ # 4. PreTotal / PostTotal accumulation (aqsingle.py:VA counter section)
│ if state["cCycle"] is not None and state["DomainName"] is not None:
│   state["AQcnt"]["PreTotal"]  += aq_pre  (if PreZone)
│   state["AQcnt"]["PostTotal"] += aq_post (if PostZone)
│
│ # 5. VA counter initialization (first candle of new cycle)
│ if init_ccycle needed:
│   VAProcessor.init_ccycle(state, zone, timestamp)
│   VAProcessor.set_route_type(state)
│   VAProcessor.lock_ids(state, aq_data, orders, "New")
│
│ # 6. Zone dispatch by cCycle
│ Z0/Z1  → ZoneProcessor.zone02_check()
│            → Zone12Processor.zone12_check()   [if condition met]
│ Z1.1   → Zone12Processor.zone12_check()       [eGVA/Z6 path]
│ Z3     → Zone3Processor.zone3_check()
│ Z6     → Zone6Processor.zone6_check()
│
└── return dict(state)   ← snapshot, frozen copy
```

---

## 5. AO Dispatch Gate (D-053)

`process_orders is not None` → engine enters AC / Zone3 path (TP-driven).
`process_orders is None`     → engine enters AO dispatch (order-open-driven).

```
should_ao conditions (all must be True):
  1. process_orders is None
  2. len(tmp_orders) >= 1
  3. state["cCycle"] in {Z0, Z1, Z1.1, Z3, Z6}
```

AO dispatch call order (aqsingle.py:2070-2079):
```
Z1.1 path:
  FirstAQHShadowHit  → aqh_shadow_hit()   (aqsingle.py:1700-1714)
  FirstAOeGVA        → egva_update()      (aqsingle.py:1861-1865)
  FirstAOFpfaHit     → fpfa_hit()         (aqsingle.py:1716-1839) — via AOFpfaProcessor
  FirstAOeGVAHit     → egva_hit()         (aqsingle.py:1849-1859)
  FirstAOFrAHit      → fra_hit()          (aqsingle.py:1867-1935)

All other AO cycles (Z0/Z1/Z3/Z6):
  [same sequence, minus aqh_shadow_hit which is Z1.1-only]

AO result:
  emit_ao(fra_hit_result, fpfa_hit_result)
  → {"OA": bool, "CA": False}
```

---

## 6. Zone Check Branching

### Zone02Check (Z0/Z1) — ZoneProcessor

```
ZoneProcessor.zone02_check(state, process_orders, aq_data, tmp_orders, zone, timestamp)
│
├── check_active_mrmc(state, OA_order, CA_order, "OA") → None | "MRE2nMR" | "cMCEHit" | True
│
├── active_mrmc == "cMCEHit"  → Zone12Processor.reset_data_global(state, "cMCEHit", ts)
│                                → then Zone12Processor.zone12_check(...)
├── active_mrmc == "MRE2nMR"  → Zone12Processor.reset_data_global(state, "MRE2nMR", ts)
│                                → then Zone12Processor.zone12_check(...)
├── active_mrmc == True       → Zone12Processor.zone12_check(state, ..., zone, ts)
└── active_mrmc is None       → no action
```

### Zone12Check — Zone12Processor

```
Zone12Processor.zone12_check(state, process_orders, orders, zone, ts, active_mrmc_result)
│
├── Branch eGVA (Z6 active) → set state["cCycle"]="Z6", zone6 counters
├── Branch cMCEHit landing   → set state["cCycle"]="Z1", DomainName="cMCELanding"
├── Branch cMCELanding→Z1.1  → set state["cCycle"]="Z1.1", ...
├── Branch Z1/Z1.1 FSP init  → set state["cCycle"]="Z1", DomainName="FSP"
└── Branch Z1→Z0 reset       → VAProcessor.va2_check() → reset cycle
```

### Zone3Check — Zone3Processor

```
Zone3Processor.zone3_check(state, process_orders, orders, zone, ts)
│
├── Branch 1 (cMCEHit)     → reset_data_global(state, "cMCEHit", ts)
├── Branch 2 (MRE2nMR)     → reset_data_global(state, "MRE2nMR", ts)
└── Branch 3 (activeMRMC)  → ganti_fra: FrAProcessor.valid_fra_pre_check()
                              then advance Fpcnt / SVAcnt / DomainName
```

### Zone6Check — Zone6Processor

```
Zone6Processor.zone6_check(state, process_orders, orders, zone, ts)
│
├── PreZone Case1 (eGVA trigger) → set cCycle="Z1", reset eGVA counters
├── PostZone (eGVA exit)         → update DomainAQ.eGVA, set vGVAFlag
├── Z1.1 unconditional AQH       → reset cCycle="Z1.1", DomainName="AQH-SP"
└── Z6 continuation              → update eGVA.cid, increment counters
```

---

## 7. FpfaHit State Transitions (AOFpfaProcessor)

`fpfa_hit` classifies each order in `tmp_orders` and may transition `DomainName`:

```
For each order in tmp_orders where matchAOTS(order, timestamp) is True:

  NV classification:
    nv_validation() → "weak" | "strong" | "Ghost" | "noNV"
  IsoSafe classification (only when nv=="noNV"):
    iso_safe_validation() → "safefp" | "isoregfp"

  Branch matrix:

  nv=strong, iso=None:
    → DomainName="FpfaHR", GTAtype="GTA MR{mr}-FpFA{fp_cnt}", return True

  nv=weak, iso=None:
    cur_domain=="waitFpfaHR" → DomainName="FpfaHR", GTAtype="FpfaHR"
    else                     → DomainName="SvAFpZone", SVAcnt++

  nv=Ghost, iso=None:
    cur_domain=="cMCELanding"  → DomainName="SvAFpZone", SVAcnt++
    cur_domain in (SvAFpZone, FpfaHR) AND cur_mr==mr  → SVAcnt++ OR Fpcnt++
    cur_domain in (SvAFpZone, FpfaHR) AND cur_mr!=mr  → DomainName="FpfaHR", Fpcnt++
    cur_domain!="waitFpfaHR"   → DomainName="SvAFpZone", SVAcnt++
    else                       → DomainName="waitFpfaHR", SVAcnt++

  nv=noNV, iso in ("safefp"/"isoregfp"):
    [same Ghost branch matrix, with iso-conditional safefp→SvAFpZone path
     when cur_mr!=mr and iso=="safefp" and Xpip>=20]
```

---

## 8. Test-Harness Double-Engine-Call Pattern

The production system fires one Python function call per tracker row. The test harness
groups rows by timestamp and fires one engine call per candle-group. For rows where a
new order is opened AND pure-AO rows also exist in the same candle-group, the harness
fires a second engine call (AO path) after the first:

```
Candle group at timestamp T:
  Row A: "TPRMS,Magbuy"  (TP + RMS + new open)
  Row B: (pure AO row — no action, no entrytype)

Harness call sequence:
  1. first call:  process_orders=tpaction_result, tmp_orders=acc.orders, group_has_open=True
     → state advances through Zone3 / cMCELanding
  2. if cCycle=="Z3" AND DomainName in ("cMCELanding","waitFpfaHR") AND group_has_ao_rows:
     second call: process_orders=None, tmp_orders=acc.orders
     → fpfa_hit fires for the newly-opened order
```

This mirrors production where each Row A and Row B are separate invocations of
`AQSingleStory()`.

---

## 9. Reference Data Schema

```
reference_static_data_aqsingle/{pair}.csv columns:

  time          — candle timestamp "YYYY-MM-DD HH:MM:SS"
  action        — human-readable tracker event label (e.g. "MagBuy", "TPRMS,Magbuy")
  entrytype     — non-empty = new order opened (e.g. "MagBuy")
  mc_id         — 8-char UUID prefix of magnetic cycle
  mr            — MR number, "MCEND", "MR{X}END", or empty
  aqnum         — float, AQ counter
  tppdlnum      — TP/PDL level
  tppdltime     — TP/PDL time string
  route         — route type string
  close, open   — HLOC price
  aqsingledata  — Python dict literal: the golden reference state snapshot
```

The `aqsingledata` column is compared field-by-field against the engine snapshot in
`compare_output.py::compare_aq()`.

---

*For component ownership see `docs/SYSTEM-B-ARCHITECTURE.md`.*
*For session history see `main_aqsingle/docs/ECC/PROGRESS.md`.*
