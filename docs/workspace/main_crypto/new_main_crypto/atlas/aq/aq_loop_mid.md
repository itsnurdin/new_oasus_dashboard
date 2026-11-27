# PORT-SPEC: aq_loop_mid

## 1. Source location

File: `reference_main_crypto2/modules/cycles/__init__.py`
Lines covered: **3560 – 4106** (the full per-order body of the AQ-pass loop, beginning at the AQnum
computation and ending at the unconditional `DataDetailTable(…, "AQlogic")` call that closes the loop body).

The two sub-ranges that were explicitly assigned to this region:
- **3700 – 3920** — VA-cycle FrA application + GTAtype branches + cCycle change-cycle logic + EPQ Fpfa
  and pfa block (inner `else` branch of the SSRoute fallthrough)
- **3920 – 4106** — EPQ pfa continuation, Set25AQ accumulation, GTA single/set accumulation,
  `close()` call, LatestData patch, TPAction cleanup, `DataDetailTable("AQlogic")`

Context lines 3560–3699 are documented here because they are the **entry** to the mid-region
(AQnum calculation, SingleStory accumulation, first SSRoute dispatch) — they cannot be
faithfully ported without them.

---

## 2. Execution context

This region executes **inside the per-order loop** that iterates `orders_copy` (a snapshot of
`orders` taken at line 3469). The loop guard is at line 3520:

```
if o_route in tp_dict and CROSS != False and tp_dict[o_route]['id_mag'] == o['data']['id_mag']:
```

All code in the mid-region therefore executes only when that guard is true **and** `'FSA-ID' not in o_route`
(line 3588). The FSA-ID branch (line 4085) is a separate narrow path documented in Section 11 below.

Loop-local variables established before the mid-region (lines 3505–3567):

| Variable | Source |
|---|---|
| `o_route` | `frozenset(o['route'])` |
| `tp_dict` | `{frozenset(item['orders']): item for item in TPAction}` |
| `cMP_value` | `tp_dict[o_route]['cMP']` |
| `lMP_value` | `tp_dict[o_route]['lMP']` |
| `MRfinal` | computed from cMP/lMP (see Section 3) |
| `o['data']['MRnum']` | **mutated in-place** to equal `MRfinal` at line 3544 |
| `AQ` | `misc.C4Buy.AQfn_btc/eth(…)` — may be `inf`, `-inf`, `nan`, or `None` |
| `profitdata` | `((point['c']-o['c'])*0.1)-3` (btcusd) or `((point['c']-o['c'])*1)-3` (eth) |
| `AQnum` | see Section 4 |

---

## 3. MRfinal computation (lines 3537–3544)

```
MRfinal = 0
if cMP_value == lMP_value:            → MRfinal = cMP_value
elif cMP_value > lMP_value and diff != 1:  → MRfinal = 6
elif cMP_value > lMP_value and diff == 1:  → MRfinal = lMP_value + 4
o['data']['MRnum'] = MRfinal   # mutates the live order dict
```

`MRfinal` is used again at line 4043 to format the `MCMR` string passed to `close()`.

---

## 4. AQnum calculation (lines 3558–3567)

`profitdata` is recalculated redundantly for SA/SA-EA direction at lines 3561–3563 (same formula,
negated — intentional; the first calculation at 3558 is ignored when the AQ key is SA/SA-EA).

Final AQnum:
```python
AQnum = profitdata  if (AQ == float('-inf') or AQ == -inf or str(AQ) == 'inf'
                        or str(AQ) == '-inf' or AQ == inf or AQ == None
                        or math.isnan(AQ))
        else AQ
```

This is the inf/None fallback: in a static run `getDatabidask` returns None, so `AQfn` produces
`inf` or `None`, and `AQnum` is always `profitdata` in practice.

---

## 5. PreAQ / PostAQ accumulation and Rangetime initialisation (lines 3579–3613)

### 5.1 PrePostRange call

```python
PreAQRangetimeTmp, PostAQRangetimeTmp = PrePostRange(i)
```

`PrePostRange(i)` (line 188) closes over module-global `xlabels`. It returns two `[datetime, datetime]`
pairs or `None` when the candle falls outside all three recognised windows:
- Window A: candle in `[Cday 17:00, Nday 01:00]` → Pre = same, Post = `[Nday 01:00, Nday 17:00]`
- Window B: candle in `[Pday 17:00, Cday 01:00]` → Pre = `[Pday 17:00, Cday 01:00]`, Post = `[Cday 01:00, Cday 17:00]`
- Window C: candle in `[Cday 01:00, Cday 17:00]` → same ranges as Window B

Boundary comparisons use **string comparison** of `"%Y-%m-%d %H:%M:%S"` — not datetime arithmetic.

### 5.2 SingleStory accumulation (line 3586)

```python
AQglobal['PreAQ']['Num'], AQglobal['PostAQ']['Num'] = [
    sum(x) for x in zip(
        (AQglobal['PreAQ']['Num'], AQglobal['PostAQ']['Num']),
        SingleStory(xlabels[i], PreAQRangetimeTmp_or_stored, PostAQRangetimeTmp_or_stored, AQnum)
    )
]
```

The Rangetime passed to `SingleStory` is:
- `PreAQRangetimeTmp` if `AQglobal['PreAQ']['Rangetime'] == None` else `AQglobal['PreAQ']['Rangetime']`
- Same pattern for Post.

`SingleStory(ts, PreTime, PostTime, AQnum)` strips tzinfo from `ts`, then:
- If `Pre[0] < ts < Pre[1]` and `AQnum > 0`: returns `(1, 0)`
- Elif `Post[0] < ts < Post[1]` and `AQnum > 0`: returns `(0, 1)`
- Else: returns `(0, 0)`

Boundaries are **exclusive** (strict `<`).

**AQglobal keys written:** `PreAQ.Num`, `PostAQ.Num` (incremented by 0 or 1).

### 5.3 First-entry initialisation — `Rangetime == None` branch (lines 3589–3595)

Condition: `'FSA-ID' not in o_route` AND `AQglobal['PreAQ']['Rangetime'] == None and AQglobal['PostAQ']['Rangetime'] == None`

Actions:
```python
AQglobal['PreAQ']['Rangetime']  = PreAQRangetimeTmp
AQglobal['PostAQ']['Rangetime'] = PostAQRangetimeTmp
SSRoute(i, AQnum, o['data']['id_mag'], o['data']['MRnum'])   # may update AQglobal
AQglobal['cCycle'] = 'VA'    if (AQglobal['VAnum'] in (1,2) and AQglobal['Xpip'] >= 5)
                     else "Fpfa"
AQglobal['GTAtype'] = "GVA-ResetPre"  if candle_time in PreAQRangetimeTmp
                      else f"Xpip-{AQglobal['route']}"  if AQglobal['VAnum'] in (1,2)
                      else "TBD"
```

Candle-in-PreRange uses string comparison:
```
xlabels[i].strftime("%Y-%m-%d %H:%M:%S") >= PreAQ[0].strftime(…)
AND <= PreAQ[1].strftime(…)
```
(inclusive at both ends, unlike SingleStory which is exclusive).

**AQglobal keys written:** `PreAQ.Rangetime`, `PostAQ.Rangetime`, `cCycle`, `GTAtype` (plus whatever SSRoute writes — see Section 5.6).

### 5.4 Hard-reset on new time window AND new MC — GVA-ResetPost (lines 3598–3606)

Condition: `AQglobal['PreAQ']['Rangetime'] != PreAQRangetimeTmp AND AQglobal['PostAQ']['Rangetime'] != PostAQRangetimeTmp AND o['data']['id_mag'] != AQglobal['cMC']`

This fires when the daily window rolls AND the MC has changed. It replaces AQglobal wholesale:
```python
AQglobal = ResetAQGlobalPre(…)    # all fields zero/None except PostAQ/PreAQ preserved? NO:
                                   # ResetAQGlobalPre returns a fresh blank dict (line 228)
AQglobal['PreAQ']['Rangetime']  = PreAQRangetimeTmp
AQglobal['PostAQ']['Rangetime'] = PostAQRangetimeTmp
AQglobal['GTAtype'] = "GVA-ResetPost"
AQglobal['cCycle']  = "GVA"
```

`ResetAQGlobalPre` signature (line 227): `def ResetAQGlobalPre(CurrentTime, MR):`
Both parameters are unused — it always returns a hardcoded blank dict (CurrentTime and MR are not
stored). Canonical blank:
```python
{'PostAQ':{"Rangetime":None,"Num":0}, 'PreAQ':{"Rangetime":None,"Num":0},
 'cMC':None,'cMR':None, 'route':None, 'VAnum':None, 'Xpip':0,
 'VA2Check': True, 'FrA':0, 'SvA':{'VA':0,'Fpfa':0},
 'FpfaNum':0,'pfaNum':0, 'FpFaValue':0,
 'cCycle':None,'Set25AQ':0,'GTAtype':None,'GTA':{'single':0,'set':0}}
```

### 5.5 Soft-reset inside Pre window — GVA-ResetPre (lines 3607–3612)

Condition: candle is inside `AQglobal['PreAQ']['Rangetime']` (inclusive string compare)

```python
AQglobal = ResetAQGlobalPost(…)
SSRoute(i, AQnum, o['data']['id_mag'], o['data']['MRnum'])
AQglobal['cCycle']  = "VA"
AQglobal['GTAtype'] = "GVA-ResetPre"
```

`ResetAQGlobalPost` (line 231): same as Pre but **preserves** `AQglobal['PostAQ']` and `AQglobal['PreAQ']`
from the previous state:
```python
{'PostAQ': AQglobal['PostAQ'], 'PreAQ': AQglobal['PreAQ'],
 'cMC':None,'cMR':None,'route':None,'VAnum':None,'Xpip':0,
 'VA2Check':True,'FrA':0,'SvA':{'VA':0,'Fpfa':0},
 'FpfaNum':0,'pfaNum':0,'FpFaValue':0,
 'cCycle':None,'Set25AQ':0,'GTAtype':None,'GTA':{'single':0,'set':0}}
```

### 5.6 PostAQ window — GVA-PostAQ (lines 3614–3628)

Two sub-branches, both requiring: candle inside `AQglobal['PostAQ']['Rangetime']` AND same MC AND
`AQglobal['GTAtype'] in ("GVA-ResetPre","GVA-PostAQ")` AND `AQnum < 0`.

- Sub-branch A (`o['data']['MRnum'] < 6`): `AQglobal['GTAtype'] = "GVA-PostAQ"`
- Sub-branch B (`o['data']['MRnum'] == 6`):
  ```python
  AQglobal['cCycle']             = "Fpfa"
  AQglobal['PreAQ']['Rangetime'] = PreAQRangetimeTmp
  AQglobal['PostAQ']['Rangetime'] = PostAQRangetimeTmp
  AQglobal['GTAtype']            = f"cMCE-MR1-{AQglobal['route']}"
  ```

### 5.7 SSRoute fallthrough — `else` branch (lines 3634–3694)

Everything that did not match the above five conditions falls into `else: SSRoute(i, AQnum, …)`.
This is the main per-candle working path (not a reset path).

`SSRoute(i, dataAQ, cMC, cMR)` (line 242) is a **global mutation** function.

Logic:
1. Build `AQglobaltemp` based on `(PreAQ.Num, PostAQ.Num)` quadrant:
   - `Pre > 0 and Post > 0` → `route='blue', VAnum=1, Xpip=dataAQ`
   - `Pre <= 0 and Post > 0` → `route='pink', VAnum=1, Xpip=dataAQ`
   - `Pre > 0 and Post <= 0` → `route='blue', VAnum=0, Xpip=0, cCycle='VA'`
   - `Pre <= 0 and Post <= 0` → `route='pink', VAnum=0, Xpip=0, cCycle='VA'`
2. Apply `VA2Check(AQglobaltemp, dataAQ)` upgrade: if result is True **and**
   `AQglobaltemp['cMC'] == MagrouteData['MC']` and `cMR == MagrouteData['MR']` →
   overwrite `VA2Check=False, VAnum=2, Xpip=dataAQ`
3. Commit to `AQglobal` only if either:
   - `AQglobal['route'] == None`, or
   - `AQglobal['route'] != AQglobaltemp['route'] AND AQglobal['VAnum'] != AQglobaltemp['VAnum']`

After SSRoute returns, the else-body applies the Xpip-set and cMCE-reset branches:

#### 5.7.1 Xpip-set branch (lines 3637–3652)

Guard: `AQglobal['Xpip'] == 0 and AQnum > 0 and (route in ('pink','blue')) and AQglobal['cCycle'] not in ('Fpfa','pfa')`

Inner guard: `cMR != o_MRnum and cMC != o_id_mag and GTAtype in ('GVA-ResetPre','GVA-PostAQ') and MRnum in (4,5,6)`
  → `GTAtype = f"sva_CME-{route}"`, `cCycle = "Fpfa"`

Else (the main Xpip-set path):
```python
AQglobal['Xpip']      = AQnum
AQglobal['cCycle']    = "Xpip"
AQglobal['VAnum']     = 1
AQglobal['VA2Check']  = True if route == 'blue' else False
AQglobal['cMC']       = o['data']['id_mag']
AQglobal['cMR']       = o['data']['MRnum']
AQglobal['GTAtype']   = f"xpip-{route}"
```

#### 5.7.2 New-day cMCE resets (lines 3653–3694)

Four elif branches all guard on `AQglobal['Xpip'] == 0 and route in ('pink','blue')` and
`xlabels[i].strftime("%Y-%m-%d") > AQglobal['PostAQ']['Rangetime'][1].strftime("%Y-%m-%d")`.

Sub-branches (in order):
1. `cCycle not in ('Fpfa','pfa') and cMC != o_id_mag` → `cCycle="Fpfa"`, update Rangetime, `GTAtype=f"cMCE-MR1-{route}"`
2. `(no cCycle restriction) and cMC != o_id_mag` → same effect as (1) (slightly broader guard)
3. `cCycle in ('Fpfa','pfa') and cMC != o_id_mag and GTAtype.split('-')[0] == 'sva'` →
   `cCycle="Fpfa"`, `FpfaNum=0`, `pfaNum=0`, update Rangetime, `GTAtype=f"cMCE-MR1-{route}"`
4. `cCycle in ('Fpfa','pfa') and GTAtype.split('-')[0] == 'sva'` (no cMC guard) → same as (3)

All four write `AQglobal['PreAQ']['Rangetime']` and `AQglobal['PostAQ']['Rangetime']` to `PreAQRangetimeTmp`/`PostAQRangetimeTmp`.

---

## 6. VA-cycle FrA application and GTAtype branches (lines 3708–3784)

**Outer guard** (elif, after all the Xpip-set/cMCE-reset branches):
```python
elif AQglobal['VAnum'] in (0,1,2) and AQglobal['cCycle'] in ("VA", "Xpip"):
```

### 6.1 FrA accumulation (lines 3714–3715)

```python
FrANum, FrA2fpFanum = FrA(AQglobal, AQnum, o['data']['AQ'], o['data']['MRnum'])
AQglobal['FrA'] = AQglobal['FrA'] + FrANum
```

`FrA(data, AQnum, cMC, cMR)` (line 149):
- `if AQnum >= 5`: returns `(AQnum, 0)` (FrANum=AQnum, NFrANum=0)
- `elif AQnum < 5`: returns `(0, AQnum)` (FrANum=0, NFrANum=AQnum)

NOTE: the function signature says `cMC, cMR` but the call at line 3714 passes
`o['data']['AQ']` and `o['data']['MRnum']` — these are never actually read by the function body.
The function body uses only `AQnum`.

`FrA2fpFanum` (NFrANum) is computed but **never read** after line 3714 — it is dead.

**AQglobal keys written:** `FrA` (accumulated, never reset in this region).

### 6.2 GTAtype dispatch on MR/MC relationship (lines 3734–3774)

Five if/elif branches evaluated in strict order. All branches are at the same elif level
(only the first matching branch fires):

**Branch A** (line 3734):
```
cMR != o_MRnum  AND  cMC == o_id_mag  AND  cMR != (o_MRnum - 4)
```
  - `AQnum < 0`: `GTAtype = f"sva_CME-{route}"`
  - `AQnum > 0 and VAnum < 2 and route == 'blue'`: `VAnum += 1`
  - `(VAnum==2 and route=='blue') or (VAnum==2 and route=='pink')` AND `FrA != 0`:
    `GTAtype = f"frA-{route}"`
  - else: `GTAtype = f"sva_CME-{route}"`

**Branch B** (line 3749):
```
cMR == o_MRnum  AND  cMC == o_id_mag  AND  FrA != 0
```
  → `GTAtype = f"frA-{route}"`

**Branch C-A** (line 3752):
```
cMR != o_MRnum  AND  cMC != o_id_mag  AND  GTAtype == 'GVA-ResetPre'  AND  AQnum <= 0
```
  → `GTAtype = f"GVA-ResetPre-{route}"`

**Branch C-B** (line 3757):
```
cMR != o_MRnum  AND  cMC != o_id_mag  AND  GTAtype == 'GVA-ResetPre'  (AQnum > 0 implied)
```
  → `GTAtype = f"cMCE-{route}"`, `cCycle = "Fpfa"`

**Branch D** (line 3761):
```
(cMR + 4) == o_MRnum  AND  cMC == o_id_mag
```
  - `FrA != 0`: `GTAtype = f"frA-{route}"`
  - else: `GTAtype = f"sva_CME-{route}"`

**Branch E** (line 3768):
```
cMR == o_MRnum  AND  cMC == o_id_mag
```
  - `FrA != 0`: `GTAtype = f"frA-{route}"`
  - else: `GTAtype = f"sva_CME-{route}"`

**AQglobal keys written:** `GTAtype`, `VAnum` (Branch A only), `cCycle` (Branch C-B only).

### 6.3 SetStory flag (line 3780)

```python
SetStory = True if AQglobal['FrA'] >= 0 or AQglobal['SvA']['VA'] >= 0 else False
```

This is a loop-local variable. In practice it is always True (FrA starts at 0, SvA.VA starts at 0).
It is **not stored** on AQglobal and appears to be unused downstream in the source.

---

## 7. Change-cycle logic (lines 3792–3817)

These four elif blocks are a **separate if-chain** (independent of the VA-block above, evaluated every
pass through the order loop when the order matches). They run after the VA block.

**Branch 1** (line 3793):
```
cMC != o_id_mag  AND  cCycle == "Xpip"
```
→ `cCycle = "Fpfa"`

**Branch 2** (line 3799):
```
cCycle == "Fpfa"  AND  cMC != o_id_mag  AND  Xpip == GTA['single']
```
  - `FpfaNum == 0`: `cCycle = "Fpfa"` (no-op write)
  - else: `cCycle = "pfa"`

**Branch 3** (line 3808):
```
cMC != o_id_mag  AND  cCycle == "Fpfa"
```
→ `cCycle = "pfa"`

**Branch 4** (line 3814):
```
cMR != o_MRnum  AND  GTAtype == 'GVA-PostAQ'
```
→ `cCycle = "Fpfa"`

**AQglobal keys written:** `cCycle`.

---

## 8. EPQ Fpfa block (lines 3824–3955)

### 8.0 Set25AQ overflow guard (line 3824)

```python
if AQglobal['Set25AQ'] >= 25:
    AQglobal['GTAtype'] = 'GVAHit25Set-'
```

This is the **first** branch of the EPQ if-chain. If Set25AQ >= 25 everything else below is skipped.

### 8.1 Main EPQ Fpfa branch (lines 3832–3889)

Guard:
```
(route == 'pink' OR (route == 'blue' AND VAnum == 2))
AND FpfaNum == 0
AND cCycle == "Fpfa"
```

Inner sub-branches (in order — all elif):

**Sub A** (`TpPdLNum not in ('2','3','C5') and cMC != o_id_mag`) line 3835:
  - `MRnum == 3`: `cCycle="pfa"`, `cMC=o_AQ`, `cMR=o_MRnum`
  - else: `SvA['Fpfa'] += AQnum`, `GTAtype = f"sva-FpfaMR1-{route}"`
  - And before the inner split: `cMC = o['data']['id_mag']` (written unconditionally at line 3837)

**Sub B** (`TpPdLNum not in ('2','3','C5') and cMC == o_id_mag and MRnum == 0`) line 3847:
  → `SvA['Fpfa'] += AQnum`, `GTAtype = f"sva-FpfaMR1-{route}"`

**Sub C** (`FpfaNum >= 5 and cMR != o_MRnum`) line 3852:
  → `SvA['Fpfa'] += AQnum`, `GTAtype = f"sva-of-Fpfa-{route}"`

**Sub D** (`TpPdLNum not in ('2','3','C5') and cMC == o_id_mag and MRnum != 0`) line 3855:
  - `AQnum > 5`: `FpfaNum = AQnum`, `GTAtype = 'fpfa-'`, `cMR = o_MRnum`
  - `AQnum < 5`: `GTAtype = 'fpfa-lt5'`, `SvA['Fpfa'] += AQnum`
  - `MRnum == 3`: `cCycle = "pfa-"` (note: typo in source — "pfa-" not "pfa"), `cMC = o_id_mag`, `cMR = o_MRnum`

NOTE: in Sub D the three inner conditions use `if / elif / elif` but the third checks `MRnum == 3`
which can never fire because the first two already exhausted `AQnum > 5` and `AQnum < 5`.
A value exactly equal to 5 falls through all three branches (no-op).

**Sub E** (`TpPdLNum in ('2','3','C5')`) line 3870:
  - `AQnum > 5 and MRnum < 6`: `FpfaNum = AQnum`, `GTAtype = 'fpfa-'`, `cMR = o_MRnum`, `cMC = o_id_mag`
  - `AQnum < 5 and MRnum < 6`: `GTAtype = 'fpfa-lt5'`, `SvA['Fpfa'] += AQnum`, `cMC = o_id_mag`
  - `MRnum == 3 or cMC != o_id_mag`: uses `==` (comparison, not assignment) at lines 3886–3887 —
    **BUG in source**: `AQglobal['cCycle'] == "pfa"` and `AQglobal['FpfaNum'] == 0` are comparisons
    not assignments. Only `cMC = o_id_mag` and `cMR = o_MRnum` are actual mutations.

### 8.2 Pink active Fpfa branch (lines 3891–3913)

Guard: `route == 'pink' AND FpfaNum != 0 AND cCycle == "Fpfa"`

  - `cMC == o_id_mag and cMR == o_MRnum`: `FpfaNum += AQnum`, `GTAtype = 'fpfa-'`
  - `cMR != o_MRnum and cMC == o_id_mag and FpfaNum == 0`: `SvA['Fpfa'] += AQnum`, `GTAtype = 'fpfa-lt5'`
  - `cMR != o_MRnum and cMC == o_id_mag and FpfaNum != 0`: `SvA['Fpfa'] += AQnum`, `GTAtype = 'sva-Fpfa'`
  - `MRnum == 3 or cMC != o_id_mag`: `cCycle = "pfa"`, `cMC = o_id_mag`, `cMR = o_MRnum`

### 8.3 Blue cMCE-MR1 branch (lines 3916–3920)

Guard:
```
route == 'blue'
AND GTAtype == 'cMCE-MR1-blue'
AND o_MRnum in (0, 4)
AND TpPdLNum != 'C5'
```
→ `cMC = o_id_mag`, `cMR = o_MRnum`, `GTAtype = f"sva-cMCE-MR1-{route}"`

### 8.4 Blue FpfaNum >= 5 different MR branch (lines 3921–3923)

Guard: `route == 'blue' AND FpfaNum >= 5 AND cMR != o_MRnum`
→ `SvA['Fpfa'] += AQnum`, `GTAtype = f"sva-Fpfa-{route}"`

### 8.5 Blue VAnum 0 or 1 Fpfa branch (lines 3924–3955)

Guard: `route == 'blue' AND VAnum in (1, 0) AND cCycle == "Fpfa"`

Sub-cases by `o_MRnum`:

**MRnum == 0 and TpPdLNum != 'C5'** (line 3928):
  - `FpfaNum != 0`: `cCycle = "pfa"`
  - `FpfaNum == 0`: `SvA['Fpfa'] += AQnum`, `GTAtype = 'sva-OfFpfaMR1-Blue'`, `cMC = o_id_mag`

**MRnum == 0 and TpPdLNum == 'C5'** (line 3936):
  - `cMC = o_id_mag`
  - `AQnum > 5 and MRnum < 6`: `FpfaNum = AQnum`, `GTAtype = 'cMCE-fpfa-blue(C5)'`, `cMR = o_MRnum`
  - `AQnum < 5 and MRnum < 6`: `GTAtype = 'fpfa-lt5-blue'`, `SvA['Fpfa'] += AQnum`

NOTE: `MRnum < 6` in the above is always True when `MRnum == 0` — redundant guard from parent.

**MRnum > 0 and MRnum < 6** (line 3945):
  - `cMC = o_id_mag`
  - `AQnum > 5 and MRnum < 6`: `FpfaNum = AQnum`, `GTAtype = 'fpfa-blue'`, `cMR = o_MRnum`
  - `AQnum < 5 and MRnum < 6`: `GTAtype = 'fpfa-lt5-blue'`, `SvA['Fpfa'] += AQnum`

**AQglobal keys written in Section 8:** `GTAtype`, `SvA['Fpfa']`, `FpfaNum`, `cMC`, `cMR`, `cCycle`.
External read: `global_manager_core.get_MagRouteGlobal()['TpPdLNum']` (read-only, not cached — called
multiple times per candle). Valid values checked: `'2'`, `'3'`, `'C5'` (all strings).

---

## 9. EPQ pfa block (lines 3957–4010)

### 9.0 Set25AQ overflow guard repeated (line 3959)

```python
if AQglobal['Set25AQ'] >= 25:
    AQglobal['GTAtype'] = 'GVAHit25Set-'
```

This is a **second independent if-chain** (not elif of Section 8). Runs regardless of whether
Section 8 fired.

### 9.1 pfa active branch (lines 3967–3998)

Guard: `cCycle == "pfa"`

**FpfaNum == 0 sub-branch** (line 3972):
  - `AQnum < 5`: `GTAtype = 'fpfa-lt5-' + str(route)`
  - else (`AQnum >= 5`):
    - `cMC == o_id_mag`: `GTAtype = 'fpfaaa-' + str(route)`, then `pfaNum == AQnum` (**BUG: comparison not assignment** — line 3978)
    - else: `GTAtype = 'sva-fpfaa' + str(route)` (NOTE: typo — `'sva-fpfaa'` missing trailing `-`)
  - After the inner if: `cCycle == "Fpfa"` (**BUG: comparison not assignment** — line 3981)
  - `SvA['Fpfa'] += AQnum`, `cMC = o_id_mag`, `cMR = o_MRnum`

**AQnum > 5 and MRnum < 6 sub-branch** (line 3985):
  → `pfaNum = AQnum`, `GTAtype = 'pfa-' + str(route)`, `cMR = o_MRnum`

**AQnum < 5 and MRnum < 6 and pfaNum == 0 sub-branch** (line 3992):
  → `GTAtype = 'pfa-lt5-' + str(route)`, `cCycle == "pfa"` (**BUG: comparison** — line 3995),
    `SvA['Fpfa'] += AQnum`, `cMC = o_id_mag`, `cMR = o_MRnum`

**AQglobal keys written:** `GTAtype`, `SvA['Fpfa']`, `pfaNum`, `cMC`, `cMR`.
**Bug inventory:** three places use `==` where `=` was intended (lines 3978, 3981, 3995) —
these are dead comparisons; the values are NOT mutated. Port MUST replicate this behaviour exactly
(no-op, not an assignment).

---

## 10. Set25AQ accumulation (lines 4011–4019)

Separate if-chain (runs unconditionally after Sections 8 and 9):

```python
if   cCycle == "VA" and GTAtype == "GVA-ResetPre":
    AQglobal['Set25AQ'] += 0
elif cCycle != "GVA":
    AQglobal['Set25AQ'] += (AQnum if AQnum > 0 else 0)
else:      # cCycle == "GVA"
    AQglobal['Set25AQ'] += 0
```

**AQglobal keys written:** `Set25AQ`.

---

## 11. GTA single/set accumulation (lines 4022–4029)

```python
if AQglobal['GTAtype'] in ("FrA","GFpfa","Fpfa","Gpfa","pfa","Xpip-FrA",
                            f"Xpip-{AQglobal['route']}", "VoidFpfa"):
    AQglobal['GTA']['set']    += AQnum
    AQglobal['GTA']['single'] += AQnum
else:
    AQglobal['GTA']['set']    += 0
    AQglobal['GTA']['single'] += 0
```

NOTE: the f-string `f"Xpip-{AQglobal['route']}"` is evaluated at the moment this line executes —
`route` may have been mutated by earlier branches in the same iteration.

**AQglobal keys written:** `GTA['set']`, `GTA['single']`.

---

## 12. close() call and LatestData patch (lines 4038–4065)

```python
TPData = close(i, o['id'], point['c'],
               AQnum, False, False,
               Set25AQ=AQglobal['Set25AQ'],
               AQGTAtype=AQglobal['GTAtype'],
               GTA=AQglobal['GTA'],
               MCMR=f"{MRCEnd(lMP_value,MRfinal,orders,TPAction,CROSS,o['data']['id_mag'])}*{(o['data']['id_mag']).split('-', 1)[0]}",
               data=o['data'])
```

`close` is a module-global callable. Based on surrounding usage it is `misc.C4Buy.<something>` or a
lambda assigned at module scope — the exact assignment is not visible in the read region; it is
established by the calling context of the main candle loop. The return value `TPData` is only used if
`LatestData[-1]['time'] == xlabels[i].strftime("%Y-%m-%d %H:%M:%S")` (line 4046).

`MCMR` format: `"{MRCEnd_result}*{id_prefix}"` where:
- `id_prefix = o['data']['id_mag'].split('-', 1)[0]`
- `MRCEnd(lMP_value, MRfinal, orders, TPAction, CROSS, o['data']['id_mag'])` — see separate spec

LatestData patch (lines 4046–4059): if the last LatestData entry's time matches the current candle:
```python
LatestData[-1]['AQnum']    = AQnum
LatestData[-1]['AQGTAtype'] = AQglobal['GTAtype']
LatestData[-1]['ExitType']  = (
    "SA(c)" + (f"-{int(o_MRnum)+1}" if int(o_MRnum) != 3 else "-END")
    if first_AQ_key in ("SA","SA-EA")
    else "BA(c)" + (f"-{int(o_MRnum)+1}" if int(o_MRnum) != 3 else "-END")
)
```
where `first_AQ_key = list(o['data']['AQ'].keys())[0]`.

---

## 13. FSA-ID branch (lines 4085–4097)

When `'FSA-ID' in o_route` (mutually exclusive with the main branch), a simpler close is issued:
```python
TPData = close(i, o['id'], point['c'], AQnum, False, False,
               Set25AQ=None, AQGTAtype='FS-GVA',
               GTA={'single':0,'set':0},
               MCMR=f"{MRCEnd(…)}*{id_prefix}",
               data=o['data'])
```
No AQglobal mutations occur in the FSA-ID branch.

---

## 14. TPAction cleanup and DataDetailTable emit (lines 4099–4106)

```python
del tp_dict[o_route]
TPAction = [item for item in TPAction if item["orders"] != o['route']]
DataDetailTable(None, history, orders, CROSS, i, point, "AQlogic")
```

This runs for **every** matched order (both main branch and FSA-ID branch). The `DataDetailTable`
call is unconditional — it is what seeds `Transferdata_tablereal` with AQlogic rows.

---

## 15. AQglobal keys summary

| Key | Sections that write it |
|---|---|
| `PreAQ.Num` | 5.2 |
| `PostAQ.Num` | 5.2 |
| `PreAQ.Rangetime` | 5.3, 5.4, 5.5, 5.7.2, 5.6 |
| `PostAQ.Rangetime` | 5.3, 5.4, 5.5, 5.7.2, 5.6 |
| `cMC` | 5.3 (via SSRoute), 5.7.1, 8.1, 8.2, 8.3, 8.5, 9.1 |
| `cMR` | 5.7.1, 8.1, 8.2, 8.3, 8.4, 8.5, 9.1 |
| `route` | 5.3 (via SSRoute — wholesale replacement) |
| `VAnum` | 5.3 (via SSRoute), 6.2 Branch A |
| `Xpip` | 5.7.1 |
| `VA2Check` | 5.3 (via SSRoute) |
| `FrA` | 6.1 |
| `SvA.VA` | (not written in this region — commented-out code only) |
| `SvA.Fpfa` | 8.1, 8.2, 8.4, 8.5, 9.1 |
| `FpfaNum` | 5.7.2 (reset), 8.1, 8.2, 8.5 |
| `pfaNum` | 5.7.2 (reset), 9.1 |
| `FpFaValue` | not written in this region |
| `cCycle` | 5.3, 5.4, 5.5, 5.6, 5.7.1, 5.7.2, 6.2, 7, 8.1, 8.2, 8.5 |
| `Set25AQ` | 10 |
| `GTAtype` | 5.3, 5.4, 5.5, 5.6, 5.7.1, 5.7.2, 6.2, 8.0, 8.1–8.5, 9.0, 9.1 |
| `GTA.single` | 11 |
| `GTA.set` | 11 |

### Other state read/written

| State | Access |
|---|---|
| `TPAction` | READ (filtered at 3468; passed to MRCEnd; cleaned at 4102) |
| `orders` | READ (passed to MRCEnd) |
| `history` | READ (passed to DataDetailTable) |
| `CROSS` | READ (passed to MRCEnd, DataDetailTable) |
| `LatestData` | WRITTEN (patch at 4057–4059) |
| `MagrouteData` | READ ONLY via SSRoute line 259 (VA2Check upgrade gate) |
| `global_manager_core` | READ ONLY via `get_MagRouteGlobal()['TpPdLNum']` — multiple calls per iteration |
| `xlabels` | READ via `PrePostRange(i)` and direct strftime comparisons |
| `point` | READ (price, passed to close) |
| `tp_dict` | READ + `del tp_dict[o_route]` at end |

---

## 16. External dependencies

| Callable | Location | What it does |
|---|---|---|
| `PrePostRange(i)` | line 188 | Returns `(PreAQtimeRange, PostAQtimeRange)` based on candle position relative to 17:00/01:00 day boundaries |
| `SingleStory(ts, Pre, Post, AQnum)` | line 174 | Returns `(PreIncrement, PostIncrement)` — 0 or 1 based on time window and AQnum > 0 |
| `SSRoute(i, dataAQ, cMC, cMR)` | line 242 | Mutates global `AQglobal` — sets route, VAnum, Xpip, VA2Check based on Pre/Post Num quadrant |
| `ResetAQGlobalPre(t, MR)` | line 227 | Returns blank AQglobal dict (parameters unused) |
| `ResetAQGlobalPost(t, MR)` | line 231 | Returns blank dict preserving Pre/PostAQ from current AQglobal |
| `FrA(data, AQnum, cMC, cMR)` | line 149 | Returns `(FrANum, NFrANum)` — only AQnum matters |
| `VA2Check(data, AQnum)` | line 143 | Called inside SSRoute |
| `close(i, id, price, AQnum, …)` | module-global callable | Emits a close row into history/Transferdata |
| `MRCEnd(lMP, cMP, orders, TPAction, CROSS, id)` | line 1928 | Computes close-MR string |
| `DataDetailTable(None, history, orders, CROSS, i, point, "AQlogic")` | line 4106 | Unconditionally extends `Transferdata_tablereal` |
| `global_manager_core.get_MagRouteGlobal()` | module import | Returns dict with at least `TpPdLNum` key |
| `misc.C4Buy.AQfn_btc/eth(…)` | called before mid-region | Produces AQ float or inf/None |

---

## 17. Faithful-port risks

1. **SSRoute is a global mutation function** — it reads and writes the module-global `AQglobal`
   directly (uses `global AQglobal` declaration). Port must call it in the same positions with the
   same arguments; it cannot be inlined without reproducing its exact VA2Check-upgrade logic.

2. **AQglobal wholesale replacement** — `ResetAQGlobalPre` and `ResetAQGlobalPost` replace the entire
   dict reference (`AQglobal = Reset…()`). Any code that holds a reference to the old dict will see
   the old values. In the monolith this is safe because only the loop-local code holds a reference.

3. **String comparison for time boundaries** — All `>= / <=` checks against Rangetime use
   `strftime("%Y-%m-%d %H:%M:%S")` string comparison, not datetime comparison. Port must replicate
   the exact format string and comparison type. The PrePostRange boundaries are also strings in
   some places (`Cday+" 17:00:00"`) versus datetime objects in others — verify carefully.

4. **Inclusive vs exclusive boundaries** — `PrePostRange` uses inclusive `>=`/`<=` for the outer
   window but `SingleStory` uses exclusive `<`/`>`. Both must be replicated exactly.

5. **Source bugs that must be preserved** — Lines 3886–3887, 3978, 3981, 3995 use `==` where `=` was
   intended. These are comparison no-ops. Port must **not** fix them — the golden output was generated
   with these bugs active.

6. **FrA name collision** — Module-global `FrA = 0` (line 87) is shadowed by the `def FrA(…)` function
   at line 149. Inside the candle loop the name `FrA` resolves to the function (function def evaluated
   at module load, before the global assignment? — actually in Python the `def` at module level binds
   the name so the function wins). Port must resolve the name correctly.

7. **AQnum inf fallback** — In static runs `AQfn` always returns `inf`/`None` so `AQnum = profitdata`
   always. If the port ever receives real tick data the `AQnum = AQ` path activates. The inf-check
   uses both `float('-inf')` and `math.isnan` — both must be present.

8. **TpPdLNum is read as string** — All comparisons are against string literals `'2'`, `'3'`, `'C5'`.
   The underlying global stores it as a string. Do not coerce to int.

9. **Branch ordering is load-bearing** — Every if/elif chain in this region has at least one pair of
   branches where condition overlap is possible. Reordering any branch changes output. Replicate
   exact order.

10. **GTAtype f-string uses current route** — At line 4022 the GTAtype membership check includes
    `f"Xpip-{AQglobal['route']}"` which is evaluated at runtime. If route was mutated earlier in the
    same iteration (e.g. by SSRoute), the evaluated string reflects the new value.

11. **Cold-start** — AQglobal starts with `cMC=None, cMR=None, route=None, cCycle=None, VAnum=None`.
    The first order to fire will hit the `Rangetime == None` branch (5.3) then SSRoute, which commits
    AQglobal from `AQglobaltemp` because `AQglobal['route'] == None`. Subsequent orders in the same
    candle iterate the same AQglobal that was mutated by the first order.

12. **Multiple orders per candle** — `orders_copy` may contain multiple orders. All of them iterate
    through the full mid-region with the same (progressively mutating) AQglobal. TPAction is
    also progressively filtered after each order (line 4102).
