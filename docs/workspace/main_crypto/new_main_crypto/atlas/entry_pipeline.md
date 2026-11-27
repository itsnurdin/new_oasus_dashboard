# Atlas: entry_pipeline

**Region:** entry_pipeline
**Sources:** `reference_main_crypto2/main1.py` (lines 1–218) + `reference_main_crypto2/main2.py` (lines 1–351)
**Status:** READ-ONLY golden spec — do NOT edit reference files.
**Last mapped:** 2026-06-27

---

## 1. Source Files and Line Ranges

| File | Lines | Role |
|------|-------|------|
| `main1.py` | 1–218 | Top-level orchestrator: WebSocket message entry, state globals, per-message processing loop, DB insert |
| `main2.py` | 1–351 | Support classes: `Getdata` (HLOC + bidask fetching), `DatabaseHandler` (Postgres upsert), `GlobalVariables` (singleton, unused in hot path) |

Note: despite the filenames, `main1.py` imports from `main2.py` — `main1` is the runtime entry point; `main2` provides the data-access and DB layers.

---

## 2. Module-Level Globals (main1.py)

These are PROCESS-SCOPED singletons — one set per running process per (currency_pair, platform) combination. In the refactor they must be isolated per engine instance.

| Name | Type | Initial value | Role |
|------|------|---------------|------|
| `all_data` | `list` | `[]` | Accumulated OHLC candle list, grows each tick |
| `xlabels` | `list` | `[]` | Parallel list of `datetime` (America/New_York) for each candle in `all_data` |
| `cycles` | `list` | `[]` | Accumulates `pm['cycles']` return from each `perMinute` call |
| `history` | `list` | `[]` | Declared but not used in `main1.py` hot path |
| `all_data2` | `int` | `0` | Debug counter, commented out in production path |
| `awal` | `bool` | `True` | "First call" flag: `True` until after the first successful DB insert loop |
| `timezones` | `list[str]` | `['newyork','rio','mexico']` | Target TZ names for multi-table DB insert |

---

## 3. Public Functions

### 3.1 `process_message(msg_data, currency_pair, platform)` — main1.py:178

**Signature:** `process_message(msg_data: Any, currency_pair: str, platform: str) -> None`

**Entry point** for each incoming WebSocket tick. Orchestrates the full per-candle pipeline.

**Reads globals:** `all_data`, `all_data2`, `xlabels`, `awal`, `timezones`, `modules.cycles.Transferdata_tablereal`
**Writes globals:** `all_data`, `awal` (sets to `False` after first batch insert)

**Control flow (exact order):**

1. Print diagnostic: `"{currency_pair} - {platform} || len check: {len(all_data)}"`.
2. Construct `Getdata(currencyPairVal(currency_pair), platform, bundle_flag, msg_data)` where `bundle_flag = True if len(all_data)==0 or awal==True else False`.
3. Call `dataSetup.getDataHloc()` → `dataRaw`.
4. Call `dataSetup.getDatabidask()` → `dataSpread`.
5. Call `processDataRaw(dataRaw, getSRcgf(currency_pair, platform), all_data, platform)` → reassign `all_data`.
6. Print diagnostic: `"{currency_pair} - {platform} || xlabels: {xlabels[-1]}"`.
7. If `dataSpread is not None`: call `combineData(all_data, dataSpread)` → reassign `all_data`.
8. Call `runMain(all_data, tagAwal=True if len(modules.cycles.Transferdata_tablereal)==0 else False, currencyPair=currencyPairVal(currency_pair).lower())`.
9. Construct `DatabaseHandler(db_name="forex")`.
10. Read `modules.cycles.Transferdata_tablereal` as `data_table`.
11. **Branch on `awal`:**
    - If `awal is True` (first call): for each `tableTZ` in `timezones`:
        - `truncate_table(tableResult(currency_pair, platform, tableTZ))`
        - `batch_insert(tableResult(currency_pair, platform, tableTZ), data_table, tableTZ)` (inserts ALL rows)
        - Set `awal = False` after the loop.
    - If `awal is False` (subsequent calls): for each `tableTZ` in `timezones`:
        - Iterate over `modules.cycles.Transferdata_tablereal[-3:]` (last 3 rows only).
        - For rows where `dataTable['time'] == xlabels[-1].strftime('%Y-%m-%d %H:%M:%S')` AND `dataTable['MC_id'] is not None`: call `batch_insert(...)` for that single row.
12. Call `db_handler.disconnect()`.

**Non-obvious detail — `awal` gate:**
The `awal` flag is set to `False` AFTER the first insert loop completes (line 207). On the first call `bundle_flag=True` is passed to `Getdata`, which fetches the full OHLC history bundle. On subsequent calls `bundle_flag=False`, so only a single new candle is fetched. This means the EMA cold-start happens exactly once at the start of a process lifetime.

**Non-obvious detail — `tagAwal` in `runMain`:**
`tagAwal` is NOT the module-level `awal`; it is `True if len(modules.cycles.Transferdata_tablereal)==0 else False`. On the very first call (before any cycles have emitted rows) `tagAwal=True`, triggering the full replay loop inside `runMain`. On all subsequent calls `tagAwal=False`.

---

### 3.2 `processDataRaw(dataRaw, all_sr, alldata, platform)` — main1.py:25

**Signature:** `processDataRaw(dataRaw: list, all_sr: list, alldata: list, platform: str) -> list`

**Returns:** the updated `alldata` list (mutated in-place AND returned).

**Exact steps:**

1. **Poly reversal (line 27):** `if platform == "poly": dataRaw = dataRaw[::-1]`
   — Polygon API returns candles DESCENDING; this flips them to ASCENDING order so the rest of the engine sees chronological order.
2. **Accumulate:**
   - If `len(alldata) == 0`: `alldata = dataRaw` (full initial load).
   - Else: `alldata.append(dataRaw[0])` (single new candle appended).
3. Call `types.initialize(all_sr, alldata)` — this is `SRManager.setlines(all_sr, alldata)`, which scans ALL candles to find the `mainSR` bracket. **Mutates `SRManager` state in-place.** Called on EVERY tick.
4. Call `writeRequiredProperties(alldata, stremData=True)` — attaches `i` (index), `macd`, `signal` fields to each candle dict in-place (see section 5).
5. Call `xlabel_set(alldata, platform)` — computes `xlabels` for all candles.
6. Return `alldata`.

**Critical risk:** Steps 3–5 all mutate `alldata` in-place. `types.initialize` is called every tick with the full candle history, rescanning all candles to recompute `mainSR`. The refactor must replicate this "rescan on every tick" behaviour exactly.

---

### 3.3 `xlabel_set(alldata, platform)` — main1.py:37

**Signature:** `xlabel_set(alldata: list, platform: str) -> None`

**Reads globals:** `awal`
**Writes globals:** `xlabels`, `types.xlabels`, `modules.cycles.xlabels`

Converts all candle timestamps to `America/New_York` timezone and stores the resulting `datetime` list in THREE module-level locations.

**Timestamp convention:** each candle has `entry['t']` in **milliseconds since epoch**. Conversion always divides by 1000 before `fromtimestamp`.

**Branch logic:**

```
if platform == "poly" OR awal is False:
    # simple path (lines 48): all candles converted uniformly
    xlabels = [
        datetime.fromtimestamp(entry['t'] / 1000, pytz.timezone('GMT'))
              .astimezone(ny_timezone)
        for entry in alldata
    ]
else:
    # non-poly AND awal==True path (lines 50-61):
    #   1. Compute last_sunday_october for current year (America/New_York localized).
    #   2. For each candle:
    #      - Convert from GMT
    #      - If timestamp >= last_sunday_october: add timedelta(hours=0)  ← placeholder, no-op
    #      - Append .astimezone(ny_timezone)
    xlabels = [...]
```

**Non-obvious detail:** The `else` branch DST adjustment is a placeholder `timedelta(hours=0)` — it does NOTHING. Both branches produce identical results except for code path. The only behavioural difference between branches is the `last_sunday_october` computation occurring (wastefully) in the `else` branch. The refactor should replicate the same placeholder behaviour exactly to avoid any edge-case divergence.

**Non-obvious detail — triple write:**
After building `xlabels` locally, the function writes it to:
- `xlabels` (module-level in `main1.py`) via the `global xlabels` declaration
- `types.xlabels` (line 62)
- `modules.cycles.xlabels` (line 63)

All three must be kept in sync in the refactor.

---

### 3.4 `runMain(data, tagAwal, currencyPair)` — main1.py:119

**Signature:** `runMain(data: list, tagAwal: bool, currencyPair: str) -> None`

**Reads globals:** `cycles`
**Writes globals:** `cycles` (appends)

**Branch:**

- If `tagAwal is True` (full replay mode): iterate `i` from `1` to `len(data)+1` (exclusive). For each `i`, call `perMinute(i, data[:i][-2:], types.SRM, len(data), True, currencyPair)`. Append `pm['cycles']` if truthy.
- If `tagAwal is False` (single-candle mode): call `perMinute(data[-1]["i"], data[-2:], types.SRM, len(data), False, currencyPair)`. Append `pm['cycles']` if truthy.

**Non-obvious detail — slice `data[:i][-2:]`:** `perMinute` only ever receives the LAST TWO candles of the slice (current + previous). The full history `data[:i]` is NOT passed to `perMinute`; only the trailing 2-element window.

**Non-obvious detail — hardcoded `True` on replay:** Inside the `tagAwal=True` branch, `perMinute` is always called with `awal=True` (the 5th argument is hardcoded `True`, not `tagAwal`). This is intentional — the comment shows the previous version used `tagAwal`.

**`perMinute` signature (modules/__init__.py:11):**
```python
def perMinute(i, data: List[dict], sr: SRManager, lenght_data, awal, currency):
    srb = 0  # sr.breach is commented out
    crosses = process(data[-1], data[0], srb, sr, lenght_data, awal, currency)
    checkNews(datetime.fromtimestamp(data[-1]['t']/1000))
    return {'srb': srb, 'cycles': crosses}
```
`srb` is always `0` (breach detection commented out).

---

### 3.5 `getSRcgf(currency_pair, platform)` — main1.py:105

**Signature:** `getSRcgf(currency_pair: str, platform: str) -> list`

Returns SR line list from environment variable. Six combinations: `{BTC-USD, ETH-USD} x {amarkets, poly, fx}`. Reads env vars: `allsr_btcusd_amarkets`, `allsr_ethusd_amarkets`, `allsr_btcusd_poly`, `allsr_ethusd_poly`, `allsr_btcusd_fx`, `allsr_ethusd_fx`. Uses `ast.literal_eval` to parse the string. Returns `list(...)`.

---

### 3.6 `currencyPairVal(currencyPair)` — main1.py:131

**Signature:** `currencyPairVal(currencyPair: str) -> str`

Maps `'ETH-USD'` → `'ETHUSD'`, `'BTC-USD'` → `'BTCUSD'`. Used to convert API-style pair names to MT5/engine-style names.

---

### 3.7 `tableResult(currencyPair, platform, cityTZ)` — main1.py:137

**Signature:** `tableResult(currencyPair: str, platform: str, cityTZ: str) -> str`

Returns the Postgres table name for a given (pair, platform, timezone) triple. 18-entry lookup table:

| cityTZ | pair | platform | table |
|--------|------|----------|-------|
| newyork | ETH-USD | amarkets | `amarkets_ethusd_result` |
| newyork | BTC-USD | amarkets | `amarkets_btcusd_result` |
| newyork | ETH-USD | poly | `poly_eth_result` |
| newyork | BTC-USD | poly | `poly_btc_result` |
| newyork | ETH-USD | fx | `fx_ethusd_result` |
| newyork | BTC-USD | fx | `fx_btcusd_result` |
| rio | ETH-USD | amarkets | `amarkets_ethusd_result_utcmin3` |
| rio | BTC-USD | amarkets | `amarkets_btcusd_result_utcmin3` |
| rio | ETH-USD | poly | `poly_eth_result_utcmin3` |
| rio | BTC-USD | poly | `poly_btc_result_utcmin3` |
| rio | ETH-USD | fx | `fx_ethusd_result_utcmin3` |
| rio | BTC-USD | fx | `fx_btcusd_result_utcmin3` |
| mexico | ETH-USD | amarkets | `amarkets_ethusd_result_utcmin6` |
| mexico | BTC-USD | amarkets | `amarkets_btcusd_result_utcmin6` |
| mexico | ETH-USD | poly | `poly_eth_result_utcmin6` |
| mexico | BTC-USD | poly | `poly_btc_result_utcmin6` |
| mexico | ETH-USD | fx | `fx_ethusd_result_utcmin6` |
| mexico | BTC-USD | fx | `fx_btcusd_result_utcmin6` |

---

### 3.8 `combineData(alldata, databidask)` — main1.py:80

**Signature:** `combineData(alldata: list, databidask: dict) -> list`
**Writes globals:** `all_data` (but also returns the modified `alldata`)

Merges the latest OHLC candle with bid/ask tick data via Pandas. Steps:
1. Take `alldata[-1]` as a one-row DataFrame.
2. Convert `ohlc_df['t']` from ms → datetime, subtract 4 hours (hardcoded: `pd.Timedelta(hours=4)`). This is NOT platform-dependent.
3. Convert `bidask_df['time']` from seconds → datetime, subtract 6 hours (hardcoded). Floor to minute.
4. Group bid/ask by minute, left-merge onto OHLC by time.
5. Fill missing `bidaskdata` with string `'None'`.
6. Re-encode `t` back to ms int64.
7. Replace `alldata[-1]` with the merged dict.

**Port risk:** The hardcoded `-4h` and `-6h` offsets are production-specific and likely incorrect for static-npy replay. In the clean-arch refactor this function is irrelevant for parity testing (static npy has no live bid/ask feed). Document it for completeness but do NOT port the offsets as magic constants.

---

### 3.9 `unpackTick(databidask)` — main1.py:66

**Signature:** `unpackTick(databidask) -> dict`

Converts an MT5 tick namedtuple to a plain dict with keys `time, bid, ask, last, volume, time_msc, flags, volume_real`. Unused in the active code path (commented-out call at line 85). Dead code for parity purposes.

---

## 4. `Getdata` Class (main2.py:200)

### `__init__(self, symbols, platform, bundle, rawdata=None)`

- `symbols`: MT5/engine symbol string (`'ETHUSD'`, `'BTCUSD'`).
- `platform`: `'amarkets'` | `'poly'` | `'fx'`.
- `bundle`: `True` = initial full-history fetch; `False` = single latest candle.
- `rawdata`: optional raw WebSocket payload (used in poly non-bundle path).

### `get_date(self)` — main2.py:228

Computes `self.date_from` and `self.date_to` relative to `datetime.now()`:
- `date_to` = today midnight.
- `date_from` = last Friday minus 21 days (i.e., approximately 4 weeks back from last Friday).
- TZ for poly: `pytz.utc`. TZ for amarkets/fx: `pytz.timezone("Europe/Kiev")`.

**Port note:** For static npy replay this date calculation is irrelevant (data is pre-loaded). The refactor's `StaticNpyOHLCProvider` replaces `Getdata` entirely.

### `getDataHloc(self, rawdata=None)` — main2.py:277

**Returns:** `list[dict]` of OHLC candles, each with keys `v, vw, o, c, h, l, t, n`.

**Per-platform behaviour:**

#### poly (bundle=True)
- Fetches from Polygon REST API (`RESTClient.get_aggs`).
- Env vars: `API_KEY_NEW`, `inTimeInterval`, `timeInterval`, `limitGetData`, `sortGetDataVal`.
- Returns descending candles (reversed in `processDataRaw`).
- `t` field: milliseconds, as returned by Polygon (UTC epoch ms).

#### poly (bundle=False)
- Constructs a single candle from `self.rawdata[0]` using keys `v, vw, o, c, h, l, s` (note: `'s'` maps to `'t'`).
- `n` is hardcoded `1`.

#### amarkets / fx (bundle=True)
- Connects to MT5 via `mt5linux.MetaTrader5(host=..., port=...)`.
- Host/port from env vars: `mt5_Amarkets_host` / `mt5_Amarkets_port` (amarkets) or `mt5_fx_host` / `mt5_fx_port` (fx).
- Calls `mt5.copy_rates_from_pos(symbol, mt5.TIMEFRAME_M1, 0, count_minutes())`.
- Raw MT5 rows are tuples: `(time_s, open, high, low, close, tick_vol, spread, real_vol)`.
- Conversion to dict:
  ```
  't': int(row[0]) * 1000 + tz_offset_ms
  'o': float(Decimal(str(row[1])))
  'h': float(Decimal(str(row[2])))
  'l': float(Decimal(str(row[3])))
  'c': float(Decimal(str(row[4])))
  'v': int(row[5])
  'vw': int(row[7])
  'n': int(row[6])
  ```

**CRITICAL — per-platform `t` field encoding (main2.py:323):**

```python
't': int(row[0]) * 1000 + (0 if self.platform == 'fx' else -(3 * 60 * 60 * 1000))
```

| Platform | `t` formula | Net offset from MT5 unix_s |
|----------|-------------|---------------------------|
| `fx` | `unix_s * 1000 + 0` | 0 ms (UTC) |
| `amarkets` | `unix_s * 1000 - 3_600_000*3` | −3 hours |

The commented-out alternative uses Kiev offset dynamically; the ACTIVE line is the HARDCODED version above. The refactor must use the hardcoded offsets to match reference output.

**Non-obvious detail — `Decimal` wrapping:** `float(Decimal(str(row[N])))` is used for OHLC values on MT5 platforms. This avoids floating-point representation errors from raw MT5 doubles. `vw` and `v` use direct `int()` cast from MT5 tuple positions 7 and 5.

#### amarkets / fx (bundle=False)
- Calls `mt5.copy_rates_from_pos(symbol, 1, 0, 1)` (TIMEFRAME is `1`, not `mt5.TIMEFRAME_M1`).
- Same dict conversion as bundle=True.

### `getDatabidask(self)` — main2.py:237

**Returns:** `dict | None`

- If `bundle=True`: returns `None` (live tick not fetched on initial load).
- If `bundle=False`: fetches `mt5.symbol_info_tick(self.symbols)` and converts to dict. Returns `None` (via `return databidask`) if MT5 returns `None`.
- Platform branch for MT5 connection: `fx` → fx host/port; everything else → amarkets host/port. No poly path (poly has no MT5 connection).

**Note:** `getDatabidask` always connects to MT5 regardless of platform, even for poly. This is a live-trading artefact; for static npy replay `getDatabidask` is never called.

### `count_minutes(self)` — main2.py:271

Returns integer minutes between `date_from` and `date_to`. Used only for MT5 bundle fetch count.

---

## 5. `DatabaseHandler` Class (main2.py:46)

### `__init__(self, db_name: str)`

Stores `db_name`; initialises `connection = None`. No auto-connect.

### `connect(self)`

Lazy connection via `psycopg2.connect` using env vars `db_user`, `db_pass`, `db_port`, `db_host`.

### `disconnect(self)`

Closes and nulls connection.

### `truncate_table(self, table: str)`

`TRUNCATE TABLE {table} RESTART IDENTITY CASCADE`. Called on first-run for every (pair, platform, tz) table.

### `offsetTZ(self, cityTZ: str) -> int`

| cityTZ | offset |
|--------|--------|
| `'newyork'` | `-5` |
| `'rio'` | `-3` |
| `'mexico'` | `-6` |

**Port risk:** This offset is HARDCODED as New York = UTC-5 (EST), ignoring DST. When running in EDT (UTC-4) the offset is wrong by 1 hour. The reference uses this hardcoded value; the refactor must replicate exactly.

### `convert_timezone(self, time_str, from_offset, to_offset) -> str`

Simple arithmetic: parses `'%Y-%m-%d %H:%M:%S'`, adds `(to_offset - from_offset)` hours, returns formatted string. No DST awareness.

### `batch_insert(self, table: str, data: List[Dict], cityTZ: str)` — main2.py:107

**Insert logic:**

1. `convert_timezone(row['time'], from_offset=-5, to_offset=self.offsetTZ(cityTZ))` — converts the stored New York time string to the target city's time. `from_offset` is hardcoded `-5` (EST).

   **Active comment (line 132–133):** There is a commented-out alternative that uses the live New York UTC offset dynamically. The ACTIVE code uses the hardcoded `-5`.

2. Builds `pk` string: `"{datetime}_{current_datetime_ms}_{MR}_{MC_id}_{EntryType_or_ExitType_prefix}_{uuid4_8chars}"`. The `uuid4` in the pk is DIFFERENT from the `mc_id` uuid; this is a uniqueness suffix only.

3. Column mapping for INSERT:

| Column | Source field | Coercion |
|--------|-------------|---------|
| pk | constructed | str |
| time | `row['time']` (after TZ convert) | `convert_to_datetime` (isoformat→%Y-%m-%d %H:%M:%S) |
| crossnum | `row['crossnum']` | as-is |
| MR | `row['MR']` | as-is |
| MC_id | `row['MC_id']` | as-is |
| EntryType | `row['EntryType']` | as-is |
| ExitType | `row['ExitType']` | as-is |
| AQnum | `row['AQnum']` | `float(...)` or `None` |
| AQGTAtype | `row['AQGTAtype']` | as-is |
| formula | `row['formula']` | as-is |
| action | `row['action']` | as-is |
| MS_CBS_TPPdL | `row['MS/CBS/TP-PdL']` | as-is |
| cross_data | `row['cross']` | as-is |
| open | `row['open']` | `float(...)` or `None` |
| close | `row['close']` | `float(...)` or `None` |
| bid | `row['bid']` | `float(...)` or `None` |
| ask | `row['ask']` | `float(...)` or `None` |
| macd | `row['macd']` | `float(...)` or `None` |
| signal | `row['signal']` | `float(...)` or `None` |
| mdl | `row['mdl']` | `int(...)` or `None` |
| pdl | `row['pdl']` | `int(...)` or `None` |
| mdh | `row['mdh']` | `int(...)` or `None` |
| pdh | `row['pdh']` | `int(...)` or `None` |
| route | `row['route']` | as-is |
| TpPdLnum | `row['TpPdLnum']` | `str(...)` or `None` |
| TpPdLtime | `row['TpPdLtime']` | `convert_to_datetime(...)` or `None` |

4. Uses `psycopg2.extras.execute_values(..., page_size=100)`.
5. Errors in individual rows are caught and printed (not re-raised); the batch may be partially inserted.

---

## 6. `GlobalVariables` Class (main2.py:329)

Singleton (thread-unsafe `__new__` pattern). Properties: `data` (`[]`), `srh` (`[]`), `cycles` (`[]`). Instantiated as `global_vars = GlobalVariables()` at module level. **NOT used in the hot path** — `all_data` in `main1.py` is the live accumulator, not `global_vars.data`.

---

## 7. State Read/Written Across Module Boundaries

| State | Location | Written by | Read by |
|-------|----------|-----------|---------|
| `all_data` | `main1.py` global | `processDataRaw`, `combineData`, `process_message` | `runMain`, `process_message` |
| `xlabels` | `main1.py` global | `xlabel_set` | `process_message` (for time-match filter) |
| `types.xlabels` | `modules/types.py` global | `xlabel_set` | `modules/cycles/__init__.py` (14 mc_id sites) |
| `modules.cycles.xlabels` | `modules/cycles/__init__.py` global | `xlabel_set` | cycle engine internally |
| `modules.cycles.Transferdata_tablereal` | `modules/cycles/__init__.py` global | cycle engine `DataDetailTable` calls | `process_message` (for DB insert) |
| `awal` | `main1.py` global | `process_message` | `xlabel_set`, `process_message` |
| `intial_sma` | `modules/base_indicator.py` global | `ema()` (one-way: True→False) | `writeRequiredProperties`, `ema` |
| `latest_ema12` | `modules/base_indicator.py` global | `ema()` | `ema()` |
| `latest_ema26` | `modules/base_indicator.py` global | `ema()` | `ema()` |
| `types.SRM` | `modules/types.py` module-level | `types.initialize` = `SRM.setlines` | `runMain` → `perMinute` → `process` |
| `cycles` | `main1.py` global | `runMain` | not consumed downstream (debug only) |

---

## 8. `writeRequiredProperties` Contract (modules/base_indicator.py:223)

Called as `writeRequiredProperties(alldata, stremData=True)` from `processDataRaw`.

**With `stremData=True` (live streaming mode):**

- Branch 1 — if `'macd' not in data[0]` (first time — no macd yet computed on any candle):
  - Full loop over all candles: assign `data[i]['i'] = i`.
  - `i < 26`: set `macd=None`, `signal=None`, continue.
  - `26 <= i < 35`:
    - If `intial_sma` is True: `macd(data[:i])` (list path, triggers SMA bootstrap).
    - If `intial_sma` is False: `macd(data[i])` (dict path, uses cached EMAs).
    - `signal = None`.
  - `i >= 35`: `macd = round(macd(data[:i]), 5)`, `signal = round(signal(macd_val, data[i-1]['signal']), 2)`.

- Branch 2 — if `'macd'` already present (subsequent calls, only last candle is new):
  - `data[-1]['i'] = data[-2]['i'] + 1`
  - `data[-1]['macd'] = round(macd(data[-1]), 2)` — dict path (uses cached EMA).
  - `data[-1]['signal'] = round(signal(data[-1]['macd'], data[-2]['signal']), 2)`.

**Critical cold-start ordering:** The FIRST call with `stremData=True` and no existing `macd` field walks ALL candles in index order. For candles 26..34, whether `intial_sma` is `True` or `False` (it flips to `False` on the first `ema(list,12,...)` call for length=12, which happens at i=26) determines whether `ema(data[:i])` (list path) or `ema(data[i])` (dict path) is used. This branching is ORDER-SENSITIVE and BRANCH-ORDER-SENSITIVE — `ema` for length=12 is called before length=26 for each candle in `macd()`.

---

## 9. Per-Platform Feed Contract Summary

| Platform | Source | `t` field | Candle order from API | After reversal in processDataRaw |
|----------|--------|-----------|-----------------------|----------------------------------|
| `poly` | Polygon REST API | UTC epoch ms (as returned) | DESCENDING | ASCENDING (reversed at line 27) |
| `amarkets` | MT5 (remote host) | `unix_s * 1000 - 10_800_000` (−3h) | ASCENDING | unchanged |
| `fx` | MT5 (remote host) | `unix_s * 1000` (UTC) | ASCENDING | unchanged |

**xlabel_set timestamp conversion for all platforms:** `datetime.fromtimestamp(entry['t'] / 1000, GMT).astimezone(America/New_York)`. The `t` value already has the platform offset baked in; dividing by 1000 gives a UTC-epoch float that `fromtimestamp` interprets correctly (Python fromtimestamp with explicit tz= always uses UTC epoch regardless of local tz).

---

## 10. Exclusion Edges

The following AQ/System-B regions exist in the reference but are OUT OF SCOPE for the System-A port:

| Region | File | Lines | Reason |
|--------|------|-------|--------|
| AQ-pass block | `modules/cycles/__init__.py` | 3468–4106 | System B exclusion |
| AQlogic DataDetailTable branch | `modules/cycles/__init__.py` | 1900–1926 | System B exclusion |
| AQfn_eth/btc | `modules/cycles/misc/C4Buy.py` | 423–461 | System B exclusion |
| AQ helpers | `modules/cycles/__init__.py` | 143–265 | System B exclusion |

No exclusion edges exist IN `main1.py` or `main2.py` — both files are entirely System A pipeline plumbing with no AQ logic.

---

## 11. Faithful Port Risks

| Risk | Detail | Mitigation |
|------|--------|-----------|
| **Poly reversal** | `dataRaw[::-1]` at main1.py:27 — must happen BEFORE accumulate+SRM+writeRequiredProperties. Missing or misplaced reversal silently produces wrong candle order for peth/pbtc pairs. | Assert ascending time order after reversal in tests. |
| **`types.initialize` called every tick** | `SRM.setlines(all_sr, alldata)` rescans ALL candles on every `process_message` call. This is O(N*M) and also means `mainSR` is recomputed each candle. Port must not cache SRM state between ticks. | Replicate exact call sequence. |
| **EMA cold-start one-way flag** | `intial_sma` in `base_indicator.py` flips True→False exactly once (on first `ema(list, 12, ...)` call). It never resets. The refactor must ensure this flag lives in the engine instance, not a module global, and flips at the same point in the candle sequence. | Unit-test EMA values at candles 26, 27, 35 against reference. |
| **Branch-order sensitivity** | `writeRequiredProperties` stremData=True branch 1 calls `macd(data[:i])` for i=26 which calls `ema(list,12)` first then `ema(list,26)`. The order of ema12 vs ema26 initialization matters because `intial_sma` flips after first `ema` call regardless of length. | Port both calls in same order. |
| **Hardcoded EST offset** | `batch_insert` uses `from_offset=-5` (EST) not the live New York offset. During EDT (summer) the DB times will be off by 1 hour vs wall clock. For parity against static data the test harness must use the same hardcoded -5. | Use -5 in the port; note DST caveat in tests. |
| **Hardcoded amarkets -3h** | `t = unix_s * 1000 - 3_600_000*3` is hardcoded, not dynamic Kiev offset. The commented-out dynamic version must NOT be used. | Keep hardcoded value. |
| **`awal` two uses** | Module-level `awal` controls both (a) the `xlabel_set` code path and (b) the DB insert mode. In the refactor these two concerns should be separated but their TIMING relative to the first tick must match the reference exactly. | Sequence tests: verify `awal` flips after first batch insert, not before. |
| **`tagAwal` vs `awal`** | `tagAwal` in `runMain` is derived from `Transferdata_tablereal` length, NOT from the module-level `awal`. These can theoretically diverge. Port must use the same condition: `True if len(Transferdata_tablereal)==0 else False`. | Replicate condition exactly. |
| **Non-poly first call uses `bundle=True`** | `bundle=True` when `len(all_data)==0 OR awal==True`. Since `awal` starts `True`, ALL calls until first batch insert use `bundle=True`. If `process_message` is called a second time before the first DB insert completes (concurrent scenario), `bundle=True` again, re-fetching full history. Port should treat this as single-threaded. | Static npy provider always returns full history on first call. |
| **`signal` formula** | `signal(current_macd, prev_signal, length=9)` is `((current_macd - prev_signal) * mult) + prev_signal` where `prev_signal` defaults to 0 if None. NOT a 9-period EMA of the MACD series; it is a single-step EMA update. Port must use this incremental formula. | Unit-test signal values against reference at candle 35+. |
| **`macd` rounding** | `round(macd(...), 5)` in full-scan pass (i>=35 in branch 1), but `round(..., 2)` in incremental pass (branch 2). These are DIFFERENT precisions. The full-scan produces 5-dp values; subsequent candles produce 2-dp values. | Track which pass each candle was computed in. |
| **mc_id uuid** | 14 sites in `modules/cycles/__init__.py` construct `mc_id = str(uuid4()) + ':' + xlabels[i].strftime('%Y%m-%d%H-%M%S:')`. These are non-deterministic per run. Parity tests must exclude `mc_id` from byte-exact comparison. | Drop mc_id from parity scoring (as per global spec). |

---

## 12. External Dependencies

| Import | From | Used in |
|--------|------|---------|
| `Getdata` | `main2.py` | `process_message` |
| `DatabaseHandler` | `main2.py` | `process_message` |
| `GlobalVariables`, `global_vars` | `main2.py` | imported but unused in hot path |
| `types.initialize` | `modules/types.py` (`SRM.setlines`) | `processDataRaw` |
| `types.xlabels` | `modules/types.py` | written by `xlabel_set` |
| `types.SRM` | `modules/types.py` | passed to `perMinute` via `runMain` |
| `modules.cycles` | `modules/cycles/__init__.py` | `xlabels`, `Transferdata_tablereal` |
| `perMinute` | `modules/__init__.py` | `runMain` |
| `writeRequiredProperties` | `modules/base_indicator.py` | `processDataRaw` |
| `macd` | `modules/base_indicator.py` | `writeRequiredProperties` (transitively) |
| `signal` | `modules/base_indicator.py` | `writeRequiredProperties` (transitively) |
| `psycopg2`, `psycopg2.extras` | third-party | `DatabaseHandler` |
| `pytz` | third-party | `xlabel_set`, `Getdata` |
| `pandas` | third-party | `combineData` |
| `polygon.RESTClient` | third-party | `Getdata.getDataHloc` (poly) |
| `mt5linux.MetaTrader5` | third-party | `Getdata.getDataHloc`, `getDatabidask` (non-poly) |
| `ast`, `os` | stdlib | `getSRcgf` |

---

## 13. Clean-Architecture Refactor Design Notes

The following interfaces replace `main1.py` + `main2.py` in the new engine:

| Reference role | New component |
|---------------|---------------|
| `Getdata.getDataHloc` (poly/bundle) | `StaticNpyOHLCProvider` — loads pre-recorded npy; applies `[::-1]` for poly inside the provider |
| `Getdata.getDataHloc` (mt5/bundle) | `MT5OHLCProvider` |
| `DatabaseHandler.batch_insert` | `PostgresResultWriter` |
| `processDataRaw` pipeline | `EngineRunner.ingest_candle(candle, platform)` |
| `xlabel_set` | `TimestampConverter.to_ny(t_ms)` — must write to all 3 global slots until full decoupling |
| `runMain` (tagAwal=True) | `EngineRunner.replay()` |
| `runMain` (tagAwal=False) | `EngineRunner.tick()` |
| Module-level globals `all_data`, `xlabels`, `awal` | Fields on `EngineState` dataclass |
| `types.SRM`, `intial_sma`, `latest_ema12/26` | Fields on `EngineState` (one instance per pair/platform) |
| `modules.cycles.Transferdata_tablereal` | `EngineState.result_table` — must be flushed to `PostgresResultWriter` after each `tick()` |

**Critical constraint:** the refactored `EngineState` must be completely isolated between (pair, platform) combinations — NO shared module-level state between concurrent engine instances.
