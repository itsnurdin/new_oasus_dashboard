# Process Flow — Per-Candle Processing

**Last updated:** 2026-04-15 (Session 12 / Phase 7)

Step-by-step per-candle processing in both main_crypto (legacy) and
refactor_crypto (clean rewrite), shown side-by-side for behavioral
comparison. This is the core reference for parity verification.

---

## 1. Startup / Initialization

### main_crypto

```
python main1.py
  │
  ├── connect WebSocket (MT5 feed)
  ├── load datastatic/{currency}_sr.json  → sr_levels
  ├── SRM = types.SRManager(sr_levels)    → global singleton
  └── start message processing loop
```

### refactor_crypto (parity harness)

```
python refactor_runner.py aeth --rows 10
  │
  ├── load_march_ohlc(pair)           → alldata list[dict]
  ├── load_march_bidask(pair)         → bidask data
  ├── combine_data_static(alldata, bidask)
  ├── _stage_macd_signal(alldata)     → alldata[i]['macd','signal']
  ├── _stage_sr_init(alldata, sr)     → SRManager instance
  ├── build xlabels (NY timezone)     → list[datetime]
  └── GlobalState().xlabels = xlabels → pre-populate for ProcessingContext
```

---

## 2. Per-Candle Processing Loop

### Step 1: Data Preparation

**main_crypto:**
```python
# main1.py process_message()
alldata.append(parse_ws_message(msg))          # raw OHLC dict
alldata = combineData(alldata, bidask_data)     # merge bidask
writeRequiredProperties(alldata)                # compute MACD/Signal
xlabel_set(alldata)                             # compute xlabels
types.initialize(all_sr, alldata)               # SRM.setlines() per candle
```

**refactor_crypto:**
```python
# refactor_runner._stage_cycle_engine()
for i in range(1, len(alldata) + 1):
    point     = alldata[i - 1]         # current candle
    lastpoint = alldata[i - 2] or alldata[0]
    if point.get("macd") is None:
        continue                        # skip warmup period (<36 candles)
```

### Step 2: Cross Detection

**main_crypto:**
```python
# modules/cycles/__init__.py process() line ~130
CROSS = cross(lastpoint, point)    # module-global state (cross.py)
if CROSS != False:
    last_cross = CROSS
if CROSS:
    tracker.addCross(CROSS, False) # advance all track counters
```

**refactor_crypto:**
```python
# refactor_runner._stage_cycle_engine()
cross_result, _pair_last_cross = cross_pure(lastpoint, point, _pair_last_cross)

# ProcessingContext pre-populated with cross_result
ctx = ProcessingContext(point, lastpoint, srm, mc_currency, len(alldata), True,
                        cross=cross_result if cross_result is not False else None)

# CycleEngine.process_cycle(ctx):
if ctx.cross is not None:
    global_state.last_cross = ctx.cross
    tracker.add_cross_to_all_tracks(ctx.cross, False)
```

### Step 3: Tandem Logic

**main_crypto** (line ~150):
```python
# tandem cycle detection — adjusts cross counters
if CROSS and tandem:
    # remove from first track, add to second
    tracker.subCross(i, CROSS, False)
    tracker.addCross(CROSS, False)
```

**refactor_crypto:**
```python
# CycleEngine._handle_tandem_logic(CROSS)
self.tandem_processor.process(CROSS, self.cycle_state, self.global_state)
```

### Step 4: Hardcode Processing (HC)

**main_crypto** (lines ~170-400):
```python
# hcao / hcac loops
for hc in hcao:                   # hardcode AO events
    if isDone(hc):
        row = HCLatest(time, cross, hc.data, point, route, hc.id, ...)
        Transferdata_tablereal.append(row)
        
for hc in hcac:                   # hardcode AC events
    if isDone(hc):
        row = HCLatest(time, cross, hc.data, point, route, hc.id, ...)
        Transferdata_tablereal.append(row)
```

**refactor_crypto (Phase 7 — stub/commented):**
```python
# hardcode_processor.process_hardcoded_rules(context, global_state)
# → Deferred to Phase 8; not yet emitting HC rows
```

### Step 5: Tracker Loop (Main Row Emission)

**main_crypto** (lines ~400-1800):
```python
for j in tracker:                          # iterate all active tracks
    if j.isDone():
        # Track completed — emit event row
        if j.cycle in HC_CYCLES:
            row = datacollect.tableinfoHC(
                time, cross, j.data, point, route, j.id,
                mr_num=MRnum, crossnum=1, ...
            )
        else:
            row = datacollect.tableinfo(
                time, cross, j.data, point, route, j.id,
                mr_num=MRnum, crossnum=cross, ...
            )
        Transferdata_tablereal.append(row)
        tracker.remove(j)
    else:
        # Track still active — update data
        if j.cycle == MISC_C4_CAP:        → capacity track update
        elif j.cycle == MISC_MAGROUTE:    → magnetic route track update
        elif j.cycle == MISC_RR_F02:      → F02 track update
        ...
```

**refactor_crypto (Phase 7 bridge):**
```python
# refactor_runner._stage_cycle_engine()

# 1. Run cycle engine (cross detection, tandem, status)
cycle_result = engine.process_cycle(ctx)

# 2. Call TrackerProcessor (Phase 7 activated)
tracker_rows = engine.tracker_processor.process_active_tracks(
    cross=cross_result,           # -0.1/-1/0.1/1
    time=xlabels[i - 1],          # current candle datetime
    data=point,                   # OHLC + bidask + macd/signal
    mr_num=current_mr_num,        # status_processor.current_mp
)

# 3. Bridge: tracker rows → use them; else cross-event fallback
if tracker_rows:
    rows_produced.extend(tracker_rows)      # tracker-driven (target)
elif cross_result is not False:
    row = {cross_event_row}                 # fallback (Phase 4-6 compat)
    rows_produced.append(row)
```

**TrackerProcessor.process_active_tracks() internals:**
```python
# tracker_processor.py
active_tracks = list(_global_tracker.tracker)   # snapshot
for track in active_tracks:
    row = RowBuilder.tableinfo(
        time=time, cross=cross,
        data_track=track.data, data=data,
        route=None, track_id=track.id,
        mr_num=mr_num, ...
    )
    if row is not None:
        emitted.append(row)
    track.addCross(cross, False)          # advance counters
    if track.isDone():
        tracks_to_remove.append(track)
```

### Step 6: Cycle Status Machine

**main_crypto** (lines ~1900-2200):
```python
# C1 → C2 → C3 → C4 → C5 → C6 → back to C1
if CROSS and not timeskip:
    if C1:
        if pdl cross conditions: → C2
    elif C2:
        if sling conditions: → C3
        elif twin conditions: → C3
    elif C3:
        if sling at C4: → C4 (formula = 'sling')
        if twin at C4:  → C4 (formula = 'twin')
    elif C4:
        if F02/F03: → C5
        if capacity/magnetic: → C5
    elif C5:
        if close conditions: → C6
    elif C6:
        reset → C1
```

**refactor_crypto:**
```python
# CycleEngine.process_cycle(ctx)
status_result = self.status_processor.process_cycle_status(
    ctx, self.cycle_state, self.global_state
)
# status_processor also updates:
#   self.current_mp    ← MR counter (for MR field in rows)
#   self.current_formula ← twin/sling formula string
```

### Step 7: AQ Logic Processing

**main_crypto** (lines ~1850-1870):
```python
aqsingle.process(i, point, currency)
# → VA counting, Xpip, zone detection, AC/AO
```

**refactor_crypto:** Deferred to Phase 7-8.

---

## 3. Row Building: Side-by-Side

### main_crypto tableinfo() — source of truth

```python
# datacollect.py lines 418-533
def tableinfo(time, cross, dataTrack, data, route, id, MRnum=None,
              MS_CBS_TP_PdL=None, EntryType=None, formula=None,
              crossnum=None, action=None, TpPdLnum=None):

    if cross not in fC and cross not in sC:
        return None   # guard: only fC/sC crosses emit rows

    cross_str = {-0.1:'+1stC', -1:'-1stC', 0.1:'-2ndC', 1:'+2ndC'}[cross]
    MR = "END" if MRnum is not None and MRnum+1==4 else (MRnum+1 if MRnum else None)
    MC_id = id.split('-', 1)[0] if id is not None else None
    bid, ask = extract_bidask(data)

    row = {
        'time': time.strftime('%Y-%m-%d %H:%M:%S'),
        'crossnum': crossnum,
        'MR': MR,
        'MC_id': MC_id,
        'EntryType': EntryType,
        'ExitType': None,
        'AQnum': None,
        'AQGTAtype': None,
        'formula': formula,
        'action': action,
        'MS/CBS/TP-PdL': MS_CBS_TP_PdL,
        'cross': cross_str,
        'open': data['o'],
        'close': data['c'],
        'bid': bid,
        'ask': ask,
        'macd': data['macd'],
        'signal': data['signal'],
        'route': routecheck(dataTrack, TpPdLnum),  # almost always None
        # Branch-dependent fields:
        'mdl': data['mdl'] if cross in fC else None,
        'pdl': data['pdl'] if cross in fC else None,
        'mdh': data['mdh'] if cross in sC else None,
        'pdh': data['pdh'] if cross in sC else None,
        ...
    }
    return row
```

### refactor_crypto RowBuilder.tableinfo() — exact port

```python
# row_builder.py (Phase 7)
@classmethod
def tableinfo(cls, time, cross, data_track, data, route, track_id,
              mr_num=None, ms_cbs_tp_pdl=None, entry_type=None,
              formula=None, crossnum=None, action=None, tppdlnum=None) -> dict | None:

    if cross not in _FC and cross not in _SC:
        return None   # identical guard

    # All local variables for debuggability
    time_str   = time.strftime("%Y-%m-%d %H:%M:%S")
    cross_str  = cls._cross_str(cross)               # identical mapping
    mr_val     = cls._mr_field(mr_num)               # identical sentinel
    mc_id_str  = cls._mc_id(track_id)               # split('-',1)[0]
    bid_val, ask_val = cls._bid_ask(data)
    route_str  = cls._routecheck(data_track, tppdlnum)

    row = { ... all same keys ... }

    if cross in _FC:
        row["mdl"] = data.get("mdl"); row["mdh"] = None   # fC branch
    else:
        row["mdh"] = data.get("mdh"); row["mdl"] = None   # sC branch

    return row
```

**Behavioral parity:** 100% (verified by TestRowBuilder tests — 35/35 pass)

---

## 4. MR Field Lifecycle

```
CycleEngine.process_cycle(ctx)
    → StatusProcessor.process_cycle_status(...)
        → _detect_magnetic_route(...)      ← increments current_mp
        → self.current_mp += 1             ← 0,1,2,3 then reset

refactor_runner._stage_cycle_engine()
    current_mr_num = engine.status_processor.current_mp   # raw int

RowBuilder._mr_field(mr_num):
    if mr_num is None:   return None
    next_val = mr_num + 1
    return "END" if next_val == 4 else next_val
    # Result: 1, 2, 3, "END", None
```

---

## 5. Timing: When Rows Are Emitted

### main_crypto (target behavior)
Rows appended to `Transferdata_tablereal` only when:
1. A tracker track fires (track.isDone() = True at a cross event), OR
2. A hardcode event fires (HC AO/AC loop)

**Never** on every candle — only on specific tracker/HC events.

### refactor_crypto Phase 7 bridge
- If `tracker_rows` non-empty → use tracker rows (matches target)
- If `tracker_rows` empty (current state — tracker not yet populated) → cross-event fallback

This means current Phase 7 emits 1 fallback row per cross event, not the tracker-driven rows of main_crypto. Full parity requires Phase 8 (hardcode + capacity/mag track population).

---

## 6. Cross Family Constants

```python
# main_crypto __init__.py lines 29-30
fC = (-.1, -1)   # first-cross family
sC = (.1, 1)     # second-cross family

# refactor_crypto row_builder.py
_FC = (-0.1, -1)
_SC = (0.1, 1)
```

Both are identical. The cross encoding convention:
- `-.1` = MACD crossed Signal going UP (positive direction, abbreviated "1stC")
- `-1` = stronger version of same
- `.1` = MACD crossed Signal going DOWN (negative direction, abbreviated "2ndC")
- `1` = stronger version of same

---

*See also:*
- [DATA-FLOW.md](DATA-FLOW.md) — system-level data flow
- [COMPONENT-MAP.md](COMPONENT-MAP.md) — component ownership
- [REFACTORING-DELTA.md](REFACTORING-DELTA.md) — phase-by-phase changes
