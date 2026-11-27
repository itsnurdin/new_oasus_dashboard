# F-020 — `history` close-event ledger + DataTableManager table-assembly port (dominant remaining MR + TpPdLnum root)

**Status:** ROOT CONFIRMED + SCOPED (Session 117). Supersedes F-018 (disproved). This is the
**dominant remaining lever** for 100% 5-col parity — it unifies the remaining **MR** diffs AND the
**TpPdLnum** diffs under ONE mechanism. Not yet implemented (a ~500-line subsystem port,
regression-sensitive: touches MR/TpPdL of every coincident close⊕route candle).

## The mechanism (monolith, all read-only spec)

The reference output (`Transferdata_tablereal`) is assembled by `DataDetailTable_new`
(`__init__.py:2007`, active; `DataDetailTable`/`_old` are dead) which delegates to
`misc.datacollect.DataTableManager(aq_single_data).process_by_flag(flag, time, data_latest,
data_history, data_order, …)` (`datacollect.py:208` → `_handle_tracker_flag` :242-~640 +
`tableTransferCombine` :645-726). Called per candle at `__init__.py:3858`:
`DataDetailTable_new(xlabels, LatestData, history, orders, CROSS, i, point, "tracker", data_single)`.

- `data_latest = LatestData` — the **route emissions** (MAGROUTE/F02/F03 tracker rows). The pipe
  already produces these.
- `data_history = history` — the **close/open event ledger** (global `dummy.history`, `dummy.py:8`).
  **The pipe does NOT have this.** Populated at:
  - `open()` (`dummy.py:52`): `{cycle: typeofaction(BA/SA/FSA), close:False, short, 'MCMR':
    f"{data['MRnum']}*{id_mag}", 'TpPdLnum': data['TpPdLData']['TpPdL'], 'timeTpPdL': …, 'i', 'route', 'id'}`
  - `closeV2()` (`dummy.py:91`) and `close()` (`dummy.py:142`): close entries with `MCMR`, `close:True`/`short`.
- `data_order = orders` — the order ledger (only used for AQ payload, NOT MR; see F-018: the MRCEnd
  order-count path never fires).

The combine (`tableTransferCombine`, and the DataDetailTable Case 1.1/2.1 logic at :1876-1916):
when a `history[-1]` close event coincides (same candle) with a `data_latest[-1]` route emission,
emit ONE row: **crossnum/action/route from the route; MR and TpPdLnum from the history close event.**
- MR display = `int(history[-1]['MCMR'].split('*')[0]) + 1` (→ 4 renders as MCEND; see :1907).
- TpPdLnum = `history[-1]['TpPdLnum']` (the close event's own TpPdL — often None for AQ closes).

## Why this unifies the remaining diffs (dual-run verified, Session 117)

1. **MR diffs (e.g. aeth 14:16 ref MR=3 / pipe MR=1).** Ref `14:15 BA(o)-1` then `14:16` = route
   `n1stC MagBuy` ⊕ `history` close `BA(c)` with `MCMR="2*…"` → MR=2+1=**3**. The pipe's route-row
   MR=1 already matches the monolith's `MRCEnd→1` (traced pMP=cMP=0); only the close-combine is missing.
2. **TpPdLnum diffs (e.g. aeth/fxeth 04:23 ref=None / pipe='5').** At 04:23 the ref has TWO rows: a
   route `2xn1stC TPRMS,RR` (TpPdL=5) and a separate `history` close `SA(c)-MR2END` whose own
   `TpPdLnum=None`. The pipe conflates them, keeping the route TpPdL=5; ref shows the close's None.
3. Same root behind abtc 20:13 / 05:03, pbtc 01:50 / 02:26, fxbtc 05:03 (all `TpPdLnum ref=None
   pipe=X` and/or MR close-combine at a coincident AQ close).

## Ground-truth trace (Session 117, `trace_table_combine.py aeth`)

Read-only wrap of `DataTableManager.create_table_entry` captured EXACT inputs/outputs:

```
t=14:16 flag=tracker  hist={cycle:BA, close:True, MCMR:'2*01c29124', TpPdLnum:None, i:871}
                      latest={crossnum:n1stC, MR:1, TpPdLnum:'3', action:MagBuy, MC_id:ef6390ba}
                      RET  ={crossnum:n1stC, MR:'3', TpPdLnum:'3', action:MagBuy, MC_id:ef6390ba}
t=14:16 flag=ac       hist={...BA close MCMR:'2*01c29124'...} latest=None
                      RET  ={crossnum:None, MR:'3', TpPdLnum:None, MC_id:'01c29124'}
t=04:23 flag=tracker  hist={cycle:SA, close:True, MCMR:'5*43558a25', TpPdLnum:None}
                      latest={crossnum:2xn1stC, MR:3, TpPdLnum:'5', action:'TPRMS,RR', MC_id:43558a25}
                      RET  ={crossnum:2xn1stC, MR:'MR2END', TpPdLnum:'5', MC_id:43558a25}
t=04:23 flag=ac       hist={...SA close MCMR:'5*43558a25'...} latest=None
                      RET  ={MR:'MR2END', TpPdLnum:None, MC_id:'43558a25'}
```

**Confirmed combine rule** (`create_table_entry` :126, `_process_mr_data` :76, `dataTpPdL` :112):
- `MR` = **history-first**: `mr_map(int(MCMR.split('*')[0]) + 1)` (7→MCEND,6→MR2END,5→MR1END,…), else
  the route's own MR. (14:16: `2+1=3`; 04:23: `5+1=6`→MR2END.)
- `crossnum/action/EntryType/ExitType/route/formula/MC_id` = **route (latest)**; `MC_id` falls back to
  `MCMR.split('*')[-1]` only when latest has none (→ the `ac` companion's MC_id).
- `TpPdLnum/type/time` = **route-first** (`dataTpPdL` `elif Lastesdata` short-circuits; if the route's
  value is None it stays None and does NOT fall to history). 04:23 tracker keeps route TpPdL=5; the
  `ac` companion (latest=None) takes history TpPdL=None.
- Row dropped entirely if `MC_id` unresolvable.

## Feasibility finding (the real subsystem to build)

The `history` events are **AQ-position open/close lifecycle** records, appended by `dummy.open()`
(`dummy.py:52`, every TP open → `cycle=BA/SA/FSA`, `MCMR="{MRnum}*{id_mag}"`, `MRnum=track MP`) and
`closeV2()`/`close()` (`:91/:142`, closes). These `open()`/`close()` calls fire **throughout System
A's main loop** (`__init__.py:392, 3372, 3447, 3451, 3488, …`) driven by the AQ EA/SA/BA actions —
on **positions whose id_mag often differs from the coincident route track** (aeth 14:16: close id
`01c29124` ≠ route id `ef6390ba`). **The pipe's tracker stage does NOT model this AQ TP-open/close
lifecycle**, so the close events (and their MCMR) are absent at row-assembly time. Building F-020
therefore means porting the AQ position open/close ledger into the pipe (a System-A-internal stream,
NOT a heuristic on existing rows) — or reconstructing it from System B's AQ-single output and
re-running the combine. This is the architectural decision for the implementation unit.
The pipe already computes the per-action MRnum/EntryType at the open/close sites
(`_magroute_main.py:1067-1071` SA/BA(o)-N, `_f02_rr.py:906` SA(o)-N, `_core.py:473/513` SA(c)-N) — the
ledger can be populated there.

## Faithful port plan (next unit — TDD + per-step validation)

1. **Build a `history` close-event ledger in the pipe** mirroring `dummy.open/closeV2/close`: append a
   record at every AQ open/close with `{cycle: BA/SA/FSA, close, short, MCMR: "{MRnum}*{id_mag}",
   TpPdLnum, timeTpPdL, i, id}`. The MRnum/TpPdL are already computed in the pipe's AQ/Site-B close path
   (entryType `BA(c)-3` etc.) — wire them into a ledger keyed by candle.
2. **Port `DataTableManager._handle_tracker_flag` + `tableTransferCombine`** combine: when a history
   close event coincides with a route emission on the same candle, transfer MR (from MCMR) + TpPdLnum
   (from the close event) onto the route row; drop the standalone close crossnum row.
3. **Generalize / retire F-016's `_apply_close_route_combine`** — it is a partial, terminal-only
   (MCEND/MRxEND, deleted-track) special case of this same combine. The full port subsumes it.
4. **Acceptance gates (dual-run):** aeth 14:16 MR=3 · aeth/fxeth 04:23 TpPdLnum=None · peth STAYS
   100% · abtc 20:13/05:03 · fxbtc 05:03 · pbtc 02:26. Full suite 416/2; zero regression; re-measure
   all-6 5col (target: MR diffs 125→≪, TpPdLnum 60→≪).

## Tooling

`main_crypto/tests/trace_mrcend_global.py <pair>` (read-only) proved the order-ledger path is dead
(F-018). A similar read-only wrap of `DataTableManager.process_by_flag` / `tableTransferCombine` can
capture the exact `history[-1]` close event consumed at each acceptance row before/while porting.

---

## Session 118 (2026-06-17) — AUDIT VERDICT: F-020 is GATED on the AQ-position close pass (`MRCEnd_data`)

An 8-agent read-only Map→Verify→Synthesize workflow (`f020-port-spec-audit`) + fresh dual-run traces
(`trace_table_combine.py aeth/abtc`) decoded the full combine and **changed the Phase-1 verdict to
PARTIAL-GO**: the *combine transform* is faithful and portable, but F-020's **headline MR fixes are
NOT achievable** without porting the AQ subsystem the pipe does not run.

### Combine mechanism — fully confirmed (mr_map is universal)
`create_table_entry` computes a raw MR number then applies `mr_map`: history-first
`raw = int(MCMR.split('*')[0]) + 1` when a same-candle close exists, else `raw = latest['MR']`.
`mr_map`: `5→MR1END, 6→MR2END, 7→MCEND, -1→MR3+0, -2→MR2+0, -3→MR1+0, 'END'→MCEND, else str(raw)`.
Verified on every CSV-agreeing candle: aeth 04:23 `5*`→6→MR2END · aeth 14:16 `2*`→3→`'3'` ·
aeth 08:34 `1*`→2→`'2'` · abtc 20:13 `0*`→1→`'1'`. crossnum/action/MC_id = route(latest); MC_id falls
back to `MCMR.split('*')[-1]` only on the `flag=ac` companion; TpPdL = route-first (None stays None);
row dropped if MC_id unresolvable. The ledger also holds **OPEN events** (`close:False`, e.g. aeth
08:59 `MCMR '1*'` TpPdL `'1'`), not just closes.

### THE STRUCTURAL GAP (why the MR family is gated)
The pipe does **not** run the AQ subsystem (`aqsingle.AQlogic`/`dummy.closeV2`/`MRCEnd_data`) inside
System A's tracker loop — only the *Flag names* `AQlogicAC/AO` survive. Consequently the **close-side
MR diverges by scale**:
- Monolith close MR ← `MRCEnd_data(AQ_data)` = the **AQ-position counter** (`aqsingle.py:391`), giving
  MCMR prefixes `0,2,4,5,6,…`.
- Pipe close MR ← the **route-track MP** (`_emit_close_row` `_row_emitters.py:174`; `_mr_close_field`
  `row_builder.py:110` maps MP `0→MR1END, 1→MR2END, ≥2→MCEND`).
- The two scales only coincide when (AQ prefix) = (route MP) + 4. They **do not** at the combine
  candles: **abtc 20:13** AQ prefix `0→'1'` vs pipe MP `0→MR1END`; **aeth 14:16** AQ prefix `2→'3'`
  vs pipe MP `0→'1'` (and the close is on a *different* AQ track than the route, so even the right
  scale needs the other track's MP). There is **no faithful way to recover the AQ MCMR prefix from the
  route MP** — confirmed in code.

Also structurally absent on closes: the rotated `tpaction[0]['id_mag']` (the pipe has one `track.id`)
and the FSA/SA/BA order-type (`dummy.py:73` from `orderdata['AQ']` keys; pipe hardcodes `SA(c)-`,
`_core.py:473`).

### Acceptance facts corrected by the dual-run (the plan's gates were imprecise)
- abtc **20:13** IS a combine (`hist MCMR '0*'`) → MR=`'1'` (NOT route-only). 05:03 / 14:53 / 17:28 are
  **route-only, hist=None → R-A**, NOT F-020 (plan's "MR1END/MR2END" gates there were wrong).
- aeth **14:16** = route MR 1→3 + companion MR 1→3, TpPdL 3→None (close on a *different* AQ track,
  MP=2). aeth/fxeth **04:23** = companion TpPdL 5→None only (route row already matches MR2END/5).
- **Trace-drift caveat (new):** a live monolith re-run diverges from the ref CSV after early candles
  (verified aeth 08:34: trace `4xn2ndC wait MR2` vs CSV `+1stC MCEND`). **Trust the ref CSV /
  compare harness as the parity target; use traces only for early-candle mechanism.**

### Decision (Session 118) — DEFER F-020, pivot to R-A
The achievable subset (provenance-gated combine + ledger scaffold) yields **≈0 measurable 5-col gain**
(MR family gated; the ledger cannot be faithfully populated without the AQ pass) and would repeat the
F-018 anti-pattern (building a subsystem on a hypothesis). **F-020 stays DEFERRED until the AQ-position
close pass (`MRCEnd_data` + `process_orders`/`tpaction` `cMP`/`lMP`) is ported — ideally SHARED from
System B `main_aqsingle` (already ports `aqsingle.py`), an A↔B coupling needing an architecture
decision.** The full de-risked port spec (ledger design `_aq_history.py`, combine transform, exact
call sites `_magroute_main.py:1106-1149` / `_f02_rr.py:905-923` / `_emit_close_row`, TDD cases) is in
the workflow output and ready to execute when that decision is made. **Session 118 pivots to R-A**
(the true 100% cap for fxeth/pbtc/fxbtc, ~75 diffs, independent of this gap) per plan Phase 3.

**Spec anchors (verified, READ-ONLY):** `reference_main_crypto/modules/dummy.py:8,24-58,60-110`;
`.../misc/datacollect.py:76-101,112-124,126-206,242-312`; `.../misc/aqsingle.py:270-297,391-399`;
`.../cycles/__init__.py:392,2007-2058,3851-3874`. Pipe: `_core.py:667,693-755`;
`_row_emitters.py:111-215`; `row_builder.py:110,138,199,210`.

## Session 118 (cont.) — LEVER-1 SCOPE + ARCHITECTURE CORRECTION (user): close-MR is SYSTEM B, do NOT port aqsingle.py into System A

A 5-agent read-only map (`lever1-aqlogicac-mrcend-scope`) + the user's correction settle the
architecture. **`aqsingle.py` (incl. `MRCEnd_data`) is System B logic — it must NOT be refactored into
`main_crypto` (System A); it feeds the System-B "aqsingletype" column.** Ground truth:

1. **System B already has it.** `main_aqsingle` ports `MRCEnd_data` faithfully at
   `aq/processors/aq_formula.py:176-221` (= `aqsingle.py:270-297`). It is **NOT wired into
   `AQSingleEngine.process()`** and **not exposed** in the output snapshot (no MCMR/close-MR field).
   So porting it into System A would both violate the A/B boundary AND duplicate B.
2. **The monolith combine is an A+B FUSION artifact.** `MRCEnd_data`→`closeV2` runs INSIDE the
   in-candle `AQlogic` pass (`__init__.py:3851`) which populates `dummy.history` BEFORE the same
   candle's table assembly (`:3858`) reads `history[-1]['MCMR']` and combines it into the System-A
   tracker MR column. The clean refactored pipeline is one-way **A→B→C with no B→A return channel**
   (System-B-DATA-FLOW). So the monolith's in-candle close-MR combine **cannot** be faithfully
   reproduced inside a clean System A without re-fusing the AQ pass into it (rejected) — and A2
   (share from B at A's assembly time) is **not timing-feasible** in-candle.
3. ⇒ **The System-A 5-col "mr" diffs on CLOSE rows are an ARCHITECTURAL-BOUNDARY artifact** — clean
   System A emits route-MP close MR (`_mr_close_field` MP→MR1END/MR2END/MCEND), the monolith emits
   B-fused AQ-position MCMR. Comparing them is comparing different layers — directly analogous to
   **F-001** (don't measure across an architectural boundary). The faithful home of the close-MR /
   aqsingletype column is **System B**.

### Corrected LEVER-1 work split (NOT a `main_crypto` port)
- **(B) System B owns the close-MR/aqsingletype:** wire `mrc_end_data` into `AQSingleEngine.process()`
  and expose MCMR (+ the aqsingletype column) keyed by candle+MC_id. [`main_aqsingle` work, its own
  488-test ladder; R-of-B.]
- **(A, partial, isolatable) F-026 companion rule:** replace `companion_tppdl.py`'s peth-fitted action
  set with the faithful **route-first → history → None** (`datacollect.py:622-629`). The route-first
  half is implementable in System A NOW (drops the action heuristic); the history half is the B feed.
- **(boundary) Unified output + parity target:** the monolith-matching combine (A tracker rows + B
  close-MR) belongs to a **downstream A/B assembly (B or C), not `main_crypto`**. Decision: either
  measure the unified (A+B) output vs the monolith, OR exclude the B-derived close-MR column from the
  System-A-vs-monolith 5-col comparison (F-001-style). **Implication: System A's 5-col close-row "mr"
  cannot hit 100% vs the monolith in isolation — and that is correct under the clean A/B separation.**

**A1 (port `MRCEnd_data` into `main_crypto`) is REJECTED** (user constraint + duplicates B + would
re-fuse the AQ pass). F-020's "DEFERRED until ported into System A" framing is superseded by this
split. No code changed this session.
