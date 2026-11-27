# Phase-4 Strategy — First-300-Row Exact Match (main_crypto ⇄ reference_main_crypto)

> Goal: **row-by-row 100% match of the first 300 emitted tracker rows**, per pair, all 6 pairs,
> on identical cold-start input — then extend the window. Never speculative (R5 + systematic-debugging);
> reference is READ-ONLY (wrap, never edit, R3/R13); re-derive from reference, remove compensating
> patches as their upstream causes are fixed (Option B).

## Why first-300 first

Divergence **compounds over the month** (full-May 5-col ≈ 45%; first-300 cold-start ≈ 83–100%, F-012).
The earliest rows are where track population hasn't yet drifted, so the *first* divergence is the
cleanest root cause. Fix from candle 0 outward; later rows follow once the lineage is correct.

## Pre-flight invariants (already PROVEN — Session 115, keep green)

| Layer | Status | Guard test |
|---|---|---|
| npy input identical (6 pairs) | ✅ sha256 | inline |
| SR lines identical (6 pairs) | ✅ all fields + `_lines` | `test_sr_orginal_main_parity.py` |
| MACD/Signal identical per-candle | ✅ | `test_macd_signal_parity.py` |
| Cross value identical per-candle | ✅ | `test_cross_parity.py` |

These are the safety net: any first-300 divergence is BELOW cross (cycle/route/track layer).

## The comparison harness (build: `compare_first300.py`)

Row-by-row comparator of the first 300 tracker rows, main_crypto vs reference_main_crypto:
1. **Same input**: both run on the identical cold npy slice, same warmup, same SR, same tz mapping.
   - Reuse `ref_capbuy_shim.py` (drives `reference_main_crypto` read-only) and the pipeline runner.
   - **Resolve the tz mapping** between the monolith's internal `xlabels` and the emitted-row display
     time so rows align by candle (the open issue from Session 115).
2. **Compare columns** (full row, not just 5-col): `time, crossnum, MR, TpPdLnum, TpPdLtime, action,
   route, _source`. (Action/route reveal route-flow divergences the 5-col hides — required for true
   "same logic" parity.)
3. **Report the FIRST diverging row** + a context window (±5 rows both sides) + the track id/cycle.

## The fix loop (per first-divergence — MANDATE 1)

For the earliest diverging row:
1. **Reference logic**: read which reference block produces the reference's value (cite `__init__.py:NNN`).
2. **Pipeline logic**: trace which pipeline function/branch produces the pipeline's value.
3. **Dual-run the function**: capture the first diverging internal variable (use a temp trace or the
   shim; reference-internal state via `ref_capbuy_shim.py`).
4. **Fix faithfully**: re-derive the pipeline branch from the reference. Remove compensating patches
   (e.g. the dual-sentinel branch) ONLY once their upstream cause is fixed.
5. **Re-measure first-300**: divergence resolved + no regression (foundation tests stay green;
   first-300 match count goes up).
6. Repeat for the next first-divergence.

## Order of attack

1. **peth** — highest full-month parity (44.7%) and the known dual-sentinel/cap-buy `MSPdL` case is here.
   Validate the loop end-to-end on one pair.
2. **fxbtc** — dormant (5.8%, F-013 zombie). Likely a single early divergence that cascades.
3. **abtc, aeth, fxeth, pbtc** — apply the now-faithful logic; a correct fix should lift several at once
   (aeth/fxeth share ETH underlying).

## Known first root cause (Session 115, fully traced)

`F03 HITv/iv ← MSPdL/CBSPdL ← FO3_STP_DATA ← RR_PdL ← PdLMag@__init__.py:2650 ← cap `C4Buy.Lowest`@:1774 ← cap-buy creation window`.
The pipeline's cap-buy `MSPdL` (running-low) diverges from the monolith's (ref `HITvSTPiv` cases have
`MSPdL > nPdL`; pipeline peth 20:24 has `MSPdL < nPdL`). First-300 fix target #1 = the cap-buy
`Lowest()` window / creation candle.

## Guardrails

- R5/systematic-debugging: **no fix without a confirmed first-divergence root**. No speculative edits.
- R4: never weaken a parity test; if a test encodes a compensating patch (e.g. `test_stp_hit_c5_dual_sentinel`),
  fix the upstream cause first, then update the test to assert the faithful behavior.
- R3/R13: `reference_main_crypto` is read-only — capture its state via `ref_capbuy_shim.py` wrappers only.
- Per session: foundation tests + first-300 comparator before AND after; record counts in PROGRESS.

## Exit criteria

- First 300 rows match 100% (all compared columns) for **all 6 pairs**.
- Then extend the window: 600 → 1200 → full month, repeating the loop on each new first-divergence.

## First-300 baseline (Session 115, `compare_5col_coldstart.py all --limit 300`)

| Pair | 5-col first-300 |  | Field (triple-aligned) | Match% |
|---|---|---|---|---|
| peth | **100.0%** ✅ |  | crossnum | **100.0%** |
| abtc | 95.5% |  | TpPdLtime | 99.4% |
| fxbtc | 90.7% |  | TpPdLnum | 95.8% |
| pbtc | 83.0% |  | **MR** | **89.6%** ← dominant (157 diffs) |
| aeth | 74.7% |  | | |
| fxeth | 71.9% |  | | |

**The entire first-300 gap is MR** (crossnum already 100%). peth is fully matched.

### First-300 first-divergence targets (identified)
- **abtc @ 2025-05-01 02:09 `n1stC`**: ref MR=`MCEND` vs pipe MR=1 (same action "right route",
  MAGROUTE_MAIN) — reference terminates the mag cycle; pipeline keeps counting.
- **fxbtc @ 2025-05-02 05:03 `n1stC`**: ref MR=3 vs pipe MR=1 (same action "MagBuy") — MP 2 steps behind.

⇒ Fix target #1 = **MAGROUTE_MAIN MP-progression / MCEND logic** (`_magroute_main.py` vs reference
`Magroute()` `__init__.py:1086-1671`). The pipeline increments MP slower / fires MCEND later.

## Immediate next 3 steps

1. Build `compare_first300.py` (tz-aligned row-by-row, first-300, reports first divergence + context).
2. Fix the `ref_capbuy_shim.py` tz mapping so reference-internal state aligns to emitted-row time.
3. Run on peth → fix the cap-buy `MSPdL` first-divergence faithfully → re-measure → next divergence.
