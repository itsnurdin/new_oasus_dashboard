# Atlas Spec: cross_detector

## Source

| File | Lines | Role |
|------|-------|------|
| `reference_main_crypto2/modules/cross.py` | 1–107 (full file) | MACD/signal cross detection; module-level state |

---

## Module-Level State

```
last_cross : float | None   # module global, line 7
```

Persists across ALL calls in a process lifetime. Initialized to `None` at import time.
**Never explicitly reset mid-stream.** Cold-start behaviour (the `None` branch) is
therefore active only on the very first candle that triggers a cross evaluation. After
the first recognised cross the warm branch (`else`) applies for the remainder of the
run.

---

## Public API

### `cross(val1, val2) -> float | False`

**Lines:** 9–44

**Signature:**
```python
def cross(
    val1: Union[Tuple[float, float], Dict[str, int]],
    val2: Union[Tuple[float, float], Dict[str, int]],
) -> float | bool          # returns one of {-1, 1, 0.1, -0.1, False}
```

**Arguments:**

| Arg | Meaning |
|-----|---------|
| `val1` | *Previous* candle's `(macd_value, signal_value)` — the "before" snapshot. If a `dict`, keys `'macd'` and `'signal'` are extracted (lines 17-20). |
| `val2` | *Current* candle's `(macd_value, signal_value)` — the "after" snapshot. Same dict normalisation. |

**Returns:** One of the four cross codes (`-1`, `1`, `0.1`, `-0.1`) or `False` (no
recognised transition). When a code is returned, `last_cross` is updated to that value
(line 43); when `False` is returned `last_cross` is NOT updated (line 40-41 `None`
no-op).

**Globals read/written:** `last_cross` (read at entry, written on non-False result).

---

## 4-State FSM — Exact Conditions

States live in `last_cross`. The FSM transitions on each call based on the MACD/signal
geometry of `val1` (previous candle) and `val2` (current candle).

### State vocabulary

| Code | Meaning |
|------|---------|
| `None` | Cold-start (never seen a cross yet) |
| `1` | Strong bullish cross confirmed |
| `-1` | Strong bearish cross confirmed |
| `0.1` | Weak bullish cross (MACD crossed above signal but thresholds not yet met) |
| `-0.1` | Weak bearish cross (MACD crossed below signal but thresholds not yet met) |

---

### Branch A — Cold-start (`last_cross is None`, lines 23–29)

Evaluated in priority order (later `if status is False` guards preserve first-match):

```
CONDITION 1 → status = -1   (strong bearish)
  val1[0] <= -0.01            # prev MACD negative
  val1[1] <= 0.00             # prev signal non-positive  (note: -0.00 == 0.0 in Python)
  val1[0] <= val1[1]          # prev MACD below or equal to signal
  val2[0] > val2[1]           # curr MACD crossed ABOVE signal   ← "crossover from below"

CONDITION 2 → status = 1    (strong bullish)
  val1[0] >= 0.01             # prev MACD positive
  val1[1] >= 0.00             # prev signal non-negative
  val1[0] >= val1[1]          # prev MACD above or equal to signal
  val2[0] < val2[1]           # curr MACD crossed BELOW signal   ← "crossover from above"

CONDITION 3 (if status is False) → status = 0.1   (weak bullish)
  val1[0] >= val1[1]          # prev MACD above-or-equal signal
  val2[0] < val2[1]           # curr MACD crossed below signal

CONDITION 4 (if status is False) → status = -0.1  (weak bearish)
  val1[0] <= val1[1]          # prev MACD below-or-equal signal
  val2[0] > val2[1]           # curr MACD crossed above signal
```

Conditions 1 and 2 are plain `if` (not `elif`), so in theory both could match if the
geometry satisfies both simultaneously. In practice the signs of val1[0]/val1[1] are
mutually exclusive, so only one fires. Conditions 3 and 4 are guarded with
`if status is False` so they act as fall-throughs.

---

### Branch B — Warm (`last_cross is not None`, lines 30–38)

Same structure with an additional gate on `last_cross` value. This enforces directional
continuity — you can only transition to a given state if the previous cross was in the
opposite direction:

```
CONDITION 1 → status = -1   (strong bearish)
  val1[0] <= -0.01
  val1[1] <= 0.00             (−0.00 == 0.0)
  last_cross in (0.1, 1)      ← must come from a bullish state
  val1[0] <= val1[1]
  val2[0] > val2[1]

CONDITION 2 → status = 1    (strong bullish)
  val1[0] >= 0.01
  val1[1] >= 0.00
  last_cross in (-0.1, -1)    ← must come from a bearish state
  val1[0] >= val1[1]
  val2[0] < val2[1]

CONDITION 3 (if status is False) → status = 0.1   (weak bullish)
  last_cross in (-0.1, -1)    ← coming from bearish
  val1[0] >= val1[1]
  val2[0] < val2[1]

CONDITION 4 (if status is False) → status = -0.1  (weak bearish)
  last_cross in (0.1, 1)      ← coming from bullish
  val1[0] <= val1[1]
  val2[0] > val2[1]
```

Commented-out variants at lines 37–38 use strict `>` / `<` instead of `>=` / `<=`.
They are dead code — do NOT port them.

---

## Threshold Summary

| Threshold | Value | Applied to |
|-----------|-------|------------|
| Strong-cross lower bound (bearish) | `-0.01` | `val1[0]` (prev MACD must be ≤ −0.01) |
| Strong-cross lower bound (bullish) | `+0.01` | `val1[0]` (prev MACD must be ≥ +0.01) |
| Signal floor (bearish check) | `0.00` (written `-0.00`) | `val1[1]` must be ≤ 0.00 |
| Signal floor (bullish check) | `0.00` | `val1[1]` must be ≥ 0.00 |
| Weak/strong distinction | `±0.1` vs `±1` | returned status codes |

The `−0.00` literal at lines 24/31 is numerically `0.0` in Python (IEEE 754); it is
equivalent to `val1[1] <= 0.0`. Port exactly as written or use `0.0` — they are
identical.

---

## Exclusion Edges (System-B boundary)

None of `cross.py` itself is excluded. The exclusion described in the global spec
(`__init__.py:3468-4106`) concerns the *callers* of this module inside the main cycle
engine. The module itself is fully in scope for System A.

---

## Other Functions in This File

### `cross_raw(data, key='c')` — lines 46–48

Thin wrapper: slices `data[:-1]` as `val1`, full `data` as `val2`, computes MACD/signal
inline via `macd()`/`signal()`, calls `cross()`. Signature non-standard (passes a
`key` kwarg that `cross()` does not accept) — indicates this is an old/unused helper.
Callers in the engine call `cross()` directly with pre-computed MACD/signal tuples.
**Port status: LOW PRIORITY; verify no active call sites in `__init__.py` before porting.**

### `_cross_raw(data, key='c')` — lines 50–64

Prefixed with `_`; contains inline comment "this broken dont use". Dead code.
**DO NOT PORT.**

### `__main__` block — lines 66–107

Script-only test harness; dead for engine purposes. DO NOT PORT.

---

## Dependencies (what `cross()` itself uses)

| Symbol | Source | Notes |
|--------|--------|-------|
| `macd` | `modules/base_indicator.py` | Imported at module top; used by `cross_raw` wrapper only, not by `cross()` directly |
| `signal` | `modules/base_indicator.py` | Same |
| `last_cross` | module global (line 7) | Read and written by `cross()` |

`cross()` itself takes pre-computed scalar values — it does NOT call `macd()` or
`signal()`. Only `cross_raw()` computes them inline.

---

## Faithful-Port Risks

1. **Module-global `last_cross` — must be a module-level singleton.**
   In the clean-architecture port, this must live in a dedicated state object (e.g.
   `CrossState`) that is created once per engine instance and threaded through every
   call. Do NOT use a class variable (shared across instances) or re-initialise it
   between candles. Reset only on a full engine cold-start.

2. **Cold-start branch fires ONLY ONCE per engine lifetime** — on the first candle
   where `last_cross` is `None`. After the first non-False return the warm branch
   applies for all subsequent candles. Getting this wrong produces a cascade of
   incorrect weak-cross codes that propagate into cycle detection.

3. **Condition evaluation order is sequential plain `if`, not `elif`.**
   Conditions 1 and 2 are both plain `if`; they are not mutually exclusive by the
   language but are by arithmetic (opposite MACD signs). Conditions 3 and 4 are gated
   with `if status is False`. Port this exact pattern; do not collapse into `elif`.

4. **`status == False` identity check at line 40 uses `==`, not `is`.**
   Python: `0 == False` is `True`, so if `status` were `0` it would NOT update
   `last_cross`. The four valid status codes are `-1`, `1`, `0.1`, `-0.1` — none is
   `0`, so in practice this is harmless, but the port must use `== False` (or `is
   False`) consistently to match reference behaviour.

5. **`-0.00` literal** — numerically identical to `0.0`. Port as `0.0` or `0.00`;
   do not introduce a negative-zero special case.

6. **`val1`/`val2` dict normalisation** — must occur BEFORE any threshold check. The
   type-check branch converts dicts to `[macd, signal]` lists in-place at the top of
   the function. Port order must match (normalise first, then FSM).

7. **No per-candle reset** — the warm branch gate (`last_cross in (…)`) enforces that
   a bullish state can only be followed by bearish transitions and vice versa. Any
   accidental reset between candles (e.g. reinitialising the state object) breaks this
   alternation and causes detection gaps or duplicates.

8. **`cross_raw` key parameter** — the wrapper passes `key` to `cross()` but `cross()`
   has no `key` parameter; this would raise `TypeError` if called. Confirms `cross_raw`
   is dead/broken — verify with grep before porting.

---

## State Summary for `EngineState`

In the clean-architecture port expose exactly one field:

```
CrossState.last_cross : float | None   # None = cold-start; one of {-1, -0.1, 0.1, 1} after first cross
```

`last_cross` is the only persistent state; MACD/signal values are computed externally
(by `base_indicator`) and passed in as scalars.
