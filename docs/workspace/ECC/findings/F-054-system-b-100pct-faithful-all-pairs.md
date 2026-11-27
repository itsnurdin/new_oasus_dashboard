# F-054 — System B is 100% faithful to the monolith on ALL 6 pairs (cMR-id residual RESOLVED)

**Status:** ✅ LANDMARK, ground-truthed (S121 Phase D/E). Production engine unchanged; gates green.
**Repo:** main_aqsingle (System B). Closes the F-048→F-053 investigation arc + the F-051 cMR-id residual.

## The result
Under the cold oracle with (a) the **flip** (B26.1 `checkActiveMRMC` gate matched to June) and (b) the
**authentic-OA feed** (F-053), System B reproduces the monolith **100.00% — exact-row, every field, every
zone — on ALL 6 pairs / 3 platforms** (each 9964/9964 AQlogic calls):

| Pair | platform | flip+authOA exact-row | fields < 100% |
|---|---|---|---|
| peth | poly | **100.00%** | none |
| pbtc | poly | **100.00%** | none |
| aeth | amarkets | **100.00%** | none |
| abtc | amarkets | **100.00%** | none |
| fxeth | fx | **100.00%** | none |
| fxbtc | fx | **100.00%** | none |

(All zones Z0/Z1/Z1.1/Z3/Z6 + None = 100%; all fields cCycle/cMR-id/cMC-id/DomainName/GTAtype/Xpip/
VA0num/VA1num/VA2num/SVAcnt/MRFlag = 100%.)

## What this proves
**System B's logic is 100% faithful to the monolith.** The ONLY differences between System B and the cold
(June) monolith are the two documented, deliberate ones:
1. **The B26.1 `checkActiveMRMC` gate** (`is not None` vs June truthiness on `cMR-id` falsy). System B keeps
   `is not None` = faithful to the **April golden CSVs** (D-007; S65 proved truthiness craters golden parity
   100%→29%). The flip matches it — and once matched, everything is 100%.
2. **`mc_id`/`cMC-id` uuid (F-010) + in-memory `inf`↔`None` (F-041)** — excluded by the documented sanitizer.

Nothing else diverges. The cluster (Z1/Z1.1/Z3 + SVAcnt) gap was 100% the B26.1 gate drift (F-052); the
ETH-pair Z0 `cMR-id` residual (F-051) and the fxeth `VA0num`/`MRFlag.cMR` catch (F-053) were BOTH the same
**harness OA-reconstruction artifact** (`proc["OA"]` always non-None vs monolith `order.OA()` can be None),
resolved by feeding authentic OA. **None were System B bugs.**

## The cMR-id residual (this session's target) — RESOLVED
F-051's Z0 `cMR-id` residual (peth Z0 79.6% under flip) is GONE: peth flip+authOA Z0 = **100%**, cMR-id =
**100%**. It was spurious TP-path locks driven by the reconstructed always-non-None OA (the same root as the
fxeth catch). With authentic OA the engine's lock/`init_ccycle` gating matches the monolith exactly.

## The gate (durable)
`test_feed_compare_multipair.py` now asserts, per pair, **overall exact-row ≥ 99.5% (=100%) AND HARD fields
= 100%** under flip+authentic-OA → **12 passed** (6 pairs × 2). The peth standing guard (`is not None`,
no flip) stays 14/14 (the version-drift FLOOR view). Production engine unchanged throughout (the
`_MRMC_GATE_TRUTHINESS` toggle defaults False = `is not None`; the OA fix is harness-only).

## Discipline note
Across F-048→F-054, **7 wrong-fixes were avoided** (Zone02Check:921, FirstAOFrAHit-direct, match_ao_ts/oaoc,
the June-truthiness flip = S65 regression, the cascade-mislabeled Xpip/VA1 "genuine", the fxeth catch as a
"B bug", the cMR-id residual as a "B bug"). Every one traced to root and correctly classified as
version-drift or harness-artifact — never mis-patched into the production engine. **This is the disciplined
result: the System-B port is faithful; the apparent gaps were the measurement (June monolith) and the
harness feed (OA reconstruction), not the code.**

## FULL-STATE verification (S121-cont22): not just 12 fields — ALL state fields
Expanded the cold-compare from the 12 output fields to **EVERY common leaf state field** (~71 paths:
PreTotal/PostTotal, MaxCapAQSingle, Fpfa.{NV,IsoSafe,AQnum,Fpcnt}, vGVAFlag, route.{type,times}, FrA,
DomainAQ.{eGVA,GhostFlg,FSP,…}, lockoutSingle, GTA, MCEPre/PostZone, VA2Flag, SingleType, …) via a generic
`_leaves()` walk (uuid-prefix + inf-sanitizer exclusions). **Result: peth 698177/698177 = 100% (every
field × every candle), `below100={}`; all 6 pairs PASS the new `test_flip_corrected_all_state_fields_100pct`
(gate now 18 passed = 6 pairs × overall+all-state+HARD).** Only engine-only paths: `MCMR`/`MCMRByKey`
(LEVER-1) + `AQcnt.ShadowVoidFraAO` (B-specific) — not in the monolith's AQglobal; **zero mono-only paths.**
So System B reproduces the monolith's FULL internal state, not merely the output fields.

## Bottom line for the System-B refactor
**System B (`main_aqsingle`) is a faithful, 100%-verified port of `aqsingle.py`'s deterministic core**
across all 6 pairs / 3 platforms. The honest D-007 "three numbers": (b) cold B-vs-monolith faithfulness is
now **100% (flip+authentic-OA)**; (a) warm-CSV diagnostic stays ~46–68% (uuid+warm-EMA, irreproducible);
(c) live A→B remains capped by System A (Blocker #1). The refactor's faithfulness question is answered.
