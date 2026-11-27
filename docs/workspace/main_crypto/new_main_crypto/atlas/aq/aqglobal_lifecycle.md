# AQglobal Lifecycle — Port Spec

**Region:** `aqglobal_lifecycle`
**Source file:** `reference_main_crypto2/modules/cycles/__init__.py`
**Line ranges covered:**
- Module-level init: line 79
- Helper functions: 149-165 (`FrA`), 167-171 (`Fpfa`), 174-185 (`SingleStory`), 188-225 (`PrePostRange`), 227-229 (`ResetAQGlobalPre`), 231-233 (`ResetAQGlobalPost`), 235-239 (`ePQfpFAPink`), 242-265 (`SSRoute`)
- AQ pass: 3468-4106
- External state init: 80-88 (`MagRouteGlobal`, `XXAQPpre`, `XXAQPpost`, `XXAQP`, `SSData`, `MagrouteData`, `FrA` module-level int, `SvA` module-level int)

---

## 1. AQglobal State Model — Keys, Initial Values, Semantics

AQglobal is a single module-level `dict` (not a class). It is declared at line 79 and is the ONLY cross-candle AQ state object. All keys survive from candle to candle (persistent) unless explicitly reset.

### 1.1 Initial Value (line 79)

```python
AQglobal = {
    'PostAQ':   {"Rangetime": None, "Num": 0},
    'PreAQ':    {"Rangetime": None, "Num": 0},
    'cMC':      None,
    'cMR':      None,
    'route':    None,
    'VAnum':    None,
    'Xpip':     0,
    'VA2Check': True,
    'FrA':      0,
    'SvA':      {'VA': 0, 'Fpfa': 0},
    'FpfaNum':  0,
    'pfaNum':   0,
    'FpFaValue':0,
    'cCycle':   None,
    'Set25AQ':  0,
    'GTAtype':  None,
    'GTA':      {'single': 0, 'set': 0},
}
```

### 1.2 Key Semantics

| Key | Type | Semantics |
|-----|------|-----------|
| `PreAQ` | dict `{Rangetime, Num}` | Pre-AQ time window and cumulative count of candles with AQnum > 0 that fell in the Pre window. `Rangetime` is a 2-element list `[datetime_start, datetime_end]` or `None`. |
| `PostAQ` | dict `{Rangetime, Num}` | Same for Post-AQ window. |
| `cMC` | str or None | Current MC id being tracked (`o['data']['id_mag']`). `None` at cold start. |
| `cMR` | int or None | Current MR number within that MC. `None` at cold start. |
| `route` | `'blue'` or `'pink'` or None | Route determined by SSRoute. None at cold start. |
| `VAnum` | 0, 1, 2 or None | VA stage: 0=pre-VA, 1=VA1, 2=VA2. None at cold start. |
| `Xpip` | numeric | First positive AQnum captured when Xpip is initialized. 0 at cold start. |
| `VA2Check` | bool | True while VA2 promotion check is pending. |
| `FrA` | numeric | Cumulative FrA accumulator (added in VA/Xpip phase). |
| `SvA` | dict `{VA: int, Fpfa: int}` | Sub-VA accumulators. `VA` was used in older code (commented out), `Fpfa` is actively accumulated in Fpfa/pfa branches. |
| `FpfaNum` | numeric | Accumulated AQnum in Fpfa state. 0 at cold start and after certain resets. |
| `pfaNum` | numeric | Accumulated AQnum in pfa state. |
| `FpFaValue` | int | Counter (incremented when pfa completes — see commented code, appears deactivated). |
| `cCycle` | str or None | Current AQ cycle label. Values observed: `None`, `"VA"`, `"Xpip"`, `"Fpfa"`, `"pfa"`, `"pfa-"`, `"GVA"`. |
| `Set25AQ` | numeric | Cumulative sum of positive AQnum values, used to detect hit-25 limit. |
| `GTAtype` | str or None | GTA classification label. Possible values documented in section 3. |
| `GTA` | dict `{single: int, set: int}` | Accumulated GTA values. |

---

## 2. Companion Module-Level State (Related to AQ)

These are module-level globals declared alongside AQglobal (lines 80-88) and declared in the `global` statement of `process()` (line 1970-1971).

### 2.1 MagrouteData (line 86)

```python
MagrouteData = {'MC': 0, 'MR': 0}
```

- **MC**: integer counter, incremented at `MagrouteData['MC'] += 1` (lines 2207, 4565) when a new Cap Buy or C5 MagRoute is triggered.
- **MR**: reset to 0 alongside MC increment (line 2208). Not otherwise written in the AQ pass.
- Read by `ePQfpFAPink` (line 237) to compare against `AQglobal['cMC']`.
- Read by `SSRoute` (line 259) for the VA2Check promotion gate.
- **NOT written inside the AQ pass (3468-4106).** Only read.

### 2.2 XXAQPpre / XXAQPpost / XXAQP (lines 81-83)

```python
XXAQPpre = 0
XXAQPpost = 0
XXAQP = {'Pre': [], 'Post': []}
```

- Declared as module-level state.
- Listed in the `global` statement of `process()` (line 1970).
- **No write sites found in the active code of the AQ pass (3468-4106).** The `SingleStory` function defined at lines 174-185 is the conceptual predecessor (commented-out version at lines 92-106 shows how they were populated). The active `SingleStory` returns `(AQprenum, AQpostnum)` and the result is summed into `AQglobal['PreAQ']['Num']` and `AQglobal['PostAQ']['Num']` — XXAQPpre/XXAQPpost themselves are not updated.
- **Port risk:** these three variables are declared and listed in `global` but appear to be vestigial. Do not rely on their values being non-zero.

### 2.3 SSData (line 85)

```python
SSData = None
```

- Module-level, declared in `global`. In the commented-out code above line 92, it was `SSData = SingleStory(...)`. In the current active code, `SSData` is never assigned inside the AQ pass. It remains `None` throughout.
- **Port risk:** vestigial, do not assign.

### 2.4 FrA (module-level, line 87) and SvA (module-level, line 88)

```python
FrA = 0   # integer
SvA = 0   # integer
```

These are module-level INTEGERS (not dicts). They share names with the function `FrA(data, AQnum, cMC, cMR)` defined at line 149 and the dict `AQglobal['SvA']`. They are declared in `global` of `process()` but **are not written or read in the active AQ pass (3468-4106)**. The active FrA computation uses `AQglobal['FrA']` (the dict key). These module-level integers appear vestigial.

---

## 3. AQglobal Lifecycle Across a Candle (AQ Pass: Lines 3468-4106)

### 3.1 Entry Point: Filtering TPAction (line 3468)

```python
TPAction = [item for item in TPAction if item['orders'] is not None]
```

This is the first line of the AQ pass. TPAction is filtered to remove None-orders entries BEFORE the `orders_copy` loop.

### 3.2 Per-Order Loop (lines 3469-4106)

For each `o` in `orders_copy`:

**Step A — Guard condition (line 3520):**
```python
if o_route in tp_dict and CROSS != False and tp_dict[o_route]['id_mag'] == o['data']['id_mag']:
```
Only if this passes does any AQglobal mutation occur for this order.

**Step B — AQnum computation (lines 3522-3567):**
- `AQ = misc.C4Buy.AQfn_btc/eth(...)` — may return `inf`, `-inf`, `nan`, or numeric.
- `profitdata` fallback formula: `((point['c']-o['c'])*scale)-3` where scale=0.1 for btcusd else 1.
- `profitdata` is negated for SA/SA-EA; set to 0 for FSA-EA/FSA.
- `AQnum = profitdata if AQ is inf/nan/None else AQ` (line 3567).

**Step C — PrePostRange (line 3579):**
```python
PreAQRangetimeTmp, PostAQRangetimeTmp = PrePostRange(i)
```
Called unconditionally inside the guard. Computes time window bounds for the current candle's day.

**Step D — SingleStory accumulation (line 3586):**
```python
AQglobal['PreAQ']['Num'], AQglobal['PostAQ']['Num'] = [sum(x) for x in zip(
    (AQglobal['PreAQ']['Num'], AQglobal['PostAQ']['Num']),
    SingleStory(xlabels[i],
                PreAQRangetimeTmp if AQglobal['PreAQ']['Rangetime'] is None else AQglobal['PreAQ']['Rangetime'],
                PostAQRangetimeTmp if AQglobal['PostAQ']['Rangetime'] is None else AQglobal['PostAQ']['Rangetime'],
                AQnum)
)]
```
ALWAYS runs (before the FSA-ID check). Uses existing Rangetime if set, else falls back to the tmp values. `SingleStory` returns `(AQprenum, AQpostnum)` where each is 0 or 1 depending on whether the timestamp falls in the window AND AQnum > 0.

**Step E — FSA-ID guard (line 3588):**
```python
if 'FSA-ID' not in o_route:
```
All AQglobal state machine logic (steps F–M) is SKIPPED for FSA-ID orders. FSA-ID orders only trigger `close()` at line 4096 with hardcoded `AQGTAtype='FS-GVA'` and `GTA={'single':0,'set':0}`.

**Step F — Route/Rangetime initialization and reset dispatching (lines 3589-3634):**

Four mutually exclusive cases, in priority order:

1. **Case 0A — First-time init (line 3589):** `AQglobal['PreAQ']['Rangetime'] is None AND PostAQ['Rangetime'] is None`
   - Sets both Rangetimes from tmp.
   - Calls `SSRoute(i, AQnum, o['data']['id_mag'], o['data']['MRnum'])` — assigns route/VAnum/Xpip to AQglobal.
   - Sets `AQglobal['cCycle']` = 'VA' if VAnum in (1,2) and Xpip >= 5, else 'Fpfa'.
   - Sets `AQglobal['GTAtype']` = "GVA-ResetPre" if timestamp in PreAQ range, else `f"Xpip-{route}"` if VAnum in (1,2), else "TBD".

2. **Case A2 — Full reset (lines 3598-3605):** `PreAQ['Rangetime'] != PreAQRangetimeTmp AND PostAQ['Rangetime'] != PostAQRangetimeTmp AND o['data']['id_mag'] != AQglobal['cMC']`
   - `AQglobal = ResetAQGlobalPre(...)` — full reset, cMC/cMR/route/etc zeroed.
   - Re-sets both Rangetimes.
   - `AQglobal['GTAtype'] = "GVA-ResetPost"`, `AQglobal['cCycle'] = "GVA"`.

3. **Case A3 — PreAQ-range reset (lines 3607-3612):** timestamp in PreAQ Rangetime window.
   - `AQglobal = ResetAQGlobalPost(...)` — soft reset (keeps PostAQ/PreAQ from current global).
   - Calls `SSRoute(...)` again.
   - `AQglobal['cCycle'] = "VA"`, `AQglobal['GTAtype'] = "GVA-ResetPre"`.

4. **Case A4 — PostAQ GVA-PostAQ (lines 3614-3628):** timestamp in PostAQ range, same cMC, GTAtype in ("GVA-ResetPre","GVA-PostAQ"), AQnum < 0:
   - If MRnum < 6: `AQglobal['GTAtype'] = "GVA-PostAQ"`.
   - If MRnum == 6: `AQglobal['cCycle'] = "Fpfa"`, updates Rangetimes, `GTAtype = f"cMCE-MR1-{route}"`.

5. **Case else — Main state machine (line 3635):** calls `SSRoute(...)`, then dispatches to sub-branches below.

### 3.3 SSRoute Function (lines 242-265) — Route/VAnum Assignment

`SSRoute(i, dataAQ, cMC, cMR)` is called only in cases 0A, A3, and else.

Assigns `AQglobal` based on `PreAQ.Num` and `PostAQ.Num` (already updated by SingleStory above):

| Condition | route | VAnum | Xpip |
|-----------|-------|-------|------|
| Pre > 0 AND Post > 0 | 'blue' | 1 | dataAQ |
| Pre <= 0 AND Post > 0 | 'pink' | 1 | dataAQ |
| Pre > 0 AND Post <= 0 | 'blue' | 0 | 0 |
| Pre <= 0 AND Post <= 0 | 'pink' | 0 | 0 |

VA2Check update (line 259): if `VA2Check(AQglobaltemp, dataAQ)` (AQnum > 0, VA2Check true, route='blue') AND `cMC == MagrouteData['MC']` AND `cMR == MagrouteData['MR']`, then promote to `VAnum=2, VA2Check=False, Xpip=dataAQ`.

Commit to `AQglobal` only if:
- `AQglobal['route'] is None` (first call), OR
- `AQglobal['route'] != AQglobaltemp['route'] AND AQglobal['VAnum'] != AQglobaltemp['VAnum']` (route+VAnum both changed).

If neither condition holds, `AQglobal` is NOT updated by SSRoute. The temp dict is discarded.

### 3.4 Main State Machine Branches (else block, lines 3637-4010)

All within the `if 'FSA-ID' not in o_route` and else-of-range block.

**Branch 1 — Xpip initialization (lines 3637-3694):**
Condition: `AQglobal['Xpip'] == 0 AND AQnum > 0 AND route in ('pink','blue') AND cCycle not in ('Fpfa','pfa')`
- Sub-branch: If cMR != MRnum AND cMC != id_mag AND GTAtype in ('GVA-ResetPre','GVA-PostAQ') AND MRnum in (4,5,6):
  - `GTAtype = f"sva_CME-{route}"`, `cCycle = "Fpfa"`.
- Else (normal Xpip init):
  - `Xpip = AQnum`, `cCycle = "Xpip"`, `VAnum = 1`, `VA2Check = True if route=='blue' else False`, `cMC = id_mag`, `cMR = MRnum`, `GTAtype = f"xpip-{route}"`.

Four more date-comparison branches (3653-3694): when `Xpip==0 AND cMC != id_mag AND date > PostAQ end date`, sets `cCycle="Fpfa"`, updates Rangetimes, `GTAtype=f"cMCE-MR1-{route}"`. Also handles Fpfa/pfa/sva variants with FpfaNum/pfaNum resets.

**Branch 2 — VA/Xpip accumulation (line 3708):**
Condition: `VAnum in (0,1,2) AND cCycle in ("VA","Xpip")`
- Calls `FrA(AQglobal, AQnum, o['data']['AQ'], o['data']['MRnum'])` — returns `(FrANum, FrA2fpFanum)` where FrANum=AQnum if AQnum>=5 else 0.
- `AQglobal['FrA'] += FrANum` (line 3715).
- Then dispatches GTAtype based on cMR/cMC/FrA comparisons (lines 3734-3774):
  - Same MC, different MR, not (MRnum-4): VAnum++ for blue if AQnum>0 and VAnum<2; GTAtype='frA-{route}' or 'sva_CME-{route}'.
  - Same MC and MR, FrA!=0: `GTAtype = f"frA-{route}"`.
  - Different MC and MR, GTAtype='GVA-ResetPre', AQnum<=0: `GTAtype = f"GVA-ResetPre-{route}"`.
  - Different MC and MR, GTAtype='GVA-ResetPre', AQnum>0: `GTAtype = f"cMCE-{route}"`, `cCycle = "Fpfa"`.
  - MR+4 match: FrA!=0 → `GTAtype=f"frA-{route}"`, else `GTAtype=f"sva_CME-{route}"`.
  - Same MC and MR: FrA!=0 → `GTAtype=f"frA-{route}"`, else `GTAtype=f"sva_CME-{route}"`.

**Branch 3 — cCycle transition block (lines 3792-3817):**
Always runs after Branch 2 (not elif). These four conditions further mutate `cCycle`:
- `cMC != id_mag AND cCycle == "Xpip"` → `cCycle = "Fpfa"`.
- `cCycle == "Fpfa" AND cMC != id_mag AND Xpip == GTA['single']` → `cCycle = "Fpfa"` if FpfaNum==0 else `"pfa"`.
- `cMC != id_mag AND cCycle == "Fpfa"` → `cCycle = "pfa"`.
- `cMR != MRnum AND GTAtype == 'GVA-PostAQ'` → `cCycle = "Fpfa"`.

**Branch 4 — EPQ FpFa logic (lines 3824-3889):**
Top guard: `if AQglobal['Set25AQ'] >= 25: GTAtype = 'GVAHit25Set-'`
Else-if chain for `(route=='pink' OR (route=='blue' AND VAnum==2)) AND FpfaNum==0 AND cCycle=="Fpfa"`:
Numerous sub-branches based on TpPdLNum (from `global_manager_core.get_MagRouteGlobal()['TpPdLNum']`), cMC match, and MRnum:
- Keys written: `SvA['Fpfa']` (+=AQnum), `GTAtype`, `cMC`, `cMR`, `cCycle`, `FpfaNum`, `pfaNum`.
- Detailed per-branch table in section 5 below.

**Branch 5 — pink FpfaNum != 0 (lines 3891-3913):**
Condition: `route=='pink' AND FpfaNum!=0 AND cCycle=="Fpfa"`.
Writes: `FpfaNum` (+=AQnum or unchanged), `SvA['Fpfa']` (+=AQnum), `GTAtype`, `cCycle`, `cMC`, `cMR`.

**Branch 6 — blue cMCE-MR1 (lines 3916-3920):**
Condition: `route=='blue' AND GTAtype=='cMCE-MR1-blue' AND MRnum in (0,4) AND TpPdLNum != 'C5'`.
Writes: `cMC`, `cMR`, `GTAtype = f"sva-cMCE-MR1-{route}"`.

**Branch 7 — blue FpfaNum>=5 different MR (lines 3921-3923):**
Condition: `route=='blue' AND FpfaNum>=5 AND cMR!=MRnum`.
Writes: `SvA['Fpfa']` (+=AQnum), `GTAtype = f"sva-Fpfa-{route}"`.

**Branch 8 — blue VAnum in (1,0), cCycle=="Fpfa" (lines 3924-3955):**
Multiple sub-branches based on cMC==id_mag, FpfaNum, AQnum, TpPdLNum.
Writes: `cMC`, `cCycle`, `SvA['Fpfa']`, `GTAtype`, `FpfaNum`, `cMR`.

**Branch 9 — pfa cycle (lines 3967-3998):**
Condition: `cCycle == "pfa"`.
Sub-branches on FpfaNum==0, AQnum, MRnum, pfaNum.
Writes: `GTAtype`, `SvA['Fpfa']`, `cMC`, `cMR`, `pfaNum`, and nominally `cCycle` (but note: lines 3981 and 3995 use `==` not `=`, which is a bug — they do NOT actually write cCycle).

### 3.5 Set25AQ Accumulation (lines 4011-4018)

After all branch logic:
```python
if AQglobal["cCycle"] == "VA" and AQglobal['GTAtype'] == "GVA-ResetPre":
    AQglobal['Set25AQ'] += 0
elif AQglobal["cCycle"] != "GVA":
    AQglobal['Set25AQ'] += (AQnum if AQnum > 0 else 0)
else:
    AQglobal['Set25AQ'] += 0
```

### 3.6 GTA Accumulation (lines 4022-4029)

```python
if AQglobal['GTAtype'] in ("FrA","GFpfa","Fpfa","Gpfa","pfa","Xpip-FrA", f"Xpip-{AQglobal['route']}", "VoidFpfa"):
    AQglobal['GTA']['set'] += AQnum
    AQglobal['GTA']['single'] += AQnum
else:
    AQglobal['GTA']['set'] += 0
    AQglobal['GTA']['single'] += 0
```

### 3.7 close() Call and LatestData Updates (lines 4038-4064)

`AQglobal` state is READ (not written) here:
- `Set25AQ`, `GTAtype`, `GTA` are passed as arguments to `close()`.
- If `LatestData[-1]['time'] == xlabels[i]` (same-candle tracker row exists):
  - `LatestData[-1]['AQnum'] = AQnum`
  - `LatestData[-1]['AQGTAtype'] = AQglobal['GTAtype']`
  - `LatestData[-1]['ExitType']` = computed from AQ key and MRnum.

### 3.8 Post-Order Cleanup (lines 4099-4106)

```python
del tp_dict[o_route]
TPAction = [item for item in TPAction if item["orders"] != o['route']]
DataDetailTable(None, history, orders, CROSS, i, point, "AQlogic")
```

`DataDetailTable("AQlogic")` is called once per order that passes the guard (line 3520). This is the emission that seeds `Transferdata_tablereal`. AQglobal is NOT modified after this point in the order loop.

---

## 4. Reset Functions — Exact Behavior

### 4.1 ResetAQGlobalPre (lines 227-229)

Full reset. `CurrentTime` and `MR` params are passed but UNUSED inside the function. Returns a fresh dict with:
- `PostAQ/PreAQ`: `{Rangetime: None, Num: 0}`
- All numeric fields to 0 or zero-state.
- `cMC: None, cMR: None, route: None, VAnum: None, cCycle: None, GTAtype: None`

Called when: Case A2 (line 3601). Caller immediately overwrites `PreAQ['Rangetime']`, `PostAQ['Rangetime']`, `GTAtype`, `cCycle`.

### 4.2 ResetAQGlobalPost (lines 231-233)

Soft reset. Preserves `PostAQ` and `PreAQ` from the CURRENT AQglobal. Everything else reset to 0/None.

```python
AQglobalReset = {
    'PostAQ': AQglobal['PostAQ'],   # preserved
    'PreAQ':  AQglobal['PreAQ'],    # preserved
    'cMC': None, 'cMR': None, 'route': None, 'VAnum': None,
    'Xpip': 0, 'VA2Check': True, 'FrA': 0,
    'SvA': {'VA':0,'Fpfa':0}, 'FpfaNum': 0, 'pfaNum': 0,
    'FpFaValue': 0, 'cCycle': None, 'Set25AQ': 0,
    'GTAtype': None, 'GTA': {'single':0,'set':0}
}
```

Called when: Case A3 (line 3609). Caller then calls SSRoute and sets cCycle/GTAtype.

### 4.3 ePQfpFAPink (lines 235-239)

Not a reset but a conditional MC sync:
```python
if AQglobal['cMC'] != MagrouteData['MC'] and TpPdLNum in ('2','3'):
    AQglobal['cMC'] = MagrouteData['MC']
    AQglobal['cMR'] = MagrouteData['MR']
```
This function is defined but its call site is NOT found inside the AQ pass (3468-4106). It may be called elsewhere or may be vestigial. Port conservatively: declare it but verify call sites.

---

## 5. GTAtype Value Catalog

All string literals observed as values for `AQglobal['GTAtype']` in the active code:

| Value (exact string) | Where set | Notes |
|---------------------|-----------|-------|
| `None` | initial / reset | Cold start |
| `"TBD"` | 3595 | Fallback in first-init when VAnum not in (1,2) |
| `"GVA-ResetPre"` | 3595, 3612 | Set after PreAQ range init or A3 reset |
| `"GVA-ResetPost"` | 3604 | Set after full A2 reset |
| `"GVA-PostAQ"` | 3618 | In PostAQ window, same MC, AQnum<0, MRnum<6 |
| `f"cMCE-MR1-{route}"` | 3627, 3662, 3671, 3683, 3694 | Various date/MC change detections |
| `f"xpip-{route}"` | 3652 | Xpip initialization (note: lowercase 'x') |
| `f"Xpip-{route}"` | 3595 | First-init GTAtype (uppercase 'X') |
| `f"sva_CME-{route}"` | 3641, 3748, 3767, 3774 | VA/Xpip branch, cMC mismatch |
| `f"frA-{route}"` | 3745, 3751, 3764, 3771 | FrA active |
| `f"GVA-ResetPre-{route}"` | 3755 | Different MC/MR, GTAtype was GVA-ResetPre, AQnum<=0 |
| `f"cMCE-{route}"` | 3759 | Different MC/MR, GVA-ResetPre, AQnum>0 |
| `"GVAHit25Set-"` | 3825, 3960 | Set25AQ >= 25 (trailing dash is literal) |
| `f"sva-FpfaMR1-{route}"` | 3846, 3851 | Fpfa branch, MRnum 0 or new MC |
| `f"sva-of-Fpfa-{route}"` | 3854 | FpfaNum>=5, different MR |
| `"fpfa-"` | 3859, 3874, 3895 | FpfaNum set (trailing dash literal) |
| `"fpfa-lt5"` | 3862, 3880, 3900 | AQnum < 5 in Fpfa branch |
| `f"sva-Fpfa"` | 3905 | pink, FpfaNum!=0, different MR (no route suffix) |
| `f"sva-cMCE-MR1-{route}"` | 3920 | blue cMCE-MR1 branch |
| `f"sva-Fpfa-{route}"` | 3923 | blue FpfaNum>=5 different MR |
| `"cMCE-fpfa-blue(C5)"` | 3940 | blue, C5 context |
| `"fpfa-lt5-blue"` | 3943, 3954 | blue Fpfa branch, AQnum<5 |
| `"fpfa-blue"` | 3951 | blue Fpfa, AQnum>=5 |
| `"sva-OfFpfaMR1-Blue"` | 3934 | blue, FpfaNum!=0 path |
| `f"fpfa-lt5-{route}"` | 3974 | pfa branch, FpfaNum==0, AQnum<5 |
| `f"fpfaaa-{route}"` | 3977 | pfa branch (note: 3 a's — typo preserved) |
| `f"sva-fpfaa{route}"` | 3980 | pfa branch (note: 2 a's, no dash — typo preserved) |
| `f"pfa-{route}"` | 3988 | pfa branch, AQnum>5 |
| `f"pfa-lt5-{route}"` | 3994 | pfa branch, AQnum<5 |
| `f"sva-FpfaMR1-{route}"` | 3851 | duplicate with above |

**CRITICAL:** Preserve all typos exactly. `"fpfaaa-"` (3 a's), `"sva-fpfaa"` (2 a's, no dash), `"GVAHit25Set-"` (trailing dash) must be byte-identical in the port.

---

## 6. AQglobal Keys — Read/Write Summary

| Key | Read sites (3468-4106) | Write sites (3468-4106) |
|-----|----------------------|------------------------|
| `PreAQ['Num']` | 3586 (in zip), SSRoute (246,250,253,256) | 3586 |
| `PostAQ['Num']` | 3586, SSRoute | 3586 |
| `PreAQ['Rangetime']` | 3586, 3589, 3598, 3607 | 3590, 3602, 3625, 3660, 3670, 3681, 3692 |
| `PostAQ['Rangetime']` | 3586, 3589, 3598, 3614 | 3591, 3603, 3626, 3661, 3671, 3682, 3693 |
| `cMC` | 3593 (via SSRoute), 3599, 3638, 3749, 3752, 3757 | 3601 (reset), 3609 (reset), 3649, 3837, 3842, 3867, 3876, 3882, 3888, 3912, 3918, 3937, 3946, 3983, 3997 |
| `cMR` | 3595 (via SSRoute), 3638, 3734, 3749, 3752, 3761 | 3601 (reset), 3609 (reset), 3650, 3843, 3860, 3875, 3889, 3913, 3919, 3941, 3952, 3984, 3989, 3998 |
| `route` | 3595, 3637, 3648, 3653 | 3261 (SSRoute commit), 3601 (reset), 3609 (reset) |
| `VAnum` | 3593, 3637, 3708, 3742 | 3601 (reset), 3609 (reset), 3647, 3743 |
| `Xpip` | 3637, 3653, 3799 | 3601 (reset), 3609 (reset), 3645 |
| `VA2Check` | SSRoute (259) | 3601 (reset), 3609 (reset), 3648 |
| `FrA` | 3714, 3744, 3749, 3763, 3770, 3780 | 3601 (reset), 3609 (reset), 3715 |
| `SvA['Fpfa']` | 3780 | 3845, 3850, 3853, 3863, 3881, 3899, 3904, 3922, 3933, 3944, 3955, 3982, 3996 |
| `SvA['VA']` | 3780 | (commented out — not written in active code) |
| `FpfaNum` | 3800, 3832, 3852, 3891, 3921, 3929 | 3601 (reset), 3609 (reset), 3678, 3689, 3858, 3873, 3894, 3939, 3950 |
| `pfaNum` | 3972, 3985, 3992 | 3601 (reset), 3609 (reset), 3987 |
| `FpFaValue` | — | (never written in active code) |
| `cCycle` | 3593, 3637, 3653, 3708, 3793, 3799, 3808, 3814, 3832, 3891, 3924, 3967 | 3593, 3601 (reset), 3605, 3609 (reset), 3611, 3623, 3642, 3646, 3658, 3668, 3677, 3688, 3760, 3794, 3803, 3809, 3815, 3840, 3865, many in 3870-3955 |
| `Set25AQ` | 3824, 3959, 4011 | 3601 (reset), 3609 (reset), 4012, 4015, 4018 |
| `GTAtype` | 3595, 3616, 3627, 3637, 3638, 3648, 3652, 3675, 3685, 3752, 3757, 3814, 3832, 4022 | 3595, 3604, 3612, 3618, 3627, 3641, 3645 (via GTAtype indirect), 3652, 3659, many in 3741-3883, 3920, 3923, 3940, 3943, 3951, 3954 |
| `GTA['single']` | 3799, 4022 | 4025, 4029 |
| `GTA['set']` | 3799, 4022 | 4024, 4028 |

---

## 7. Other State Read/Written in AQ Pass

### TPAction

- **Read:** line 3509 (builds `tp_dict`), line 3520 (guard: `o_route in tp_dict`), line 3532-3533 (cMP/lMP extraction).
- **Written:** line 3102 (filtered to remove None-orders at AQ pass entry), line 4102 (order removed after close).
- TPAction items: `{orders: frozenset_or_set, id_mag: str, cMP: int, lMP: int}`.

### orders

- **Read:** `orders_copy = orders.copy()` at line 3469; iterated as `o` throughout.
- `o['data']['MRnum']` is **written** at line 3544: `o['data']['MRnum'] = MRfinal` (computed from cMP/lMP comparison). This mutates the order's data dict in-place.

### history

- Read by `DataDetailTable("AQlogic")` at line 4106. Not written in AQ pass.

### CROSS

- Read at line 3520 (guard condition). Not written.

### LatestData

- Read at line 4046: `LatestData[-1]['time'] == xlabels[i]`.
- Written at lines 4057-4059: `AQnum`, `AQGTAtype`, `ExitType` fields updated on last element.

### global_manager_core.get_MagRouteGlobal()['TpPdLNum']

- Read at lines 3835, 3847, 3855, 3870, 3916, 3924, 3929, 3939, 3946. Values compared against `('2','3','C5')`.
- Not written in AQ pass. This is the `MagRouteGlobal` state from the tracker/System-A side.

### MagrouteData

- Read in SSRoute (line 259) for VA2Check gate.
- Read in ePQfpFAPink (lines 237-239).
- NOT written in the AQ pass (3468-4106).
- Written at lines 2207-2208 (Cap Buy trigger) and 4565 (C5 MagRoute trigger) — both outside the AQ pass.

---

## 8. PrePostRange Function (lines 188-225)

Computes `(PreAQtimeRange, PostAQtimeRange)` for candle index `i`.

Three cases based on `xlabels[i]` timestamp:
1. `>= CDay 17:00:00 AND <= NDay 01:00:00` (evening of current day):
   - Pre: `[CDay 17:00, NDay 01:00]`
   - Post: `[NDay 01:00, NDay 17:00]`
2. `>= PDay 17:00:00 AND <= CDay 01:00:00` (early morning of current day):
   - Pre: `[PDay 17:00, CDay 01:00]`
   - Post: `[CDay 01:00, CDay 17:00]`
3. `<= CDay 17:00:00 AND >= CDay 01:00:00` (daytime):
   - Pre: `[PDay 17:00, CDay 01:00]`
   - Post: `[CDay 01:00, CDay 17:00]`

Returns `(None, None)` if no condition matches (edge case: gap between midnight and 01:00 on a boundary day where all three conditions are false — very narrow but possible).

**Port risk:** The three conditions are not mutually exhaustive and not mutually exclusive at boundaries. Case 1 and case 3 overlap at exactly `CDay 17:00:00`. Case 1 takes priority (first `if`). Must replicate the exact `if/elif/elif` order.

---

## 9. Faithful-Port Risks

1. **Cold-start AQglobal['route'] is None**: SSRoute only commits to AQglobal when `route is None` OR route+VAnum both changed. On a warm-start mid-stream, neither may be true and SSRoute silently does nothing.

2. **Time-window boundary exact string comparison**: `xlabels[i].strftime("%Y-%m-%d %H:%M:%S") >= Rangetime[0].strftime(...)` — both sides are formatted to string and compared lexicographically. The datetime objects themselves are NOT compared directly.

3. **AQnum = profitdata fallback**: The condition `AQ == float('-inf') or AQ == -inf or str(AQ) == 'inf' or str(AQ) == '-inf' or AQ == inf or AQ == None or math.isnan(AQ)` at line 3567 covers multiple representations. `inf` is Python's `math.inf` (imported at module level). Static runs always hit the fallback because `point['bidaskdata']` is absent.

4. **SSRoute commit guard**: Only two conditions cause AQglobal to be updated by SSRoute. If the route classification produces the same route AND the same VAnum as the current AQglobal, SSRoute is a no-op. This is subtle: the first call after a ResetAQGlobalPost (where `route=None`) WILL commit; subsequent calls on the same candle (called again in the else branch) may not.

5. **Typos in GTAtype literals must be preserved exactly** (see section 5 catalog).

6. **`==` vs `=` bugs in pfa branch**: Lines 3981 (`AQglobal['cCycle'] == "Fpfa"`), 3886 (`AQglobal['cCycle'] == "pfa"`), 3887 (`AQglobal['FpfaNum'] == 0`), 3978 (`AQglobal['pfaNum'] == AQnum`), 3995 (`AQglobal['cCycle'] == "pfa"`) use `==` (comparison) where `=` (assignment) was clearly intended. These are **real bugs in the reference** that produce no state mutation. The faithful port must replicate the bug — these lines are effectively no-ops.

7. **`o['data']['MRnum'] = MRfinal` mutation at line 3544**: The order dict is mutated in-place before any AQglobal logic runs. Subsequent reads of `o['data']['MRnum']` in the state machine see the computed MRfinal, not the original value from System A.

8. **FSA-ID orders skip all AQglobal state machine** but PreAQ/PostAQ Num still accumulates (step D at line 3586 runs before the FSA-ID check at 3588). This is intentional: FSA-ID orders contribute to the Pre/Post counts but do not advance the cycle state.

9. **Per-candle only one AQglobal exists**: If multiple orders are in `orders_copy` for the same candle, each iteration mutates AQglobal sequentially. The final state after all orders is what persists to the next candle.

10. **ePQfpFAPink call site**: The function is defined (lines 235-239) but no active call site was found within the AQ pass. Verify whether it is called from the non-AQ-pass code path or is dead code.

---

## 10. External Dependencies

| Dependency | Called at | Notes |
|-----------|-----------|-------|
| `misc.C4Buy.AQfn_btc` / `AQfn_eth` | 3522 | Returns AQnum; may return inf/nan; static run → inf fallback |
| `PrePostRange(i)` | 3579 | Local function defined at 188-225; reads global `xlabels` |
| `SingleStory(xlabels[i], ...)` | 3586 | Local function, lines 174-185; pure, no global writes |
| `SSRoute(i, AQnum, cMC, cMR)` | 3592, 3610, 3635 | Local function, lines 242-265; mutates global `AQglobal` |
| `ResetAQGlobalPre(...)` | 3601 | Local function, lines 227-229; pure factory, no side effects |
| `ResetAQGlobalPost(...)` | 3609 | Local function, lines 231-233; reads global `AQglobal` |
| `FrA(AQglobal, AQnum, ...)` | 3714 | Local function, lines 149-165; pure |
| `close(i, o['id'], price, AQnum, ...)` | 4038, 4096 | Tracker close; reads AQglobal keys as kwargs |
| `global_manager_core.get_MagRouteGlobal()` | 3835, 3847, 3855, 3870, 3916, 3924, 3929, 3939, 3946 | Reads TpPdLNum; NOT written in AQ pass |
| `DataDetailTable(None, history, orders, CROSS, i, point, "AQlogic")` | 4106 | Seeds Transferdata_tablereal; called once per qualifying order |
| `MRCEnd(lMP_value, MRfinal, orders, TPAction, CROSS, id_mag)` | 4043, 4096 | Computes MCMR string; separate region |
| `VA2Check(data, AQnum)` | SSRoute:259 | Local function, lines 143-147; pure |
| `xlabels[i]` | throughout | Global array of datetime objects; read-only in AQ pass |
