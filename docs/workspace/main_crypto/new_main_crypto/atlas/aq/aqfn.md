# PORT-SPEC: AQfn_eth / AQfn_btc

**Region:** `aqfn`
**Source file:** `reference_main_crypto2/modules/cycles/misc/C4Buy.py`
**Exact line ranges:** `AQfn_eth` 423–441 · `AQfn_btc` 443–461

---

## 1. Purpose

Two pure functions that compute the "AQ profit" value for one open order at the
moment it is being closed.  They are the ONLY source of the raw `AQ` float that
the caller subsequently applies an inf-fallback against (see §6 below).

Both functions are **stateless and side-effect-free**.  No AQglobal key is read
or written; no other shared state is touched.

---

## 2. Signatures

```
AQfn_eth(action, data, point)   # ETH/ETHUSD and all non-BTC pairs
AQfn_btc(action, data, point)   # BTCUSD only
```

### Parameters

| Param | Type | Description |
|-------|------|-------------|
| `action` | `str` | First key of `data['data']['AQ']` — the action the order was opened with |
| `data` | `dict` | The open-order object from `orders` (has sub-key `data['data']['AQ']`) |
| `point` | `dict` | Current candle dict; may or may not contain `'bidaskdata'` |

---

## 3. Caller context (where / how called)

File `modules/cycles/__init__.py` line **3522**:

```python
AQ = misc.C4Buy.AQfn_btc(next(iter(o['data']['AQ'].keys())), o, point) \
     if currency == "btcusd" else \
     misc.C4Buy.AQfn_eth(next(iter(o['data']['AQ'].keys())), o, point)
```

- Called inside the `for o in orders_copy` loop (starts line 3470).
- Reached only when the gate at line 3520 is true:
  `o_route in tp_dict AND CROSS != False AND tp_dict[o_route]['id_mag'] == o['data']['id_mag']`
- `action` is always `next(iter(o['data']['AQ'].keys()))` — the **first key** of
  the order's `AQ` dict, which is a single-key or two-key dict whose first key is
  one of: `"SA"`, `"SA-EA"`, `"BA"`, `"BA-EA"`, `"FSA-EA"`, `"FSA"`.

---

## 4. `bidaskdata` access pattern and the STATIC fallback

Both functions use the IDENTICAL sentinel pattern for every live-price access:

```python
point['bidaskdata'][-1][INDEX] if 'bidaskdata' in point and point['bidaskdata'] != "None" else inf
```

- `point['bidaskdata']` is a list-of-tuples; index `[-1]` is the most-recent tick.
  - `[-1][1]` = **bid price**
  - `[-1][0]` = **ask price**
- Sentinel check: two conditions joined by `and`:
  1. `'bidaskdata' in point` — key must exist
  2. `point['bidaskdata'] != "None"` — value must not be the **string** `"None"`
     (not Python `None`; the string literal `"None"` is what `getDatabidask →
     None` produces when serialised into the candle dict in the static-run path).
- When either condition fails → live side resolves to `inf` (`float('inf')` from
  `modules/types.py:4`).

**STATIC-RUN consequence:** `getDatabidask` returns `None`; the candle dict is
built without a `'bidaskdata'` key (key absent, not set to None).  Therefore
`'bidaskdata' in point` is `False` → the fallback resolves to `inf` for every
live-price operand.  The `AQ` value computed is then `inf - reference` (or
`inf * 0.1 - reference * 0.1` for BTC), which is `inf`.  The caller's
inf-substitution at line 3567 then replaces it with `profitdata` (see §6).

---

## 5. Per-action arithmetic (exact)

### 5a. AQfn_eth

| action | live-price index | reference field | formula step 1 | formula step 2 |
|--------|-----------------|-----------------|----------------|----------------|
| `"SA"` | `[-1][1]` (bid) | `data['data']['AQ']['SA']['Ask']` | `AQ = bid_live - ref_Ask` | `AQ = AQ * -1` (unconditional — applied regardless of sign) |
| `"SA-EA"` | `[-1][1]` (bid) | `data['data']['AQ']['SA-EA']['Ask']` | `AQ = bid_live - ref_Ask` | `AQ = AQ * -1` (unconditional) |
| `"BA"` | `[-1][0]` (ask) | `data['data']['AQ']['BA']['Bid']` | `AQ = ask_live - ref_Bid` | — (no sign flip) |
| `"BA-EA"` | `[-1][0]` (ask) | `data['data']['AQ']['BA-EA']['Bid']` | `AQ = ask_live - ref_Bid` | — |
| `"FSA-EA"` or `"FSA"` | — | — | `AQ = 0` | — |

**Important note on `SA` / `SA-EA` sign flip:** the source reads:

```python
AQ = AQ * -1 if AQ > 0 else AQ * -1
```

Both branches of the conditional do **exactly the same thing** (`* -1`), so the
condition is irrelevant — `AQ` is **always negated**, regardless of whether it is
positive or negative.  This is NOT a "negate only when positive" pattern.  Port
must replicate the literal `AQ * -1` unconditional negation.

### 5b. AQfn_btc

Same action table as ETH except **every live-price and reference operand is
multiplied by `0.1` before subtraction**.  The `* 0.1` scaling is applied inline
to both operands of the subtraction expression, not to the result:

| action | formula |
|--------|---------|
| `"SA"` | `AQ = bid_live*0.1 - ref_Ask*0.1`; then `AQ = AQ * -1` (unconditional) |
| `"SA-EA"` | `AQ = bid_live*0.1 - ref_SA_EA_Ask*0.1`; then `AQ = AQ * -1` (unconditional) |
| `"BA"` | `AQ = ask_live*0.1 - ref_Bid*0.1` |
| `"BA-EA"` | `AQ = ask_live*0.1 - ref_BA_EA_Bid*0.1` |
| `"FSA-EA"` or `"FSA"` | `AQ = 0` |

The `* 0.1` factor does NOT cancel algebraically when the fallback resolves the
live-price to `inf`; `inf * 0.1` is still `inf`.

---

## 6. Caller-side inf-fallback (line 3567) — not inside AQfn, but load-bearing

Immediately after the AQfn call the caller computes `profitdata` (a
close-price-delta approximation) and then applies:

```python
AQnum = profitdata if (
    AQ == float('-inf') or AQ == -inf or
    str(AQ) == 'inf'   or str(AQ) == '-inf' or
    AQ == inf          or AQ == None  or
    math.isnan(AQ)
) else AQ
```

`profitdata` is computed before this check:

```python
profitdata = ((point['c'] - o['c']) * 0.1) - 3   # btcusd
           = ((point['c'] - o['c']) * 1)   - 3   # others

# Then overridden by action:
if first_AQ_key in ("SA", "SA-EA"):
    profitdata = <same formula> * (-1)
elif first_AQ_key in ("FSA-EA", "FSA"):
    profitdata = 0
```

In the **static run** (bidaskdata absent):
- `AQfn` returns `inf` for all non-FSA actions → `AQnum = profitdata`.
- `AQfn` returns `0` for FSA/FSA-EA → `AQnum = 0` (0 passes the inf-check, so
  `profitdata` is NOT used — `AQnum = 0`).

The port of AQfn itself does not need to compute `profitdata`; that logic lives at
the call site in `__init__.py`.

---

## 7. Data read paths

### From `data` (the order object)

| Field path | Used by action |
|------------|---------------|
| `data['data']['AQ']['SA']['Ask']` | SA |
| `data['data']['AQ']['SA-EA']['Ask']` | SA-EA |
| `data['data']['AQ']['BA']['Bid']` | BA |
| `data['data']['AQ']['BA-EA']['Bid']` | BA-EA |

These fields are set at order-open time (in `magnetic_route` and similar helpers)
and are the **bid/ask prices captured at the moment the order was opened**.

### From `point` (current candle)

| Field | Accessed when |
|-------|--------------|
| `point['bidaskdata']` | presence check first; then `[-1][0]` (ask) or `[-1][1]` (bid) |

### AQglobal keys touched

**None.** These functions are pure; no AQglobal reads or writes.

### Other shared state

**None.** No TPAction, history, orders, XXAQP, FrA, SvA, SSData, or
MagrouteData is accessed.

---

## 8. External dependencies

| Symbol | Source |
|--------|--------|
| `inf` | `modules/types.py:4` — `inf = float('inf')` — imported via `from ...types import *` at C4Buy.py:1 |

No other helpers are called; the functions are self-contained arithmetic.

---

## 9. Faithful-port risks

| Risk | Detail |
|------|--------|
| **`!= "None"` is a string compare** | The guard checks `point['bidaskdata'] != "None"` (the string), NOT `!= None` (Python None). If the static run puts the Python None object into the key rather than omitting the key, the guard still passes and `[-1][1]` would be attempted on None → AttributeError. Port must replicate the exact string-sentinel check. |
| **Unconditional negation on SA/SA-EA** | `AQ * -1 if AQ > 0 else AQ * -1` looks like a conditional but always negates. Do not optimise to "negate only when positive". |
| **BTC 0.1 scaling is on operands, not result** | `bid*0.1 - ref*0.1` vs `(bid - ref)*0.1` differ only in floating-point precision. Must replicate operand-level scaling to avoid bit-level divergence in edge prices. |
| **Static-run `AQ = inf`** | When bidaskdata is absent, AQfn returns `inf` (positive infinity). The caller then substitutes `profitdata`. Port of the call site must apply the same 7-condition inf-check. |
| **`math.isnan` on `AQ`** | The caller also guards `math.isnan(AQ)`. If `AQ` is NaN for any reason (e.g. `inf - inf`), profitdata is used. This implies `data['data']['AQ'][action]['Ask']` or `['Bid']` could itself be `inf` in degenerate cases. |
| **`action` is always `next(iter(...))` = insertion-order first key** | In Python 3.7+ dicts are ordered by insertion. The action passed to AQfn is always the FIRST key of `o['data']['AQ']`. If the order dict has two keys (e.g. `BA-EA` containing both BA and EA entries), only the first matters for AQfn dispatch. |
| **No `EA` action branch** | There is no `elif action == "EA"` in either function. An order whose AQ dict's first key is `"EA"` would fall through all branches with `AQ` undefined → `UnboundLocalError`. Verify order construction never produces first-key `"EA"` in isolation. |
