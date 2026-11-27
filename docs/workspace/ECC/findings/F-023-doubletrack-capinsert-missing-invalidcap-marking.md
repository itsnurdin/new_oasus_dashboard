# F-023 — DoubleTrack capinsert omits the `invalidCap` marking → stale cap promotes to spurious key-3 track

**Status:** ✅ FIXED + VALIDATED (Session 118). Faithful one-line port of monolith `:3409`; net-positive, zero regression.
**Date:** 2026-06-17 (Session 118)
**Affects:** fxeth (+3.2) 5-col; the R-A cap-population family (which surviving cap runs the chain).
**Severity:** HIGH win — second isolatable R-A fix (after F-022); corrects a premature S118 "refutation".

## The bug (dual-run proven)

The monolith's DoubleTrack capinsert (`__init__.py:3404-3410`) marks older `MISC_C4_CAP` caps
`invalidCap=True` via `trackActive_delOldDoubleCap(newid)` (`:3409`; the fn at `:1028` only **marks**
— `:1051 invalidCap=True` — the delete lines `:1046-48` are commented out; removal happens next
PrepCap pass at `:2568`). The pipe ports this marker as `_magroute_prepare_cap_route_start`
(`_magroute_builders.py:690`) and **calls it at the status_processor cap-start** (`status_processor.py:900`)
— but the **DoubleTrack capinsert path** (`_magroute_main.py:1193-1228`, where the monolith calls `:3409`)
**omitted it**. So a prior 'double' cap survived instead of being invalidated/removed.

### Dual-run (fxeth, `trace_capcount_fxeth.py` pipe vs ref CSV)

The pipe's `MISC_C4_CAP` population over fxeth 2025-05-01 21:00–23:05:

| candle | pipe CAP | pipe MAGROUTE_MAIN |
|--------|---------|--------------------|
| 21:09–21:20 | 1 [0121-0900] | — |
| **21:21–21:35** | **2 [0121-2100, 0121-0900]** | — |
| 21:36–22:07 | 1 [0121-3600] | — |
| 22:52 | 0 | **1 [0121-3600 / key=7]** (correct) |
| **23:03** | 1 | **2 [0121-3600/key=7, 0121-0900/key=3]** (spurious key-3) |

When `0121-2100` was created at 21:21 (DoubleTrack capinsert), the pipe did **not** mark the older
`0121-0900` invalid → it survived the CAP=2 window and later (23:03) promoted to a **spurious key-3
MAGROUTE_MAIN** coexisting with the correct **key-7** track. The **ref CSV has NO key-3 track** at
22:52+ (only key-7, track d9648dda) — confirming the monolith invalidates/removes `0121-0900`.

**This corrects S118's earlier "invalidCap-deletion REFUTED" note:** that refutation looked only at the
cap *count* ("no 7-way accumulation") and missed that the brief CAP=2 window (one un-invalidated cap)
is exactly what later produces the spurious key-3 track. Tracing the surviving cap forward to its 23:03
promotion is what revealed the real mechanism.

## The fix (faithful, R5)

`_magroute_main.py:1217` — at the DoubleTrack capinsert, before creating the new 'double' cap, call
`self._magroute_prepare_cap_route_start(_new_cap_id)` (== monolith `:3409`
`trackActive_delOldDoubleCap(newid)`; same helper the pipe already uses at `status_processor.py:900`).
Marks older `MISC_C4_CAP` caps `invalidCap=True` → removed next PrepCap pass (`_core.py:246`).

## Validation

- **TDD:** `main_crypto/tests/test_f023_doubletrack_capinsert_invalidcap.py` — older 'double' cap is
  marked `invalidCap=True` when the DoubleTrack capinsert fires. RED without the fix (revert-probe
  confirmed: 1 failed), GREEN with it.
- **Parity (all 6 regen, `compare_5col_coldstart all --limit 300`):** **fxeth 83.3→86.5** (+3.2),
  peth 100% held, abtc 97.0 / fxbtc 97.3 / pbtc 86.7 / aeth 80.9 (held). Global **MR 106→99** (−7),
  **TpPdLnum 60→57** (−3); triple-aligned 1612→1618.
- **Suite:** 418 passed / 2 failed (the 2 pre-existing global-tracker isolation fails, unchanged) +
  the new F-023 test = **419/2**. Zero new failures, zero regression.

## Session 118 R-A tally

Two faithful R-A fixes landed: **F-022** (fxbtc nn1stC-range Lowest typo → fxbtc +6.0, abtc +1.0) and
**F-023** (DoubleTrack capinsert invalidCap → fxeth +3.2). Combined: **global MR 125→99** (−26),
peth 100% held throughout, zero regression. Both overturn the "R-A is Phase-4, no single edit" verdict
for their roots — bisecting the cheapest track / tracing the surviving cap forward finds isolatable
"identical-inputs / divergent-transition" bugs the population-reconstruction framing dismisses.

## Remaining (still multi-session / gated)

- **aeth** earliest (key-3 @ 05-03 09:16 MISSING) — downstream of the +1stC@08:34 close depth; its own
  creation-timing root (held at 80.9). **pbtc** 86.7 — F-020-gated companion + R-A MP block.
- **F-020** (~41%) — gated on the AQ-position close pass (`MRCEnd_data`); architecture decision.

Tools (read-only, kept): `trace_capcount_fxeth.py` (pipe cap/magroute population),
`trace_capcount_mono_fxeth.py` (monolith — slow, full-month), `inspect_fxeth.py` (CSV bisect, /tmp).
