# PORT-SPEC: cap_route — InitCap / DoubleTrack / PrepCap + MaxCap_number progression

**Source file:** `modules/cycles/__init__.py`
**Primary region:** lines 1686–1828
**Supporting call-sites (process loop):** lines 2157–2186, 2992–3008, 3040–3064, 3087–3096, 3124–3133, 3205–3220, 3401–3415
**MaxCap_number write-sites:** lines 357, 1133, 3126–3133, 3232–3236, 4396, 4468, 4540

---

## 1. Module-Level Globals (read/written by this region)

| Name | Type | Module-level init | Semantics |
|---|---|---|---|
| `fC` | tuple | `(-.1, -1)` (line 28) | "first cross" CROSS values (negative crossings) |
| `C5_RR` | bool | `False` (line 75) | Whether C5 RR continuation is active |
| `ActiveC5_RR` | bool | `False` (line 76) | C5 RR currently active flag |
| `Start_Caproute` | bool | `True` (line 72) | Whether cap-route initiation is allowed |
| `C3CapStart` | bool | `True` (line 50) | C3 cap-start toggle |
| `MaxCap_number` | int | `0` (line 74) | MR counter gate for cap-route lifecycle (0→3) |
| `MagRouteGlobal` | dict | `{'MCNum':0,'MRNum':0,'NewStartCapRoute':True,'RRStartCapRoute':True,'NewC5MagRoute':False,'TpPdLNum':'0'}` (line 80) | Shared magnetic route counters; `NewStartCapRoute` and `RRStartCapRoute` keys used by cap initiation logic |
| `xlabels` | list | module-level, set by main | Datetime index; accessed as `xlabels[cData]` for timestamp strings |
| `tracker` | TrackerList | module-level | Live track objects; Insert/append mutated in-place by callers of these functions |
| `to_remove_tracker` | list | cleared each candle at line 2015 | Accumulates tracks to remove after the for-j loop |

---

## 2. Constants Used by This Region

| Constant | Semantics |
|---|---|
| `MISC_C4_CAP` | Track cycle for a pending cap route (PrepCap stage) |
| `MISC_C4_CAP_BUY` | Track cycle for a triggered 2xCap buy |
| `MISC_CAP_BUY` | Track cycle for the downstream cap-buy TP route |
| `BUY_CAPACITY_ROUTE` | Track `_for` value: cap route accumulation |
| `BUY_ON_1ST_CROSS` | Track `_for` value: 2xCap buy trigger |

---

## 3. Function: `InitCap(status, CROSS)` — lines 1686–1692

**Signature:** `InitCap(status: int, CROSS) -> str | None`

**Behavior:** Pure predicate — reads module globals `C3`, `C4` and module function `sling.qualify`. Returns a string tag or `None`.

**Branch order (exact — do not reorder):**
1. `status == 7 AND CROSS == -1 AND sling.qualify(C3['mdl']['macd'], C4['mdl']['macd'])` → return `"CapC4Start"`
2. `status == 5 AND CROSS == -1` → return `"CapC3Start"`
3. else → return `None`

**Globals read:** `C3`, `C4` (module-level cycle dicts), `sling` module.
**Globals written:** none.
**No side effects.**

---

## 4. Function: `DoubleTrack(cData, TrackObj, status, CROSS, data, point, sr)` — lines 1695–1719

**Signature:** `DoubleTrack(cData, TrackObj, status, CROSS, data, point, sr) -> dict`

**Purpose:** Decides whether a MAG-route track (MISC_MAGROUTE / MISC_STP_F03 / MISC_MAGROUTE_MAIN) should also spawn a new `MISC_C4_CAP` "double" track or a new `MISC_MAGROUTE` C5-double track, on a negative first cross.

**Return dict keys always present:** `DeleteTrack`, `data`, `capinsert`, `typeInsert` (when applicable), `magC5insert`.
Optional key: `dhistorymag`, `MAGDATA`.

**Branch order (exact):**

```
capDoubleCheck = InitCap(status, CROSS)   # line 1696
```

1. **Branch A** — `capDoubleCheck in ("CapC4Start", "CapC3Start")`:
   - Returns `{'DeleteTrack': False, 'data': data, 'capinsert': True, 'typeInsert': 'double', 'magC5insert': False, 'dhistorymag': f" [1stC | doublective] ${TrackObj.id}"}`
   - **No MAG_DATA constructed.** Caller (process loop) will call `misc.C4Buy.new_capC52mag(status, CROSS, C3, C4, sr, timestamp, "double")` to build the cap track data.

2. **Branch B** — `status == 9 AND CROSS == -1 AND sling.qualify(C3['mdl']['macd'], C4['mdl']['macd'], C5['mdl']['macd'])`:
   - Constructs `MAG_DATA` dict inline with C5-double fields (keys: `TpPdL.C5_Double`, `PdHMag`, `PdLMag`, `MdHMag`, `MdLMag`, `Cross`, `SR`, `MP`, `CapRoute`, `typeCap`, `TpPdLData`).
   - Notably: `'typeCap': "double"`, `'Cross': {'TpPdL': CROSS}`, `'MP': 0`, `'CapRoute': []`.
   - `TpPdLData.time` = `xlabels[cData].strftime('%Y-%m-%d %H:%M:%S')`.
   - Returns `{'DeleteTrack': False, 'data': data, 'capinsert': False, 'typeInsert': 'double', 'magC5insert': True, 'MAGDATA': MAG_DATA, 'dhistorymag': ...}`.
   - Caller inserts a new `MISC_MAGROUTE` track from `MAGDATA`.

3. **Default** — returns `{'DeleteTrack': False, 'data': data, 'magC5insert': False, 'capinsert': False}`.

**Globals read:** `C3`, `C4`, `C5`, `sling`, `xlabels`.
**Globals written:** none (all side effects happen in the caller via the returned dict).

**Caller guard (critical — do NOT call unconditionally):**
```python
# line 2992 (also 3040, 3087, 3205, 3401 — identical guard)
trackInsert = DoubleTrack(...) if (
    CROSS in fC
    and j.data['MP'] >= 0
    and (j.data['MP'] < 3 or MaxCap_number != 3 and j.data['CapRoute'] != 'double')
) else {'DeleteTrack': False, 'data': j.data, 'capinsert': False, 'magC5insert': False}
```
Precedence note: `MaxCap_number != 3 and j.data['CapRoute'] != 'double'` is evaluated together (Python `and` short-circuit), so the full condition is:
`j.data['MP'] < 3 OR (MaxCap_number != 3 AND j.data['CapRoute'] != 'double')`.

**Post-call logic (process loop):**
- If `trackInsert['capinsert'] == True`:
  - Deduplication guard: `not any(track.cycle == MISC_C4_CAP and track.id.split(':')[1] == timestamp for track in tracker)`.
  - If no duplicate: call `trackActive_delOldDoubleCap(newid)` (marks older `MISC_C4_CAP` tracks' `invalidCap = True`), then `tracker.insert(index+1, Track(newid, MISC_C4_CAP, BUY_CAPACITY_ROUTE, captrack))` where `captrack = misc.C4Buy.new_capC52mag(status, CROSS, C3, C4, sr, timestamp, "double")`.
- If `trackInsert['magC5insert'] == True`:
  - Deduplication guard: `not any(track.cycle == MISC_MAGROUTE and track.id.split(':')[1] == timestamp for track in tracker)`.
  - If no duplicate: `tracker.insert(index+1, Track(idmagC5, MISC_MAGROUTE, TP_ON_NEXT_2ND_CROSS, trackInsert['MAGDATA']))`.

---

## 5. Function: `PrepCap(cData, TrackObj, status, CROSS, data, point, tFinal)` — lines 1721–1828

**Signature:** `PrepCap(cData, TrackObj, status, CROSS, data, point, tFinal: bool) -> dict | None`

**Purpose:** Per-candle state machine for an active `MISC_C4_CAP` track (`_for == BUY_CAPACITY_ROUTE`). Drives the 1xCap → 2xCap promotion and handles renewal/deletion. Mutates `data` in-place (passed by reference — dict).

**Global declarations at entry:** `global C5_RR` (line 1722).

**`tFinal` meaning:** `True` when `j.isDone()` (Track's cross count matches its `_for` target) — used to distinguish "at cross" from "in range" branches.

### 5.1 Pre-amble before branch ladder

Always executed first (no guard):
- `PrepActive = True`
- `capInitCheck = InitCap(status, CROSS)` — used in multiple branches below.

### 5.2 2xCapPdH / 2xCapMdH accumulation (unconditional on `CROSS in fC`)

Lines 1742–1746 — runs BEFORE the main branch ladder:
```python
if CROSS in fC:
    data['2xCapPdH'] = point['h']
    data['2xCapMdH'] = point['c']
```
**Critical:** this is an unconditional overwrite (not a `Highest` accumulation) on every negative first cross. It is NOT the same as the `Highest` accumulation at lines 1772–1773.

### 5.3 Renewal / Delete branch (before PdL-invalid check)

Lines 1751–1756 — **checked second**:
```python
if capInitCheck == "CapC4Start"
   or (capInitCheck == "CapC3Start"
       and data["RestartCap"] == False
       and data["1xCap"] != 0):
    PrepActive = False
    return {'DeleteTrack': True, 'data': data, 'capinsert': True, 'typeInsert': 'renew',
            'dhistorycap': f" [CAP0 | Renew] ${TrackObj.id}"}
```
- Sets `PrepActive = False` before return.
- Caller at line 2174 handles `typeInsert == 'renew'`: if `not Start_Caproute AND j.data['typeCap'] == "init"`, generates a fresh `newid`, calls `misc.C4Buy.new_capC52mag(status, CROSS, C3, C4, sr, timestamp, j.data['typeCap'])`, inserts as new `MISC_C4_CAP` track at `index+1`. Sets `Start_Caproute = True` if `typeCap == "init"`.

Lines 1757–1760 — **RestartCap deactivation sub-branch** (does NOT return — falls through):
```python
elif CROSS in fC and data["RestartCap"] == True
     and (status == 3 or (status == 7 and not sling.qualify(...))):
    data["RestartCap"] = False
```

### 5.4 PdL-invalid deletion (CROSS in fC path)

Lines 1763–1768:
```python
if CROSS in fC and data["CapInitPdL"] > data["MSPdL"]:
    C5_RR = False   # global write
    return {'DeleteTrack': True, 'data': data,
            'capinsert': None if capInitCheck is None else True,
            'typeInsert': None if capInitCheck is None else "renew",
            'dhistorycap': ...}
```
**Global side effect:** sets `C5_RR = False`.

### 5.5 Main 1xCap / 2xCap ladder (only when `PrepActive == True`)

**Branch 1 — signal < macd OR fcrosses==1, CROSS==False** (lines 1771–1775):
```python
if PrepActive and (point['signal'] < point['macd'] or TrackObj.fcrosses == 1) and CROSS == False:
    data['2xCapPdH'] = misc.C4Buy.Highest(point, data['2xCapPdH'], 'h')
    data['2xCapMdH'] = misc.C4Buy.Highest(point, data['2xCapMdH'], 'macd')
    return {'DeleteTrack': False, 'data': data, 'capinsert': None}
```

**Branch 2 — signal > macd OR fcrosses==0, CROSS==False** (lines 1776–1778):
```python
elif PrepActive and (point['signal'] > point['macd'] or TrackObj.fcrosses == 0) and CROSS == False:
    data['MSPdL'], data['time_MSPdL'] = misc.C4Buy.Lowest(timestamp, point, data['MSPdL'], data['time_MSPdL'], 'l')
    return {'DeleteTrack': False, 'data': data, 'capinsert': None}
```

**Branch 3 — tFinal==True, CROSS==0.1 (negative 2ndC)** (lines 1779–1785):
```python
elif PrepActive and tFinal is True and CROSS == 0.1:
    data["1xCap"] += 0   # no-op increment (confirms 1xCap count unchanged)
    CAP_INSERT = {'index': 1, 'id': TrackObj.id, 'cycle': MISC_C4_CAP,
                  '_for': BUY_CAPACITY_ROUTE,
                  'magdata': {"1xCap": data["1xCap"], "2xCapPdH": -inf, "2xCapMdH": -inf,
                              "MSPdL": inf, 'time_MSPdL': timestamp, **data}}
    return {'DeleteTrack': True, 'data': data, 'capinsert': CAP_INSERT,
            'typeInsert': 'reinsert', 'dhistorycap': f" [CAP0 | {data['1xCap']}-1xcap] ..."}
```
- `data["1xCap"] += 0` is intentional (no increment on negative 2ndC — the count carries unchanged into the reinserted track).
- `CAP_INSERT['magdata']` resets `2xCapPdH`, `2xCapMdH`, `MSPdL` to sentinel values (−∞, −∞, +∞).

**Branch 4 — tFinal==True, CROSS==1, CapInitPdL > MSPdL (invalid)** (lines 1786–1791):
```python
elif PrepActive and tFinal is True and CROSS == 1 and data["CapInitPdL"] > data["MSPdL"]:
    C5_RR = False   # global write
    return {'DeleteTrack': True, 'data': data,
            'capinsert': None if capInitCheck is None else True,
            'typeInsert': None, 'dhistorycap': ...}
```

**Branch 5 — tFinal==True, CROSS==1, CapInitPdL <= MSPdL (valid)** (lines 1792–1809):
```python
elif PrepActive and tFinal is True and CROSS == 1 and data["CapInitPdL"] <= data["MSPdL"]:
```
Three inner sub-branches in order:

- **5a — 2xCap valid** (line 1793):
  ```python
  if ((data['2xCapPdH'] > data['nR50'] and data['half'] == 3)
      or (data['2xCapPdH'] > data['nS50'] and data['half'] == 1))
     and data['1xCap'] >= 1:
      CAP_INSERT = {'index': 1, 'id': TrackObj.id, 'cycle': MISC_C4_CAP_BUY,
                    '_for': BUY_ON_1ST_CROSS,
                    'magdata': {'quadrant_2xcap': data['half'],
                                'close_capbuy': point['c'],
                                'TpPdL': point['l'],
                                'time_TpPdL': timestamp, **data}}
      return {'DeleteTrack': True, ..., 'typeInsert': '2XcapV', ...}
  ```
  Promotes to `MISC_C4_CAP_BUY` / `BUY_ON_1ST_CROSS`.

- **5b — 1xCap increment** (line 1799):
  ```python
  elif data['half'] == 3 or data['half'] == 1:
      data["1xCap"] += 1
      CAP_INSERT = {'index': 1, ..., 'cycle': MISC_C4_CAP, '_for': BUY_CAPACITY_ROUTE,
                    'magdata': {"1xCap": data["1xCap"], "2xCapPdH": -inf, "2xCapMdH": -inf,
                                "MSPdL": inf, 'time_MSPdL': timestamp, **data}}
      return {'DeleteTrack': True, ..., 'typeInsert': 'reinsert', ...}
  ```
  Increments `1xCap` by 1 and reinserts as a fresh `MISC_C4_CAP` track (resets accumulation sentinels).

- **5c — invalid quadrant** (line 1808):
  ```python
  else:
      return {'DeleteTrack': True, 'data': data, 'capinsert': None}
  ```

**Branch 6 — tFinal==False, CROSS != False** (line 1810):
```python
elif PrepActive and tFinal is False and CROSS != False:
    return {'DeleteTrack': False, 'data': data, 'capinsert': None}
```

**Implicit fall-through** (lines 1812–1813): `else: None` — Python returns `None`. This is a valid code path in the reference. The caller must tolerate `None` from `PrepCap` (but in practice the call at line 2167 is guarded by `j._for == BUY_CAPACITY_ROUTE` and the same-candle id guard).

**Globals read:** `fC`, `xlabels`, `sling`.
**Globals written:** `C5_RR` (set to `False` in branches 5.4 and 5.5 Branch 4).

---

## 6. How the Process Loop Calls PrepCap (line 2157–2186)

```python
if j._for == BUY_CAPACITY_ROUTE:
    if 'invalidCap' in j.data and j.data['invalidCap'] == True:
        to_remove_tracker.append(j)
    else:
        # Guard: skip if track was just inserted on this same candle
        Datatmpcap = PrepCap(i, j, status, CROSS, j.data, point,
                             True if j.isDone() else False) \
                     if (j.id).split(":")[1] != xlabels[i].strftime('%Y%m-%d%H-%M%S') \
                     else {'DeleteTrack': False, 'data': j.data, 'capinsert': None}
        j.data = Datatmpcap['data']
        # reinsert/2XcapV insert
        if Datatmpcap['capinsert'] is not None and Datatmpcap['typeInsert'] != 'renew':
            tracker.insert(index+1 if Datatmpcap['capinsert']['index'] != 0 else 0,
                           Track(Datatmpcap['capinsert']['id'],
                                 Datatmpcap['capinsert']['cycle'],
                                 Datatmpcap['capinsert']['_for'],
                                 Datatmpcap['capinsert']['magdata']))
        # renew insert (only if typeCap == "init" and Start_Caproute is False)
        if (Datatmpcap['capinsert'] is not None
                and Datatmpcap['typeInsert'] == 'renew'
                and not Start_Caproute
                and j.data['typeCap'] == "init"):
            newid = str(uuid4()) + ":" + xlabels[i].strftime('%Y%m-%d%H-%M%S:')
            Start_Caproute = True if j.data['typeCap'] == "init" else Start_Caproute
            tracker.insert(index+1, Track(newid, MISC_C4_CAP, BUY_CAPACITY_ROUTE, captrack)) \
                if (captrack := misc.C4Buy.new_capC52mag(
                        status, CROSS, C3, C4, sr,
                        xlabels[i].strftime('%Y-%m-%d %H:%M:%S'),
                        j.data['typeCap'])) is not None else None
        to_remove_tracker.append(j) if Datatmpcap['DeleteTrack'] else None
```

**Same-candle skip rule:** If `(j.id).split(":")[1] == xlabels[i].strftime('%Y%m-%d%H-%M%S')`, PrepCap is NOT called — the track just inserted on this candle is left untouched until the next candle. This is exact timestamp string comparison (format `%Y%m-%d%H-%M%S`).

---

## 7. MaxCap_number Progression (0 → 3)

`MaxCap_number` is an **integer gate** (0 or 3; never incremented to 1 or 2 in the live code). All intermediate-value logic is commented out.

### Resets to 0:
| Site | Condition |
|---|---|
| Line 74 | Module init |
| Line 357 | Inside `F02RRTrack` when `MP-doublehit==2` (double-hit invalidation) |
| Line 4396 | C3 first cross (status==5, CROSS==-1): if no active `RestartCap==True` track |
| Line 4468 | C4 first cross (status==7, CROSS==-1): same guard |
| Line 4540 | C5 first cross (status==9, CROSS==-1): same guard |

**Guard for C3/C4/C5 resets (lines 4392, 4466, 4539):**
```python
if (not tracker or not any(
        item.cycle == MISC_C4_CAP and item.data['RestartCap'] == True
        for item in tracker)):
    MaxCap_number = 0
    # ... insert new MISC_C4_CAP track
```
MaxCap_number is reset to 0 ONLY when no live `MISC_C4_CAP` track has `RestartCap == True`, and only on specific cycle-status first-cross events, and only after `2023-07-02T17:00:00`.

### Set to 3 (terminal / end-of-route):
| Site | Condition |
|---|---|
| Line 3126–3133 | `j.cycle == MISC_MAGROUTE, j._for == TP_ON_NEXT_2ND_CROSS`: `if MaxCap_number == 3` branch sets globals for MCE state (also sets `Start_Caproute=True`, `ActiveC5_RR=False`, `C3CapStart=True`, `C5_RR=False`). MaxCap_number stays 3. |
| Line 3133 | Same block: `MaxCap_number = 3` (re-asserts) |
| Line 3232–3236 | `j.cycle == MISC_MAGROUTE_MAIN, j._for == TP_ON_NEXT_NEXT_NEXT_NEXT_NEXT_2ND_CROSS`: `if j.data['MP'] == 3`: sets `Start_Caproute=True`, `ActiveC5_RR=False`, `C3CapStart=True`, `C5_RR=False`, `MaxCap_number=3`, removes track. |

**Effect of MaxCap_number==3 on DoubleTrack guard:**
```python
# The guard (repeated at 4 sites):
CROSS in fC and j.data['MP'] >= 0
and (j.data['MP'] < 3 or MaxCap_number != 3 and j.data['CapRoute'] != 'double')
```
When `MaxCap_number == 3`:
- If `j.data['MP'] < 3` → DoubleTrack is still called (MP hasn't hit terminal yet).
- If `j.data['MP'] >= 3` → `MaxCap_number != 3` is False, so the guard whole right side is False → DoubleTrack bypassed.
- If `j.data['CapRoute'] == 'double'` → also bypassed regardless of MaxCap_number.

---

## 8. MagRouteGlobal / CapRoute[] Interplay

`data['CapRoute']` is a list on each MAG-route track data. It is:
- Initialized as `[]` when a new C5 or double track is created (e.g., line 4554, line 1710).
- Appended with `new_MP` dict at line 3171 (MISC_MAGROUTE n2ndC hit):
  ```python
  new_MP = {'MP_number': j.data['MP'], 'Active_status': False,
             'data': {'half': None, 'nR25': None, 'nS75': None,
                      'sr': None, 'MSPDL': None, '2xCapPdH': None, '1xCap': 0}}
  j.data['CapRoute'].append(new_MP)
  ```
- Read in DoubleTrack guard as `j.data['CapRoute'] != 'double'` — checked as a STRING comparison against a LIST. In the reference this never evaluates True (a list is never equal to the string `'double'`); the effective guard collapses to just `MaxCap_number != 3` for that clause. This is a reference quirk — do NOT "fix" it.

`MagRouteGlobal['NewStartCapRoute']` (line 80) and `MagRouteGlobal['RRStartCapRoute']` are set at module init but the commented-out `PrepCapStart` logic (line 1734) shows they were the original gate; the live code no longer reads them in the 1686–1828 region.

---

## 9. Exclusion Edges

The following lines in `__init__.py` are **NOT part of System A scope** and must not be ported. They touch the cap_route data structs but belong to System B:

| Lines | What |
|---|---|
| 3468–4106 | AQ/single-story `orders_copy` loop (`AQlogic` pass) — entire block excluded |
| 4043, 4096 | `MRCEnd` calls inside AQ-pass only — excluded (the function itself at lines 1928–1962 stays in scope for its 3347/3364/3370 call sites) |
| `C4Buy.py:423–461` | `AQfn_eth`/`AQfn_btc` — excluded |

The `BUY_CAPACITY_ROUTE` and `BUY_ON_1ST_CROSS` for-loops in `process()` (lines 2157–2283) are entirely in scope — they drive System A cap emission.

---

## 10. Faithful-Port Risks

1. **`data["1xCap"] += 0` is not a bug.** Branch 3 of PrepCap (CROSS==0.1) increments by zero — the count is intentionally not increased on a negative 2ndC reinsert. Only Branch 5b (CROSS==1, valid quadrant) increments by 1. Any "fix" here will break 1xCap→2xCap promotion counts.

2. **Unconditional 2xCapPdH overwrite at line 1744.** When `CROSS in fC`, `data['2xCapPdH'] = point['h']` is an assignment, not a `Highest()` call. This runs before the Branch 1 `Highest()` accumulation. Both can fire on the same candle (only when `CROSS in fC AND CROSS == False` simultaneously — which is impossible since `CROSS in fC` means `CROSS in (-.1, -1)` and `CROSS == False` is a different value). In practice the two paths are mutually exclusive, but the pre-amble assignment at 1744 runs first and the Branch 1 `Highest()` at 1772 runs on `CROSS == False` candles. Preserve exact ordering.

3. **Same-candle skip guard (line 2167).** The timestamp string format used is `%Y%m-%d%H-%M%S` (NOT `%Y%m%d%H%M%S`). The hyphen positions are non-standard. This must be reproduced exactly — the id split index is `":".split(":")[1]`.

4. **`CapRoute != 'double'` list-vs-string comparison.** At all four DoubleTrack call-site guards, `j.data['CapRoute'] != 'double'` compares a list to a string and is always True. Do NOT normalize this to a meaningful check.

5. **`typeInsert` key absent in some return dicts.** The `else` branch at line 1719 and the default `{'DeleteTrack': False, 'data': data, 'capinsert': False}` do not include `typeInsert`. The caller at line 2169 reads `Datatmpcap['typeInsert']` only when `capinsert is not None`, so this is safe — but the port must not add `typeInsert` to branches that don't have it, or the `None` capinsert guard will behave differently.

6. **`PrepCap` returns `None` on the implicit fall-through** (line 1813: `else: None`). The caller is not guarded against this. In the reference this path is reportedly unreachable in production runs but must not raise AttributeError in the port. Safest port: return `{'DeleteTrack': False, 'data': data, 'capinsert': None}` for this branch (matches the spirit of all other non-action branches).

7. **`MaxCap_number` only ever takes values 0 or 3.** All commented-out increment logic (`MaxCap_number += 1` etc.) is dead. Do not port those comments as real logic.

8. **Global state order in `process()` globals declaration (line 1966–1971).** `MaxCap_number`, `Start_Caproute`, `ActiveC5_RR`, `C3CapStart`, `C5_RR` are all declared `global` at entry to `process()`. Any clean-architecture encapsulation must preserve write-visibility across the entire per-candle call.

9. **`data` dict is mutated in-place AND returned.** `PrepCap` both modifies `data[...]` fields directly and returns `{'data': data}`. The caller reassigns `j.data = Datatmpcap['data']` (line 2168), which is effectively a no-op since it's the same object. In a clean-arch port, do NOT deep-copy `data` before passing it to `PrepCap` — the in-place mutations must be visible after the call.

10. **`trackActive_delOldDoubleCap` side-effect.** Called before inserting the new double cap track. It sets `invalidCap = True` on all existing `MISC_C4_CAP` tracks with an earlier timestamp than `newid`. This must run before the `tracker.insert` — not after.

---

## 11. External Dependencies

| Dependency | What is called |
|---|---|
| `sling.qualify(macd1, macd2[, macd3])` | Sling qualification predicate (2 or 3 args) |
| `misc.C4Buy.Highest(point, current, field)` | Running max accumulator |
| `misc.C4Buy.Lowest(timestamp, point, current, time_current, field)` | Running min accumulator |
| `misc.C4Buy.new_capC52mag(status, CROSS, C3, C4, sr, timestamp, typeCap)` | Builds the initial `MISC_C4_CAP` track data dict; called by process() loop, not by PrepCap/DoubleTrack directly |
| `trackActive_delOldDoubleCap(newid)` | Marks older `MISC_C4_CAP` tracks' `invalidCap=True`; called by process loop after DoubleTrack returns `capinsert==True` |
| `dhistory(cData, ndata)` | History string merge utility (line 956) |
| `uuid4()` (stdlib) | New track id generation: `str(uuid4()) + ":" + xlabels[i].strftime('%Y%m-%d%H-%M%S:')` |

---

## 12. Track Data Fields Owned by This Region

These are keys in `j.data` (or `data` parameter) that PrepCap reads and/or writes:

| Key | Type | Semantics |
|---|---|---|
| `1xCap` | int | Number of completed 1x-cap cycles; starts at 0 |
| `2xCapPdH` | float | Running highest price-high during 2xCap accumulation; init −∞ |
| `2xCapMdH` | float | Running highest MACD during 2xCap accumulation; init −∞ |
| `MSPdL` | float | Running minimum price-low (min-support PdL); init +∞ |
| `time_MSPdL` | str | Timestamp of MSPdL update |
| `CapInitPdL` | float | PdL at cap initiation — used for PdL-invalid check (read-only here) |
| `RestartCap` | bool | Whether this cap track is in restart mode |
| `typeCap` | str | `"init"` or `"double"` — set at track creation; read here for renewal routing |
| `half` | int | Quadrant indicator: 1 (lower half, nS) or 3 (upper half, nR) |
| `nR50` | float | SR 50% resistance level (nR side) |
| `nS50` | float | SR 50% support level (nS side) |
| `nR25` | float | SR 25% resistance level (for 2xCap valid check caller side) |
| `CapRoute` | list | List of MP snapshots appended at each n2ndC hit |
| `invalidCap` | bool | Set True by `trackActive_delOldDoubleCap`; checked at line 2158 |
| `MP` | int | Magnetic route counter (0–3); read-only in PrepCap, mutated by Magroute functions |
