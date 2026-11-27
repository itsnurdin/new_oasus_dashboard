# F-021 — Remaining 5-col divergence root map (workflow audit, Session 117)

**Status:** AUDITED + QUANTIFIED (Session 117, read-only multi-agent workflow `f020-divergence-audit`,
13 agents). Buckets EVERY remaining 5-col diff across all 6 pairs (first ~300 ref rows, triple-key
align) and adversarially verifies each. **Zero F-020 tags overturned; zero "other roots" reclassified
into F-020** — the classification is clean.

## Headline numbers

- **191** total 5-col (row,field) diffs across the 6 pairs (aligned rows only).
- **79 (41%)** are genuine **F-020** history close-combine (see [[F-020-history-close-combine-table-assembly-port]]).
- **112 (59%)** are NOT F-020 — five distinct residual roots below.

**F-020 is the largest single mechanism and the cleanest to fix, but it is a MILESTONE, not the
finish line.** Expected post-port (faithful, zero regression): **191→112 diffs**, with wildly uneven
per-pair payoff:

| Pair | diffs now | F-020 | residual after F-020 |
|------|----------:|------:|---------------------:|
| abtc | 12 | 11 | **1**  (→ ~99%) |
| aeth | 66 | 43 | **23** (~65% of its diffs closed) |
| peth | 0  | 0  | 0 (already 100%; only R-D, alignment-only) |
| pbtc | 39 | 10 | **29** |
| fxbtc| 27 | 8  | **19** |
| fxeth| 47 | 7  | **40** |

⇒ F-020 nearly finishes **abtc**, strongly helps **aeth**, and **barely moves fxeth/pbtc/fxbtc**.

## The real cap = R-A (bigger than F-020)

**R-A — Upstream MC/MR-progression & cross-depth divergence (~75 diffs, dominant).** The pipe lands
on a different/lagging MC track; the route's OWN MR counter runs off by a whole step. Proven NOT a
combine: no-close route rows carry the diff, and `EntryType` suffix == MR on both sides (e.g. ref
`BA(o)-3`/MR3 vs pipe `BA(o)-2`/MR2). All MC_ids differ ref vs pipe. This is the **System-A
track-creation / cross-detection timing** family (consistent with F-012 magroute negative-cross-hit
misclassification + F-013 track-machinery dormancy, and the standing note "System B parity is CAPPED
by System A track-creation timing").
- aeth: 09:16 block (missing fresh MC `b5087fb2`; missed 08:34 MCEND ← missed 07:16 MR2END), 10:42, 13:21, 07:26, 16:03.
- pbtc: fork#1 02:26/11:33/12:08/12:09/13:45; fork#2 14:22/14:34/15:26 (independent MCs, divergent crossnum).
- fxeth: ~25 diffs, the 00:51-seeded MR-drift run (01:10, 01:22, 08:58, 08:59, 09:11, 09:28, 09:35, …).
- fxbtc: the entire 14:53–19:40 block on track `9b18c9ca` (ref) vs `d53115f8` (pipe), incl. 19:40 MCEND/MR2END terminal — triggered by R-C at 16:12.

**R-B — TpPdL companion carry-through gap (~9 diffs).** Non-close trailing companion row: ref copies
the route's TpPdLnum, pipe leaves it blank (`ref=value / pipe=None` — INVERSE of F-020). pbtc 06:32,
09:41; fxeth 07:05, 08:05, 08:43, 12:58, 02:15, 06:19.

**R-C — STP-hit path divergence HITivSTPv vs HITivSTPiv (~5 diffs).** Pipe takes the inverse hit
condition and never terminalizes; ref reaches MR1END/MR2END/MCEND. fxeth 06:14, 21:52, 06:34;
fxbtc 14:53, 16:12 (16:12 triggers the whole fxbtc R-A block). Related to F-014 STP-hit family.

**R-D — Action-label construction (1 diff, alignment-only).** peth 20:24: ref `HITvSTPiv,TPRMS` vs
pipe `HITivSTPiv` — flipped TP-marker spelling + dropped `,TPRMS` suffix. All 5 parity FIELDS match;
only the (time,crossnum,action) alignment key breaks. Corpus: pipe emits 0× `HITivSTPiv,TPRMS` / 51×
bare. **peth is genuinely 100% on the 5 fields** — this is a harness-alignment artifact, possibly a
quick faithful fix to the action string (add `,TPRMS`, fix HITv/HITiv spelling on -1stC HITvSTPiv rows).

**R-E — Close-row placement/shape (F02RMS open-companion), inverse of F-020 (~2 diffs).** Pipe
materializes/duplicates a synthetic `SA(c)` close row that nulls TpPdL where ref keeps the route
continuation value (`ref=6a / pipe=None`). abtc 07:53, fxbtc 07:53.

## Recommendation (from the audit)

1. **GO on F-020** — largest single bucket (41%), zero false positives, documented mechanism,
   independent of R-A..R-E (won't regress them). Locks abtc≈99% + strong aeth. Guard strictly to
   "reference has a coincident close" so the inverse-direction lookalikes (R-B/R-E) and peth aren't
   regressed. Regression-test the MCMR→terminal mapping (fxbtc 03:14 shows it's sensitive to an
   upstream off-by-one MCMR count).
2. **Then R-A is the true cap** for fxeth/pbtc/fxbtc — the System-A cross-depth / MC-fork / track-
   creation timing family (F-012/F-013/F-014 lineage). This is the larger, harder front and must be
   chased to reach 100% on those three pairs.
3. R-C feeds R-A (STP-hit decision drives the fork) — fixing R-C may collapse big chunks of R-A on
   fxbtc/fxeth; investigate R-C early when attacking R-A.
4. R-B, R-D, R-E are small/isolated — opportunistic fixes.

## Caveat

Numbers are first ~300 ref rows/pair, triple-key aligned; unaligned rows (64 aeth / 61 fxeth / 23
abtc) are counted missing, not as diffs, so full-run diff counts are higher and R-D-type alignment
breaks are under-counted. The 41% is a reduction over aligned 5-col diffs in this window.
