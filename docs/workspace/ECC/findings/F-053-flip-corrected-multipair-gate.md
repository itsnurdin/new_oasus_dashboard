# F-053 — Flip-corrected multi-pair cold gate (built + GREEN 6/6) + its first catch (fxeth) RESOLVED

**Status:** ✅ built, validated, committed; **gate 6/6 PASS** (S121 Phase D). The "first catch" (fxeth)
was traced to a HARNESS feed-authenticity gap (not a System B bug) and FIXED — see RESOLUTION below.
Production engine unchanged. **Repo:** main_aqsingle (System B). Test: `tests/test_feed_compare_multipair.py`.
(NOTE: the §middle sections below are the chronological investigation — superseded by RESOLUTION.)

## What it is + why
The single-pair peth gate (`test_feed_compare_parity`) can't generalize: vs the JUNE monolith, the B26.1
`checkActiveMRMC` drift depresses HARD `SVAcnt` on the other 5 pairs (peth happens to match). The
flip-corrected gate sets a TEST-ONLY toggle `ZoneProcessor._MRMC_GATE_TRUTHINESS=True` (via
`run_feed_compare(pair, mrmc_truthiness=True)`) so System B uses the June gate — neutralizing the documented
drift so only System B's LOGIC faithfulness is measured. **Under it, the HARD fields must = 100% on EVERY
pair.** Production keeps `is not None` (default False; D-007 — never ship truthiness, S65: golden 100%→29%).

**Mechanism (production-safe):** `check_active_mrmc` computes `_gate = bool(stored_mr) if _MRMC_GATE_TRUTHINESS
else (stored_mr is not None)` and uses `_gate` at the 4 cMR-id gate sites. Default False ⇒ identical to the
prior `is not None`. Verified no-op: consumers 546 pass + zone 91 pass + cold gate 14/14 + integrity 47/47.

## Result: 5 PASS, 1 catch (gate ran all 6 in 93s, no OOM)
| Pair | flip-corrected HARD | |
|---|---|---|
| peth, pbtc, aeth, abtc, fxbtc | **all HARD = 100%** | PASS (SVAcnt etc. → 100% once gate matched) |
| **fxeth** | **`AQcnt.VA0num` = `MRFlag.cMR` = 86.5%** (8621/9964) | **CATCH → xfail** |

## The catch (fxeth) — genuine non-gate divergence
With the gate matched to June, fxeth still diverges on TWO HARD fields — `AQcnt.VA0num` and `MRFlag.cMR`,
co-failing on the **same ~1343 candles** (8621/9964 = 86.5%). This is NOT the B26.1 `checkActiveMRMC` gate
drift (that's neutralized). It is either (a) a **genuine fx-specific System B bug**, or (b) an **additional
April-vs-June drift facet** (e.g. another lock/MRFlag lifecycle difference) — undetermined. The peth-only
gate could NEVER see this (peth passes). **This is exactly what the multi-pair gate is for.**

Marked `xfail(strict=False)` (documented) so the gate is GREEN (5 pass + 1 xfail) and the catch is tracked;
it goes XPASS when fixed → prompts un-xfailing.

## Next (the catch's follow-up — §4 loop)
Classify the fxeth `VA0num`/`MRFlag.cMR` co-failure: pin the earliest diverging candle (under the flip),
diff `VAProcessor` VA0 + the `MRFlag.cMR` SET vs spec at that candle (authentic inputs). If genuine bug →
TDD + faithful fix → the fxeth xfail turns XPASS. If additional drift → document + relabel (per-pair FLOOR).
VA0num+MRFlag.cMR co-failing points at the cMR/MRFlag lock lifecycle (F-043 family) on the fx platform.

## Wired
Added to the System-B test ladder (`.claude/rules/testing.md`): the multi-pair gate runs all 6 (~93s; solo
`-k <pair>` if OOM). The peth gate stays the fast standing guard (~16s).

## The catch — ROOT PINNED (§4 step 1-2, S121-cont19): spurious cCycle Z0→Z1 at fxeth idx 1485
Earliest fxeth VA0num divergence UNDER THE FLIP = **idx 1485 (05-02 01:06, Z0, TP, cMP=1/lMP=0)**:
```
1478-1484 (AO):  both cCycle=Z0, VA0=0, cMR=None, Xpip=None   (match)
1485 (TP):  ENGINE cCycle=Z1, VA0=0, MRFlag.cMR=None  ║  MONOLITH cCycle=Z0, VA0=None, cMR=0
```
**Root = a cCycle divergence (engine→Z1, monolith→Z0)** that CASCADES to VA0num + MRFlag.cMR (the Z0
Zone02Check `:913` branch sets both; the engine, now in Z1, skips it). NOT the checkActiveMRMC gate
(matched under the flip).

**The puzzle (narrowed, not yet closed):** the engine's `init_ccycle` (`va_processor.py:154`) is a faithful
port of spec `AQSingleCycleCheck:519` (`cCycle in GVAZone AND PostZone AND Xpip is None → Z1`), and the
CALL gating matches (engine: `oa_data not None …`; monolith `:1994`: `if process_orders['OA'] != None`).
With identical (cCycle=Z0, PostZone, Xpip=None) BOTH should fire `:519` → Z1 — yet the monolith stays Z0.
So a SUBTLE mid-candle difference makes the monolith not transition: most likely (a) the monolith's
`CurrentZone`/`Xpip` at the `:519` eval differs from the post-candle snapshot, or (b) a later process_data
step overrides cCycle back to Z0 (an override the engine lacks). **NEXT (§4 step 3): mid-candle trace at
1485 of OA/FOA, CurrentZone, Xpip at the transition eval + whether a later step re-sets cCycle** → then a
faithful fix (gated to NOT regress the 5 passing pairs — init_ccycle/cCycle is high-blast-radius).
Classification: GENUINE non-gate divergence (cold oracle = authentic TPAction); fx-platform-specific.

## RESOLUTION (S121-cont20): the fxeth catch was a HARNESS artifact — FIXED; all 6 pass
The §4 trace pinned the engine cCycle Z0→Z1 at idx 1485 to the `init_ccycle` OA-gate. Root: the cold
harness RECONSTRUCTED `proc["OA"]` as ALWAYS non-None (when tp/orders present), but the monolith's
`process_orders["OA"] = order.OA()` (aqsingle.py:198-207) CAN be None. So the engine's gate fired Z0→Z1
where the monolith's authentic OA=None skipped it → the VA0num/MRFlag.cMR divergence. **NOT a System B bug
— a harness feed-reconstruction gap (cold-oracle authenticity).** FIX (harness-only): wrap `process_order`
to capture the authentic OA-None decision + honor it in `proc`. **Result: multi-pair gate 6/6 PASS** (fxeth
un-xfailed); peth standing gate 14/14; production engine UNCHANGED. **System B is faithful on all 6 pairs /
3 platforms** (modulo the documented B26.1 gate choice). Also tightens all cold-oracle numbers (removes the
spurious init_ccycle transitions). 6 wrong-fixes avoided + this catch correctly classified as harness, not B.

## Bottom line
The flip-corrected multi-pair gate is the durable mechanism to gate System B faithfulness across all 6
pairs independent of the B26.1 gate drift. It is GREEN and on its first run **found a genuine fxeth
divergence (VA0num/MRFlag.cMR)** the peth-only gate was blind to — the concrete next bug to classify/fix.
