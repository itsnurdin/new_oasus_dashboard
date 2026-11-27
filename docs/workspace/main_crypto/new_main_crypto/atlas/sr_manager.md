# Atlas: SRManager (Support-Resistance Manager)

## 1. Source Location

| Item | Detail |
|------|--------|
| Primary file | `reference_main_crypto2/modules/types.py` |
| Class lines | `26–118` |
| Module-level aliases | `119–121` |
| Constants used | `240–241` (`MAIN_SR_BREACHED = 0x01`, `MAIN_SR_BREACHED__NEXTS = 0x02`) |

The constants are defined at line 240–241 in the same file, **after** the class, so any
port must ensure they are importable from the same namespace before the class methods
reference them.

---

## 2. Class Annotations (declared at class scope, not `__init__`)

```
_lines:    List[float]   # sorted SR line list (set by setlines)
mainSRi:   int           # index into _lines for current mainSR
nnextR:    float
nextR:     float
mainSR:    float
nextS:     float
nnextS:    float
o_nnextR:  float         # "old" (pre-breach) shadow copies
o_nextR:   float
o_mainSR:  float
o_nextS:   float
o_nnextS:  float
```

All fields are **instance state** — no class-level defaults initialised by `__init__`
(the body is `pass`). Fields are written only by `setlines` and `_updateLines`.

---

## 3. Module-Level Singleton and Aliases

```python
SRM       = SRManager()       # types.py line 119 — SINGLE global instance per process
initialize = SRM.setlines     # line 120 — bound method; `types.initialize` == `SRM.setlines`
breach     = SRM.breach        # line 121 — bound method alias (NOT used in live code path)
```

**Per-pair usage:** `main1.py` creates **one** `SRM` per run and passes it as `types.SRM`
to `perMinute → process(... sr=types.SRM ...)`. The singleton is NOT shared across
currency pairs in production; each pair runs its own Python process (or is called with a
fresh module import). Do **not** make `SRManager` a singleton in the refactor — make it
per-pair instanciable while keeping the module-level `SRM`/`initialize`/`breach` aliases
for legacy call sites.

---

## 4. Public API

### 4.1 `setlines(self, lines, data: List[dict]) -> None`

**Alias:** `types.initialize` and (dead module alias) `types.breach`  — `types.initialize`
is the canonical name used everywhere in the engine.

**Signature:** `setlines(self, lines: list, data: List[dict]) -> None`

**Behavior (exact, verbatim):**

1. Sorts `lines` ascending in-place via `list(sorted(lines))` → stored as `self._lines`.
2. Sets `self.mainSR = 0`.
3. Double loop `for i in range(len(data))` / `for j in range(len(lines))`:
   - Condition A: `data[i]['l'] < lines[j] < data[i]['h'] and lines[j] != self.mainSR`
     — candle's low–high range straddles line `j`, and line `j` is not the current mainSR.
   - Condition B (OR):
     `data[i]['c'] > lines[j] and data[i]['o'] > lines[j] and data[i]['c'] < lines[j+1] and data[i]['o'] < lines[j+1]`
     — both close and open sit in the band between line `j` and line `j+1`.
   - When either condition is true: assigns all five window fields from `lines[j-2..j+2]`
     and sets `self.mainSRi = j`.
4. **No early exit** — the loop continues over ALL candles and ALL lines. The LAST candle
   (or last candle-line pair) that satisfies the condition wins. This is O(n × m) where
   n = number of candles and m = number of SR lines.
5. **Index boundary:** `lines[j+2]` and `lines[j-2]` are accessed without bounds check
   (the commented-out try/except on lines 49/61 makes this explicit). The caller
   must guarantee at least 2 lines above and below the price. Failing to do so raises
   `IndexError` at runtime.
6. Returns `None`.

**State written:** `_lines`, `mainSR`, `mainSRi`, `nnextR`, `nextR`, `nextS`, `nnextS`.
`o_*` shadow fields are **NOT** written by `setlines` — they remain uninitialised until
the first `_updateLines` call.

**Call site:** `main1.py:32` — `types.initialize(all_sr, alldata)` — called once before
the candle-by-candle loop begins, passing the full historical candle array. For poly pairs
the array is already reversed to ascending order before this call (`main1.py:27`).

---

### 4.2 `_updateLines(self) -> None`  (private helper)

**Behavior:**

1. Snapshots current five window values into `o_*` fields (saving the pre-breach state).
2. Reloads the five window values from `self._lines[mainSRi ± 1,2]`.

**Critical bug to faithfully replicate (line 102):**

```python
elif h > self.mainSR > l:self._updateLines;return MAIN_SR_BREACHED
#                         ^^^^^^^^^^^^^^
#   NO parentheses — this is a bare attribute reference, NOT a call.
#   _updateLines is NOT executed on this branch.
#   o_* fields are NOT updated; mainSR/nextR/nextS are NOT refreshed.
```

Line 103 and 104 call `self._updateLines()` (with parentheses) correctly. This asymmetry
is part of the reference behaviour and **must be reproduced exactly**.

---

### 4.3 `isbreach(self, o: float, c: float) -> int | bool`

**Behavior:** Read-only probe (does NOT mutate state). Uses `o_*` (old) fields to
classify price movement vs the previous window. Returns:

| Return value | Meaning |
|---|---|
| `1` | Price breached old nextR upward |
| `-1` | Price breached old nextS downward |
| `MAIN_SR_BREACHED` (`0x01`) | Price straddled old mainSR (candle body crosses) |
| `MAIN_SR_BREACHED__NEXTS` (`0x02`) | Price gapped above old mainSR |
| `False` | No breach |

Branch order (exact):
```
o > c  → h=o, l=c
o < c  → l=o, h=c
o == c → return False   # flat candle: no breach

if   h > o_nextR > l:        return 1
elif h > o_nextS > l:        return -1
elif h >= l > o_nextR:       return 1
elif l <= h < o_nextS:       return -1
elif h > o_mainSR > l:       return MAIN_SR_BREACHED
elif h >= l > o_mainSR:      return MAIN_SR_BREACHED__NEXTS
else:                         return False
```

**State read:** `o_nextR`, `o_nextS`, `o_mainSR` only.
**State written:** none.
**Live call sites:** none in the active code path (only in dead code / commented sections).

---

### 4.4 `breach(self, o: float, c: float) -> int | bool`

**Behavior:** Mutating probe. Classifies breach against the CURRENT (not `o_*`) window
and updates `mainSRi`, then calls `_updateLines` to refresh all fields. Returns:

| Return value | Meaning |
|---|---|
| `1` | Breached nextR upward; `mainSRi += 1` |
| `-1` | Breached nextS downward; `mainSRi -= 1` |
| `MAIN_SR_BREACHED` (`0x01`) | Body straddles mainSR; `_updateLines` NOT called (bug, line 102) |
| `MAIN_SR_BREACHED__NEXTS` (`0x02`) | Gapped above mainSR; `_updateLines()` called |
| `False` | No breach; `_updateLines()` called |

Branch order (exact):
```
o > c  → h=o, l=c
o < c  → l=o, h=c
o == c → return False

breach = 0

if   h > nextR > l:        mainSRi+=1; breach=1
elif h > nextS > l:        mainSRi-=1; breach=-1
elif h >= l > nextR:       mainSRi+=1; breach=1
elif l <= h < nextS:       mainSRi-=1; breach=-1
elif h > mainSR > l:       self._updateLines [NO CALL]; return MAIN_SR_BREACHED
elif h >= l > mainSR:      self._updateLines(); return MAIN_SR_BREACHED__NEXTS
else:                       self._updateLines(); return False

self._updateLines()   # reached only for breach ∈ {1, -1}
return breach
```

**State written:** `mainSRi` (±1 on normal breach), then all ten fields via
`_updateLines()` (except on the `MAIN_SR_BREACHED` branch where `_updateLines` is
silently skipped).

**Live call sites in active engine:** `modules/__init__.py:13` — commented out:
`srb = 0 #sr.breach(data[-1]['o'], data[-1]['c'])`. The `breach` parameter received by
`process()` is therefore **always `0`** at runtime. The `breach` module alias
(`types.breach`) is unused in the active candle loop.

---

### 4.5 `getPercentage(self, percent: float, nextS: bool = False, nnR: bool = False, nnS: bool = False) -> float`

**Behavior:** Computes a linear interpolation between two adjacent SR lines, returning a
price level that is `percent` of the way along the gap. The direction and reference lines
depend on the flags — **exactly one flag should be True, or none (default = nextR side)**.

Branch order and exact formulas:

```python
if nextS:
    return self.mainSR - ((self.mainSR - self.nextS) * percent)
    # Moving DOWN from mainSR toward nextS.
    # Gap = mainSR - nextS  (positive, nextS < mainSR).
    # Result < mainSR. At percent=1.0 returns nextS exactly.

if nnR:
    return self.nextR + ((self.nnextR - self.nextR) * percent)
    # Moving UP from nextR toward nnextR.
    # Gap = nnextR - nextR  (positive, nnextR > nextR).
    # Result > nextR. At percent=1.0 returns nnextR exactly.

if nnS:
    return self.nextS - ((self.nextS - self.nnextS) * percent)
    # Moving DOWN from nextS toward nnextS.
    # Gap = nextS - nnextS  (positive, nnextS < nextS).
    # Result < nextS. At percent=1.0 returns nnextS exactly.

if not nextS:   # default branch (also reached when nnR=False, nnS=False)
    return self.mainSR + ((self.nextR - self.mainSR) * percent)
    # Moving UP from mainSR toward nextR.
    # Gap = nextR - mainSR  (positive, nextR > mainSR).
    # Result > mainSR. At percent=1.0 returns nextR exactly.
```

**Asymmetry note (critical for faithful port):**

- `nextS=True` → gap is `mainSR − nextS` (below-mainSR gap, going DOWN).
- Default (`nextS=False`, `nnR=False`, `nnS=False`) → gap is `nextR − mainSR` (above-mainSR gap, going UP).
- These two gaps are NOT equal unless SR lines are evenly spaced. The formula intentionally
  uses different reference lines for each direction.
- `nnR=True` uses the gap between `nextR` and `nnextR` (one band higher).
- `nnS=True` uses the gap between `nextS` and `nnextS` (one band lower).

**No rounding applied inside `getPercentage` itself.** Call sites sometimes wrap in
`round(..., 5)` explicitly (e.g., `__init__.py:4402`, `C4Buy.py:381`); other call sites
use the raw float (e.g., `__init__.py:4473`, `C4Buy.py:384-387`). The port must NOT add
or remove rounding inside this method.

**State read:** `mainSR`, `nextR`, `nnextR`, `nextS`, `nnextS`.
**State written:** none.

**Active call sites summary:**

| File | Lines | Calls |
|------|-------|-------|
| `cycles/__init__.py` | 4402, 4473 | `getPercentage(.4, True)`, `getPercentage(.6)` |
| `cycles/misc/C3Buy.py` | 5, 22 | `getPercentage(.6, True)`, `getPercentage(.25, True)` |
| `cycles/misc/C4Buy.py` | 307–308, 333–334, 381–387, 400–406, 850–857 | various `nextS`, default, `nnS` calls |

---

## 5. State Fields Summary

| Field | Set by | Read by |
|-------|--------|---------|
| `_lines` | `setlines` | `_updateLines` |
| `mainSRi` | `setlines`, `breach` | `_updateLines` |
| `mainSR` | `setlines`, `_updateLines` | `breach`, `isbreach`, `getPercentage`, `C3Buy.py` |
| `nextR` | `setlines`, `_updateLines` | `breach`, `isbreach`, `getPercentage`, `C4Buy.py` |
| `nextS` | `setlines`, `_updateLines` | `breach`, `isbreach`, `getPercentage`, `C3Buy.py`, `C4Buy.py` |
| `nnextR` | `setlines`, `_updateLines` | `getPercentage` |
| `nnextS` | `setlines`, `_updateLines` | `getPercentage` |
| `o_mainSR` | `_updateLines` | `isbreach` |
| `o_nextR` | `_updateLines` | `isbreach` |
| `o_nextS` | `_updateLines` | `isbreach` |
| `o_nnextR` | `_updateLines` | (available; not read in active engine) |
| `o_nnextS` | `_updateLines` | (available; not read in active engine) |

---

## 6. Exclusion Edges

No methods of `SRManager` are inside the System-B AQ exclusion zone. The entire class
(lines 26–118) is in scope for System A.

However, the `sr` object (an `SRManager` instance) is **passed into** the AQ-pass block
at exclusion lines `3468–4106` of `cycles/__init__.py`. The instance itself is not
modified by those calls — `getPercentage` is read-only. The port does NOT need to stub or
exclude any `SRManager` method, only the call sites inside the AQ block.

`C4Buy.py:423-461` (AQfn_eth/btc) is excluded from port per global facts — check that
none of the `getPercentage` calls at lines 850–857 (inside `invertion_persentage`) are
reachable only from that excluded block before removing them.

---

## 7. Faithful-Port Risks

### R1 — `_updateLines` non-call on `MAIN_SR_BREACHED` branch (HIGH)

Line 102: `self._updateLines` (no parentheses) is a bare expression, not a call. On the
`h > mainSR > l` branch the method is silently skipped. The `o_*` shadow fields retain
their previous values and the current `mainSR/nextR/nextS` fields are NOT refreshed.
**Do not fix this.** Any port that calls `_updateLines()` here will diverge from
reference output.

### R2 — `setlines` is O(n²) and last-write-wins (HIGH)

The double loop has no `break` or `return` — every candle and every line is visited. The
final window assignment is the one from the last `(i, j)` pair that satisfies either
condition. For a 322-candle warm-up the outcome depends on the complete history of
which `(i, j)` pairs satisfied the condition last. Any early-exit optimisation breaks
parity.

### R3 — Uninitialised `o_*` fields before first `_updateLines` (HIGH)

After `setlines` the `o_*` fields do not exist as attributes. `isbreach` reads them
directly; calling `isbreach` before `breach` or `_updateLines` raises `AttributeError`.
In the live code path `breach` is commented out and `isbreach` is never called, so the
fields are never accessed — but the port must not assume they are initialised.

### R4 — No bounds checking in `setlines` (MEDIUM)

Accessing `lines[j+2]` and `lines[j-2]` without bounds check: if `j < 2` or
`j > len(lines)-3` the access raises `IndexError`. The reference silently relies on the
caller providing a well-formed SR line list with at least two lines above and below the
price band. Reproduce this behaviour; do not add defensive clamping.

### R5 — `getPercentage` rounding is at the call site, not inside the method (MEDIUM)

Some call sites apply `round(..., 5)`, others do not. The refactored method must return
the raw float and leave rounding to the caller, exactly as in the reference.

### R6 — Per-pair instance, not singleton in refactor (MEDIUM)

The module-level `SRM = SRManager()` is effectively per-pair because each pair runs in
its own process/module context. The refactor should make `SRManager` instantiable
per-pair and pass it explicitly (as the reference already does via `sr: SRManager`
parameters). The module-level aliases `initialize` / `breach` must be retained for any
legacy call sites that use `types.initialize(...)`.

### R7 — Poly candles arrive DESCENDING and are reversed before `setlines` (MEDIUM)

`main1.py:27` reverses poly data before passing to `processDataRaw`, so by the time
`types.initialize(all_sr, alldata)` is called `alldata` is always in ascending
chronological order regardless of pair. The SR line logic therefore always operates on
ascending candles.

### R8 — `breach` is always `0` at runtime (LOW)

`modules/__init__.py:13` has `srb = 0 #sr.breach(...)` — the actual `breach()` method
is never called in the live candle loop. The `breach` variable passed to `process()` is
always `0`. Port the method faithfully (it may be re-enabled later), but do not assume
it affects the active code path.

---

## 8. External Dependencies

| Dependency | Used for |
|-----------|----------|
| `typing.List` | Type annotation on `setlines` parameter |
| `MAIN_SR_BREACHED = 0x01` (same file, line 240) | Return sentinel in `breach`/`isbreach` |
| `MAIN_SR_BREACHED__NEXTS = 0x02` (same file, line 241) | Return sentinel in `breach`/`isbreach` |

No external module imports. `SRManager` has zero dependencies outside `types.py`.

Callers import it as:
- `from modules.types import SRManager` (C3Buy.py, C4Buy.py, modules/__init__.py)
- `import modules.types as types` (main1.py, cycles/__init__.py)

---

## 9. Helper Functions in Same File (lines 1–25, for context)

These are NOT part of `SRManager` but live in `types.py` and are used by the engine:

| Function | Lines | Signature | Behavior |
|----------|-------|-----------|----------|
| `CPdH` | 6–10 | `(c1, c2=None, ..., c5=None)` | Returns the candle dict with the highest `pdh.h` |
| `CPdL` | 12–16 | `(c1, c2=None, ..., c5=None)` | Returns the candle dict with the lowest `pdl.l` |
| `PdH_rb` | 18–19 | `(C3PdH, nR40)` | `C3PdH > nR40` |
| `distance` | 21–24 | `(start, end, sr)` | `abs(start-sr) / abs(sr-end)` |
| `inf` | 4 | module constant | `float('inf')` |

These are out of scope for the `SRManager` spec but share the same import namespace.
