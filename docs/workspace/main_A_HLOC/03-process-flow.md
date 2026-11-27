# System A — Complete Process Flow

> Per-candle processing — from CycleEngine entry to row emission. Every branch documented.

---

## 1. Three Entry Points (Legacy main_crypto Pattern)

The legacy `main_crypto` code has three top-level entry functions called in sequence per candle:

| Function | Location | Purpose | System A Mapping |
|----------|----------|---------|-------------------|
| `runMain(candle, data, sr_levels, ...)` | `cycles/__init__.py` | SR level evaluation, price-vs-level updates | Absorbed into `SRManager.breach()` called once per candle |
| `perMinute(candle, data)` | `cycles/__init__.py` | Time-based 1-minute logic + cross detection | Absorbed into `CrossProcessor` + `cross_pure()` |
| `process(candle, data)` | `cycles/__init__.py` | C1–C6 state machine + track management + row emission | Replaced by `CycleEngine.process(ctx)` → `StatusProcessor`, `TrackerProcessor` |

System A collapses these three entry points into a single `CycleEngine.process(ctx: ProcessingContext) -> list[dict]` call per candle.

---

## 2. Per-Candle Sequence Diagram

```mermaid
sequenceDiagram
    participant RUN as refactor_runner
    participant CE as CycleEngine
    participant SRM as SRManager
    participant CROSS as cross_pure()
    participant CP as CrossProcessor
    participant SP as StatusProcessor
    participant TP as TrackerProcessor
    participant TM as TrackerManager
    participant RB as RowBuilder

    RUN->>RUN: load point, prev_point
    RUN->>SRM: breach(point)
    RUN->>CROSS: cross_pure(prev_point, point, last_cross)
    CROSS-->>RUN: cross_result, new_last_cross

    RUN->>CE: ctx = ProcessingContext(point, prev_point, cross_result, ...)
    CE->>CP: process(ctx)
    CP->>CE: cross-dispatched updates
    CE->>SP: process_cycle_status(ctx)
    SP->>SP: C1→C2→C3→C4→C5→C6 transitions
    SP-->>CE: pre_status, status_result

    CE->>TP: process_active_tracks(cross, time, data, mr_num, status, cycle_state, sr)
    TP->>TM: snapshot active tracks
    loop for each track
        TP->>TM: addCross(cross)
        TP->>TP: dispatch to handler (cap_buy / magroute / stp_f03 / ...)
        alt handler emits row
            TP->>RB: tableinfo(...) / tableinfoHC(...) / hc_latest(...)
            RB-->>TP: row dict
        end
    end
    TP->>TM: batch remove + batch insert (sorted by insert_idx)
    TP-->>CE: list of emitted rows

    alt tracker_rows non-empty
        CE-->>RUN: tracker_rows (one or more per candle)
    else tracker_rows empty AND cross event
        CE-->>RUN: cross_event_fallback row
    end

    RUN->>RUN: rows_produced.append(row)
    RUN->>RUN: break if len(rows_produced) >= capture_rows
```

---

## 3. CycleEngine.process() Detailed Flow

File: `core/engine/cycle_engine.py` (line 19 — the active definition).

### 3.1 Input: `ProcessingContext`

```python
ctx = ProcessingContext(
    pair=pair,
    point=current_candle_dict,
    lastpoint=prev_candle_dict,
    sr=sr_manager_instance,
    cross=cross_pure_result,         # e.g. -1, -0.1, 0.1, 1, or False
    i=candle_index,
    cycle_state=engine.cycle_state,  # CycleState instance
    global_state=GlobalState(),      # singleton
    ...
)
```

### 3.2 Step 1 — Index Validation

```python
if ctx.i < 36:
    return []   # warmup — signal not valid yet
```

MACD valid from candle 26; Signal valid from candle 35. Before candle 36, no processing.

### 3.3 Step 2 — Cross Consumption

If `ctx.cross` is truthy (-1, -0.1, 0.1, or 1):
- `ctx.global_state.last_cross = ctx.cross`
- `tracker.addCross(ctx.cross, False)` — logs cross into every active track

If `ctx.cross` is `False`:
- No addCross call; tracks don't record this candle as a cross event.

### 3.4 Step 3 — Status Processor Dispatch

```python
pre_status = status_processor.process_cycle_status(ctx)
```

The `StatusProcessor` evaluates C1–C6 transitions based on `ctx.cross`, `ctx.global_state.countC`, and `ctx.cycle_state.current_cycle`. Returns the NEW status code (0–12). See §4 below for the full state machine.

### 3.5 Step 4 — Tracker Processor Dispatch

```python
tracker_rows = tracker_processor.process_active_tracks(
    cross=ctx.cross,
    time=ctx.point['xlabel'],
    data=ctx.point,
    mr_num=current_mr_num,         # from status processor
    status=pre_status,
    cycle_state=ctx.cycle_state,
    sr=ctx.sr,
)
```

This iterates every active track and lets each handler emit rows. Details in §5.

### 3.6 Step 5 — Row Collection Logic

The runner chooses between two row sources per candle:

```python
if tracker_rows:
    for t_row in tracker_rows:
        t_row["_source"] = "tracker_driven"
        rows_produced.append(t_row)
elif cross_result is not False:
    # No tracks emitted rows but a cross event happened.
    # Emit a cross-event fallback row using RowBuilder with no track context.
    fallback = {
        "time": ctx.point['xlabel'],
        "open": ctx.point['o'],
        "close": ctx.point['c'],
        "cross": RowBuilder._cross_str(cross_result),
        "crossnum": pre_status.crossnum_raw,
        "AQSingleData": aq_single_state.snapshot(),
        "_source": "cross_event_fallback",
        # all track-dependent fields set to None
    }
    rows_produced.append(fallback)
```

This is the row emission decision tree — see §6.

---

## 4. Status Machine Flow (C1–C6)

File: `cycles/processors/status_processor.py` (1,959 lines).

### 4.1 Status Codes

| Status | Meaning | Typical Cross | Current Cycle |
|--------|---------|---------------|---------------|
| 0 | Waiting / idle | — | C1 |
| 1 | C1 triggered (initial sC cross) | -1 or -0.1 | C1 → will advance to C2 |
| 2 | C2 active (countC=1, awaiting next fC) | — | C2 |
| 3 | C2 confirmed (fC cross received) | 0.1 or 1 | C2 → C3 |
| 4 | C3 active | — | C3 |
| 5 | C3 1st cross (C3 entry / capacity route start) | -0.1 or -1 | C3 |
| 6 | C4 active | — | C4 |
| 7 | C4 1st cross (C4 entry) | -0.1 or -1 | C4 |
| 8 | C5 active | — | C5 |
| 9 | C5 1st cross (C5 entry / magnetic route start) | -0.1 or -1 | C5 |
| 10 | C6 active | — | C6 |
| 11 | C6 cross (cycle end candidate) | — | C6 |
| 12 | C6 tandem reset | — | C6 → C2 tandem |

### 4.2 State Diagram

```mermaid
stateDiagram-v2
    [*] --> C1
    C1 --> C2: status 1 (sC cross)
    C2 --> C2: status 2 (awaiting fC)
    C2 --> C3: status 3 (fC confirm)
    C3 --> C3: status 4
    C3 --> C4: status 5 (C3 1st cross)
    C4 --> C4: status 6
    C4 --> C5: status 7 (C4 1st cross)
    C5 --> C5: status 8
    C5 --> C6: status 9 (C5 1st cross)
    C6 --> C6: status 10
    C6 --> [*]: status 11 (end)

    C4 --> C2: status 7→3 tandem (sling qualify)
    C5 --> C2: status 9→3 tandem
    C6 --> C2: status 12→3 tandem
```

### 4.3 Sequential Dispatch (not dict dispatch)

`process_cycle_status` uses a sequential `if` chain — NOT a dict-based dispatch (L-019 / E-019). Multiple status transitions can happen within one candle; dict dispatch would only fire one.

```python
def process_cycle_status(ctx):
    if status_0_triggered(ctx):
        self._process_status_0(ctx)
    if status_1_triggered(ctx):
        self._process_status_1(ctx)
    ...
    if status_12_triggered(ctx):
        self._process_status_12(ctx)
    return ctx.pre_status
```

### 4.4 Tandem Transitions

- **C4 → C2 tandem** (status 7 tandem): Fires if `sling_validator.qualify(C3MdL, C4MdL)` returns True. Resets countC to 1 and re-enters C2.
- **C5 → C2 tandem** (status 9 tandem): Similar pattern; requires `sling.qualify(C3MdL, C4MdL, C5MdL)`.
- **C6 → C2 tandem** (status 12 tandem): Resets cycle with `GlobalState.tandem.tandem = True`.

Tandem fields on `GlobalState.tandem`:
- `tandem: bool` — tandem cycle active
- `tandem_mdl`, `tandem_mdh`, `tandem_pdl`, `tandem_pdh` — preserved from parent cycle

### 4.5 GlobalState Fields Updated Per Transition

| Field | Set by | Reset by |
|-------|--------|----------|
| `countC` | status 1, 3, 5, 7, 9 | status 12 (C6 tandem) |
| `crossnum` | status 1 | status 12 |
| `last_cross` | every cross candle | — |
| `pdh_pn`, `pdh_2nd` | status 3, 5, 7 | status 12 |
| `xlabels` | pre-populated by runner (never touched by engine) | — |

---

## 5. TrackerProcessor Flow (The Main Loop)

File: `cycles/processors/tracker_processor.py` (3,392 lines).

`process_active_tracks()` is the heart of System A. It runs once per candle.

### 5.1 High-Level Flow

```mermaid
flowchart TD
    START([process_active_tracks])
    SNAP[Snapshot active_tracks =<br/>list tracker.tracker]
    EMIT[emitted = list]
    REM[tracks_to_remove = list]
    INS[tracks_to_insert = list]
    LOOP[for each track in snapshot]
    DISPATCH{track type?}

    CAP[_run_cap_buy]
    MAG[_run_magroute]
    MAGM[_run_magroute_main]
    STP[_run_stp_f03]
    RR[_run_rr_f02]
    HC[_run_hc_latest]

    BATCH_REM[for t in tracks_to_remove: tracker.remove t]
    BATCH_INS[sorted tracks_to_insert, key=lambda x: x0, reverse=True]
    INS_LOOP[for idx, t in sorted: tracker.insert idx, t]
    RET([return emitted])

    START --> SNAP --> EMIT --> REM --> INS --> LOOP
    LOOP --> DISPATCH
    DISPATCH -->|is_cap_buy| CAP
    DISPATCH -->|is_magroute| MAG
    DISPATCH -->|is_magroute_main| MAGM
    DISPATCH -->|is_stp_f03| STP
    DISPATCH -->|is_rr_f02| RR
    DISPATCH -->|is_hc_latest| HC

    CAP --> LOOP
    MAG --> LOOP
    MAGM --> LOOP
    STP --> LOOP
    RR --> LOOP
    HC --> LOOP

    LOOP -->|done| BATCH_REM
    BATCH_REM --> BATCH_INS
    BATCH_INS --> INS_LOOP
    INS_LOOP --> RET
```

### 5.2 Pseudocode Skeleton

```python
def process_active_tracks(self, cross, time, data, mr_num, status, cycle_state, sr):
    _global_tracker = tracker_manager.tracker
    active_tracks = list(_global_tracker.tracker)

    emitted = []
    tracks_to_remove = []
    tracks_to_insert = []

    for idx, track in enumerate(active_tracks):
        try:
            # addCross globally on each track for this candle
            track.addCross(cross, False)

            # Dispatch to handler based on track type
            if track.is_cap_buy:
                rows, lifecycle = self._run_cap_buy(track, cross, time, data, sr, ...)
            elif track.is_magroute_main:
                rows, lifecycle = self._run_magroute_main(track, cross, time, data, ...)
            elif track.is_magroute:
                rows, lifecycle = self._run_magroute(track, cross, time, data, ...)
            elif track.is_stp_f03:
                rows, lifecycle = self._run_stp_f03(track, cross, time, data, ...)
            elif track.is_rr_f02:
                rows, lifecycle = self._run_rr_f02(track, cross, time, data, ...)
            elif track.is_hc_latest:
                rows = self._run_hc_latest(track, time, data, ...)
                lifecycle = {}
            else:
                continue

            emitted.extend(rows)

            if lifecycle.get('delete'):
                tracks_to_remove.append(track)

            new_track = lifecycle.get('insert_track')
            if new_track is not None:
                insert_idx = lifecycle.get('insert_idx', len(active_tracks))
                tracks_to_insert.append((insert_idx, new_track))

            double_track = lifecycle.get('double_track')
            if double_track is not None:
                tracks_to_insert.append((insert_idx + 1, double_track))

        except Exception as exc:
            logger.error(f"Track handler error: {exc}")
            continue

    # Batch removals
    for track in tracks_to_remove:
        try:
            _global_tracker.tracker.remove(track)
        except Exception:
            pass

    # Batch insertions — MUST sort by key=lambda x: x[0] (L-066 / E-031 fix)
    for insert_idx, new_track in sorted(tracks_to_insert, key=lambda x: x[0], reverse=True):
        try:
            _global_tracker.tracker.insert(insert_idx, new_track)
        except Exception as exc:
            logger.warning(f"Insert failed: {exc}")

    return emitted
```

### 5.3 The sorted() key=lambda Fix

**Why it matters (Session 26 fix, L-066):**

`sorted(tracks_to_insert, reverse=True)` without `key=` compared tuples `(int, Track)` element-wise. When two tuples have the same `insert_idx`, Python falls through to comparing `Track` objects, which lack `__lt__`, raising `TypeError`. The exception was caught silently by `refactor_runner.py`'s `except Exception as _tp_exc: tracker_rows = []`, dropping ALL rows for that candle.

At aeth candle 16:49, MISC_MAGROUTE_MAIN (from MISC_MAGROUTE isDone) and MISC_C4_CAP (DoubleTrack from earlier MISC_MAGROUTE_MAIN) were both inserted at index 2, triggering the bug.

**Fix:** `sorted(tracks_to_insert, key=lambda x: x[0], reverse=True)` — sort by insert index only; never compare Track objects.

---

## 6. Row Emission Decision Tree

```mermaid
flowchart TD
    START([CycleEngine.process returns])
    HAS_TR{tracker_rows<br/>non-empty?}
    HAS_CR{cross event<br/>this candle?}
    WARM{candle < 36?}

    TR_EMIT[Emit tracker_rows<br/>_source = tracker_driven]
    CR_EMIT[Emit fallback row<br/>_source = cross_event_fallback]
    NO_EMIT[No row emitted<br/>continue to next candle]
    BREAK[break if rows >= capture_rows]

    START --> WARM
    WARM -->|yes| NO_EMIT
    WARM -->|no| HAS_TR
    HAS_TR -->|yes| TR_EMIT
    HAS_TR -->|no| HAS_CR
    HAS_CR -->|yes| CR_EMIT
    HAS_CR -->|no| NO_EMIT
    TR_EMIT --> BREAK
    CR_EMIT --> BREAK
    NO_EMIT --> START
```

### 6.1 Tracker-Driven Path

Taken when at least one active track's handler returned a row for this candle. All rows are built by `RowBuilder.tableinfo()` or `RowBuilder.tableinfoHC()` based on the track's type.

### 6.2 Cross-Event Fallback Path

Taken when no track emitted but a cross event happened. The fallback row has minimal fields — time, open, close, cross encoding, and initial `AQSingleData`. Used when the first few cross events happen before any tracks are created.

### 6.3 Never-Emit Conditions

- Candle index < 36 (warmup)
- No cross event AND no active tracks
- `TrackerProcessor` raised an exception AND no cross event

---

## 7. Track Lifecycle

```mermaid
stateDiagram-v2
    [*] --> Created: status 5/7/9 (C3/C4/C5 1st cross)
    Created --> Active: added to tracker list
    Active --> Active: addCross per candle
    Active --> Emitting: handler returns row
    Emitting --> Active
    Active --> Done: isDone returns True
    Done --> Inserting: creates new track(s)
    Inserting --> Active: new track in tracker list
    Done --> [*]: track removed from list
```

### 7.1 Key Track Types

| Track Type | Creator | Purpose | Emits |
|------------|---------|---------|-------|
| `MISC_CAP_BUY` | status 5 / C3 capacity | Capacity-route entry | `tableinfo()` rows on fC/sC |
| `MISC_C4_CAP` | PrepCap (CapC4Start) | C4 capacity prep | No direct rows; triggers chain |
| `MISC_C4_CAP_BUY` | MISC_C4_CAP isDone | C4 capacity buy | `tableinfo()` rows |
| `MISC_MAGROUTE` | MISC_MAGROUTE_MAIN at n1stC | 2nd cross TP | `tableinfo()` at sC (`-2ndC` action) |
| `MISC_MAGROUTE_MAIN` | status 9 / C5 magnetic | Multi-cross magnetic tracker | Rows at 2xn1stC, 3xn1stC, …, 5xn1stC |
| `MISC_STP_F03` | F03 STP pattern | Stop-loss F03 logic | `tableinfo()` with formula="F03" |
| `MISC_RR_F02` | F02 RR pattern | Range-reversal F02 logic | `tableinfo()` with formula="F02" |
| `MISC_HITFN_F03` | F03 HIT routing | F03 hit detection | `tableinfo()` with action="HIT" |

### 7.2 Track Attributes

Every Track has:
- `id` — UUID of the parent MC_id
- `cross_history` — list of cross values seen (via addCross)
- `1stC`, `2ndC`, `3rdC`, etc. — cross count subfields
- `TpPdL` — target TP/PDL structure
- `MAGDATA` / `CAPDATA` — route-specific data
- `_for` — purpose flag (e.g., `TP_ON_NEXT_2ND_CROSS`)
- `sc` — "stop count" threshold (e.g., 1 for MISC_MAGROUTE, 5 for MISC_MAGROUTE_MAIN)

### 7.3 The DoubleTrack Pattern

`DoubleTrack()` (main_crypto line 1683) creates a secondary track alongside the primary. For MISC_MAGROUTE_MAIN at status 9 with `sling.qualify`, it creates a MISC_C4_CAP with `TpPdL={'C5_Double': ...}` and `TpPdLnum='C5'`. System A implements this in the `_run_magroute_main` handler — see L-053 and L-057 for the full discovery trail.

### 7.4 isDone() Firing

When a track's `isDone()` returns True:
1. The handler appends `delete=True` to its `lifecycle` dict
2. The handler may create a new track (`insert_track`) or double track (`double_track`)
3. The track is removed from `tracker.tracker` in the batch removal phase
4. Any new tracks are inserted in the batch insertion phase (sorted by `insert_idx`)

---

## 8. Summary

The per-candle flow:
1. **Index check** (skip if < 36)
2. **SR breach** per candle (for current price vs levels)
3. **Cross detection** via `cross_pure()` (stateless, per-pair state)
4. **ProcessingContext** constructed
5. **StatusProcessor** evaluates C1–C6 + tandem transitions sequentially
6. **TrackerProcessor** iterates all active tracks, dispatches to type-specific handlers
7. **Row emission** — tracker-driven (preferred) or cross-event fallback
8. **State persistence** — TrackerManager list mutated in batch; GlobalState fields updated

The entire flow is deterministic given the same input `.npy` files and a fresh subprocess — producing byte-for-byte identical output on re-runs.

---

*Process flow doc version: 1.0 — 2026-04-19*
