# AQ Loop Tail — Port Spec

**Source file:** `reference_main_crypto2/modules/cycles/__init__.py`
**Exact line range:** 3920–4106 (per-order loop tail, inside the `for o in orders_copy` loop started at 3470)
**Region context:** This is the tail of the AQ pass that runs AFTER the main EPQ/GTAtype routing blocks (lines 3586–3919). It executes once per qualifying order (i.e., orders whose `o_route` is in `tp_dict`, `CROSS != False`, and `tp_dict[o_route]['id_mag'] == o['data']['id_mag']`).

---

## 1. Prerequisite State (set before this region begins)

The following locals are already computed by the time line 3920 is reached:

| Local | Set at | Value |
|---|---|---|
| `AQnum` | 3567 | `profitdata` unless `AQ` is a valid finite float, in which case `AQ`; see fallback rule below |
| `MRfinal` | 3537–3543 | Integer: `cMP_value` (equal case), `6` (cMP-lMP>1), `lMP_value+4` (cMP-lMP==1) |
| `cMP_value` / `lMP_value` | 3532–3533 | From `tp_dict[o_route]['cMP']` / `tp_dict[o_route]['lMP']` |
| `AQglobal` | mutated by preceding blocks | All keys potentially modified |
| `PreAQRangetimeTmp` / `PostAQRangetimeTmp` | 3579 | Output of `PrePostRange(i)` |

**AQnum fallback rule (line 3567):**
```
AQnum = profitdata  if  AQ in {float('-inf'), -inf, inf, None}
                     or str(AQ) in {'inf', '-inf'}
                     or math.isnan(AQ)
        else AQ
```
where `profitdata` is computed at 3558–3565 (sign-flipped for SA/SA-EA, zeroed for FSA-EA/FSA).

---

## 2. Lines 3920–4010 — Continued EPQ Routing (still mutating AQglobal['GTAtype'])

These elif branches continue the giant if/elif chain that started around line 3832. They all operate inside the `if 'FSA-ID' not in o_route:` guard (line 3588).

### Branch: blue / cMCE-MR1-blue (3916–3920)
**Condition:** `AQglobal['route'] == 'blue' AND AQglobal['GTAtype'] == 'cMCE-MR1-blue' AND o['data']['MRnum'] in (0,4) AND global_manager_core.get_MagRouteGlobal()['TpPdLNum'] != 'C5'`
**Writes:**
- `AQglobal['cMC'] = o['data']['id_mag']`
- `AQglobal['cMR'] = o['data']['MRnum']`
- `AQglobal['GTAtype'] = f"sva-cMCE-MR1-{AQglobal['route']}"` (evaluates to `"sva-cMCE-MR1-blue"`)

### Branch: blue / FpfaNum>=5 / cMR mismatch (3921–3923)
**Condition:** `AQglobal['route'] == 'blue' AND AQglobal['FpfaNum'] >= 5 AND AQglobal['cMR'] != o['data']['MRnum']`
**Writes:**
- `AQglobal['SvA']['Fpfa'] += AQnum`
- `AQglobal['GTAtype'] = f"sva-Fpfa-{AQglobal['route']}"` (= `"sva-Fpfa-blue"`)

### Branch: blue / VAnum in (1,0) / cCycle=="Fpfa" (3924–3955)
**Condition:** `AQglobal['route'] == 'blue' AND AQglobal['VAnum'] in (1,0) AND AQglobal['cCycle'] == "Fpfa"`
Sub-branches pivot on `o['data']['MRnum']` and `global_manager_core.get_MagRouteGlobal()['TpPdLNum']`:
- `MRnum==0 AND TpPdLNum != 'C5'`:
  - If `AQglobal['FpfaNum'] != 0`: `AQglobal['cCycle'] = "pfa"`
  - Else: `AQglobal['SvA']['Fpfa'] += AQnum`, `AQglobal['GTAtype'] = 'sva-OfFpfaMR1-Blue'`, `AQglobal['cMC'] = o['data']['id_mag']`
- `MRnum==0 AND TpPdLNum == 'C5'`:
  - `AQglobal['cMC'] = o['data']['id_mag']`
  - If `AQnum > 5 AND MRnum < 6`: `AQglobal['FpfaNum'] = AQnum`, `GTAtype = 'cMCE-fpfa-blue(C5)'`, `cMR = MRnum`
  - Elif `AQnum < 5 AND MRnum < 6`: `GTAtype = 'fpfa-lt5-blue'`, `SvA['Fpfa'] += AQnum`
- `MRnum > 0 AND MRnum < 6`:
  - `AQglobal['cMC'] = o['data']['id_mag']`
  - If `AQnum > 5 AND MRnum < 6`: `FpfaNum = AQnum`, `GTAtype = 'fpfa-blue'`, `cMR = MRnum`
  - Elif `AQnum < 5 AND MRnum < 6`: `GTAtype = 'fpfa-lt5-blue'`, `SvA['Fpfa'] += AQnum`

### Branch: cCycle=="pfa" (3967–3999)
**Condition:** `AQglobal['cCycle'] == "pfa"` (after Set25AQ check at 3959)
- If `FpfaNum == 0`:
  - If `AQnum < 5`: `GTAtype = f'fpfa-lt5-{AQglobal["route"]}'`
  - Else:
    - If `cMC == o['data']['id_mag']`: `GTAtype = f'fpfaaa-{AQglobal["route"]}'`, `pfaNum == AQnum` (**NOTE: `==` not `=`; this is a no-op comparison in the reference, not assignment**)
    - Else: `GTAtype = f'sva-fpfaa{AQglobal["route"]}'` (**note: no hyphen before route string**)
  - `AQglobal['cCycle'] == "Fpfa"` (**again `==` not `=`; no-op**)
  - `SvA['Fpfa'] += AQnum`
  - `cMC = o['data']['id_mag']`
  - `cMR = o['data']['MRnum']`
- Elif `AQnum > 5 AND MRnum < 6`: `pfaNum = AQnum`, `GTAtype = f'pfa-{AQglobal["route"]}'`, `cMR = MRnum`
- Elif `AQnum < 5 AND MRnum < 6 AND pfaNum == 0`: `GTAtype = f'pfa-lt5-{AQglobal["route"]}'`, `AQglobal['cCycle'] == "pfa"` (**no-op**), `SvA['Fpfa'] += AQnum`, `cMC = o['data']['id_mag']`, `cMR = MRnum`

**Critical bugs to faithfully reproduce:**
- Line 3978: `AQglobal['pfaNum'] == AQnum` — comparison, NOT assignment. Port must reproduce this (i.e., skip the assignment).
- Line 3981: `AQglobal['cCycle'] == "Fpfa"` — comparison, NOT assignment. Port must skip.
- Line 3995: `AQglobal['cCycle'] == "pfa"` — comparison, NOT assignment. Port must skip.

---

## 3. Lines 4011–4019 — Set25AQ Accumulation

Executed unconditionally (outside the EPQ elif chains) for every qualifying order.

```
if AQglobal["cCycle"] == "VA" and AQglobal['GTAtype'] == "GVA-ResetPre":
    AQglobal['Set25AQ'] += 0

elif AQglobal["cCycle"] != "GVA":
    AQglobal['Set25AQ'] += (AQnum if AQnum > 0 else 0)

else:   # cCycle == "GVA"
    AQglobal['Set25AQ'] += 0
```

**Writes:** `AQglobal['Set25AQ']`
**Reads:** `AQglobal['cCycle']`, `AQglobal['GTAtype']`, `AQnum`

---

## 4. Lines 4022–4029 — GTA Accumulation

```
if AQglobal['GTAtype'] in ("FrA","GFpfa","Fpfa","Gpfa","pfa","Xpip-FrA",
                            f"Xpip-{AQglobal['route']}", "VoidFpfa"):
    AQglobal['GTA']['set']    += AQnum
    AQglobal['GTA']['single'] += AQnum
else:
    AQglobal['GTA']['set']    += 0
    AQglobal['GTA']['single'] += 0
```

**Key detail:** The f-string `f"Xpip-{AQglobal['route']}"` is evaluated at match time using the current value of `AQglobal['route']`. If `route` is `None` the string is `"Xpip-None"`.
**Writes:** `AQglobal['GTA']['set']`, `AQglobal['GTA']['single']`

---

## 5. Lines 4038–4044 — `close()` Call (Non-FSA-ID path)

**Guard:** Executed only when `'FSA-ID' not in o_route` (i.e., standard SA/BA/BA-EA/SA-EA orders).

```python
TPData = close(
    i,
    o['id'],
    point['c'],
    AQnum,
    False,
    False,
    Set25AQ=AQglobal['Set25AQ'],
    AQGTAtype=AQglobal['GTAtype'],
    GTA=AQglobal['GTA'],
    MCMR=f"{MRCEnd(lMP_value, MRfinal, orders, TPAction, CROSS, o['data']['id_mag'])}*{(o['data']['id_mag']).split('-', 1)[0]}",
    data=o['data']
)
```

### `MRCEnd` call (line 4043)
**Function signature:** `MRCEnd(pMP, cMP, order, tpaction, cross, id, RRPZ=None)` (defined at line 1928)
**Arguments:**
- `pMP = lMP_value` (previous MP from tp_dict)
- `cMP = MRfinal` (computed MR final value)
- `order = orders` (live orders list, AFTER `close()` has NOT yet removed this order — `close()` is called here and removes the order internally)
- `tpaction = TPAction` (before per-order TPAction filter at line 4102)
- `cross = CROSS`
- `id = o['data']['id_mag']`
- `RRPZ = None` (always None at this call site)

**MRCEnd logic (abbreviated):**
```
RRPZ != None  ->  return cMP - 4
RRPZ == None:
    ordercnt  = count of orders where order['data']['id_mag'] == id
    tpactcnt  = count of TPAction items where tpact['id_mag'] == id
    if pMP != cMP:
        if ordercnt != tpactcnt and ordercnt > tpactcnt:
            return pMP
        else:
            return cMP
    else:
        return cMP
```

**MCMR string format:** `f"{<MRCEnd_result>}*{<id_mag_prefix>}"` where prefix = `o['data']['id_mag'].split('-', 1)[0]` (everything before the first `-`).

### What `close()` does (dummy.py:59–117)
- Removes the matching order from the global `orders` list (mutates `orders` in-place via `orders.remove(i)`)
- Appends to the global `history` list a dict with these keys:
  - `'i'`: candle index
  - `'id'`: order id
  - `'cycle'`: `"SA"` if AQ key in `("SA","SA-EA")`, `"FSA"` if in `("FSA","FSA-EA")`, else `"BA"`
  - `'c'`: close price (`point['c']`)
  - `'close'`: `True`
  - `'short'`: from order
  - `'void'`: `False` (passed arg)
  - `'mC'`: `False` (passed arg)
  - `'AQfn'`: `f'{AQnum}'` (string-formatted float)
  - `'Set25AQ'`: `str(AQglobal['Set25AQ'])` (string)
  - `'AQGTAtype'`: `str(AQglobal['GTAtype'])` (string)
  - `'GTASingle'`: `str(AQglobal['GTA']['single'])` (string)
  - `'GTASet'`: `str(AQglobal['GTA']['set'])` (string)
  - `'MCMR'`: the full MCMR string (e.g., `"2*MC-001"`)
  - `'TpPdLnum'`: `o['data']['TpPdLData']['TpPdL']` if `data != None and data['TpPdLData'] != None and 'TpPdL' in data['TpPdLData']` else `None`
  - `'timeTpPdL'`: `o['data']['TpPdLData']['time']` if `data != None and data['TpPdLData'] != None and 'time' in data['TpPdLData']` else `None`
- Returns a dict (stored as `TPData`) with `'i'`, `'id'`, `'cycle'` (from order, not typeofaction), `'c'`, `'close'`, `'short'`, `'void'`, `'mC'`, `'AQfn'` — this return value is assigned to `TPData` but is not used further in the loop.

**history[-1] after `close()`** is this newly-appended dict. This is what `DataDetailTable("AQlogic")` reads.

---

## 6. Lines 4046–4065 — LatestData Mutation

**Guard:** `LatestData[-1]['time'] == xlabels[i].strftime("%Y-%m-%d %H:%M:%S")`
If the last LatestData row is timestamped at the current candle, three fields are stamped onto it:

```python
LatestData[-1]['AQnum']    = AQnum
LatestData[-1]['AQGTAtype'] = AQglobal['GTAtype']
LatestData[-1]['ExitType'] = (
    "SA(c)" + (f"-{int(o['data']['MRnum'])+1}" if int(o['data']['MRnum']) != 3 else "-END")
    if list(o['data']['AQ'].keys())[0] in ("SA","SA-EA")
    else
    "BA(c)" + (f"-{int(o['data']['MRnum'])+1}" if int(o['data']['MRnum']) != 3 else "-END")
)
```

**ExitType format rule:**
- AQ key in `("SA","SA-EA")`: `"SA(c)-{MRnum+1}"` or `"SA(c)-END"` if MRnum==3
- Otherwise: `"BA(c)-{MRnum+1}"` or `"BA(c)-END"` if MRnum==3
- `MRnum` here is `o['data']['MRnum']` which was set to `MRfinal` at line 3544.

The `else` branch (lines 4062–4065) is fully commented out. The guard-false path does NOT update LatestData.

---

## 7. Lines 4085–4097 — FSA-ID Path

**Guard:** `elif 'FSA-ID' in o_route` (mutually exclusive with the non-FSA-ID branch above)

```python
TPData = close(
    i, o['id'], point['c'],
    AQnum, False, False,
    Set25AQ=None,
    AQGTAtype='FS-GVA',
    GTA={'single':0,'set':0},
    MCMR=f"{MRCEnd(lMP_value, MRfinal, orders, TPAction, CROSS, o['data']['id_mag'])}*{(o['data']['id_mag']).split('-', 1)[0]}",
    data=o['data']
)
```

**Key differences from non-FSA-ID path:**
- `Set25AQ=None` (not `AQglobal['Set25AQ']`)
- `AQGTAtype='FS-GVA'` (literal string, not from `AQglobal`)
- `GTA={'single':0,'set':0}` (zeroed, not from `AQglobal`)
- No LatestData mutation (the lines 4046–4065 block is only inside the `if 'FSA-ID' not in o_route` block)
- `AQglobal` is NOT mutated by the EPQ branches (those are also guarded by `if 'FSA-ID' not in o_route` at line 3588)
- The FSA-ID path still calls `MRCEnd` with the same signature

---

## 8. Lines 4099–4106 — Cleanup and DataDetailTable Emission

These lines execute for BOTH FSA-ID and non-FSA-ID orders (outside all guards), at the very end of each per-order iteration:

```python
del tp_dict[o_route]                                          # line 4099

TPAction = [item for item in TPAction                         # line 4102
            if item["orders"] != o['route']]

DataDetailTable(None, history, orders, CROSS, i, point,       # line 4106
                "AQlogic")
```

### `del tp_dict[o_route]` (line 4099)
Removes the current order's key from the local `tp_dict` dict. `tp_dict` is rebuilt from `TPAction` at the start of each outer iteration (line 3509), so this has no persistent effect beyond the current order iteration.

### TPAction filter (line 4102)
**Semantics:** Remove entries from `TPAction` where `item["orders"] == o['route']`.
- `o['route']` is a set (e.g., `{'FSA-ID'}` or a multi-element frozenset-comparable set).
- The comparison is equality of the raw set, not frozenset. This works because `item["orders"]` stores the raw set as inserted into TPAction.

**Warning:** `orders` has already been mutated by `close()` (the matching order was removed). The `TPAction` filter runs AFTER `close()`.

### DataDetailTable(None, history, orders, CROSS, i, point, "AQlogic") (line 4106)
**This is the AQlogic row emission.** Called once per order, after `close()` has appended to `history`.

**Arguments:**
| Param | Value | Notes |
|---|---|---|
| `datalastest` | `None` | No LatestData passed |
| `datahistory` | `history` | Global history list; `history[-1]` is the just-appended close record |
| `dataorder` | `orders` | Global orders list AFTER `close()` removed this order |
| `datacross` | `CROSS` | Current candle's cross value |
| `datai` | `i` | Candle index |
| `datapoint` | `point` | Current candle point dict |
| `Flag` | `"AQlogic"` | Selects the AQlogic branch |

**DataDetailTable AQlogic branch logic (lines 1900–1926):**

Entry condition: `datacross in (fC, sC) or datacross != False`
- Since `CROSS != False` was required to reach this code path, this always fires.

Primary branch (line 1909):
```
if xlabels[datai].strftime('%Y-%m-%d %H:%M:%S') == xlabels[datahistory[-1]['i']].strftime('%Y-%m-%d %H:%M:%S'):
    Transferdata_tablereal.extend([
        misc.C4Buy.tableTransferCombine(
            xlabels[datai], datacross, None,
            {**datapoint, 'pdl': None, 'mdl': None, 'pdh': None, 'mdh': None},
            datahistory[-1],   # history record (the close row just written)
            None,              # LatestData = None
            dataorder[-1] if len(dataorder) >= 1 else None
        )
    ])
```

The secondary elif (line 1915) has the identical condition and body — it is unreachable dead code (both branches have the same string comparison).

**IndexError handler (line 1923):** Silently ignores `IndexError` (happens when `history` or `dataorder` is empty at call time). No row is emitted.

---

## 9. What Gets onto the Emitted Transferdata_tablereal Row

`tableTransferCombine` (C4Buy.py:211) is called with `LatestData=None`. Key column derivation:

| Column | Source | Rule |
|---|---|---|
| `time` | `xlabels[datai]` | `.strftime("%Y-%m-%d %H:%M:%S")` |
| `crossnum` | `LatestData` | `None` (LatestData is None) |
| `MR` | `history[-1]` via `dataTransferDetail` | `int(MCMR.split("*")[0]) + 1`, with special strings for 5,6,7,-3,-2,-1 |
| `MC_id` | `history[-1]['MCMR'].split("*")[-1]` | The id_mag prefix (e.g., `"MC-001"` part) |
| `EntryType` | `LatestData` | `None` (LatestData is None) |
| `ExitType` | `LatestData` then `closeAction(history)` | Since LatestData is None: `closeAction(history[-1])` = `f"{cycle}(c)-{MR}"` |
| `AQnum` | `history[-1]['AQfn']` | `round(float(history['AQfn']), 3)` |
| `AQGTAtype` | `history[-1]['AQGTAtype']` | String (already `str(...)` from `close()`) |
| `formula` | `LatestData` | `None` |
| `action` | `LatestData` | `None` |
| `MS/CBS/TP-PdL` | `LatestData` | `None` |
| `cross` | `CROSS` value | Mapped: -0.1→"+1stC", -1→"-1stC", 0.1→"-2ndC", 1→"+2ndC", else `str(cross)` |
| `open` | `point['o']` (but `datapoint` = `{**point, 'pdl':None,...}`) | Raw OHLC from point |
| `close` | `point['c']` | Raw |
| `bid` | `point['bidaskdata'][-1][1]` | `None` if `'bidaskdata' not in point` or `point['bidaskdata'] == 'None'` |
| `ask` | `point['bidaskdata'][-1][0]` | Same guard |
| `macd` | `point['macd']` | |
| `signal` | `point['signal']` | |
| `mdh` | `point['mdh']` | |
| `pdh` | `point['pdh']` | |
| `TpPdLnum` | `history[-1]` via `dataTransferDetail` | `history['TpPdLnum']` if not None, else None |
| `TpPdLtime` | `history[-1]` via `dataTransferDetail` | `history['timeTpPdL']` if not None, else None |
| `route` | `LatestData` | `None` |

**MR derivation detail (dataTransferDetail key="MR"):**

```
val = int(history['MCMR'].split("*")[0]) + 1
val == 7  -> "MCEND"
val == 6  -> "MR2END"
val == 5  -> "MR1END"
val == -3 -> "MR1+0"
val == -2 -> "MR2+0"
val == -1 -> "MR3+0"
else      -> str(val)
```

**ExitType via `closeAction(history[-1])`:**
```
action = 'c' if history['close'] else ('Short' if history['short'] else 'o')
return f"{history['cycle']}({action})-{dataTransferDetail(history, None, 'MR')}"
```
Since `close=True` always from `close()`, action is always `'c'`. So result: `f"{cycle}(c)-{MR}"`.

**Important:** When `LatestData` arg to `DataDetailTable` is `None` (as it always is for AQlogic), the `ExitType` field in the row comes from `closeAction(history[-1])`, NOT from the LatestData mutation at lines 4046–4065. The LatestData mutation updates the in-memory LatestData object but this is NOT passed to the AQlogic DataDetailTable call.

---

## 10. AQglobal Keys Touched (this region, lines 3920–4106)

| Key | Operations |
|---|---|
| `GTAtype` | Read and written in EPQ branches (3920, 3923, 3934, 3940, 3943, 3951, 3954, 3960, 3974, 3977, 3980, 3988, 3994, 4022–4029) |
| `cMC` | Written in several EPQ branches (3918, 3935, 3937, 3946, 3983, 3997) |
| `cMR` | Written in several EPQ branches (3919, 3941, 3952, 3984, 3998) |
| `SvA['Fpfa']` | `+=` in multiple branches (3922, 3933, 3944, 3955, 3982, 3996) |
| `FpfaNum` | Written at 3939, 3950 |
| `cCycle` | Written at 3930, 3942 (FSA-ID path skips); also no-op `==` at 3981, 3995 |
| `Set25AQ` | `+= 0` or `+= AQnum` at 4012, 4015, 4018 |
| `GTA['set']` | `+= AQnum` or `+= 0` at 4024, 4028 |
| `GTA['single']` | `+= AQnum` or `+= 0` at 4025, 4029 |
| `pfaNum` | No-op `==` at 3978; real write at 3987 |
| `route` | Read only (3920, 3921, 3924, 3974, etc.) — not written in this region |
| `VAnum` | Read only |
| `Xpip` | Read only |
| `FrA` | Read only |
| `SvA['VA']` | Not touched in this region |
| `PreAQ`, `PostAQ` | Not touched in this region |
| `VA2Check` | Not touched in this region |

---

## 11. Other State Read/Written

| State | Operation |
|---|---|
| `orders` (global list) | Mutated by `close()` — matched order is removed |
| `history` (global list) | Appended to by `close()` — one record per qualifying order |
| `TPAction` (global list) | Filtered at line 4102: items with `item["orders"] == o['route']` removed |
| `tp_dict` (local dict) | `del tp_dict[o_route]` at 4099; no persistent effect (rebuilt per outer iteration) |
| `LatestData` (global list) | `LatestData[-1]` mutated at 4057–4059 if timestamp matches |
| `Transferdata_tablereal` (global list) | Extended by `DataDetailTable("AQlogic")` — one new row per order |
| `global_manager_core.get_MagRouteGlobal()` | Read-only at 3916, 3927–3928, 3936, 3835, 3847, 3855, 3870 (some in preceding region but used to derive GTAtype affecting this region) |

---

## 12. SSRoute Call Sites in the Full AQ Pass (for reference)

`SSRoute` is called at lines 3592, 3610, and 3635 — all within the `if 'FSA-ID' not in o_route` guard and all before line 3920. It is NOT called within the 3920–4106 region. Calls in the preceding region:

| Line | Guard | Args |
|---|---|---|
| 3592 | `PreAQ.Rangetime == None AND PostAQ.Rangetime == None` | `(i, AQnum, o['data']['id_mag'], o['data']['MRnum'])` |
| 3610 | In-PreAQ-range reset branch | `(i, AQnum, o['data']['id_mag'], o['data']['MRnum'])` |
| 3635 | `else` (default path) | `(i, AQnum, o['data']['id_mag'], o['data']['MRnum'])` |

**SSRoute behavior (lines 242–265):**
- Reads `AQglobal['PreAQ']['Num']` and `AQglobal['PostAQ']['Num']` to determine `route` ('blue'/'pink') and `VAnum` (0/1).
- Constructs `AQglobaltemp` with `Xpip=dataAQ`, `cMC=cMC`, `cMR=cMR`.
- Applies `VA2Check()` update: if `VA2Check(AQglobaltemp, dataAQ) and cMC==MagrouteData['MC'] and cMR==MagrouteData['MR']`, sets `VAnum=2, Xpip=dataAQ, VA2Check=False`.
- Writes `AQglobal = AQglobaltemp.copy()` only if `AQglobal['route'] == None` OR `route != route and VAnum != VAnum`.

---

## 13. MRCEnd Call Summary (both AQ-pass call sites)

| Line | pMP | cMP | order | tpaction | cross | id | RRPZ |
|---|---|---|---|---|---|---|---|
| 4043 | `lMP_value` | `MRfinal` | `orders` | `TPAction` | `CROSS` | `o['data']['id_mag']` | `None` |
| 4096 | `lMP_value` | `MRfinal` | `orders` | `TPAction` | `CROSS` | `o['data']['id_mag']` | `None` |

Both are called with `RRPZ=None` so the `cMP-4` shortcut never fires at these sites. The result feeds directly into the `MCMR` f-string.

---

## 14. Faithful-Port Risks

1. **No-op `==` bugs must be reproduced faithfully.** Lines 3978 (`pfaNum == AQnum`), 3981 (`cCycle == "Fpfa"`), 3886 (`cCycle == "pfa"`), 3887 (`FpfaNum == 0`) — these are comparison expressions, not assignments. Reproducing them as assignments would change state and break parity.

2. **`orders` mutation order.** `close()` removes the current order from `orders` before `MRCEnd` counts `ordercnt`. Since `MRCEnd` receives `orders` by reference, it sees the post-removal state. In the port, `orders` must be passed to `MRCEnd` after `close()` has executed (or equivalently, the port must count excluding the current order).

3. **`datapoint` passed to `tableTransferCombine` is `{**point, 'pdl': None, 'mdl': None, 'pdh': None, 'mdh': None}` — a modified shallow copy.** The `mdh`/`pdh` keys from `point` are overridden to `None` in the spread, but `data['mdh']` in `tableTransferCombine` reads `data['mdh']` which is `None` after the spread. However, in the `tableTransferCombine` return, `'mdh': data['mdh']` is always `None` for AQlogic rows (since `datapoint` overrides them). This is intentional.

4. **`bid`/`ask` are `None` in static runs.** `point['bidaskdata']` is absent (or `'None'`) when `getDatabidask` returns `None`. The AQlogic row will have `bid=None, ask=None`. Golden CSVs were generated this way.

5. **GTAtype f-strings use `AQglobal['route']` at evaluation time.** If `route` is `None`, strings like `f"Xpip-{AQglobal['route']}"` become `"Xpip-None"`. Port must not substitute a default.

6. **`ExitType` in the emitted row comes from `closeAction(history[-1])`, not from the LatestData mutation.** The LatestData ExitType mutation at line 4059 only affects the LatestData object, which is not passed to the AQlogic DataDetailTable call.

7. **`AQnum` is a float stored in `history['AQfn']` as a string** via `f'{AQnum}'`. `tableTransferCombine` applies `round(float(history['AQfn']), 3)` to produce the `AQnum` column. Port must reproduce this exact rounding (3 decimal places).

8. **TPAction filter uses set equality `item["orders"] == o['route']`**, not frozenset equality. The `tp_dict` uses frozenset keys but the TPAction filter compares the raw set values. Ensure the port stores and compares routes consistently.

9. **`DataDetailTable` is called with `dataorder=orders` (post-`close()`).** For the AQlogic branch, `dataorder[-1]` is passed to `tableTransferCombine` as the `orders` arg, but `tableTransferCombine` only uses `orders` for the commented-out TpPdLData path — it is not currently used in the active return dict. Safe to pass `None` if `orders` is empty.

10. **FSA-ID orders skip AQglobal mutation entirely** — the EPQ branches, SSRoute calls, Set25AQ accumulation, GTA accumulation, and LatestData mutation are all inside `if 'FSA-ID' not in o_route`. FSA-ID orders still call `close()` and `DataDetailTable("AQlogic")`.

---

## 15. External Dependencies Called in This Region

| Function | Source | Purpose |
|---|---|---|
| `close(i, o['id'], point['c'], AQnum, ...)` | `modules/dummy.py:59` | Remove order from `orders`, append to `history` |
| `MRCEnd(lMP_value, MRfinal, orders, TPAction, CROSS, id)` | `__init__.py:1928` | Compute MCMR integer prefix |
| `DataDetailTable(None, history, orders, CROSS, i, point, "AQlogic")` | `__init__.py:1830` | Emit row to `Transferdata_tablereal` |
| `global_manager_core.get_MagRouteGlobal()` | `global_manager.py` | Read-only: `TpPdLNum` key |
| `misc.C4Buy.tableTransferCombine(...)` | `misc/C4Buy.py:211` | Assemble output row dict |
| `misc.C4Buy.dataTransferDetail(...)` | `misc/C4Buy.py:157` | MR/TpPdLnum derivation from history |
| `misc.C4Buy.closeAction(...)` | `misc/C4Buy.py:207` | ExitType string when LatestData is None |
