# Atlas: table_emission

Region: `DataDetailTable` `"tracker"` branch + C4Buy helper suite  
Status: READ-ONLY spec — do not edit reference files  
Mapped: 2026-06-27

---

## 1. Source Files and Exact Line Ranges

| File | Lines | Role |
|------|-------|------|
| `modules/cycles/__init__.py` | 1830–1899 | `DataDetailTable` — dispatch + upsert logic (`"tracker"` branch only) |
| `modules/cycles/__init__.py` | 3433 | Single call site: `DataDetailTable(LatestData, history, orders, CROSS, i, point, "tracker")` |
| `modules/cycles/misc/C4Buy.py` | 5–119 | `tableinfo` — entry-row builder |
| `modules/cycles/misc/C4Buy.py` | 120–125 | `routecheck` — route string helper |
| `modules/cycles/misc/C4Buy.py` | 128–155 | `tableTransfer` — bare skeleton row (fallback, only used in commented-out code) |
| `modules/cycles/misc/C4Buy.py` | 157–205 | `dataTransferDetail` — MR / TpPdLnum / TpPdLtime field resolver |
| `modules/cycles/misc/C4Buy.py` | 207–209 | `closeAction` — ExitType string builder |
| `modules/cycles/misc/C4Buy.py` | 211–252 | `tableTransferCombine` — combined history+LatestData row builder |

**EXCLUDE** (same function, different `Flag`):  
`modules/cycles/__init__.py` 1900–1926 (`elif Flag == "AQlogic":` block) — do NOT port.  
`modules/cycles/__init__.py` 4106 — the AQlogic call site — do NOT port.

---

## 2. Public Functions

### 2a. `DataDetailTable` — `__init__.py:1830`

```
DataDetailTable(datalastest, datahistory, dataorder, datacross, datai, datapoint, Flag)
```

**Args:**
- `datalastest` — module-global `LatestData` list (entry rows, list of dicts built by `tableinfo`).
  Passed as `LatestData` from `process()`.
- `datahistory` — module-global `history` list (close rows, built by `dummy.close()`).
  Contains dicts with keys `i`, `id`, `cycle`, `c`, `close`, `short`, `void`, `mC`, `MCMR`,
  `TpPdLnum`, `timeTpPdL`, `AQfn`, `Set25AQ`, `AQGTAtype`, `GTASingle`, `GTASet`.
- `dataorder` — module-global `orders` list (open positions, built by `dummy.open()`).
- `datacross` — current `CROSS` value (one of `fC`, `sC`, or `False`).
- `datai` — current candle index `i` (integer).
- `datapoint` — current candle `point` dict (contains `o`, `c`, `h`, `l`, `macd`, `signal`, `mdl`, `pdl`, `mdh`, `pdh`, `bidaskdata`).
- `Flag` — string. For this region: `"tracker"` only.

**Returns:** `None`. Side-effects only: mutates the module-global list `Transferdata_tablereal`.

**Behavior (tracker branch):**  
Wraps the upsert logic in a `try/except IndexError`. Inside the `try`, uses the current candle
timestamp (`xlabels[datai].strftime('%Y-%m-%d %H:%M:%S')`) to select which combination of
`history`/`LatestData` to pass to `tableTransferCombine`. The `except IndexError` branch is
effectively a no-op (commented-out fallback). All calls pass `dataTrack=None` and
`{**datapoint, 'pdl': None, 'mdl': None, 'pdh': None, 'mdh': None}` as the OHLC dict
(pdl/mdl/pdh/mdh forced to None regardless of candle polarity).

---

### 2b. Upsert Rule for `Transferdata_tablereal`

**Critical invariant:** Every branch inside `DataDetailTable("tracker")` applies the same rule:

```
if Transferdata_tablereal[-1]['MC_id'] == None:
    Transferdata_tablereal[-1] = <new_row>   # REPLACE last row (in-place)
else:
    Transferdata_tablereal.extend([<new_row>])  # APPEND
```

- Replace-last when the tail row has `MC_id == None` (placeholder row, no confirmed trade yet).
- Append when the tail row has `MC_id != None` (confirmed row with real MC ID).
- The `except IndexError` path (empty list) does nothing (commented-out append removed).

**Branch selection (which history/LatestData slice to use):**

The function tests timestamp equality in this exact order (branch 1.0 through 4, plus a dead branch):

| Branch | Condition | history slice | LatestData slice | orders slice |
|--------|-----------|---------------|------------------|--------------|
| 1.0 | `xlabels[datai]` timestamp == `datalastest[-1]['time']` AND == `xlabels[datahistory[-1]['i']]` timestamp, AND `datalastest[-1]['time'] == datalastest[-2]['time']` | Loop `i in range(-2,0)`: `datahistory[i]` | `datalastest[i]` | `dataorder[i]` |
| 1.1 | Same first AND, but NOT double-match on `-2` | `datahistory[-1]` | `datalastest[-1]` | `dataorder[-1]` |
| 2 (elif) | `len(datahistory) != 0` AND `xlabels[datai]` == `xlabels[datahistory[-1]['i']]` | `datahistory[-1]` | `None` | `dataorder[-1]` |
| 3 (elif) | `xlabels[datai]` == `datalastest[-1]['time']` | `None` | `datalastest[-1]` | `dataorder[-1]` |
| 4 (elif) | `xlabels[datai]` != `datalastest[-1]['time']` | `None` | `None` | `None` |
| dead | `datalastest == None and datahistory == None` | — | — | — (no-op) |

**Note on branch ordering:** Branch 1.0 fires ONLY when both lists have the same timestamp at
their tail AND the last two LatestData entries share the same timestamp (double-emit candle).
The `dataorder` guard `if len(dataorder) >= 1 else None` applies in all branches.

**Branch 1.0 special case:** iterates `range(-2, 0)` (i.e., indices `-2` then `-1`), applying
the upsert rule once per iteration. On the second iteration, the tail row has been replaced/appended
by the first iteration, so the MC_id check re-evaluates against the newly written row.

---

### 2c. `tableinfo` — `C4Buy.py:5`

```
tableinfo(time, cross, dataTrack, data, route, id,
          MRnum=None, MSCBSTpPdL=None, entryType=None, formula=None,
          crossnum=None, action=None, tppdlnum=None) -> dict | None
```

**Behavior:** Builds an entry-row dict. Returns `None` if `cross` not in `(-.1, -1, .1, 1)`.

**Cross polarity routing:**
- `cross in (-.1, -1)` (fC — first-cross bearish): sets `mdl`/`pdl` from `data`, `mdh=None`, `pdh=None`.
- `cross in (.1, 1)` (sC — second-cross bullish): sets `mdh`/`pdh` from `data`, `mdl=None`, `pdl=None`.

**MR encoding:** `"END"` if `MRnum is not None and MRnum + 1 == 4`, else `MRnum + 1 if MRnum is not None else None`.

**MC_id encoding:** `id.split('-', 1)[0] if id != None else None` — strips everything after the first hyphen.

**route field:** `routecheck(dataTrack, tppdlnum) if tppdlnum != None else None`.

**TpPdLnum / TpPdLtime:** Read from `dataTrack['TpPdLData']` with three-level guard:
`'TpPdLData' in dataTrack and dataTrack['TpPdLData'] != None and key in dataTrack['TpPdLData']`.

**AQnum / AQGTAtype / ExitType:** Always `None` in `tableinfo` (entry rows only).

---

### 2d. `routecheck` — `C4Buy.py:120`

```
routecheck(data, tppdlnum) -> str
```

**Behavior:** Returns `f"2ndC:{type2ndc} route:{lrroute}"` where:
- `lrroute = "right" if data['TpPdL'][tppdlnum]['n1stC_route'] == 1 else "left"`
- `type2ndc = "-" if data['Cross']['n2ndC'] == .1 else "+"`

Called only when `tppdlnum is not None`.

---

### 2e. `dataTransferDetail` — `C4Buy.py:157`

```
dataTransferDetail(history, Lastesdata, key) -> str | int | None
```

**Behavior:** Resolves a single field value from `history` (priority) or `Lastesdata` (fallback).

**MR key special handling (history path):** reads `history['MCMR']`, splits on `"*"`, takes `[0]`,
casts to `int`, adds 1. Maps result to label:
- `7` → `"MCEND"`
- `6` → `"MR2END"`
- `5` → `"MR1END"`
- `-3` → `"MR1+0"`
- `-2` → `"MR2+0"`
- `-1` → `"MR3+0"`
- else → `str(result)` (plain integer string)

**MR key special handling (Lastesdata fallback path):** reads `Lastesdata['MR']`:
- `None` → `1`
- `isinstance(str)` → `"MCEND"`
- `int == 7` → `"MCEND"`
- `int == 6` → `"MR2END"`
- `int == 5` → `"MR1END"`
- `int == -3` → `"MR1+0"`
- `int == -2` → `"MR2+0"`
- `int == -1` → `"MR3+0"`
- else → `str(int(Lastesdata['MR']))`

**Non-MR keys:** returns `history[key]` if `key in history and history[key] != None`, else
`Lastesdata[key]` if `key in Lastesdata and Lastesdata[key] != None`, else `None`.

---

### 2f. `closeAction` — `C4Buy.py:207`

```
closeAction(datahistory) -> str
```

**Behavior:** Builds the ExitType string for a close row:
```python
action = 'c' if datahistory['close'] else ('Short' if datahistory['short'] else 'o')
return f"{datahistory['cycle']}({action})-{dataTransferDetail(datahistory, None, 'MR')}"
```

Called inside `tableTransferCombine` when `LatestData is None` and `history is not None`.
The `cycle` field of a close `history` row contains the type string (e.g., `"BA"`, `"SA"`, `"FSA"`).

---

### 2g. `tableTransferCombine` — `C4Buy.py:211`

```
tableTransferCombine(time, cross, dataTrack, data, history, LatestData, orders) -> dict
```

**Args:**
- `time` — `xlabels[datai]` (datetime object).
- `cross` — `datacross` (CROSS value).
- `dataTrack` — always `None` at all call sites in `DataDetailTable("tracker")`.
- `data` — `{**datapoint, 'pdl': None, 'mdl': None, 'pdh': None, 'mdh': None}`.
- `history` — one element from the `history` list (close row dict), or `None`.
- `LatestData` — one element from the `LatestData` list (entry row dict), or `None`.
- `orders` — one element from the `orders` list, or `None` (not consumed by the function body).

**Returns:** dict with 25 keys (the full output row schema).

**Field resolution priority (history before LatestData):**

| Output Key | Source |
|------------|--------|
| `time` | `time.strftime("%Y-%m-%d %H:%M:%S")` |
| `crossnum` | `LatestData['crossnum']` if LatestData else `None` |
| `MR` | `dataTransferDetail(history, LatestData, "MR")` |
| `MC_id` | `history['MCMR'].split("*")[-1]` if history has MCMR, else `LatestData['MC_id']` if LatestData, else `None` |
| `EntryType` | `LatestData['EntryType']` if LatestData else `None` |
| `ExitType` | `LatestData['ExitType']` if LatestData else `closeAction(history)` if history else `None` |
| `AQnum` | `round(float(history['AQfn']), 3)` if history has 'AQfn' else `None` |
| `AQGTAtype` | `history['AQGTAtype']` if history else `None` |
| `formula` | `LatestData['formula']` if LatestData else `None` |
| `action` | `LatestData['action']` if LatestData else `None` |
| `MS/CBS/TP-PdL` | `LatestData['MS/CBS/TP-PdL']` if LatestData else `None` |
| `cross` | Cross-value label string (see encoding below) |
| `open` | `data['o']` |
| `close` | `data['c']` |
| `bid` | `data['bidaskdata'][-1][1]` if bidaskdata present and != 'None', else `None` |
| `ask` | `data['bidaskdata'][-1][0]` if bidaskdata present and != 'None', else `None` |
| `macd` | `data['macd']` |
| `signal` | `data['signal']` |
| `mdl` | `None` (forced by caller) |
| `pdl` | `None` (forced by caller) |
| `mdh` | `data['mdh']` (but forced `None` by caller's dict spread) |
| `pdh` | `data['pdh']` (but forced `None` by caller's dict spread) |
| `route` | `LatestData['route']` if LatestData else `None` |
| `TpPdLnum` | `dataTransferDetail(history, LatestData, "TpPdLnum")` |
| `TpPdLtime` | `dataTransferDetail(history, LatestData, "TpPdLtime")` |

**Cross-value label encoding (used in all builder functions):**
```
-0.1 → "+1stC"
-1   → "-1stC"
 0.1 → "-2ndC"
 1   → "+2ndC"
else → str(cross)
```

**MC_id in `tableTransferCombine`:** Built from `history['MCMR'].split("*")[-1]`, which is the
MC UUID prefix (everything after the last `"*"` in the MCMR string). Contrast with `tableinfo`
which uses `id.split('-', 1)[0]`.

**AQnum rounding:** `round(float(history['AQfn']), 3)` — exactly 3 decimal places.

---

## 3. State Read / Written

### Module Globals Read (all in `__init__.py` module scope)

| Name | Type | Role |
|------|------|------|
| `Transferdata_tablereal` | `list` | Output accumulator; mutated by `DataDetailTable` |
| `LatestData` | `list` | Entry rows built by `tableinfo` calls scattered through `process()` |
| `xlabels` | `list` | Candle timestamp list; `xlabels[i]` is a `datetime` object |
| `fC` / `sC` | constants | Cross-type sentinel values (from `types.py`); used only in `except IndexError` branch |

### Module Globals Read (in `dummy.py`, imported via `from ..dummy import *`)

| Name | Type | Role |
|------|------|------|
| `history` | `list` | Close + open rows; appended by `dummy.open()` and `dummy.close()` |
| `orders` | `list` | Open positions; modified by `dummy.open()` / `dummy.close()` |

### State Written

| Name | Mutation |
|------|----------|
| `Transferdata_tablereal` | Replace-tail (`[-1] = row`) or `.extend([row])` |

No other state is written by `DataDetailTable` or its C4Buy helpers.

---

## 4. Exclusion Edges

| Excluded Region | Lines | Reason |
|----------------|-------|--------|
| `elif Flag == "AQlogic":` block | `__init__.py:1900–1926` | System B / AQ pass — do not port |
| `DataDetailTable(None, history, orders, ..., "AQlogic")` call | `__init__.py:4106` | System B call site — do not port |
| `AQlogicAC` / `AQlogicAO` DataDetailTable calls | `__init__.py:3865, 3874` | System B AQ open/close rows — do not port |
| `C4Buy.py:423–461` (`AQfn_eth` / `AQfn_btc`) | C4Buy.py | Used only in AQ/TP-close path (orders_copy loop), not in table_emission |

The `MRCEnd` function (`__init__.py:1928–1962`) is **IN SCOPE** for `tableinfo` calls at lines
3347/3364/3370 (used to compute `MRnum` argument). Those call sites are in the tracker loop
that precedes the `DataDetailTable` call at 3433. Do not exclude `MRCEnd`.

---

## 5. Faithful-Port Risks

| Risk | Detail |
|------|--------|
| **Upsert branch order is critical** | The four branches (1.0, 1.1, 2, 3, 4) are evaluated as a cascaded if-elif. Branch 1.0's double-timestamp check (`datalastest[-1]['time'] == datalastest[-2]['time']`) must fire BEFORE the simpler single-timestamp checks. Getting this order wrong silently shifts rows. |
| **IndexError swallows all errors in tracker branch** | The outer `try/except IndexError` in `DataDetailTable` means that if `Transferdata_tablereal` is empty, the entire upsert silently does nothing. The refactor must replicate this exact guard — no row is emitted on the very first call if the list is empty. |
| **`history[-1]` vs `history[i]` in branch 1.0** | Branch 1.0 uses `datahistory[i]` and `datalastest[i]` where `i` iterates `range(-2, 0)`, not always `[-1]`. Mistakenly using `[-1]` for both iterations drops the first combined row. |
| **Caller forces pdl/mdl/pdh/mdh to None** | Every call to `tableTransferCombine` from `DataDetailTable("tracker")` spreads `{**datapoint, 'pdl': None, 'mdl': None, 'pdh': None, 'mdh': None}`. The `data['mdh']` and `data['pdh']` fields in the output dict therefore always resolve to `None`, even though `tableTransferCombine` reads `data['mdh']`/`data['pdh']`. |
| **MC_id source differs between builder functions** | `tableinfo` uses `id.split('-', 1)[0]` (strips after first hyphen). `tableTransferCombine` uses `history['MCMR'].split("*")[-1]` (everything after last asterisk). Both produce the UUID prefix but via different string operations. |
| **MR string vs integer in `dataTransferDetail`** | The `Lastesdata` path checks `isinstance(Lastesdata['MR'], str)` first — any string MR maps to `"MCEND"`. An integer MR == 7 also maps to `"MCEND"`. The history path casts MCMR[0] to `int` first (no string check). |
| **AQnum rounding is `round(..., 3)`** | Exactly 3 decimal places. Do not use `round(..., 2)` or no rounding. |
| **`orders` parameter not consumed** | `tableTransferCombine` receives `orders` as a parameter but does not use it in its return dict. The argument is passed through from all call sites; do not drop it from the signature. |
| **`dataTrack=None` always** | All `DataDetailTable("tracker")` calls pass `None` as `dataTrack` to `tableTransferCombine`. The `routecheck` helper is therefore never called from within this emission path (it is called only from `tableinfo`). |
| **Branch dead-code: `datalastest == None and datahistory == None`** | This elif (line 1890) is unreachable in practice because `datalastest` is `LatestData` (always a list, never `None`). Do not add special handling for it in the refactor. |
| **`history` source (`dummy.py`)** | `history` is a module-level list in `dummy.py`, imported via `from ..dummy import *`. It accumulates both open rows (`dummy.open()`) and close rows (`dummy.close()`). The list is never cleared within a candle. Close rows have `'close': True`; open rows have `'close': False`. `closeAction` uses `datahistory['close']` to distinguish. |
| **TP-before-RMS close ordering (L-A003)** | TP rows are appended to `history` before RMS close rows within the same candle, because `dummy.open()` is called first (emitting the TP-open history entry) before `dummy.close()` removes the order and appends the close entry. In `DataDetailTable`, `history[-1]` therefore refers to the most recently closed order. If both TP and RMS close in the same candle, the last close (RMS) is `history[-1]`. The faithful port must preserve this append-order dependency. |

---

## 6. External Dependencies

| Dependency | Import Path | Used By |
|-----------|-------------|---------|
| `misc.C4Buy.tableTransferCombine` | `modules/cycles/misc/C4Buy.py:211` | `DataDetailTable` — sole row builder for tracker branch |
| `misc.C4Buy.tableinfo` | `modules/cycles/misc/C4Buy.py:5` | Called in `process()` tracker loop (not inside `DataDetailTable` itself) to populate `LatestData` |
| `misc.C4Buy.routecheck` | `modules/cycles/misc/C4Buy.py:120` | Called inside `tableinfo` to produce the `route` field |
| `misc.C4Buy.dataTransferDetail` | `modules/cycles/misc/C4Buy.py:157` | Called inside `tableTransferCombine` for `MR`, `TpPdLnum`, `TpPdLtime` |
| `misc.C4Buy.closeAction` | `modules/cycles/misc/C4Buy.py:207` | Called inside `tableTransferCombine` for `ExitType` on close rows |
| `dummy.history` | `modules/dummy.py:8` | Module-global list; imported via `from ..dummy import *`; consumed by `DataDetailTable` as `datahistory` |
| `dummy.orders` | `modules/dummy.py:6` | Module-global list; consumed by `DataDetailTable` as `dataorder` |
| `dummy.open` | `modules/dummy.py:24` | Populates `history` (open entries) and `orders` |
| `dummy.close` | `modules/dummy.py:59` | Populates `history` (close entries), removes from `orders` |
| `xlabels` | `__init__.py:36` (module global) | Candle timestamp list; `xlabels[datai]` passed as `time` to all builders |

---

## 7. Output Row Schema (25 columns)

The `Transferdata_tablereal` list holds dicts with these keys. The 17 "parity-relevant" columns
are the first group; the remaining 8 are internal/diagnostic.

**Parity-relevant (from task spec + actual source):**

| Column | Type | Notes |
|--------|------|-------|
| `time` | str `"%Y-%m-%d %H:%M:%S"` | Candle timestamp |
| `crossnum` | str or None | Cross-type label from LatestData (e.g., `"n1stC"`, `"n2ndC"`) |
| `MR` | str or int or None | Magnetic Route counter; see `dataTransferDetail` encoding |
| `TpPdLnum` | str or None | TpPdL number from `dataTransferDetail` |
| `TpPdLtime` | str or None | TpPdL timestamp from `dataTransferDetail` |
| `MC_id` | str or None | UUID prefix of the Magnetic Cycle |
| `action` | str or None | From LatestData |
| `route` | str or None | From LatestData (or `routecheck` output in `tableinfo`) |
| `EntryType` | str or None | From LatestData |
| `ExitType` | str or None | From LatestData or `closeAction(history)` |
| `AQnum` | float (3dp) or None | From history['AQfn']; `round(float(...), 3)` |
| `AQGTAtype` | str or None | From history |
| `DomainName` | **NOT PRESENT** | This field does not exist in reference output |
| `cross` | str | Encoded cross label (`"+1stC"`, `"-1stC"`, `"-2ndC"`, `"+2ndC"`) |
| `open` | float | `data['o']` |
| `close` | float | `data['c']` |
| `formula` | str or None | From LatestData |

**Internal/diagnostic columns (also present in every row):**

| Column | Notes |
|--------|-------|
| `MS/CBS/TP-PdL` | From LatestData |
| `bid` | From `data['bidaskdata'][-1][1]`; None if absent |
| `ask` | From `data['bidaskdata'][-1][0]`; None if absent |
| `macd` | `data['macd']` |
| `signal` | `data['signal']` |
| `mdl` | Always `None` (forced by caller) |
| `pdl` | Always `None` (forced by caller) |
| `mdh` | Always `None` (forced by caller's dict spread) |
| `pdh` | Always `None` (forced by caller's dict spread) |

**IMPORTANT:** `DomainName` is listed in the task spec's "17 output columns" but does NOT exist
in the reference source. It is not a key in any row dict produced by `tableinfo`,
`tableTransferCombine`, or `tableTransfer`. Do not add it in the port.

---

## 8. Call-Site Context (line 3433)

```python
DataDetailTable(LatestData, history, orders, CROSS, i, point, "tracker")
```

This call appears inside `process()`, at module indentation level within the function body,
AFTER the `for index, j in enumerate(tracker):` loop completes (line 2043), and BEFORE the
`for j in to_remove_tracker: tracker.remove(j)` cleanup (line 3437).

The call is unconditional — it fires on every candle, not gated by `CROSS != False`.
The internal branch selection (1.0/1.1/2/3/4) determines whether any row is actually written.

`history` and `orders` at the call site are the module-global lists imported from `dummy.py` via
`from ..dummy import *`. They are NOT local variables. Both are mutated throughout `process()` by
`open()` and `close()` calls in the tracker loop before this call fires.

---
