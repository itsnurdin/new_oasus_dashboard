# Port Spec: aqlogic_emission

Region: `aqlogic_emission`
Author: atlas-agent (read-only map, never modify reference)

---

## 1. Source Locations

| File | Lines | Role |
|------|-------|------|
| `reference_main_crypto2/modules/cycles/__init__.py` | 1900–1926 | `DataDetailTable` "AQlogic" branch — the emission gate |
| `reference_main_crypto2/modules/cycles/__init__.py` | 4099–4106 | Call site: `DataDetailTable(None, history, orders, CROSS, i, point, "AQlogic")` |
| `reference_main_crypto2/modules/cycles/__init__.py` | 1830–1899 | `DataDetailTable` "tracker" branch — contrast/comparison |
| `reference_main_crypto2/modules/cycles/__init__.py` | 4038–4106 | AQ per-order processing loop (sets `history` via `close()` before call) |
| `reference_main_crypto2/modules/cycles/misc/C4Buy.py` | 157–205 | `dataTransferDetail()` — MR/TpPdLnum/TpPdLtime resolver |
| `reference_main_crypto2/modules/cycles/misc/C4Buy.py` | 207–209 | `closeAction()` — ExitType builder for history rows |
| `reference_main_crypto2/modules/cycles/misc/C4Buy.py` | 211–252 | `tableTransferCombine()` — row dict constructor |
| `reference_main_crypto2/modules/dummy.py` | 59–117 | `close()` — appends to `history`, removes from `orders` |

---

## 2. Module-Level State (read/written by this region)

All variables are module-level globals in `__init__.py` unless noted.

| Name | Type | Init value | Role |
|------|------|------------|------|
| `Transferdata_tablereal` | `list` | `[]` | Output sink — AQlogic rows are `extend`ed here |
| `history` | `list` | defined in `dummy.py` globals | Close-event records appended by `close()` |
| `orders` | `list` | defined in `dummy.py` globals | Open positions; `close()` removes from it |
| `TPAction` | `list` | `[]` | Per-candle filtered list; pruned at line 4102 |
| `xlabels` | `list` | `[]` | Candle datetime objects; indexed by `i`/`datai` |
| `CROSS` / `datacross` | numeric | — | Current cross value (`fC` or `sC` member or `False`) |
| `fC` | tuple | `(-.1, -1)` | First-cross values |
| `sC` | tuple | `(.1, 1)` | Second-cross values |
| `LatestData` | `list` | `[]` | Tracker-row list; mutated at lines 4057–4059 |
| `AQglobal` | `dict` | see §3 | AQ session state (read extensively before call) |
| `point` | `dict` | current candle OHLC dict | Candle data passed to row builder |

---

## 3. AQglobal Keys

Full init (line 79):
```
{'PostAQ':{"Rangetime":None,"Num":0},
 'PreAQ':{"Rangetime":None,"Num":0},
 'cMC':None, 'cMR':None,
 'route':None, 'VAnum':None, 'Xpip':0,
 'VA2Check': True,
 'FrA':0, 'SvA':{'VA':0,'Fpfa':0},
 'FpfaNum':0, 'pfaNum':0, 'FpFaValue':0,
 'cCycle':None, 'Set25AQ':0,
 'GTAtype':None, 'GTA':{'single':0,'set':0}}
```

Keys READ by `aqlogic_emission` region (indirectly via `close()` and `tableTransferCombine()`):
- `AQglobal['Set25AQ']` — passed to `close()` as `Set25AQ`
- `AQglobal['GTAtype']` — passed to `close()` as `AQGTAtype`; written back to `LatestData[-1]['AQGTAtype']` at line 4058
- `AQglobal['GTA']` — passed to `close()` as `GTA`

Keys WRITTEN by the AQ processing loop before `DataDetailTable` is called (i.e. already mutated by the time the AQlogic branch fires; not written inside the 1900–1926 region itself):
- `AQglobal['PreAQ']['Num']`, `AQglobal['PostAQ']['Num']`
- `AQglobal['PreAQ']['Rangetime']`, `AQglobal['PostAQ']['Rangetime']`
- `AQglobal['GTAtype']`, `AQglobal['cCycle']`
- `AQglobal['cMC']`, `AQglobal['cMR']`
- `AQglobal['Set25AQ']`, `AQglobal['GTA']`
- `AQglobal['route']`, `AQglobal['SvA']`, `AQglobal['FpfaNum']`, `AQglobal['pfaNum']`

---

## 4. The `DataDetailTable` Function Signature

```python
def DataDetailTable(datalastest, datahistory, dataorder, datacross, datai, datapoint, Flag):
```

Called (AQlogic site, line 4106):
```python
DataDetailTable(None, history, orders, CROSS, i, point, "AQlogic")
```

So for the AQlogic path:
- `datalastest = None` (explicitly)
- `datahistory = history` (the global list)
- `dataorder = orders` (the global list)
- `datacross = CROSS` (current cross value)
- `datai = i` (candle index)
- `datapoint = point` (current candle dict)
- `Flag = "AQlogic"`

---

## 5. The AQlogic Branch — Exact Logic (lines 1900–1926)

```
elif Flag == "AQlogic":
    try:
        if datacross in (fC, sC) or datacross != False:
            # debug sentinel: time "2023-10-24 02:10:00" → no-op

            if xlabels[datai].strftime('%Y-%m-%d %H:%M:%S') ==
               xlabels[datahistory[-1]['i']].strftime('%Y-%m-%d %H:%M:%S'):
                # BRANCH A (line 1914) — time match against history[-1]
                Transferdata_tablereal.extend([
                    misc.C4Buy.tableTransferCombine(
                        xlabels[datai], datacross, None,
                        {**datapoint, 'pdl': None, 'mdl': None, 'pdh': None, 'mdh': None},
                        datahistory[-1], None,
                        dataorder[-1] if len(dataorder) >= 1 else None
                    )
                ])
            elif xlabels[datai].strftime('%Y-%m-%d %H:%M:%S') ==
                 xlabels[datahistory[-1]['i']].strftime('%Y-%m-%d %H:%M:%S'):
                # BRANCH B (line 1920) — IDENTICAL condition to branch A
                # (dead code in practice — condition is a duplicate of branch A)
                Transferdata_tablereal.extend([...same call...])

    except IndexError:
        if datacross in (fC, sC) or datacross != False:
            None  # swallowed — no emit
```

### Critical observations

1. **Unconditional emit (F-060 confirmed)**: Unlike the "tracker" branch which gates on `Transferdata_tablereal[-1]['MC_id'] == None` (patch vs extend) and checks `LatestData` time-match, the AQlogic branch ALWAYS calls `.extend()` — there is no "patch last row" path. Every fired AQlogic call appends a new row.

2. **Single time condition**: The branch checks whether the current candle time (`xlabels[datai]`) matches the time of the most recent history entry (`xlabels[datahistory[-1]['i']]`). Both sides of the `if/elif` are **identical** conditions — the elif is unreachable dead code. Only BRANCH A fires.

3. **datalastest=None means LatestData=None in tableTransferCombine**: The call passes `LatestData=None` (the second-to-last positional arg). This means `tableTransferCombine` falls through to `history`-only paths for `crossnum`, `MR`, `MC_id`, `ExitType`, `TpPdLnum`, `TpPdLtime`.

4. **IndexError swallowed**: If `datahistory` is empty (no history entry yet), the `[-1]` access raises IndexError and the except block does nothing — no row is emitted.

5. **Cross guard**: The outer `if datacross in (fC, sC) or datacross != False` is always True when CROSS is any valid cross value (fC/sC). When `CROSS == False`, neither condition is satisfied, so no emit.

6. **datapoint override**: `{**datapoint, 'pdl': None, 'mdl': None, 'pdh': None, 'mdh': None}` — forces `pdl` and `mdl` to `None` (overrides real values if any); `pdh` and `mdh` are also forced to `None` here but `tableTransferCombine` reads `data['mdh']` and `data['pdh']` directly from `data`, so they come back as `None`.

---

## 6. `close()` — What It Writes to `history` (dummy.py:59–117)

```python
def close(index, ID, price, AQ, void=False, mC=False,
          Set25AQ=0, AQGTAtype=None, GTA=None, MCMR=None, data=None):
```

Side effects:
- Removes the matching order from `orders` (mutation of global `orders`)
- Appends to global `history` one dict:

```python
{
    'i': index,                      # candle index (int)
    'id': i['id'],                   # order id (uuid string)
    'cycle': typeofaction,           # "SA" | "FSA" | "BA" (derived from AQ key)
    'c': price,                      # close price (float)
    'close': True,
    'short': i['short'],
    'void': void,
    'mC': mC,
    'AQfn': f'{AQ}',                 # str(float) — AQnum as string
    'Set25AQ': str(Set25AQ),         # str
    'AQGTAtype': str(AQGTAtype),     # str
    'GTASingle': str(GTA['single']), # str
    'GTASet': str(GTA['set']),       # str
    'MCMR': MCMR,                    # f"{MRCEnd_int}*{id_mag_prefix}" string
    'TpPdLnum': data['TpPdLData']['TpPdL'] if data/TpPdLData/TpPdL non-None else None,
    'timeTpPdL': data['TpPdLData']['time'] if data/TpPdLData/time non-None else None
}
```

`typeofaction` logic:
- `"SA"` if AQ key in `("SA", "SA-EA")`
- `"FSA"` if AQ key in `("FSA", "FSA-EA")`
- `"BA"` otherwise

Note: `close()` returns a dict but the return value is NOT stored (the call at line 4038/4096 assigns to `TPData` which is then unused past the LatestData mutation block).

---

## 7. `tableTransferCombine()` — Row Dict Construction (C4Buy.py:211–252)

```python
def tableTransferCombine(time, cross, dataTrack, data, history, LatestData, orders):
```

In the AQlogic call: `dataTrack=None`, `LatestData=None`, `orders=dataorder[-1] or None`.

Full row dict output (all keys):

| Key | Source (AQlogic path: history!=None, LatestData=None) |
|-----|-------------------------------------------------------|
| `time` | `time.strftime("%Y-%m-%d %H:%M:%S")` — current candle datetime |
| `crossnum` | `None` (LatestData is None, no crossnum in history) |
| `MR` | `dataTransferDetail(history, None, "MR")` — see §8 |
| `MC_id` | `history['MCMR'].split("*")[-1]` if MCMR present, else None |
| `EntryType` | `None` (LatestData is None) |
| `ExitType` | `closeAction(history)` (LatestData is None, history is not None) |
| `AQnum` | `round(float(history['AQfn']), 3)` — 3 decimal places |
| `AQGTAtype` | `history['AQGTAtype']` |
| `formula` | `None` (LatestData is None) |
| `action` | `None` (LatestData is None) |
| `MS/CBS/TP-PdL` | `None` (LatestData is None) |
| `cross` | `"+1stC"` / `"-1stC"` / `"-2ndC"` / `"+2ndC"` per cross value map, else `str(cross)` |
| `open` | `data['o']` |
| `close` | `data['c']` |
| `bid` | `data['bidaskdata'][-1][1]` if bidaskdata present and != 'None', else `None` |
| `ask` | `data['bidaskdata'][-1][0]` if bidaskdata present and != 'None', else `None` |
| `macd` | `data['macd']` |
| `signal` | `data['signal']` |
| `mdl` | `None` (hardcoded) |
| `pdl` | `None` (hardcoded) |
| `mdh` | `data['mdh']` → `None` (because datapoint had mdh forced to None) |
| `pdh` | `data['pdh']` → `None` (because datapoint had pdh forced to None) |
| `route` | `None` (LatestData is None) |
| `TpPdLnum` | `dataTransferDetail(history, None, "TpPdLnum")` — see §8 |
| `TpPdLtime` | `dataTransferDetail(history, None, "TpPdLtime")` — see §8 |

Cross encoding:
```
cross == -0.1  → "+1stC"
cross == -1    → "-1stC"
cross == 0.1   → "-2ndC"
cross == 1     → "+2ndC"
else           → str(cross)
```

---

## 8. `dataTransferDetail()` — MR/TpPdLnum/TpPdLtime Resolution (C4Buy.py:157–205)

```python
def dataTransferDetail(history, Lastesdata, key):
```

### MR resolution (history path, key=="MR"):

Reads `history['MCMR']` — format: `"{int}*{id_mag_prefix}"`.
Let `n = int(history['MCMR'].split("*")[0]) + 1`:

| n value | returned string |
|---------|----------------|
| 7 | `"MCEND"` |
| 6 | `"MR2END"` |
| 5 | `"MR1END"` |
| -3 | `"MR1+0"` |
| -2 | `"MR2+0"` |
| -1 | `"MR3+0"` |
| other | `str(n)` |

### TpPdLnum resolution (history path, key=="TpPdLnum"):

Falls into the generic branch:
- if `"TpPdLnum"` in history and not None: return `history['TpPdLnum']`
- else: `None`

Note: `close()` stores field as `'TpPdLnum'` (via `data['TpPdLData']['TpPdL']`).

### TpPdLtime resolution (history path, key=="TpPdLtime"):

- if `"timeTpPdL"` in history and not None: return `history['timeTpPdL']`  
- **WARNING**: `dataTransferDetail` looks for key `"TpPdLtime"` but `close()` stores it as `"timeTpPdL"`. The key lookup therefore ALWAYS misses → `TpPdLtime` in the emitted row is `None` for all AQlogic rows.
  - Actually re-reading: `dataTransferDetail` is called with key `"TpPdLtime"` and the generic branch does `if key in history` — the key in `history` is `"timeTpPdL"`, not `"TpPdLtime"`. So `TpPdLtime` in the output row is always `None` from the history path.

---

## 9. `closeAction()` — ExitType for AQlogic Rows (C4Buy.py:207–209)

```python
def closeAction(datahistory):
    action = 'c' if datahistory['close'] else ('Short' if datahistory['short'] else 'o')
    return f"{datahistory['cycle']}({action})-{dataTransferDetail(datahistory, None, 'MR')}"
```

Since `close()` always sets `'close': True`, action is always `'c'`.
Result pattern: `"BA(c)-{MR_string}"` or `"SA(c)-{MR_string}"` or `"FSA(c)-{MR_string}"`.

---

## 10. `MRCEnd()` — MCMR Integer Resolver (__init__.py:1928–1949)

```python
def MRCEnd(pMP, cMP, order, tpaction, cross, id, RRPZ=None):
```

Called as:
```python
f"{MRCEnd(lMP_value, MRfinal, orders, TPAction, CROSS, o['data']['id_mag'])}*{(o['data']['id_mag']).split('-', 1)[0]}"
```

Logic:
- If `RRPZ != None`: return `cMP - 4`
- Else: count `ordercnt` (orders with matching `id_mag`) and `tpactcnt` (TPAction with matching `id_mag`)
  - If `pMP != cMP` AND `ordercnt != tpactcnt` AND `ordercnt > tpactcnt`: return `pMP`
  - Else: return `cMP`

`MRfinal` is set before the call (lines 3537–3543):
- `cMP_value == lMP_value` → `MRfinal = cMP_value`
- `cMP_value > lMP_value` and `cMP_value - lMP_value != 1` → `MRfinal = 6`
- `cMP_value > lMP_value` and `cMP_value - lMP_value == 1` → `MRfinal = lMP_value + 4`

`cMP_value`/`lMP_value` come from `tp_dict[o_route]['cMP']` and `tp_dict[o_route]['lMP']`.

---

## 11. AQlogic Row vs Tracker Row — Schema Comparison

| Field | AQlogic row | Tracker row |
|-------|-------------|-------------|
| `time` | current candle time | current candle time |
| `crossnum` | `None` | from `LatestData[-1]['crossnum']` |
| `MR` | from `history['MCMR']` via `dataTransferDetail` | from `history` or `LatestData` |
| `MC_id` | `history['MCMR'].split("*")[-1]` | from `history['MCMR']` or `LatestData['MC_id']` |
| `EntryType` | `None` | from `LatestData['EntryType']` |
| `ExitType` | `closeAction(history)` | from `LatestData['ExitType']` |
| `AQnum` | `round(float(history['AQfn']), 3)` | `None` on initial emit; patched to AQnum at line 4057 |
| `AQGTAtype` | `history['AQGTAtype']` | `None` on initial emit; patched at line 4058 |
| `formula` | `None` | from `LatestData['formula']` |
| `action` | `None` | from `LatestData['action']` |
| `MS/CBS/TP-PdL` | `None` | from `LatestData['MS/CBS/TP-PdL']` |
| `cross` | encoded string from CROSS value | same |
| `open` | `data['o']` | same |
| `close` | `data['c']` | same |
| `bid`/`ask` | from `data['bidaskdata']` or `None` | same |
| `macd`/`signal` | from `data` | same |
| `mdl`/`pdl` | `None` (forced) | `None` (2ndC) or real (1stC) |
| `mdh`/`pdh` | `None` (forced in datapoint) | `None` (1stC) or real (2ndC) |
| `route` | `None` | from `LatestData['route']` |
| `TpPdLnum` | from `history['TpPdLnum']` (or None) | from `LatestData`/`history` |
| `TpPdLtime` | `None` (key mismatch, see §8) | from `LatestData`/`history` |

---

## 12. Sequence Within a Single Candle

For each matching order `o` in `orders_copy`:

1. Compute `AQnum`, `MRfinal` (lines 3520–3543)
2. Update `AQglobal` state (lines 3579–4030)
3. Call `close(i, o['id'], ...)` → appends to `history`, removes from `orders` (line 4038 or 4096)
4. Mutate `LatestData[-1]` with AQnum/AQGTAtype/ExitType if time matches (lines 4046–4059)
5. `del tp_dict[o_route]` (line 4099)
6. Prune `TPAction`: `TPAction = [item for item in TPAction if item["orders"] != o['route']]` (line 4102)
7. **`DataDetailTable(None, history, orders, CROSS, i, point, "AQlogic")`** (line 4106) → emits AQlogic row using the NOW-UPDATED `history[-1]`

Key sequencing fact: `close()` appends to `history` BEFORE `DataDetailTable` is called, so `history[-1]` inside `DataDetailTable` is the just-created close record for this order.

---

## 13. LatestData Mutation (lines 4046–4059) — Tracker Row Patch

Before the AQlogic emit, IF the most recent LatestData entry has the same time as the current candle:
```python
if LatestData[-1]['time'] == xlabels[i].strftime("%Y-%m-%d %H:%M:%S"):
    LatestData[-1]['AQnum'] = AQnum
    LatestData[-1]['AQGTAtype'] = AQglobal['GTAtype']
    LatestData[-1]['ExitType'] = "SA(c)-..." if SA/SA-EA else "BA(c)-..."
```

This mutates the TRACKER row (already in `Transferdata_tablereal` via `DataDetailTable("tracker")` at line 3433). The tracker row's `AQnum`, `AQGTAtype`, and `ExitType` are thus patched AFTER it was inserted. The AQlogic row gets these values via `history`, not `LatestData`.

---

## 14. Static-Run / Cold-Start Behavior

- `'bidaskdata'` absent from `point`: `data['bidaskdata']` key guard `'bidaskdata' in data` catches it → `bid`/`ask` = `None`.
- `data['TpPdLData']` may be `None`: `close()` guards with `data != None and data['TpPdLData'] != None` → `TpPdLnum`/`timeTpPdL` = `None` in history, so `TpPdLnum` = `None` in row.
- `AQ` inf/nan fallback (line 3567): `AQnum = profitdata if AQ in {float('-inf'), -inf, 'inf', '-inf', inf, None} or math.isnan(AQ) else AQ` — so when `getDatabidask → None`, AQ functions return inf/nan and `profitdata` (the spread-based fallback) is used.

---

## 15. External Dependencies

| Dep | Location | Used for |
|-----|----------|---------|
| `misc.C4Buy.tableTransferCombine` | `C4Buy.py:211` | builds emitted row dict |
| `misc.C4Buy.dataTransferDetail` | `C4Buy.py:157` | MR/TpPdLnum/TpPdLtime from history or LatestData |
| `misc.C4Buy.closeAction` | `C4Buy.py:207` | ExitType string for AQlogic rows |
| `close` (alias in dummy.py) | `dummy.py:59` | appends to history, removes from orders |
| `MRCEnd` | `__init__.py:1928` | integer part of MCMR string |
| `xlabels` | module global | candle datetime index |
| `fC`, `sC` | module global | cross category constants |

---

## 16. Faithful-Port Risks

| Risk | Detail |
|------|--------|
| **Dead-code elif (line 1915)** | The `elif` in the AQlogic branch is an identical copy of the `if` condition — it can never fire. Port must replicate only BRANCH A. |
| **history[-1] is the just-closed order** | `close()` appends synchronously before `DataDetailTable` is called. If close() fails to append (e.g. ID not found in orders), `history[-1]` would be a stale entry from a prior close — silent data corruption. Port must ensure close() always finds its order. |
| **`TpPdLtime` always None** | The key name mismatch (`"TpPdLtime"` looked up vs `"timeTpPdL"` stored) means this field is always None in AQlogic rows. This is faithful spec behavior — do not fix it. |
| **AQnum is str in history, float after round** | `close()` stores `'AQfn': f'{AQ}'` (string). `tableTransferCombine` does `round(float(history['AQfn']), 3)` — must parse string to float and round to exactly 3 decimals. |
| **MCMR format** | `"{MRCEnd_int}*{id_mag.split('-',1)[0]}"` — the id prefix uses split on first hyphen only. |
| **IndexError swallow** | Empty history at AQlogic call → no emit, no crash. Port must catch IndexError (or guard len). |
| **TPAction pruned before DataDetailTable** | Line 4102 removes the current order's TPAction entry before DataDetailTable fires. The `orders` passed to `DataDetailTable` as `dataorder` is the live `orders` list (already mutated by `close()`). So `dataorder[-1]` may be a different order than `o`. |
| **Cold-start CROSS==False** | If no cross on this candle, `DataDetailTable` is never called at all (the `if o_route in tp_dict and CROSS != False` guard at line 3520 prevents the entire loop body). |
| **MC_id is NOT a UUID** | `history['MCMR'].split("*")[-1]` = the prefix of `id_mag` (split on first hyphen). This is deterministic and reproducible — no uuid randomness for the AQlogic row's MC_id (unlike tracker rows). |

---

## 17. AQlogic Row Keys — Complete Ordered List

```python
{
    'time': str,           # "%Y-%m-%d %H:%M:%S"
    'crossnum': None,
    'MR': str | None,      # "1".."3", "MR1END", "MR2END", "MCEND", "MR1+0" etc
    'MC_id': str | None,   # id_mag prefix (first segment before '-')
    'EntryType': None,
    'ExitType': str | None, # "BA(c)-{MR}" or "SA(c)-{MR}" or "FSA(c)-{MR}"
    'AQnum': float | None, # round(float(AQfn_str), 3)
    'AQGTAtype': str | None,
    'formula': None,
    'action': None,
    'MS/CBS/TP-PdL': None,
    'cross': str,          # "+1stC"/"-1stC"/"-2ndC"/"+2ndC" or str(cross)
    'open': float,
    'close': float,
    'bid': float | None,
    'ask': float | None,
    'macd': float,
    'signal': float,
    'mdl': None,           # hardcoded None
    'pdl': None,           # hardcoded None
    'mdh': None,           # forced None via datapoint override
    'pdh': None,           # forced None via datapoint override
    'route': None,
    'TpPdLnum': any | None,
    'TpPdLtime': None,     # always None (key mismatch)
}
```
