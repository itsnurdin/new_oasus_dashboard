# F-018 — MRCEnd order/TPAction accounting — **DISPROVED (Session 117)**

**Status:** ❌ **DISPROVED by dual-run trace (Session 117).** The MRCEnd order-ledger `pMP`-return
path (`ordercnt > tpactcnt and pMP != cMP → return pMP`) **NEVER FIRES** anywhere in the May 2025
cold-start dataset — **0 firings across all 6 pairs** (aeth, abtc, fxbtc, peth, pbtc, fxeth), full
monolith runs, via `main_crypto/tests/trace_mrcend_global.py <pair>` (read-only MRCEnd wrap logging
every call where the pMP-path would fire). Building the order/TP ledger + porting the pMP path would
change **nothing**. **Do NOT build it.**

**Real mechanism (redirected → F-016 family):** the remaining MR divergences (aeth 14:16 MR=3,
fxbtc 04:04, etc.) are **datahistory close-combine** cases. The monolith's `DataDetailTable`
(`__init__.py:1828-1935`) merges an AQ **close event** from `datahistory` (`history` list; each entry
has `cycle`/`close`/`short`/`MCMR`/`MC_id`; MR = `int(MCMR.split('*')[0])+1`) onto a coincident route
emission (`datalastest`) via `tableTransferCombine`. The displayed MR/MC_id come from the close
(`datahistory[-1]`); crossnum/action/route/TpPdL from the route (`datalastest[-1]`).
**aeth 14:16 dual-run proof:** ref shows `14:15 BA(o)-1` (open) then `14:16` = `n1stC MagBuy` route
⊕ `BA(c)-3` close → combined row `n1stC MagBuy MR=3`. The pipe's route-row MR=1 already MATCHES the
monolith's `MRCEnd → 1` (traced: pMP=cMP=0, ordercnt=tpactcnt=0); the only gap is the missing
close-combine. F-016's current combine catches only **terminal** closes (MCEND/MR1END/MR2END) from
deleted tracks — it must be extended to **numeric AQ-closes** (`BA(c)-N`/`SA(c)-N`), whose MR comes
from the close event's `MCMR`, sourced from the AQ close history (not the tracker route stream).

---

## Original (incorrect) hypothesis — kept for the record

**Was:** ROOT CONFIRMED + UNIFYING (Session 116). The reasoning below was based on reading MRCEnd
statically without tracing whether the pMP branch ever executes. The Session-117 trace proved it does
not. Retained so the dead end is not re-investigated.
**Affects:** fxbtc 04:04, aeth 14:16, and the peth two-phase Void_F01 (currently matched by a hack).

## The mechanism (monolith)

Every MAGROUTE row's `MRnum` is `MRCEnd(Last_MP, MP, orders, TPAction, CROSS, id, RRPZ)`
(`__init__.py:3777/3783`). `MRCEnd` (`:2200-2234`):
```python
if RRPZ != None: return cMP - 4
ordercnt = #orders with id_mag == id ; tpactcnt = #TPAction with id_mag == id
if pMP != cMP:
    if ordercnt != tpactcnt and ordercnt > tpactcnt: return pMP   # unmatched order → previous MP
    else: return cMP
else: return cMP
```
The displayed MR = `MRnum+1` (7→MCEND, 6→MR2END, 5→MR1END, else numeric).

The pipe's `row_builder.mr_end_num` is a SIMPLIFIED port that **omits the order/TPAction accounting**
(its docstring admits it: "without order/TPAction accounting … always receives cMP as MRnum").

## Why this unifies three divergences

1. **peth two-phase Void_F01** (golden, e.g. 21:40 `2xn1stC MR=1` → 21:42 `2xn1stC MCEND`): the
   2xn1stC `Void_F01` sets `MP=3` (`Magroute:1152-1166`). At 21:40 an order is unmatched
   (`ordercnt>tpactcnt`) → `MRCEnd` returns `pMP` → **MR=1** (warn); by 21:42 counts balance → `cMP=3`
   → **MCEND**. The pipe fakes this with a `_void_f01_pending_mcend` two-phase + `_prev_active`-delete.
2. **fxbtc 04:04** (golden single row `2xn1stC MCEND Void_F01`, TpPdL=C5): same `MP=3` Void_F01, but
   counts are balanced → `MRCEnd` returns `cMP=3` → **immediate MCEND**. The pipe's hack instead
   `_prev_active`-deletes the C5 row (837/838 C5 rows) → the F02-RR `-1stC` shows. (The combined
   MCEND row is then assembled by F-016's close⊕route — but only if the C5 Void_F01 row is emitted.)
3. **aeth 14:16** (`n1stC MagBuy` ref MR=3 vs pipe MR=1): `MRCEnd` returns `pMP` (unmatched MagBuy
   order) → the displayed MR reflects the prior leg, which the pipe's cMP-only port misses.

## Faithful fix (next substantial unit — regression-sensitive)

Port `MRCEnd` faithfully into the pipe's MR computation using the existing order ledger
(`_mgr.get_orders()` + the MISC_MAG_TP TP-close tracks): count `ordercnt`/`tpactcnt` per track id,
and return `pMP` when `pMP!=cMP and ordercnt>tpactcnt` (else `cMP`); `cMP-4` when RRPZ. Then:
- Make 2xn1stC `Void_F01` faithful to `Magroute:1152-1166` (set `MP=3`, `DeleteTrack=True`, EMIT,
  gated by the main-loop `trackActive`), and **remove** the `_void_f01_pending_mcend` two-phase hack
  + the `_prev_active`-delete in `_magroute_main.py:263-271` (both are non-faithful compensations).
- Re-validate ALL 6 + full suite: peth must STAY two-phase (21:40 MR=1 / 21:42 MCEND) via the faithful
  MRCEnd accounting, fxbtc 04:04 must become the single MCEND row, aeth 14:16 MR=3. High regression
  risk (touches MR of every MAGROUTE row) → do as a dedicated unit with these as acceptance gates.

## Acceptance cases (dual-run verified)

peth golden Void_F01 is two-phase (warn MR=1 then MCEND); pipe currently matches via the hack. fxbtc
04:04 golden is one immediate MCEND row; pipe drops it. aeth 14:16 golden MR=3; pipe MR=1. All three
must hold simultaneously under the faithful MRCEnd port.
