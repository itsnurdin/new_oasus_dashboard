# F-040 — Blocker #1 Session A: coexisting-lineage root CONFIRMED (Void_F01 birth)

**Status:** ✅ CONFIRMED (Session 120, Blocker #1 Session A). Read-only; no code changed.
**Repo:** main_crypto (System A) · **Family:** F-006/F-028 track-population/cap-coexistence · birth/creation.

## What was confirmed

The MCEND simultaneous-birth class (F-037, ~15 of the 49 fully-missing births) is a **coexisting-lineage
population divergence**, confirmed consistent across 3 independent non-FX examples (CSV-level, authoritative):

| Birth candle | REF (monolith) emits | PIPE emits instead |
|---|---|---|
| aeth 2025-05-19 09:58 | **new MC 7ec8c358** `2xn1stC / MCEND / Void_F01` | prior MC 610f9145 `-1stC / MCEND / F01Void,TPRMS` |
| aeth 2025-05-19 16:01 | **new MC 12565bb3** `2xn1stC / MCEND / Void_F01` | 2 prior MCs (295d3adc, 087031e1) both `-1stC / MCEND / ResetValid,RR` |
| peth 2025-05-12 02:22 | **new MC 2ec9b578** `2xn1stC / MCEND / Void_F01` | prior MC d06930a8 `-1stC / MCEND / HITivSTPv,TPRMS` |
| fxbtc 2025-05-01 04:04 | new MC 680bec81 `2xn1stC / MCEND / Void_F01` | (prior MC `-1stC/.../ResetInvalid` at 03:52; nothing at 04:04) |

**Each missing MC is a single-row lineage** (opens+voids the same candle). The monolith carries a **distinct
short lineage** that reaches its 2nd positive n1stC (`2xn1stC`) and voids via F01 (`Void_F01` → MP=3 →
MCEND). The pipe **never creates that lineage**; its pre-existing lineage instead closes via a **negative
`-1stC`** path (F01Void,TPRMS / ResetValid,RR / HITivSTPv,TPRMS).

## The actionable signature

**Monolith `2xn1stC/Void_F01` (a NEW, distinct MC) vs pipe `-1stC/<close>` (the EXISTING MC).** The
crossnum sign flips: the monolith's separate lineage is on a positive 2nd-n1stC; the pipe's existing track
is on a negative 1st-cross close. ⇒ the pipe does not split off / retain the second lineage; the cross-state
lives on the wrong (single) track. This is **track POPULATION / cap-coexistence** (F-006/F-028), confirming
F-037's corrected conclusion and re-affirming **F-038 (same-candle cap-buy dispatch) is NOT the fix** (no
cap-buy at the birth candle; the divergence is which lineages coexist, set upstream).

## What this rules in / out

- IN: a missing/dropped coexisting lineage (the Void_F01 track), born from a cap or F02-RR predecessor that
  the monolith keeps and the pipe merges/drops. `Void_F01_Check` is set in the monolith at `__init__.py:304`
  (RR_PdL.nPdL>pPdL + Final_TPFake==False) / `:1424`; the pipe HAS this machinery (`_magroute_main.py:307`,
  `_f02_rr.py:169/509`) but on the wrong/single lineage.
- OUT: same-candle dispatch (F-038); a missing Void_F01 branch (the pipe has it); a route-validity/close
  gate (the gates are faithful).

## Next (Session B — pin the create/retain divergence; read-only)

Trace the PIPE lineage backward from the birth candle (aeth 09:58 is the cleanest, non-FX, hooks work) to
find where the pipe MERGES/DROPS the second lineage — i.e., the upstream candle where the monolith splits a
new track (the cap→magroute/F02-RR transition that the monolith keeps separate) but the pipe keeps one
track. Tooling note: FX pairs (fxbtc/fxeth) have a tz offset (INC-001) that broke the `process_active_tracks`
window hook — use **non-FX** examples (aeth/peth) for the internal tracker trace. The pipe tracker-mutation
hook (Tracker.insert/remove/append, per F-032's `trace_pipe_insert_ops`) is the reliable internal probe;
the monolith side needs ONE serial `Explore`-agent trace (OOM; PrepCap/`xlabels[cData]`+`os._exit`).
Then Session C = smallest faithful fix with crossnum-0/peth-100 gates + revert-on-regression.
