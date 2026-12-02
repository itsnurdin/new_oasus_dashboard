# Product

## Users

| User | Goal | Typical session |
|---|---|---|
| **Operator / analyst** (the OASUS owner, single user today) | Validate the Set Story of a trading day against the gsheet and Lucid; check that a loaded day on the VM matches System C | Opens Crypto Set Story, picks "8-9 Sep", walks the six charts minute by minute, notes every difference with chart + day + time |
| **Engine developer** (sessions working on Systems A, B, C) | Compare live / pipeline rows with engine output | Opens Pipeline Data for one chart and a date range, sorts and searches columns |
| **Viewer** (read-only, future) | Follow the live charts | Crypto Test / Single Story with 30 s refresh |

There is no multi-user or role model. Auth is a single-operator gate at most (decision D6).

## Pages

| Route | Replaces | Purpose | Key behaviour |
|---|---|---|---|
| `/set-story` (default) | Crypto Set Story (`CryptoSetStoryType2.jsx`) | Every `sst` record of one trading day, per chart | URL `?day=2026-09-08&zone=Zone%201&chart=all`. Six chart groups in fixed order; empty chart = "No data for 7-8 Sep". One row per minute, one sub-row per record (no merge). Columns, left to right: Detection zone, Time (ET), [Chart in the merged table], Story action, AQ #, Glossary, Status, Max CAP (type, pips, AQ type and action are not shown; the CSV export keeps all 13 fields plus `max_cap`, `max_cap_cum`). Max CAP shows V (`max_cap`, mono) and `Σ x / 25p` (`/ 17.5p` on an InV row) from system C, a dash on every row without the token (D25, D26). In the by-chart tables the header carries the chart colour code. Tokens verbatim. Status badges per token. Search, status-class and chart filters, expand all, CSV export of the visible day |
| `/set-story/winners` | Forex Set Story (winners) | Legacy Type 1 view | Behind a flag until D8 defines "winner" on current tokens, or retired |
| `/crypto-test` | Crypto Test | 12-column live grid per chart | `?tz=newyork&chart=pbtc`. Correct PreZone/PostZone rule. 30 s refetch on this route only. Explicit display timezone |
| `/single-story/[chart]` | Single Story (inline in `App.jsx`) | History of one chart | Hero = latest row (MR & MC id, cross & route, latest signal, clock). `limit` 10/20/50/100 honoured. Start/end date filter Sections: Trading day result (verdict card), Single Story recap (the day's Set Story table, on a darker surface than the detail table in light and dark mode) and Single Story encounter list (one card per Magnetic Cycle, titled MC-1, MC-2 ... in order of appearance; the unique id stays in the MC_id column; the card's date span is bold). Encounter-list columns: Tag (`Prezone`, `Postzone`, `not in Prezone yet`, `carry · not in Prezone yet`), then Time, CrossNum, MR, MC_id, EntryType, ExitType, AQnum, TpPdLtime, TpPdLnum, StoryChar (the stored AQGTAtype), Action, Route (the all-charts table adds Chart and keeps TpPdLtime last). The column header stays frozen while scrolling. |
| `/tsp-log` (`/pipeline` redirects here) | Pipeline Data | System B CSV rows | `?chart=peth&start=2026-09-07&end=2026-09-08` (shared page-head range; the upstream gets the calendar dates start-1..end). Tabs with counts, dynamic columns, sticky header, typed sort, search, virtualized rows, per-chart scroll memory, notice at the 5000 cap, CSV export Columns: Tag (`Prezone`, `Postzone`, `not in Prezone yet`, `carry · not in Prezone yet`), then Time, CrossNum, MR, MC_id, EntryType, ExitType, AQnum, AQGTAtype, Action, Route, TpPdLnum, TpPdLtime (the all-charts table adds Chart). The column header stays frozen while scrolling. |
| `/chart` | (new; replaces the "no price feed" canvas) | Detection workbench of one chart over the shared trading-day range (D28): clean candles, a Cycle lane and an SST / PIPE lane under them, a hover card, a docked inspector of the pinned bar and the marker table | `?chart=peth&start=2026-09-07&end=2026-09-08&tf=60&cycle=MR1&layer=pipe&q=MCEND` (`tf` 1, 5, 15 (default), 60, 240 minutes; `cycle` = Cycle lane family; `layer` + `q` = marker table tab and search). lightweight-charts 5.3.0 (D24, ADR 0008) over `GET /api/v2/pairs/{chart}/candles` (D23); axis and crosshair on the ET clock as stored, trading day from 17:00 ET; live OHLCV + spread readout (MT5 points of the bar's last minute, "no spread (Polygon)" for peth / pbtc, D29), layer pills with counts, volume toggle, a Legend toggle (legend panel hidden by default, hides like the TelemetryDesk, D30); lanes in the pair colour (count when a bar holds several, grey = not in Prezone yet); click a bar (or a table row, Prev / Next, `[` `]`) to pin it in the inspector, which lists every record with every field verbatim, copies MC and pins the TpPdL origin bar. States name chart + trading day: "Price feed not loaded · peth · 7-8 Sep" (503), "No candles for aeth · 4-5 Oct" (with the chart's stored span), problem + retry. The marker table below lists every record with chart, trading day and ET date + time (accessible fallback). Chart tabs and the TelemetryDesk select the chart |
| `/status` (optional) | `/health` (HTML today) | Upstream health | `/api/health` (web) and upstream `/ready` |

The trading-day range `?start&end` is shared: the top-bar links to Set Story, Single Story, TSP Log and Chart (and the TelemetryDesk "Chart" link) carry the range of the current URL, so a range set on one page (e.g. 24-25 Sep on Single Story) applies on the next page, both ways.

Dropped: Trading Diagrams stub, dead WebSocket feeds, the unused "Log Out" button (unless D6 adds auth).

## Journeys

1. **Validate a loaded day.** Set Story -> trading-day picker "8-9 Sep · 2026-09-09 · 55 rows" -> scan the six charts
   -> filter status class `#dePrio` -> copy a row reference (`fxeth · 8-9 Sep · 2026-09-09 02:55 UTC`) into the notes.
2. **Confirm nothing is hidden.** For any day, the rows rendered per chart equal the API `count`; the e2e suite proves
   it for every Sept 2026 day (sum = `snapshot.sstSeptTotal` in `contracts/fixtures/v1/INDEX.json`).
3. **Check a pipeline range.** Pipeline -> chart tab `pbtc` -> range 1-30 Sep -> sort `AQnum` numerically -> export CSV.

## Principles

- **Nothing hide.** Every record is visible; an unparseable token is shown raw with a marker.
- **Context on every row.** Chart, trading-day label and UTC date + time.
- **Verbatim tokens.** No case changes, no rewriting.
- **Dense and calm.** Tables first, one accent colour for selection and focus, never for profit or loss.
- **Fast enough to scan a month.** Virtualize large tables; keep previous data while refetching.
- **Honest states.** Loading skeletons, empty states that name the day, errors with the problem title and a retry.
