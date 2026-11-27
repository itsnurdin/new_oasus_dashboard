# Atlas: cycle_state_machine

## 1. Source Location

File: `modules/cycles/__init__.py`
Line range: **4306–4665** (process() section F — the status state machine block)

Supporting read: module-globals declared at lines 25–90; process() function signature and
global declarations at lines 1965–1971; tandem-rehydration at lines 1993–2004.

---

## 2. Overview

Section F is the final block executed inside `process()` on every candle. It is a flat
sequence of thirteen `if status == N and not timeskip:` guards (one per integer 0–12).
All thirteen guards execute unconditionally each call — there is NO `elif` chaining
between them. This means a single candle can advance `status` by at most one step per
call (the new status is visible to the next guard only on the next candle).

The only exception: the Tandem-C2 rollback (statuses 3→4 and 5→4 and 6→4 and 11→4
and 12→3) re-assigns `status` within the same candle. Because the guards are evaluated
top-to-bottom with plain `if`, a rollback from `status=3` back to `status=2` (inside
the status==3 block) is NOT re-evaluated by the `status==2` block on the same candle —
the `status==2` guard was already tested (and passed over) before status==3 was entered.
Rollbacks within the same call therefore only "stick"; they are never re-evaluated.

`timeskip` freezes the state machine for candles whose timestamp falls in
`[2023-12-22 17:01:00, 2023-12-24 16:59:00]` — all thirteen guards short-circuit to
no-op for those candles.

`last_tandem` is **reset to None at line 4306** before any guard fires, so any value
written inside the section reflects only the current candle's transition.

---

## 3. Pre-conditions (set before section F)

- `status` — integer 0–12, module-global, persists across calls.
- `CROSS` — output of `cross(lastpoint, point)`; values: `False` (no cross), `1`
  (positive 2nd cross), `.1` (negative 2nd cross), `-1` (negative 1st cross), `-.1`
  (positive 1st cross). `sC = (.1, 1)` collects both 2nd-cross variants; `fC = (-.1, -1)`
  collects both 1st-cross variants.
- `C1..C6` — cycle dicts, each `{'start', 'end', 'mdh', 'mdl', 'pdh', 'pdl'}`.
  `mdl`/`mdh`/`pdl`/`pdh` are `point` dicts (keys: `macd`, `signal`, `o`, `h`, `l`,
  `c`, `i`, etc.). `default = {'start': None, 'end': None, 'mdh': {}, 'mdl': {}, 'pdh': {}, 'pdl': {}}`.
- `point` — current candle dict.
- `i` — candle index (`point['i']`).
- `xlabels` — list of datetime objects; `xlabels[i]` is the candle timestamp.
- `tracker` — `Tracker` instance (list-like), holds `Track` objects for active routes.
- `sr` — `SRManager` instance, holds SR lines and percentage helpers.
- `PdHPN` — list, cross history entries `[i, CROSS, 'C1'..'C6']`.
- `PdH2nd` — dict `{'C1':[], 'C2':[], 'C3':[], 'C4':[], 'C5':[], 'C6':[]}`, records
  2nd-cross polarity per cycle slot.
- `tandem` / `tandem_mdl` / `tandem_pdl` — tandem handoff state, consumed at the TOP
  of process() (lines 1993–2004), BEFORE section F is reached.

---

## 4. State Variables Read and Written in Section F

| Variable | Type | Init value | Read | Written |
|---|---|---|---|---|
| `status` | int | 0 | every guard | every transition (see table §5) |
| `last_tandem` | str or None | None | — | written at lines 4481, 4584, 4628 |
| `tandem` | bool | False | — | written True at line 4653 (status 12→3) |
| `tandem_mdl` | dict | {} | — | written at line 4654 |
| `tandem_pdl` | dict | {} | — | written at line 4655 |
| `C1` | dict | deepcopy(default) | all guards | mut: start/end/mdl/mdh/pdl/pdh; replaced by deepcopy on rollback |
| `C2` | dict | deepcopy(default) | status 3,4 | mut + replaced on rollback |
| `C3` | dict | deepcopy(default) | status 5,6,7 | mut + replaced on rollback |
| `C4` | dict | deepcopy(default) | status 7,8,9 | mut + replaced on rollback |
| `C5` | dict | deepcopy(default) | status 9,10,11 | mut + replaced on rollback |
| `C6` | dict | deepcopy(default) | status 11,12 | mut + replaced on rollback |
| `PdHPN` | list | [] | — | appended at every 2nd-cross transition (C1–C6) |
| `PdH2nd` | dict | all-empty-lists | read at 4463 | appended in sC transitions for C1..C5 slots; fully reset at 4656 |
| `MaxCap_number` | int | 0 | cap-guard conditions | reset to 0 at lines 4396, 4468, 4540 |
| `C3CapStart` | bool | True | cap-guard at 4392 | toggled (True↔False) at line 4398 |
| `Start_Caproute` | bool | True | — | set False at line 4566 |
| `ActiveC5_RR` | bool | False | — | set True at line 4567 |
| `MagrouteData` | dict | `{'MC':0,'MR':0}` | — | `MagrouteData['MC'] += 1` at line 4565 |
| `BBB_NNC31ST` | int | 0 | — | `+= 1` at line 4405 (NOTE: uses `=+`, not `+=`) |
| `tracker` | Tracker | [] | cap/mag guards | `tracker.addCross`, `tracker.append`, `tracker.remove`, `tracker.insert(0,...)` |
| `d_history` | list | [] | — | debug entries appended at 4318, 4403, 4474, 4559 |
| `global_manager_core` | object | singleton | — | `set_MagRouteGlobal` called at line 4558 |

---

## 5. Status Transition Table

Each row documents exactly one `if status == N and not timeskip:` block.

### status == 0 (line 4307) — "0th cross / cycle start"

Trigger: `CROSS in sC` (`.1` or `1`)

Mutations:
- `tracker.addCross(CROSS, True)` — registers the opening 2nd-cross in the tracker.
- `status = 1`
- `C1['start'] = i`
- `C1['mdl'] = point`
- `C1['pdl'] = point`

No-cross: block is skipped (no mutation).

### status == 1 (line 4316) — "C1 1st cross (pdl accumulation)"

Three branches based on `CROSS`:

**Branch A** — `CROSS == -1` (negative 1st cross — MACD crosses above signal below zero):
- `d_history.append((i, 'C1 1st'))`
- `tracker.addCross(CROSS, True)`
- `status = 2`
- `C1['mdh'] = point`
- `C1['pdh'] = point`

**Branch B** — `CROSS in sC` (another 2nd cross before the 1st cross fires — false cross reset):
- `C1['start'] = i` (re-anchor start to current candle)
- `C1['mdl'] = point`
- `C1['pdl'] = point`
- status unchanged

**Branch C** — no cross (accumulation):
- `if C1['mdl']['macd'] > point['macd']: C1['mdl'] = point` (track lowest MACD)
- `if C1['pdl']['l'] > point['l']: C1['pdl'] = point` (track lowest price low)
- status unchanged

Branch ordering: A is tested first (`elif`-chain: `if CROSS == -1` / `elif CROSS in sC` / `else`).

### status == 2 (line 4331) — "C1 2nd cross"

**Branch A** — `CROSS in sC`:
- `status = 3`
- `C1['end'] = i`
- `C2['start'] = i`
- `C2['mdl'] = point`
- `C2['pdl'] = point`
- `PdHPN.append([i, CROSS, 'C1'])`

**Branch B** — no cross (accumulation):
- `if C1['mdh']['macd'] < point['macd']: C1['mdh'] = point`
- `if C1['pdh']['h'] < point['h']: C1['pdh'] = point`

### status == 3 (line 4343) — "C2 1st cross"

Three branches:

**Branch A** — `CROSS == -1`:
- `C2['mdh'] = point`
- `C2['pdh'] = point`
- Tandem-C2 qualification check (no `PdH2nd` recording here):
  - `if C1['mdl']['macd'] < C2['mdl']['macd']`: C2 MdL is SHALLOWER than C1 — TANDEM:
    - `status = 2`
    - `C1 = deepcopy(C2)` (C2 promoted to C1)
    - `C2 = deepcopy(C1)` — NOTE: this uses the already-reassigned C1 (i.e., the old C2
      dict), so both C1 and C2 become copies of the old C2. This is the exact reference
      behaviour; the `deepcopy(C2)` on line 4356 uses the NEW C1.
    - `last_tandem` is NOT set here (only the implicit C1 reassignment acts as tandem marker).
  - `else` (C2 MdL deeper than or equal to C1 — valid C2): no mutation, status unchanged
    at 4 (status remains 3 at this point — wait: status was already 3 going in; Branch A
    fires on -1 cross, and then the `if/else` decides whether to roll back or proceed).
    When the else branch fires, `status` is unchanged (stays 3) but `C2['mdh']` and
    `C2['pdh']` are already set, and the next sC cross will advance to 4.

**Branch B** — `CROSS in sC` (another 2nd cross — C1 extends):
- `C1['end'] = i`
- `C2['start'] = i`
- `C2['mdl'] = point`
- `C2['pdl'] = point`
- `PdHPN.append([i, CROSS, 'C1'])`
- `if CROSS == 1: PdH2nd['C1'].append(1)` else `PdH2nd['C1'].append(.1)`

**Branch C** — no cross (accumulation):
- `if C2['mdl']['macd'] > point['macd']: C2['mdl'] = point`
- `if C2['pdl']['l'] > point['l']: C2['pdl'] = point`

### status == 4 (line 4372) — "C2 2nd cross"

Two branches:

**Branch A** — `CROSS in sC`:
- `status = 5`
- `C2['end'] = i`
- `C3['start'] = i`
- `C3['mdl'] = point`
- `C3['pdl'] = point`
- `PdHPN.append([i, CROSS, 'C2'])`

Then, always (regardless of CROSS value, runs for every status==4 candle):
- `tracker.append(Track(None, None, BBB_DETECTION))` (line 4380 — note: outside the
  `if CROSS in sC` branch; runs on every candle while status==4).

**Branch B** — no cross: only the unconditional BBB_DETECTION append runs.

CRITICAL NOTE on line 4380: the `tracker.append(Track(None, None, BBB_DETECTION))` is
at the same indentation as the `if CROSS in sC:` block — it is unconditional and fires
on EVERY candle while status==4, including non-cross candles. This is load-bearing
behaviour; do not move it inside the `if` branch.

### status == 5 (line 4383) — "C3 1st cross"

Three branches:

**Branch A** — `CROSS == -1`:
- `C3['mdh'] = point`
- `C3['pdh'] = point`
- C3Buy check (line 4388) — `misc.C3Buy.C3Buy(...)` called but result is discarded
  (the `None` branch is active; the open() call is commented out).
- Cap-route init guard (line 4392): fires when ALL of:
  1. `not tracker or not any(item.cycle == MISC_C4_CAP and item.data['RestartCap'] == True for item in tracker)`
  2. `xlabels[i].strftime('%Y-%m-%dT%H:%M:%S') >= "2023-07-02T17:00:00"`
  If guard passes:
  - `MaxCap_number = 0`
  - `C3CapStart = False if C3CapStart == True else True` (toggle)
  - `newid = str(uuid4()) + ":" + xlabels[i].strftime('%Y%m-%d%H-%M%S:')`
  - Call `misc.C4Buy.new_capC52mag(status, CROSS, C3, C4, sr, xlabels[i].strftime('%Y-%m-%d %H:%M:%S'), "init")`;
    if result (`captrack`) is not None: `tracker.append(Track(newid, MISC_C4_CAP, BUY_CAPACITY_ROUTE, captrack))`
  - `quadrant_check = 1 if C3['pdl']['l'] < round(sr.getPercentage(.4, True), 5) else 3 if ... < round(sr.getPercentage(.6), 5) else -1`
    (uses `round(..., 5)` — note status==7 site does NOT use round)
  - `d_history.append((i, '||||  Start with quadrant new : ' + str(quadrant_check)))`
- `BBB_NNC31ST =+ 1` — NOTE: this is `=+` (unary positive assign), NOT `+=`. This
  always sets `BBB_NNC31ST = 1`, regardless of prior value. This is a reference bug
  that must be faithfully reproduced.
- `status = 6`

**Branch B** — `CROSS in sC` (another 2nd cross — C2 extends):
- `C2['end'] = i`
- `C3['start'] = i`
- `C3['mdl'] = point`
- `C3['pdl'] = point`
- `PdHPN.append([i, CROSS, 'C2'])`
- `if CROSS == 1: PdH2nd['C2'].append(1)` else `PdH2nd['C2'].append(.1)`

**Branch C** — no cross (accumulation):
- `if C3['mdl']['macd'] > point['macd']: C3['mdl'] = point`
- `if C3['pdl']['l'] > point['l']: C3['pdl'] = point`

Branch ordering: `if CROSS == -1` / `elif CROSS in sC` / `else`.
`status = 6` is set INSIDE Branch A (after the cap-route guard), not before.

### status == 6 (line 4421) — "C3 2nd cross"

Two branches:

**Branch A** — `CROSS in sC`:
- `status = 7`
- `C3['end'] = i`
- `C4['start'] = i`
- `C4['mdl'] = point`
- `C4['pdl'] = point`
- `PdHPN.append([i, CROSS, 'C3'])`
- Twin1/Twin2 detection commented out (lines 4428–4445 — dead in reference).

**Branch B** — no cross (accumulation):
- `if C3['mdh']['macd'] < point['macd']: C3['mdh'] = point`
- `if C3['pdh']['h'] < point['h']: C3['pdh'] = point`

### status == 7 (line 4451) — "C4 1st cross (pdl range)"

Three branches:

**Branch A** — `CROSS == -1`:
- `C4['mdh'] = point`
- `C4['pdh'] = point`
- `sling.qualify(C3['mdl']['macd'], C4['mdl']['macd'])` — checks `C3_MdL >= C4_MdL`
  (C4 has deeper/equal MACD trough than C3):
  - If True (valid C4):
    - `misc.C4Buy.delay(...)` called — result captured in `delay`; if
      `delay == BUY_ON_NEXT_1ST_CROSS`: no-op (tracker open call is commented out).
    - Cap-route init guard (same structure as status==5 but uses C4 pdl):
      Same two conditions (no RestartCap track + date cutoff).
      If passes:
      - `MaxCap_number = 0`
      - `newid = str(uuid4()) + ":" + xlabels[i].strftime('%Y%m-%d%H-%M%S:')`
      - `misc.C4Buy.new_capC52mag(status, CROSS, C3, C4, sr, ..., "init")` → append
        `Track(newid, MISC_C4_CAP, BUY_CAPACITY_ROUTE, captrack)` if not None.
      - `quadrant_check` computed from `C4['pdl']['l']` vs `sr.getPercentage(.4, True)`
        and `sr.getPercentage(.6)` — NOTE: NO `round()` here (unlike status==5).
      - `d_history.append(...)`
    - `status = 8`
  - If False (C4 invalid — tandem rollback C4→C2):
    - `status = 4`
    - `last_tandem = C4_C2` (string constant `"C4C2"`)
    - `C1 = deepcopy(C3)`, `C2 = deepcopy(C4)`
    - `C3 = deepcopy(default)`, `C4 = deepcopy(default)`, `C5 = deepcopy(default)`,
      `C6 = deepcopy(default)`

**Branch B** — `CROSS in sC` (another 2nd cross — C3 extends):
- `C3['end'] = i`
- `C4['start'] = i`
- `C4['mdl'] = point`
- `C4['pdl'] = point`
- `PdHPN.append([i, CROSS, 'C3'])`
- `if CROSS == 1: PdH2nd['C3'].append(1)` else `PdH2nd['C3'].append(.1)`

**Branch C** — no cross (accumulation):
- `if C4['mdl']['macd'] > point['macd']: C4['mdl'] = point`
- `if C4['pdl']['l'] > point['l']: C4['pdl'] = point`

### status == 8 (line 4502) — "C4 2nd cross"

Two branches for CROSS, PLUS an always-run BBB check:

**Branch A** — `CROSS in sC`:
- `status = 9`
- `C4['end'] = i`
- `C5['start'] = i`
- `C5['mdl'] = point`
- `C5['pdl'] = point`
- `PdHPN.append([i, CROSS, 'C4'])`

**Branch B** — no cross (accumulation):
- `if C4['mdh']['macd'] < point['macd']: C4['mdh'] = point`
- `if C4['pdh']['h'] < point['h']: C4['pdh'] = point`

Always-run (line 4513, same indent level as the if/else — unconditional):
- `if misc.C4Buy.BBB(C4['pdl']['l'], point['c']):`
  - For each `o in orders` where `o['cycle'] == MISC_C4_IMM`:
    - `close(i, o['id'], point['c'], False, False)` — EXIT C4 BBB

The BBB close fires on every status==8 candle regardless of CROSS.

### status == 9 (line 4519) — "C5 1st cross"

Three branches:

**Branch A** — `CROSS == -1`:
- `C5['mdh'] = point`
- `C5['pdh'] = point`
- `sling.qualify(C3['mdl']['macd'], C4['mdl']['macd'], C5['mdl']['macd'])` — checks
  `C3_MdL >= C4_MdL >= C5_MdL` (descending MACD troughs):
  - If True (valid C5 → Mag-route start):
    - `status = 10`
    - Mag-route init guard: `not tracker or not any(item.cycle == MISC_C4_CAP and item.data['RestartCap'] == True for item in tracker)`
      If guard passes:
      - `MaxCap_number = 0`
      - `dataformat = {'MP': 0, 'TpPdLNum': 'C5'}`
      - Duplicate-check: `if not any(track.cycle == MISC_MAGROUTE and (track.id).split(":")[1] == xlabels[i].strftime('%Y%m-%d%H-%M%S') for track in tracker):`
        If no existing MISC_MAGROUTE track shares the same timestamp substring:
        - `idmagC5 = str(uuid4()) + ":" + xlabels[i].strftime('%Y%m-%d%H-%M%S:')`
        - Build `MAG_DATA` dict (keys: `TpPdL`, `PdHMag`, `PdLMag`, `MdHMag`,
          `MdLMag`, `Cross`, `SR`, `MP`, `CapRoute`, `typeCap`, `TpPdLData`)
        - `tracker.insert(0, Track(idmagC5, MISC_MAGROUTE, TP_ON_NEXT_2ND_CROSS, MAG_DATA))`
        - `global_manager_core.set_MagRouteGlobal({**global_manager_core.get_MagRouteGlobal(), 'TpPdLNum': "C5"})`
      - `d_history.append(...)`
      - `magObj(idmagC5, dataformat)` — creates manager object for the new mag-route track
      - `MagrouteData['MC'] += 1`
      - `Start_Caproute = False`
      - `ActiveC5_RR = True`
      - Remove all MISC_C4_CAP and MISC_CAP_BUY tracks from `tracker` (collect into
        `to_remove_tracker_C5` list, then remove each).
  - If False (C5 invalid — tandem rollback C5→C2):
    - `status = 4`
    - `last_tandem = C5_C2` (string `"C5C2"`)
    - `PdH2nd = {'C1': PdH2nd['C4'], 'C2': PdH2nd['C5'], 'C3': [], 'C4': [], 'C5': []}`
    - `C1 = deepcopy(C4)`, `C2 = deepcopy(C5)`
    - `C3 = deepcopy(default)`, `C4 = deepcopy(default)`, `C5 = deepcopy(default)`,
      `C6 = deepcopy(default)`

**Branch B** — `CROSS in sC` (another 2nd cross — C4 extends):
- `C4['end'] = i`
- `C5['start'] = i`
- `C5['mdl'] = point`
- `C5['pdl'] = point`
- `PdHPN.append([i, CROSS, 'C4'])`
- `if CROSS == 1: PdH2nd['C4'].append(1)` else `PdH2nd['C4'].append(.1)`

**Branch C** — no cross:
- `if C5['mdl']['macd'] > point['macd']: C5['mdl'] = point`
- `if C5['pdl']['l'] > point['l']: C5['pdl'] = point`

### status == 10 (line 4606) — "C5 2nd cross"

Two branches:

**Branch A** — `CROSS in sC`:
- `status = 11`
- `C5['end'] = i`
- `C6['start'] = i`
- `C6['mdl'] = point`
- `C6['pdl'] = point`
- `PdHPN.append([i, CROSS, 'C5'])`

**Branch B** — no cross (accumulation):
- `if C5['mdh']['macd'] < point['macd']: C5['mdh'] = point`
- `if C5['pdh']['h'] < point['h']: C5['pdh'] = point`

### status == 11 (line 4619) — "C6 1st cross"

Three branches:

**Branch A** — `CROSS == -1`:
- `C6['mdh'] = point`
- `C6['pdh'] = point`
- `sling.qualifyC6(C3['mdl']['macd'], C4['mdl']['macd'], C5['mdl']['macd'], C6['mdl']['macd'])` — checks `C3 >= C4 >= C5 >= C6`:
  - If True: `status = 12`
  - If False (C6 invalid — tandem rollback C6→C2):
    - `status = 4`
    - `last_tandem = C6_C2` (string `"C6C2"`)
    - `C1 = deepcopy(C5)`, `C2 = deepcopy(C6)`
    - `C3 = deepcopy(default)`, `C4 = deepcopy(default)`, `C5 = deepcopy(default)`,
      `C6 = deepcopy(default)`

**Branch B** — `CROSS in sC` (another 2nd cross — C5 extends):
- `C5['end'] = i`
- `C6['start'] = i`
- `C6['mdl'] = point`
- `C6['pdl'] = point`
- `PdHPN.append([i, CROSS, 'C5'])`
- `if CROSS == 1: PdH2nd['C5'].append(1)` else `PdH2nd['C5'].append(.1)`

**Branch C** — no cross:
- `if C6['mdl']['macd'] > point['macd']: C6['mdl'] = point`
- `if C6['pdl']['l'] > point['l']: C6['pdl'] = point`

### status == 12 (line 4650) — "C6 2nd cross → tandem handoff"

Two branches:

**Branch A** — `CROSS in sC`:
- `status = 3` (cycle complete — resets to C2-waiting state for tandem re-entry)
- `tandem = True`
- `tandem_mdl = C6['mdl']`
- `tandem_pdl = C6['pdl']`
- `PdH2nd = {'C1': [], 'C2': [], 'C3': [], 'C4': [], 'C5': [], 'C6': []}` (full reset)
- `if CROSS == 1: PdH2nd['C1'].append(1)` else `PdH2nd['C1'].append(.1)` (seed C1 slot)
- `PdHPN.append([i, CROSS, 'C6'])`
- `tandem` is NOT cleared here — it is consumed at the TOP of the NEXT call to
  `process()` (lines 1993–2004) which rehydrates C1/C2 from C5/C6 mdl/pdl, then sets
  `tandem = False` and `last_tandem = C7_C2`.

**Branch B** — no cross (accumulation):
- `if C6['mdh']['macd'] < point['macd']: C6['mdh'] = point`
- `if C6['pdh']['h'] < point['h']: C6['pdh'] = point`

---

## 6. Tandem / last_tandem Summary

| Rollback site | status before | status after | last_tandem set to | Cy promoted | Comment |
|---|---|---|---|---|---|
| Line 4354 (status==3, CROSS==-1, C2 MdL shallower than C1) | 3 | 2 | not set | C2→C1; C2=copy(new C1) | Implicit tandem; no last_tandem write |
| Line 4477–4487 (status==7, sling.qualify False) | 7 | 4 | `C4_C2` | C3→C1, C4→C2 | C3..C6 reset to default |
| Line 4583–4591 (status==9, sling.qualify False) | 9 | 4 | `C5_C2` | C4→C1, C5→C2 | PdH2nd partially recycled; C3..C6 reset |
| Line 4627–4635 (status==11, qualifyC6 False) | 11 | 4 | `C6_C2` | C5→C1, C6→C2 | C3..C6 reset to default |
| Line 4652–4660 (status==12, CROSS in sC) | 12 | 3 | not set (tandem=True for next call) | deferred to next process() call | Sets tandem=True; `C7_C2` is assigned in next call at line 2004 |

---

## 7. MaxCap_number and Cap-Route Init Events

`MaxCap_number` is reset to `0` at three sites in section F (lines 4396, 4468, 4540).
These three sites share the same guard logic:

```
(not tracker or not any(item.cycle == MISC_C4_CAP and item.data['RestartCap'] == True for item in tracker))
AND xlabels[i].strftime('%Y-%m-%dT%H:%M:%S') >= "2023-07-02T17:00:00"
```

The guard is: "no tracker track exists with cycle==MISC_C4_CAP that also has
`data['RestartCap'] == True`" AND candle is on or after the date cutoff.

When the guard fires:
- At **status==5** (C3 1st cross, CROSS==-1, line 4392): creates a MISC_C4_CAP cap-route
  track and toggles `C3CapStart`.
- At **status==7** (C4 1st cross, CROSS==-1, sling.qualify True, line 4466): creates a
  MISC_C4_CAP cap-route track (same call, different inputs).
- At **status==9** (C5 1st cross, CROSS==-1, sling.qualify True, line 4539): resets
  MaxCap_number and starts a MISC_MAGROUTE track (mag-route, not cap-route).

`MaxCap_number` itself is not incremented within section F — increments occur in the
tracker-processing loop (section B/C of process(), lines ~2000–3400), which runs BEFORE
section F each call.

---

## 8. Mag-Route Start (status==9 cap guard detail)

When the mag-route init fires (status==9, CROSS==-1, sling.qualify True, cap guard True):

1. Duplicate timestamp guard: checks existing MISC_MAGROUTE tracks in `tracker` for
   `(track.id).split(":")[1] == xlabels[i].strftime('%Y%m-%d%H-%M%S')`. If none match:
   - `idmagC5 = str(uuid4()) + ":" + xlabels[i].strftime('%Y%m-%d%H-%M%S:')`
   - Builds `MAG_DATA` with `TpPdL={'C5_New': {'fn': C5['pdl']['l'], 'magbuy': 1}}`,
     price/macd extrema seeded from `point`, `SR=sr`, `MP=0`,
     `TpPdLData={'TpPdL': "C5", 'type': 'Init', 'time': xlabels[i].strftime('%Y-%m-%d %H:%M:%S')}`.
   - `tracker.insert(0, Track(idmagC5, MISC_MAGROUTE, TP_ON_NEXT_2ND_CROSS, MAG_DATA))`
   - `global_manager_core.set_MagRouteGlobal({**global_manager_core.get_MagRouteGlobal(), 'TpPdLNum': "C5"})`
2. `magObj(idmagC5, {'MP': 0, 'TpPdLNum': 'C5'})` — creates a manager object for the track.
3. `MagrouteData['MC'] += 1`
4. `Start_Caproute = False`
5. `ActiveC5_RR = True`
6. All MISC_C4_CAP and MISC_CAP_BUY tracks are removed from `tracker`.

Note: `idmagC5` is referenced in both the duplicate guard check AND `magObj()` call. If
the duplicate guard prevents creation, `idmagC5` retains whatever value it had before
(possibly from a prior candle's execution scope). `magObj` is called with this potentially
stale `idmagC5`. This is reference behaviour — port exactly.

---

## 9. Exclusion Edges (System-B / AQ-pass — do NOT port)

Section F itself (4307–4665) does NOT contain any AQ-pass logic. The AQ-pass block runs
earlier in process() at lines 3468–4106. The System-B exclusion does not intersect section F.

The `MRCEnd` function (1928–1962) is NOT called from section F; its status==7/9 call sites
are in the tracker-processing loop (section B, ~lines 3347/3364/3370), not here.

---

## 10. External Dependencies Called from Section F

| Call site | Function | Module | Purpose |
|---|---|---|---|
| 4309, 4319 | `tracker.addCross(CROSS, True)` | `types.Tracker` | Register cross in tracker cross-counter |
| 4388 | `misc.C3Buy.C3Buy(PdH2nd, C3pdl, C2pdl, C1pdl, sr)` | `misc/C3Buy.py` | C3Buy qualification check; result discarded (no-op branch active) |
| 4401, 4472 | `misc.C4Buy.new_capC52mag(status, CROSS, C3, C4, sr, timestr, "init")` | `misc/C4Buy.py:378` | Build cap-route data dict; returns None or cap-track data |
| 4402, 4473 | `sr.getPercentage(0.4, True)` / `sr.getPercentage(0.6)` | `types.SRManager` | SR line percentage thresholds for quadrant check |
| 4463 | `misc.C4Buy.delay(point['c'], CPdH(...), CPdL(...), PdH2nd, C4pdl, sr)` | `misc/C4Buy.py` | Delay buy classification; result checked vs BUY_ON_NEXT_1ST_CROSS |
| 4462, 4523 | `sling.qualify(C3mdl, C4mdl[, C5mdl])` | `cycles/sling/__init__.py:12` | `C3_MdL >= C4_MdL [>= C5_MdL]`; validates C4/C5 |
| 4624 | `sling.qualifyC6(C3mdl, C4mdl, C5mdl, C6mdl)` | `cycles/sling/__init__.py:15` | `C3 >= C4 >= C5 >= C6`; validates C6 |
| 4513 | `misc.C4Buy.BBB(C4pdl, point['c'])` | `misc/C4Buy.py` | BBB (boundary-breach-back) check for C4 IMM close |
| 4516 | `close(i, o['id'], point['c'], False, False)` | `dummy.py:59` | Exit C4 IMM order |
| 4557 | `tracker.insert(0, Track(idmagC5, MISC_MAGROUTE, TP_ON_NEXT_2ND_CROSS, MAG_DATA))` | `types.Track` | Insert mag-route track at position 0 |
| 4558 | `global_manager_core.set_MagRouteGlobal(...)` | `cycles/global_manager.py:71` | Update TpPdLNum in global manager |
| 4560 | `magObj(idmagC5, dataformat)` | `__init__.py:1679` | Create manager object for mag-route |
| 4580 | `tracker.remove(j)` | `types.Tracker` | Remove stale cap/mag tracks |

Helper functions (from `types.py`, imported via `from ..types import *`):
- `CPdH(C1, C2, C3)` — returns the cycle dict with the highest `pdh['h']` among given args.
- `CPdL(C1, C2, C3, C4)` — returns the cycle dict with the lowest `pdl['l']`.
- `deepcopy` — from `copy`, used for all rollback assignments.

---

## 11. Faithful-Port Risks

1. **Flat if-chain, not elif**: All thirteen `if status == N and not timeskip:` guards are
   independent `if` statements. A rollback that changes `status` to a lower value within
   one guard will NOT be re-evaluated by the earlier guard on the same candle. Port as
   thirteen separate `if` statements — do NOT collapse into `elif`.

2. **BBB_DETECTION append at status==4 is unconditional** (line 4380). It runs on every
   candle with status==4, not just on cross candles. Do not place it inside the
   `if CROSS in sC:` branch.

3. **BBB close at status==8 is unconditional** (line 4513). Runs on every status==8
   candle. Do not place inside the CROSS branch.

4. **`BBB_NNC31ST =+ 1` is unary-positive assign, not `+=`** (line 4405). Always sets
   to 1. Port exactly as written even though it appears to be a typo.

5. **`last_tandem = None` at line 4306** fires unconditionally BEFORE any guard, resetting
   whatever value section B/C may have written. Port this reset before the first guard.

6. **status==3 Tandem-C2 double-deepcopy**: after `C1 = deepcopy(C2)`, the subsequent
   `C2 = deepcopy(C1)` uses the ALREADY-UPDATED C1 (the old C2). Both C1 and C2 end up
   as copies of the old C2 dict. This is exact reference behaviour at lines 4355–4356.

7. **`uuid4()` sites** (lines 4399, 4470, 4544): each fires a fresh uuid4 when the guard
   condition is met. The uuid is not stored globally; the `mc_id` column for these tracks
   is `str(uuid4()) + ":" + xlabels[i].strftime('%Y%m-%d%H-%M%S:')`. Byte-identical
   output requires skipping uuid comparison in parity checks (per global FACTS).

8. **`idmagC5` scope at status==9** (line 4543–4560): `idmagC5` is assigned inside the
   inner `if not any(...)` guard. If that guard fails (duplicate timestamp), `idmagC5` is
   undefined within this invocation (or retains a stale outer-scope value). `magObj` at
   line 4560 is called outside that inner guard, so it will use whatever `idmagC5` value
   is in scope. This is reference behaviour and must be preserved exactly.

9. **`tracker.insert(0, ...)` for MISC_MAGROUTE** (line 4557): the mag-route track is
   inserted at index 0 (front), not appended. Order matters for downstream tracker
   iteration.

10. **`getPercentage` rounding difference**: status==5 cap guard calls
    `round(sr.getPercentage(.4, True), 5)` and `round(sr.getPercentage(.6), 5)` for the
    quadrant check (line 4402), while status==7 cap guard calls the same methods without
    `round()` (line 4473). Port both sites exactly as written.

11. **`timeskip` window** (`2023-12-22 17:01:00` to `2023-12-24 16:59:00`): all thirteen
    guards short-circuit. This is a hardcoded constant that must survive the port.

12. **Tandem handoff across process() calls**: `tandem=True` set at status==12 is
    consumed at the VERY TOP of the next `process()` call (lines 1993–2004), which
    promotes C5→C1, builds C2 from `tandem_mdl`/`tandem_pdl`, then sets
    `last_tandem = C7_C2`. Section F of the cycle-completion call does NOT set
    `last_tandem`; the next call's preamble does.

13. **PdH2nd recycling at C5 rollback** (line 4585): C4→C1, C5→C2, then
    `PdH2nd = {'C1': PdH2nd['C4'], 'C2': PdH2nd['C5'], 'C3': [], ...}`. The old C4/C5
    lists are carried forward to C1/C2 slots. The C6_C2 rollback (line 4630) does NOT
    recycle PdH2nd (PdH2nd is left unchanged at that site).

---

## 12. Constants Referenced (from `modules/types.py`)

| Name | Value |
|---|---|
| `sC` | `(.1, 1)` — set of 2nd-cross CROSS values |
| `fC` | `(-.1, -1)` — set of 1st-cross CROSS values (not directly used in section F) |
| `MISC_C4_CAP` | `("(MISC.) C4 CAP", False)` — TrackCycle tuple |
| `MISC_CAP_BUY` | `("(MISC.) CAP BUY", False)` |
| `MISC_MAGROUTE` | `("(MISC.) MAG ROUTE", False)` |
| `MISC_C4_IMM` | `("(MISC.) C4 IMM", False)` |
| `BUY_CAPACITY_ROUTE` | `TrackEnum(0x34, None, sc=1)` |
| `TP_ON_NEXT_2ND_CROSS` | `TrackEnum(0x40, None, sc=1)` |
| `BBB_DETECTION` | `TrackEnum(0x33, None)` |
| `BUY_ON_NEXT_1ST_CROSS` | `TrackEnum(0x2a, BUY, nc=1)` |
| `C4_C2` | `"C4C2"` |
| `C5_C2` | `"C5C2"` |
| `C6_C2` | `"C6C2"` |
| `C7_C2` | `"C7C2"` (set in process() preamble, not section F) |
| `default` | `{'start': None, 'end': None, 'mdh': {}, 'mdl': {}, 'pdh': {}, 'pdl': {}}` |
