# Atlas: tracker_loop

**Source file:** `modules/cycles/__init__.py`
**Region:** lines 1965–3443 (the tracker dispatch loop inside `process()`)
**AQ pass (EXCLUDED):** lines 3468–4106
**Transferdata feed (in scope, System A):** lines 4163–4304

---

## 1. Source Boundaries

| Boundary | Lines | Description |
|---|---|---|
| `process()` signature + globals | 1965–1971 | Function entry; `global` declaration |
| Early-exit / preamble | 1972–2015 | `i < 36` guard; `timeskip`; CROSS compute; `tandem` rollover; `to_remove_tracker.clear()` |
| **§A — tracker `for` loop (main dispatch)** | 2043–3431 | `for index, j in enumerate(tracker):` |
| DataDetailTable "tracker" call | **3433** | `DataDetailTable(LatestData, history, orders, CROSS, i, point, "tracker")` — **IN SCOPE** |
| Deferred cleanup of `to_remove_tracker` | 3437–3443 | `for j in to_remove_tracker: tracker.remove(j)` |
| **AQ pass (EXCLUDED — System B)** | **3468–4106** | `orders_copy` loop; `AQfn_eth/btc`; `DataDetailTable(...,"AQlogic")` |
| Transferdata feed | 4163–4304 | `Transferdata`/`Transferdata2` fill (System A output) |

There is no named §B/§C boundary in the source comment style; the sub-sections are differentiated by which `j.cycle`/`j._for` guard they are under (see Route Dispatch Table below).

---

## 2. `process()` — Signature & Globals

```
def process(point, lastpoint, breach, sr: SRManager, lenght_data, awal, currency)
```

**Args:**
- `point` — dict with keys `i`, `c`, `o`, `h`, `l`, `macd`, `signal`, `bidaskdata`
- `lastpoint` — previous candle dict (same shape)
- `breach` — SR breach flag
- `sr` — `SRManager` instance
- `lenght_data` — int, total candle count
- `awal` — bool, first-call flag (unused in this region)
- `currency` — str, `"btcusd"` or other (used in AQ pass; also reaches `MRCEnd` indirectly)

**Returns:** `{}` for `i < 36`; otherwise returns implicitly `None` (caller ignores return value — output is via module globals `Transferdata`, `history`, `orders`, `LatestData`).

**`global` declaration (line 1966–1971) — all names written by this function:**

```
tandem, tandem_mdl, tandem_pdl,
status, C1, C2, C3, C4, C5, C6, default, last_twin1, PdH2nd,
BBB_Short_P2_flag, BBB_NNC31ST, TP_Next_flag, last_tandem, last_cross, Start_Caproute,
to_remove_tracker, C5_RR, CB_Flag, CAP_RR, Start_RRcaproute, MaxCap_number, bidask, prevCross,
LatestData, C3CapNum, C3CapStart, bidaskprev, TPAction, ActiveC5_RR, XXAQPpre, XXAQPpost, XXAQP,
SSData, MagrouteData, SvA, FrA, MagRouteGlobal, AQglobal
```

---

## 3. Preamble (lines 1972–2041)

| Line | Action |
|---|---|
| 1977–1978 | `if point['i'] < 36: return {}` — warm-up guard |
| 1979 | `i = point['i']` |
| 1980 | `timeskip = (xlabels[i] in 2023-12-22 17:01 … 2023-12-24 16:59)` — holiday skip |
| 1988 | `CROSS = cross(lastpoint, point)` — compute cross type |
| 1991–1992 | `if CROSS != False: last_cross = CROSS` |
| 1993–2004 | **Tandem rollover:** if `tandem` is set, copy `C5→C1`, reset `C2–C5` to `default`, clear tandem flags, set `last_tandem = C7_C2` |
| 2015 | `to_remove_tracker.clear()` — **must run before the loop** |
| 2016 | `insertnewcap = False` |
| 2017–2018 | `if CROSS: tracker.addCross(CROSS, False)` |

---

## 4. Tracker Dispatch Loop — §A (lines 2043–3431)

```python
var_dhistorymag = ""
for index, j in enumerate(tracker):
    ...
```

**Key invariant:** `tracker` is mutated during iteration (`tracker.append`, `tracker.insert`). Items to remove are staged in `to_remove_tracker` and only removed **after** the loop (line 3437–3443). `tracker.insert(index+1, ...)` places items immediately after the current element so they ARE visited in the same pass.

### 4.1 Route Dispatch Table

Each `if` block is checked for every tracker element on every candle. The blocks are **not** mutually exclusive `elif` chains — they are sequential `if` statements, so multiple blocks may fire per element per candle.

| Guard | Lines | Route name | Trigger condition |
|---|---|---|---|
| `j.action == BUY and j.isDone() and 'tp' in j.data` | 2058–2061 | BUY→TP transition | Completed BUY that has a TP target |
| `j.action == TP and j.isDone()` | 2062–2098 | TP cleanup | Completed TP; fires MISC_MAG_TP/VALID_BBS special cases |
| `j._for == BUY_ON_NEXT_1ST_CROSS and j.cycle == MISC_C4_DELAY_BUY` | 2100–2106 | C4 delay void | BBB test on pdl |
| `j._for == C3_MISC_TP_ROUTE and j.cycle == MISC_C3_BUY` | 2115–2135 | C3 TP route | CROSS in sC triggers close or next-TP tracker |
| `j._for == BBB_DETECTION` | 2137–2154 | BBB detection | BBB fn test; closes MISC_C4_IMM orders |
| `j._for == BUY_CAPACITY_ROUTE` | 2157–2186 | cap_route init/update | Dispatches to `PrepCap()`; may insert cap track |
| `j.cycle == MISC_C4_CAP_BUY and j._for == BUY_ON_1ST_CROSS` | 2189–2282 | CapBuy 1stC | Tracks TpPdL min/max during 1stC approach; on isDone() decides TpPdL number and inserts `MISC_CAP_BUY` track |
| `j._for == TP_ON_NEXT_NEXT_NEXT_NEXT_2ND_CROSS and j.cycle == MISC_CAP_BUY` | 2287–2941 | **mag_route / cap_route progression** (largest block) | Multi-phase cross counter logic: n2ndC → n1stC → nn2ndC → nn1stC → nnn2ndC → nnn1stC → nnn2ndC; accumulates TpPdL active status and forks to MISC_MAGROUTE / MISC_MAGROUTE_MAIN |
| `j.cycle == MISC_RR_F02 and j._for == TP_ON_NEXT_NEXT_2ND_CROSS` | 2943–3008 | **f02_f03 route — F02RR** | Calls `F02RRTrack()`; may append mag-TP order; fires `TPAction`; calls `DoubleTrack()` for renewal |
| `j.cycle == MISC_STP_F03 and j._for == TP_ON_NEXT_1ST_CROSS` | 3009–3059 | **f02_f03 route — F03STP** | Calls `F03STPTrack()`; fires `TPAction`; calls `entryRMS`/`magentry` open; calls `DoubleTrack()` |
| `j.cycle == MISC_HITFN_F03 and j._for == TP_ON_NEXT_NEXT_2ND_CROSS` | 3063–3121 | **f02_f03 route — F03HIT** | Calls `F03HITTrack()`; fires `TPAction`/`FSA`; calls `DoubleTrack()` |
| `j.cycle == MISC_MAGROUTE and j._for == TP_ON_NEXT_2ND_CROSS` | 3124–3220 | **mag_route — MAGROUTE** | Cross-counter accumulates PdH/MdH; on isDone()+sC: spawns `MISC_MAGROUTE_MAIN` and appends to `CapRoute`; calls `DoubleTrack()` |
| `j.cycle == MISC_MAGROUTE_MAIN and j._for == TP_ON_NEXT_NEXT_NEXT_NEXT_NEXT_2ND_CROSS` | 3230–3415 | **mag_route — MAGROUTE_MAIN** | Main MR progression; calls `Magroute()`; fires orders/TPAction via `AQMag()`; calls `MRCEnd()` at lines 3347, 3364, 3370; calls `DoubleTrack()` |

### 4.2 MISC_CAP_BUY Multi-Phase Cross Progression (lines 2287–2941)

This is the largest single block. The cross-phase state machine is driven by `j.data['CrossCap']` counters (`fC`, `sC`) rather than `j.fcrosses`/`j.scrosses` (the fcrosses/scrosses approach is commented out in the source).

**Phase sequence:**

```
n2ndC range   : signal < macd, CROSS not in sC, sC==0        → accumulate MdH/PdH highs
n2ndC         : CROSS in sC, sC==0                            → set nPdL/TpPdL keys 4/6/6a/7; mark n2ndC cross; fork CROSS==.1 (purple5 → TpPdL5) vs others (BBS/CBP decision → activate TpPdL 1/1a/2/3/4/5/6/7/8/9/10); if no Active status found → to_remove + reset Start_Caproute
n1stC range   : signal > macd, CROSS not in fC, fC==1         → accumulate nPdL lows for keys 4/6/6a
n1stC         : CROSS in fC, fC==1 → fC=2                    → multi-fork: CROSS==-1 → TpPdL 4/6 fork to MISC_MAGROUTE; else: CBSPdL<=nPdL→TpPdL8; else TpPdL7; for keys 5/6a/10 → magroute n1stC with RR or non-RR path; for key 1a → SA/BA/FSA entry type
nn2ndC range  : signal > macd, CROSS not in fC, fC==2         → accumulate nnPdL/nnMdH highs
nn2ndC        : CROSS in sC, sC==1 → sC=2                     → set TpPdL keys 2/3; record nn2ndC cross
nn1stC range  : signal > macd, CROSS not in fC, fC==2 range   → accumulate nnPdL/TpPdL 2/3 lows
nn1stC        : CROSS in fC, fC==2 → fC=3                     → for keys 2/3 Active → MISC_MAGROUTE+TP_ON_NEXT_2ND_CROSS
nnn2ndC range : j.fcrosses==2 and j.scrosses==2               → accumulate nnnPdH/MdH
nnn2ndC       : CROSS in sC, fcrosses==2, scrosses==3         → set PdLMag keys RR_TpPdL/nnnPdL
nnn1stC range : fcrosses==2, scrosses==3                       → accumulate RR_TpPdL/nnnPdL lows
nnn1stC       : CROSS in fC, fcrosses==3, scrosses==3 → fC=?  → set nnnnPdH
nnnn2ndC range: fcrosses==3, scrosses==3                       → accumulate nnnnPdH
nnnn2ndC done : j.isDone()                                     → to_remove
```

### 4.3 MRCEnd System-A Call Sites (MUST PRESERVE)

Three calls inside `MISC_MAGROUTE_MAIN` block:

| Line | Context | Call |
|---|---|---|
| **3347** | `Data_order['exit'] == True`: `TPAction.append(...)` | `MRCEnd(j.data['Last_MP'], j.data['MP'], orders, TPAction, CROSS, j.id)` — controls `cMP` in TPAction |
| **3364** | `CROSS in sC`, `LatestData` row creation | `MRCEnd(j.data['Last_MP'], j.data['MP'], orders, TPAction, CROSS, j.id, RRPZ)` — sets `MRnum` column |
| **3370** | `CROSS in fC`, `LatestData` row creation | same as 3364 |

These three calls are the **only MRCEnd call sites that stay in scope**. The AQ-pass calls at lines 4043 and 4096 are in the EXCLUDED region.

### 4.4 d_history / var_dhistorymag Accumulation

`var_dhistorymag` is a string local to the candle (`""`  at 2042). Each route block appends to it via `dhistory(var_dhistorymag, fragment)`. At the end of the loop iteration (line 3427–3430):

```python
if index == len(tracker) - 1:
    if var_dhistorymag != "":
        var_dhistorymag2 = var_dhistorymag.split("$")[0]
        d_history.append((i, f"{var_dhistorymag2}"))
```

This fires only on the **last** tracker element. The `$` sentinel is used to strip id suffixes before appending to `d_history`.

### 4.5 DoubleTrack Pattern (cap_route renewal)

Called in four route handlers: `MISC_RR_F02` (line 2992), `MISC_STP_F03` (line 3040), `MISC_HITFN_F03` (line 3087), `MISC_MAGROUTE` (line 3205), `MISC_MAGROUTE_MAIN` (line 3401).

Guard used everywhere:
```python
DoubleTrack(i, j, status, CROSS, j.data, point, sr) 
    if CROSS in fC and j.data['MP'] >= 0 
       and (j.data['MP'] < 3 or MaxCap_number != 3 and j.data['CapRoute'] != 'double')
    else {'DeleteTrack': False, 'data': j.data, 'capinsert': False, 'magC5insert': False}
```

If `trackInsert['capinsert'] == True`: generates `newid = str(uuid4())+":"+xlabels[i].strftime('%Y%m-%d%H-%M%S:')`, calls `trackActive_delOldDoubleCap(newid)`, inserts `Track(newid, MISC_C4_CAP, BUY_CAPACITY_ROUTE, ...)` — **uuid4 used here** (one of the 14 mc_id sites).

If `trackInsert['magC5insert'] == True`: generates `idmagC5 = str(uuid4())+":"+xlabels[i].strftime('%Y%m-%d%H-%M%S:')`, inserts `Track(idmagC5, MISC_MAGROUTE, TP_ON_NEXT_2ND_CROSS, ...)`.

---

## 5. DataDetailTable "tracker" Call (line 3433 — IN SCOPE)

```python
DataDetailTable(LatestData, history, orders, CROSS, i, point, "tracker")
```

- Executed **after** the main `for` loop body but **before** `to_remove_tracker` cleanup.
- Uses `LatestData` (accumulated during loop), `history`, `orders`, current `CROSS`, index `i`, `point`.
- The `"tracker"` flag selects the tracker branch inside `DataDetailTable`. This is System-A output — do not confuse with the `"AQlogic"` branch at line 4106 (EXCLUDED).

---

## 6. to_remove_tracker Cleanup (lines 3437–3443)

```python
for j in to_remove_tracker:
    tracker.remove(j)
```

Removes all elements staged during the loop. This is the **only** safe place to remove: removing during the `enumerate` loop would corrupt `index`.

---

## 7. AQ Pass — EXCLUDED Region (lines 3468–4106)

**STOP at line 3467.** The AQ pass begins at line 3468:

```python
TPAction = [item for item in TPAction if item['orders'] is not None]  # line 3468
orders_copy = orders.copy()                                           # line 3469
for o in orders_copy:                                                 # line 3470
    ...
    DataDetailTable(None, history, orders, CROSS, i, point, "AQlogic")  # line 4106
```

This block is **System B** (aqsingle.py territory). Do NOT port into `new_main_crypto`.

Note: `TPAction` itself IS in scope (it is mutated throughout the tracker loop at lines 2082, 2086, 2965, 2975, 3029, 3082, 3301, 3347, etc.) and must be faithfully maintained up to line 3467. The filter at line 3468 (`TPAction = [item for item in TPAction if item['orders'] is not None]`) is the first statement of the excluded region and must NOT be ported.

---

## 8. State Read / Written

### Module Globals Read During Tracker Loop

| Global | Direction | Notes |
|---|---|---|
| `tracker` | R+W | Iterated; `.append()`, `.insert()`, `.remove()` mutated |
| `to_remove_tracker` | R+W | Cleared at 2015; appended throughout; iterated at 3437 |
| `orders` | R+W | Read for MRCEnd/DoubleTrack; mutated by `open()` and `close()` calls |
| `TPAction` | R+W | Appended throughout; read by `MRCEnd()`; filtered at 3468 (excluded) |
| `history` | R | Read by DataDetailTable, Transferdata |
| `LatestData` | R+W | Accumulated by `LatestData.extend([...])` inside loop |
| `Transferdata` | W | Written at lines 4163–4254 |
| `Transferdata2` | W | Written at lines 4272–4304 (date-gated) |
| `d_history` | W | Appended at 3430 |
| `MagrouteData` | R+W | `MC` incremented at 2207; `MR` zeroed at 2208 |
| `MagRouteGlobal` | R+W | Updated via `global_manager_core.set_MagRouteGlobal()` |
| `Start_Caproute` | R+W | Set True/False in cap-route handlers |
| `Start_RRcaproute` | R+W | Set in cap-route handlers (commented out in most places) |
| `MaxCap_number` | R+W | Set to 3 in MAGROUTE/MAGROUTE_MAIN when MP==3 |
| `C3CapStart` | R+W | Set in MAGROUTE/MAGROUTE_MAIN |
| `C5_RR` | R+W | Set in MAGROUTE/MAGROUTE_MAIN |
| `ActiveC5_RR` | W | Set False when MaxCap |
| `CB_Flag` | W | Set True when RRCap in j.data |
| `BBB_Short_P2_flag` | W | Set True in BBB_DETECTION handler |
| `status` | R | Read in cap-route guards; not written in this region |
| `C2`, `C3`, `C4`, `C5` | R | Read by `DoubleTrack()`, `PrepCap()`, `new_capC52mag()` |
| `sr` | R | Passed to `DoubleTrack()`, `PrepCap()`, `new_capC52mag()`, `MagRoute()` |
| `xlabels` | R | `xlabels[i]` for timestamps throughout |
| `var_dhistorymag` | local | Reset each candle at 2042; scope is within `process()` call |

### Per-Candle Locals (not persisted)

- `CROSS` — result of `cross(lastpoint, point)`
- `insertnewcap` — bool (set False at 2016, never set True in current code)
- `var_dhistorymag` — string accumulator
- `MagCrossType` — string (MAGROUTE_MAIN block)
- `magroute`, `MAG_DATA`, `Datatmp`, `Datatmpcap`, `trackInsert`, `Data_order` — dicts (local to each `if` block)

---

## 9. External Dependencies

| Called From | Function | Defined In |
|---|---|---|
| preamble | `cross(lastpoint, point)` | `modules/cross.py` |
| preamble | `tracker.addCross(CROSS, ...)` | `modules/types.py` — Tracker class |
| BUY/TP handlers | `open(i, route, price, cycle, ...)` | local function `__init__.py` |
| BUY/TP handlers | `close(i, id, price, ...)` | local function `__init__.py` |
| cap-route | `PrepCap(i, j, status, CROSS, data, point, isDone)` | local function `__init__.py` |
| cap-route | `misc.C4Buy.new_capC52mag(status, CROSS, C3, C4, sr, time_str, type)` | `modules/cycles/misc/C4Buy.py` |
| MISC_C4_CAP_BUY | `misc.C4Buy.Lowest(time_str, point, val, t, field)` | `modules/cycles/misc/C4Buy.py` |
| MISC_C4_CAP_BUY | `misc.C4Buy.Highest(point, val, field)` | `modules/cycles/misc/C4Buy.py` |
| MISC_CAP_BUY / MISC_MAGROUTE | `misc.C4Buy.BBS(...)` | `modules/cycles/misc/C4Buy.py` |
| MISC_CAP_BUY | `misc.C4Buy.tableinfo(...)` | `modules/cycles/misc/C4Buy.py` |
| MISC_CAP_BUY | `misc.variables.MAGROUTE_DATA(status, data, point, CROSS, key, type)` | `modules/cycles/misc/variables.py` |
| MISC_CAP_BUY | `trackActive(id)` | local function `__init__.py` |
| MISC_CAP_BUY | `trackActiveTpPdL(time_str, key)` | local function `__init__.py` |
| MISC_CAP_BUY | `magObj(id, data)` | local function `__init__.py` |
| MISC_CAP_BUY (n1stC) | `misc.C4Buy.magnetic_route(cross_type, point, key, data)` | `modules/cycles/misc/C4Buy.py` |
| MISC_CAP_BUY (n1stC) | `EntryLogType(AQ, MP)` | local function `__init__.py` |
| MISC_RR_F02 | `F02RRTrack(i, j, fcrosses, scrosses, data, point, CROSS, isDone)` | local function `__init__.py` |
| MISC_RR_F02 | `DoubleTrack(i, j, status, CROSS, data, point, sr)` | local function `__init__.py` |
| MISC_STP_F03 | `F03STPTrack(...)` | local function `__init__.py` |
| MISC_STP_F03 | `EntryInF03(Datatmp, MP)` | local function `__init__.py` |
| MISC_HITFN_F03 | `F03HITTrack(...)` | local function `__init__.py` |
| MISC_MAGROUTE | `DoubleTrack(...)` | local function `__init__.py` |
| MISC_MAGROUTE_MAIN | `MagCrossDef(CROSS, signal_state, data)` | local function `__init__.py` |
| MISC_MAGROUTE_MAIN | `Magroute(i, j, point, CROSS, data, MagCrossType, magroute)` | local function `__init__.py` |
| MISC_MAGROUTE_MAIN | `AQMag(magroute)` | local function `__init__.py` |
| MISC_MAGROUTE_MAIN | `MRCEnd(pMP, cMP, orders, TPAction, CROSS, id, RRPZ=None)` | local function `__init__.py` lines 1928–1962 |
| MISC_MAGROUTE_MAIN | `transform_string_magcross(MagCrossType, field)` | local function `__init__.py` |
| MISC_MAGROUTE_MAIN | `trackActive_delOldDoubleCap(newid)` | local function `__init__.py` |
| post-loop | `DataDetailTable(LatestData, history, orders, CROSS, i, point, "tracker")` | local function `__init__.py` |
| Transferdata | `generate_fake_data(time_str, prev_time, interval_minutes)` | local function `__init__.py` |
| Transferdata | `misc.C4Buy.tableTransfer(...)` | `modules/cycles/misc/C4Buy.py` |
| Transferdata | `misc.C4Buy.tableTransferCombine(...)` | `modules/cycles/misc/C4Buy.py` |
| Transferdata2 | `generate_fake_data2(...)` | local function `__init__.py` |
| Transferdata2 | `misc.C4Buy.tableTransfer2(...)` | `modules/cycles/misc/C4Buy.py` |

---

## 10. `MRCEnd` Function Spec (lines 1928–1962)

```
def MRCEnd(pMP, cMP, orders, tpaction, cross, id, RRPZ=None) -> int
```

**Behavior:**
1. If `RRPZ is not None`: return `cMP - 4` immediately.
2. Count `ordercnt` = number of entries in `orders` where `order['data']['id_mag'] == id`.
3. Count `tpactcnt` = number of entries in `tpaction` where `tpact['id_mag'] == id`.
4. If `pMP != cMP`:
   - If `ordercnt != tpactcnt and ordercnt > tpactcnt`: return `pMP`
   - Else: return `cMP`
5. Else (`pMP == cMP`): return `cMP`.

**System-A call sites (IN SCOPE):** 3347, 3364, 3370.
**System-B call sites (EXCLUDED):** 4043 (inside AQ pass orders_copy loop), 4096 (FSA-ID branch).

---

## 11. Exclusion Edges — Exact Lines

| Edge | Line | Stop / Skip reason |
|---|---|---|
| AQ pass start | 3468 | `TPAction = [item ... if item['orders'] is not None]` — first AQ-pass line |
| AQ pass end | 4106 | `DataDetailTable(None, history, orders, CROSS, i, point, "AQlogic")` |
| `AQfn_eth` / `AQfn_btc` calls | 3522 (inside AQ pass) | System B — do not port |
| `PrePostRange(i)` inside AQ pass | 3579 (inside AQ pass) | System B |
| `SingletonAQtimeConfig` reference | inside AQ pass | System B |
| `misc.aqsingle.AQlogic(...)` | inside AQ pass | System B |
| `DataDetailTable(... "AQlogicAC" ...)` | inside AQ pass | System B |
| `DataDetailTable(... "AQlogicAO" ...)` | inside AQ pass | System B |
| `MRCEnd()` at 4043, 4096 | inside AQ pass | AQ-pass calls — excluded |
| `C4Buy.AQfn_eth` / `AQfn_btc` (C4Buy.py:423–461) | referenced from AQ pass | DEAD in System-A scope |

---

## 12. Faithful-Port Risks

### R-1: Tracker Mutation During Iteration
`tracker` is a list-like object iterated with `enumerate`. `tracker.append()` adds beyond the current slice; `tracker.insert(index+1, ...)` adds immediately after current element and IS visited in the same pass. `tracker.remove(j)` is deferred. Any port MUST replicate this exact mutation semantics — do not use iterator invalidation-safe copies.

### R-2: Sequential `if` Blocks (Not `elif`)
All route guards (`if j.cycle == X`, `if j._for == Y`, etc.) are **independent `if` statements**, not an `elif` chain. Multiple blocks can fire for the same tracker element in the same candle. The order of firing matches the source line order exactly.

### R-3: `CrossCap` vs `fcrosses`/`scrosses`
The MISC_CAP_BUY block uses `j.data['CrossCap']['fC']` and `j.data['CrossCap']['sC']` counters, NOT `j.fcrosses`/`j.scrosses`. The commented-out code uses `j.fcrosses`/`j.scrosses` (dead code). Port must use `CrossCap` dict.

### R-4: `var_dhistorymag` Fires Only on Last Element
The d_history append at 3427–3430 is guarded by `if index == len(tracker) - 1`. If `tracker` length changes during the loop (inserts/appends), `len(tracker)` reflects the post-mutation length. This means the d_history write can fire at a different element than expected if inserts happen after the current position.

### R-5: uuid4 Sites Inside Loop
`str(uuid4())+":"+xlabels[i].strftime('%Y%m-%d%H-%M%S:')` is generated at multiple sites inside the loop (DoubleTrack capinsert and magC5insert branches, cap-route `new_capC52mag` renew path). These are non-deterministic per run; `mc_id` in output will differ across runs — this is expected (spec says modulo mc_id).

### R-6: `tracker.insert(index+1, ...)` vs `tracker.insert(0, ...)`
Two distinct insert positions are used:
- `tracker.insert(index+1, ...)` — after current element (most common)
- `tracker.insert(0, ...)` — at front of tracker (used in MISC_MAGROUTE n2ndC→MISC_MAGROUTE_MAIN path, line 3180, and cap-route TpPdL-9 path line 2421)

The `0` vs `index+1` choice is load-bearing for the iteration order on subsequent candles.

### R-7: `DataDetailTable("tracker")` Runs Before `to_remove_tracker` Cleanup
The call at line 3433 sees the full LatestData accumulated by the loop AND the pre-cleanup orders/tracker state. The cleanup at 3437–3443 happens after. Port must preserve this ordering.

### R-8: `timeskip` Variable
Defined at 1980 but not used in the tracker loop itself (used in status-machine section after Transferdata). No action needed inside the tracker loop region, but the variable must exist for later sections.

### R-9: `var_dhistorymag` String Format
The `dhistory()` helper concatenates fragments. The split at `"$"` is used to strip the route id (`${j.id}`) before writing to `d_history`. Port must replicate `dhistory()` helper exactly.

### R-10: MRCEnd RRPZ Fast-Path
When `RRPZ=True` (line 3267: `RRPZ = True if magroute != None and 'RRPZ' in magroute and magroute['RRPZ'] == True else None`), `MRCEnd` returns `cMP-4` immediately, bypassing all order counting. This branch affects the `MRnum` column value in LatestData rows.

### R-11: `insertnewcap` Flag
Set to `False` at 2016. The commented-out code at 4121–4123 would have used it for a final cap insert. Current live code never sets it to `True` — it is dead state. Port as dead state (initialize, never read in live paths).

---

## 13. Transferdata Feed (lines 4163–4304 — System A Output)

Two separate Transferdata lists are filled per candle after the AQ pass:

**`Transferdata` (lines 4163–4260):** Always active (`if True:`). Fill logic:
1. If `Transferdata` is empty → `IndexError` caught → `tableTransfer(...)` (null row).
2. If previous entry was not exactly `xlabels[i] - 1 minute` → `generate_fake_data(...)` fills gap.
3. Routing:
   - Both `LatestData[-1]['time']` and `history[-1]['i']` match `xlabels[i]` → `tableTransferCombine(history[-1], LatestData[-1], orders[-1])` (the "tracker row" with cross + aq data combined)
   - Only `history[-1]['i']` matches → `tableTransferCombine(history[-1], None, orders[-1])`
   - Only `LatestData[-1]['time']` matches → `LatestData[-1]` appended directly
   - Neither matches → `tableTransfer(...)` (null row)

**`Transferdata2` (lines 4272–4304):** Date-gated to `2023-07-02T17:00:00`–`2023-07-14T17:00:00` only (legacy diagnostic, effectively dead for June-2026 data).

**Risk:** The `Transferdata` branch decision depends on `LatestData[-1]['time']` and `history[-1]['i']` both being present and non-empty. If either list is empty at this point, the `IndexError` catch fires and a null row is emitted. Port must replicate the try/except IndexError pattern.

---

*Spec written against: `reference_main_crypto2/modules/cycles/__init__.py` — READ-ONLY golden reference. Do not edit the reference.*
