# PORT-SPEC: aq_loop_head

## 1. Source Location

File: `reference_main_crypto2/modules/cycles/__init__.py`
Region: lines **3468–3998** (focus: 3468–3700; the region continues through the Fpfa/pfa
sub-blocks which are part of the same per-order `if` body and must be ported together)

The hard assignment end is line 3700 but the per-order `if` body closes much later
(~3998). The `aq_loop_head` spec covers the structural frame (filter, copy, loop setup,
guard condition, AQfn call, MRfinal, profitdata, AQnum, PrePostRange, PreAQ/PostAQ Num
accumulation) and the first level of `SSRoute`/`ResetAQGlobal` branches. The deeper
`else` sub-tree (VA/Xpip/GTA/Fpfa/pfa logic at 3637–3998) is mechanically part of the
same per-order body; document enough of its shape here so the port can close the `if`
correctly.

---

## 2. Pre-Loop Setup (lines 3468–3469)

### 2.1 TPAction filter

```
TPAction = [item for item in TPAction if item['orders'] is not None]
```

Executed **once per candle**, before the `for o in orders_copy` loop.
Drops any TPAction entry whose `orders` field is `None`.
`TPAction` is a module-global list; the assignment rebinds the name in the enclosing
function scope (the main per-candle processing function).

### 2.2 orders_copy

```
orders_copy = orders.copy()
```

Shallow copy of `orders` (the current open-orders list for this candle). Iteration is
over the copy so that any mutation to `orders` inside the loop does not affect iteration.

---

## 3. Per-Order Loop (line 3470)

```python
for o in orders_copy:
```

Iterates over every open order for the current candle. Each `o` is a dict with at least:
- `o['route']` — frozenset-compatible route identifier (a list/set of route strings)
- `o['data']` — sub-dict containing: `AQ` (dict keyed by action string), `id_mag`,
  `MRnum` (written inside the loop), `TpPdLData`, `MRnum`
- `o['c']` — order-open close price
- `o['cycle']` — list (index 1 used in commented-out code; not used in live path)

### 3.1 o_route and tp_dict build (lines 3505–3509)

```python
o_route = frozenset(o['route'])
tp_dict = {frozenset(item['orders']): item for item in TPAction}
```

`tp_dict` is rebuilt **inside every iteration** of the outer loop. It maps each
TPAction entry's `orders` field (converted to frozenset) to that entry dict. The
last entry wins if two TPAction items have the same frozenset key (dict comprehension
ordering).

The TPAction entry provides two additional fields per order match:
- `tp_dict[o_route]['cMP']` — current MP value
- `tp_dict[o_route]['lMP']` — last MP value
- `tp_dict[o_route]['id_mag']` — magnetic-route id

---

## 4. Main Guard Condition (line 3520)

```python
if o_route in tp_dict and CROSS != False and tp_dict[o_route]['id_mag'] == o['data']['id_mag']:
```

Three conditions must ALL be true before the AQ pass fires for this order:

| Condition | Meaning |
|-----------|---------|
| `o_route in tp_dict` | There is a TPAction entry whose `orders` frozenset matches this order's route |
| `CROSS != False` | A cross event is active this candle (not the sentinel `False`) |
| `tp_dict[o_route]['id_mag'] == o['data']['id_mag']` | The TPAction's magnetic-id matches the order's magnetic-id |

If any condition fails the entire per-order AQ body is skipped (no `else` branch).

---

## 5. MRfinal Computation (lines 3532–3544)

Inputs:
- `cMP_value = tp_dict[o_route]['cMP']`
- `lMP_value = tp_dict[o_route]['lMP']`

Decision table (evaluated in order; first match wins):

| Condition | MRfinal value |
|-----------|---------------|
| `cMP_value == lMP_value` | `cMP_value` |
| `cMP_value > lMP_value` and `cMP_value - lMP_value != 1` | `6` (integer literal) |
| `cMP_value > lMP_value` and `cMP_value - lMP_value == 1` | `lMP_value + 4` |

Result is written: `o['data']['MRnum'] = MRfinal`

This mutates the order's data in-place. `MRfinal` starts at `0` (line 3537) and is
overwritten by the first matching branch; if none match (e.g. `cMP < lMP`) `MRfinal`
stays `0`.

---

## 6. profitdata Computation (lines 3558–3565)

Primary formula (line 3558):

```python
profitdata = ((point['c'] - o['c']) * 0.1) - 3   # if currency == "btcusd"
profitdata = ((point['c'] - o['c']) * 1)  - 3    # otherwise (eth etc.)
```

Override by AQ action key (first key of `o['data']['AQ']`):

| Action key | Override |
|------------|---------|
| `"SA"` or `"SA-EA"` | Recompute same formula then multiply by `-1` |
| `"FSA-EA"` or `"FSA"` | `profitdata = 0` |

The SA/SA-EA branch recomputes (not just negates) the primary formula and then negates,
so the final result is always negative or zero when action is SA/SA-EA.

---

## 7. AQfn Call (line 3522)

```python
AQ = misc.C4Buy.AQfn_btc(next(iter(o['data']['AQ'].keys())), o, point)  # if currency == "btcusd"
AQ = misc.C4Buy.AQfn_eth(next(iter(o['data']['AQ'].keys())), o, point)  # otherwise
```

Argument `action` = first key of `o['data']['AQ']` (the dict key order matters; use
`next(iter(...))` — not sorted).

### AQfn_btc / AQfn_eth behaviour (misc/C4Buy.py lines 423–461)

Both functions follow the same branch structure; btc scales bid/ask prices by `*0.1`.

| action | AQ formula | Notes |
|--------|-----------|-------|
| `"SA"` | `(point_bid - AQ_SA_Ask) * -1` | Always negated so result sign is negated |
| `"SA-EA"` | `(point_bid - AQ_SA-EA_Ask) * -1` | Same as SA with EA key |
| `"BA"` | `point_ask - AQ_BA_Bid` | Not negated |
| `"BA-EA"` | `point_ask - AQ_BA-EA_Bid` | Not negated |
| `"FSA-EA"` or `"FSA"` | `0` | Zero always |

`point_bid` = `point['bidaskdata'][-1][1]` if `'bidaskdata' in point and point['bidaskdata'] != "None"` else `inf`
`point_ask` = `point['bidaskdata'][-1][0]` if `'bidaskdata' in point and point['bidaskdata'] != "None"` else `inf`

Static run: `getDatabidask → None` means `'bidaskdata'` key is absent → fallback is
`inf` (positive infinity). BTC version multiplies the `inf` by `0.1` → still `inf`.

---

## 8. AQnum Determination (line 3567)

```python
AQnum = profitdata if AQ == float('-inf') or AQ == -inf or str(AQ) == 'inf' or str(AQ) == '-inf' or AQ == inf or AQ == None or math.isnan(AQ) else AQ
```

Uses `profitdata` as the fallback whenever AQ is any of:
- `float('-inf')`
- `-inf` (same as `float('-inf')`, imported via `types.py` star-import which defines `inf = float('inf')`)
- `str(AQ) == 'inf'` (positive infinity represented as string)
- `str(AQ) == '-inf'`
- `inf` (positive infinity)
- `None`
- `math.isnan(AQ)` — any NaN

Otherwise uses the live AQ tick value.

In static runs (no bidaskdata) AQ is always `inf` so **AQnum = profitdata always** in
the golden static CSV generation.

`inf` is `float('inf')` from `modules/types.py` (star-imported). Not `math.inf`.
`math` is imported separately (line 22). Both `inf` and `math.isnan` are used in the
same expression.

---

## 9. PrePostRange Call (line 3579)

```python
PreAQRangetimeTmp, PostAQRangetimeTmp = PrePostRange(i)
```

`PrePostRange(i)` is a module-level function (defined at line 188). It reads `xlabels[i]`
(the candle timestamp) and returns two `[start_datetime, end_datetime]` pairs, or `None`
if no range applies.

### PrePostRange internal logic

Reads: `xlabels[i]` (module-global list of candle timestamps; `datetime` objects).

Computes Cday/Pday/Nday as date strings from `xlabels[i]`. Three time-window branches:

| Condition (string compare on `%Y-%m-%d %H:%M:%S`) | PreAQtimeRange | PostAQtimeRange |
|----------------------------------------------------|----------------|-----------------|
| `>= Cday 17:00:00` and `<= Nday 01:00:00` | `[Cday 17:00, Nday 01:00]` | `[Nday 01:00, Nday 17:00]` |
| `>= Pday 17:00:00` and `<= Cday 01:00:00` | `[Pday 17:00, Cday 01:00]` | `[Cday 01:00, Cday 17:00]` |
| `<= Cday 17:00:00` and `>= Cday 01:00:00` | `[Pday 17:00, Cday 01:00]` | `[Cday 01:00, Cday 17:00]` |

If none match, both return `None`. All datetime objects are created via
`datetime.strptime(..., '%Y-%m-%d %H:%M:%S')` — timezone-naive.

Faithful-port risk: the second and third branches have overlapping conditions at
`Cday 01:00:00` exactly. Branch 2 fires first (`elif`).

---

## 10. PreAQ/PostAQ Num Accumulation (line 3586)

```python
AQglobal['PreAQ']['Num'], AQglobal['PostAQ']['Num'] = [
    sum(x) for x in zip(
        (AQglobal['PreAQ']['Num'], AQglobal['PostAQ']['Num']),
        (SingleStory(
            xlabels[i],
            PreAQRangetimeTmp if AQglobal['PreAQ']['Rangetime'] == None else AQglobal['PreAQ']['Rangetime'],
            PostAQRangetimeTmp if AQglobal['PostAQ']['Rangetime'] == None else AQglobal['PostAQ']['Rangetime'],
            AQnum
        ))
    )
]
```

**Accumulated every order iteration** (not just on branch entry).

`SingleStory(CurrentTimestamp, PreTime, PostTime, AQnum)`:
- Strips tzinfo from CurrentTimestamp (line 178: `replace(tzinfo=None)`).
- Returns `(AQprenum, AQpostnum)` — each is 0 or 1.
- Increments `AQprenum` by 1 if `CurrentTimestamp > PreTime[0]` and `< PreTime[1]` and
  `AQnum > 0`.
- Increments `AQpostnum` by 1 if `CurrentTimestamp > PostTime[0]` and `< PostTime[1]`
  and `AQnum > 0`.
- Boundary values (equal to range endpoints) are **excluded** (strict `>`/`<`).

Which time pair is used for SingleStory:
- If `AQglobal['PreAQ']['Rangetime']` is `None` → use `PreAQRangetimeTmp` (fresh from PrePostRange)
- Otherwise → use `AQglobal['PreAQ']['Rangetime']` (the stored session range)
- Same logic for PostAQ.

---

## 11. FSA-ID Guard (line 3588)

```python
if 'FSA-ID' not in o_route:
```

The entire `AQglobal` update block (lines 3589–3998) is skipped if the order's route
frozenset contains `'FSA-ID'`. Num accumulation (line 3586) still runs unconditionally.

---

## 12. AQglobal Branch Tree (lines 3589–3998, within FSA-ID guard)

This section is the main state machine. All branches are inside the `if 'FSA-ID' not in o_route:` guard. Execution follows the first matching `if/elif/else`.

### 12.1 Branch A — Initial / no range yet (line 3589)

Condition: `AQglobal['PreAQ']['Rangetime'] == None and AQglobal['PostAQ']['Rangetime'] == None`

Actions:
1. Set `AQglobal['PreAQ']['Rangetime'] = PreAQRangetimeTmp`
2. Set `AQglobal['PostAQ']['Rangetime'] = PostAQRangetimeTmp`
3. Call `SSRoute(i, AQnum, o['data']['id_mag'], o['data']['MRnum'])`
4. Set `AQglobal['cCycle']`: `'VA'` if `AQglobal['VAnum'] in (1,2)` and `AQglobal['Xpip'] >= 5` else `'Fpfa'`
5. Set `AQglobal['GTAtype']`: `'GVA-ResetPre'` if candle time is inside PreAQ range else `f"Xpip-{AQglobal['route']}"` if `VAnum in (1,2)` else `'TBD'` (string comparisons use `strftime('%Y-%m-%d %H:%M:%S')`)

### 12.2 Branch B — Range changed AND new MC (line 3598)

Condition: `AQglobal['PreAQ']['Rangetime'] != PreAQRangetimeTmp and AQglobal['PostAQ']['Rangetime'] != PostAQRangetimeTmp and o['data']['id_mag'] != AQglobal['cMC']`

Actions:
1. `AQglobal = ResetAQGlobalPre(xlabels[i].strftime('%H:%M:%S'), o['data']['MRnum'])`
   (full reset; PostAQ/PreAQ Rangetime both go to None)
2. Restore `AQglobal['PreAQ']['Rangetime'] = PreAQRangetimeTmp`
3. Restore `AQglobal['PostAQ']['Rangetime'] = PostAQRangetimeTmp`
4. `AQglobal['GTAtype'] = 'GVA-ResetPost'`
5. `AQglobal['cCycle'] = 'GVA'`

### 12.3 Branch C — Inside PreAQ range (line 3607)

Condition: candle datetime >= `AQglobal['PreAQ']['Rangetime'][0]` and <= `[1]`

Actions:
1. `AQglobal = ResetAQGlobalPost(...)` (partial reset; preserves PreAQ/PostAQ Rangetime)
2. `SSRoute(i, AQnum, o['data']['id_mag'], o['data']['MRnum'])`
3. `AQglobal['cCycle'] = 'VA'`
4. `AQglobal['GTAtype'] = 'GVA-ResetPre'`

### 12.4 Branch D — Inside PostAQ range, same MC, GTA eligible, AQnum<0, MRnum<6 (line 3614)

Condition: candle datetime inside PostAQ range AND `o['data']['id_mag'] == AQglobal['cMC']`
AND `AQglobal['GTAtype'] in ('GVA-ResetPre','GVA-PostAQ')` AND `AQnum < 0` AND
`o['data']['MRnum'] < 6`

Action: `AQglobal['GTAtype'] = 'GVA-PostAQ'`

### 12.5 Branch E — Inside PostAQ range, same MC, GTA eligible, AQnum<0, MRnum==6 (line 3619)

Same as D except `o['data']['MRnum'] == 6`

Actions:
1. `AQglobal['cCycle'] = 'Fpfa'`
2. `AQglobal['PreAQ']['Rangetime'] = PreAQRangetimeTmp`
3. `AQglobal['PostAQ']['Rangetime'] = PostAQRangetimeTmp`
4. `AQglobal['GTAtype'] = f"cMCE-MR1-{AQglobal['route']}"`

### 12.6 Else branch — main GVA/VA/Xpip/Fpfa/pfa decision tree (line 3634)

Falls through when none of the above conditions match. Entry calls
`SSRoute(i, AQnum, o['data']['id_mag'], o['data']['MRnum'])` (line 3635) unconditionally,
then proceeds into a large `if/elif` cascade spanning lines 3637–3998. Key sub-groups:

**Xpip=0, positive AQnum, pink/blue route, not Fpfa/pfa (line 3637):**
- Inner sub-branch if cMR/cMC mismatch + GTAtype eligible + MRnum in (4,5,6): set GTAtype to
  `f"sva_CME-{route}"`, cCycle to `"Fpfa"`.
- Else: set Xpip=AQnum, cCycle="Xpip", VAnum=1, VA2Check=(True if blue else False),
  cMC=id_mag, cMR=MRnum, GTAtype=`f"xpip-{route}"`.

**Xpip=0, pink/blue, not Fpfa/pfa, cMC changed, date > PostAQ end (line 3653/3663/3673/3684):**
Four variants based on cCycle and GTAtype prefix; all set cCycle="Fpfa", update Rangetime,
GTAtype=`f"cMCE-MR1-{route}"`. Some also reset FpfaNum and pfaNum to 0.

**VAnum in (0,1,2) and cCycle in ("VA","Xpip") (line 3708):**
Calls `FrA(AQglobal, AQnum, o['data']['AQ'], o['data']['MRnum'])` → returns `(FrANum, FrA2fpFanum)`.
Increments `AQglobal['FrA'] += FrANum`. Then inner cascade on cMR/cMC/FrA state sets GTAtype
and VAnum. After inner cascade: `SetStory` local bool (line 3780).

**Change-cycle block (lines 3792–3817):** independent `if/elif` block runs after the above,
adjusting cCycle on cMC change or GVA-PostAQ conditions.

**Fpfa/pfa EPQ blocks (lines 3821–3998):** Two parallel `if/elif` chains (one for Set25AQ
gate, one for pfa state) that drive FpfaNum, SvA['Fpfa'], pfaNum accumulation and
GTAtype/cMR/cMC updates. Access `global_manager_core.get_MagRouteGlobal()['TpPdLNum']`.

---

## 13. Helper Functions Called

| Function | Defined at | Signature | Side effects |
|----------|-----------|-----------|-------------|
| `PrePostRange(i)` | line 188 | `(i: int) -> (list or None, list or None)` | Reads `xlabels[i]` (global). Pure computation. |
| `SingleStory(ts, Pre, Post, AQnum)` | line 174 | `(datetime, [dt,dt], [dt,dt], float) -> (int, int)` | None; pure. |
| `SSRoute(i, dataAQ, cMC, cMR)` | line 242 | `(int, float, any, any) -> None` | Reads/writes `AQglobal` (global). Reads `MagrouteData` (global). |
| `ResetAQGlobalPre(CurrentTime, MR)` | line 227 | `(str, any) -> dict` | Returns fresh AQglobal dict. All keys reset to zero/None. |
| `ResetAQGlobalPost(CurrentTime, MR)` | line 231 | `(str, any) -> dict` | Returns partial-reset AQglobal dict; preserves PreAQ/PostAQ from current `AQglobal`. |
| `FrA(data, AQnum, cMC, cMR)` | line 149 | `(dict, float, any, any) -> (float, float)` | Pure computation. Returns (FrANum, NFrANum): FrANum=AQnum if >=5, else 0; NFrANum=AQnum if <5, else 0. |
| `misc.C4Buy.AQfn_btc(action, o, point)` | C4Buy.py:443 | `(str, dict, dict) -> float` | Pure. |
| `misc.C4Buy.AQfn_eth(action, o, point)` | C4Buy.py:423 | `(str, dict, dict) -> float` | Pure. |
| `global_manager_core.get_MagRouteGlobal()` | global_manager | `() -> dict` | Read-only access to `MagRouteGlobal`; key `TpPdLNum` is a string like `'0'`, `'2'`, `'3'`, `'C5'`. |
| `VA2Check(AQglobaltemp, dataAQ)` | (called inside SSRoute) | | See SSRoute body. |

---

## 14. AQglobal Keys Touched

All references are inside the per-order guard body (lines 3520–3998).

| Key | Read | Written |
|-----|------|---------|
| `PreAQ.Rangetime` | yes | yes |
| `PreAQ.Num` | yes | yes (accumulated) |
| `PostAQ.Rangetime` | yes | yes |
| `PostAQ.Num` | yes | yes (accumulated) |
| `cMC` | yes | yes |
| `cMR` | yes | yes |
| `route` | yes | yes (via SSRoute) |
| `VAnum` | yes | yes |
| `Xpip` | yes | yes |
| `VA2Check` | yes | yes (via SSRoute) |
| `FrA` | yes | yes |
| `SvA.VA` | yes | (via FrA old code, commented out) |
| `SvA.Fpfa` | yes | yes |
| `FpfaNum` | yes | yes |
| `pfaNum` | yes | yes |
| `FpFaValue` | no | no (referenced but not written in live path) |
| `cCycle` | yes | yes |
| `Set25AQ` | yes | no (read-only as gate) |
| `GTAtype` | yes | yes |
| `GTA.single` | yes | no (commented-out write paths) |
| `GTA.set` | yes | no (commented-out write paths) |

`AQglobal` is a module-global dict (line 79). It is also modified inside `SSRoute` via
`global AQglobal` declaration in that function.

---

## 15. Other State Read/Written

| State | Read | Written | Notes |
|-------|------|---------|-------|
| `TPAction` (module global) | yes (filtered at 3468) | yes (reassigned at 3468) | The filter is a full reassignment |
| `orders` (parameter) | yes (`.copy()`) | no | Not mutated directly |
| `orders_copy` (local) | yes (iterated) | yes (created) | Loop variable |
| `o['data']['MRnum']` | yes | yes (line 3544) | Mutates order's data dict in-place |
| `CROSS` (enclosing scope) | yes (guard) | no | Boolean/value sentinel |
| `currency` (enclosing scope) | yes (AQfn dispatch, profitdata) | no | String: `"btcusd"` or other |
| `xlabels` (module global) | yes | no | Candle timestamp list |
| `MagrouteData` (module global) | yes (inside SSRoute and Fpfa branches) | no directly | Dict `{'MC':int,'MR':int}` |
| `global_manager_core` | yes (get_MagRouteGlobal) | no | Via method call; returns TpPdLNum string |
| `SetStory` (local bool) | no | yes (line 3780) | Only set inside VA/Xpip else-branch; not consumed in this region |

---

## 16. Faithful-Port Risks

1. **Static run / no bidaskdata**: `point['bidaskdata']` key is absent (not present, not
   `"None"` string). The AQfn guard is `'bidaskdata' in point and point['bidaskdata'] != "None"`.
   When key is absent the `in` check is False → fallback `inf`. BTC: `inf * 0.1 = inf`.
   AQnum then falls back to `profitdata` always. The golden CSVs were generated this way.

2. **AQnum guard — mixed inf representations**: The guard at line 3567 checks `float('-inf')`,
   `-inf`, `str(AQ) == 'inf'`, `str(AQ) == '-inf'`, `inf`, `None`, and `math.isnan(AQ)`.
   Port must replicate all seven checks in order (short-circuit on `math.isnan` matters
   when AQ is `None` — `math.isnan(None)` raises TypeError; Python evaluates left-to-right
   with `or` so the `AQ == None` check fires first).

3. **tp_dict rebuilt per iteration**: `tp_dict` is created freshly inside each `for o`
   iteration. If orders is large this is O(n*m). Port must NOT hoist it outside the loop
   or cache it — order of TPAction dict comprehension determines which entry wins on
   frozenset collision.

4. **MRfinal stays 0 if cMP_value < lMP_value**: No branch covers `cMP < lMP`. MRfinal
   remains `0` (initialized at line 3537). Port must not add a default-else.

5. **profitdata SA/SA-EA double computation**: The SA branch recomputes the full formula
   and then multiplies by -1. It does NOT just negate the primary `profitdata` variable.
   The two `profitdata =` assignments inside the `if action in ("SA","SA-EA")` block are
   sequential: first line overwrites, second negates. Result is always negative or zero
   for sell actions.

6. **FSA-ID frozenset membership**: `'FSA-ID' not in o_route` tests the frozenset. If
   `'FSA-ID'` is a string element of the route frozenset it evaluates True (skip body).
   Port must use frozenset membership, not substring check.

7. **PrePostRange time boundary conditions**: Range checks use `>=` / `<=` on string
   comparisons of `%Y-%m-%d %H:%M:%S` for the three branches of `PrePostRange`. The
   `SingleStory` range checks use strict `>` / `<` on tz-naive datetime objects. These
   are intentionally asymmetric. Do not normalize.

8. **ResetAQGlobalPre vs ResetAQGlobalPost**: Pre-reset clears all fields (including
   PreAQ/PostAQ Rangetime to None). Post-reset preserves PreAQ/PostAQ from the
   current `AQglobal`. The caller (Branch B, line 3601) immediately overwrites Rangetime
   after ResetAQGlobalPre — so the None from the reset is transient. Port must
   replicate the reassignment sequence, not merge it into the reset.

9. **AQglobal reassigned via SSRoute**: `SSRoute` declares `global AQglobal` and may
   reassign it (`AQglobal = AQglobaltemp.copy()`). After `SSRoute` returns, the
   caller's `AQglobal` name reflects the mutation. Port must ensure `AQglobal` is
   not a local shadow.

10. **PreAQ/PostAQ Num accumulation is unconditional** (runs before FSA-ID guard and
    before any branch). The Num counters are updated for every matched order, including
    those that belong to FSA-ID routes or that would not update Rangetime.

11. **`cMP_value < lMP_value` case**: not handled, MRfinal = 0. This is likely a dead
    code path in practice (no test coverage in reference), but port must preserve the
    behavior.

12. **Branch B `elif` ordering vs Branch A overlap**: Branch A fires when BOTH Rangetime
    fields are None. Branch B fires when BOTH have changed AND id_mag changed. If only
    one Rangetime changed, neither A nor B fires — falls through to C/D/E/else.

---

## 17. External Dependencies

| Symbol | Module | Purpose |
|--------|--------|---------|
| `misc.C4Buy.AQfn_btc` | `cycles/misc/C4Buy.py:443` | BTC AQ value from bid/ask |
| `misc.C4Buy.AQfn_eth` | `cycles/misc/C4Buy.py:423` | ETH AQ value from bid/ask |
| `math.isnan` | stdlib `math` | NaN guard in AQnum fallback |
| `inf` | `modules/types.py` (star-import via `from ..types import *`) | `float('inf')` |
| `global_manager_core.get_MagRouteGlobal()` | `cycles/global_manager.py` | Returns dict with `TpPdLNum` key |
| `xlabels` | module global list | Candle timestamps (datetime objects) |
| `MagrouteData` | module global dict | `{'MC': int, 'MR': int}` — used inside SSRoute |
| `PrePostRange` | line 188 same file | Computes Pre/Post time window pair |
| `SingleStory` | line 174 same file | Counts positive AQ hits in time window |
| `SSRoute` | line 242 same file | Sets AQglobal route/VAnum/Xpip |
| `ResetAQGlobalPre` | line 227 same file | Returns fresh AQglobal |
| `ResetAQGlobalPost` | line 231 same file | Returns partially-preserved AQglobal |
| `FrA` (function) | line 149 same file | Returns (FrANum, NFrANum) from AQnum threshold |

Note: `FrA` is also the name of a module-level variable (line 87: `FrA = 0`). The
function `FrA` at line 149 shadows the variable name locally when called. The
AQglobal key `'FrA'` (a running sum) is distinct from both.
