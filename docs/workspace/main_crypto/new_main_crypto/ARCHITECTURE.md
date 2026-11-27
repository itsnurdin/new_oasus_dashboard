# new_main_crypto — Target Architecture (System A, clean)

> Derived from the deep analysis of `reference_main_crypto2` (workflow `wf_4f573c19-305`, 6 agents, 657k tok).
> Dependency rule (inward-only): `domain/` depends on nothing; `application/` depends on `domain/` + `ports/`;
> `infrastructure/` implements `ports/` and depends on `domain/` for types only.
> **The `CycleEngine` NEVER imports psycopg2, MT5, polygon, or `os.getenv`** — all I/O is behind a port injected by the runner.

## Why clean-arch (vs the monolith)
The reference is one 4667-line `process()` over ~40 module-level globals, with I/O (DB, MT5, Polygon)
hard-wired inside the engine — forcing the static run to monkeypatch `Getdata` + stub `DatabaseHandler` +
reset globals between pairs. The refactor makes **static runs first-class** (a `DataProvider` port) and kills
cross-pair contamination via one `EngineState.fresh()` per pair.

## Target layout

```
new_main_crypto/
├── pyproject.toml            # python>=3.10; deps numpy,pytz (+ extras: psycopg2/MetaTrader5/polygon)
├── CONTRIBUTING.md           # ⚠ commit & push are MANUAL by the user only (no auto-commit/push/CI)
├── README.md                 # what System A is, parity target, how to run static + gate
│
├── new_main_crypto/
│   ├── domain/               # PURE, no I/O, no module globals. One EngineState per (pair,platform).
│   │   ├── constants.py          # ← types.py:125–539: TrackEnum + ~60 consts, actions, cycle/pattern/SR sentinels, fC/sC, tandem codes
│   │   ├── track.py              # ← types.py: Track, Tracker(MutableSequence) + helpers. NEVER substitute a plain list.
│   │   ├── candle.py             # Candle dataclass {v,vw,o,c,h,l,t,n,i,macd,signal,bid,ask} + raw-MT5→dict
│   │   ├── indicators.py         # ← base_indicator.py: EMAState + sma/ema/macd/signal; annotate_candles() (≡writeRequiredProperties)
│   │   ├── cross_detector.py     # ← cross.py: CrossState + detect_cross()->float|False (4-state FSM)
│   │   ├── sr_manager.py         # ← types.py:26–118 SRManager (setlines/breach/getPercentage); per-pair, no singleton
│   │   ├── order_book.py         # ← dummy.py: OrderBook(orders,history,idn,tracker=Tracker()); open()/close() (MCMR f-string); close() keeps full kwargs for future System-B
│   │   ├── global_core.py        # ← global_manager.py: GlobalCore + MagObjectStore. Two distinct MagRouteGlobal dicts kept separate.
│   │   ├── tracker_id.py         # ISOLATES uuid4 — mint_track_id(ts); injectable factory for deterministic tests
│   │   ├── engine_state.py       # THE state object: composes all of the above + ~40 cycle vars; classmethod fresh()
│   │   ├── routes/
│   │   │   ├── variables.py      # ← misc/variables.py (FO2/MAGROUTE/FO3 builders)
│   │   │   ├── c3_buy.py         # ← misc/C3Buy.py
│   │   │   ├── c4_buy.py         # ← misc/C4Buy.py EXCEPT AQfn_eth/btc (AQ-only)
│   │   │   ├── sling.py          # ← sling/__init__.py qualify()/qualifyC6()
│   │   │   ├── cap_route.py      # ← __init__.py:1686–1828 InitCap/DoubleTrack/PrepCap
│   │   │   ├── mag_route.py      # ← __init__.py:1080–1673 Magroute() + 866–1067 helpers
│   │   │   ├── f02_f03.py        # ← __init__.py:268–864 (F02RRTrack/EntryInF03/F03HITTrack/F03STPTrack/F03)
│   │   │   └── mrce.py           # ← __init__.py:1928–1962 MRCEnd (DUAL-USE, keep) + 1674–1692
│   │   ├── cycle_state_machine.py# ← process() §F 4307–4665 (status 0→12; C1..C6; tandem; cap/mag init)
│   │   ├── tracker_loop.py       # ← process() §A+B+C 1965–3443 minus AQ pass (EXCLUDES 3468–4106)
│   │   ├── table_emission.py     # ← DataDetailTable 'tracker' 1830–1899 + C4Buy.py:5–253 (tableinfo/tableTransferCombine/closeAction). EXCLUDES 'AQlogic' 1900–1926
│   │   ├── transferdata_feed.py  # ← process() §E 4163–4304 (legacy Transferdata fill; optional)
│   │   ├── news_calendar.py      # no-op NewsCalendar.is_skip()->False + hardcoded Christmas-2023 timeskip window as DATA
│   │   └── cycle_engine.py       # CycleEngine.step(...): tracker_loop → cycle_state_machine. AQ pass ABSENT (not `pass`).
│   │
│   ├── aq/                   # P12 A+B assembler (D-012) — inline AQ pass ported for full-output parity
│   │   ├── aq_pass.py            # Faithful port of __init__.py:3468–4106 orders_copy AQ pass loop
│   │   ├── aqfn.py               # AQfn_eth / AQfn_btc helpers (C4Buy.py:423–461)
│   │   └── emission.py           # AQlogic row emission (DataDetailTable 'AQlogic' branch 1900–1926)
│   │   # NOTE: toggle aq=True in CycleEngine.step() activates this path. CORE-9 gate (G4) remains the
│   │   # authoritative System-A-only behavioral gate; this subpackage is output-assembly only (D-012).
│   │
│   ├── ports/                # Protocols (interfaces), zero impl
│   │   ├── ohlc_provider.py      # get_candles(symbol,platform,bundle,rawdata)->list[Candle]
│   │   ├── tick_provider.py      # get_tick(...)->Tick|None
│   │   ├── sr_config_provider.py # get_sr_lines(pair,platform)->list[float]
│   │   ├── row_sink.py           # write(table_key,rows,tz_offset,initial)
│   │   └── message_bus.py        # live dispatch
│   │
│   ├── application/
│   │   ├── pipeline.py           # processDataRaw equiv: poly reverse → setlines → annotate → xlabel_set
│   │   ├── xlabel_computer.py    # ← main1.xlabel_set (t_ms→America/New_York; poly vs non-poly; DST)
│   │   ├── engine_runner.py      # REPLACES process_message+runMain — first-class live AND static
│   │   └── dispatcher.py         # REPLACES main3/main4 multiproc/WebSocket; one runner per (pair,platform); NO auto-push
│   │
│   └── infrastructure/       # the ONLY place with external deps
│       ├── data_sources/{static_npy_ohlc,polygon_ohlc,mt5_ohlc,noop_tick,mt5_tick}.py
│       ├── config/{env_sr_config,static_sr_config}.py
│       └── sinks/{csv_row_sink,postgres_row_sink}.py
│
├── harness/
│   ├── gen_ref_dashboard_csv.py  # REFERENCE side (drives reference_main_crypto2; built P0; output frozen)
│   ├── gen_new_dashboard_csv.py  # CANDIDATE side (real EngineRunner path; built P9)
│   ├── score_parity.py           # output diff/scorer (built P0) — row_exact/per-col/MC_id-suffix, mc_id excluded
│   └── trace_flow.py             # per-candle FLOW tracer (built P0) — minute-by-minute route-logic equivalence (PLAN §3.5)
│
└── tests/{unit,integration,parity}/
```

## Key interfaces (make static-run first-class)
- **OHLCProvider** — `StaticNpyOHLCProvider(npy,platform)` applies the live feed contract (amarkets −3h, fx +0,
  poly fed DESCENDING so `[::-1]` restores ascending). Replaces the `Getdata.getDataHloc` monkeypatch.
- **TickProvider** — `NoopTickProvider` for static (bid/ask never affects the cycle machine or the 5 parity cols).
- **SRConfigProvider** — `EnvSRConfigProvider` reads the 6 `allsr_*` env vars; `StaticSRConfigProvider(dict)` for tests.
- **RowSink** — `CsvRowSink` writes the parity columns; `PostgresRowSink` mirrors `main2.batch_insert`.
- **EngineState** — `fresh()` per (pair,platform); owns ALL former globals → kills contamination, no module reload.
- **CycleEngine.step(point,lastpoint,sr,length,awal,currency,state)** — per-candle entry (was `process()`); AQ pass structurally absent; real output is `state.Transferdata_tablereal`.
- **EngineRunner.run(ohlc,tick,sr,sink,pair,platform)** — single path for BOTH live (Polygon/MT5+Postgres) and static (Npy/Noop/Env+CSV). No monkeypatch, no per-test module reset.
- **tracker_id.mint_track_id(ts)** — the SINGLE uuid4 boundary; injectable for deterministic tests.

## Output contract (parity sink)
`Transferdata_tablereal` row dict, dashboard columns:
`time, crossnum, MR, TpPdLnum, TpPdLtime, MC_id, action, route, EntryType, ExitType, AQnum, AQGTAtype, DomainName, cross, open, close, formula`.
Upsert rule (preserve EXACTLY): replace the last row when its `MC_id is None`, else append. Wrong
replace-vs-append → duplicate/missing rows → breaks row alignment in scoring.

## Determinism
Fully deterministic on static data EXCEPT `uuid4()` (the `mc_id` prefix). `datetime.now()` appears only in
live/DB paths (replaced by ports). The Christmas-2023 timeskip window never fires for June 2026 but is
preserved as data. `news.initialize()` must NEVER be called (would HTTP dailyfx.com).
