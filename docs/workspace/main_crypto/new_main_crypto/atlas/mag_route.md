# Atlas: mag_route

**Module region:** `modules/cycles/__init__.py` lines 866–1673  
**Helper functions:** lines 866–1079  
**Core function:** `Magroute()` lines 1080–1672  
**Supporting helper called internally:** `F03()` lines 737–863  

---

## 1. Source File + Exact Line Ranges

| Region | File | Lines |
|--------|------|-------|
| Module-level constants | `modules/cycles/__init__.py` | 28–29 |
| Module-level globals | `modules/cycles/__init__.py` | 32–90 |
| `F03()` (called by Magroute) | `modules/cycles/__init__.py` | 737–863 |
| `AQMag()` helper | `modules/cycles/__init__.py` | 866–877 |
| `MagCrossDef()` helper | `modules/cycles/__init__.py` | 879–921 |
| `transform_string_magcross()` helper | `modules/cycles/__init__.py` | 923–943 |
| `EntryLogType()` helper | `modules/cycles/__init__.py` | 946–954 |
| `dhistory()` helper | `modules/cycles/__init__.py` | 956–967 |
| `trackActive()` helper | `modules/cycles/__init__.py` | 969–993 |
| `trackActive_delOldDouble()` helper | `modules/cycles/__init__.py` | 995–1019 |
| `trackActive_delOldDoubleCap()` helper | `modules/cycles/__init__.py` | 1022–1050 |
| `trackActiveTpPdL()` helper | `modules/cycles/__init__.py` | 1053–1065 |
| `checkTrackInitCapMag()` helper | `modules/cycles/__init__.py` | 1067–1077 |
| **`Magroute()`** main function | `modules/cycles/__init__.py` | 1080–1672 |

---

## 2. Public Functions / Classes

### 2.1 `AQMag(magroute)` — lines 866–877

**Signature:** `AQMag(magroute: dict) -> dict`

**Behavior:** Maps a magroute dict to a 4-key AQ-flag dict. Reads `magroute["AQ"]`
(may be None) and `magroute["orders"]` keys. Branch order:

1. If AQ is not None AND first order key contains `"BA-1X+"` → `entryTP1x = True`
2. elif first order key contains `"BA-2X+"` → `entryTP2x = True`
3. elif AQ contains any of `["BA","SA","BA-EA","SA-EA","FSA-EA"]` → `entry = True`
4. If AQ contains any of `["EA","BA-EA","SA-EA","FSA-EA"]` → `exit = True` (checked independently, not elif)

Returns: `{'entry': bool, 'exit': bool, 'entryTP1x': bool, 'entryTP2x': bool}`

**Non-obvious:** `exit` is set by a separate `if` (not `elif`), so it can be True simultaneously with `entryTP1x` or `entryTP2x`.

**State read:** none (no globals accessed).

---

### 2.2 `MagCrossDef(CROSS, cross_type, data)` — lines 879–921

**Signature:** `MagCrossDef(CROSS, cross_type: str, data: dict) -> str`

**Behavior:** Classifies the current cross into one of the `NxnXstC[-r]` strings used as `cross_num` in `Magroute()`. Returns a string from the set:

```
'n1stC-r', 'n1stC',
'2xn2ndC-r', '2xn2ndC', '2xn1stC-r', '2xn1stC',
'3xn2ndC-r', '3xn2ndC', '3xn1stC-r', '3xn1stC',
'4xn2ndC-r', '4xn2ndC', '4xn1stC-r', '4xn1stC',
'5xn2ndC-r', '5xn2ndC', '5xn1stC-r', '5xn1stC',
'6xn2ndC-r', '6xn2ndC', '6xn1stC-r'
```

**Boolean sub-expression used in EVERY branch (critical to replicate exactly):**

```python
True if (cross_type != 'NstC' and (cross_type == 'sama' and CROSS is False)) or cross_type == 'NstC' else False
```

This evaluates to `True` when either: (a) `cross_type` is explicitly the matching crossing type, OR (b) cross_type is 'sama' (coincident) and CROSS is Python `False` (not just falsy — exact identity).

**Branch order (evaluated top-to-bottom, first match wins):**

| Priority | Condition | Returns |
|----------|-----------|---------|
| 1 | 1stC-family boolean AND `CROSS not in fC` AND `data['Cross']['fC']` key absent OR == 0 | `'n1stC-r'` |
| 2 | `CROSS in fC` AND fC absent OR == 0 | `'n1stC'` |
| 3 | 2ndC-family boolean AND `CROSS not in sC` AND `data['Cross']['sC'] == 1` | `'2xn2ndC-r'` |
| 4 | `CROSS in sC` AND sC==1 AND `data['MP'] < 3` | `'2xn2ndC'` |
| 5 | 1stC-family boolean AND `CROSS not in fC` AND `data['Cross']['fC'] == 1` | `'2xn1stC-r'` |
| 6 | `CROSS in fC` AND fC==1 | `'2xn1stC'` |
| 7–20 | Same pattern repeated for sC/fC 2,3,4,5 | `'3x...'` through `'6xn1stC-r'` |

**Global reads:** `fC = (-.1, -1)`, `sC = (.1, 1)` (module constants, line 28–29).  
**Data reads:** `data['Cross']['fC']`, `data['Cross']['sC']`, `data['MP']`.

**CRITICAL FAITHFUL-PORT NOTE:** The `'fC' not in data['Cross']` check only applies on the first branch (n1stC-r / n1stC). Later branches assume `fC` and `sC` keys exist and compare to integers 1–5 directly.

---

### 2.3 `transform_string_magcross(input_string, typeLH)` — lines 923–943

**Signature:** `transform_string_magcross(input_string: str, typeLH: str) -> str`

**Behavior:** Converts a cross-num string + LH-type label into the matching PdL/PdH field name for `data['PdHMag']`/`data['MdHMag']` lookups. Special cases for base-level `n1stC`/`n2ndC`, then general `NxnXstC` → `'n'*N + typeLH`. Used by the caller (line 3364) to look up the correct `PdHMag`/`MdHMag` subkey for LatestData.

---

### 2.4 `EntryLogType(magrouteData, maxCapnum)` — lines 946–954

**Signature:** `EntryLogType(magrouteData, maxCapnum: int) -> str`

**Behavior:** Returns entry-type string for LatestData logging. Returns `"SA(o)-N"` / `"BA(o)-N"` / `"FSA(o)-N"` (N = maxCapnum+1) or `"SA(o)-END"` etc. when maxCapnum==3. Returns `"-"` if magrouteData is None or no match. The `.split("-")[0]` call in Magroute strips the suffix before comparing to `""` — so `"-"` produces `""`, and any actual entry type is non-empty.

---

### 2.5 `dhistory(cData, ndata)` — lines 956–967

**Signature:** `dhistory(cData: str, ndata: str) -> str`

**Behavior:** Merges two `dhistorymag` strings (format: `"prefix$uuid:timestamp"`) by ordering them chronologically. If `cData == ""`, returns `ndata`. Otherwise: extracts timestamps from both strings (after `"$"`, second colon-delimited segment, parsed with `strptime('%Y%m-%d%H-%M%S')`). The **older timestamp goes first** in the returned concatenation. Called by the main loop on `var_dhistorymag` after each `Datatmp` (line 2983, 3037, 3084).

---

### 2.6 `trackActive(checkId)` — lines 969–993

**Signature:** `trackActive(checkId: str) -> bool`

**Behavior:** Returns `True` if any earlier tracker entry (by timestamp from its `.id`) exists with a matching cycle type. Checks two groups:

- Group 1 (cycles: `MISC_MAGROUTE_MAIN`, `MISC_C4_CAP_BUY`, `MISC_CAP_BUY`, `MISC_MAGROUTE`, `MISC_HITFN_F03`, `MISC_STP_F03`, `MISC_RR_F02`): must have `'MP' in track.data` AND `track.data['MP'] != 3`, AND the track's timestamp < `checkId`'s timestamp.
- Group 2 (cycle: `MISC_MAG_TP`): just timestamp < `checkId`'s timestamp.

Returns `PrevTrackActive` — starts False, set True on first matching condition.

**Global reads:** `tracker` (module-level list of Track objects).

**CRITICAL:** Comparison is string-formatted datetime: `"%Y-%m-%d %H:%M:%S"` (not raw id parse). Strictly less-than (`<`), not `<=`.

---

### 2.7 `trackActive_delOldDouble(checkId)` — lines 995–1019

**Signature:** `trackActive_delOldDouble(checkId: str) -> bool`

**Behavior:** Scans tracker for `MISC_C4_CAP` entries with timestamp **strictly less than** `checkId`. Appends matching tracks to `to_remove_tracker` (dedup by id). Returns `PrevTrackActive` (True if any match found). Equality case (`==`) is explicitly a no-op (`None`).

**Global writes:** `to_remove_tracker` (appends).

---

### 2.8 `trackActive_delOldDoubleCap(checkId)` — lines 1022–1050

**Signature:** `trackActive_delOldDoubleCap(checkId: str) -> bool`

**Behavior:** Similar to above but instead of appending to `to_remove_tracker`, sets `track.data['invalidCap'] = True` in-place on matching `MISC_C4_CAP` tracks (strictly earlier timestamp). Always returns `False` — `PrevTrackActive` is declared but never set True.

**Global writes:** mutates `track.data` inside `tracker` directly.

---

### 2.9 `trackActiveTpPdL(timeTpPdLkey, checkKey)` — lines 1053–1065

**Signature:** `trackActiveTpPdL(timeTpPdLkey, checkKey) -> bool`

**Behavior:** Finds all `MISC_CAP_BUY` tracks with an active TpPdL entry (`status == 'Active'`). If exactly 1 and its key == `checkKey`, returns True. If more than 1, loops and sets False if any has a key < `timeTpPdLkey`. Returns `ValidCapActive`.

---

### 2.10 `checkTrackInitCapMag(typeInit)` — lines 1067–1077

**Signature:** `checkTrackInitCapMag(typeInit: str) -> bool`

**Behavior:** Returns True if any active tracker entry matches the requested type:
- `"CAP"`: checks for cycles in `(MISC_MAGROUTE_MAIN, MISC_C4_CAP_BUY, MISC_CAP_BUY, MISC_MAGROUTE, MISC_HITFN_F03, MISC_STP_F03, MISC_RR_F02)`
- `"MAG"`: same as CAP but also includes `MISC_C4_CAP`

---

### 2.11 `F03(cData, cId, data, point, cross, pPdL, nPdL, PdHShrt, MdHShrt, key, RR_FO2=None)` — lines 737–863

**Signature:** (see above)

**Behavior:** Route-decision function called from `Magroute()` on `"F03"` / `"RMS"` / `"F02-3"` branches. Returns `{"route": str, "MAGDATA": dict, "magexit": bool}`.

**Key for `mag_hit` branch (the only key Magroute passes):**

| Sub-condition | Route | MAGDATA cycle | `_for` | magexit |
|--------------|-------|---------------|--------|---------|
| `nPdL > pPdL` (price moved up, STP valid) | `"STPv"` | `MISC_MAGROUTE` | `TP_ON_NEXT_2ND_CROSS` | True — triggers TPAction.append |
| HIT condition met AND TpPdL key is `'C5_New'` | `"STPivHITv"` | `MISC_STP_F03` | `TP_ON_NEXT_1ST_CROSS` | False |
| HIT condition met AND TpPdL key NOT `'C5_New'` | `"HIT"` | `MISC_HITFN_F03` | `TP_ON_NEXT_NEXT_2ND_CROSS` | True |
| else | `"STPivHITiv"` | `MISC_STP_F03` | `TP_ON_NEXT_1ST_CROSS` | False |

HIT condition: `(PdHShrt > data['TpPdL']['C5_New']['fn'] and nPdL <= data['TpPdL']['C5_New']['fn'])` if key is C5_New and MP!=0, else `(PdHShrt >= MSPdL or PdHShrt >= CBSPdL) and (nPdL <= MSPdL or nPdL <= CBSPdL)`.

The MAGDATA dict inside the return always has keys: `{'MAGDATA': <data_object>, 'cycle': ..., '_for': ..., 'index': int, 'id': str}`.

**Global reads:** `TPAction`, `status`, `xlabels` (for id timestamping).  
**Globals declared:** `global TPAction, status` (line 738).

---

### 2.12 `Magroute(cData, TrackObj, point, CROSS, data, cross_num, magroute)` — lines 1080–1672

**Signature:**
```
Magroute(
    cData: int,           # current candle index into xlabels[]
    TrackObj: Track,      # the tracker entry being processed
    point: dict,          # current OHLC+MACD candle: {h, l, c, macd, signal, ...}
    CROSS,                # current cross value: one of fC | sC | False
    data: dict,           # TrackObj.data (mutated in-place, then returned)
    cross_num: str,       # output of MagCrossDef() — the NxnXstC[-r] string
    magroute: dict | None # output of misc.C4Buy.magnetic_route() or None for -r branches
) -> dict
```

**Return dict keys:**
- `DeleteTrack: bool` — if True, caller appends TrackObj to `to_remove_tracker`
- `data: dict` — the (mutated) data dict; caller writes it back to `j.data`
- `maginsert: dict | None` — if not None, caller inserts new Track; shape: `{'index': int, 'id': str, 'cycle': ..., '_for': ..., 'magdata': <obj>}`
- `magexit: bool` — if True, caller appends `{"orders": data['RMSCode'], ...}` to `TPAction`
- `dhistorymag: str` — log string merged into `var_dhistorymag` by `dhistory()`
- `entryFS: bool` (optional) — if present and `'FSA' in magroute["orders"]`, caller opens FSA order

**Global declarations (line 1081):**
```python
global Start_Caproute, ActiveC5_RR, C5_RR, C3CapStart, MaxCap_number, Start_RRcaproute
```

---

## 3. Magroute() — Complete Branch Enumeration

### Early exits (before branch dispatch)

**Line 1082–1083: MP saturation guard**
```python
if data['MP'] >= 3:
    return {'DeleteTrack': True, 'data': data, 'maginsert': None, 'magexit': False}
```
No `dhistorymag` key in this return — caller must guard for missing key.

---

### Branch: `cross_num == 'n1stC-r'` (line 1084–1086)

**Action:** Track-range update only. Updates `data['PdLMag']['nPdL']` and `data['PdLMag']['time_nPdL']` via `misc.C4Buy.Lowest(timestamp_str, point, current_val, current_time, 'l')`. Returns immediately with `DeleteTrack=False, maginsert=None, magexit=False`.

No `dhistorymag` in this return.

---

### Branch: `cross_num == 'n1stC'` (line 1087–1114)

**State writes (always executed first):**
1. `data.setdefault('Cross', {}).setdefault('fC', 1)` — sets fC to 1 ONLY IF key absent
2. `data.setdefault('MdHMag', {}).setdefault('nnMdH', point['macd'])` — same
3. `data.setdefault('PdHMag', {}).setdefault('nnPdH', point['h'])` — same
4. `data['TpPdL'][list(data['TpPdL'].keys())[0]]['n1stC_route'] = magroute['route']`

Default `retValue = {DeleteTrack: False, maginsert: None, magexit: False}`

**Sub-branch order (first match wins):**

| Priority | Condition | Action | Result |
|----------|-----------|--------|--------|
| A | `trackActive(TrackObj.id) == False` AND `magroute['2ndAction'] == "RR"` | `data['MP'] += 1`; set `data['TpPdL']['RR']['fn'] = data['PdLMag']['nPdL']`; set `magbuy`; MAG_INSERT with `cycle=MISC_MAGROUTE`, `_for=TP_ON_NEXT_2ND_CROSS`, `magdata=MAGROUTE_DATA(..., 'RR', 'n2nC')` | `DeleteTrack=True, maginsert=MAG_INSERT` |
| B | `trackActive(...) == True` AND `EntryLogType(...).split("-")[0] != ""` | No extra writes | `DeleteTrack=True, maginsert=None` |
| C | `magroute['2ndAction'] != "RR"` | No extra writes | `DeleteTrack=False, maginsert=None` |

**dhistorymag format:** `f" [n1stC | F01 | MR : {data['MP']+1}] ${TrackObj.id}"`

---

### Branch: `cross_num == '2xn2ndC-r'` (line 1115–1118)

**Action:** High-water updates only. Updates `data['PdHMag']['nnPdH']` via `misc.C4Buy.Highest(point, current, 'h')` and `data['MdHMag']['nnMdH']` via `Highest(..., 'macd')`. Returns `DeleteTrack=False`. No `dhistorymag`.

---

### Branch: `cross_num == '2xn2ndC'` (line 1119–1140)

**State writes (always):**
1. `data['Cross']['sC'] = 2`
2. `data.setdefault('status', {}).setdefault('nn2ndC', status)`
3. `data['Cross']['nn2ndC'] = CROSS`
4. `data['PdLMag']['nnPdL'] = point['l']`
5. `data['PdLMag']['time_nnPdL'] = xlabels[cData].strftime('%Y-%m-%d %H:%M:%S')`
6. `data['TpPdL'][first_key]['Short_sell_price'] = point['c']`
7. `data['TpPdL'][first_key]['nn2ndC_route'] = magroute['route']`

Default `retValue = {DeleteTrack: False, maginsert: None, magexit: False}`

**Sub-branch:**

| Priority | Condition | Action |
|----------|-----------|--------|
| A | `trackActive(...) == True` AND `EntryLogType(...).split("-")[0] != ""` | `DeleteTrack=True, maginsert=None` |

**dhistorymag:** `f" [2n2ndC | F01 | MR : {data['MP']+1}] ${TrackObj.id}"`

---

### Branch: `cross_num == '2xn1stC-r'` (line 1141–1144)

**Action:** Low-water update for nnPdL. `misc.C4Buy.Lowest(...)` on `data['PdLMag']['nnPdL']` and `time_nnPdL`. Returns `DeleteTrack=False`. No `dhistorymag`.

---

### Branch: `cross_num == '2xn1stC'` (line 1145–1268)

**State writes (always):**
1. `data['Cross']['fC'] = 2`
2. `data.setdefault('MdHMag', {}).setdefault('nnnMdH', point['macd'])`
3. `data.setdefault('PdHMag', {}).setdefault('nnnPdH', point['h'])`
4. `data['TpPdL'][first_key]['nn1stC_route'] = magroute['route']`

Default `retValue = {DeleteTrack: False, maginsert: None, magexit: False}`

**Sub-branch order:**

| Priority | Condition | Globals written | Action |
|----------|-----------|-----------------|--------|
| A | `magroute['route'] == "Void_F01"` | `C5_RR = False` | `data['MP'] = 3`; sets `data["RMSCode"]` from orders if available; `magexit = (len(rmstmp) > 0)` |
| B | `magroute['route'] == "RR-n1stC"` | none | `data['MP'] += 1`; calls `misc.C4Buy.magnetic_route("n1stC", ...)` as `magroute2`; see sub-sub-branch below |
| C | `trackActive(...) == False` AND `magroute['route'] == "F03"` | none | Sets `data["RMSCode"]`; calls `F03(...)` with `pPdL=data['PdLMag']['nPdL']`, `nPdL=data['PdLMag']['nnPdL']`, `PdHShrt=data['PdHMag']['nnPdH']`, `MdHShrt=data['MdHMag']['nnMdH']`; `data['MP-doublehit']` from F03 result |
| D | `magroute['route'] in ("EnterMagbuy4n1stC-41PLc", "RR-41PRa")` | `C5_RR` | `data['MP'] += 1`; `C5_RR = False if MP==3 else True`; `data['NT']['PrevTrackerFlag'] = True`; `data['TpPdL']['RR']['fn'] = data['PdLMag']['nnnnPdL']`; MAG_INSERT MISC_MAGROUTE / TP_ON_NEXT_2ND_CROSS |
| E | `trackActive(...) == False` AND `magroute['route'] == "RR"` | `C5_RR` | `data['MP'] += 1`; same C5_RR logic; `data['TpPdL']['RR']['fn'] = data['PdLMag']['nnPdL']`; MAG_INSERT MISC_MAGROUTE / TP_ON_NEXT_2ND_CROSS |
| F | `trackActive(...) == False` AND `magroute['route'] == "F024"` | none | `data['MP'] += 1`; `data['RMSCode'] = magroute['orders']['SA']`; calls `misc.variables.FO2_DATA(..., 'R4', nPdL=data['PdLMag']['nPdL'], PdH data from 'nnPdH'/'nnMdH')`; MAG_INSERT MISC_RR_F02 / TP_ON_NEXT_NEXT_2ND_CROSS; `if data['MP'] < 3 else None` |
| G | `trackActive(...) == True` AND EntryLogType != "" | none | `DeleteTrack=True, maginsert=None` |
| H | `list(data['TpPdL'].keys())[0] == 'C5_Double'` AND `trackActive(...) == False` | none | calls `trackActive_delOldDouble(TrackObj.id)` — side effect only; retValue unchanged |

**Sub-branch B ("RR-n1stC") detail:**
- Calls `misc.C4Buy.magnetic_route("n1stC", point, first_key, data={**data})`
- If `magroute2['2ndAction'] == "RR"`: `data['MP'] += 1` again (so net +2); builds `RR_TpPdL` dict; MAG_INSERT `MISC_MAGROUTE / TP_ON_NEXT_2ND_CROSS` with magdata `MAGROUTE_DATA(..., 'RR', 'RR4n2nC_New')`
- Else: sets `data['TpPdL'][first_key]['n1stC_route'] = magroute2['route']`; `data['Cross'].update({'sC':1,'fC':1})`; `data['typeCap'] = "init"`; builds data override with `nPdL=data['PdLMag']['nnPdL']`, `nPdH=data['PdHMag']['nnPdH']`, `nMdH=data['MdHMag']['nnMdH']`; MAG_INSERT `MISC_MAGROUTE_MAIN / TP_ON_NEXT_NEXT_NEXT_NEXT_NEXT_2ND_CROSS` with magdata `MAGROUTE_DATA(..., first_key, '3n2nC_NEW')`

**dhistorymag:** `f" [2n1stC | F01 | MR : {data['MP']+1}] ${TrackObj.id}"`

---

### Branch: `cross_num == '3xn2ndC-r'` (line 1269–1277)

**Action:** High-water updates for `nnnPdH` and `nnnMdH`. Returns `DeleteTrack=False`. No `dhistorymag`.

---

### Branch: `cross_num == '3xn2ndC'` (line 1278–1325)

**State writes (always):**
1. `data['TpPdL'][first_key]['Short_sell_price'] = point['c']`
2. `data['Cross'].update({'sC': 3, 'nnn2ndC': CROSS})`
3. `data['PdLMag'].update({'nnnPdL': point['l']})`
4. `data['PdLMag']['time_nnnPdL'] = xlabels[cData].strftime('%Y-%m-%d %H:%M:%S')`
5. `data['TpPdL'][first_key]['nnn2ndC_route'] = magroute['route']`

Default `retValue = {DeleteTrack: False, maginsert: None, magexit: False}`

**Sub-branch order:**

| Priority | Condition | Action |
|----------|-----------|--------|
| A | `trackActive(...) == False` AND `magroute['route'] == "F021"` | `data["RMSCode"] = None`; `data['Final_TPFake_magPdL'] = data['PdLMag']['nPdL']`; `FO2_DATA(..., 'R1', nnPdL, nnnMdH, nnnPdH)`; MAG_INSERT MISC_RR_F02 / TP_ON_NEXT_NEXT_2ND_CROSS; `DeleteTrack = False if (n2ndC==1 AND n1stC_route==1 AND nn1stC_route=='MagBuy') else True`; adds `entryFS=True` |
| B | `trackActive(...) == False` AND `magroute['route'] == "F024"` | `data['RMSCode'] = magroute['orders']['SA']`; `FO2_DATA(..., 'R4', nnPdL, nnnMdH/PdH x2)`; MAG_INSERT MISC_RR_F02 / TP_ON_NEXT_NEXT_2ND_CROSS |
| C | `magroute['route'] == "void_F01"` | `C5_RR = False`; `data['MP'] = 3`; sets RMSCode; `magexit=(rmstmp>0)`; `Start_Caproute, ActiveC5_RR, C5_RR = True, False, False` |
| D | `trackActive(...) == True` AND EntryLogType != "" | `DeleteTrack=True, maginsert=None` |

**dhistorymag:** `f" [3n2ndC | F01 | MR : {data['MP']+1}] ${TrackObj.id}"`

---

### Branch: `cross_num == '3xn1stC-r'` (line 1326–1331)

**Action:** Low-water update for `nnnPdL` / `time_nnnPdL`. Returns `DeleteTrack=False`. No `dhistorymag`.

---

### Branch: `cross_num == '3xn1stC'` (line 1332–1410)

**State writes (always):**
1. `data['Cross']['fC'] = 3`
2. `data.setdefault('close', {}).setdefault('nnnnPdH', point['c'])`
3. `data.setdefault('PdHMag', {}).setdefault('nnnnPdH', point['h'])`
4. `data.setdefault('MdHMag', {}).setdefault('nnnnMdH', point['macd'])`
5. `data['TpPdL'][first_key]['nnn1stC_route'] = magroute['route']`

Default `retValue = {DeleteTrack: False, maginsert: None, magexit: False}`

**Sub-branch order:**

| Priority | Condition | Action |
|----------|-----------|--------|
| A | `trackActive(...) == False` AND `data['TpPdL'][first_key]['nnn1stC_route'] == "RMS"` | Sets RMSCode from orders; `data['MP-doublehit']`; calls `F03(pPdL=nnPdL, nPdL=nnnPdL, PdHShrt=nnnPdH, MdHShrt=nnnMdH)` |
| B | `trackActive(...) == False` AND `magroute['route'] == "F02-3"` (FIRST occurrence, line 1356) | **`None` — explicit no-op** |
| C | `trackActive(...) == False` AND `magroute['route'] == "F02-3"` (SECOND occurrence, line 1358) | **dead** — unreachable because condition is identical to B and B catches it first. NOTE: This is a deliberate dead-code structure in the reference. Do NOT collapse these. |
| D | `trackActive(...) == False` AND `magroute['route'] == "F03"` | Sets RMSCode; calls `F03(pPdL=nnPdL, nPdL=nnnPdL, PdHShrt=nnnPdH, MdHShrt=nnnMdH)` |
| E | `magroute['route'] == 'Renew'` | `data['MP'] += 0` (no-op increment); sets fn/n2ndC/magbuy; calls `misc.C4Buy.magnetic_route("n1stC", ...)`; if magroute2['2ndAction']=="RR": `data['MP'] += 1`, builds MAG_INSERT MISC_MAGROUTE/TP_ON_NEXT_2ND_CROSS; else: resets sC=1/fC=1, typeCap="init", builds MAG_INSERT MISC_MAGROUTE_MAIN/TP_ON_NEXT_NEXT_NEXT_NEXT_NEXT_2ND_CROSS |
| F | `trackActive(...) == True` AND EntryLogType != "" | `DeleteTrack=True, maginsert=None` |

**dhistorymag:** `f" [3n1stC | F01 | MR : {data['MP']+1}] ${TrackObj.id}"`

---

### Branch: `cross_num == '4xn2ndC-r'` (line 1411–1417)

**Action:** High-water update for `close['nnnnPdH']`, `PdHMag['nnnnPdH']`, `MdHMag['nnnnMdH']`. Returns `DeleteTrack=False`. No `dhistorymag`.

---

### Branch: `cross_num == '4xn2ndC'` (line 1418–1481)

**State writes (always):**
1. `data['Cross']['sC'] = 4`
2. `data.setdefault('Cross', {}).setdefault('nnnn2ndC', CROSS)` — setdefault means only sets if missing
3. `data.setdefault('PdLMag', {}).setdefault('nnnnPdL', point['l'])` — same
4. `data['PdLMag']['time_nnnnPdL'] = xlabels[cData].strftime('%Y-%m-%d %H:%M:%S')`
5. `data['TpPdL'][first_key]['nnnn2ndC_route'] = magroute['route']`

Default `retValue = {DeleteTrack: False, maginsert: None, magexit: False}`

**Sub-branch order:**

| Priority | Condition | Action |
|----------|-----------|--------|
| A | `trackActive(...) == False` AND `magroute['route'] == "F024-VoidF01"` | `data['RMSCode'] = magroute['orders']['SA']`; `data["Void_F01_Check"] = True`; `FO2_DATA('Mag-F02', ..., 'R4', nnnPdL, nnnnMdH/PdH x2, False)`; MAG_INSERT MISC_RR_F02/TP_ON_NEXT_NEXT_2ND_CROSS; `if MP < 3 else None` |
| B | `trackActive(...) == False` AND `magroute['route'] == "F024"` | Same FO2_DATA pattern (nnnPdL) but no Void_F01_Check |
| C | `trackActive(...) == False` AND `magroute['route'] == "F024-left"` | `data['AddMaxcap1'] = True`; RMSCode from orders lookup (not magroute['orders']['SA']); `FO2_DATA('R4', nnnPdL, nnnnMdH, nnnnPdH, nnnPdH, nnnMdH, False)` — note different 4th/5th PdH/MdH args |
| D | `trackActive(...) == False` AND `magroute['route'] == "F021"` | `data["RMSCode"] = None`; `data['Final_TPFake_magPdL'] = data['PdLMag']['nnPdL']`; `FO2_DATA('R1', nnnPdL, nnnnMdH, nnnnPdH x2)`; adds `entryFS=True` |
| E | `trackActive(...) == False` AND `magroute['route'] == "RR"` | `data['MP'] += 1`; C5_RR logic; `fn = data['PdLMag']['nnPdL']`; MAG_INSERT MISC_MAGROUTE/TP_ON_NEXT_2ND_CROSS; `if MP < 3 else None` |
| F | `trackActive(...) == False` AND `magroute['route'] == "TP2x+"` | `DeleteTrack=True, maginsert=None, magexit=False` |
| G | `trackActive(...) == True` AND EntryLogType != "" | `DeleteTrack=True, maginsert=None` |

**dhistorymag:** `f" [4n2ndC | F01 | MR : {data['MP']+1}] ${TrackObj.id}"`

---

### Branch: `cross_num == '4xn1stC-r'` (line 1482–1486)

**Action:** Low-water update for `nnnnPdL` / `time_nnnnPdL`. Returns `DeleteTrack=False`. No `dhistorymag`.

---

### Branch: `cross_num == '4xn1stC'` (line 1487–1582)

**State writes (always):**
1. `data['Cross']['fC'] = 4`
2. `data.setdefault('Cross', {}).setdefault('nnnn1stC', CROSS)`
3. `data.setdefault('PdHMag', {}).setdefault('nnnnnPdH', point['h'])`
4. `data.setdefault('MdHMag', {}).setdefault('nnnnnMdH', point['macd'])`
5. `data['TpPdL'].setdefault(first_key, {})['nnnn1stC_route'] = magroute['route']`

Default `retValue = {DeleteTrack: False, maginsert: None, magexit: False}`

**Sub-branch order:**

| Priority | Condition | Action |
|----------|-----------|--------|
| A | `magroute['route'] in ("EnterMagbuy4n1stC-41PLc", "RR-41PRa")` | `data['MP'] += 1`; C5_RR logic; `NT.PrevTrackerFlag=True`; `fn = data['PdLMag']['nnnnPdL']`; `typeCap='init'`; MAG_INSERT MISC_MAGROUTE/TP_ON_NEXT_2ND_CROSS |
| B | `magroute['route'] == "RR-41PRc"` | Sets `Short_sell_price`, fn from `nnnPdL`, resets n2ndC to `nnnn2ndC` value; calls `magnetic_route("n1stC", ...)`; if magroute2=='RR': `data['MP'] += 2`, MAG_INSERT MISC_MAGROUTE/TP_ON_NEXT_2ND_CROSS with `MAGROUTE_DATA(...,'4n2nC_NEW')`; else: `data['MP'] += 1`, reset sC=1/fC=1, typeCap="init", MAG_INSERT MISC_MAGROUTE_MAIN/TP_ON_NEXT_NEXT_NEXT_NEXT_NEXT_2ND_CROSS |
| C | `magroute['route'] == "F03-41PRb"` | RMSCode from orders; calls `F03(pPdL=nnnPdL, nPdL=nnnnPdL, PdHShrt=nnnnPdH, MdHShrt=nnnnMdH)` |
| D | `magroute['route'] == "2x-41Pc"` | `DeleteTrack=False, maginsert=None, magexit=False` (explicit no-op with commented-out logic) |

**dhistorymag:** `f" [4n1stC | F01 | MR : {data['MP']+1}] ${TrackObj.id}"`

---

### Branch: `cross_num == '5xn2ndC-r'` (line 1583–1587)

**Action:** High-water updates for `nnnnnPdH` and `nnnnnMdH`. Returns `DeleteTrack=False`. No `dhistorymag`.

---

### Branch: `cross_num == '5xn2ndC'` (line 1588–1614)

**State writes (always):**
1. `data['Cross']['sC'] = 5`
2. `data['TpPdL'].setdefault('RR', {})['fn'] = point['l']`
3. `data['TpPdL']['RR']['time_TpPdL'] = xlabels[cData].strftime('%Y%m-%d%H-%M%S')` — NOTE different format: `'%Y%m-%d%H-%M%S'` not `'%Y-%m-%d %H:%M:%S'`
4. `data.setdefault('PdLMag', {}).setdefault('nnnnnPdL', point['l'])`
5. `data['PdLMag']['time_nnnnnPdL'] = xlabels[cData].strftime('%Y-%m-%d %H:%M:%S')`
6. `data.setdefault('Cross', {}).setdefault('nnnnn2ndC', CROSS)`
7. `data['TpPdL'][first_key]['Short_sell_price'] = point['c']`
8. `data['TpPdL'].setdefault(first_key, {})['nnnnn2ndC_route'] = "" if magroute is None else magroute['route']`

Default `retValue = {DeleteTrack: False, maginsert: None, magexit: False}`

**Sub-branch:**

| Priority | Condition | Action |
|----------|-----------|--------|
| A | `magroute['route'] == 'F024-52PRd'` | `data['AddMaxcap1'] = False`; `data['RMSCode'] = magroute['orders']['SA']`; `FO2_DATA('R4', nnnnPdL, nnnnnMdH/PdH x2, False)`; MAG_INSERT MISC_RR_F02/TP_ON_NEXT_NEXT_2ND_CROSS; `if MP < 3 else None` |

**dhistorymag:** `f" [5n2ndC | F01 | MR : {data['MP']+1}] ${TrackObj.id}"`

---

### Branch: `cross_num == '5xn1stC-r'` (line 1615–1618)

**Action:** Low-water update for `nnnnnPdL`/`time_nnnnnPdL`. ALSO updates `data['TpPdL']['RR']['fn']` and `data['TpPdL']['RR']['time_TpPdL']` via Lowest. Returns `DeleteTrack=False`. No `dhistorymag`.

---

### Branch: `cross_num == '5xn1stC'` (line 1619–1651)

**State writes (always):**
1. `data['Cross']['fC'] = 5`
2. `data.setdefault('PdHMag', {}).setdefault('nnnnnnPdH', point['h'])`
3. `data.setdefault('MdHMag', {}).setdefault('nnnnnnMdH', point['h'])` — NOTE: uses `point['h']` not `point['macd']` for MdH
4. `data['TpPdL'].setdefault(first_key, {})['nnnnn1stC_route'] = magroute['route']`

Default `retValue = {DeleteTrack: False, maginsert: None, magexit: False}`

**Sub-branch order:**

| Priority | Condition | Action |
|----------|-----------|--------|
| A | `magroute['route'] in ('RR-51PRb', 'RR-51PRa', 'RR-51PRd', 'RR-51PRe')` | `data['MP'] += 1`; C5_RR logic; `NT.PrevTrackerFlag=True`; magbuy from existing `TpPdL['RR']['fn']` (NOT reset); `typeCap='init'`; MAG_INSERT MISC_MAGROUTE/TP_ON_NEXT_2ND_CROSS; `if MP < 3 else None` |
| B | `magroute['route'] == '2X'` | `DeleteTrack=False, maginsert=None` |
| C | `magroute['route'] == "F03"` | RMSCode from orders; calls `F03(pPdL=nnnnPdL, nPdL=nnnnnPdL, PdHShrt=nnnnnPdH, MdHShrt=nnnnnMdH)` |

**dhistorymag:** `f" [5n1stC | F01 | MR : {data['MP']+1}] ${TrackObj.id}"`

---

### Branch: `cross_num == '6xn2ndC-r'` (line 1652–1655)

**Action:** High-water updates for `nnnnnnPdH` and `nnnnnnMdH`. NOTE: `nnnnnnMdH` is updated with `Highest(point, current, 'h')` — the field key is `'h'` not `'macd'` (same bug as 5xn1stC). Returns `DeleteTrack=False`. No `dhistorymag`.

---

### Branch: `cross_num == '6xn2ndC'` (line 1656–1669)

**State writes (always):**
1. `data.setdefault('PdLMag', {}).setdefault('nnnnnnPdL', point['l'])`
2. `data['Cross']['sC'] = 6`

**Sub-branch:**

| Priority | Condition | Action |
|----------|-----------|--------|
| A | `magroute['route'] == '2x-MagF02'` | `data["RMSCode"] = None`; `data['Final_TPFake_magPdL'] = data['PdLMag']['nnnnPdL']`; `FO2_DATA('R1', nnnnnPdL, nnnnnnMdH, nnnnnnPdH x2)`; `MAG_INSERT MISC_RR_F02/TP_ON_NEXT_NEXT_2ND_CROSS` |

**CRITICAL:** The `MAG_INSERT` variable is set only inside the `if` block but `retValue` ALWAYS does `{'DeleteTrack': True, ..., 'maginsert': MAG_INSERT, 'entryFS': True}` (line 1667). If the `if` block is not entered, `MAG_INSERT` is an undefined variable → `NameError`. This is a reference implementation behavior: this branch is only reached when `magroute['route'] == '2x-MagF02'`. The `if` block is required — the `else` path is unreachable in practice.

**dhistorymag:** `f" [6n2ndC | F01 | MR : {data['MP']+1}] ${TrackObj.id}"`

---

### Branch: `cross_num == '6xn1stC-r'` (line 1670–1671)

**Action:** No state updates. Returns `{DeleteTrack: False, data: data, maginsert: None, magexit: False, entryFS: False}`. No `dhistorymag`.

---

## 4. State Read/Write Summary

### Module Globals DECLARED in `Magroute()` (`global` statement, line 1081)

| Global | Type | Read | Written |
|--------|------|------|---------|
| `Start_Caproute` | bool | no | `3xn2ndC` void_F01 branch (set True) |
| `ActiveC5_RR` | bool | no | `3xn2ndC` void_F01 branch (set False) |
| `C5_RR` | bool | yes (implied) | `2xn1stC` Void_F01/RR/EnterMag, `3xn2ndC` void_F01, `4xn1stC` EnterMag, `4xn2ndC` RR, `5xn1stC` RR-5x |
| `C3CapStart` | bool | no | declared but not written in Magroute body |
| `MaxCap_number` | int | no | declared but not written in Magroute body |
| `Start_RRcaproute` | bool | no | declared but not written in Magroute body |

### Module Globals READ (not declared — accessed as closures)

| Global | Used for |
|--------|----------|
| `tracker` | `trackActive()`, `trackActive_delOldDouble()`, `trackActive_delOldDoubleCap()` |
| `to_remove_tracker` | `trackActive_delOldDouble()` |
| `orders` | reading `dataorders['route']` / `dataorders['data']['id_mag']` in RMSCode assignments |
| `xlabels` | `xlabels[cData].strftime(...)` for timestamps in MAG_INSERT ids and PdL times |
| `status` | passed to `MAGROUTE_DATA()` |
| `fC`, `sC` | `MagCrossDef()` |

### `data` dict fields WRITTEN by Magroute (partial; by cross_num)

| Field path | Written at |
|-----------|-----------|
| `data['PdLMag']['nPdL']`, `time_nPdL` | n1stC-r |
| `data['Cross']['fC']` | n1stC, 2xn1stC, 3xn1stC, 4xn1stC, 5xn1stC |
| `data['MdHMag']['nnMdH']`, `PdHMag['nnPdH']` | n1stC (setdefault) |
| `data['TpPdL'][k]['n1stC_route']` | n1stC |
| `data['MP']` | n1stC RR, 2xn1stC Void/RR/etc |
| `data['TpPdL']['RR']['fn']`, `magbuy` | n1stC RR, 2xn1stC RR, 4xn2ndC RR, 5xn1stC |
| `data['Cross']['sC']` | 2xn2ndC, 3xn2ndC, 4xn2ndC, 5xn2ndC, 6xn2ndC |
| `data['PdHMag']['nnPdH']`, `MdHMag['nnMdH']` | 2xn2ndC-r |
| `data['PdLMag']['nnPdL']`, `time_nnPdL` | 2xn2ndC, 2xn1stC-r |
| `data['TpPdL'][k]['Short_sell_price']` | 2xn2ndC, 3xn2ndC, 4xn1stC RR-41PRc, 5xn2ndC |
| `data['RMSCode']` | many branches |
| `data['MP-doublehit']` | F03-calling branches |
| `data['Final_TPFake_magPdL']` | 3xn2ndC F021, 4xn2ndC F021, 6xn2ndC |
| `data['Void_F01_Check']` | 4xn2ndC F024-VoidF01 |
| `data['AddMaxcap1']` | 4xn2ndC F024-left, 5xn2ndC F024-52PRd |
| `data['typeCap']` | 2xn1stC RR-n1stC, 4xn1stC |
| `data['NT']['PrevTrackerFlag']` | 2xn1stC EnterMag/RR, 4xn1stC, 5xn1stC |

### `LatestData` (module-level list)

NOT written inside `Magroute()` itself. Written by the CALLER (main loop line 3364) after `Magroute()` returns, using `transform_string_magcross()` to compute the PdH/MdH key names.

### `TPAction` (module-level list)

NOT written inside `Magroute()`. Written by the CALLER (line 3301, 3347) when `Datatmp['magexit'] is True` or when `Data_order['exit'] is True`.

---

## 5. Exclusion Edges (System-B / AQ-pass Boundaries)

The following lines in `__init__.py` are SYSTEM-B exclusions and must NOT be ported into new_main_crypto:

- Lines 3468–4106: the `orders_copy` loop block containing `AQlogic` / `AQlogicAC` / `AQlogicAO` (System B)
- Lines 143–265: AQ inline helpers
- Lines 1900–1926: `DataDetailTable elif Flag=="AQlogic":` branch
- `C4Buy.py` lines 423–461: `AQfn_eth`/`AQfn_btc`

Within the mag_route region (lines 866–1673), all code is System A (no System-B exclusions). The `AQMag()` helper (lines 866–877) reads `magroute["AQ"]` and produces entry/exit flags — this IS System A (it controls which orders are opened on the MISC_MAG_TP tracker in the caller). Do NOT confuse with `AQlogic()` calls which are the excluded System-B pass.

The `magexit` / `entryFS` flags on the return dict feed into the caller's TPAction logic (lines 3299–3347) which is System A and stays in scope.

---

## 6. Faithful-Port Risks

| Risk | Detail |
|------|--------|
| **`setdefault` vs direct assignment** | Many field writes use `setdefault` — they ONLY set the value if the key is absent. Direct assignment (`data['Cross']['fC'] = 2`) always overwrites. Mix carefully; they are not equivalent. |
| **`C5_RR` write gating** | `C5_RR = False if data['MP'] == 3 else True` is ONLY executed in specific sub-branches (A/D/E in 2xn1stC etc.). The `global` declaration means it persists across all `Magroute()` calls. |
| **`data['MP'] += N` order** | For "RR-n1stC" in 2xn1stC: `data['MP'] += 1` is done once before `magnetic_route()` call, then `+= 1` again if `magroute2['2ndAction']=='RR'` — so net +2. For "RR-41PRc" in 4xn1stC: net `+= 2` when magroute2=='RR', `+= 1` otherwise. |
| **`dhistorymag` key absent** | The early-exit (MP>=3) and all `-r` branches do NOT include `dhistorymag` in their return dict. The caller at lines 2982/3037/3084 checks `if 'dhistorymag' in Datatmp:` before calling `dhistory()`. |
| **Timestamp format inconsistency** | Most strftime calls use `'%Y-%m-%d %H:%M:%S'`. The `time_TpPdL` field at 5xn2ndC line 1591 uses `'%Y%m-%d%H-%M%S'` (compact format, no separators). Port must match exactly. |
| **`nnnnnnMdH` / `nnnnnMdH` field key source** | At `5xn1stC` line 1622: `nnnnnnMdH` is set from `point['h']` not `point['macd']` (apparent copy-paste). At `6xn2ndC-r` line 1654: same. Port faithfully — do not "fix" this. |
| **F03 return structure** | `F03()` returns `{"route": str, "MAGDATA": dict, "magexit": bool}` where `MAGDATA` itself is `{"MAGDATA": <data_obj>, "cycle": ..., "_for": ..., "index": int, "id": str}`. The caller unpacks it at e.g. line 1354: `MAG_INSERT = {'index': ProcessF03['MAGDATA']['index'], ...}`. The double-nested key name `'MAGDATA'` inside `MAGDATA` must be preserved. |
| **`6xn2ndC` MAG_INSERT undefined risk** | If `magroute['route'] != '2x-MagF02'`, `MAG_INSERT` is never defined but is referenced at line 1667. This means the reference code relies on the caller never routing here with any other route value. Port must ensure this precondition or add a guard. |
| **`trackActive()` strict less-than** | Uses `<` not `<=` on string-formatted timestamps. Two tracks at the exact same timestamp do NOT trigger PrevTrackActive=True for each other. |
| **`orders` global access** | `orders` is read as a module-level name but is never declared as `global` inside `Magroute()`. It is a free variable resolved at call time from the module namespace. In the refactor, ensure `orders` is the same list that is populated during the main loop iteration. |
| **`misc.C4Buy.magnetic_route()` call inside branch** | Called RECURSIVELY (from within Magroute's branch processing) at 2xn1stC "RR-n1stC", 3xn1stC "Renew", 4xn1stC "RR-41PRc". The re-call uses `data={**data}` (shallow copy) with ad-hoc field overrides. The returned `magroute2` is local; no globals are changed. |
| **Cold-start state** | `MagCrossDef()` handles the case where `data['Cross']['fC']` key is absent (first call on a fresh track). `'fC' not in data['Cross'] or data['Cross']['fC'] == 0` — the `or` means both absent and zero-valued fall through to n1stC. |
| **MAG_INSERT `index` field** | `index=0` → `tracker.insert(0, ...)` (insert at head); `index=1` → `tracker.insert(index+1, ...)` relative to the current track position (line 3284). The caller at line 3284 uses the `index` from `Datatmp['maginsert']` directly in the conditional. |
| **Poly pair direction** | Poly (peth/pbtc) feeds are supplied DESCENDING. `xlabels` are already in the expected order by the time `Magroute()` is called; no internal re-ordering occurs inside this region. |
| **`data` mutation** | `data` (which IS `j.data`) is mutated in-place throughout `Magroute()`. The caller then also does `j.data = Datatmp['data']` (redundant but explicit). In the refactor, these must remain the same dict object through the call, not a copy. |

---

## 7. External Dependencies

| Dependency | Call site in region | What it returns |
|-----------|-------------------|-----------------|
| `misc.C4Buy.Lowest(timestamp_str, point, current_val, current_time, field_key)` | n1stC-r, 2xn1stC-r, 3xn1stC-r, 4xn1stC-r, 5xn1stC-r | `(new_val, new_time)` — the minimum value and its timestamp |
| `misc.C4Buy.Highest(point, current_val, field_key)` | 2xn2ndC-r, 3xn2ndC-r, 4xn2ndC-r, 5xn2ndC-r, 6xn2ndC-r; also 4xn2ndC-r for `close` | `new_val` — the maximum value |
| `misc.C4Buy.magnetic_route(cross_type, point, tppdl_key, data)` | Recursive calls in 2xn1stC, 3xn1stC, 4xn1stC | `magroute2` dict with `'2ndAction'`, `'route'` keys |
| `misc.variables.MAGROUTE_DATA(status, data, point, cross, key, subtype)` | n1stC, 2xn1stC (multiple), 3xn1stC, 4xn1stC, 5xn1stC | Data object with `.get_dict()` method |
| `misc.variables.FO2_DATA(label, data, point, cross, route_type, pdl, mdh1, pdh1, pdh2, mdh2, flag=True)` | 2xn1stC F024, 3xn2ndC F021/F024, 4xn2ndC all F02x, 5xn2ndC, 6xn2ndC | FO2 data object |
| `misc.variables.FO3_HIT_DATA(...)` | Inside F03() only | HIT data object |
| `misc.variables.FO3_STP_DATA(...)` | Inside F03() only | STP data object |
| `F03(cData, cId, data, point, cross, pPdL, nPdL, PdHShrt, MdHShrt, key, RR_FO2)` | 2xn1stC F03, 3xn1stC RMS/F02-3/F03, 4xn1stC F03-41PRb, 5xn1stC F03 | `{"route": str, "MAGDATA": dict, "magexit": bool}` |
| `trackActive(checkId)` | Many branches | `bool` |
| `trackActive_delOldDouble(checkId)` | 2xn1stC C5_Double branch | `bool` (side effect: to_remove_tracker) |
| `EntryLogType(magrouteData, maxCapnum)` | Multiple branches (as delete-gate) | `str` |

### Cycle / `_for` Constants Used

| Constant | Source | Semantic |
|----------|--------|----------|
| `MISC_MAGROUTE` | `types.py:230` | Standard magroute track |
| `MISC_MAGROUTE_MAIN` | `types.py:232` | Main-path magroute (full 5x span) |
| `MISC_RR_F02` | `types.py:224` | RR / F02 trigger track |
| `MISC_STP_F03` | `types.py:226` | String-TP / F03 stop track |
| `MISC_HITFN_F03` | `types.py:228` | Hit-final / F03 hit track |
| `MISC_C4_CAP` | `types.py:204` | C4 cap position track |
| `MISC_C4_CAP_BUY` | `types.py:182` | C4 cap buy track |
| `MISC_CAP_BUY` | `types.py:206` | Cap buy track |
| `MISC_MAG_TP` | `types.py:341` | Mag take-profit entry |
| `TP_ON_NEXT_2ND_CROSS` | `types.py:312` | Trigger on next 2nd cross |
| `TP_ON_NEXT_NEXT_2ND_CROSS` | `types.py:311` | Trigger on next-next 2nd cross |
| `TP_ON_NEXT_1ST_CROSS` | `types.py:314` | Trigger on next 1st cross |
| `TP_ON_NEXT_NEXT_NEXT_NEXT_NEXT_2ND_CROSS` | `types.py:328` | Trigger after 5 more 2nd crosses |

---

## 8. Caller Context (how Magroute integrates into the main loop)

**Call site:** `__init__.py:3269`  
**Context:** Inside the main candle loop, within the `MISC_MAGROUTE_MAIN` tracker iteration block (line 3230), after `j.data['MP'] != 3` check.

**Pre-call sequence (lines 3244–3268):**
1. `MagCrossType = MagCrossDef(CROSS, '1stC'/'2ndC'/'sama', j.data)`
2. `j.data['Cross'][MagCrossType.split('-')[0]] = CROSS` (or None for -r with non-fC/sC)
3. `magroute = misc.C4Buy.magnetic_route(...)` (or None for -r branches)
4. `RRPZ = True if 'RRPZ' in magroute and magroute['RRPZ'] == True else None`
5. `j.data['Last_MP'] = j.data['MP']`

**Post-call sequence (lines 3271–3364):**
1. `to_remove_tracker.append(j)` if `Datatmp['DeleteTrack'] == True`
2. `j.data = Datatmp['data']`
3. `j.data['Last_MP'] = j.data.get('Last_MP', j.data['MP'])`
4. Track insert: `tracker.insert(...)` if `maginsert != None and j.data['MP'] != 3`
5. `Data_order = AQMag(magroute)` (or default false dict)
6. FSA open order if `entryFS` in Datatmp and `'FSA' in magroute["orders"]`
7. Regular open order if `Data_order['entry']` and not FSA and not `trackActive(j.id)`
8. TP1x/TP2x tracker appends if `Data_order['entryTP1x/2x']`
9. `TPAction.append({"orders": RMSCode, ...})` if `Datatmp['magexit'] is True`
10. `TPAction.append({"orders": magroute["orders"]['EA'], ...})` if `Data_order['exit']`
11. `LatestData.extend(...)` for 2nd-cross logging (only if `MagCrossType` is not `-r` and `CROSS in sC`)
12. `var_dhistorymag = dhistory(var_dhistorymag, Datatmp['dhistorymag'])` if key present
