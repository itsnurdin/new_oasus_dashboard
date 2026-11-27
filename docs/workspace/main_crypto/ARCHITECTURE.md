# System A — Architecture (main_crypto)

**Last updated:** 2026-06-15 (Session 114/115)  
**System:** OASUS Trading — Cycle / HLOC Engine (System A)  
**Spec:** `reference_main_crypto/modules/cycles/__init__.py` (READ-ONLY, 4,238 lines)  
**Gold standard:** OOP · local variables · Polars over Pandas · ≤400 lines/file

---

## 1. Purpose

System A is the **cycle engine**: OHLC candles → MACD/Signal → cross detection → C1–C6 state machine → tracker rows (`Transferdata_tablereal` format).

Downstream System B (`main_aqsingle`) consumes these rows for AQ Single Story processing. System C (`main_aqset`) aggregates six B stories into AQ Set / GTA.

---

## 2. Gold Standard Principles

Every new class and file MUST follow these rules. No exceptions.

| Rule | Requirement |
|------|------------|
| OOP | All logic in classes; no module-level functions that carry state |
| Local variables | No module-level mutable globals; all state in instance attributes or passed explicitly |
| Polars over Pandas | Use `polars.DataFrame` / `polars.LazyFrame` for tabular data (comparison, harness, exports) |
| File size | ≤ 400 lines per file |
| Method size | ≤ 50 lines per method |
| Immutability | `@dataclass(frozen=True)` for data containers; return new objects, never mutate |
| Dependency injection | State passed via `__init__`; no singleton imports inside methods |
| Pure functions | Calculations with no side effects; all helpers are static methods or standalone fns |
| No Pandas | Zero `import pandas` in production code; Pandas is test-only (legacy harness) |

---

## 3. Class Hierarchy (Target Architecture)

```
indicators/
├── HlocProcessor        # MACD, EMA12/26, SMA, Signal
├── CrossDetector        # 1stC / 2ndC detection
├── SRManager            # Support/Resistance lines (from reference types.py — reuse)
└── PdHPdLTracker        # PDH / PDL / MDH / MDL

cycles/
├── CycleState           # @dataclass: C1–C6 state, tandem, pdh tracking (no singletons)
├── StatusProcessor      # C1–C6 transitions; process(cross, ctx) → CycleState
└── CycleEngine          # Orchestrates indicators → cross → status → routes

cycles/processors/tracker/
├── TrackerQuery         # Static domain queries (track_active, oldest_mag_mp_not3)
└── routes/
    ├── RouteBase(ABC)   # Abstract: process() → RouteResult
    ├── CapRoute         # 7-phase cap buy lifecycle
    ├── MagF01           # 4-route architecture (Left/Right 2ndC+/−)
    ├── MagF02           # Reset/Renew magnetic route
    └── MagF03           # String TP / HIT-FN route

trading/tracking/
├── Track                # @dataclass: one trade lifecycle (id, cycle, data, fcrosses, scrosses, mp)
└── TrackerManager       # Owns list[Track]; insert/delete/active/oldest_mag_mp_not3
```

---

## 4. Data Flow (per candle)

```
candle: dict (OHLC + timestamp)
        │
        ▼  HlocProcessor.process(candle) → IndicatorResult
  IndicatorResult(macd, signal, ema12, ema26, pdh, pdl, mdh, mdl)
        │
        ▼  CrossDetector.detect(data, sr_lines) → CrossEvent | None
  CrossEvent(type, fc_cross, sc_cross, cross_num, ...)
        │
        ▼  CycleEngine.on_cross(cross_event) → list[Track] (new/updated)
  [CycleState transitions C1 → C2 → ... → C6]
        │
        ▼  TrackerProcessor.dispatch(tracks, cross_event) → list[TrackerRow]
  for track in TrackerManager.active():
      route = dispatch(track)    # CapRoute | MagF01 | MagF02 | MagF03
      result = route.process()   # RouteResult(rows, next_track, delete_current)
        │
        ▼
  TrackerRow dicts → Transferdata_tablereal (CSV / Kafka)
```

---

## 5. Layer Definitions

### 5.1 Indicators Layer

**`HlocProcessor`** (`indicators/hloc.py`, ≤200 lines)
```python
@dataclass
class IndicatorResult:
    macd: float
    signal: float
    ema12: float
    ema26: float

class HlocProcessor:
    def __init__(self) -> None:
        self._ema12: float | None = None
        self._ema26: float | None = None
        self._initial_sma: bool = True
        self._sma_buffer: list[float] = []

    def process(self, close: float) -> IndicatorResult: ...
    def reset(self) -> None: ...
```
Source: `reference_main_crypto/modules/base_indicator.py` — `macd()`, `signal()` functions.  
Key: `macd`/`signal` in reference are FUNCTIONS not state; only `initial_sma`, `latest_ema12/26` reset.

**`SRManager`** (`types_setup/managers/sr_manager.py`, existing — reuse)  
Source: `reference_main_crypto/modules/types.py` — `SRManager` class.  
`types.initialize` IS `SRM.setlines` (alias). Mutates candles in-place — preserve this behavior.

**`PdHPdLTracker`** (`indicators/pdh_pdl.py`, ≤150 lines)
```python
@dataclass(frozen=True)
class SecondaryIndicators:
    pdh: float
    pdl: float
    mdh: float
    mdl: float

class PdHPdLTracker:
    def update(self, candle: dict) -> SecondaryIndicators: ...
```
Source: `reference_main_crypto/modules/secondary_indicators.py`.

**`CrossDetector`** (`indicators/cross.py`, ≤300 lines)
```python
@dataclass(frozen=True)
class CrossEvent:
    cross_type: str          # e.g. "n1stC+", "n2ndC-"
    fc_cross: int            # j.fccross counter
    sc_cross: int            # j.sccross counter
    cross_num: int
    data: dict               # full candle data at detection

class CrossDetector:
    def detect(self, data: dict, sr: SRLines) -> CrossEvent | None: ...
```
Source: `reference_main_crypto/modules/cross.py` + relevant parts of `cycles/__init__.py`.

---

### 5.2 Cycle Engine Layer

**`CycleState`** (`cycles/models/cycle_state.py`, ≤100 lines)
```python
@dataclass
class CycleState:
    c1: dict = field(default_factory=dict)
    c2: dict = field(default_factory=dict)
    c3: dict = field(default_factory=dict)
    c4: dict = field(default_factory=dict)
    c5: dict = field(default_factory=dict)
    c6: dict = field(default_factory=dict)
    status: int = 0
    tandem: TandemState = field(default_factory=TandemState)
    pdh_tracking: PdhTracking = field(default_factory=PdhTracking)
    xlabels: list = field(default_factory=list)
```
Source: Global vars `C1`–`C6`, `status`, `xlabels` in `cycles/__init__.py`.  
**No singletons.** One `CycleState` per pair instance; inject into `CycleEngine`.

**`StatusProcessor`** (`cycles/processors/status_processor.py`, split target ≤400 lines each)  
Source: `cycles/__init__.py` — the `process()` function's C1–C6 dispatch (lines 2276+).  
Handles: cycle progression, tandem detection, sling/twin pattern recognition.

**`CycleEngine`** (`cycles/engine.py`, ≤300 lines)
```python
class CycleEngine:
    def __init__(
        self,
        hloc: HlocProcessor,
        cross_detector: CrossDetector,
        sr_manager: SRManager,
        status_processor: StatusProcessor,
        tracker_processor: TrackerProcessor,
        state: CycleState,
    ) -> None: ...

    def run(self, candle: dict) -> list[TrackerRow]:
        indicators = self._hloc.process(candle["close"])
        cross = self._cross_detector.detect(candle, self._sr_manager.lines)
        if cross:
            self._status_processor.update(cross, self._state)
            rows = self._tracker_processor.dispatch(cross, candle, self._state)
            return rows
        return []
```
No global state. All state in `CycleState`, injected via constructor.

---

### 5.3 Track / Tracker Layer

**`Track`** (existing in `types_setup/enums/track_enums.py` — move to `trading/tracking/track.py`)
```python
@dataclass
class Track:
    id: str
    cycle: TrackEnum
    data: dict                   # route-specific payload
    _for: TrackEnum
    fc_crosses: int = 0          # j.fccrosss in reference
    sc_crosses: int = 0          # j.sccross in reference
    mp: int = 0                  # magnetic-route phase counter
    is_reinserting: bool = False

    def is_done(self) -> bool: ...
```

**`TrackerManager`** (`trading/tracking/tracker_manager.py`, ≤200 lines)
```python
class TrackerManager:
    def __init__(self) -> None:
        self._tracks: list[Track] = []

    def insert(self, track: Track) -> None: ...
    def delete(self, track_id: str) -> None: ...
    def active(self) -> list[Track]: ...
    def oldest_mag_mp_not3(self) -> Track | None: ...   # trackActive gate
    def track_active(self, check_id: str) -> bool: ...  # port of monolith trackActive()
```

**`TrackerQuery`** (`cycles/processors/tracker/tracker.py`, ≤150 lines)  
Static query methods delegating to `TrackerManager`. Already scaffolded in Session 114.

---

### 5.4 Route Layer (from PDF)

**`RouteResult`** + **`RouteBase`** (`cycles/processors/tracker/routes/base.py`, ≤80 lines)
```python
@dataclass
class RouteResult:
    rows: list[dict]
    next_track: Track | None = None
    delete_current: bool = False
    meta: dict = field(default_factory=dict)

class RouteBase(ABC):
    def __init__(
        self,
        track: Track,
        cross: CrossEvent,
        point: dict,
        time: str,
        mr_num: int,
        ctx: dict,
    ) -> None: ...

    @abstractmethod
    def process(self) -> RouteResult: ...
```

**`CapRoute`** (`cycles/processors/tracker/routes/cap_route.py`, ≤400 lines)  
7 phases from PDF:
1. Entry & Cap Buy initialization
2. BBS Detect (Buy-Back Short sequence)
3. TP progression: 1x+ → 2x+ → 3x+ targets
4. Short Protection Buy (SPB) — 3-pivot guard
5. Cap Buy Price (CBP) validity
6. Restart & Pivot Buy logic
7. Exit → Magnetic Route transition + TpPdL placement

Source: `reference_main_crypto/modules/cycles/__init__.py` — `PrepCap()` (110L), `InitCap()`, `DoubleTrack()` + the `process()` cap-buy dispatch block.

**`MagF01`** (`cycles/processors/tracker/routes/mag_f01.py`, target ≤400 lines → split into sub-files)  
4-route architecture from PDF:
- Left Route 2ndC+ (BBS Detect valid)
- Right Route 2ndC+ (BBS Detect invalid / Buy Price invalid)
- Left Route 2ndC- (CBP fn valid/invalid, Mid Route Buy)
- Right Route 2ndC- (Magnetic Route entry, TpPdL placement)

Source: `reference_main_crypto/modules/cycles/__init__.py` — `Magroute()` (585 lines, starts line 1086).  
Split: `_mag_f01_left_plus.py`, `_mag_f01_right_plus.py`, `_mag_f01_left_minus.py`, `_mag_f01_right_minus.py` (≤200L each).

**`MagF02`** (`cycles/processors/tracker/routes/mag_f02.py`, ≤200 lines)  
Reset/Renew route:
- Condition: `|nPdL > pPdL|` fn valid
- Action: renew TpPdL on pPdL, add +1 MaxCap, loop back to Magnetic Route

Source: `reference_main_crypto/modules/cycles/__init__.py` — `F02RRTrack()` (lines 269–466).

**`MagF03`** (`cycles/processors/tracker/routes/mag_f03.py`, ≤300 lines)  
String TP / HIT-FN route:
- String TP Start: `|RMS PdH <= M.S and CB.S PdL|` fn valid → track M.S/CB.S hits
- M.S/CB.S Hit: exit RMS, enter Fake Short, restart nPdL counter
- String Reset: `|nPdL > pPdL|` → back to F02
- Exit: M.S hit after CB.S hit, two consecutive 2ndC+ without Reset, or MaxCap=3/3

Source: `reference_main_crypto/modules/cycles/__init__.py` — `F03HITTrack()` (103L), `F03STPTrack()` (161L), `F03()` (129L).

**`TrackerProcessor`** (`cycles/processors/tracker/_core.py`, ≤150 lines — THIN dispatcher)
```python
class TrackerProcessor:
    def __init__(self, manager: TrackerManager, emitter: RowEmitter) -> None: ...

    def dispatch(self, cross: CrossEvent, point: dict, time: str, mr_num: int) -> list[dict]:
        rows: list[dict] = []
        for track in self._manager.active():
            route = self._make_route(track, cross, point, time, mr_num)
            result = route.process()
            rows.extend(result.rows)
            if result.delete_current:
                self._manager.delete(track.id)
            if result.next_track:
                self._manager.insert(result.next_track)
        return rows

    def _make_route(self, track, cross, point, time, mr_num) -> RouteBase:
        ctx = {"proc": self, "manager": self._manager}
        match track.cycle:
            case _ if track.cycle in CAP_CYCLES:  return CapRoute(track, cross, point, time, mr_num, ctx)
            case _ if track.cycle in MAG_CYCLES:  return MagF01(track, cross, point, time, mr_num, ctx)
            case MISC_RR_F02:                      return MagF02(track, cross, point, time, mr_num, ctx)
            case _ if track.cycle in F03_CYCLES:  return MagF03(track, cross, point, time, mr_num, ctx)
```

---

### 5.5 Row Emission Layer

**`RowEmitter`** (`cycles/processors/tracker/_row_emitters.py`, ≤300 lines)  
Formats `Transferdata_tablereal` rows. All row-building logic here, not inside route classes.

Source: `reference_main_crypto/modules/cycles/__init__.py` — `DataDetailTable()` (179L), `DataDetailTable_new()` (53L).

---

## 6. Polars Usage (NEW — replace Pandas everywhere)

### Parity harness
```python
import polars as pl

def compare_outputs(pair: str) -> pl.DataFrame:
    ref  = pl.read_csv(f"rows/{pair}_orginal_main.csv")
    pipe = pl.read_csv(f"rows/{pair}_may2025_rows.csv")

    # Filter AQlogicAC rows from pipeline (they come from System B, not A)
    pipe = pipe.filter(pl.col("RowType") != "AQlogicAC")

    merged = ref.join(pipe, on="time", how="outer", suffix="_pipe")
    matched = merged.filter(
        (pl.col("MR") == pl.col("MR_pipe")) &
        (pl.col("crossnum") == pl.col("crossnum_pipe")) &
        (pl.col("TpPdLnum") == pl.col("TpPdLnum_pipe")) &
        (pl.col("TpPdLtime") == pl.col("TpPdLtime_pipe"))
    )
    return matched
```

### Why Polars over Pandas
- 10–100x faster on large CSVs (lazy evaluation, columnar)
- Immutable DataFrames by design (no in-place mutations)
- Explicit `null` handling (no silent NaN propagation)
- Type-safe expression API

---

## 7. State Management (current vs target)

### Current (has global singletons)
```
GlobalState singleton (700 lines)
  └── 14 dataclass groups (CoreCycleState, TandemState, DataArrays, ...)
GlobalDataSingleton → AQglobal dict per task
SingletonAQtimeConfig → PostAQrange, PreAQrange
```

### Target (dependency injection)
```python
# One instance per pair / per run — no shared global state
state = CycleState()
hloc  = HlocProcessor()
sr    = SRManager()
cross = CrossDetector()
tracker_manager = TrackerManager()
emitter = RowEmitter()
tracker_proc = TrackerProcessor(tracker_manager, emitter)
status_proc = StatusProcessor()
engine = CycleEngine(hloc, cross, sr, status_proc, tracker_proc, state)

# Run
for candle in candles:
    rows = engine.run(candle)
```

Migration path: keep `GlobalState` alive for backward compat during transition; inject into each new class as `ctx`; remove singleton reference in each class once all callers migrated.

---

## 8. Domain Vocabulary (from PDF)

| Term | Meaning |
|------|---------|
| C1–C6 | Trade lifecycle cycles (detection → confirmation → execution) |
| 1stC / 2ndC | 1st / 2nd candle cross (support/resistance break) |
| F01 | 4-route architecture: Left/Right 2ndC+/2ndC− |
| F02 | Reset/Renew: `|nPdL > pPdL|` → renew TpPdL, +1 MaxCap |
| F03 | String TP: RMS enters weak zone → M.S/CB.S hit tracking |
| CapRoute | 7-phase capacity buy lifecycle |
| MR1/MR2/MR3 | Magnetic Route sub-phases within one Magnetic Cycle |
| MC1/MC2 | Magnetic Cycle 1 / 2 — each has 3 MR slots |
| MaxCap | 0/0 → 1/3 → 2/3 → 3/3; 3/3 = end magnetic cycle |
| TpPdL | Take-Profit Price-Diff-Low reference level; reset per RR |
| M.S | Marker-Support: 1stC before 2xCap hit |
| CB.S | Cap Buy Support: Cap Buy 1stC range PdL |
| PDL / PDH | Price Diff Low / High (per candle range) |
| MDL / MDH | Median Diff Low / High |
| AQ | Action Quota (pip gain/loss) |
| VA0/VA1/VA2 | Version Actions (pre-01:00 / post-01:00 / conversion) |
| GTA | General Tea Action (prioritized action queue) |
| RMS | Real Magnetic Short |
| fpFA / pFA / FrA | First Prio First Action / Prio First Action / Free Action |
| BBS Detect | Buy-Back Short Detect function (valid/invalid) |
| CBP fn | Cap Buy Price function validity |
| SP fn | Short Protection function |
| String Reset | `|nPdL > pPdL|` — allows Short continuation from F03 back to F02 |
