# F-026 — pbtc earliest root = companion-TpPdLnum copy rule is the WRONG AXIS (action, not crossnum/AQ-state)

**Status:** ROOT PINNED — fix DEFERRED (gated + peth-100% regression risk) · **Repo:** main_crypto (System A)
**Family:** AQlogicAC / Site-B companion (F-020-adjacent) · **Session:** 118 (user: "bisect pbtc earliest root")

## Bisect (compare_5col_coldstart pbtc --limit 300, triple-key align)

pbtc = **87.1%**. Earliest divergences (all on the empty-crossnum **companion** row, not the main route row):

| row | time | crossnum | main action | ref companion TpPdLnum | pipe companion TpPdLnum |
|----:|------|----------|-------------|:----------------------:|:-----------------------:|
| 67  | 01:50 | 4xn2ndC | RMS | **blank** | **'1'** (over-copy) |
| 71  | 02:18 | 5xn1stC | MagBuy,TPRMS | blank | '1' (separate path, empty MC) |
| 98  | 06:32 | -2ndC | FS | **'5'** | **blank** (under-copy) |
| 102 | 06:35 | -2ndC | RMS,to F02RMS | **'5'** | **blank** (under-copy) |

Main rows match exactly; only the companion's TpPdLnum diverges. (MC_id ref≠pipe is the F-010 UUID
artifact, ignored.)

## Root

The companion's TpPdLnum is governed by `main_crypto/cycles/processors/companion_tppdl.py`:

```python
COPY_TPPDLNUM_ACTIONS = frozenset({"RMS", "MagBuy", "to F02RMS"})   # "peth rows 57/80/86/99/100/112/113"
def companion_tppdlnum(last_real):
    return last_real["TpPdLnum"] if last_real.get("action") in COPY_TPPDLNUM_ACTIONS else None
```

This is a **peth-fitted action heuristic**, not a faithful monolith port — and it is the **wrong axis**.
It fails pbtc in BOTH directions:
- **over-copies** at 01:50 (`action='RMS'` ∈ set → copies '1', but the ref BLANKS it — exactly **L-167**:
  "4xn2ndC always clears TpPdLnum in the adjacent AQlogicAC row, MCEND reset");
- **under-copies** at 06:32 / 06:35 (`-2ndC`, actions `FS` / `RMS,to F02RMS` ∉ set → blank, but the ref
  COPIES '5').

The reference's copy decision tracks **crossnum / AQlogicAC state** (`-2ndC` copies; `4xn2ndC` clears),
NOT the main-row action. The action set merely coincides with peth's cases.

## Why DEFERRED (not an isolatable win)

1. **Gated** — the faithful rule lives in the monolith AQ layer (`aqsingle.py` AQlogicAC TpPdL +
   Site-B emission). It depends on AQ-subsystem state the System-A tracker loop does NOT compute
   (the same gate as [[F-020]]; cf. L-167/L-168/L-169). Deriving it needs a poly-capable AQ-layer
   dual-run; `trace_table_combine.py` is hardcoded to `2025-05-01` + non-poly load and won't run pbtc
   2025-05-03 without adaptation.
2. **peth-100% regression risk** — `COPY_TPPDLNUM_ACTIONS` is load-bearing for peth's 100% (fit to its
   rows 57/80/86/99/100/112/113). Reformulating the axis (action → crossnum/AQ-state) without the
   faithful monolith rule could flip peth. **No speculative edit (R5).**
3. **Does not cascade** — the 01:50 companion track closes at 02:19 (MR2END); the 06:32 track is a
   separate MC. Fixing 01:50 alone gains ~2 rows; the rule reformulation is what would move pbtc.

## Conclusion

pbtc's earliest root is **precisely pinned** (companion-TpPdLnum, wrong-axis heuristic in
`companion_tppdl.py`) but is the **gated AQlogicAC companion class**, not a clean isolatable
route-logic win like F-022/F-024/F-025. Correct next step is the **faithful AQlogicAC TpPdL rule**
(crossnum/AQ-state driven, per L-167), validated all-6 with peth held at 100% — a focused effort
that belongs with the F-020 AQ-layer work (LEVER 1), not a tail-of-session edit. Subsequent pbtc
diffs (11:33 MR2END/3) are F-020 close-combine (also gated).

**No code changed.** Parity unchanged (pbtc 87.1%, peth 100%, global MR 55). Bisect tooling reused:
`compare_5col_coldstart.py --verbose` + direct `compare_pair`/`load_*_rows` row dump.

## FAITHFUL RULE FOUND (Session 118, LEVER-1 map) — route-first → history → None

The monolith does NOT use the action at all. The companion (and every) row's TpPdLnum comes from
`dataTransferDetail(history, LatestData, 'TpPdLnum')` (`reference_main_crypto/modules/cycles/misc/
datacollect.py:622-629`):

```python
# generic (non-MR) key branch:
if Lastesdata is not None and key in Lastesdata and Lastesdata[key] is not None:
    return Lastesdata[key]          # 1. ROUTE-first (LatestData = the route row)
if history is not None and key in history and history[key] is not None:
    return history[key]             # 2. HISTORY fallback (the AQ close-event ledger)
# 3. else implicit None
```

- **Main route row** (`LatestData` present): TpPdLnum = the route's own `TpPdLnum` (None stays None).
- **Companion row** (`flag=ac`, `LatestData=None`): TpPdLnum = `history['TpPdLnum']` or None — where
  `history` is the AQ open/close event (`dummy.open` line 52 / `dummy.closeV2` line 100 set
  `TpPdLnum = data['TpPdLData']['TpPdL']` at open, preserved/blanked at close).

So pbtc 01:50 (over-copy) and 06:32/06:35 (under-copy) are both explained: the companion's TpPdLnum is
whatever the AQ close-event ledger carries, NOT a function of the main action. **The peth-fitted action
set in `companion_tppdl.py` must be replaced by the route-first→history→None rule.** The **route-first**
half is implementable in System A today (route state A already holds); the **history** half needs the
AQ close ledger — which is System B (see F-020 §S118-cont). A partial faithful fix (route-first, drop
the action heuristic) is possible in A; the full rule is gated on the B-side close feed. (Confirms this
finding's headline: the axis is route/AQ-state, not action.)
