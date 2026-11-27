# PORT-SPEC: indicators
## Source
- File: `reference_main_crypto2/modules/base_indicator.py`
- Lines: 1–307 (full file)
- Status: READ-ONLY golden spec — never edit

---

## 1. Module-Level Globals (EMAState)

These three names are the ONLY persistent state for the EMA/MACD computation.
They live at module scope and are mutated by `ema()` as a one-way latch.

| Name | Initial value | Type after first set |
|------|---------------|----------------------|
| `intial_sma` | `True` | `bool` (flips to `False` once, never back) |
| `latest_ema12` | `None` | `float` |
| `latest_ema26` | `None` | `float` |

Two additional module-level names (`signal = []`, `macd = []`) are declared but are
NEVER used inside the live code — they exist as stubs from earlier prototyping.
Do NOT port them as meaningful state; they shadow the function names in the module
namespace at import time, but the active functions redefine those names inside the
module so callers reach the functions when called via `base_indicator.signal(...)`.

**CRITICAL:** In the clean-architecture port these three globals MUST be isolated per
engine instance (not at Python module scope) to avoid cross-pair contamination.
The reference runs them at module scope because each process/thread handles one pair
at a time. In new_main_crypto they must become fields of an `EMAState` dataclass
(or equivalent) owned by `CycleEngine`.

---

## 2. Public Functions

### 2.1 `sma(data, length, key='c') -> float`
Lines 16–22.

- Reverses `data` in-place (via `list(reversed(data))`), sums the first `length`
  elements using `key`, divides by `length`.
- Pure function — reads no globals, mutates nothing.
- **Argument contract:** `data` is a list of dicts; each dict must have `key` (default
  `'c'`). The reversal means `data[-1]` (most recent candle) is `rev_data[0]`, so
  `sma` averages the last `length` candles of the input slice.

### 2.2 `ema(data, length, key='c') -> float`
Lines 38–85. The keystone function.

Reads and writes globals: `latest_ema12`, `latest_ema26`, `intial_sma`.

**Branch structure (exact, order-sensitive):**

```
ema(data, length, key):
    multiplier = 2 / (length + 1)
    initial_variables = [latest_ema12, latest_ema26]

    if None in initial_variables:          # COLD-START BRANCH
        if isinstance(data, list):
            data = deepcopy(list(reversed(list(reversed(data))[:length])))
            ema_val = sma(data, length, key=key)
            if length == 12:
                latest_ema12 = ema_val
            elif length == 26:
                latest_ema26 = ema_val
            intial_sma = False             # ONE-WAY FLIP — happens here
    else:                                  # WARM BRANCH (comment says: #elif intial_sma == False:)
        if isinstance(data, list):
            if length == 12:
                ema_val = (data[-1][key] * multiplier) + ((1 - multiplier) * latest_ema12)
                latest_ema12 = ema_val
            elif length == 26:
                ema_val = (data[-1][key] * multiplier) + ((1 - multiplier) * latest_ema26)
                latest_ema26 = ema_val
        elif isinstance(data, dict):
            if length == 12:
                ema_val = (data[key] * multiplier) + ((1 - multiplier) * latest_ema12)
                latest_ema12 = ema_val
            elif length == 26:
                ema_val = (data[key] * multiplier) + ((1 - multiplier) * latest_ema26)
                latest_ema26 = ema_val

    return ema_val
```

**Critical branch-order facts:**

1. The gate is `if None in initial_variables` — it checks BOTH `latest_ema12` and
   `latest_ema26`. This means the cold-start SMA branch fires for EVERY call while
   EITHER EMA is still None. In normal use `macd()` calls `ema(...,12)` then
   `ema(...,26)` on the same candle; after the first list-slice call sets `latest_ema12`
   the second call (length=26) still sees `None in [latest_ema12, latest_ema26]`
   (because `latest_ema26` is still None), so it also takes the cold-start path.
   Only after BOTH are set does the function take the `else` (warm) path.

2. `intial_sma = False` is set inside the cold-start branch, ONLY when `isinstance(data, list)`.
   If `data` is a dict during cold-start, `intial_sma` stays `True` and neither EMA
   is updated — `ema_val` would be undefined (NameError). In practice the reference
   never calls `ema` with a dict while still cold, because `writeRequiredProperties`
   always sends list slices for the seed phase.

3. The one-way flip: `intial_sma` starts `True`, flips to `False` on the first
   list-path cold-start call that sets an EMA, and never returns to `True`. In the
   port, the equivalent flag must be reset to `True` (and both EMAs reset to `None`)
   only at engine cold-start (i.e., when processing the first candle of a new pair /
   fresh run). There is NO code in the reference that resets these globals between
   pairs — each pair runs in its own process context.

4. The warm branch uses `data[-1][key]` when `data` is a list (most recent element),
   and `data[key]` directly when `data` is a dict. Both forms update the stored EMA
   immediately and return the new value.

5. The comment `#elif intial_sma == False:` on line 57 is dead — the actual condition
   is `else`. This means the warm branch fires whenever NEITHER EMA is None, regardless
   of `intial_sma`. Do not port the commented-out condition.

### 2.3 `macd(data, key='c') -> float`
Lines 122–125.

```
macd(data, key):
    ema12 = ema(data, 12, key)
    ema26 = ema(data, 26, key)
    return ema12 - ema26
```

- Calls `ema` TWICE in fixed order: length=12 first, length=26 second.
- ORDER IS LOAD-BEARING: reversing the call order changes which EMA update fires
  first and therefore what state `latest_ema12`/`latest_ema26` hold.
- Not a pure function — mutates globals via `ema`.
- `data` can be either a list (slice) or a dict (single candle); the dict path only
  works in the warm state (see ema() note 2 above).

### 2.4 `signal(current_macd, prev_signal, length=9) -> float`
Lines 133–138.

```
signal(current_macd, prev_signal, length=9):
    multiplier = 2 / (length + 1)
    if prev_signal is None:
        prev_signal = 0
    return ((current_macd - prev_signal) * multiplier) + prev_signal
```

- Pure arithmetic function — reads NO globals, mutates nothing.
- `prev_signal=None` is treated as 0, which seeds the signal EMA from zero.
- This is NOT the same as the old commented-out `signal(data, key)` prototype
  (lines 127–131); the active signature takes two scalar floats.
- The signal EMA is NOT stored in a module-level global in the reference.
  `writeRequiredProperties` passes `data[i-1]['signal']` as `prev_signal`,
  threading the previous candle's signal value explicitly. The port must replicate
  this pattern: store `prev_signal` in per-candle state, not in a module global.

### 2.5 `histogram(data, key='c') -> float`
Lines 141–142. Not called by `__init__.py`. Do not prioritize; port for completeness.

### 2.6 `macD(macd_val) -> int`
Lines 189–193.

```
macD(macd):
    status = 0
    if macd >= 0.00001 and macd > 0.000001: status = 1
    elif macd <= -0.00001 and macd <= -0.00001: status = -1
    return status
```

- Returns integer: 1 (bullish), -1 (bearish), 0 (flat/near-zero).
- The second condition `macd <= -0.00001 and macd <= -0.00001` is a duplicate of the
  same sub-expression — this is intentional legacy code; port verbatim.
- Called from `__init__.py` to classify MACD sign for cross logic.

### 2.7 `writeRequiredProperties(data, fake=False, key='c', stremData=False) -> data`
Lines 223–277. The candle-annotation entry point — this is what `__init__.py` calls.

**Two top-level modes:**

#### Mode A: `stremData=False` (batch / initial load)
Lines 226–247.

```
for i in range(len(data)):
    data[i]['i'] = i                        # index annotation

    if not fake:
        if i < 35:
            if i < 26:
                data[i]['macd'] = None
                data[i]['signal'] = None
                continue                    # skip candles 0..25

            # candles 26..34: compute macd, leave signal=None
            if intial_sma:                  # global flag check
                data[i]['macd'] = round(macd(data[:i]), 2)   # list-slice path
                data[i]['signal'] = None
            elif not intial_sma:            # warm path
                data[i]['macd'] = round(macd(data[i]), 2)    # single-dict path
                data[i]['signal'] = None
            continue

        # candles 35+: compute both macd and signal
        data[i]['macd'] = round(macd(data[:i]), 2)
        data[i]['signal'] = round(signal(data[i]['macd'], data[i-1]['signal']), 2)
```

**Key details for candle index bands:**
- `i < 26` (indices 0–25): `macd=None`, `signal=None`. `continue` skips EMA calls entirely.
- `26 <= i < 35` (indices 26–34): `macd` computed, `signal=None`.
  - If `intial_sma` is True: calls `macd(data[:i])` — a list slice. This triggers
    the cold-start `ema` path; on the FIRST such call (i=26), `sma` is used to seed
    both EMAs. After that first call `intial_sma` becomes `False`.
  - If `intial_sma` is False (subsequent calls in the band): calls `macd(data[i])` —
    a single dict. This takes the warm dict path in `ema`.
  - This means: for candle index 26, the list-slice cold-start fires; for candle
    indices 27–34, the single-dict warm path fires. The transition is one-way and
    happens exactly once.
- `i >= 35`: `macd(data[:i])` (list path, warm), `signal` computed from `data[i-1]['signal']`.
  - Note: `data[i-1]['signal']` for i=35 is `data[34]['signal']` which is `None`,
    so `signal()` receives `prev_signal=None` and substitutes 0. This seeds the signal
    series at zero.
- `round(..., 2)`: all macd/signal values are rounded to 2 decimal places.
  - **Exception:** inside `stremData=True` / not-yet-annotated branch (line 271),
    macd is rounded to 5 decimal places. This inconsistency must be ported verbatim.

#### Mode B: `stremData=True` (streaming / live update)
Lines 248–276.

Two sub-branches inside `stremData=True`:

**Sub-branch B1:** `'macd' not in data[0]` (data is list without macd) or dict without macd.
Lines 250–272. Same per-candle loop logic as Mode A, except:
- macd at `i >= 35` is rounded to 5 (not 2): `round(macd(data[:i]), 5)` (line 271).
- signal is still rounded to 2 (line 272).
- The `intial_sma` branches at indices 26–34 mirror Mode A exactly (lines 262–269).
- Note: the `if/elif isinstance(data, ...)` check on line 249 is slightly malformed
  (OR condition with dict branch that would need `data` to be a dict, not a list) — in
  practice `stremData=True` is called with a list; port the condition verbatim.

**Sub-branch B2:** macd already present in data (lines 273–276).
```
data[-1]['i'] = data[-2]['i'] + 1
data[-1]['macd'] = round(macd(data[-1]), 2)
data[-1]['signal'] = round(signal(data[-1]['macd'], data[-2]['signal']), 2)
```
Only annotates the last element using the single-dict warm EMA path. `data[-2]['signal']`
provides `prev_signal`. Rounded to 2 everywhere.

**Mutation:** `writeRequiredProperties` mutates `data` in-place AND returns it.
The reference passes the same list in and uses the return value; the port must do both.

---

## 3. State Read/Write Summary

| Global | Read by | Written by | Reset by |
|--------|---------|------------|----------|
| `intial_sma` | `ema()`, `writeRequiredProperties()` | `ema()` (set to False) | Only at module import (True) |
| `latest_ema12` | `ema()` | `ema()` when length==12 | Only at module import (None) |
| `latest_ema26` | `ema()` | `ema()` when length==26 | Only at module import (None) |

No other module-level state is written by live functions.

---

## 4. Exclusion Edges

No System-B exclusions apply to this file. All functions are System-A scope.

The dead/commented code blocks that must NOT be ported:
- Lines 24–35: old `ema` implementation (commented out with `##`).
- Lines 87–119: old `ema` variant (inside `"""..."""` docstring block) — dead.
- Lines 127–131: old `signal(data, key)` prototype (commented out).
- Lines 194–222: old `writeRequiredProperties` variant (inside `'''...'''` block) — dead.
- Lines 153–187: `under_signal` and `over_signal` — not called from `__init__.py`;
  do not port unless needed.
- Lines 144–150: `all(data, key)` — shadows Python builtin `all`; not called from
  `__init__.py`; do not port.
- Lines 280–307: `__main__` block — test harness only, do not port.

---

## 5. Faithful-Port Risks

### R1: Module-global EMAState must become instance state
The reference relies on Python module-scope globals (`intial_sma`, `latest_ema12`,
`latest_ema26`) that are naturally isolated per-process. In a multi-pair engine these
MUST become per-engine-instance fields. If two pairs share a module, their EMA state
will corrupt each other.

### R2: One-way latch — exact flip point
`intial_sma` flips from `True` to `False` on the FIRST call to `ema()` that takes
the cold-start list path. This happens at candle index 26 (the first `macd(data[:26])`
call). After that, indices 27–34 use the dict warm path even though they are still in
the "seed band." Any port that re-checks a condition differently (e.g., checking
`intial_sma` AFTER the `ema` call returns) will misplace the flip.

### R3: Cold-start gate is `None in [latest_ema12, latest_ema26]`
Both must be non-None before the warm path is taken. The port must preserve this
two-variable check. If only `latest_ema12` is checked, the first length-26 EMA call
would incorrectly go warm.

### R4: Exact call order in `macd()` — ema12 before ema26
`ema(data, 12)` is called first, updating `latest_ema12`. Then `ema(data, 26)` runs
with the updated state of `latest_ema12` and the old `latest_ema26`. Swapping the
call order changes which global is updated first and produces different numeric output.

### R5: `round(..., 2)` vs `round(..., 5)` inconsistency
`writeRequiredProperties` with `stremData=False` rounds macd to 2 decimal places.
The `stremData=True` / not-annotated sub-branch rounds macd to 5 at `i >= 35` (line 271)
but to 2 at the `26 <= i < 35` band (lines 263/267). The `stremData=True` / already-annotated
sub-branch rounds to 2. This mixed precision must be reproduced exactly or downstream
cross detection (which checks rounded macd values) will diverge.

### R6: `prev_signal=None` seeds signal at zero
The first signal computation (candle 35) receives `data[34]['signal'] = None`, which
`signal()` replaces with 0. This is an implicit cold-start for the signal series.
Any port that stores signal in a stateful variable must initialise it to `None` (not 0)
so the first call substitutes 0 correctly.

### R7: Poly pairs fed descending
`writeRequiredProperties` processes `data` in index order (0, 1, 2, ...). For poly
pairs the raw feed arrives descending; the caller in `__init__.py` must reverse the
feed BEFORE calling `writeRequiredProperties`. This reversal responsibility is NOT
inside `base_indicator.py` — it is a caller concern. Document this in the engine spec.

### R8: `deepcopy` inside cold-start
Line 46: `data = deepcopy(list(reversed(list(reversed(data))[:length])))`.
This creates a shallow-reversed slice of length `length` from the END of `data`, then
deep-copies it. The deepcopy prevents the temporary reversal from mutating the caller's
list. The port must preserve this — using a view or shallow copy would mutate in-place.

### R9: `intial_sma` typo is load-bearing
The variable is spelled `intial_sma` (missing 't'). All references in the reference
codebase use this exact spelling. The port should keep the same internal spelling
(or alias it), but must never accidentally introduce `initial_sma` as a separate name.

---

## 6. External Dependencies (called by this module)

| Import | Used by |
|--------|---------|
| `decimal` | Imported but unused in live code |
| `copy.deepcopy` | `ema()` cold-start path (line 46) |
| `typing.Union, List, Dict, Any` | Type annotations only |
| `pytz` | Imported; used only in commented-out `stremData` timestamp block (lines 252–253) |
| `datetime, timedelta` | Used only in `__main__` block |
| `polygon.RESTClient` | Used only in `__main__` block |

No calls to other OASUS modules (`modules/cross.py`, `modules/types.py`, etc.).
`base_indicator` is a leaf dependency — nothing in it imports from the cycle engine.

---

## 7. Call Sites in `__init__.py` (cross-reference)

The following are the expected call patterns from the cycle engine (to be verified in
the `__init__.py` spec):

- `writeRequiredProperties(candles)` — initial batch annotation at engine startup.
- `writeRequiredProperties(candles, stremData=True)` — per-candle streaming update.
- `macd(candle_dict)` or `macd(candle_slice)` — direct MACD value reads for cross logic.
- `signal(current_macd, prev_signal)` — direct signal value reads.
- `macD(macd_value)` — MACD sign classification for cross state machine.

---

## 8. Port Checklist

- [ ] Define `EMAState` dataclass: `intial_sma: bool = True`, `latest_ema12: float | None = None`, `latest_ema26: float | None = None`.
- [ ] Make `ema()`, `macd()`, `signal()`, `macD()`, `sma()`, `writeRequiredProperties()` methods or free functions that accept `EMAState` as an explicit argument (not module global).
- [ ] Preserve call order in `macd()`: ema12 first, ema26 second.
- [ ] Preserve cold-start gate: `None in [state.latest_ema12, state.latest_ema26]`.
- [ ] Preserve one-way flip: `state.intial_sma = False` set inside cold-start list branch only.
- [ ] Preserve `round(..., 2)` / `round(..., 5)` per branch (see R5).
- [ ] Preserve `prev_signal=None → 0` substitution in `signal()`.
- [ ] Preserve `deepcopy` in cold-start EMA.
- [ ] Do NOT port: dead commented blocks, `all()`, `under_signal()`, `over_signal()`, `__main__`.
- [ ] Document that poly-feed reversal is a CALLER responsibility, not inside this module.
