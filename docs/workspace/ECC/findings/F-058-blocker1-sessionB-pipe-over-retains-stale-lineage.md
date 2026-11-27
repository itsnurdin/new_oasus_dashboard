# F-058 — Blocker #1 Session B: PINNED — pipe OVER-RETAINS a stale older lineage (not under-creates)

**Status:** ✅ pinned via dual cap-inventory trace (S121-cont, Blocker #1 Session B). Read-only; no code
changed (R13). **Repo:** main_crypto (System A). Family: F-006/F-030/F-037 track-population/coexistence.
Builds on F-040 (Session A). Example: aeth 2025-05-19 09:58 Void_F01 MCEND birth (MC 7ec8c358).

## What was pinned (dual-run, same candle, same npy)
Cap/track inventory at aeth 05-19 09:45–10:05 (monolith via `main1.process_message` + `perMinute` hook,
os._exit-capped; pipe via `trace_pipe_capinv_birth.py`):

| Engine | tracks in window | detail |
|---|---|---|
| **MONOLITH** | **1** | a single CAP BUY (`typeCap=double`, idt **09:08**), fc=0 sc=1 — clean |
| **PIPE** | **2** | the **01:59** lineage (MAGROUTE R1→RR) **+** a C5_Double cap (idt **09:22**) |

The reference CSV confirms the birth: at 09:58 MC `7ec8c358` emits `2xn1stC / Void_F01 / MR=MCEND` (the cap
spawns the void-birth). The pipe instead closes its **stale 01:59 lineage** via `-1stC` (F-040 signature) →
no Void_F01 birth.

## The divergence (corrected direction)
The earlier hypothesis (pipe UNDER-creates a 2nd lineage) is **WRONG**. The truth is the opposite:
**the pipe OVER-RETAINS an older lineage (born 01:59) that the monolith had already closed before 09:45.**
That extra coexisting stale track absorbs the 09:58 cross (closing via `-1stC`) instead of letting the cap
spawn the Void_F01 MCEND birth. Two coupled facts:
1. **Pipe keeps the 01:59 lineage; monolith does not** (it's gone from the monolith tracker by 09:45).
2. **Pipe's cap is born later** (idt 09:22) than the monolith's (idt 09:08).

This is exactly F-006/F-030 ("the pipe carries an EXTRA coexisting older track… over-splits the lineage").
The monolith keeps ONE clean cap; the pipe carries stale-old + late-cap. Track POPULATION divergence.

## What this means for the fix (Session C entry)
The fix is NOT "spawn a missing lineage" — it is **close/remove the stale 01:59 lineage where the monolith
does** (so the cap, not the stale track, owns the 09:58 cross). To pin the exact site:
- Trace the **01:59 lineage** backward (pipe vs monolith) to the candle where the **monolith closes it** but
  the **pipe keeps it** — that close/delete transition is the faithful fix target (a `_core.py:502`-style
  delete, an MCEND/Void close, or a cap-reinsert that should have removed the predecessor).
- Also check why the pipe's cap is born at 09:22 vs the monolith's 09:08 (the two may share one root: a
  mis-timed close that delays the cap or keeps the old track).

## Discipline / caveats
- Tooling: monolith trace = patch `main1.perMinute` (NOT `modules.cycles.process` — `from .cycles import
  process` binds the name in `modules`; the first attempt's wrap never fired). Time via
  `modules.cycles.xlabels[i-1]` (matches CSV; the pipe −2h / reference −3h offsets nonetheless align at the
  CSV level here — both show 09:58). os._exit past the window caps OOM.
- This is still the DEEP Blocker #1 population/lifecycle root (multi-site, R5-gated, INC-002 history). The
  pinning narrows it to a concrete close-divergence (the 01:59 over-retention) but the faithful fix site is
  not yet isolated — needs the 01:59-lineage backward trace (Session B-cont → C). No one-line fix yet; do
  NOT edit until the close site is pinned + the monolith discriminator verified (L-193).

## Next (Session B-cont)
Dual-trace the 01:59 lineage from its birth forward: find the candle where monolith closes it (the delete/
MCEND) and the pipe's divergent decision there. That candle = the Session-C faithful-fix target.
