# F-016 — pipe lacks the monolith's `DataDetailTable`/`tableTransferCombine` row-combine (close⊕route)

**Status:** ✅ IMPLEMENTED + ENABLED (Session 116, after F-017 unblocked it). Validated net-positive,
suite-green. `_apply_close_route_combine` in `_core.py`, flag `_DATADETAIL_CLOSE_ROUTE_COMBINE_ENABLED=True`.

## ENABLE OUTCOME (after F-017) — net-positive, suite-green

Build attempt 2 was gated OFF because it regressed fxeth (its spurious 16:55 close, downstream of
fxeth's unfixed 07:12). **F-017 fixed fxeth 07:12**, removing that spurious close. Re-tested:
- **abtc 95.7→96.0** (02:09 combines: `n1stC MR=MCEND right route`), **fxeth held 82.4 (no regression)**,
  aeth/pbtc/fxbtc/peth unchanged, **global MR 128→127**.
- Full suite **416 pass / 2 pre-existing fail** with both F-016 + F-017 ON — no new regression.
⇒ Flag flipped to **ENABLED**. The combine is faithful (DataDetailTable Case 1.1) and now net-positive.
**Affects:** abtc @ 05-01 02:09, aeth @ 05-01 14:16 (and the MR/MCEND-attribution family broadly).
**Severity:** HIGH — the dominant remaining MR/MCEND/TpPdL divergence family is this one mechanism.

## The mechanism (monolith)

The monolith does NOT emit final rows directly from the route handlers. Per candle it collects:
- `datalastest` (LatestData) — route-handler emissions (Magroute / F03*/F02 `tableinfo` rows), and
- `datahistory` — CLOSING-track events (MISC_MAG_TP closes / MCEND), each carrying `MCMR` = `"<MR>*<MC>"`.

Then `DataDetailTable(Flag='tracker')` (`__init__.py:1828-1935`) ASSEMBLES `Transferdata_tablereal`
via `tableTransferCombine(...)` (`datacollect.py:645`). Key combine rule (`dataTransferDetail`,
`datacollect.py:578`):
- **MR / MC_id ← `history` (the close) when a close exists this candle**, else ← `LatestData`.
  `history['MCMR'].split('*')[0]+1`: 7→`MCEND`, 6→`MR2END`, 5→`MR1END`, else numeric.
- **crossnum / action / route / TpPdLnum / TpPdLtime ← `LatestData` (the route row).**
- The assembly OVERWRITES `Transferdata_tablereal[-1]` when its `MC_id is None` (merge), else appends.

So when a track CLOSE (MCEND/MRxEND) coincides at one candle with a route emission, the monolith emits
ONE row: the route row's crossnum/action/TpPdL with the CLOSE's MR/MC_id.

## Ground truth (dual-run, monolith trace `trace_abtc_0209.py`)

**abtc 02:09:** two reference tracks fire at 02:09 — HIT track `abc63041` (`F03HITTrack` tFc=1 tSc=1
CROSS=-0.1 → `ResetValid,RR,TPFS`, MP 2→**3**, del=True → MCEND close) AND MAGROUTE `b89c40fa`
(`Magroute` n1stC CROSS=-0.1 → `right route`, MP=0). Golden CSV = ONE row: `n1stC MCEND … right route`
(MAGROUTE crossnum/action + HIT-close MCEND MR). The **pipe emits TWO rows**: `MISC_HITFN_F03 +1stC
MCEND ResetValid,RR,TPFS` AND `MISC_MAGROUTE_MAIN n1stC MR=1 right route`. → 5-col diff (crossnum +
TpPdLnum + TpPdLtime, because find_first_divergence sees the pipe's extra HIT row first).

**aeth 14:16:** MagBuy entry row (BA(o)-1) coincides with a parallel-track `BA(c)-3` close (MR=3);
golden combines → MagBuy row shows MR=3; pipe shows MR=1 + emits the close separately (AQlogicAC).

## Why the pipe diverges

The refactor emits final rows directly from each route handler in `_core.py`'s per-track loop (plus
`AQlogicAC` companions), with no post-loop `DataDetailTable` assembly. So a close (MCEND) and a route
row at the same candle stay as TWO rows, and the route row keeps its own MP-based MR instead of
inheriting the close's MCEND/MRxEND.

## Faithful fix (next focused unit — comprehensive, regression-sensitive)

Port the `DataDetailTable`/`tableTransferCombine` post-loop assembly into the pipe's tracker emission:
per candle, collect route emissions + close events; when both occur, emit ONE combined row
(crossnum/action/route/TpPdL from the route row, MR/MC_id from the close per `dataTransferDetail`),
and do not emit the separate close row. This is a structured row-assembly change affecting every
candle with a coincident close+route → must regen + full-suite-validate all 6 pairs (keep peth 100%,
the F-014/F-015 gains, and the 247 parity tests green). NOT a one-liner; do it as a dedicated unit
with its own dual-run on abtc 02:09 + aeth 14:16 as the acceptance cases.

## Exact row-level evidence (abtc 02:09, current CSVs — the implementation spec)

PIPE emits 3 rows:
1. `MISC_HITFN_F03  crossnum=+1stC  MR=MCEND  MC_id=551c5274  ExitType=SA(c)-MCEND  action=ResetValid,RR,TPFS  TpPdL=6a@23:52`
2. `AQlogicAC        crossnum=''     MR=MCEND  MC_id=''        ExitType=SA(c)-MCEND`
3. `MISC_MAGROUTE_MAIN crossnum=n1stC MR=1     MC_id=92feea26  action=right route   TpPdL=3@01:36`

GOLDEN emits 2 rows:
1. `crossnum=n1stC  MR=MCEND  MC_id=ba12780b  action=right route  TpPdL=3@01:36`  (route fields + close MR)
2. `crossnum=''     MR=MCEND  MC_id=fc2116d4  ExitType=FSA(c)-MCEND`               (close companion)

So a faithful port must, at a coincident close+route candle: (a) emit the route row (n1stC/right
route/TpPdL=3) with the close's MR (MCEND); (b) NOT emit the separate `+1stC ResetValid,RR,TPFS`
crossnum row; (c) emit a blank close companion with the correct ExitType — here `FSA(c)-MCEND` (the
pipe currently produces `SA(c)-MCEND`), which depends on the monolith's `closeAction`/order-type
(FSA vs SA vs BA) derivation; (d) assign MC_ids per `tableTransferCombine` (`history['MCMR'].split('*')[-1]`
vs `LatestData['MC_id']`). Items (c)/(d) require the monolith's `datacollect` close-event + MCMR
generation — they CANNOT be guessed from the pipe's `emitted` list, so this is a port of the
DataDetailTable+datacollect assembly, done as a dedicated unit with abtc 02:09 + aeth 14:16 as
dual-run acceptance gates.

## The DataDetailTable assembly (decoded — `__init__.py:1842-1935`, Flag='tracker')

Per candle, the monolith assembles `Transferdata_tablereal` from three accumulating lists:
`datalastest` (route tableinfo emissions), `datahistory` (CLOSE events, each with `MCMR`=`"<MR>*<MC>"`
+ close-order type for `closeAction`), `dataorder` (order ledger). It branches on whether a route
emission and/or a close happened THIS candle, and OVERWRITES `Transferdata_tablereal[-1]` when its
`MC_id is None` (a blank companion) else APPENDS:
- **Case 1** (route AND close this candle, `:1853`): if TWO route emissions this candle
  (`datalastest[-1].time==datalastest[-2].time==now`, `:1855`) → combine each route-only (history=None);
  **elif last row MC_id is None (`:1876`) → `tableTransferCombine(history[-1], datalastest[-1])`** =
  route crossnum/action/TpPdL + close MR (THIS is abtc 02:09); else append same.
- **Case 2** (`:1897`, only close): `tableTransferCombine(history[-1], None)`.
- **Case 3** (`:1917`, only route): `tableTransferCombine(None, datalastest[-1])`.
- **Case 4** (`:1925`, neither): blank `tableTransferCombine(None, None)`.

So a faithful port needs THREE pipe-side pieces it currently lacks:
1. **`datalastest` vs `datahistory` split** — route tableinfo emissions vs close/MCEND events. In the
   pipe today, a HIT track's MCEND is emitted as a *route crossnum row* (`+1stC ResetValid,RR,TPFS`);
   in the monolith it is a `datahistory` CLOSE event (no crossnum row), generated by the MC-close /
   `MCMR` accounting + `open(...MISC_MAG_TP...)` order ledger.
2. **`trackActive` emission gate** (`__init__.py:3773-3783`) — only the oldest active track emits a
   route row; this decides that the MAGROUTE n1stC (not the HIT) is the surviving `datalastest[-1]`.
3. **The `MC_id is None` overwrite assembly** (above), incl. `closeAction` (FSA/SA/BA(c) ExitType)
   and MC_id from `history['MCMR'].split('*')[-1]` vs `LatestData['MC_id']`.

⇒ F-016 is a **subsystem port** (DataDetailTable + datacollect close-event/MCMR ledger + the
datalastest/datahistory split, gated by trackActive), NOT a post-hoc merge of the pipe's `emitted`
list. Reproducing the exact rows (incl. FSA-vs-SA ExitType and MC_id) without it = speculation.
Build it as a dedicated unit; acceptance gates abtc 02:09 + aeth 14:16 + full regen/suite.

## BUILD ATTEMPT 1 (Session 116 cont.) — combine transform works; gating infra is the gap

Implemented `_core.py::_apply_close_route_combine` (flag `_DATADETAIL_CLOSE_ROUTE_COMBINE_ENABLED`,
default OFF) — per candle, when ONE terminal-close crossnum row (MR∈{MCEND,MR1END,MR2END}) and ONE
numeric-MR route crossnum row of a DIFFERENT MC_id coincide, transfer the close's MR/MC_id onto the
route row and drop the standalone close row (tableTransferCombine: MR/MC_id from history,
crossnum/action/TpPdL from latest).

Validated with flag ON (clean regen all 6 + measure):
- **abtc 02:09 now EXACTLY matches** golden (`MISC_MAGROUTE_MAIN n1stC MR=MCEND right route`, standalone
  HIT `+1stC` row gone); abtc 5col 95.6→**96.0%**, first-divergence cascaded 02:09→05:50.
- **peth held 100%.**
- **fxeth REGRESSED 74.0→73.5%** — the heuristic over-fired at a candle the monolith does NOT
  combine. Root: the pipe cannot distinguish **DataDetailTable Case 1.0** (two *route* emissions
  `datalastest[-1].time==datalastest[-2].time` → combine each route-only, NO close-MR transfer) from
  **Case 1.1** (a *close* `datahistory` + a *route* `datalastest` → transfer close MR). Both look like
  "crossnum route rows" in the pipe's `emitted`; the monolith separates them via the
  **datalastest (route emissions) vs datahistory (close/MCEND events) split**.

⇒ Flag reverted to OFF (validated baseline preserved: abtc 95.6 · fxeth 74.0 · peth 100 · MR 131).
The combine transform is correct; **the remaining required infrastructure is the datalastest/
datahistory classification** — tag each pipe emission as a route-emission vs a close-event (the
latter being the MC-terminal/MCEND close that the monolith routes to `datahistory`, suppressed as a
route row by the `trackActive` gate). With that tag, the combine fires only for genuine Case 1.1.
NEXT: build the route-vs-close emission tagging (grounded in which handler/terminal path produced the
row + the trackActive gate), then re-enable the combine and re-validate all 6 + suite.

## BUILD ATTEMPT 2 (Session 116 cont.) — combine FAITHFUL + suite-green, gated pending fxeth upstream

Refined `_apply_close_route_combine` to gate on the **deleted-track set** (`tracks_to_remove`) =
the pipe's `datahistory` (close) vs `datalastest` (surviving route) split: close = terminal-MR
crossnum row whose track is DELETED this candle; route = numeric-MR crossnum row whose track SURVIVES.
Combine only when exactly one of each (diff MC_id).

Validation (flag ON, clean regen all 6 + full suite):
- **abtc 02:09 EXACT match** (`MISC_MAGROUTE_MAIN n1stC MR=MCEND right route`); abtc 5col 95.6→**96.0%**,
  first-divergence cascaded 02:09→05:50.
- **peth held 100%.** aeth/fxbtc/pbtc unchanged.
- **Full suite 416 pass / 2 pre-existing fail — NO new test regression.** The combine is structurally sound.
- **fxeth 5col 74.0→73.5%** — NOT a combine flaw: at fxeth **16:55** the PIPE produces a *spurious*
  MCEND close (downstream of fxeth's unfixed first-divergence @ 07:12), and the (faithful) combine
  transfers that spurious MCEND onto the route row. The reference has no close at 16:55.
- **Global MR diffs UNCHANGED at 131** — abtc gain exactly offsets fxeth loss (net-neutral now).

**Decision: flag kept OFF.** The combine is faithful reference logic (DataDetailTable Case 1.1),
suite-green, and correctly fixes the globally-earliest divergence (abtc 02:09) — but enabling it
globally is **net-neutral and regresses fxeth** because fxeth's own upstream (07:12 → spurious 16:55
close) is not fixed yet. Per "fix in sequence", enable AFTER fxeth 07:12 (and the other per-pair
route/close divergences) are clean, at which point the combine becomes net-positive. Code is on disk,
flag-guarded (`_DATADETAIL_CLOSE_ROUTE_COMBINE_ENABLED`, default False), ready to enable.

**NEXT (sequence):** fxeth @ 07:12 (the divergence whose cascade creates the spurious 16:55 close) —
fix it, then re-enable the combine and re-validate all 6 (expect abtc + fxeth + the MCEND family up,
no regression).

## Tooling

`main_crypto/tests/trace_abtc_0209.py` (read-only monolith trace; wraps Magroute/F02RRTrack/
F03HITTrack/F03STPTrack, prints per-candle handler/MP/action/insert across a window) — extend the
window/pair to dual-run the assembly on other candles.
