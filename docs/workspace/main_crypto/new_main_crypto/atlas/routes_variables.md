# Atlas: routes_variables

**Source:** `reference_main_crypto2/modules/cycles/misc/variables.py` (lines 1-716, full file)
**Role:** Pure data-builder classes. Each class assembles a route-state dict from caller-supplied
pieces and returns it via `get_dict()`. No state is read or written beyond the instance itself.
No globals are read. No module-level side effects. All classes are stateless after construction
(mutation methods on `FO2_DATA` are dead code — never called from `__init__.py`).

---

## 1. Module-level symbols

### `MAGROUTE_ALIAS` (lines 5-9)

```
MAGROUTE_ALIAS = {
    "4N2NDC": TP_ON_NEXT_NEXT_NEXT_NEXT_2ND_CROSS,       # 0x53
    "3N2NDC": TP_ON_NEXT_NEXT_NEXT_2ND_CROSS,            # 0x4d
    "5N2NDC": TP_ON_NEXT_NEXT_NEXT_NEXT_NEXT_2ND_CROSS   # 0x54
}
```

Type: plain `dict[str, TrackEnum]`.  
Used in `__init__.py:3124` only as a comment reference; the engine never iterates its values
at runtime — the surrounding code uses `j._for == TP_ON_NEXT_2ND_CROSS` directly.
Port as-is; keep the alias dict even though it is currently unused at runtime.

### `import os` (line 1)
Unused. Import `os` in the port only if downstream code requires it; otherwise omit.

### `from ...types import *` (line 2)
Pulls in `inf = float('inf')` (types.py:4) and all `TrackEnum` constants.
The four builder classes below use `inf` directly as a literal value (lines 388, 391, 392).

---

## 2. `FO2_DATA` — F02 Route Builder (lines 11-126)

### Signature
```python
class FO2_DATA:
    def __init__(
        self,
        F02_key: str,         # dispatch key: 'Mag-F02' or 'Hit-F02'
        j_data: dict,         # current track's .data dict
        point: dict,          # current candle: keys 'l', 'h', 'macd'
        CROSS: any,           # cross value passed through verbatim
        R_key: str,           # route key used as sub-key in RR_TpPdL (e.g. 'R1','R4')
        pPdL: float,          # previous PdL value
        MdHMag_nMdH: any,     # MdH mag value
        PdHMag_nPdH: any,     # PdH mag value
        Short_PdH: any,       # short PdH value
        Short_MdH: any,       # short MdH value
        Final_TPFake: bool = True,
        RR_fn: bool = False,
        RMSF02: bool = False,
    )
```

**Return:** `instance.get_dict()` -> `self.F02_data` (dict)

### Branch: `F02_key == 'Mag-F02'` (lines 28-65)

Output dict field order (exact):
```
{
    'RR_PdL': {
        'nPdL':      point['l'],
        'time_nPdL': None,          # placeholder; comment says "harusnya xlabels[i].strftime(...)"
        'pPdL':      pPdL,
        'MSPdL':     j_data['PdLMag']['MSPdL'],
        'CBSPdL':    j_data['PdLMag']['CBSPdL'],
        'C5_New':    j_data['TpPdL']['C5_New']['fn']   # if 'C5_New' in j_data['TpPdL']
                  or j_data['PdLMag']['C5_New']         # elif 'C5_New' in j_data['PdLMag']
                  or None,
    },
    'RR_PdH': {
        'Short_PdH':     Short_PdH,
        'PdHMag_nPdH':   PdHMag_nPdH,
        '2xCapPdH':      j_data['PdHMag']['2xCapPdH'],
    },
    'RR_MdH': {
        'Short_MdH':     Short_MdH,
        'MdHMag_nMdH':   MdHMag_nMdH,
    },
    'RR_fn':         RR_fn,
    'Final_TPFake':  Final_TPFake,
    'RR_TpPdL': {
        R_key: {
            'fn': pPdL,             # NOT j_data['PdLMag']['nnPdL'] (commented out)
        }
    },
    'Cross': {
        'n2ndC': CROSS,
    },
    'SR':             j_data['SR'],
    'MP':             j_data['MP'],
    'CapRoute':       j_data['CapRoute'],
    'RMSCode':        j_data['RMSCode'],
    'AddMaxcap1':     False if 'AddMaxcap1' in j_data else True,
    'Void_F01_Check': True  if 'Void_F01_Check' in j_data else False,
    'TpPdLData':      j_data['TpPdLData'] if 'TpPdLData' in j_data else None,
}
```

Note: `'RMS-F02'` key is commented out (line 60) — do NOT include.

### Branch: `F02_key == 'Hit-F02'` (lines 66-106)

Same top-level keys as `'Mag-F02'` except:
- `'RR_PdL'` sources `MSPdL`/`CBSPdL` from `j_data['PdLHit']` (not `PdLMag`).
  `C5_New` = `j_data['PdLHit']['C5_New'] if 'C5_New' in j_data['PdLHit'] else None`.
- `'RR_PdH'['2xCapPdH']` = `j_data['PdHHit']['2xCapPdH']` (not `PdHMag`).
- `'RR_MdH'` field order is **reversed**: `MdHMag_nMdH` first, then `Short_MdH` (lines 82-85).
- Adds `'MP-doublehit': j_data['MP-doublehit']` between `CapRoute` and `AddMaxcap1`.
- No `'RMSCode'` key (commented out).

Full field order for `'Hit-F02'` (exact):
```
{
    'RR_PdL': {
        'nPdL':      point['l'],
        'time_nPdL': None,
        'pPdL':      pPdL,
        'MSPdL':     j_data['PdLHit']['MSPdL'],
        'CBSPdL':    j_data['PdLHit']['CBSPdL'],
        'C5_New':    j_data['PdLHit']['C5_New'] if 'C5_New' in j_data['PdLHit'] else None,
    },
    'RR_PdH': {
        'Short_PdH':   Short_PdH,
        'PdHMag_nPdH': PdHMag_nPdH,
        '2xCapPdH':    j_data['PdHHit']['2xCapPdH'],
    },
    'RR_MdH': {
        'MdHMag_nMdH': MdHMag_nMdH,
        'Short_MdH':   Short_MdH,
    },
    'RR_fn':         RR_fn,
    'Final_TPFake':  Final_TPFake,
    'RR_TpPdL': {
        R_key: {
            'fn': pPdL,
        }
    },
    'Cross': {
        'n2ndC': CROSS,
    },
    'SR':              j_data['SR'],
    'MP':              j_data['MP'],
    'CapRoute':        j_data['CapRoute'],
    'RMSCode':         j_data['RMSCode'],
    'MP-doublehit':    j_data['MP-doublehit'],
    'AddMaxcap1':      False if 'AddMaxcap1' in j_data else True,
    'Void_F01_Check':  True  if 'Void_F01_Check' in j_data else False,
    'TpPdLData':       j_data['TpPdLData'] if 'TpPdLData' in j_data else None,
}
```

### Unhandled key: `'RRF02-F02'` (REFERENCE BUG — line 456 of `__init__.py`)

`__init__.py:456` constructs `FO2_DATA('RRF02-F02', ...)`. Neither `'Mag-F02'` nor `'Hit-F02'`
matches, so `self.F02_data` is never assigned. Calling `.get_dict()` on such an instance raises
`AttributeError`. Additionally, the call at line 456 passes only 9 positional args; `Short_MdH`
is missing (positional mismatch). Under observed production data this path is dead (the result is
stored in `MAG_INSERT` only when `data['MP'] < 3`, and the surrounding conditions make it
unreachable). **Port faithfully: do not add a handler for `'RRF02-F02'`.**

### Dead mutation methods (lines 112-126)
`set_R_key`, `set_Final_TPFake`, `set_RR_fn` — all reference `self.my_dict` which is never
assigned. These methods are never called anywhere in the codebase. Port them verbatim but do not
invoke them.

### `get_dict(self)` (line 109-110)
Returns `self.F02_data`.

---

## 3. `MAGROUTE_DATA` — Magnetic Route Builder (lines 128-521)

### Signature
```python
class MAGROUTE_DATA:
    def __init__(
        self,
        status: any,         # passed through; stored as self.status but not used in any branch
        j_data: dict,        # track's .data dict
        point: dict,         # current candle: 'h', 'l', 'macd'
        CROSS: any,          # cross value
        Mag_key: str,        # sub-key name inside output 'TpPdL' dict (e.g. 'RR','R1','R4'...)
        magnetic_key: str,   # dispatch key selecting which branch runs
    )
```

**Return:** `instance.get_dict()` -> `self.mag_data` (dict)

### Dispatch table (all `magnetic_key` values and line ranges)

| `magnetic_key` | Lines | Source for TpPdL | PdHMag | PdLMag | MdHMag | Cross keys |
|---|---|---|---|---|---|---|
| `'RR3n2nC'` | 136-160 | `j_data['RR_TpPdL'][Mag_key]` (fn+magbuy+n1stC_route) | nPdH=RR_PdH.PdHMag_nPdH; nnPdH=point.h | nPdL=RR_PdL.nPdL; MSPdL/CBSPdL/C5_New from RR_PdL | nMdH=RR_MdH.MdHMag_nMdH; nnMdH=point.macd | TpPdL=CROSS; n2ndC=j_data.Cross.n2ndC |
| `'HIT3n2nC'` | 161-186 | `j_data['RR_TpPdL'][Mag_key]` (fn+magbuy+n1stC_route) | nPdH=PdHHit.nPdH; nnPdH=point.h | nPdL=PdLHit.nPdL; MSPdL/CBSPdL/C5_New from PdLHit | nMdH=MdHHit.nMdH; nnMdH=point.macd | TpPdL=CROSS; n2ndC=j_data.Cross.n2ndC |
| `'RR4n2nC'` | 187-208 | `j_data['RR_TpPdL'][Mag_key]` (fn+magbuy; NO n1stC_route) | nPdH=point.h ONLY | nPdL=point.l; MSPdL/CBSPdL/C5_New from RR_PdL | nMdH=point.macd | TpPdL=CROSS ONLY |
| `'HIT4n2nC'` | 210-231 | `j_data['RR_TpPdL'][Mag_key]` (fn+magbuy; NO n1stC_route) | nPdH=point.h ONLY | MSPdL/CBSPdL/C5_New from PdLHit; NO nPdL | nMdH=point.macd | TpPdL=CROSS ONLY |
| `'4n2nC'` | 232-252 | `j_data['TpPdL'][Mag_key]` (fn+magbuy; NO n1stC_route) | nPdH=point.h; 2xCapPdH=PdHMag.2xCapPdH | nPdL=point.l; MSPdL/CBSPdL from PdLMag; NO C5_New | nMdH=point.macd | TpPdL=CROSS ONLY |
| `'3n2nC'` | 253-276 | `j_data['TpPdL'][Mag_key]` (fn+magbuy+n1stC_route) | nPdH=PdHMag.nPdH; nnPdH=point.h | nPdL=PdLMag.nPdL; time_nPdL=None; MSPdL/CBSPdL from PdLMag; NO C5_New | nMdH=MdHMag.nMdH; nnMdH=point.macd | TpPdL=CROSS; n2ndC=j_data.Cross.n2ndC |
| `'3n2nC_NEW'` | 277-310 | `j_data['TpPdL'][Mag_key]` (fn+magbuy+n1stC_route) | nPdH=PdHMag.nPdH; nnPdH=point.h; **2xCapPdH=PdHMag.2xCapPdH** | nPdL=PdLMag.nPdL; time_nPdL=None; MSPdL/CBSPdL from PdLMag; NO C5_New | nMdH=MdHMag.nMdH; nnMdH=point.macd | TpPdL=CROSS; n2ndC; sC=1; fC=1 |
| `'RR3n2nC_NEW'` | 311-347 | `j_data['RR_TpPdL'][Mag_key]` (fn+magbuy+n1stC_route) | nPdH=RR_PdH.PdHMag_nPdH; nnPdH=point.h; **2xCapPdH=RR_PdH.2xCapPdH** | nPdL=RR_PdL.nPdL; MSPdL/CBSPdL/C5_New from RR_PdL | nMdH=RR_MdH.MdHMag_nMdH; nnMdH=point.macd | **Duplicate 'Cross' key** — first overwritten by second; final: TpPdL=CROSS; n2ndC; sC=1; fC=1 |
| `'4n2nC_NEW'` | 348-379 | `j_data['TpPdL'][Mag_key]` (fn+magbuy; NO n1stC_route) | nPdH=PdHMag.nPdH; nnPdH=point.h; **2xCapPdH=PdHMag.2xCapPdH** | nPdL=PdLMag.nPdL; time_nPdL=None; MSPdL/CBSPdL from PdLMag; NO C5_New | nMdH=MdHMag.nMdH; nnMdH=point.macd | TpPdL=CROSS; n2ndC=j_data.Cross.n2ndC; sC=j_data.Cross.sC |
| `'4n2nC_C5'` | 380-404 | `TpPdL[Mag_key]` = {fn=point.l; magbuy=1} (hardcoded) | nPdH=point.h; **2xCapPdH=inf** | nPdL=point.l; **MSPdL=-inf; CBSPdL=-inf** (hardcoded) | nMdH=point.macd | TpPdL=CROSS; **sC=0; fC=0** |
| `'n2nC'` | 405-429 | `j_data['TpPdL'][Mag_key]` (fn+magbuy; NO n1stC_route) | nPdH=point.h; 2xCapPdH=PdHMag.2xCapPdH | nPdL=point.l; MSPdL/CBSPdL from PdLMag; NO C5_New | nMdH=point.macd | TpPdL=CROSS ONLY |
| `'HIT4n2nC_NEW'` | 430-458 | `j_data['RR_TpPdL'][Mag_key]` (fn+magbuy; NO n1stC_route) | nPdH=point.h; **2xCapPdH=PdHMag.2xCapPdH** | nPdL=point.l; MSPdL/CBSPdL/C5_New from PdLHit | nMdH=point.macd | TpPdL=CROSS ONLY |
| `'HIT3n2nC_NEW'` | 459-492 | `j_data['RR_TpPdL'][Mag_key]` (fn+magbuy+n1stC_route) | nPdH=PdHHit.nPdH; nnPdH=point.h; **2xCapPdH=PdHHit.2xCapPdH** | nPdL=PdLHit.nPdL; MSPdL/CBSPdL/C5_New from PdLHit | nMdH=MdHHit.nMdH; nnMdH=point.macd | TpPdL=CROSS; n2ndC; sC=j_data.Cross.sC; fC=j_data.Cross.fC |
| `'RR4n2nC_New'` | 493-518 | `j_data['RR_TpPdL'][Mag_key]` (fn+magbuy; NO n1stC_route) | nPdH=point.h; **2xCapPdH=PdHMag.2xCapPdH** | nPdL=point.l; MSPdL/CBSPdL/C5_New from PdLMag | nMdH=point.macd | TpPdL=CROSS ONLY |

All branches include `'MdLMag': {}` and `'TpPdLData': j_data['TpPdLData'] if 'TpPdLData' in j_data else None` as the last two keys (except where noted below).

Branches that additionally carry `'SR'`, `'MP'`, `'CapRoute'`:
- `'3n2nC_NEW'`, `'RR3n2nC_NEW'`, `'4n2nC_NEW'`, `'n2nC'`, `'HIT4n2nC_NEW'`, `'HIT3n2nC_NEW'`, `'RR4n2nC_New'`, `'4n2nC_C5'`.

Branches that do NOT carry `'SR'`/`'MP'`/`'CapRoute'`:
- `'RR3n2nC'`, `'HIT3n2nC'`, `'RR4n2nC'`, `'HIT4n2nC'`, `'4n2nC'`, `'3n2nC'`.

`'4n2nC_NEW'` additionally carries `'typeCap': j_data['typeCap'] if "typeCap" in j_data else None`.
`'3n2nC_NEW'` additionally carries `'typeCap': j_data['typeCap']` (no guard).
`'4n2nC_C5'` hardcodes `'MP': 0` and `'CapRoute': []`.

**Critical bug in `'RR3n2nC_NEW'` (lines 335-339):** Two `'Cross'` keys exist in the same dict literal.
Python evaluates both; the second overwrites the first silently. Only the second is live:
`{'TpPdL': CROSS, 'n2ndC': j_data['Cross']['n2ndC'], 'sC': 1, 'fC': 1}`.
Port with only the second definition (the live one).

**`if` vs `elif` mix (lines 311, 348...):** `'RR3n2nC_NEW'` uses a bare `if` (not `elif`) at line 311,
so it is checked independently of all preceding `elif` branches. `'4n2nC_NEW'`, `'4n2nC_C5'`, `'n2nC'`,
`'HIT4n2nC_NEW'`, `'HIT3n2nC_NEW'`, `'RR4n2nC_New'` are `elif` chains hanging off `'RR3n2nC_NEW'`'s `if`.
When `magnetic_key == 'RR3n2nC_NEW'`, none of those `elif` branches fire. When `magnetic_key` is one
of those `elif` values, the `if 'RR3n2nC_NEW'` check fails and the matching `elif` fires.
**Port this exact `if` / `elif` split faithfully — do not normalize to a single if-elif chain.**

### `get_dict(self)` (line 520-521)
Returns `self.mag_data`.

### Call sites in `__init__.py` (active, non-commented)
All 57 active calls pass positional args `(status, j_data, point, CROSS, Mag_key, magnetic_key)`.
`Mag_key` values observed: `'RR'`, `'R1'`-`'R7'`, `'9'`, `'4'`, `'6'`, `'7'`, `'8'`,
`list(j.data['TpPdL'].keys())[0]` (dynamic).
`magnetic_key` values observed (active): all 14 keys listed above. The `get_dict()` result is
passed as the `data` argument to `Track(...)` which is inserted/appended into the `tracker` list.

---

## 4. `FO3_HIT_DATA` — F03 Hit Route Builder (lines 524-610)

### Signature
```python
class FO3_HIT_DATA:
    def __init__(
        self,
        j_data: dict,
        point: dict,          # 'h', 'macd'
        CROSS: any,
        hit_key: str,         # dispatch: 'STP-hit', 'RR-hit', 'mag_hit'
        Short_PdH: any,
        Short_MdH: any,
        pPdL: float,
        RR_FO2: any,          # reference to an FO2_DATA instance or similar; passed through
    )
```

**Return:** `instance.get_dict()` -> `self.hit_data` (dict)

All three branches share the same top-level key set and field order, differing only in value sources.

### Common output structure (all branches)
```
{
    'PdHHit': {
        'nPdH':     point['h'],
        'Short_PdH': Short_PdH,
        '2xCapPdH': <branch-specific>,
    },
    'PdLHit': {
        'C5_New':   <branch-specific>,
        'MSPdL':    <branch-specific>,
        'pPdL':     pPdL,
        'CBSPdL':   <branch-specific>,
        # note: 'nPdL' commented out in all branches
    },
    'MdHHit': {'nMdH': point['macd'], 'Short_MdH': Short_MdH},
    'MdLHit': {},
    'RR_FO2': RR_FO2,
    'MP':      j_data['MP'],
    'SR':      j_data['SR'],
    'CapRoute': j_data['CapRoute'],
    'MP-doublehit': j_data['MP-doublehit'],
    'TpPdLData': j_data['TpPdLData'] if 'TpPdLData' in j_data else None,
}
```

### Branch differences

| `hit_key` | `PdHHit['2xCapPdH']` | `PdLHit['C5_New']` | `PdLHit['MSPdL']`/`CBSPdL` |
|---|---|---|---|
| `'STP-hit'` | `j_data['PdHHit']['2xCapPdH']` | `j_data['PdLHit']['C5_New'] if 'C5_New' in j_data['PdLHit'] else None` | from `j_data['PdLHit']` |
| `'RR-hit'` | `j_data['RR_PdH']['2xCapPdH']` | `j_data['RR_PdL']['C5_New'] if 'C5_New' in j_data['RR_PdL'] else None` | from `j_data['RR_PdL']` |
| `'mag_hit'` | `j_data['PdHMag']['2xCapPdH']` | `j_data['TpPdL']['C5_New']['fn'] if 'C5_New' in j_data['TpPdL'] else j_data['PdLMag']['C5_New'] if 'C5_New' in j_data['PdLMag'] else None` | from `j_data['PdLMag']` |

### `get_dict(self)` (line 609-610)
Returns `self.hit_data`.

---

## 5. `FO3_STP_DATA` — F03 STP Route Builder (lines 613-706)

### Signature
```python
class FO3_STP_DATA:
    def __init__(
        self,
        j_data: dict,
        point: dict,          # 'h', 'macd'
        CROSS: any,
        hit_key: str,         # dispatch: 'RR-hit', 'hit_hit', 'mag_hit'
        Short_PdH: any,
        Short_MdH: any,
        pPdL: float,
    )
```

Note: `FO3_STP_DATA` has NO `RR_FO2` parameter (unlike `FO3_HIT_DATA`).

**Return:** `instance.get_dict()` -> `self.hit_data` (dict)

### Branch: `hit_key == 'RR-hit'` (lines 622-648)
```
{
    'PdHHit': {
        'nPdH':     point['h'],
        'Short_PdH': Short_PdH,
        '2xCapPdH': j_data['RR_PdH']['2xCapPdH'],
    },
    'PdLHit': {
        'C5_New':   j_data['RR_PdL']['C5_New'] if 'C5_New' in j_data['RR_PdL'] else None,
        'MSPdL':    j_data['RR_PdL']['MSPdL'],
        'pPdL':     pPdL,
        'CBSPdL':   j_data['RR_PdL']['CBSPdL'],
        'nPdL':     pPdL if 'C5_New' in j_data['RR_PdL'] else None,  # conditional nPdL
    },
    'MdHHit': {'nMdH': point['macd'], 'Short_MdH': Short_MdH},
    'Cross': {
        '2ndCPNum': 0,
        'sC': j_data['Cross']['sC'] if 'sC' in j_data['Cross'] else 0,
        'fC': j_data['Cross']['fC'] if 'fC' in j_data['Cross'] else 0,
    },
    'MdLHit': {},
    'MP':      j_data['MP'],
    'SR':      j_data['SR'],
    'CapRoute': j_data['CapRoute'],
    'RMSCode':  j_data['RMSCode'],
    'TpPdLData': j_data['TpPdLData'] if 'TpPdLData' in j_data else None,
}
```
Differences from `FO3_HIT_DATA`: includes `'Cross'` sub-dict; no `'RR_FO2'`; no `'MP-doublehit'`.
`'nPdL'` in `PdLHit` is conditionally set to `pPdL` when `'C5_New'` is present (unique to this branch).

### Branch: `hit_key == 'hit_hit'` (lines 649-678)
```
{
    'PdHHit': {
        'nPdH':     point['h'],
        'Short_PdH': Short_PdH,
        '2xCapPdH': j_data['PdHHit']['2xCapPdH'],
    },
    'PdLHit': {
        'C5_New':   j_data['PdLHit']['C5_New'] if 'C5_New' in j_data['PdLHit'] else None,
        'MSPdL':    j_data['PdLHit']['MSPdL'],
        'pPdL':     pPdL,
        'CBSPdL':   j_data['PdLHit']['CBSPdL'],
        'nPdL':     j_data['PdLHit']['next_nPdL']      if 'next_nPdL'      in j_data['PdLHit'] else None,
        'time_nPdL': j_data['PdLHit']['next_time_nPdL'] if 'next_time_nPdL' in j_data['PdLHit'] else None,
    },
    'MdHHit': {'nMdH': point['macd'], 'Short_MdH': Short_MdH},
    'MdLHit': {},
    'Cross': {
        'TpPdL':    CROSS,
        'sC':       j_data['Cross']['sC'] if 'sC' in j_data['Cross'] else 0,
        'fC':       j_data['Cross']['fC'] if 'fC' in j_data['Cross'] else 0,
        '2ndCPNum': j_data['Cross']['2ndCPNum'],
        'n2ndC':    j_data['Cross']['n2ndC'] if 'n2ndC' in j_data['Cross'] else None,
    },
    'MP':      j_data['MP'],
    'SR':      j_data['SR'],
    'CapRoute': j_data['CapRoute'],
    'RMSCode':  j_data['RMSCode'],
    'TpPdLData': j_data['TpPdLData'] if 'TpPdLData' in j_data else None,
}
```
Note: `'MdLHit'` is between `'MdHHit'` and `'Cross'` in this branch.

### Branch: `hit_key == 'mag_hit'` (lines 679-704)
```
{
    'PdHHit': {
        'nPdH':     point['h'],
        'Short_PdH': Short_PdH,
        '2xCapPdH': j_data['PdHMag']['2xCapPdH'],
    },
    'PdLHit': {
        'C5_New':   j_data['TpPdL']['C5_New']['fn'] if 'C5_New' in j_data['TpPdL']
                    else j_data['PdLMag']['C5_New'] if 'C5_New' in j_data['PdLMag']
                    else None,
        'MSPdL':    j_data['PdLMag']['MSPdL'],
        'pPdL':     pPdL,
        'CBSPdL':   j_data['PdLMag']['CBSPdL'],
    },
    'MdHHit': {'nMdH': point['macd'], 'Short_MdH': Short_MdH},
    'Cross': {
        'TpPdL':    CROSS,
        '2ndCPNum': 0,
        'sC':       0,
        'fC':       0,
    },
    'MdLHit': {},                                   # AFTER Cross, not before
    'MP':      j_data['MP'],
    'SR':      j_data['SR'],
    'CapRoute': j_data['CapRoute'],
    'RMSCode':  j_data['RMSCode'],
    'TpPdLData': j_data['TpPdLData'] if 'TpPdLData' in j_data else None,
}
```
Note: In `'mag_hit'`, `'MdLHit'` appears AFTER `'Cross'` (line 698) — different from `'RR-hit'`
and `'hit_hit'` where it appears before `'Cross'`.

### `get_dict(self)` (line 705-706)
Returns `self.hit_data`.

---

## 6. State read/written

These classes are pure data builders — **no global state is read or written**.

| Item | Direction | Notes |
|---|---|---|
| `j_data` | read-only | track's `.data` dict; never mutated |
| `point` | read-only | candle dict; keys `'l'`, `'h'`, `'macd'` accessed |
| `CROSS` | read-only | passed verbatim into output |
| `inf` (from types.py) | read-only | used only in `'4n2nC_C5'` branch |
| `self.F02_data` / `self.mag_data` / `self.hit_data` | write-once | set in `__init__`, returned by `get_dict()` |

---

## 7. Exclusion edges

None. This entire file (`variables.py` lines 1-716) is in-scope for System A.
No AQ-pass exclusion applies here; these classes are route/pattern builders, not aqsingle logic.

---

## 8. Faithful-port risks

1. **`'RR3n2nC_NEW'` duplicate `'Cross'` key (lines 332-339):** Python silently uses the second
   definition. Port must omit the first `'Cross'` dict entirely.

2. **`if` vs `elif` structural split at line 311:** `'RR3n2nC_NEW'` opens a new `if` statement
   (not `elif`). The subsequent `'4n2nC_NEW'` through `'RR4n2nC_New'` are `elif` off that `if`.
   A refactor that converts all branches to a single if-elif chain would change behavior: if
   `magnetic_key` matched an earlier branch (e.g. `'3n2nC_NEW'` at line 277), the `if 'RR3n2nC_NEW'`
   at line 311 would still fire and overwrite `self.mag_data`. Per source, this is unreachable
   in practice (a key cannot match two different string values), but the structural split must
   be preserved exactly.

3. **`'RRF02-F02'` key in `FO2_DATA`:** Never matches either branch; `self.F02_data` is not set.
   Do not add a handler.

4. **`time_nPdL: None` placeholder** in `'Mag-F02'`, `'3n2nC'`, `'3n2nC_NEW'`, `'4n2nC_NEW'`,
   `'RR4n2nC'`: Must remain `None` — the comment says "harusnya xlabels[i]" but the production
   code never fills it. Port as `None`.

5. **`'4n2nC_C5'` hardcoded extremes:** `MSPdL=-inf`, `CBSPdL=-inf`, `2xCapPdH=inf`, `magbuy=1`,
   `MP=0`, `CapRoute=[]`. These are intentional sentinel values — port verbatim.

6. **`AddMaxcap1` inversion logic in `FO2_DATA`:** `False if 'AddMaxcap1' in j_data else True`.
   The presence of the key sets it False; absence sets it True. This is the opposite of what the
   key name implies. Port exactly.

7. **`Void_F01_Check` presence-gating:** `True if 'Void_F01_Check' in j_data else False`. Again,
   presence of the key, not its value, determines the output.

8. **Field insertion order:** Python dict literal order is preserved in CPython 3.7+. The output
   dicts are consumed by `Track(...)` which stores them as `.data`. Downstream consumers access
   keys by name so order is not load-bearing for correctness, but exact field order should be
   preserved to avoid any diff with reference.

9. **`FO3_STP_DATA` `'RR-hit'` has `nPdL` inside `PdLHit` conditioned on `C5_New` presence:**
   `'nPdL': pPdL if 'C5_New' in j_data['RR_PdL'] else None`. This is the only branch where
   `nPdL` is set in `PdLHit` using `pPdL` (not `point['l']`).

10. **`FO3_STP_DATA` `'mag_hit'` has `MdLHit` after `Cross`**, not before it — deviation from
    the other two branches' ordering.

---

## 9. External dependencies

| Import / call | Origin | Used by |
|---|---|---|
| `from ...types import *` | `modules/types.py` | `inf` literal in `'4n2nC_C5'`; `TrackEnum` constants in `MAGROUTE_ALIAS` |
| `import os` | stdlib | Unused in file body — dead import |

No calls to `base_indicator`, `cross`, `global_manager`, `C4Buy`, or any `__init__.py` function.
These builders are pure: input dicts in, output dict out.

---

## 10. Call-site summary (for port verification)

Active instantiations in `__init__.py` (non-commented):

| Class | Active call count | `_for` constant used |
|---|---|---|
| `MAGROUTE_DATA` | 43 | `TP_ON_NEXT_2ND_CROSS` (0x40) and `TP_ON_NEXT_NEXT_NEXT_NEXT_NEXT_2ND_CROSS` (0x54) |
| `FO2_DATA` | 12 | stored in `MAG_INSERT['magdata']`; consumed via `.get_dict()` at lines 2971/3026/3071/3284 |
| `FO3_HIT_DATA` | 3 | lines 366, 716, 772 |
| `FO3_STP_DATA` | 6 | lines 444, 727, 766, 777, 861 + 1 commented |

All `get_dict()` calls happen at tracker insertion sites (`tracker.insert(...)` /
`tracker.append(...)`) as the `data` argument to `Track(...)`.
