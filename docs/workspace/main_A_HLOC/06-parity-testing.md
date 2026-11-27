# System A — Parity Testing System

> How the harness works, how parity is scored, how to run it.

---

## 1. Harness Architecture

```mermaid
flowchart LR
    NPY[main_crypto/datastatic/*.npy]

    subgraph MC [main_crypto_runner.py]
        MC_LOAD[Load .npy]
        MC_COMBINE[combineData pandas]
        MC_SR[types.initialize]
        MC_IND[writeRequiredProperties]
        MC_LOOP[runMain / perMinute / process loop]
        MC_CAP[Capture Transferdata_tablereal 0..N]
    end

    subgraph RF [refactor_runner.py]
        RF_LOAD[Load .npy]
        RF_CONV[convert_mt5_tuples]
        RF_COMBINE[combine_data_static pure-Python]
        RF_SR[SRManager init]
        RF_IND[writeRequiredProperties]
        RF_LOOP[CycleEngine.process loop]
        RF_CAP[Capture rows 0..N]
    end

    MCJSON[main_crypto/aeth_main.json]
    RFJSON[refactor/aeth_refactor.json]

    NPY --> MC_LOAD
    NPY --> RF_LOAD
    MC_CAP --> MCJSON
    RF_CAP --> RFJSON

    MCJSON --> DE[diff_engine.py]
    RFJSON --> DE
    DE --> REPORT[Parity score<br/>Field-by-field diff]
```

---

## 2. RefactorRunner Flow

File: `refactor_crypto/tests/harness/refactor_runner.py` (671 lines)

Per-pair execution steps:

1. **Reset global state** — `reset_indicator_state()`, `reset_cross_state()`
2. **Load OHLC** — `np.load(datastatic/output_ohlc_{pair}_march.npy)`
3. **Convert (if MT5)** — tuple → dict with `t` in milliseconds
4. **Load bidask** — `np.load(...).tolist()`
5. **Combine** — `combine_data_static(candles, bidask)` — pure-Python last-tick merge
6. **SR init** — `SRManager(sr_levels).setlines(combined)`
7. **Indicators** — `base_indicator.writeRequiredProperties(combined, stremData=True)`
8. **xlabels** — populate `GlobalState().xlabels = [...]` BEFORE CycleEngine instantiation
9. **Instantiate** — `engine = CycleEngine()`
10. **Per-candle loop:**
    ```python
    for i, point in enumerate(combined):
        if i == 0: continue
        lastpoint = combined[i-1]

        # SR breach per candle
        srm.breach(point)

        # Cross detection with per-pair state
        cross_result, _pair_last_cross = cross_pure(lastpoint, point, _pair_last_cross)

        # Build context
        ctx = ProcessingContext(pair=pair, point=point, lastpoint=lastpoint,
                                sr=srm, cross=cross_result, i=i, ...)

        # Run cycle engine
        pre_status = engine.status_processor.process_cycle_status(ctx)

        # Run tracker
        try:
            tracker_rows = engine.tracker_processor.process_active_tracks(
                cross=cross_result, time=point['xlabel'], data=point,
                mr_num=current_mr_num, status=pre_status,
                cycle_state=engine.cycle_state, sr=srm
            )
        except Exception as _tp_exc:
            log.warning(f"TrackerProcessor error: {_tp_exc}")
            tracker_rows = []

        # Emit rows
        if tracker_rows:
            for t_row in tracker_rows:
                t_row["_source"] = "tracker_driven"
                t_row["AQSingleData"] = aq_single_state.snapshot()
                rows_produced.append(t_row)
        elif cross_result is not False:
            # Fallback: cross event but no tracker row
            rows_produced.append(build_fallback_row(ctx))

        if len(rows_produced) >= capture_rows:
            break
    ```
11. **Serialize** — Write `{pair}_refactor.json` to `results/`

---

## 3. MainCryptoRunner Flow

File: `refactor_crypto/tests/harness/main_crypto_runner.py` (555 lines)

**Imports `main_crypto` modules directly** using `importlib` to avoid polluting its module graph:

1. Patch `sys.path` to include `main_crypto/`
2. Import `modules.cycles` etc. (triggers legacy initialization)
3. Reset `Transferdata_tablereal = []`, `allTrackData = []`, etc.
4. Load same `.npy` files as refactor runner
5. Call legacy pipeline: `runMain → perMinute → process` per candle
6. Monitor `len(Transferdata_tablereal)`; break at `capture_rows`
7. Salvage rows even on exceptions
8. Write `{pair}_main_crypto.json` to `results/`

**Salvaging rows:** Even if the legacy pipeline raises, the runner captures whatever is in `Transferdata_tablereal` up to the crash point. Useful for diagnosing divergence at specific candles.

---

## 4. DiffEngine Scoring

File: `refactor_crypto/tests/harness/diff_engine.py` (380 lines)

### 4.1 Field Categories

```python
NUMERIC_FIELDS = {"open", "close", "bid", "ask", "macd", "signal", "mdh", "pdh", "mdl", "pdl", "AQnum"}

STRING_FIELDS = {"time", "cross", "crossnum", "EntryType", "ExitType", "route", "MR",
                 "AQGTAtype", "DomainName", "TpPdLnum", "TpPdLtype", "TpPdLtime",
                 "formula", "action", "MS/CBS/TP-PdL"}

DICT_FIELDS = {"AQSingleData"}

STRUCTURAL_FIELDS = {"MC_id"}       # format check only (UUID differs per run)

SKIP_FIELDS = {"bidaskdata", "time_x", "time_y", "n", "v", "vw", "_cycle_engine_result"}
```

### 4.2 Tolerance

```python
ABS_TOL = 0.01    # absolute tolerance for floats
REL_TOL = 0.001   # 0.1% relative tolerance
```

A numeric match passes if `abs(a - b) <= ABS_TOL` OR `abs(a - b) / abs(a) <= REL_TOL`.

### 4.3 Per-Field Match Rules

| Field Type | Match Rule |
|-----------|------------|
| Numeric | Within ABS_TOL or REL_TOL |
| String | Exact equality (including None vs None) |
| Dict (AQSingleData) | Recursive field comparison |
| Structural (MC_id) | Both non-None AND both match `[0-9a-f]{8}` format |
| Skip | Ignored — not counted toward parity |

### 4.4 Parity Score Formula

```
Parity % = (matched_fields / total_compared_fields) * 100
```

Where `total_compared_fields` excludes `SKIP_FIELDS`. A row of 30 compared fields with 29 matches = 96.7%. Aggregate across all rows gives the per-pair parity score.

### 4.5 Running the Diff

```bash
python refactor_crypto/tests/harness/diff_engine.py aeth
```

Output format:
```
Pair: aeth
Rows: 3 (main_crypto) vs 3 (refactor)

Row 0: 100% match
  matched (28): time, open, close, macd, signal, cross, MR, ...
  mismatched (0):

Row 1: 96.4% match
  matched (27): ...
  mismatched (1): EntryType: main="ABC" refactor=None

Row 2: 100% match
  ...

Overall Parity: 98.8%
```

---

## 5. Test Classes (test_parallel_parity.py)

File: `refactor_crypto/tests/test_parallel_parity.py` (3,264 lines)

17 test classes, 168 explicit test methods, 247 total tests (including parametrized).

| Test Class | Methods | Focus |
|------------|---------|-------|
| `TestMainCryptoPipeline` | 3 | Legacy pipeline executes without crash |
| `TestRefactorCapabilities` | 12 | All modules importable; probe capabilities |
| `TestIndicatorParity` | 6 | MACD/Signal numeric parity (MACD valid from candle 26) |
| `TestSecondaryIndicatorParity` | 24 | under_signal / over_signal validation |
| `TestSRParity` | 25 | SR level matching for ETH + BTC test prices |
| `TestCycleParity` | 29 | Cross detection events per candle |
| `TestStatusMachine` | 13 | C1-C6 state transitions (12 pass, 1 skip) |
| `TestPhase0GapReport` | 1 | Warns about unimplemented fields |
| `TestCrossDetectionParity` | — | Cross events at specific candle indices |
| `TestSlingValidatorParity` | 20 | C4/C5/C6 sling qualification |
| `TestTwinValidatorParity` | 22+ | Twin1/Twin2 detection |
| `TestFormulaDetectionParity` | 13 | F02/F03 formula assignment |
| `TestRouteParity` | 30 | MR field + capacity/magnetic route |
| `TestRowBuilder` | 35 | Row field construction (all three builders) |

**Total: 168 methods, 247 tests with parametrization.**

---

## 6. Running Tests

### 6.1 Full Suite

```bash
pytest refactor_crypto/tests/test_parallel_parity.py -v
```

Expected output (Session 26):
```
============================== 247 passed in 409.62s ==============================
```

### 6.2 One Pair

```bash
pytest refactor_crypto/tests/test_parallel_parity.py -v -k aeth
```

### 6.3 One Test Class

```bash
pytest refactor_crypto/tests/test_parallel_parity.py::TestRouteParity -v
```

### 6.4 Per-Pair Parity Score (all 6)

```bash
for pair in aeth abtc fxeth fxbtc peth pbtc; do
    python refactor_crypto/tests/harness/refactor_runner.py $pair
    python refactor_crypto/tests/harness/main_crypto_runner.py $pair
    echo -n "$pair: "
    python refactor_crypto/tests/harness/diff_engine.py $pair | grep "Overall Parity"
done
```

### 6.5 Quick Refactor-Only Run

```bash
# Just capture refactor output, 3 rows:
python refactor_crypto/tests/harness/refactor_runner.py aeth --rows 3
```

---

## 7. Current Parity Results (Session 26, isolated)

| Pair | Parity | Rows | Status |
|------|--------|------|--------|
| aeth  | **100.0%** | 3/3 | ✅ |
| fxeth | **100.0%** | 3/3 | ✅ |
| peth  | **100.0%** | 3/3 | ✅ |
| pbtc  | **100.0%** | 3/3 | ✅ |
| abtc  | **99.2%**  | 3/3 | ⚠ MC_id format (1 field) |
| fxbtc | **98.1%**  | 3/3 | ⚠ MR=2 vs MR=1 (post-MCEND edge case, 2 fields) |

**Gap details:**

**abtc (99.2%):** 1 row has MC_id stored with UUID suffix in main_crypto vs stripped 8-char format in refactor. Structural format matches; bytewise differs. Tracked in [10-known-gaps-deferred.md](10-known-gaps-deferred.md).

**fxbtc (98.1%):** 2 rows have MR=2 in main_crypto vs MR=1 in refactor after an MCEND event. Root cause: main_crypto's Magroute edge case re-entering at MP=1 vs refactor's MP=0. Documented but not yet fixed.

---

## 8. Adding New Parity Tests

Template for a new test class:

```python
class TestFooParity:
    """Test that Foo component matches main_crypto behavior."""

    @pytest.fixture(scope="class")
    def foo_instance(self, pair_results):
        from refactor_crypto.path.to.foo import Foo
        return Foo()

    @pytest.mark.parametrize("pair", ALL_PAIRS)
    def test_foo_produces_expected_output(self, pair, foo_instance):
        """Foo.run() output matches main_crypto for {pair}."""
        input_data = load_test_data(pair)
        result = foo_instance.run(input_data)
        expected = load_main_crypto_snapshot(pair, field="foo")
        assert result == expected
```

Run with:
```bash
pytest refactor_crypto/tests/test_parallel_parity.py::TestFooParity -v
```

---

## 9. JSON Snapshot Files

Location: `refactor_crypto/tests/harness/results/`

Files per pair (2 per pair):
- `{pair}_main_crypto.json` — legacy output
- `{pair}_refactor.json` — refactor output

**Schema:**
```json
{
  "pair": "aeth",
  "status": "ok" | "salvaged" | "failed",
  "candles_processed": 322,
  "rows": [ {row1}, {row2}, {row3} ],
  "metadata": {
    "runner": "refactor_runner" | "main_crypto_runner",
    "timestamp": "2026-04-19T...",
    "capture_rows": 3
  }
}
```

**Uses:**
- Input to `diff_engine.py`
- Regression detection (diff vs previous snapshot)
- Debugging (inspect specific row's field values)

---

## 10. GlobalState Contamination Warning (CRITICAL — L-063 / E-032)

**The problem:**
Running multiple pairs in the SAME Python process causes `GlobalState` singleton to carry state between pairs. Symptoms:
- Wildly wrong candle counts (e.g., abtc 128 candles vs expected 433)
- Wrong row times
- Impossible parity scores

**Why:**
`GlobalState.__new__` guards with `if cls._instance is None`. Once instantiated by the first pair, subsequent pair runs in the same process re-use the same instance with stale `countC`, `tandem`, `xcross`, etc.

**The fix:**
**ALWAYS run each pair as a separate Python process.**

**Wrong (DO NOT DO):**
```python
for pair in ALL_PAIRS:
    from refactor_crypto.tests.harness.refactor_runner import run_pair
    run_pair(pair)   # state leaks between pairs
```

**Correct:**
```bash
# Shell loop — each invocation is a fresh Python process
for pair in aeth abtc fxeth fxbtc peth pbtc; do
    python refactor_crypto/tests/harness/refactor_runner.py $pair
done
```

Or in Python:
```python
import subprocess
for pair in ALL_PAIRS:
    subprocess.run(["python", "refactor_crypto/tests/harness/refactor_runner.py", pair], check=True)
```

**Detection:** If your parity score swings drastically (e.g., abtc 100% → 40%) between test runs, suspect this issue first.

**Note on pytest:** `pytest refactor_crypto/tests/test_parallel_parity.py` runs in a single process, BUT the individual parity tests use fixtures that reset state per-pair. The tests check crash-avoidance and basic field presence, NOT true value parity. The authoritative parity measurement is always via `diff_engine.py` on isolated subprocess runs (L-064).

---

## 11. Harness Limitations

1. **Static data only** — No WebSocket or live data ingestion
2. **Capture only first N rows** — `capture_rows=3` by default; true end-to-end is via `static_runner.py`
3. **Subprocess isolation required** — can't parallelize pair runs in single process
4. **bid/ask often None** — test snapshots lack per-candle tick data
5. **No DB write** — parity harness writes JSON only; `static_runner.py` handles DB
6. **MC_id structural match only** — UUIDs can't match bytewise between runs

---

*Parity testing doc version: 1.0 — 2026-04-19*
