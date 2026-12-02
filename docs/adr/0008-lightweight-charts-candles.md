# ADR 0008: Candle chart with lightweight-charts over `candles_m1`

- Status: Accepted (user, decisions D23 and D24, 2026-12-01)
- Date: 2026-12-01
- Spec: [PROMPT-MAXCAP-AND-CANDLE-CHART.md](../prompt/PROMPT-MAXCAP-AND-CANDLE-CHART.md)

## Context

The Chart page drew a hand-written canvas (zoom, pan, ticks, candles, MA / EMA, drawing tools) but had no price series:
API v1 serves no OHLC, and the VM `*_result` tables hold sparse open / close events, not candles. The page showed a
"no price feed" notice and the SST / PIPE marker timeline only. The System A archive holds 1-minute OHLC per chart for
Sept 2026.

## Decision

- **Source (D23).** New table `candles_m1` in DB `forex`, loaded from the System A 1-minute archive by a guarded
  migration flow (`new_main_dashboard/backend/migrations/`, user-run). The Go API reads it with `SELECT` and serves
  `GET /api/v2/pairs/{chart}/candles?from&to&tf` (`tf` 1 / 5 / 15 / 60 / 240, buckets aligned to 17:00 ET, gaps never
  filled, 503 "price feed not loaded" when the table is missing).
- **Renderer (D24).** `lightweight-charts` (TradingView, Apache-2.0), pinned exactly at `5.3.0` (checked on npm
  2026-12-01: published 2026-11-10, one dependency `fancy-canvas@2.1.0`). The TradingView attribution logo stays on
  (`layout.attributionLogo: true`), which meets the library's linking requirement.
- **Integration.** A client-only component (`next/dynamic`, `ssr: false`) creates one chart (`autoSize`, the library's
  own ResizeObserver) and removes it on unmount. Candles use `addSeries(CandlestickSeries)`, volume a
  `HistogramSeries` on its own price scale, SST / PIPE records `createSeriesMarkers` (pair colour = identity only, D21).
- **Time basis.** The served ET clock (D19) is plotted as "fake-UTC" seconds: the clock digits read as a UTC instant,
  through one helper (`lib/chart-view/time-axis.ts` `toChartTime`). The library formats UTC, so the axis and the
  crosshair show the ET clock as stored, with no browser-zone or DST shift.
- **Colours.** Read from the design tokens at runtime and converted to `rgb()` through a 1x1 canvas (the library does
  not parse oklch); re-applied when the root class or the OS colour scheme changes. No colour literal in chart code.
- **Fallback.** The marker table stays as the accessible fallback: every record as a row, with chart, trading day and
  ET date + time.
- The custom canvas code (`components/chart-canvas/`, `lib/chart-view` candles / scales / viewport and the canvas
  parts of markers / time-axis) is removed in the same change. The unused `recharts` dependency is removed (no
  import found).

## Consequences

- Removed features: MA 20 / EMA 50 toggles and the trend / horizontal line tools of the old canvas (they had no price
  series to work on). They can come back as lightweight-charts series or primitives if the user asks.
- Records of one bar and kind merge into one marker that shows the count. A record inside a gap (no candle in its
  bucket) is drawn on the nearest earlier bar by the library; the marker table holds its exact time.
- Production CSP (nonce, `strict-dynamic`, no `unsafe-eval`) is compatible: the library uses no `eval` or
  `new Function`; it injects one `<style>` for the logo, which `style-src 'unsafe-inline'` allows (checked on a local
  production build, no console error).
- The BFF maps a browser path `/api/v2/...` to the sibling `/api/v2` root of `FRONTEND_OASUS_API_URL` (which points
  at `/api/v1`).
- The chart is empty (state "Price feed not loaded · chart · trading day") until the Go API serves the route and the
  candle load ran on the VM.

## Amendment 2026-12-02 (D28, detection workbench)

- The candle series carries no series marker any more. The records sit in two empty panes added with
  `chart.addPane(true)` (relative heights by `setStretchFactor`, 400 / 82 / 52), drawn as a DOM overlay at
  `timeScale().timeToCoordinate(bar)`; the overlay re-measures on visible-range change, size change and a
  ResizeObserver. The chart container is its own stacking context (`z-0`), so the overlay (`z-10`) paints above the
  library canvases. Crosshair, wheel zoom, drag pan and click keep working on the lanes (the overlay takes no
  pointer events).
- A record or an in-span TpPdL origin inside a gap gets a whitespace slot, so its lane mark and its pin line keep its
  own bar instead of the nearest earlier one (this supersedes the "nearest earlier bar" consequence above).

## Amendment 2026-12-02 (D29, spread and credit)

- The in-canvas TradingView logo is off (`layout.attributionLogo: false`). The library's attribution requirement is met by a
  text link "Charts by TradingView Lightweight Charts" (URL in `web/src/config/credits.ts`), since D30 on its own line under the chart so it stays visible while the legend panel is hidden. This
  supersedes "the attribution logo stays on" above.
- Each candle carries `spread` (integer points or null): the MT5 spread of the bucket's last stored minute, from the new
  column `candles_m1.spread` (migration 085). The repository asks per request whether the column exists, like the table
  probe, so the API answers before and after the migration without a restart.
