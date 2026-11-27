# PORT-SPEC: helpers_time_window

**Region:** `helpers_time_window`
**Source file:** `reference_main_crypto2/modules/cycles/__init__.py`
**Exact line ranges:** 174–234 (function definitions) + call sites at 3579, 3586, 3601, 3609

---

## 1. Module-level global state (context)

Declared at lines 79–89 (module init, before any function definitions):

```
AQglobal = {
    'PostAQ': {"Rangetime": None, "Num": 0},
    'PreAQ':  {"Rangetime": None, "Num": 0},
    'cMC': None, 'cMR': None, 'route': None, 'VAnum': None,
    'Xpip': 0, 'VA2Check': True,
    'FrA': 0, 'SvA': {'VA': 0, 'Fpfa': 0},
    'FpfaNum': 0, 'pfaNum': 0, 'FpFaValue': 0,
    'cCycle': None, 'Set25AQ': 0, 'GTAtype': None,
    'GTA': {'single': 0, 'set': 0}
}
XXAQPpre  = 0          # legacy counters (unused in live path, see §dead-code note)
XXAQPpost = 0
XXAQP     = {'Pre': [], 'Post': []}
```

`AQglobal` is a **module-level mutable dict** (not a function argument).
`ResetAQGlobalPre` / `ResetAQGlobalPost` return a *new* dict; the caller must
re-assign `AQglobal = Reset*(...)` to apply the reset.

---

## 2. Function: `PrePostRange(i)` — lines 188–225

### Signature
```python
def PrePostRange(i):
    # i: integer index into module-global xlabels list
    # Returns: (PreAQRangetimeTmp, PostAQRangetimeTmp)
    #   each is either None or a 2-element list [datetime, datetime]
```

### Purpose
Given the candle index `i`, determine which calendar-day "Pre" window
(17:00 the previous evening → 01:00 the current morning) and "Post" window
(01:00 → 17:00 the current day) the candle falls into, expressed as
`[start_datetime, end_datetime]` pairs.

### Inputs
- `xlabels[i]` — module-global list of candle `datetime` objects (tz-naive after
  stripping in `SingleStory`; here they are used *with* strftime string comparison).
- `timedelta`, `datetime` — standard library.

### Local variables derived from `xlabels[i]`
```
Currentdate = xlabels[i]                         # the candle's datetime
Prevdate    = Currentdate - timedelta(days=1)    # yesterday
Nextdate    = Currentdate + timedelta(days=1)    # tomorrow
Cday = Currentdate.strftime('%Y-%m-%d')          # e.g. "2025-06-01"
Pday = Prevdate.strftime('%Y-%m-%d')
Nday = Nextdate.strftime('%Y-%m-%d')
```

### Branch logic (exact string comparisons via strftime, NOT datetime arithmetic)

All comparisons are string-based: `xlabels[i].strftime("%Y-%m-%d %H:%M:%S")` is
compared to assembled strings like `Cday+" 17:00:00"`.

**Branch 1 (lines 197–204): "evening" candle — 17:00 today → 01:00 tomorrow**
```
if xlabels[i] >= Cday+" 17:00:00"  AND  xlabels[i] <= Nday+" 01:00:00":
    PreAQtimeRange  = [datetime(Cday + " 17:00:00"), datetime(Nday + " 01:00:00")]
    PostAQtimeRange = [datetime(Nday + " 01:00:00"), datetime(Nday + " 17:00:00")]
```
This covers timestamps from 17:00:00 on the current day through 01:00:00 on the next day
(inclusive on both ends due to `>=` / `<=`).

**Branch 2 (lines 207–210): "early morning" candle — 17:00 yesterday → 01:00 today**
```
elif xlabels[i] >= Pday+" 17:00:00"  AND  xlabels[i] <= Cday+" 01:00:00":
    PreAQtimeRange  = [datetime(Pday + " 17:00:00"), datetime(Cday + " 01:00:00")]
    PostAQtimeRange = [datetime(Cday + " 01:00:00"), datetime(Cday + " 17:00:00")]
```
Covers 17:00 yesterday through 01:00 today.

**Branch 3 (lines 213–216): "daytime" candle — 01:00 → 17:00 today**
```
elif xlabels[i] <= Cday+" 17:00:00"  AND  xlabels[i] >= Cday+" 01:00:00":
    PreAQtimeRange  = [datetime(Pday + " 17:00:00"), datetime(Cday + " 01:00:00")]
    PostAQtimeRange = [datetime(Cday + " 01:00:00"), datetime(Cday + " 17:00:00")]
```
Covers 01:00 through 17:00 on the current day.
Note: branches 2 and 3 produce *identical* range values. The distinction is purely
which `elif` triggered.

**Fall-through (no branch matched):** Both `PreAQtimeRange` and `PostAQtimeRange`
remain `None` (initialized to `None` at lines 195–196). This can occur when a
timestamp sits exactly at a boundary that satisfies none of the three conditions
(e.g., exactly midnight 00:00:00 on a fresh day before the 17:00 window starts —
though in practice M1 candles in the 17:00–01:00 window always hit branch 1 or 2).

### Returns
```python
return PreAQRangetimeTmp, PostAQRangetimeTmp
# each: None  OR  [datetime_start, datetime_end]
```
The returned pair is stored in LOCAL variables (`PreAQRangetimeTmp`,
`PostAQRangetimeTmp`) at the call site; `AQglobal` is NOT modified by this function.

### Datetime parsing format
All `datetime.strptime` calls use format `'%Y-%m-%d %H:%M:%S'`. The resulting
`datetime` objects are tz-naive.

### AQglobal keys touched
None. Pure computation; no side effects on `AQglobal` or any other global.

---

## 3. Function: `SingleStory(CurrentTimestamp, PreTime, PostTime, AQnum)` — lines 174–185

### Signature
```python
def SingleStory(CurrentTimestamp, PreTime, PostTime, AQnum):
    # CurrentTimestamp: datetime (may carry tzinfo)
    # PreTime:   2-element list [datetime, datetime], or None
    # PostTime:  2-element list [datetime, datetime], or None
    # AQnum:     numeric (int or float); the current AQ count/score
    # Returns:   (AQprenum, AQpostnum)  — both int, each 0 or 1
```

### Purpose
Determines whether the current candle's timestamp falls inside the Pre-AQ or Post-AQ
time window AND whether `AQnum > 0`. Returns a (0-or-1, 0-or-1) pair that is *summed*
into `AQglobal['PreAQ']['Num']` / `AQglobal['PostAQ']['Num']` at the call site.

### tz stripping
```python
original_datetime = CurrentTimestamp
CurrentTimestamp  = original_datetime.replace(tzinfo=None)   # line 178
```
Any timezone info on the input `datetime` is unconditionally stripped before
comparison. The comparison datetimes produced by `PrePostRange` are already tz-naive.

### Branch logic
```
if CurrentTimestamp > PreTime[0]  AND  CurrentTimestamp < PreTime[1]:   # STRICT < >
    if AQnum > 0:
        AQprenum += 1          # becomes 1
elif CurrentTimestamp > PostTime[0]  AND  CurrentTimestamp < PostTime[1]: # STRICT < >
    if AQnum > 0:
        AQpostnum += 1         # becomes 1
# else: both stay 0
```

Critical: comparisons are **strict** (`>` / `<`), NOT `>=` / `<=`.
A candle whose timestamp equals exactly a window boundary returns (0, 0).

`AQprenum` and `AQpostnum` are initialized to 0 at lines 175–176 and not touched
outside the `if AQnum > 0` guard. So both outputs are always in {0, 1}.

Only one of the two can be 1 in a single call (mutually exclusive `if/elif`).

### Returns
```python
return AQprenum, AQpostnum   # tuple (int, int) — each 0 or 1
```

### AQglobal keys touched
None directly. The caller (line 3586) accumulates the result into `AQglobal`.

### Dead-code note
The original module-level `XXAQPpre` / `XXAQPpost` / `XXAQP` globals (lines 81–83)
and the old `SingleStory` signature at line 92 (commented out) are vestigial. The
live path never increments those globals; `SingleStory` has no `global` declaration
and touches no module-level state.

---

## 4. Function: `ResetAQGlobalPre(CurrentTime, MR)` — lines 227–229

### Signature
```python
def ResetAQGlobalPre(CurrentTime, MR):
    # CurrentTime: str (HH:MM:SS format, passed as xlabels[i].strftime('%H:%M:%S'))
    # MR:          numeric (o['data']['MRnum'])
    # Returns:     new AQglobal dict (FULL reset of ALL keys)
```

### Behavior
Returns a brand-new dict with **all** keys reset to their initial values (identical
to the module-init value of `AQglobal` at line 79). Neither `CurrentTime` nor `MR`
are used inside the function body; they are accepted but ignored.

```python
AQglobalReset = {
    'PostAQ': {"Rangetime": None, "Num": 0},
    'PreAQ':  {"Rangetime": None, "Num": 0},
    'cMC': None, 'cMR': None, 'route': None, 'VAnum': None,
    'Xpip': 0, 'VA2Check': True,
    'FrA': 0, 'SvA': {'VA': 0, 'Fpfa': 0},
    'FpfaNum': 0, 'pfaNum': 0, 'FpFaValue': 0,
    'cCycle': None, 'Set25AQ': 0, 'GTAtype': None,
    'GTA': {'single': 0, 'set': 0}
}
return AQglobalReset
```

**PreAQ.Rangetime** → `None`, **PreAQ.Num** → `0`
**PostAQ.Rangetime** → `None`, **PostAQ.Num** → `0`
All other keys reset to zero / None / True as shown.

### AQglobal keys WRITTEN (via caller re-assignment)
All keys. After `AQglobal = ResetAQGlobalPre(...)`, the caller typically
immediately sets:
```python
AQglobal['PreAQ']['Rangetime']  = PreAQRangetimeTmp
AQglobal['PostAQ']['Rangetime'] = PostAQRangetimeTmp
AQglobal['GTAtype'] = "GVA-ResetPost"
AQglobal["cCycle"]  = "GVA"
```
(lines 3602–3605)

---

## 5. Function: `ResetAQGlobalPost(CurrentTime, MR)` — lines 231–233

### Signature
```python
def ResetAQGlobalPost(CurrentTime, MR):
    # CurrentTime: str (unused in body)
    # MR:          numeric (unused in body)
    # Returns:     new AQglobal dict (PARTIAL reset — PreAQ/PostAQ windows PRESERVED)
```

### Behavior
Returns a new dict that is a **partial** reset: `PreAQ` and `PostAQ` sub-dicts
(both `Rangetime` and `Num`) are **copied from the current `AQglobal`**, while all
other keys are reset to zero / None / True.

```python
AQglobalReset = {
    'PostAQ': AQglobal['PostAQ'],   # REFERENCE to existing dict — see risk note
    'PreAQ':  AQglobal['PreAQ'],    # REFERENCE to existing dict — see risk note
    'cMC': None, 'cMR': None, 'route': None, 'VAnum': None,
    'Xpip': 0, 'VA2Check': True,
    'FrA': 0, 'SvA': {'VA': 0, 'Fpfa': 0},
    'FpfaNum': 0, 'pfaNum': 0, 'FpFaValue': 0,
    'cCycle': None, 'Set25AQ': 0, 'GTAtype': None,
    'GTA': {'single': 0, 'set': 0}
}
return AQglobalReset
```

Key distinction from `ResetAQGlobalPre`: the `PreAQ` and `PostAQ` entries are the
**same dict objects** from `AQglobal` (aliased, not copied). Any subsequent mutation
of `AQglobal['PreAQ']` or `AQglobal['PostAQ']` after the reset will mutate the
same objects carried over into the new dict.

### AQglobal keys WRITTEN (via caller re-assignment)
After `AQglobal = ResetAQGlobalPost(...)`, the caller at line 3610–3612 sets:
```python
SSRoute(i, AQnum, o['data']['id_mag'], o['data']['MRnum'])  # may mutate AQglobal further
AQglobal["cCycle"]  = "VA"
AQglobal['GTAtype'] = "GVA-ResetPre"
```

---

## 6. Call site in the AQ pass — lines 3579–3613

Context: this block executes inside the per-order loop of the AQ pass, for each
`o` in `TPAction` where `orders is not None`. `AQnum` has already been computed
from the order's AQ score.

### Step A — compute range (line 3579, always called)
```python
PreAQRangetimeTmp, PostAQRangetimeTmp = PrePostRange(i)
```
This is called unconditionally for every qualifying order in every candle.

### Step B — accumulate window counters (line 3586, always called)
```python
AQglobal['PreAQ']['Num'], AQglobal['PostAQ']['Num'] = [
    sum(x) for x in zip(
        (AQglobal['PreAQ']['Num'], AQglobal['PostAQ']['Num']),
        SingleStory(
            xlabels[i],
            PreAQRangetimeTmp  if AQglobal['PreAQ']['Rangetime']  is None else AQglobal['PreAQ']['Rangetime'],
            PostAQRangetimeTmp if AQglobal['PostAQ']['Rangetime'] is None else AQglobal['PostAQ']['Rangetime'],
            AQnum
        )
    )
]
```
Effective logic:
- If `AQglobal['PreAQ']['Rangetime']` is not yet set (None), use the freshly
  computed `PreAQRangetimeTmp` for the window bounds.
- Once `Rangetime` is set (non-None), it is **sticky** — subsequent candles within
  the same MC continue accumulating against the *original* window, even if
  `PrePostRange(i)` would now return different bounds.
- `AQglobal['PreAQ']['Num']` and `['PostAQ']['Num']` grow monotonically (each call
  adds 0 or 1) over the lifetime of a single MC.

### Step C — FSA-ID guard (line 3588)
```python
if 'FSA-ID' not in o_route:
```
The Rangetime assignment and Reset calls are skipped entirely when the order route
contains the substring `'FSA-ID'`. The Num counters (Step B) are still updated even
for FSA-ID routes.

### Step D — first-time Rangetime assignment (lines 3589–3595)
```python
if AQglobal['PreAQ']['Rangetime'] is None and AQglobal['PostAQ']['Rangetime'] is None:
    AQglobal['PreAQ']['Rangetime']  = PreAQRangetimeTmp
    AQglobal['PostAQ']['Rangetime'] = PostAQRangetimeTmp
    SSRoute(...)
    AQglobal['cCycle'] = 'VA' if AQglobal['VAnum'] in (1,2) and AQglobal["Xpip"] >= 5 else "Fpfa"
    AQglobal['GTAtype'] = "GVA-ResetPre" if (candle in PreAQ window) else f"Xpip-{route}" if VAnum in (1,2) else "TBD"
```
Runs only on the very first qualifying order for this MC.

### Step E — MC-change full reset (lines 3598–3606)
```python
if (AQglobal['PreAQ']['Rangetime'] != PreAQRangetimeTmp and
    AQglobal['PostAQ']['Rangetime'] != PostAQRangetimeTmp) and
   o['data']['id_mag'] != AQglobal['cMC']:
    AQglobal = ResetAQGlobalPre(xlabels[i].strftime('%H:%M:%S'), o['data']['MRnum'])
    AQglobal['PreAQ']['Rangetime']  = PreAQRangetimeTmp
    AQglobal['PostAQ']['Rangetime'] = PostAQRangetimeTmp
    AQglobal['GTAtype'] = "GVA-ResetPost"
    AQglobal["cCycle"]  = "GVA"
```
Triggered when the candle has moved into a new trading day window AND a new MC has
started. Fully resets all AQglobal state, then immediately restores the new window.

### Step F — same-MC pre-window reset (lines 3607–3612)
```python
elif (candle in PreAQ window):
    AQglobal = ResetAQGlobalPost(xlabels[i].strftime('%H:%M:%S'), o['data']['MRnum'])
    SSRoute(i, AQnum, o['data']['id_mag'], o['data']['MRnum'])
    AQglobal["cCycle"]  = "VA"
    AQglobal['GTAtype'] = "GVA-ResetPre"
```
Triggered when a new candle lands inside the PreAQ (17:00–01:00) window while
the existing Rangetime is still the *old* day's window, even though the MC ID
has NOT changed. Uses the partial reset (preserving PreAQ/PostAQ sub-dicts).

---

## 7. AQglobal keys touched by this region

| Key | Read | Written |
|-----|------|---------|
| `PreAQ.Rangetime` | yes (sticky check) | yes (first assignment + after reset) |
| `PreAQ.Num` | yes (accumulated) | yes (incremented each call) |
| `PostAQ.Rangetime` | yes (sticky check) | yes (first assignment + after reset) |
| `PostAQ.Num` | yes (accumulated) | yes (incremented each call) |
| `cMC` | yes (MC-change guard) | yes (via ResetAQGlobalPre, cleared to None) |
| `cMR` | no direct read in this region | yes (via Reset*, cleared to None) |
| `route` | no direct read | yes (via Reset*, cleared to None) |
| `VAnum` | yes (cCycle classification) | yes (via Reset*, cleared to None) |
| `Xpip` | yes (cCycle classification) | yes (via Reset*, cleared to 0) |
| `VA2Check` | no direct read | yes (via Reset*, set to True) |
| `FrA` | no direct read | yes (via Reset*, cleared to 0) |
| `SvA` | no direct read | yes (via Reset*, cleared to {VA:0,Fpfa:0}) |
| `FpfaNum` | no direct read | yes (via Reset*, cleared to 0) |
| `pfaNum` | no direct read | yes (via Reset*, cleared to 0) |
| `FpFaValue` | no direct read | yes (via Reset*, cleared to 0) |
| `cCycle` | no direct read | yes (set to 'VA'/'Fpfa'/'GVA' after reset) |
| `Set25AQ` | no direct read | yes (via Reset*, cleared to 0) |
| `GTAtype` | yes (GVA-PostAQ branch guard) | yes (set to various string literals) |
| `GTA` | no direct read | yes (via Reset*, cleared to {single:0,set:0}) |

### Other state read (not written) in this region
- `xlabels[i]` — module-global candle datetime list (read-only here)
- `o['data']['id_mag']` — current MC id (used in MC-change check)
- `o['data']['MRnum']` — current MR number (passed to Reset* but ignored inside)
- `o_route` — order route string (FSA-ID guard)
- `AQnum` — order AQ score (passed to SingleStory, used in cCycle classification)

---

## 8. Faithful-port risks

1. **String-based boundary comparison in PrePostRange**: comparisons use
   `strftime("%Y-%m-%d %H:%M:%S")` string ordering, not `datetime` ordering.
   These are equivalent for ISO-format strings, but the port must reproduce
   the exact comparison form (string, not `datetime`) to handle any edge case
   where tzinfo remains attached (which would not affect strftime output but
   would affect direct datetime comparison).

2. **Strict vs. inclusive boundaries in SingleStory**: `>` / `<` (strict) means
   a candle timestamp exactly at 17:00:00 or 01:00:00 returns (0, 0).
   `PrePostRange` uses `>=` / `<=` for its own branching, so a 17:00:00 candle
   enters branch 1, but `SingleStory` will then return (0, 0) because the
   strict inner check fails.

3. **Branch 2 vs. Branch 3 in PrePostRange produce identical outputs**: both
   return the same `(Pday 17:00 → Cday 01:00, Cday 01:00 → Cday 17:00)` pair.
   The ordering of the three `if/elif/elif` clauses therefore does not affect
   the returned values for the two-branch overlap zone. This is intentional; do
   not attempt to de-duplicate.

4. **Fall-through → None pair**: if the timestamp matches none of the three
   branches (theoretically at midnight 00:00:00 between the `<= Nday 01:00:00`
   and `>= Pday 17:00:00` windows — practically impossible with M1 candles, but
   possible with coarser timeframes), `PrePostRange` returns `(None, None)`.
   `SingleStory` would then crash with `TypeError` on `PreTime[0]` if called
   with a `None` window. The call site at line 3586 does not guard against this;
   the reference assumes the input data never generates such a timestamp.

5. **Sticky Rangetime**: once `AQglobal['PreAQ']['Rangetime']` is set, subsequent
   calls to `SingleStory` use the *stored* value, not the fresh `PrePostRange`
   output. A port must replicate this: the temporary values from `PrePostRange`
   are only used as the window argument if the stored `Rangetime` is None.

6. **Reference aliasing in ResetAQGlobalPost**: the `PostAQ` and `PreAQ` entries
   in the returned dict are the *same objects* as in the current `AQglobal`.
   After the caller does `AQglobal = ResetAQGlobalPost(...)`, the old and new
   `AQglobal['PreAQ']` point to the same dict. If the port uses `copy.copy` or
   `copy.deepcopy` here, behavior diverges (the aliasing is load-bearing when
   `SSRoute` subsequently mutates `AQglobal['PreAQ']`).

7. **Parameters CurrentTime and MR are unused**: both Reset* functions accept
   two arguments but do not use them. The port must still accept (and ignore)
   them to match the call signature.

8. **Module-global `AQglobal` re-assignment**: the reference uses `global`
   implicitly through module scope. A faithful port must ensure that
   `ResetAQGlobalPre` / `ResetAQGlobalPost` return a new dict and that the caller
   replaces the module-level reference. If the port encapsulates `AQglobal` inside
   a class or closure, the re-assignment semantics must be preserved.

---

## 9. External dependencies called by this region

| Name | Purpose |
|------|---------|
| `xlabels` | Module-global list of candle `datetime` objects (source of `i`-indexed timestamps) |
| `timedelta` | `datetime.timedelta` — used to compute `Prevdate`/`Nextdate` in `PrePostRange` |
| `datetime.strptime` | Parses assembled date-time strings inside `PrePostRange` |
| `SSRoute(i, AQnum, id_mag, MRnum)` | Called after Rangetime is first assigned (Step D) and after `ResetAQGlobalPost` (Step F); writes `AQglobal.route`, `VAnum`, etc. — defined elsewhere in the module, NOT part of this region |

---

## 10. String literals preserved exactly (incl. potential typos)

These string literals appear verbatim in the reference and must be reproduced
exactly in any output dict or comparison:

- `"GVA-ResetPre"` — GTAtype value set at lines 3595, 3612
- `"GVA-ResetPost"` — GTAtype value set at line 3604
- `"GVA-PostAQ"` — GTAtype value set at line 3618
- `"GVA"` — cCycle value set at line 3605
- `"VA"` — cCycle value set at lines 3593, 3611
- `"Fpfa"` — cCycle value set at lines 3593, 3623
- `"TBD"` — GTAtype fallback at line 3595
- Format string `f"Xpip-{AQglobal['route']}"` — GTAtype at line 3595
- Format string `'%Y-%m-%d %H:%M:%S'` — strptime/strftime format
- `'%Y-%m-%d'` — date-only strftime format
- Boundary time strings: `" 17:00:00"`, `" 01:00:00"` (note leading space, concatenated with day string)
