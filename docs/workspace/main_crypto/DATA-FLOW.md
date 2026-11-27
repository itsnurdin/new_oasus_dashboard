# System A — Data Flow

**Last Updated:** 2026-06-11  
**Scope:** Cold-start May 2025 pipeline (`run_a_to_b_may2025.py`)

---

## 1. End-to-End Pipeline

```mermaid
flowchart TB
    subgraph inputs [Inputs]
        NPY["main_crypto/datastatic/{pair}.npy"]
        SR["SR level tables ETH/BTC"]
        BID["bidask stubs optional"]
    end

    subgraph systemA [System A — main_crypto]
        LOAD[Load + filter May 2025 UTC]
        IND[MACD + Signal indicators]
        SRM[SRManager.setlines + breach]
        LOOP[Per-candle loop i=0..N]
        CE[CycleEngine.process_cycle]
        TP[TrackerProcessor.process_active_tracks]
        ROWS[Row dicts Transferdata_tablereal]
    end

    subgraph systemB [System B — in-process]
        AQ[AQSingleEngine.process row]
    end

    subgraph outputs [Outputs]
        CSV["rows/{pair}_may2025_rows.csv"]
        JSON["rows/{pair}_may2025_summary.json"]
        LOG["logs/{pair}.log"]
    end

    NPY --> LOAD
    SR --> SRM
    BID --> LOAD
    LOAD --> IND --> LOOP
    LOOP --> SRM
    LOOP --> TP --> ROWS
    LOOP --> CE
    ROWS --> AQ
    ROWS --> CSV
    AQ --> CSV
    ROWS --> JSON
    LOOP --> LOG
```

---

## 2. Candle Dict Shape (per index `i`)

After indicator pass, each candle is a dict:

```python
{
    "o": float, "h": float, "l": float, "c": float,
    "v": float, "vw": float, "n": int,
    "t": int,          # Unix ms UTC
    "i": int,          # candle index in filtered array
    "macd": float,
    "signal": float,   # may be None early bars → logged, not fatal
    "bidaskdata": list | "None",
}
```

`ProcessingContext.point` / `.lastpoint` wrap current and previous candle.

---

## 3. Per-Candle Processing Sequence

Exact order in `run_a_to_b_may2025.py` inner loop:

| Step | Component | Input → Output |
|------|-----------|----------------|
| 1 | `cross_pure(last, curr)` | OHLC → `cross: float \| None` |
| 2 | `sr_manager.breach(c)` | price → SR rotation state |
| 3 | Build `ProcessingContext` | candle + SR + labels |
| 4 | `status_processor.process()` | context → `status`, `current_mp` |
| 5 | **`tracker_processor.process_active_tracks(cross, time, data, mr_num, status, cycle_state, sr)`** | → `list[row_dict]` |
| 6 | `cycle_engine.process_cycle(context)` | → additional HC/tandem rows |
| 7 | `companion_tppdl.enrich_rows()` | propagate TpPdLnum/time to companion rows |
| 8 | `AQSingleEngine.process(row)` | attach `AQSingleData` (System B) |
| 9 | Append to `all_rows` | final CSV rows |

**Critical:** Step 5 runs **before** step 6. Tracker owns magnetic/F02/F03 row emission.

---

## 4. Row Dict Shape (tracker output)

Produced by `RowBuilder.tableinfo()`:

| Field | Source | Notes |
|-------|--------|-------|
| `time` | candle datetime string | `YYYY-MM-DD HH:MM:SS` |
| `crossnum` | cross float → string | `+1stC`, `2xn2ndC`, etc. |
| `action` | route handler | e.g. `HITivSTPiv,TPRMS,toF03STP` |
| `MR` | `track.data["MP"]` or close patch | `MR2END`, `MCEND` |
| `TpPdLnum` | `track.data["TpPdLnum"]` | cap number label |
| `TpPdLtime` | companion enrichment | timestamp string |
| `MC_id` | track id prefix | UUID composite key root |
| `o,h,l,c,macd,signal` | candle | price context |
| `mdl,mdh,pdl,pdh` | cycle state | populated per fC/sC branch |
| `route` | track cycle enum | internal route label |
| `EntryType` | order side | `SA(o)-2`, etc. |

Companion rows: same `time`, empty `crossnum`/`action`, MR copied from main event row.

---

## 5. Track Data Flow (magnetic example)

```
C5 detection (StatusProcessor, status=9)
    │
    ▼
MISC_MAGROUTE_MAIN track inserted (MagrouteMainMixin)
    data: { PdLMag, PdHMag, MdHMag, TpPdL, Cross, MP, SR, ... }
    │
    ├─ n2ndC / n1stC crosses → update PdL/PdH accumulators (C4Buy.Lowest/Highest)
    │
    ├─ 3xn2ndC F024 → delete track, insert MISC_RR_F02 (_make_fo2_rr_data)
    │
    ├─ MISC_RR_F02 n1stC → F03 RR-hit branch
    │       ├─ HIT  → MISC_HITFN_F03
    │       └─ STP  → MISC_STP_F03
    │
    └─ MISC_STP_F03 n1stC (isDone) → F03 STP-hit → HITv/HITiv branches
```

---

## 6. State That Flows Between Candles

| State object | Persists | Key fields |
|--------------|----------|------------|
| `GlobalState` | whole run | `status`, `last_cross`, arrays, cap flags |
| `CycleStateManager` | whole run | `C1..C6` start/end, mdl/mdh/pdl/pdh |
| `tracker` (singleton) | whole run | list of active Track objects |
| `SRManager` | whole run | current SR lines, breach history |
| `CrossCodeMapper` | whole run | per-MC_id Nx cross counters |
| `OrdersAccumulator` | whole run | open TP/mag orders (System B boundary) |

Reset between pairs: each `run_pair()` subprocess starts fresh (no shared globals).

---

## 7. Reference Comparison Flow

```
reference_main_crypto/orginal_main  →  {pair}_orginal_main.csv   (golden cold-start)
main_crypto pipeline                →  {pair}_may2025_rows.csv     (candidate)

compare_5col_coldstart.py:
  align on (time, crossnum, action) triple key
  compare crossnum, MR, TpPdLnum, TpPdLtime on aligned rows
```

**Not compared:** `MC_id` UUID values (F-010), full payload columns, warm CSV from `reference_static_data_aqsingle/` (F-001).

---

## 8. System B Attachment (A→B boundary)

For each tracker row emitted in step 5–6:

```python
aq_result = AQSingleEngine.process(
    row=row_dict,
    process_orders=None,  # D-053 gate: snapshot-only in May pipeline
    ...
)
row_dict["AQSingleData"] = aq_result
```

System B does **not** feed back into System A in the same candle; boundary is row-at-a-time forward.

---

## 9. File Outputs

| File | Content |
|------|---------|
| `rows/{pair}_may2025_rows.csv` | All emitted rows, CSV header = ref columns |
| `rows/{pair}_orginal_main.csv` | Reference baseline (pre-generated) |
| `SUMMARY.json` / `SUMMARY.md` | Pair timing, row counts, errors |
| `logs/{pair}.log` | DEBUG/INFO trace (overwrite each run) |

---

## 10. Data Static Inputs

| Pair | Platform | NPY file | SR table |
|------|----------|----------|----------|
| aeth, peth, fxeth | various | `{pair}.npy` | `_ETH_SR` |
| abtc, pbtc, fxbtc | various | `{pair}.npy` | `_BTC_SR` |

Filter: `2025-05-01 00:00 UTC` ≤ t < `2025-06-01 00:00 UTC`.

See [HOW-TO-RUN.md](HOW-TO-RUN.md) for commands.
