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
| `/set-story` (default) | Crypto Set Story (`CryptoSetStoryType2.jsx`) | Every `sst` record of one trading day, per chart | URL `?day=2026-09-08&zone=Zone%201&chart=all`. Six chart groups in fixed order; empty chart = "No data for 7-8 Sep". One row per minute, one sub-row per record (no merge). All 13 fields. Tokens verbatim. Status badges per token. Search, status-class and chart filters, expand all, CSV export of the visible day |
| `/set-story/winners` | Forex Set Story (winners) | Legacy Type 1 view | Behind a flag until D8 defines "winner" on current tokens, or retired |
| `/crypto-test` | Crypto Test | 12-column live grid per chart | `?tz=newyork&chart=pbtc`. Correct PreZone/PostZone rule. 30 s refetch on this route only. Explicit display timezone |
| `/single-story/[chart]` | Single Story (inline in `App.jsx`) | History of one chart | Hero = latest row (MR & MC id, cross & route, latest signal, clock). `limit` 10/20/50/100 honoured. Start/end date filter Columns: Tag (`Prezone`, `Postzone`, `not in Prezone yet`, `carry · not in Prezone yet`), then Time, CrossNum, MR, MC_id, EntryType, ExitType, AQnum, TpPdLtime, AQGTAtype, Action, Route, TpPdLnum (the all-charts table adds Chart and keeps TpPdLtime last). The column header stays frozen while scrolling. |
| `/tsp-log` (`/pipeline` redirects here) | Pipeline Data | System B CSV rows | `?chart=peth&start=2026-09-07&end=2026-09-08` (shared page-head range; the upstream gets the calendar dates start-1..end). Tabs with counts, dynamic columns, sticky header, typed sort, search, virtualized rows, per-chart scroll memory, notice at the 5000 cap, CSV export Columns: Tag (`Prezone`, `Postzone`, `not in Prezone yet`, `carry · not in Prezone yet`), then Time, CrossNum, MR, MC_id, EntryType, ExitType, AQnum, AQGTAtype, Action, Route, TpPdLnum, TpPdLtime (the all-charts table adds Chart). The column header stays frozen while scrolling. |
| `/status` (optional) | `/health` (HTML today) | Upstream health | `/api/health` (web) and upstream `/ready` |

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
