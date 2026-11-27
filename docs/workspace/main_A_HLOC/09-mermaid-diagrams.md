# System A — All Mermaid Diagrams

> All 12 diagrams from the System A docset, collected here for easy reference and rendering.

---

## 1. System Overview — Three Repos

```mermaid
flowchart LR
    A[main_crypto/<br/>Legacy Monolith<br/>4,247 + 2,105 lines<br/>PRODUCTION SOURCE OF TRUTH]
    B[refactor_crypto/<br/>Clean Architecture Rewrite<br/>50+ modules, 17K lines<br/>SYSTEM A COMPLETE]
    C[aq_flink_system/<br/>Flink Stream Processor<br/>Next-Gen Real-time<br/>OUT OF SCOPE]

    A -->|Behavioral spec| B
    B -->|Target architecture| C
    A -.->|Parity harness compares both| B

    style A fill:#f9d,stroke:#333
    style B fill:#9f9,stroke:#333
    style C fill:#dde,stroke:#333
```

---

## 2. Clean Architecture Layers

```mermaid
flowchart TB
    subgraph APP [Application Layer]
        HARNESS[refactor_runner.py<br/>Harness / Entry Point]
        STATIC[static_runner.py<br/>Full dataset runner]
    end

    subgraph DOMAIN [Domain Layer — Business Logic]
        CE[CycleEngine]
        SP[StatusProcessor]
        TP[TrackerProcessor]
        CP[CrossProcessor]
        HP[HardcodeProcessor]
        TandemP[TandemProcessor]
        RB[RowBuilder]
        RE[RouteEngine]
        STRAT[Strategies<br/>C3/C4/C5/Capacity/Magnetic/Misc]
        VAL[Validators<br/>Sling/Twin/F02F03/BBB/Cycle]
    end

    subgraph INFRA [Infrastructure Layer — State & Managers]
        GS[GlobalState singleton]
        CS[CycleState]
        PC[ProcessingContext]
        TM[TrackerManager singleton]
        SRM[SRManager]
        IND[BaseIndicator + Cross]
    end

    subgraph DATA [Data Layer — Input & Types]
        NPY[.npy static files<br/>OHLC + bidask]
        TYPES[types_setup/enums<br/>+ models]
        AQSS[AQSingleState<br/>initial state factory]
    end

    APP --> DOMAIN
    DOMAIN --> INFRA
    INFRA --> DATA

    style APP fill:#bbf
    style DOMAIN fill:#bfb
    style INFRA fill:#fbb
    style DATA fill:#ffb
```

---

## 3. Data Flow Pipeline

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

---

## 4. Per-Candle Processing Sequence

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

## 5. C1-C6 State Machine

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

---

## 6. Track Lifecycle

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

---

## 7. TrackerProcessor Loop

```mermaid
flowchart TD
    START([process_active_tracks])
    SNAP[Snapshot active_tracks = list tracker.tracker]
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

---

## 8. Row Emission Decision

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

---

## 9. Component Dependency Graph

```mermaid
graph TD
    RUN[refactor_runner.py]
    CE[CycleEngine]
    PC[ProcessingContext]
    SP[StatusProcessor]
    TP[TrackerProcessor]
    CP[CrossProcessor]
    TM[TrackerManager]
    GS[GlobalState]
    CS[CycleState]
    SRM[SRManager]
    BI[BaseIndicator]
    CROSS[cross.py]
    RB[RowBuilder]
    REN[RouteEngine]
    CAPS[CapacityStrategy]
    MAGS[MagneticStrategy]
    MSTR[MiscStrategy]
    SLV[SlingValidator]
    TWV[TwinValidator]
    F23V[F02F03Validator]

    RUN --> CE
    RUN --> BI
    RUN --> CROSS
    RUN --> SRM

    CE --> SP
    CE --> TP
    CE --> CP
    CE --> PC
    CE --> CS
    CE --> GS

    SP --> GS
    SP --> CS
    SP --> SLV
    SP --> TWV

    TP --> TM
    TP --> GS
    TP --> RB
    TP --> REN
    TP --> CAPS
    TP --> MAGS
    TP --> MSTR
    TP --> SLV

    REN --> MAGS
    REN --> CAPS

    MSTR --> F23V
    MSTR --> SLV
```

---

## 10. Parity Harness Architecture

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

    MCJSON[aeth_main.json]
    RFJSON[aeth_refactor.json]

    NPY --> MC_LOAD
    NPY --> RF_LOAD
    MC_CAP --> MCJSON
    RF_CAP --> RFJSON

    MCJSON --> DE[diff_engine.py]
    RFJSON --> DE
    DE --> REPORT[Parity score<br/>Field-by-field diff]
```

---

## 11. Pair Isolation Model

```mermaid
flowchart TD
    REQ[Need to test 6 pairs]
    WRONG[In-process loop<br/>for pair in PAIRS: run pair]
    RIGHT[Subprocess per pair<br/>shell for loop]

    subgraph PROC1 [Process 1 - aeth]
        GS1[GlobalState fresh]
        TM1[TrackerManager fresh]
        RUN1[refactor_runner aeth]
    end

    subgraph PROC2 [Process 2 - abtc]
        GS2[GlobalState fresh]
        TM2[TrackerManager fresh]
        RUN2[refactor_runner abtc]
    end

    subgraph PROC3 [...other pairs]
        ETC[each in own process]
    end

    REQ -->|WRONG: L-063 contamination| WRONG
    REQ -->|CORRECT: isolated| RIGHT

    RIGHT --> PROC1
    RIGHT --> PROC2
    RIGHT --> PROC3

    WRONG -.->|abtc 128 vs 433 candles<br/>GlobalState leaked| BROKEN[Broken parity]

    style WRONG fill:#f99
    style BROKEN fill:#f99
    style RIGHT fill:#9f9
    style PROC1 fill:#9f9
    style PROC2 fill:#9f9
    style PROC3 fill:#9f9
```

---

## 12. SR Level Assignment

```mermaid
flowchart TD
    CANDLE[Candle price = p]
    LEVELS[_ETH_SR or _BTC_SR list]
    LOOP[for level in LEVELS]
    CHECK{level <= p?}
    UPDATE[main_sr = level<br/>keep going — last match wins]
    DONE[main_sr assigned]

    CANDLE --> LOOP
    LOOP --> CHECK
    CHECK -->|yes| UPDATE --> LOOP
    CHECK -->|no| LOOP
    LOOP -->|end of list| DONE

    NOTE[Note: NO break — main_crypto behavior<br/>L-014 / E-012]
    UPDATE -.-> NOTE

    BREACH[breach price → returns<br/>MAIN_SR_BREACHED 0x01<br/>or MAIN_SR_BREACHED__NEXTS 0x02]
    DONE --> BREACH

    style NOTE fill:#ffd
```

---

*Mermaid diagrams doc version: 1.0 — 2026-04-19*
