# Port-Spec: helpers_va_fpfa

## 1. Source File and Exact Line Ranges

File: `reference_main_crypto2/modules/cycles/__init__.py`

| Function | Lines |
|---|---|
| `VA2Check` | 143–148 |
| `FrA` | 149–165 |
| `Fpfa` | 167–173 |
| `ePQfpFAPink` | 235–241 |
| `SSRoute` | 242–265 |

Supporting module-level globals (defined once at parse time):

| Symbol | Line | Initial value |
|---|---|---|
| `AQglobal` | 79 | `{'PostAQ':{"Rangetime":None,"Num":0}, 'PreAQ':{"Rangetime":None,"Num":0}, 'cMC':None, 'cMR':None, 'route':None, 'VAnum':None, 'Xpip':0, 'VA2Check':True, 'FrA':0, 'SvA':{'VA':0,'Fpfa':0}, 'FpfaNum':0, 'pfaNum':0, 'FpFaValue':0, 'cCycle':None, 'Set25AQ':0, 'GTAtype':None, 'GTA':{'single':0,'set':0}}` |
| `MagrouteData` | 86 | `{'MC': 0, 'MR': 0}` |

---

## 2. Function Specifications

### 2.1 `VA2Check(data, AQnum)` — lines 143–148

**Signature:** `VA2Check(data: dict, AQnum: numeric) -> bool | None`

**Inputs:**
- `data` — a dict that MUST have keys `'VA2Check'` (bool) and `'route'` (str). In all call sites within SSRoute, `data` is the local `AQglobaltemp` dict being constructed.
- `AQnum` — the per-candle AQ scalar (float/int; positive = long side, negative = short side).

**Branch order (verbatim, strict priority):**

```
Branch 1: AQnum > 0  AND  data['VA2Check']  AND  data['route'] == 'blue'
    → return True

Branch 2: AQnum <= 0  AND  data['VA2Check']
    → return False

(implicit) No matching branch:
    → return None  (Python default; function falls off the end)
```

**Key detail:** When `AQnum > 0` but `route != 'blue'` OR `VA2Check` is False, neither branch fires — returns `None`. `None` is falsy, so the caller's `if VA2Check(...)` guard treats it the same as `False`.

**Reads from `data`:** `data['VA2Check']`, `data['route']`
**Writes to global state:** nothing — pure function.
**Output:** `True`, `False`, or `None` (implicit).

---

### 2.2 `FrA(data, AQnum, cMC, cMR)` — lines 149–165

**Signature:** `FrA(data: dict, AQnum: numeric, cMC: any, cMR: numeric) -> tuple[numeric, numeric]`

**Inputs:**
- `data` — AQglobal dict at the call site (read but not modified by the function itself).
- `AQnum` — per-candle AQ scalar.
- `cMC` — current MC identifier (passed as `o['data']['AQ']` at line 3714; note: at call site, the third argument is named `cMC` in the signature but is supplied with `o['data']['AQ']` not the MC id — faithful port must match the call signature exactly).
- `cMR` — current MR number (passed as `o['data']['MRnum']` at line 3714).

**Note on commented-out block (lines 152–158):** a prior version gated on `data['Xpip'] >= 5` and matched `cMR`/`cMC`. That block is COMMENTED OUT. Only the live code at 159–164 is active.

**Live logic (branch order verbatim):**

```
FrANum = 0
NFrANum = 0

Branch 1: AQnum >= 5
    FrANum = AQnum

Branch 2: AQnum < 5       (else-if; mutually exclusive with branch 1)
    NFrANum = AQnum

return FrANum, NFrANum
```

**Boundary:** `AQnum == 5` falls into Branch 1 (>= 5), NOT Branch 2. AQnum < 5 (including negative and zero) goes to Branch 2.

**Reads from `data`:** nothing — `data` is accepted as a parameter but NOT USED inside the function body (the commented block would have used `data['cMR']`, `data['cMC']`, `data['Xpip']`; those are inert).
**Writes to global state:** nothing — pure function.
**Output:** `(FrANum, NFrANum)` where exactly one is non-zero (equal to `AQnum`) and the other is 0, EXCEPT when `AQnum == 0` both are 0 (Branch 2 fires, `NFrANum = 0`).

**Call site (only one live call):** line 3714

```python
FrANum, FrA2fpFanum = FrA(AQglobal, AQnum, o['data']['AQ'], o['data']['MRnum'])
AQglobal['FrA'] = AQglobal['FrA'] + FrANum
```

The accumulator `AQglobal['FrA']` is incremented by `FrANum` only (the `FrA2fpFanum` return is logged/unused in the active path). This call is inside an `elif AQglobal['VAnum'] in (0,1,2) and AQglobal['cCycle'] in ("VA",'Xpip'):` branch (line 3708).

---

### 2.3 `Fpfa(AQnum, data, cMC)` — lines 167–173

**Signature:** `Fpfa(AQnum: numeric, data: dict, cMC: any) -> None`

**Inputs:**
- `AQnum` — per-candle AQ scalar.
- `data` — dict that must have keys `'FpfaNum'` and `'cMC'`. In context, this would be `AQglobal`.
- `cMC` — the current MC id to compare against.

**Logic:**

```
if data['FpfaNum'] != 0  AND  data['cMC'] != cMC:
    if AQnum > 5:
        AQglobal['FpfaNum'] = AQnum   # writes global directly
        AQglobal['cCycle']  = "Fpfa"  # string literal: "Fpfa" — capital F, lowercase pfa
```

**No else / no return value.** All other combinations are no-ops.

**CRITICAL — no live call sites found.** `grep` for `Fpfa(` returns only the `def` line (167). The function is defined but never invoked in the active code path. It is dead code as of this version of the monolith. Do NOT fabricate a call site; the function exists but is not called during the AQ pass loop.

**Reads from `data`:** `data['FpfaNum']`, `data['cMC']`
**Writes to `AQglobal` (global, not `data`):** `AQglobal['FpfaNum']`, `AQglobal['cCycle']`

---

### 2.4 `ePQfpFAPink(TpPdLNum)` — lines 235–241

**Signature:** `ePQfpFAPink(TpPdLNum: str) -> None`
(Note: function name has a trailing space before the `(` in the source: `def ePQfpFAPink (TpPdLNum):` — preserve name exactly without space.)

**Inputs:**
- `TpPdLNum` — a string (not int). The comparison uses `in ('2','3')`, so values must be string `'2'` or `'3'` to trigger.

**Logic:**

```
global AQglobal

if AQglobal['cMC'] != MagrouteData['MC']  AND  TpPdLNum in ('2', '3'):
    AQglobal['cMC'] = MagrouteData['MC']
    AQglobal['cMR'] = MagrouteData['MR']
```

**No else / no return value.**

**Reads:**
- `AQglobal['cMC']` (comparison)
- `MagrouteData['MC']` (module-level global, updated at lines 2207–2208 when `MC += 1`)
- `MagrouteData['MR']`
- `TpPdLNum` (parameter)

**Writes to `AQglobal`:** `AQglobal['cMC']`, `AQglobal['cMR']` — overwrites them with current `MagrouteData` values.

**CRITICAL — no live call sites found.** `grep` for `ePQfpFAPink` returns only the `def` line (235). Like `Fpfa`, this function is defined but never invoked in the active AQ pass loop. It is dead code. The GTAtype/pink route-classification that the name implies is instead handled directly in `SSRoute` (branch that sets `route='pink'`) and inline AQ-pass logic.

**Effect if called:** synchronises `AQglobal['cMC']`/`cMR'` to `MagrouteData` when TpPdLNum signals a TpPdL transition (values `'2'` or `'3'`).

---

### 2.5 `SSRoute(i, dataAQ, cMC, cMR)` — lines 242–265

**Signature:** `SSRoute(i: int, dataAQ: numeric, cMC: any, cMR: numeric) -> None`

**Inputs:**
- `i` — candle index into module-level `xlabels` list (not used inside the function body directly, only appears in commented-out log lines).
- `dataAQ` — the AQ scalar for this candle (same as `AQnum` at all three call sites: lines 3592, 3610, 3635).
- `cMC` — the MC identifier from the current order: `o['data']['id_mag']`.
- `cMR` — the MR number from the current order: `o['data']['MRnum']`.

**Reads from module-level globals:**
- `AQglobal` — all fields, but especially `PreAQ['Num']`, `PostAQ['Num']`, `FrA`, `SvA`, `FpfaNum`, `pfaNum`, `FpFaValue`, `cCycle`, `Set25AQ`, `GTAtype`, `GTA`.
- `MagrouteData['MC']`, `MagrouteData['MR']` — used in the VA2Check post-update guard.

**Writes to `AQglobal` (via `AQglobal = AQglobaltemp.copy()`):** all fields when the commit condition is met.

**Step-by-step logic (verbatim branch order):**

```
global AQglobal

# --- STEP 1: Build AQglobaltemp via 4-branch route/VAnum assignment ---

Branch A: PreAQ['Num'] > 0  AND  PostAQ['Num'] > 0
    route='blue', VAnum=1, Xpip=dataAQ, VA2Check=True, cCycle=AQglobal['cCycle']

Branch B: PreAQ['Num'] <= 0  AND  PostAQ['Num'] > 0
    route='pink', VAnum=1, Xpip=dataAQ, VA2Check=True, cCycle=AQglobal['cCycle']

Branch C: PreAQ['Num'] > 0  AND  PostAQ['Num'] <= 0
    route='blue', VAnum=0, Xpip=0,     VA2Check=True, cCycle='VA'

Branch D: PreAQ['Num'] <= 0  AND  PostAQ['Num'] <= 0
    route='pink', VAnum=0, Xpip=0,     VA2Check=True, cCycle='VA'
```

In all four branches the carry-through fields copied verbatim from `AQglobal` are:
`PostAQ`, `PreAQ`, `FrA`, `SvA`, `FpfaNum`, `pfaNum`, `FpFaValue`, `Set25AQ`, `GTAtype`, `GTA`.
The overridden fields are: `cMC=cMC`, `cMR=cMR`, `route=<as above>`, `VAnum=<as above>`, `Xpip=<as above>`, `VA2Check=True` (always set to True in the dict literal), `cCycle=<as above>`.

```
# --- STEP 2: VA2Check upgrade gate (line 259, single expression) ---

AQglobaltemp.update(
    {'VA2Check': False, 'VAnum': 2, 'Xpip': dataAQ}
    if VA2Check(AQglobaltemp, dataAQ)
       AND AQglobaltemp['cMC'] == MagrouteData['MC']
       AND AQglobaltemp['cMR'] == MagrouteData['MR']
    else
    {'VA2Check': False, 'VAnum': AQglobaltemp['VAnum'], 'Xpip': AQglobaltemp['Xpip']}
)
```

Regardless of which branch fires, `VA2Check` is set to `False` by the update. VAnum is upgraded to 2 and Xpip set to `dataAQ` only when all three conditions hold: `VA2Check(AQglobaltemp, dataAQ)` returns truthy (see 2.1), and both cMC/cMR match `MagrouteData`. Otherwise VAnum and Xpip retain their just-computed values.

```
# --- STEP 3: Commit gate — when to write AQglobaltemp back to AQglobal ---

Condition A (line 260–261): AQglobal['route'] == None
    → AQglobal = AQglobaltemp.copy()   (first call; route was None at init)

Condition B (line 263–264): AQglobal['route'] != AQglobaltemp['route']
                             AND AQglobal['VAnum'] != AQglobaltemp['VAnum']
    → AQglobal = AQglobal temp.copy()  (route and VAnum BOTH changed)

No else: if neither condition fires, AQglobal is NOT updated.
```

**Truth table for commit gate:**

| AQglobal['route'] | AQglobal['route'] vs temp | AQglobal['VAnum'] vs temp | Commits? |
|---|---|---|---|
| `None` | any | any | YES (Condition A) |
| non-None | same | same | NO |
| non-None | same | different | NO |
| non-None | different | same | NO |
| non-None | different | different | YES (Condition B) |

**Call sites:**

| Line | Context | Args |
|---|---|---|
| 3592 | First-ever encounter (Rangetime was None) | `(i, AQnum, o['data']['id_mag'], o['data']['MRnum'])` |
| 3610 | After `ResetAQGlobalPost` in pre-window | `(i, AQnum, o['data']['id_mag'], o['data']['MRnum'])` |
| 3635 | Fallthrough/else catch-all | `(i, AQnum, o['data']['id_mag'], o['data']['MRnum'])` |

All three call sites pass identical argument forms. The difference is the state of `AQglobal` at time of call (fresh / post-ResetPost / accumulated).

---

## 3. AQglobal Keys Touched (summary)

| Key | VA2Check | FrA | Fpfa | ePQfpFAPink | SSRoute |
|---|---|---|---|---|---|
| `cMC` | read | — | write | read+write | write (via temp) |
| `cMR` | — | — | — | write | write (via temp) |
| `route` | read | — | — | — | write (via temp) |
| `VA2Check` | read | — | — | — | write (always False after update) |
| `VAnum` | — | — | — | — | write (via temp; maybe upgrade to 2) |
| `Xpip` | — | — | — | — | write (via temp) |
| `FrA` | — | — | — | — | carry-through (read+write via temp) |
| `SvA` | — | — | — | — | carry-through |
| `FpfaNum` | — | — | write | — | carry-through |
| `pfaNum` | — | — | — | — | carry-through |
| `FpFaValue` | — | — | — | — | carry-through |
| `cCycle` | — | — | write | — | write (via temp, branches C/D set 'VA') |
| `Set25AQ` | — | — | — | — | carry-through |
| `GTAtype` | — | — | — | — | carry-through |
| `GTA` | — | — | — | — | carry-through |
| `PreAQ` | — | — | — | — | carry-through |
| `PostAQ` | — | — | — | — | carry-through |

**Other module-level state read:**
- `MagrouteData['MC']`, `MagrouteData['MR']` — read by `ePQfpFAPink` and `SSRoute` (VA2Check upgrade guard). Updated elsewhere (lines 2207–2208) by MC increment events.

---

## 4. Faithful-Port Risks

1. **`Fpfa` and `ePQfpFAPink` are dead code.** Neither has a live call site. Do NOT invent a call site or call them during the port. If a caller is discovered in a future read pass, file a finding before wiring them in.

2. **`FrA` parameter mismatch.** The function signature is `FrA(data, AQnum, cMC, cMR)` but at the only call site (line 3714) the third argument is `o['data']['AQ']` (an AQ scalar field from the order dict), NOT the MC id. The fourth argument is `o['data']['MRnum']`. Inside the function body, neither `cMC` nor `cMR` is used (commented-out dead code); they are accepted but ignored. The port must replicate the argument list exactly even though the args are unused.

3. **SSRoute commit gate is restrictive.** Two conditions must BOTH be true for a route-flip to commit (lines 263–264). A route change alone OR a VAnum change alone does NOT commit. Missing this AND condition will cause stale AQglobal route/VAnum on partial changes.

4. **SSRoute always sets `VA2Check = False` after the update (line 259).** Even if the VA2 upgrade fires (VAnum→2), `VA2Check` is immediately set to `False`. The `True` appearing in the four branch dict literals is overwritten unconditionally by the `.update()` call.

5. **MagrouteData is a mutable module-level singleton.** In a cold-start port it must be initialised as `{'MC': 0, 'MR': 0}` at module load (line 86) and mutated only at the MC-increment site (lines 2207–2208). Any state-carryover from a prior run will corrupt the VA2Check upgrade gate inside SSRoute.

6. **`ePQfpFAPink` compares TpPdLNum as strings `'2'` and `'3'`.** If the port supplies integers the condition will never fire. Maintain string dtype throughout.

7. **`SSRoute` line 259 is a single chained dict-update expression.** The `AQglobaltemp.update(...)` call mutates `AQglobaltemp` in-place BEFORE the commit gate at lines 260–264 reads it. Order matters: build temp, update, THEN check commit.

8. **Boundary on `VA2Check` branch 1 / branch 2.** `AQnum > 0` is strict (not `>= 0`); `AQnum <= 0` includes zero in branch 2. Zero AQnum → `VA2Check` returns `False`.

---

## 5. External Dependencies

| Symbol | Type | Role |
|---|---|---|
| `AQglobal` | module-level `dict` | Mutable accumulator; read and replaced by SSRoute |
| `MagrouteData` | module-level `dict` | MC/MR cursor; read by `ePQfpFAPink` and `SSRoute` |
| `xlabels` | module-level `list` | Candle timestamp array; index `i` is passed to SSRoute but only used in commented logging inside it |
| `VA2Check` | function (143–148) | Called inside `SSRoute` line 259 |
| `ResetAQGlobalPre` / `ResetAQGlobalPost` | functions (227–233) | Called by the AQ-pass loop BEFORE some SSRoute calls; not called by SSRoute itself |
