---
name: feedback-always-chart-and-day-context
description: "When reporting any OASUS label/row/finding, always name the chart (PETH/PBTC/FXETH/FXBTC/AETH/ABTC) and the trading day (e.g. 4-5 Sep) plus the clock date/time"
metadata:
  type: feedback
  origin: Claude auto-memory of the first laptop (moved into the hub 2026-11-12 so every PC loads it)
---

Every mention of a label, row, diff or finding must carry its chart and day context: chart name, trading day (17:00->17:00 block, e.g. "4-5 Sep"), and the calendar date + time of the row (e.g. "FXBTC, day 4-5 Sep, 5 Sep 11:06").

**Why:** user (2026-11-01) asked "jelaskan FrA2 AO dari chart apa, mulai sekarang selalu berikan context, chart apa dan day apa!" after a report said "FrA2 AO 11:10" without making the chart/day obvious.

**How to apply:** in tables add Chart + Day columns; in prose never write a bare label/time ("FrA2 AO 11:10") — write "FXBTC 4-5 Sep (5 Sep 11:10) FrA2-nMR AO". Applies to Single Story, Set Story (SST) and server checks. Related: `.claude/rules/sst-set-story.md`, [[feedback-single-story-local-vs-sheet-only]].
