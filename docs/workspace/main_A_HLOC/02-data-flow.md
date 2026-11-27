# System A — Complete Data Flow

> Documents every transformation from raw `.npy` files to the final `Transferdata_tablereal` row.

---

## 1. Input Data Sources

System A reads two `.npy` files per currency pair from `main_crypto/datastatic/`:

| File | Purpose | Format |
|------|---------|--------|
| `output_ohlc_{pair}_march.npy` | Minute OHLC candles | MT5-tuple (aeth/abtc/fxeth/fxbtc) or Polygon-dict (peth/pbtc) |
| `bidask_{pair}_march.npy` | Bid/ask ticks | List of `[timestamp_ms, bid, ask]` |

### 1.1 Pair Platform Matrix

| Pair | Platform | Currency | OHLC Format | SR Set |
|------|----------|----------|-------------|--------|
| aeth  | amarkets | ETH-USD | MT5 tuple     | ETH (96 levels) |
| abtc  | amarkets | BTC-USD | MT5 tuple     | BTC (30 levels) |
| peth  | poly     | ETH-USD | Polygon dict  | ETH (96 levels) |
| pbtc  | poly     | BTC-USD | Polygon dict  | BTC (30 levels) |
| fxeth | fx       | ETH-USD | MT5 tuple     | ETH (96 levels) |
| fxbtc | fx       | BTC-USD | MT5 tuple     | BTC (30 levels) |

### 1.2 MT5 Tuple Format (aeth, abtc, fxeth, fxbtc)

Raw numpy array of structured tuples:
```
(timestamp_seconds, open, high, low, close, volume, tick_count, vwap)
```
Example: `(1709163600, 3520.5, 3522.1, 3519.2, 3521.8, 0.0, 42, 3521.3)`

Conversion step: `convert_mt5_tuples()` in `refactor_runner.py` transforms each tuple into a dict:
```python
{"t": timestamp_sec * 1000,  # → milliseconds
 "o": open, "h": high, "l": low, "c": close,
 "v": volume, "n": count, "vw": vwap}
```

### 1.3 Polygon Dict Format (peth, pbtc)

Already dicts from Polygon.io API:
```python
{"t": 1709163600000,   # timestamp already in milliseconds
 "o": 3520.5, "h": 3522.1, "l": 3519.2, "c": 3521.8,
 "v": 125.0, "n": 342, "vw": 3521.4}
```
Used as-is (no conversion).

### 1.4 Bid/Ask Tick Format

```
[[timestamp_ms, bid_price, ask_price], ...]
```
Example:
```
[[1709163600123, 3521.75, 3521.85],
 [1709163600456, 3521.80, 3521.90], ...]
```
Loaded via `.tolist()` from the numpy array.

---

## 2. Data Transformation Pipeline

```mermaid
flowchart LR
    A[.npy files] --> B[load_ohlc_static]
    B --> C{raw_mt5?}
    C -->|yes: aeth/abtc/fxeth/fxbtc| D[convert_mt5_tuples]
    C -->|no: peth/pbtc| E[use as-is]
    D --> F[combine_data_static]
    E --> F
    G[bidask .npy] --> F
    F --> H[SR init<br/>types.initialize]
    H --> I[writeRequiredProperties<br/>MACD / Signal / EMA]
    I --> J[xlabel_set]
    J --> K[per-candle loop]
    K --> L[Transferdata_tablereal]

    style A fill:#ffb
    style L fill:#bfb
```

### 2.1 `load_ohlc_static(pair)` — `refactor_runner.py` ~line 280

Reads the `.npy` file via `np.load(...)`. Returns raw array. No transformation.

### 2.2 `convert_mt5_tuples(raw)` — `refactor_runner.py` ~line 300

Only called for MT5 pairs. Iterates the structured array and produces `list[dict]` with timestamp in **milliseconds** (multiplied by 1000 from seconds).

### 2.3 `combine_data_static(ohlc_dicts, bidask_list)` — `refactor_runner.py` ~line 320

**Legacy (main_crypto):** Uses pandas merge on timestamp.
**Refactor (System A):** Pure-Python pass — for each OHLC candle, find the latest bid/ask tick with `timestamp_ms ≤ candle_t`. Last-tick lookup is what `HCLatest()` expects.

Output: list of dicts each containing `{t, o, h, l, c, v, n, vw, bid, ask, bidaskdata}`
where `bidaskdata` = the list of all ticks within this candle's minute (for downstream per-candle bid/ask accuracy).

### 2.4 SR Initialization — `types.initialize(sr_levels, combined)`

Walks through every candle and attaches `mainSR`, `nextR`, `nextS` fields based on the price vs hardcoded SR level list. See [04-business-logic.md](04-business-logic.md) §4 for the full SR rules.

### 2.5 `writeRequiredProperties(combined, stremData=True)` — `indicators/base_indicator.py`

Per-candle EMA/MACD/Signal computation:
- EMA12 = `EMA(close, 12, prev_ema12)`
- EMA26 = `EMA(close, 26, prev_ema26)`
- MACD = EMA12 − EMA26 (valid from candle ~26)
- Signal = EMA(MACD, 9, prev_signal) (valid from candle ~35)

**State:** Carried in module-level `_state = IndicatorState()`. Reset between pairs via `reset_indicator_state()`.

### 2.6 `xlabel_set(combined)` — `refactor_runner.py`

Adds `xlabel` field (formatted datetime string) to each candle. These labels populate `GlobalState().xlabels` for downstream reference.

### 2.7 Per-Candle Loop

The runner iterates `for i, point in enumerate(combined)`, calls `CycleEngine.process(ctx)`, and accumulates emitted rows until `capture_rows` is reached or the dataset exhausts.

---

## 3. OHLC Candle Schema — Evolution Through Pipeline

### 3.1 After Raw Load (MT5 path)

| Field | Type | Source | Description |
|-------|------|--------|-------------|
| `t`   | int   | MT5 tuple[0] × 1000 | Millisecond timestamp |
| `o`   | float | MT5 tuple[1] | Open |
| `h`   | float | MT5 tuple[2] | High |
| `l`   | float | MT5 tuple[3] | Low |
| `c`   | float | MT5 tuple[4] | Close |
| `v`   | float | MT5 tuple[5] | Volume |
| `n`   | int   | MT5 tuple[6] | Tick count |
| `vw`  | float | MT5 tuple[7] | Volume-weighted avg price |

### 3.2 After `combine_data_static` (bid/ask attached)

Adds:
| Field | Type | Source | Description |
|-------|------|--------|-------------|
| `bid` | float\|None | Last tick within candle | Latest bid at candle close |
| `ask` | float\|None | Last tick within candle | Latest ask at candle close |
| `bidaskdata` | list | All ticks within candle | Per-candle bid/ask history |

### 3.3 After `types.initialize` (SR fields)

Adds (all may be None at candle 0):
| Field | Type | Description |
|-------|------|-------------|
| `mainSR`  | float\|None | Nearest SR level price |
| `nextR`   | float\|None | Next resistance above mainSR |
| `nextS`   | float\|None | Next support below mainSR |
| `mainSR_n`| int\|None   | Index into `_ETH_SR` / `_BTC_SR` |
| `o_nextR` / `o_nextS` / `o_mainSR` | float\|None | Populated only after `_updateLines()` call (L-016) |
| `breach_status` | int | `MAIN_SR_BREACHED=0x01` or `MAIN_SR_BREACHED__NEXTS=0x02` |

### 3.4 After `writeRequiredProperties` (indicators)

Adds:
| Field | Type | Valid From | Description |
|-------|------|------------|-------------|
| `ema12` | float | candle 12 | 12-period EMA on close |
| `ema26` | float | candle 26 | 26-period EMA on close |
| `macd`  | float\|None | candle 26 | EMA12 − EMA26 |
| `signal`| float\|None | candle 35 | 9-EMA of MACD |
| `under_signal` | bool | candle 35 | `macd < signal` |
| `over_signal`  | bool | candle 35 | `macd > signal` |

### 3.5 After `xlabel_set`

Adds:
| Field | Type | Description |
|-------|------|-------------|
| `xlabel` | str | Formatted datetime (e.g. `"2024-02-29 16:49:00"`) |

### 3.6 Legacy PDH/PDL/MDH/MDL Fields

These fields ARE attached per candle but represent **incremental cycle-state tracking**, not function outputs. `secondary_indicators.py` functions are dead code in main_crypto (L-007). The `PDH`, `PDL`, `MDH`, `MDL` values seen in rows come from the C1–C6 state machine (`C1['pdl']`, `C2['mdl']` etc.) — not from per-candle computation.

---

## 4. Transferdata_tablereal Row Schema

Each emitted row is a Python dict with this exact field set. Field order matches `main_crypto` for diff-ability.

### 4.1 Time & Prices

| Field | Type | Source Function | Example |
|-------|------|-----------------|---------|
| `time` | str | `candle.xlabel` | `"2024-02-29 16:49:00"` |
| `open` | float | `point['o']` | `3521.8` |
| `close` | float | `point['c']` | `3521.5` |
| `bid` | float\|None | Last tick's bid | `3521.75` |
| `ask` | float\|None | Last tick's ask | `3521.85` |

### 4.2 Indicators

| Field | Type | Source |
|-------|------|--------|
| `macd` | float\|None | `point['macd']` |
| `signal` | float\|None | `point['signal']` |
| `pdh` | float\|None | Cycle tracking (`C1['pdh']` etc.) |
| `pdl` | float\|None | Cycle tracking |
| `mdh` | float\|None | Cycle tracking |
| `mdl` | float\|None | Cycle tracking |

In `HCLatest()` rows: `macd=signal=None`. In `tableinfoHC()` rows: same. In `tableinfo()` fC branch: `mdl/pdl` populated, `mdh/pdh=None`. In `tableinfo()` sC branch: `mdh/pdh` populated, `mdl/pdl=None`.

### 4.3 Cycle & Cross

| Field | Type | Source | Description |
|-------|------|--------|-------------|
| `MC_id` | str | `uuid4()[:8]` | 8-char hex — DIFFERENT per run (structural match only) |
| `cross` | str | `_cross_str(cross_val)` | `"+1stC"` / `"-1stC"` / `"+2ndC"` / `"-2ndC"` |
| `crossnum` | int | Raw cross count | 1–5 in normal runs; hardcoded 1 in `tableinfoHC` |
| `MR` | int\|str\|None | `_mr_field(mp)` | `1` / `2` / `3` / `"MCEND"` |
| `action` | str\|None | Track lifecycle | `"BUY"`, `"TP"`, `"VOID"`, `"-2ndC"`, `"HIT"`, etc. |
| `formula` | str\|None | Pattern detection | `"sling"` / `"twin1"` / `"twin2"` / `"F02"` / `"F03"` |

### 4.4 Routes & Track Path

| Field | Type | Source | Notes |
|-------|------|--------|-------|
| `route` | str\|None | `RowBuilder._routecheck` | Usually None; only set on rare TpPdL conditions |
| `TpPdLnum` | int\|str\|None | Track state | Integer (1–6) or string key (`"C5"` for C5_Double) |
| `TpPdLtype` | str\|None | Track state | `"Single"` / `"Double"` / etc. |
| `TpPdLtime` | str\|None | Track history | Timestamp of TpPdL activation |
| `MS/CBS/TP-PdL` | str\|None | Track event | Composite event identifier |

### 4.5 AQ-Related (System A scope = initial state only)

| Field | Type | Source | Notes |
|-------|------|--------|-------|
| `AQSingleData` | dict | `AQSingleState().snapshot()` | **Initial state**: `dataTemp()` factory. System B will mutate this. |
| `AQnum` | int\|None | Track state | AQ number assignment |
| `AQGTAtype` | str\|None | Track state | GTA type (out of scope for System A) |
| `DomainName` | str\|None | Track state | Domain classification |
| `EntryType` | str\|None | Track state | Entry classification (partial) |
| `ExitType` | str\|None | Track state | Exit classification (partial) |

### 4.6 Internal Tracking Fields (SKIP in parity)

| Field | Purpose |
|-------|---------|
| `bidaskdata` | Per-candle tick list — not compared |
| `time_x`, `time_y` | Pandas merge artifacts — not compared |
| `n`, `v`, `vw` | Volume/count — not compared |
| `_cycle_engine_result` | Internal debug info — not compared |
| `_source` | `"tracker_driven"` or `"cross_event_fallback"` — refactor-only metadata |

---

## 5. Bid/Ask Merge Detail

### 5.1 Legacy (main_crypto)

Uses `pandas.merge_asof(ohlc, bidask, on='t', direction='nearest')`. Each candle receives the bid/ask tick with the timestamp closest to the candle's timestamp.

### 5.2 Refactor (System A)

Pure-Python two-pointer merge:
```python
for each candle c:
    while bidask_idx < len(bidask) and bidask[bidask_idx][0] <= c['t']:
        bidask_idx += 1
    c['bid'] = bidask[bidask_idx-1][1]
    c['ask'] = bidask[bidask_idx-1][2]
    c['bidaskdata'] = [...]  # all ticks within [c['t'], next_c['t'])
```

### 5.3 Why Last Tick (not merge-asof nearest)

`HCLatest()` in main_crypto reads `bidaskdata[-1]` — the LAST tick within the candle. The refactor's last-tick selection matches this behavior exactly. Using pandas `merge_asof` with `direction='backward'` achieves the same effect.

### 5.4 Current Harness Limitation

The current `.npy` test snapshots have empty `bidaskdata` for most candles — `bid=ask=None` in test rows. This does NOT indicate a bug; the bid/ask logic is complete but the test dataset lacks per-candle tick data. Not blocking.

---

## 6. SR Level Data Flow

### 6.1 Hardcoded Level Lists

Defined in `refactor_runner.py` (mirrored from `main_crypto`):

- **`_ETH_SR`** — 96 levels: `1495.25, 1530.25, …, 5012.17`
- **`_BTC_SR`** — 30 levels: `40000, 41500, 43000, …, 83500` (1500-unit spacing)

### 6.2 SR Initialization

```python
types.initialize(sr_levels, combined_candles)
# Internally calls SRManager.setlines() for every candle
```

### 6.3 `SRManager.setlines()` — last-match semantics

For each candle price, iterate `sr_levels` and find the HIGHEST level below the price. No `break` — loop runs to completion (critical; see L-014).

```python
main_sr = None
for level in sr_levels:
    if level <= price:
        main_sr = level       # keep updating — last-match wins
    # NO break — main_crypto behavior
```

### 6.4 `SRManager.breach()`

Returns integer constants:
- `MAIN_SR_BREACHED = 0x01` — price crossed mainSR
- `MAIN_SR_BREACHED__NEXTS = 0x02` — price crossed nextS
- `0` — no breach

### 6.5 SR Output in Rows

SR values flow into row fields indirectly — via cycle state tracking. The row `pdl` / `mdl` etc. come from `C1['pdl']`, `C2['mdl']`, which are set by `status_processor` using SR-managed prices.

---

## 7. Cross-Pair Isolation

Each pair must run in an isolated Python process. Otherwise `GlobalState` and `TrackerManager` singletons contaminate results (L-063 / E-032).

### 7.1 Wrong Pattern (DO NOT DO)

```python
# BAD — GlobalState leaks between pairs
for pair in ALL_PAIRS:
    run_pair(pair)        # ← same process, same singletons
```

### 7.2 Correct Pattern (subprocess)

```bash
for pair in aeth abtc fxeth fxbtc peth pbtc; do
    python refactor_crypto/tests/harness/refactor_runner.py $pair
done
```

### 7.3 In-Process Reset Helpers (safety net)

```python
from refactor_crypto.indicators.base_indicator import reset_indicator_state
from refactor_crypto.indicators.cross import reset_cross_state

reset_indicator_state()   # resets _state = IndicatorState()
reset_cross_state()       # resets _last_cross = None
# NOTE: GlobalState and TrackerManager have no reset() — subprocess isolation required
```

### 7.4 Detection Signal

If refactor candle count diverges wildly from main_crypto (e.g., abtc 128 vs 433), suspect `GlobalState` contamination. Verify each pair via isolated subprocess run before claiming parity.

---

## 8. Final Row Delivery

After emission, rows are collected into `rows_produced[]` in the runner. When `len(rows_produced) >= capture_rows`, the harness stops, serializes to JSON, and writes to `tests/harness/results/{pair}_refactor.json`. The companion `{pair}_main_crypto.json` is produced by `main_crypto_runner.py`. `diff_engine.py` compares them row-by-row.

**Snapshot format:**
```json
{
  "pair": "aeth",
  "status": "ok",
  "candles_processed": 322,
  "rows": [ {row1}, {row2}, {row3} ],
  "metadata": { ... }
}
```

---

*Data flow doc version: 1.0 — 2026-04-19*
