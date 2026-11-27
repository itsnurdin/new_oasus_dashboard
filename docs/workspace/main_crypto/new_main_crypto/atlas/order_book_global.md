# Atlas Spec: order_book_global

**Region**: Order-book primitives + global state managers  
**Sources**:
- `modules/dummy.py` lines 1–124 (full file)
- `modules/cycles/global_manager.py` lines 1–159 (full file)

**READ-ONLY reference — do NOT edit these files.**

---

## 1. Source File + Exact Line Ranges

| File | Lines | Role |
|------|-------|------|
| `modules/dummy.py` | 1–124 | Module-level order-book state + `open()`, `close()`, `exitAllPercents()`, `TP_All()` |
| `modules/cycles/global_manager.py` | 1–159 | `GlobalManagerCross`, `GlobalManagerCore`, `ObjectWithID`, `ObjectManager`, module-level singletons |

`modules/cycles/__init__.py` imports both via:
```python
from ..dummy import *          # line 7
from .global_manager import global_manager_cross, global_manager_core, manager  # line 13
```

---

## 2. Module-Level State in `dummy.py`

These are Python module globals — effectively a global order-book singleton across the cycle engine.

| Name | Type | Initial value | Role |
|------|------|--------------|------|
| `orders` | `list` | `[]` | Live open orders (mutable; entries removed on `close()`) |
| `AQ` | `list` | `[]` | Unused at runtime in current code — never populated by `open()`/`close()` |
| `history` | `list` | `[]` | Append-only audit log: one entry per `open()`, one per `close()` |
| `idn` | `int` | `0` | Monotonically-incrementing order ID counter; mutated by `open()` |
| `tracker` | `Tracker` | `Tracker()` | Declared twice: first as `list`, then overwritten as `Tracker()` (the `Tracker` type annotation wins). Used in `exitAllPercents` and `TP_All` by iterating `orders`, not this variable. |
| `percentsVoided` | `bool` | `True` | Flag; unused in live code paths |

**CRITICAL**: `tracker` at line 10 is declared `= []` then immediately re-declared at line 12 as `Tracker()`. The final runtime value is a `Tracker` instance. The `tracker` list used by `__init__.py:process()` is a separate local/global in that module, NOT this one.

---

## 3. Public Functions in `dummy.py`

### 3.1 `exitAllPercents(i, price)`

**Signature**: `exitAllPercents(i, price) -> None`  
**Lines**: 14–17  
**Behavior**: Iterates `orders`; calls `close(i, o['id'], price, False, False)` for every order whose `cycle` is one of `(PERCENT_50_C3_BUY, PERCENT_80_C3_BUY, PERCENT_90_C3_BUY)`.  
**State read**: `orders` (module global)  
**State written**: delegates to `close()` which mutates `orders` and appends to `history`  
**Non-obvious**: Not called anywhere in `__init__.py` (grep confirms 0 live call sites in the cycle engine). Dead in the current engine but must be ported to preserve the import-* namespace.

---

### 3.2 `open(i, tp, price, cycle, route=None, data: dict = {})`

**Signature** (exact, line 24):
```python
def open(i, tp, price, cycle, route=None, data: dict = {}):
```

**Lines**: 24–57  
**Returns**: `Track(data['idmag'], cycle, tp, data)` if `route == 'TP_1x+'` (line 56); otherwise `Track(idn, cycle, tp, data)` if `type(tp) == TrackEnum`, else `idn` (int) (line 57).  
**Globals mutated**: `idn` (incremented by 1 before append, line 44).  

**Step-by-step control flow**:
1. `short = cycle[1]` — subscript 1 of the cycle tuple (the "short" flag).
2. `idn += 1` — increment global counter.
3. Compute `typeofaction`:
   - `"SA"` if `list(data['AQ'].keys())[0] in ("SA", "SA-EA")`
   - else `"FSA"` if first key `in ("FSA", "FSA-EA")`
   - else `"BA"`
4. Append to `orders` (line 46): full raw dict including `data` payload; `cycle` stored verbatim (NOT as `typeofaction`).
5. Append to `history` (line 51): stores `cycle` as `typeofaction` (normalized string), plus two computed fields:
   - `'MCMR': f"{data['MRnum']}*{data['id_mag'].split('-')[0]}"` — the OPEN-side MCMR f-string (format: `"<MRnum>*<mag-id-prefix>"`; prefix is everything before the first `'-'` in `id_mag`).
   - `'TpPdLnum': data['TpPdLData']['TpPdL'] if data['TpPdLData'] != None and 'TpPdL' in data['TpPdLData'] else None`
   - `'timeTpPdL': data['TpPdLData']['time'] if data['TpPdLData'] != None and 'time' in data['TpPdLData'] else None`
6. Return branch:
   - `route == 'TP_1x+'` → `Track(data['idmag'], cycle, tp, data)`
   - else if `type(tp) == TrackEnum` → `Track(idn, cycle, tp, data)`
   - else → `idn` (plain int)

**Non-obvious facts**:
- `data` default `= {}` is a mutable default argument — shared across calls if not overridden. Every live call-site passes an explicit `data=` dict, so in practice this never bites, but the port MUST replicate this exact signature for behavioral equivalence.
- `orders` entry stores `'cycle': cycle` (the raw TrackEnum tuple), but `history` entry stores `'cycle': typeofaction` (the string). This asymmetry is load-bearing: `close()` reads `i['data']['AQ']` from the `orders` entry to re-derive `typeofaction` independently.
- `MCMR` in the history open-entry: `data['MRnum']` (integer MP value) concatenated with `'*'` and the mag-id prefix (split on `'-'`, take index 0). This is DISTINCT from the MCMR on the close-entry which is produced by `MRCEnd(...)` in `__init__.py:4043/4096`.

---

### 3.3 `close(index, ID, price, AQ, void=False, mC=False, Set25AQ=0, AQGTAtype=None, GTA=None, MCMR=None, data=None)`

**Signature** (exact, line 59):
```python
def close(index, ID, price, AQ, void=False, mC=False, Set25AQ=0, AQGTAtype=None, GTA=None, MCMR=None, data=None):
```

**Lines**: 59–117  
**Returns**: dict (the "close record" without `history`) or `None` implicitly if no matching order found.

**Step-by-step control flow**:
1. `orders_copy = orders.copy()` — shallow copy to allow safe removal during iteration.
2. Iterate `orders_copy`; find the entry where `i['id'] == ID`.
3. On match: `orders.remove(i)` — removes the FIRST matching object from the live list (mutates module global `orders`).
4. Compute `profit = (price - i['c']) - 0.03`; then if AQ direction is SA/SA-EA: `profit = (price - i['c']) + 0.03; profit = profit * (-1)`. Then immediately overwritten: `profit = 0`. The profit calculation is dead code but must be retained structurally.
5. Compute `typeofaction` (same logic as `open()`).
6. Append to `history` (lines 89–101): the close record with these fields:
   - `'i'`, `'id'`, `'cycle'` (= `typeofaction`), `'c'`, `'close': True`
   - `'short'`, `'void'`, `'mC'`
   - `'AQfn': f'{AQ}'` (the AQ argument stringified)
   - `'Set25AQ': str(Set25AQ)`
   - `'AQGTAtype': str(AQGTAtype)`
   - `'GTASingle': str(GTA['single'])`
   - `'GTASet': str(GTA['set'])`
   - `'MCMR': MCMR` (the caller-supplied MCMR string; the `MRCEnd(...)` f-string is built outside)
   - `'TpPdLnum': data['TpPdLData']['TpPdL'] if data != None and data['TpPdLData'] != None and 'TpPdL' in data['TpPdLData'] else None`
   - `'timeTpPdL': data['TpPdLData']['time'] if data != None and data['TpPdLData'] != None and 'time' in data['TpPdLData'] else None`
7. Return dict (lines 112–117): includes `'cycle': i['cycle']` (the RAW TrackEnum, from the orders entry, NOT typeofaction), `'profit': profit` (= 0), `'AQfn': f'{AQ}'`. This returned dict is assigned to `TPData` in the caller.

**Non-obvious facts**:
- The returned dict uses `i['cycle']` (raw TrackEnum) while `history` uses `typeofaction` (string). Two different representations of cycle in two outputs of the same call.
- `GTA` parameter has no default; callers MUST pass it or a `TypeError` occurs at `GTA['single']` access. The signature shows `GTA=None` but `GTA['single']` is accessed unconditionally if a matching order is found — callers at lines 4038–4044 and 4096 always pass explicit `GTA=` kwargs.
- Some early call-sites (`close(i, j.id, point['c'], False, False)` at lines 2123, 2134, 2149, 4516) pass only 5 positional args, leaving `GTA=None`. These will crash on `GTA['single']` if a matching ID is found — they appear to be non-mag-route closes (C3/C4 exits) that historically were not expected to reach the GTA/MCMR branches. **Port must replicate this exactly.**
- `orders.remove(i)` uses object identity / equality; since `orders_copy` is a shallow copy, `i` is the same object as in `orders`. This is safe.

---

### 3.4 `TP_All(index, c)`

**Signature**: `TP_All(index, c) -> None`  
**Lines**: 120–124  
**Behavior**: Iterates `orders`; for each order where `j['tp'] is not None` and `c >= j['tp']`, calls `close(index, j['id'], c)` — no `AQ`/`GTA`/`MCMR` args.  
**Not called anywhere in `__init__.py`** (0 live call sites). Dead path; port for namespace completeness only.

---

## 4. `MRCEnd` Function (defined in `__init__.py`, NOT in `dummy.py`)

**Signature** (line 1928):
```python
def MRCEnd(pMP, cMP, order, tpaction, cross, id, RRPZ=None):
```

**Lines**: 1928–1962  
**Called from**: lines 3347, 4043, 4096 — all within the System-A (tracker) code path.  
**In scope for port**: YES (System-A MR column, per GLOBAL FACTS).

**Control flow**:
1. If `RRPZ is not None`: return `cMP - 4` immediately.
2. Otherwise:
   - Count `ordercnt`: number of entries in `order` list where `dataorder['data']['id_mag'] == id`.
   - Count `tpactcnt`: number of entries in `tpaction` where `tpact['id_mag'] == id`.
   - If `pMP != cMP`:
     - If `ordercnt != tpactcnt and ordercnt > tpactcnt`: return `pMP`
     - Else: return `cMP`
   - If `pMP == cMP`: return `cMP`

**MCMR f-string (close-side)**, assembled at call site (lines 4043, 4096):
```python
f"{MRCEnd(lMP_value, MRfinal, orders, TPAction, CROSS, o['data']['id_mag'])}*{(o['data']['id_mag']).split('-', 1)[0]}"
```
Format: `"<MRCEnd_result>*<id_mag_prefix>"` where prefix is split on `'-'` with maxsplit=1, index 0.

**Distinction from open-side MCMR**: The open-side MCMR (in `open()`, `history` entry) uses `data['MRnum']` directly and splits `id_mag` on `'-'` with no maxsplit (`.split('-')[0]`). The close-side uses `MRCEnd()` result and splits with `maxsplit=1`. These two f-strings are NOT identical.

---

## 5. Two Distinct `MagRouteGlobal` Dicts — CRITICAL

There are **two separate dicts with similar names and overlapping-but-different keys**. They are entirely independent; never conflate them.

### 5.1 Cycles-level module global: `MagRouteGlobal` (`__init__.py` line 80)

```python
MagRouteGlobal = {
    'MCNum': 0,
    'MRNum': 0,
    'NewStartCapRoute': True,     # NOT NewC3/NewC4 — single generic key
    'RRStartCapRoute': True,
    'NewC5MagRoute': False,
    'TpPdLNum': '0'
}
```

**Location**: module-level global in `modules/cycles/__init__.py`, line 80.  
**Declared in `process()` global statement**: yes (line 1971: `global ... MagRouteGlobal, AQglobal`).  
**Usage in live code**: Commented-out assignment sites (`#MagRouteGlobal['TpPdLNum'] = ...` at lines 2425, 2549, 2585, 2594, 2730, 2808, 2919). The LIVE writes all go through `global_manager_core.set_MagRouteGlobal(...)` instead. This dict is passed as an argument in some helper call signatures (e.g., line 1971 function signature context) but **in practice the live engine reads/writes `TpPdLNum` exclusively through `global_manager_core`**.  
**Keys**: `MCNum`, `MRNum`, `NewStartCapRoute`, `RRStartCapRoute`, `NewC5MagRoute`, `TpPdLNum`  
**Note**: `NewStartCapRoute` (single, generic) — NOT `NewC3StartCapRoute` / `NewC4StartCapRoute`.

---

### 5.2 GlobalManagerCore's `_MagRouteGlobal` (`global_manager.py` line 60)

```python
self._MagRouteGlobal = {
    'MCNum': 0,
    'MRNum': 0,
    'NewC3StartCapRoute': True,   # C3-specific
    'NewC4StartCapRoute': True,   # C4-specific
    'RRStartCapRoute': True,
    'NewC5MagRoute': False,
    'RRC5MagRoute': False,        # additional key absent from cycles-level dict
    'TpPdLNum': '0'
}
```

**Location**: `GlobalManagerCore.__init__`, `global_manager.py` line 60.  
**Accessed via**: `global_manager_core.get_MagRouteGlobal()` / `global_manager_core.set_MagRouteGlobal(new_dict)`.  
**The LIVE engine writes here** (lines 2429, 2550, 2586, 2602, 2732, 2809, 2920, 4558) via the spread-update pattern:
```python
global_manager_core.set_MagRouteGlobal({
    **global_manager_core.get_MagRouteGlobal(),
    'TpPdLNum': '<value>'
})
```
**Read for gating at lines**: 3835, 3847, 3855, 3870, 3916, 3927, 3928, 3936, 4072 (all check `['TpPdLNum']`).  
**Keys**: `MCNum`, `MRNum`, `NewC3StartCapRoute`, `NewC4StartCapRoute`, `RRStartCapRoute`, `NewC5MagRoute`, `RRC5MagRoute`, `TpPdLNum`  
**`TpPdLNum` values observed**: `'0'`, `'9'`, `'8'`, `'7'`, `'C5'`, and keys from the TpPdL dict (integers as strings). Gate logic checks `not in ('2','3','C5')` and `in ('2','3','C5')`.

---

### 5.3 `GlobalManagerCore` standalone properties (partial overlap with `_MagRouteGlobal`)

`GlobalManagerCore` also exposes three `@property` attributes backed by **separate scalar fields** (NOT extracted from `_MagRouteGlobal`):

| Property | Backing field | Default |
|----------|---------------|---------|
| `NewC3StartCapRoute` | `_NewC3StartCapRoute` | `True` |
| `NewC4StartCapRoute` | `_NewC4StartCapRoute` | `True` |
| `RRStartCapRoute` | `_RRStartCapRoute` | `True` |
| `MaxCap_number` | `_MaxCap_number` | `0` |

These are accessed as `global_manager_core.NewC3StartCapRoute`, etc. The `NewC4StartCapRoute` setter has a bug: it both sets `_NewC4StartCapRoute` AND returns it from the setter — in Python, setter return values are silently ignored by the property protocol, so the return on line 104 is dead. **Port must replicate this bug exactly** to avoid behavioral differences if any caller inspects the property object.

---

## 6. `GlobalManagerCross` (`global_manager.py` lines 5–55)

**Status**: DEAD CODE — imported into `__init__.py` but `global_manager_cross` is NEVER read or written in live code paths (all `global_manager_cross` references in `__init__.py` are commented out; grep confirms only 1 live import mention at line 13).

```python
class GlobalManagerCross:
    # Fields: _C1..._C6 (each deepcopy of default={'start':None,'end':None,'mdh':{},'mdl':{},'pdh':{},'pdl':{}})
    # _global_data2 = 100
    # Methods: set_C1/get_C1 ... set_C6/get_C6, set_global_data2/get_global_data2, reset_to_default
```

**Port**: Include class definition for structural completeness and import compatibility. Do NOT wire up any usage — there is none.  
Module-level singleton: `global_manager_cross = GlobalManagerCross()` (line 112).

---

## 7. `GlobalManagerCore` Full API (`global_manager.py` lines 57–113)

```python
class GlobalManagerCore:
    def __init__(self):
        self._AQglobal      = { ... }   # see §7.1
        self._MagRouteGlobal = { ... }  # see §5.2
        self._MaxCap_number = 0
        self._NewC3StartCapRoute = True
        self._NewC4StartCapRoute = True
        self._RRStartCapRoute = True

    def set_AQglobal(self, data) -> None
    def get_AQglobal(self) -> dict
    def set_MagRouteGlobal(self, data) -> None
    def get_MagRouteGlobal(self) -> dict

    @property  MaxCap_number       # int, r/w
    @property  NewC3StartCapRoute  # bool, r/w
    @property  NewC4StartCapRoute  # bool, r/w (setter has dead return — see §5.3)
    @property  RRStartCapRoute     # bool, r/w

    def reset_to_default(self) -> None  # resets _global_data1/_global_data2 to 100 (those fields don't exist in __init__; effectively a no-op / dead)
```

Module-level singleton: `global_manager_core = GlobalManagerCore()` (line 113).

### 7.1 `_AQglobal` initial shape

```python
{
    'PostAQ':    {"Rangetime": None, "Num": 0},
    'PreAQ':     {"Rangetime": None, "Num": 0},
    'cMC':       None,
    'cMR':       None,
    'route':     None,
    'VAnum':     None,
    'Xpip':      0,
    'VA2Check':  True,
    'FrA':       0,
    'SvA':       {'VA': 0, 'Fpfa': 0},
    'FpfaNum':   0,
    'FpFaValue': 0,
    'cCycle':    None,
    'Set25AQ':   0,
    'GTAtype':   None,
    'GTA':       {'single': 0, 'set': 0},
}
```

**Note**: The cycles-level `AQglobal` dict (line 79 of `__init__.py`) is slightly different — it has `'pfaNum': 0` as an additional key absent from `GlobalManagerCore._AQglobal`. These two are NOT kept in sync; the cycles-level `AQglobal` is the runtime variable, while `GlobalManagerCore._AQglobal` is consulted via `get_AQglobal()`/`set_AQglobal()`.

---

## 8. `ObjectWithID` and `ObjectManager` (`global_manager.py` lines 119–156)

### 8.1 `ObjectWithID`

```python
class ObjectWithID:
    def __init__(self, obj_id):
        self.obj_id = obj_id
        self._data = {}

    @property  data   # dict, r/w via setter
    def __str__(self): return f"Object ID: {self.obj_id}, Data: {self._data}"
```

### 8.2 `ObjectManager`

```python
class ObjectManager:
    def __init__(self):
        self.object_dict = {}   # {obj_id: ObjectWithID}

    def create_object(self, obj_id) -> ObjectWithID:
        # UPSERT: if obj_id already in dict, returns existing object (does NOT reset data)
        # If not present, creates new ObjectWithID(obj_id), stores in dict, returns it

    def get_objects(self) -> list[ObjectWithID]:
        # Returns list(self.object_dict.values())

    def delete_object(self, obj_id) -> bool:
        # Deletes if present, returns True; returns False if absent
```

Module-level singleton: `manager = ObjectManager()` (line 156).

**CRITICAL — UPSERT behavior**: `create_object` is an upsert. If `obj_id` already exists, the existing `ObjectWithID` is returned WITHOUT modifying its `data`. The caller (`magObj` in `__init__.py`) immediately overwrites `obj.data` with a new dict — so the upsert behavior only matters if `magObj` is called twice with the same `id` before `delete_object` is called.

---

## 9. `magObj` Helper (`__init__.py` lines 1679–1684)

```python
def magObj(id, dataMag, doubleTrackRR=None, TpPdL_Time=None):
    dataformat = {'MP': 0, 'TpPdLNum': 0, 'doubleTrackRR': False, 'TpPdL_Time': None}
    obj = manager.create_object(id)
    obj.data = {'MP': dataMag['MP'], 'TpPdLNum': dataMag['TpPdLNum'], 'doubleTrackRR': doubleTrackRR, 'TpPdL_Time': TpPdL_Time}
    if dataMag['MP'] == 3:
        to_delete_objmag.append(obj)
```

**Call sites** (all in `__init__.py`): 2428, 2546, 2601, 2731, 2790, 2914, 4560.  
**State written**: `manager.object_dict` (via create_object upsert + data assignment); `to_delete_objmag` (module global list, line 65) if `MP == 3`.  
**`dataformat` local is declared but never used** — it documents the schema only.  
**Exclusion boundary**: Line 2790 (`magObj` call at status==7/C5 RR branch) is INSIDE System-A scope. Line 4560 (C5 mag route start) is also System-A.

---

## 10. `to_delete_objmag` Pattern

Declared at `__init__.py` line 65: `to_delete_objmag = []`  
Appended by `magObj` when `dataMag['MP'] == 3`.  
**Deletion site**: Not visible in the grep results — the actual `manager.delete_object(...)` loop that drains `to_delete_objmag` must be located by searching for `to_delete_objmag` pop/drain/clear patterns. Currently confirmed only the append site; locate the drain site before porting.

---

## 11. Exclusion Edges (System-B / AQ-pass — DO NOT PORT INTO new_main_crypto)

The following `close()` call-sites are inside the excluded AQ-pass block (`__init__.py` lines 3468–4106):

- **Line 4038–4044**: `TPData = close(i, o['id'], point['c'], AQnum, False, False, Set25AQ=..., AQGTAtype=..., GTA=..., MCMR=f"...", data=...)` — AQ-pass exit; EXCLUDED.
- **Line 4096**: Same pattern, `AQGTAtype='FS-GVA'` — AQ-pass exit; EXCLUDED.

The following `close()` call-sites ARE in System-A scope:
- Line 2123: `close(i, j.id, point['c'], False, False)` — C3 TP close.
- Line 2134: `close(i, j.id, point['c'], True)` — C3 TP close variant.
- Line 2149: `close(i, o['id'], point['c'], False, False)` — C4 BBB exit.
- Line 4516: `close(i, o['id'], point['c'], False, False)` — C4 BBB exit (second site).

`MRCEnd()` call at line 3347 is System-A (TPAction accumulation, tracker path).  
`MRCEnd()` calls at lines 4043 and 4096 are inside the AQ-pass exclusion zone; **EXCLUDED**.

---

## 12. Faithful-Port Risks

| Risk | Detail |
|------|--------|
| **Module-global mutation** | `orders`, `history`, `idn` are module globals in `dummy.py`. In the port they MUST be engine-instance state, not module globals, to support multi-pair per-process runs without cross-contamination. |
| **Mutable default arg** | `open(..., data: dict = {})` — the `{}` default is shared across calls in CPython. Every live call passes explicit `data=`, so no behavioral difference today, but the port should use `data: dict = None` with a guard for safety while keeping the call-site contract identical. |
| **open() MCMR split vs close() MCMR split** | Open-side: `data['id_mag'].split('-')[0]` (no maxsplit). Close-side: `(o['data']['id_mag']).split('-', 1)[0]` (maxsplit=1). These differ when `id_mag` contains multiple `'-'`. Port must replicate EXACTLY. |
| **close() with GTA=None crash** | Early call-sites (2123, 2134, 2149, 4516) pass no `GTA`; `GTA['single']` access crashes if ID matches. These are non-mag-route closes that happen only when `orders` contains C3/C4-IMM entries. Port must preserve this behavior (not guard against it). |
| **history 'cycle' vs orders 'cycle' asymmetry** | `open()` writes `typeofaction` string to history but raw TrackEnum to orders. `close()` returned dict uses orders' raw TrackEnum; history close entry uses typeofaction string. Both behaviors load-bearing for downstream consumers. |
| **upsert in create_object** | `manager.create_object(id)` is idempotent on existing IDs. Port must not use a constructor that resets data on re-call. |
| **GlobalManagerCore._AQglobal vs cycles AQglobal** | Two separate dicts; only one is the runtime variable. Do not merge them. |
| **Two MagRouteGlobal dicts** | The cycles-level `MagRouteGlobal` (line 80) is effectively replaced in live code by `global_manager_core._MagRouteGlobal` (line 60). Port must maintain both structures but only wire the live writes/reads through `GlobalManagerCore`. |
| **NewC4StartCapRoute setter return** | Line 104: setter returns `self._NewC4StartCapRoute`. In Python this is silently ignored by the property protocol. Do not convert to a regular method or the interface changes. |
| **`tracker` in dummy.py** | The `tracker: Tracker = Tracker()` at line 12 shadows and replaces the earlier `tracker = []` at line 10. The engine's main `tracker` list lives in `__init__.py`'s module scope, NOT in `dummy.py`. |
| **`to_delete_objmag` drain** | The drain site (where `manager.delete_object` is called) is NOT in dummy.py or global_manager.py; it must be found in `__init__.py` before porting the full lifecycle. |

---

## 13. External Dependencies

| Dependency | Used by | Purpose |
|------------|---------|---------|
| `modules.types.Track` | `open()` return | Wraps idn/idmag + cycle + tp + data |
| `modules.types.TrackEnum` | `open()` return branch | Type-check on `tp` |
| `modules.types.Tracker` | `dummy.py` module scope | Type annotation for `tracker` variable |
| `modules.types.PERCENT_50_C3_BUY`, `PERCENT_80_C3_BUY`, `PERCENT_90_C3_BUY` | `exitAllPercents()` | Cycle type constants |
| `modules.types.BUY_ON_1ST_CROSS`, `BUY_ON_NEXT_1ST_CROSS`, etc. | `dummy.py` imports (unused in live paths) | Imported for namespace |
| `modules.types.bpr`, `imm_short_cvrt_to_buy`, `SRManager` | `dummy.py` imports (commented-out code) | Imported but unused in live paths |
| `modules.cycles.news.RTP` | `dummy.py` import (commented-out code) | Imported but unused |
| `copy.deepcopy` | `global_manager.py` | Used for `GlobalManagerCross` default init |
| `modules/cycles/__init__.py` | Imports all of `dummy.py` via `from ..dummy import *` | Engine uses `open`, `close`, `orders`, `history`, `idn` directly |
