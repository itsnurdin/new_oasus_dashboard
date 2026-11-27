# Exclusion & Dead-Code Atlas
## Source: `reference_main_crypto2/modules/cycles/__init__.py` + `misc/C4Buy.py`
## Purpose: Guardrail for every porting agent — lines to SKIP, modules to NEVER port

---

## 1. AQ-Pass Exclusion Span (System B / `aqsingle.py`)

### 1a. Inline AQ Loop — `__init__.py:3468–4106`

**Exact boundaries (verified by grep + read):**

| Boundary | Line | Text (first 80 chars) |
|----------|------|-----------------------|
| FIRST LINE (inclusive) | 3468 | `TPAction = [item for item in TPAction if item['orders'] is not None]` |
| LAST LINE (inclusive) | 4106 | `DataDetailTable(None,history,orders,CROSS,i,point,"AQlogic")` |

**Structure of the excluded span:**

```
3468  TPAction = [item for item in TPAction if item['orders'] is not None]
3469  orders_copy = orders.copy()
3470  for o in orders_copy:                          ← outer loop start
3520    if o_route in tp_dict and CROSS != False ...:
3522      AQ = misc.C4Buy.AQfn_btc(...) / AQfn_eth(...)
3537-3546  MRfinal computation
3558-3566  profitdata computation
3567      AQnum = profitdata if AQ == float('-inf') ...
3579      PreAQRangetimeTmp, PostAQRangetimeTmp = PrePostRange(i)
3586      AQglobal['PreAQ']['Num'], AQglobal['PostAQ']['Num'] = [sum(x) ...]
         (SingleStory call inline)
3588-4011  AQglobal state-machine (SSRoute, ResetAQGlobalPre/Post,
           FrA, SvA, Fpfa, pfa, Xpip, GVA, Set25AQ, GTA logic)
4038-4044  TPData = close(..., MCMR=f"{MRCEnd(...)}*...", data=o['data'])
4057-4059  LatestData[-1]['AQnum'], ['AQGTAtype'], ['ExitType'] mutations
4085-4096  elif 'FSA-ID' in o_route: branch
           TPData = close(..., AQGTAtype='FS-GVA', MCMR=f"{MRCEnd(...)}*...")
4099      del tp_dict[o_route]
4102      TPAction = [item for item in TPAction if item["orders"] != o['route']]
4106      DataDetailTable(None,history,orders,CROSS,i,point,"AQlogic")
                                                    ← loop body end (last line of loop)
```

**CRITICAL NOTE — MRCEnd dual-use:**
`MRCEnd(...)` appears at lines 4043 and 4096 INSIDE the excluded span.
These two call sites are excluded. MRCEnd at lines **3347, 3364, 3370** are
INSIDE SCOPE (tracker/entry path) and MUST be ported. See Section 5.

**CRITICAL NOTE — `close()` call at 4038:**
The `close(...)` call at 4038-4044 is excluded (it is inside the AQ loop).
The `close()` function definition itself is in scope — only this particular
invocation site within the AQ loop is dropped.

---

### 1b. AQ-Helper Functions — `__init__.py:143–265`

These helpers are only consumed by the AQ loop (3468-4106) or by each other.
**DO NOT PORT** any of them.

| Lines | Function | Signature | Why Excluded |
|-------|----------|-----------|--------------|
| 143–148 | `VA2Check` | `(data, AQnum) -> bool/None` | Used only inside AQglobal state-machine |
| 149–165 | `FrA` | `(data, AQnum, cMC, cMR) -> (FrANum, NFrANum)` | Called at 3714 (inside AQ loop) |
| 167–172 | `Fpfa` | `(AQnum, data, cMC) -> None` | Mutates `AQglobal`; called inside AQ loop |
| 174–185 | `SingleStory` | `(CurrentTimestamp, PreTime, PostTime, AQnum) -> (AQprenum, AQpostnum)` | Called inline at 3586 (inside AQ loop) |
| 188–225 | `PrePostRange` | `(i) -> (PreAQtimeRange, PostAQtimeRange)` | Called at 3579 (inside AQ loop) |
| 227–229 | `ResetAQGlobalPre` | `(CurrentTime, MR) -> dict` | Called at 3601, 3625-style (inside AQ loop) |
| 231–233 | `ResetAQGlobalPost` | `(CurrentTime, MR) -> dict` | Called at 3609 (inside AQ loop) |
| 235–239 | `ePQfpFAPink` | `(TpPdLNum) -> None` | Mutates `AQglobal`; AQ-internal |
| 242–265 | `SSRoute` | `(i, dataAQ, cMC, cMR) -> None` | Mutates `AQglobal`; called at 3592, 3610, 3635 (inside AQ loop) |

**Boundary confirmation:**
- Line 143: `def VA2Check(data,AQnum):` — first excluded function
- Line 265: last line of `SSRoute` (`##-##-##...logging...CEKING 0B6`)
- Line 267: `def generate_fake_data(...)` — next in-scope function (line 108 context) / actually line 267 starts `def F02RRTrack(...)` which IS in scope

**Note on module-level `AQglobal` dict at line 79:**
```python
AQglobal = {'PostAQ':{"Rangetime":None,"Num":0}, 'PreAQ':{"Rangetime":None,"Num":0},
            'cMC':None, 'cMR':None, 'route':None, 'VAnum':None, 'Xpip':0,
            'VA2Check': True, 'FrA':0, 'SvA':{'VA':0,'Fpfa':0}, 'FpfaNum':0,
            'pfaNum':0, 'FpFaValue':0, 'cCycle':None, 'Set25AQ':0,
            'GTAtype':None, 'GTA':{'single':0,'set':0}}
```
This module-level global is READ by some in-scope code (`close()` receives AQ data
as kwargs) but WRITTEN only by AQ helpers and the AQ loop. The port should declare
the variable but the entire stateful AQ logic that maintains it is excluded.

---

### 1c. `DataDetailTable` AQlogic Branch — `__init__.py:1900–1926`

`DataDetailTable` at line 1830 is a dispatching function with two branches:

| Branch | Lines | Port? |
|--------|-------|-------|
| `Flag == "tracker"` | 1831–1899 | **YES — IN SCOPE** |
| `Flag == "AQlogic"` | 1900–1926 | **NO — EXCLUDE** |

**Exact AQlogic branch:**
```
1900  elif Flag == "AQlogic":
1901      try:
1902          if datacross in (fC,sC) or datacross != False:
               ...
1914              Transferdata_tablereal.extend([misc.C4Buy.tableTransferCombine(...)])
               ...
1923      except IndexError:
1924          if datacross in (fC,sC) or datacross != False:
1925              ##-##-##...
1926              None  ← last line of the branch (IndexError handler returns None)
```
Line 1927 is blank; line 1928 starts `def MRCEnd(...)` which IS in scope.

**The only call site of `DataDetailTable(..., "AQlogic")` is line 4106** (inside the
excluded AQ loop). The `"tracker"` call at line 3433 is the only in-scope invocation.

---

### 1d. `AQfn_eth` / `AQfn_btc` — `C4Buy.py:423–461`

**Exact boundaries:**

| Function | Lines | Signature |
|----------|-------|-----------|
| `AQfn_eth` | 423–441 | `(action, data, point) -> float` |
| `AQfn_btc` | 443–461 | `(action, data, point) -> float` |

Called exclusively at `__init__.py:3522` (inside excluded AQ loop):
```python
AQ = misc.C4Buy.AQfn_btc(...) if currency == "btcusd" else misc.C4Buy.AQfn_eth(...)
```

There is also a commented-out reference at `__init__.py:2063`:
```python
##AQ = misc.C4Buy.AQfn(next(iter(j.data['AQ'].keys())),j.data,point)
```
This is dead (commented). No live `AQfn` (non-eth/btc variant) exists as an active call.

**DO NOT PORT either function.** The referenced data field `o['data']['AQ']` and
bid/ask spread arithmetic are System-B responsibilities.

---

## 2. Dual-Use — `MRCEnd`: In Scope at Three Sites, Excluded at Two

`def MRCEnd(pMP, cMP, order, tpaction, cross, id, RRPZ=None):` — **`__init__.py:1928–1962`**
**PORT THIS FUNCTION.**

Call-site table:

| Line | Context | Port Status |
|------|---------|-------------|
| 3347 | `TPAction.append({"orders": magroute["orders"]["EA"], 'cMP': MRCEnd(...), ...})` | **IN SCOPE — port** |
| 3364 | `LatestData.extend([misc.C4Buy.tableinfo(..., MRnum=MRCEnd(...), ...)])` | **IN SCOPE — port** |
| 3370 | `LatestData.extend([misc.C4Buy.tableinfo(..., MRnum=MRCEnd(...), ...)])` | **IN SCOPE — port** |
| 3378 | Commented-out debug log | dead |
| 4043 | Inside AQ loop — `MCMR=f"{MRCEnd(...)}*..."` inside `close(...)` | **EXCLUDED (inside AQ loop)** |
| 4096 | Inside AQ loop — FSA-ID branch MCMR | **EXCLUDED (inside AQ loop)** |

The AQ-pass-only inputs to `MRCEnd` at 4043/4096 pass `lMP_value`/`MRfinal`
derived from `tp_dict` (which is AQ-loop state). Those call sites are dropped.
The function body itself is load-bearing for the tracker MR column.

---

## 3. Dual-Use — `DataDetailTable`: In Scope at One Site, Excluded at One

`def DataDetailTable(datalastest, datahistory, dataorder, datacross, datai, datapoint, Flag):` — **`__init__.py:1830`**
**PORT THE FUNCTION but OMIT the `"AQlogic"` branch (lines 1900-1926).**

Call sites:
| Line | Flag | Port Status |
|------|------|-------------|
| 3433 | `"tracker"` | **IN SCOPE** |
| 4106 | `"AQlogic"` | **EXCLUDED** — inside AQ loop |

In the port, the ported `DataDetailTable` should handle only `Flag == "tracker"`.
The `elif Flag == "AQlogic":` branch (1900–1926) is dropped entirely.

---

## 4. Dead Modules — Confirmed Unused

### 4a. `old_core1.py` and `old_core2.py`
- **Location:** `modules/cycles/old_core1.py`, `modules/cycles/old_core2.py`
- **Import check:** Zero import or call sites found anywhere in the live codebase.
- **Verdict:** DEAD — never port.

### 4b. `percent/` directory
- **Location:** `modules/cycles/percent/` (`__init__.py`, `p50.py`, `p80.py`, `p90.py`)
- **Import at `__init__.py:6`:** `from . import percent, twin1, twin2, misc, sling` — imported but:
- **Active call sites:** Zero. All `percent.v(...)` calls in `__init__.py` are commented out (lines 4349: `# if percent.v(...)`).
- **`p50.py`** imports `secondary_indicators` (also dead — see §4e).
- **Verdict:** DEAD — the import is a remnant; no live call sites. Never port.

### 4c. `twin1/` directory
- **Location:** `modules/cycles/twin1/` (`__init__.py`, `p12.py`, `p50.py`)
- **Import at `__init__.py:6`:** same blanket import
- **Active call sites:** Zero. All `twin1.v(...)` calls in `__init__.py` are commented out (line 4437).
- **module-level state:** `last_twin1 = False` at `__init__.py:57` and used in `global` declaration at line 1967 — the variable is declared but the twin1 logic that reads/writes it is fully commented out.
- **Verdict:** DEAD — never port.

### 4d. `twin2/` directory
- **Location:** `modules/cycles/twin2/` (`__init__.py`, `bSR.py`, `sSR.py`)
- **Import at `__init__.py:6`:** same blanket import
- **Active call sites:** Zero. `twin2.v(...)` at line 4428 is commented out.
- **Verdict:** DEAD — never port.

### 4e. `secondary_indicators.py`
- **Location:** `modules/secondary_indicators.py`
- **Imported by:** `modules/__init__.py:5` (`from .secondary_indicators import mdh, mdl, pdh, pdl`) and `percent/p50.py:2`
- **Active call sites in live execution path:** Not called from `__init__.py` cycle engine or any live main path. Used only by the dead `percent/` module.
- **Verdict:** DEAD for the port. The functions `mdh`, `mdl`, `pdh`, `pdl` from `secondary_indicators` are superseded by inline PDL/PDH tracking in the live engine. Never port as a module.

### 4f. `GlobalManagerCross` class
- **Location:** `modules/cycles/global_manager.py:5–55`
- **Instantiated at:** `global_manager.py:112` → `global_manager_cross = GlobalManagerCross()`
- **Imported at:** `__init__.py:13` (`from .global_manager import global_manager_cross, global_manager_core, manager`)
- **Active call sites in `__init__.py`:** ZERO — `global_manager_cross.` produces 0 grep hits in `__init__.py`. The object is imported but never called.
- **`GlobalManagerCore`** (`global_manager_core`) at `__init__.py` IS used extensively (e.g., `global_manager_core.get_MagRouteGlobal()['TpPdLNum']` at 3835, 3847, 3855, 3870, 3916, 3928, 3936). **Port `GlobalManagerCore` and `manager` (`ObjectManager`); skip `GlobalManagerCross`.**
- **Verdict:** `GlobalManagerCross` is dead — never port.

### 4g. `modules/cycles/variables.py` (top-level, not `misc/variables.py`)
- **Location:** `modules/cycles/variables.py` (1.2 KB)
- **Import check:** Zero imports of `cycles.variables` or `from . import variables` found in any live file.
- **Contrast:** `modules/cycles/misc/variables.py` (29.6 KB) IS the live one, imported via `misc`.
- **Verdict:** DEAD — never port.

### 4h. `news.py` active logic
- **Location:** `modules/cycles/news.py`
- **`highNewsHit`:** Imported in `main2.py:16` but never called anywhere in `main2.py` after the import. The `news.py:initialize()` and `news.py:checkNews()` functions are defined but have zero call sites in `main2.py` or `__init__.py`.
- **Live network fetch:** `highNewsHit` makes a live HTTP GET to `dailyfx.com` — unusable in static replay.
- **Module-level side effect:** `tz = datetime.now().astimezone().tzinfo.utcoffset(datetime.now())` executes on import.
- **Verdict:** Import is a remnant; no active logic flows through `news` in the cycle engine. DEAD for the port.

---

## 5. Complete Call-Site Inventory for All Excluded Symbols

Verified by `grep -n` over `__init__.py`:

| Symbol | All Line References | Status |
|--------|---------------------|--------|
| `SingleStory` | defined 174; commented 92, 245, 3581; **live call 3586** (inside AQ loop) | Excluded |
| `PrePostRange` | defined 188; commented 3578; **live call 3579** (inside AQ loop) | Excluded |
| `ResetAQGlobalPre` | defined 227; **live calls 3601** (inside AQ loop); commented 3624, 3659, 3669, 3680 | Excluded |
| `ResetAQGlobalPost` | defined 231; **live call 3609** (inside AQ loop) | Excluded |
| `VA2Check` | defined 143; called only inside `SSRoute` (line 259) | Excluded |
| `FrA` (fn) | defined 149; **live call 3714** (inside AQ loop) | Excluded |
| `Fpfa` (fn) | defined 167; no active call found (AQ loop only, probably inlined) | Excluded |
| `SSRoute` | defined 242; **live calls 3592, 3610, 3635** (inside AQ loop) | Excluded |
| `ePQfpFAPink` | defined 235; no active call site found in AQ loop | Excluded |
| `AQfn_eth` | defined C4Buy.py:423; **live call __init__.py:3522** (inside AQ loop) | Excluded |
| `AQfn_btc` | defined C4Buy.py:443; **live call __init__.py:3522** (inside AQ loop) | Excluded |
| `DataDetailTable(...,"AQlogic")` | called only at **4106** (inside AQ loop) | Excluded |
| `MRCEnd` | defined 1928; **in-scope: 3347, 3364, 3370**; excluded: 4043, 4096 | Partial (function: PORT; calls 4043/4096: SKIP) |
| `DataDetailTable(...,"tracker")` | called only at **3433** (in scope) | IN SCOPE |

---

## 6. Module-Level State Fields Touched Exclusively by Excluded Code

These module-level variables are READ/WRITTEN only by the AQ pass or its helpers.
The port must DECLARE them (for completeness of state) but their maintenance logic
is entirely in excluded code.

| Variable | Declaration Line | Writers (all excluded) | Readers (all excluded) |
|----------|-----------------|----------------------|----------------------|
| `AQglobal` | 79 | `SSRoute`, `ResetAQGlobalPre/Post`, AQ loop (3586-4011) | `Fpfa`, `ePQfpFAPink`, AQ loop |
| `MagrouteData` | 86 | AQ loop | AQ loop, `SSRoute`, `ePQfpFAPink` |
| `XXAQPpre` | 81 | old commented `SingleStory` | — (dead) |
| `XXAQPpost` | 82 | old commented `SingleStory` | — (dead) |
| `XXAQP` | 83 | old commented `SingleStory` | — (dead) |
| `SSData` | 85 | — | — (dead) |
| `MCNum` | 84 | — | — (dead) |

`last_twin1` at line 57 is declared but updated only by commented-out twin1 logic.
Declare it `False` in the port for signature compatibility with `process()` globals.

---

## 7. Exclusion Boundary Summary (for quick reference)

```
EXCLUDE (DO NOT PORT):
  __init__.py:143–265    AQ helper functions (VA2Check, FrA, Fpfa, SingleStory,
                          PrePostRange, ResetAQGlobalPre, ResetAQGlobalPost,
                          ePQfpFAPink, SSRoute)
  __init__.py:1900–1926  DataDetailTable elif Flag=="AQlogic" branch
  __init__.py:3468–4106  AQ orders_copy loop (entire AQ pass, inc. AQfn calls,
                          AQglobal state machine, AQlogic DataDetailTable call)
  C4Buy.py:423–461       AQfn_eth + AQfn_btc

DEAD (NEVER PORT):
  modules/cycles/old_core1.py          — zero import/call sites
  modules/cycles/old_core2.py          — zero import/call sites
  modules/cycles/percent/              — all calls commented out
  modules/cycles/twin1/                — all calls commented out
  modules/cycles/twin2/                — all calls commented out
  modules/cycles/variables.py          — top-level, superseded by misc/variables.py
  modules/cycles/news.py               — imported but never called in live path
  modules/secondary_indicators.py      — only used by dead percent/ module
  global_manager.GlobalManagerCross    — imported but zero call sites in __init__.py

IN SCOPE (DUAL-USE — PORT CAREFULLY):
  __init__.py:1830–1899  DataDetailTable Flag=="tracker" branch ONLY
  __init__.py:1928–1962  MRCEnd function (call sites 3347/3364/3370 in scope;
                          drop call sites at 4043/4096 inside AQ loop)
  global_manager.GlobalManagerCore     — actively called at 3835 etc.
  global_manager.ObjectManager (manager) — actively used
```

---

## 8. Faithful-Port Risks

1. **AQ loop side-effects on shared structures:** The excluded AQ loop mutates `LatestData[-1]` (fields `AQnum`, `AQGTAtype`, `ExitType` at 4057-4059), `TPAction`, and `tp_dict`. The port must leave these fields `None`/empty — do not pre-populate them from AQ logic.

2. **`DataDetailTable` partial port:** Only the `"tracker"` branch is ported. If downstream code anywhere passes `Flag="AQlogic"`, the ported function must silently no-op (return `None`) rather than raise.

3. **`MRCEnd` at 4043/4096 drops the MCMR field for AQ close rows:** In reference output, AQ close rows carry a computed MCMR string. Since those rows are excluded from System-A scope, the port never emits them. Do not attempt to replicate MCMR for AQ close rows in System A.

4. **`AQglobal` persistence across candles:** The reference engine carries `AQglobal` state across the entire candle loop as a module global. The ported engine declares the variable but its value is never mutated (no AQ helpers run). This is correct behavior for System A.

5. **`percent`/`twin1`/`twin2` blanket import at line 6:** The port can safely omit this import entirely; none of their functions are live.

6. **`news.py` module-level side-effect:** On import, `news.py` evaluates `tz = datetime.now()...` which is a real-time call. Since `highNewsHit` is never called in the engine, drop the import.

7. **`GlobalManagerCross` zero call sites:** If ported naively, `global_manager_cross` would be an unreachable object. Omit the class and the `global_manager_cross` singleton from the port.
