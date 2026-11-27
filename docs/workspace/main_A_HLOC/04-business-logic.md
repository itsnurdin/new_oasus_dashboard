# System A — Business Logic Reference

> The complete rule book — every domain rule, formula, and constant.

---

## 1. Domain Vocabulary (Glossary)

### 1.1 Market Data

| Term | Definition |
|------|-----------|
| **HLOC** | High-Low-Open-Close — same as OHLC but mnemonic for the trade system |
| **OHLC** | Open, High, Low, Close — per-candle price tuple |
| **Candle** | One-minute aggregated bar with OHLC + volume |
| **Tick** | Individual bid/ask quote within a candle |
| **bid** | Highest price a buyer is willing to pay |
| **ask** | Lowest price a seller is willing to accept |

### 1.2 Indicators

| Term | Definition |
|------|-----------|
| **EMA12** | 12-period Exponential Moving Average of close |
| **EMA26** | 26-period EMA of close |
| **MACD** | Moving Average Convergence Divergence = EMA12 − EMA26 |
| **Signal** | 9-period EMA of MACD |
| **PDH / PDL** | Previous Day High / Low (tracked per cycle, not daily) |
| **MDH / MDL** | Mid-Day High / Low (same — cycle-tracked) |
| **under_signal** | Boolean: `macd < signal` |
| **over_signal** | Boolean: `macd > signal` |

### 1.3 Support/Resistance (SR)

| Term | Definition |
|------|-----------|
| **SR Level** | A hardcoded price level in `_ETH_SR` or `_BTC_SR` |
| **mainSR** | The highest SR level ≤ current price |
| **nextR** | Next resistance: first SR level > mainSR |
| **nextS** | Next support: first SR level < mainSR |
| **breach** | When price crosses a level: `MAIN_SR_BREACHED=0x01` or `MAIN_SR_BREACHED__NEXTS=0x02` |
| **o_*** | "Old" SR references (`o_nextR`, `o_nextS`, `o_mainSR`) populated only after `_updateLines()` |

### 1.4 Cross Detection

| Term | Definition |
|------|-----------|
| **Cross** | MACD crossing Signal line |
| **1stC** | First cross in a sequence |
| **2ndC** | Second cross (opposite direction from 1stC) |
| **fC** | "First cross" family — tuple `(-0.1, -1)` — negative magnitude |
| **sC** | "Second cross" family — tuple `(0.1, 1)` — positive magnitude |
| **+1stC** | `cross = -0.1` — positive minor first cross |
| **−1stC** | `cross = -1`   — negative major first cross |
| **−2ndC** | `cross = 0.1`  — negative minor second cross |
| **+2ndC** | `cross = 1`    — positive major second cross |
| **n1stC** | Cross **count** of n first-crosses (e.g., `2xn1stC` = 2 first-crosses) |
| **crossnum** | Raw numeric cross count within current cycle |

### 1.5 Cycle State Machine

| Term | Definition |
|------|-----------|
| **C1** | Idle — waiting for initial sC cross |
| **C2** | First cross received, awaiting fC confirmation |
| **C3** | Confirmed, C3 entry evaluation phase |
| **C4** | Position open, C4 monitoring phase |
| **C5** | Exit evaluation / magnetic route entry |
| **C6** | Cycle closure |
| **countC** | Cycle depth counter (1 = fresh, advances on tandem) |
| **tandem** | Cycle that re-enters C2 after completing (tandem sling path) |

### 1.6 Patterns

| Term | Definition |
|------|-----------|
| **Sling** | Rapid reversal pattern — C4 → C2 without full C6 closure |
| **Twin** | Two parallel tracks running simultaneously |
| **F02** | Formation-02 — specific price structure pattern |
| **F03** | Formation-03 — chained STP (stop-loss) pattern |
| **BBB** | Brief bearish/bullish (minor deferred pattern) |

### 1.7 Routes

| Term | Definition |
|------|-----------|
| **Magnetic Route** | Price magnetically attracted to an SR level |
| **Capacity Route** | Volume/capacity-based entry logic |
| **MR** | Magnetic Route number: `MP+1` for `MP in [0,1,2]`, `"MCEND"` for `MP=3` |
| **MP** | Magnetic Progress counter (0, 1, 2, 3) |
| **MCEND** | Magnetic Cycle End sentinel (string in output, `MP+1==4`) |
| **RR-51PRd** | Range-reversal 51 pattern: 5xn1stC path |

### 1.8 Track System

| Term | Definition |
|------|-----------|
| **Track** | One active trade lifecycle object |
| **Tracker** | MutableSequence of active Tracks |
| **TrackerManager** | Singleton holding the Tracker instance |
| **isDone** | Track method — returns True when track should complete |
| **DoubleTrack** | Secondary track created alongside primary (e.g., C5_Double) |
| **PrepCap** | Preparation track for capacity route (CapC4Start) |
| **insert_track** | Lifecycle signal to add a new track after handler returns |
| **double_track** | Lifecycle signal to add a secondary track |
| **TpPdL** | Target TP/PDL structure within a track |
| **TpPdLnum** | Numeric TpPdL key (1-6) or string (`"C5"`) |

### 1.9 AQ (Out of Scope for System A)

| Term | Definition |
|------|-----------|
| **AQ** | Automated Quantitative — downstream signal generation |
| **AQSingleData** | Per-row nested state dict (System A provides initial state; System B mutates) |
| **VA0 / VA1 / VA2** | Value Action counters (System B) |
| **Xpip** | Pip-distance accumulation metric (System B) |
| **PreZone** | Time window 17:00–00:59 UTC (System B) |
| **PostZone** | Time window 01:00–16:59 UTC (System B) |

---

## 2. MACD/Signal Calculation

### 2.1 EMA Formula

Exponential Moving Average with standard formula:

```
alpha = 2 / (period + 1)
EMA(t) = close(t) * alpha + EMA(t-1) * (1 - alpha)
```

**Initialization (`stremData=True`):**
- First `period` candles: EMA = SMA (simple avg of first `period` closes)
- From candle `period` onward: streaming formula

### 2.2 MACD

```
EMA12 = EMA(close, 12, previous_ema12)
EMA26 = EMA(close, 26, previous_ema26)
MACD  = EMA12 - EMA26
```

**Valid from candle 26** (EMA26 needs 26 data points).

### 2.3 Signal

```
Signal = EMA(MACD, 9, previous_signal)
```

**Valid from candle 35** (MACD at 26, plus 9 more for Signal warmup).

### 2.4 State Persistence

File: `refactor_crypto/indicators/base_indicator.py`

Module-level state (reset via `reset_indicator_state()` between pairs):
```python
_state = IndicatorState(
    initial_sma=True,
    latest_ema12=None,
    latest_ema26=None,
    latest_signal=None,
)
```

---

## 3. Cross Detection Logic

### 3.1 The Canonical cross() Function

Given `(prev_point, curr_point)`, cross detection checks whether MACD/Signal crossed between candles.

**Cross value encoding:**
| Value | Meaning | Direction | Magnitude |
|-------|---------|-----------|-----------|
| `-1.0` | `-1stC` | 1st cross | Major |
| `-0.1` | `+1stC` | 1st cross | Minor |
| `+0.1` | `-2ndC` | 2nd cross | Minor |
| `+1.0` | `+2ndC` | 2nd cross | Major |
| `False` | No cross | — | — |

Note the **confusing sign semantics**: negative values are **first** crosses (fC family), positive values are **second** crosses (sC family). This is main_crypto legacy — the `-` prefix doesn't mean bearish.

### 3.2 Stateful vs Stateless

**`cross(curr, prev)`** — Stateful, uses module-level `_last_cross`:
```python
if _last_cross is None or opposite_direction:
    _last_cross = cross_val  # 1stC
    return -cross_val * 0.1 or -cross_val  # fC mapping
else:
    return cross_val * 0.1 or cross_val    # sC mapping
```

**`cross_pure(prev, curr, last_cross) -> (cross_val, new_last_cross)`** — Stateless, preferred for System A harness:
```python
def cross_pure(prev_point, curr_point, last_cross):
    # compute raw cross (True/False direction)
    # encode as -1/-0.1/0.1/1 based on last_cross history
    # return (encoded_cross, new_last_cross)
```

### 3.3 Per-Pair Isolation

The harness uses `cross_pure()` with a per-pair `_pair_last_cross` variable to avoid contamination:

```python
# Per pair:
from refactor_crypto.indicators.cross import reset_cross_state, cross_pure
reset_cross_state()         # safety: clear module-level state
_pair_last_cross = None     # fresh per pair

# Per candle:
cross_val, _pair_last_cross = cross_pure(lastpoint, point, _pair_last_cross)
```

---

## 4. SR Level System

### 4.1 Hardcoded Level Lists

**ETH pairs (96 levels):**
Covers `$1495.25` to `$5012.17`. Sample excerpt:
```
1495.25, 1530.25, 1570.25, 1605.25, 1645.25, 1680.25, 1720.25, 1755.25,
...
4812.17, 4852.17, 4892.17, 4932.17, 4972.17, 5012.17
```

**BTC pairs (30 levels, 1500-unit spacing):**
`$40,000` to `$83,500`:
```
40000, 41500, 43000, 44500, 46000, 47500, 49000, 50500,
52000, 53500, 55000, 56500, 58000, 59500, 61000, 62500,
64000, 65500, 67000, 68500, 70000, 71500, 73000, 74500,
76000, 77500, 79000, 80500, 82000, 83500
```

### 4.2 `setlines()` Last-Match Behavior

Iterate all levels, keep updating `main_sr` to the highest level ≤ price. **No `break`** (critical — L-014, E-012):

```python
def setlines(self, sr_levels, data):
    for candle in data:
        price = candle['c']
        main_sr = None
        for level in sr_levels:
            if level <= price:
                main_sr = level   # keep updating; last match wins
            # DO NOT break; main_crypto does not break
        candle['mainSR'] = main_sr
```

### 4.3 breach() Return Codes

```python
MAIN_SR_BREACHED        = 0x01   # price crossed mainSR
MAIN_SR_BREACHED__NEXTS = 0x02   # price crossed nextS
```

Defined in `types_setup/managers/sr_manager.py` (L-015, E-011). Used as integer flags, not strings.

### 4.4 `_updateLines()` Side Effect

`o_*` fields (`o_nextR`, `o_nextS`, `o_mainSR`) are populated only after `_updateLines()` is called. They preserve the "old" SR snapshot from the previous call. (L-016)

---

## 5. C1-C6 State Machine Rules

### 5.1 Full Transition Table

| Current | Trigger | Status | Next | Side Effects |
|---------|---------|--------|------|--------------|
| C1 | Any cross (any direction) | 1 | C2 | `countC = 1`, `crossnum = 1` |
| C2 | Awaiting fC | 2 | C2 | No-op (just incrementing) |
| C2 | fC cross (positive) | 3 | C3 | `crossnum = 2`, may set PdH tracking |
| C3 | Waiting | 4 | C3 | No-op |
| C3 | 1st cross (C3 entry) | 5 | C4 | Triggers capacity route start (via `should_start_capacity`) |
| C4 | Monitoring | 6 | C4 | No-op |
| C4 | 1st cross (C4 entry) | 7 | C5 | If `sling.qualify(C3MdL, C4MdL)` → tandem back to C2; else continue to C5 |
| C5 | Monitoring | 8 | C5 | No-op |
| C5 | 1st cross (C5 entry) | 9 | C6 | Triggers magnetic route start (via `should_start_c5_magnetic`) |
| C6 | Monitoring | 10 | C6 | No-op |
| C6 | Cycle end | 11 | — | Marks cycle for potential tandem |
| C6 | Tandem reset | 12 | C2 | `GlobalState.tandem.tandem = True`; re-enter C2 |

### 5.2 Tandem Conditions

**C4 → C2 tandem (status 7 tandem):**
```python
if sling_validator.qualify(C3['mdl']['macd'], C4['mdl']['macd']):
    global_state.tandem.tandem = True
    global_state.tandem.tandem_mdl = C3['mdl']
    reset_to_c2(keep_parent_tracking=True)
```

**C5 → C2 tandem (status 9 tandem):**
Similar, but requires three-level qualify: `sling.qualify(C3MdL, C4MdL, C5MdL)`.

**C6 → C2 tandem (status 12):**
Reset countC to 1, tandem flag True, preserve parent PdH/PdL.

### 5.3 Critical Gotchas

- **`GlobalState.reset_to_defaults()`** — silently does nothing due to `_initialized` guard (L-017 / E-017). Must bypass the guard when resetting.
- **Dict dispatch is wrong** — status transitions MUST be sequential if-chains (L-019 / E-019), otherwise only one handler fires per candle.
- **PdH tracking** — updated at every cycle transition: `pdh_pn` and `pdh_2nd` fields on `GlobalState`.

---

## 6. Pattern Detection Rules

### 6.1 Sling

File: `cycles/validators/sling_validator.py` (136 lines).

Detects rapid reversal: the cycle's C3-C4 MACD difference indicates a sling-eligible pattern.

```python
def qualify(C3mdl_macd, C4mdl_macd) -> bool:
    # >= not > (L-021 / E-021 bug fix)
    return C3mdl_macd >= C4mdl_macd
```

Three-level variant:
```python
def qualify(C3mdl, C4mdl, C5mdl=None):
    if C5mdl is None:
        return C3mdl >= C4mdl
    return C3mdl >= C4mdl and C4mdl >= C5mdl
```

Additional methods:
- `qualify_c6(C3mdl, C4mdl, C5mdl, C6mdl)` — full C6 close logic
- `qualify_c2(C3mdl, C4mdl)` — C2-level quick check
- `sling_type(C3, C4, ...)` — returns sling classification

### 6.2 Twin

File: `cycles/validators/twin_validator.py` (229 lines).

Two patterns: `twin1_qualify()` and `twin2_qualify()`. Each checks specific price-level alignment between cycle levels. 24 unit tests pass at 100%.

**IMPORTANT DISCOVERY (L-032):** twin1/twin2 are commented-out in main_crypto's actual output path. The `formula` field in rows comes from tracker-driven detection, not status-level twin calls. Refactor reflects this: `StatusProcessor.current_formula` is set at C3 (twin) and C4 (sling fallback), but the authoritative formula field comes from the tracker loop.

### 6.3 F02 Pattern

File: `cycles/validators/f02_f03_validator.py` (155 lines).

Formation-02 — Range Reversal pattern. Detected via `MISC_RR_F02` track type. Handler: `_run_rr_f02()` in `tracker_processor.py`.

**F02 fields in rows:**
- `formula = "F02"`
- Emits rows at F02 HIT / STP transitions

### 6.4 F03 Pattern

Formation-03 — Chained STP (Stop-loss) pattern. More complex than F02.

**Track types in the F03 family:**
- `MISC_STP_F03` — chained STP track
- `MISC_HITFN_F03` — F03 hit detection track

**Key F03 gotchas:**
- **`_make_fo3_stp_data(..., "hit_hit")`** — creates chained MISC_STP_F03 with `{"nPdL": None}` where None is intentional. `dict.get("nPdL", inf)` returns None (not inf) because the key EXISTS with value None. Must use explicit None check (L-062 / E-031).
- **MP-doublehit timing** — `_make_fo3_hit_data` bakes stale doublehit=0 before the update. Must patch `mag_ins["MAGDATA"]["MP-doublehit"]` after update (L-065 / E-034).
- **pPdL vs nPdL** — must pass `n_pdl` (not `p_pdl`) to `_make_fo3_hit_data` in HIT path (L-066 / E-035).

---

## 7. Route Logic Rules

### 7.1 Magnetic Route

**Concept:** Price is "magnetically attracted" to a specific SR level. When price approaches a magnetic level within threshold, the track tries to complete there.

**MR field formula (`_mr_field`):**
```python
def _mr_field(mp: int | None) -> int | str | None:
    if mp is None:
        return None
    next_val = mp + 1       # 1, 2, 3, 4
    if next_val == 4:
        return "MCEND"      # L-064: must be "MCEND" not "END"
    return next_val         # 1, 2, or 3
```

**Magnetic route creation (status 9 / C5):**
- Guard: `should_start_c5_magnetic()` (was stubbed in Phase 5; fixed Session 22 / L-057)
- Creates MISC_MAGROUTE_MAIN with `sc=5` (stops at 5 first-crosses)
- Inserts into `tracker.tracker` at `idx+1`

**`magnetic_route()` n1stC branch:** Exact port of main_crypto lines 608-631.

### 7.2 Capacity Route

**Concept:** Entry logic based on volume/capacity accumulation at price level.

**Capacity route creation (status 5 / C3, status 7 / C4):**
- PrepCap logic in `_init_cap` — CapC4Start requires `sling.qualify(C3MdL, C4MdL)` (L-052). Without this guard, PrepCap renews on every `cross==-1`, resetting `2xCapPdH` and `1xCap`.
- Creates MISC_C4_CAP track (PrepCap)
- MISC_C4_CAP isDone → creates MISC_C4_CAP_BUY
- MISC_C4_CAP_BUY isDone → creates MISC_CAP_BUY
- MISC_CAP_BUY accumulates crosses until TpPdL activation

**`new_capC52mag()`** — exact port from C4Buy.py lines 522-564.

### 7.3 MISC_MAGROUTE Lifecycle

**Created by:** MISC_MAGROUTE_MAIN at n1stC transitions (2xn1stC, 3xn1stC, 4xn1stC, 5xn1stC).

**Attributes:**
- `_for = TP_ON_NEXT_2ND_CROSS`
- `sc = 1` (stops after first sC cross)

**Fires isDone** at the first sC cross, emitting:
- Row with `action = "-2ndC"` (or analogous)
- On isDone, creates new MISC_MAGROUTE_MAIN (continues the chain)
- At 5xn1stC level, also creates MISC_C4_CAP DoubleTrack

### 7.4 MISC_MAGROUTE_MAIN Lifecycle

**Created by:** Status 9 / C5 with `should_start_c5_magnetic() == True`.

**Attributes:**
- `sc = 5` (reaches 5xn1stC)
- Holds MAGDATA, MP-doublehit structures

**At each n1stC:**
- Emits a row via `_run_magroute_main`
- Creates a child MISC_MAGROUTE (2ndC TP track)
- At 5xn1stC: also creates MISC_C4_CAP DoubleTrack for C5_Double path

### 7.5 RR-51PRd Route

At 5xn1stC with `route="RR-51PRd"`:
- Creates **both** MISC_MAGROUTE (via `insert_track`) AND MISC_C4_CAP (via `double_track`)
- Both get inserted at the same `idx+1` — this is the scenario that triggered the L-066 / sorted() bug

### 7.6 MR "END" vs "MCEND" (L-064)

main_crypto's `tableinfo()` produces `MR="END"` for `MP=3` (next_val=4). But downstream `tableTransferCombine` calls `dataTransferDetail(None, LatestData, "MR")`, which converts any string MR to `"MCEND"` because `isinstance("END", str)` is True. So the final `Transferdata_tablereal` output always has `"MCEND"`, never `"END"`.

**System A:** `_mr_field(3)` returns `"MCEND"` directly to match final MC output. Do NOT check `MR == "END"` — use `MR == "MCEND"`.

---

## 8. Row Construction Rules

### 8.1 Three Row Builders — When Each Fires

| Builder | Used For | Key Distinctions |
|---------|----------|------------------|
| `HCLatest()` | Hardcode AO/AC events | `macd = signal = None`, most fields None |
| `tableinfoHC()` | Hardcode track events | `crossnum = 1` (hardcoded), `macd = signal = None` |
| `tableinfo()` | Capacity/magnetic/F02/F03 tracks | Full fields, fC/sC branch differs |

### 8.2 Cross String Encoding

Identical across all three builders:
```python
cross_map = {
    -0.1: "+1stC",
    -1:   "-1stC",
    0.1:  "-2ndC",
    1:    "+2ndC",
}
```

### 8.3 tableinfo() fC Branch (cross in fC = -0.1 or -1)

Populates:
- `mdl`, `pdl` — mid-day low, previous day low
- `mdh = pdh = None`

### 8.4 tableinfo() sC Branch (cross in sC = 0.1 or 1)

Populates:
- `mdh`, `pdh` — mid-day high, previous day high
- `mdl = pdl = None`

### 8.5 Other Cross Values

If cross is not in `fC ∪ sC` (e.g., False), `tableinfo()` returns `None` — not a valid tracker-emission candle.

### 8.6 MC_id Generation

```python
mc_id = str(uuid4()).split('-', 1)[0]   # first 8 hex chars
```

MC_id **differs between any two independent runs** by design. Parity comparison uses `STRUCTURAL_FIELDS` matching: both non-None and both are 8-char lowercase hex (L-046 / structural match, not value match).

### 8.7 TpPdL Field Semantics

- `TpPdLnum = 1..6` → integer TP/PDL key (standard)
- `TpPdLnum = "C5"` → string key from C5_Double DoubleTrack path (L-053)
- `TpPdLtype = "Single"` / `"Double"` — DoubleTrack produces `"Double"`
- `TpPdLtime` — timestamp of TpPdL activation (used for route reconstruction)

---

## 9. Quick Reference: Exact Line Numbers in main_crypto

| Logic | main_crypto File & Line |
|-------|--------------------------|
| `Magroute()` | `cycles/__init__.py:1086` |
| `magObj()` | `cycles/__init__.py:1676` |
| `InitCap()` | `cycles/__init__.py:1683` |
| `DoubleTrack()` | `cycles/__init__.py:1692` |
| `PrepCap()` | `cycles/__init__.py:1718` |
| `DataDetailTable()` | `cycles/__init__.py:1828` |
| `MRCEnd()` | `cycles/__init__.py:2200` |
| `process()` (main entry) | `cycles/__init__.py:2276` |
| `new_capC52mag()` | `misc/C4Buy.py:522-564` |
| `tableinfo()` | `misc/datacollect.py:418-533` |
| `tableinfoHC()` | `misc/datacollect.py:356-386` |
| `HCLatest()` | `cycles/__init__.py:2347-2373` |

---

*Business logic reference version: 1.0 — 2026-04-19*
