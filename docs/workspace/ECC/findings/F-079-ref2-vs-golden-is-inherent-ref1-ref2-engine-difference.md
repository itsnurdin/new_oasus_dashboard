# F-079 — DEEP ANALYSIS: ref2-vs-golden gap is the inherent ref1↔ref2 engine difference (NOT a bug/missing-logic)

**Date:** 2026-07-05 (S125-cont12) · **Status:** GROUND-TRUTHED · **Scope:** characterize ref2 vs golden divergence
**Trigger:** user asked deep analysis of why ref2 differs so much from the golden (ref1 ~91-100%) — bug/missing logic?

## Context
The golden `reference_static_data_aqsingle` = **ref1 (reference_main_crypto) output** (F-078). So "ref2 vs golden"
= comparing reference_main_crypto2 against reference_main_crypto's output — TWO DIFFERENT reference engines
(~67% similar, both READ-ONLY golden specs). The gap is characterized per-column below (peth, 2399 aligned rows).

## Concrete per-column characterization (ref2 vs golden=ref1)
| col | % differ | NATURE of the difference (sampled) |
|---|---|---|
| **aqnum** | 53% | ref2 emits RAW 2-decimal (-0.18, 8.69); golden applies `round_up_two_decimals` = ceil→1dp (-0.1, 8.7). **PROVEN: golden == ceil(ref2*10)/10 on 92.7% of both-value rows (572/617).** ⇒ ref1's aqsingle.py rounds AQnum; ref2's inline AQ does NOT. |
| **aqgtatype** | 82% | ref2 uses a DIFFERENT label vocabulary ('GVA-ResetPost','fpfa-lt5','sva-Fpfa') vs ref1 ('Invalid VA0',…). Different AQ classification logic + emission candles. |
| **tppdlnum** | 37% | ref2 emits cycle-like codes ('C5') where golden has TpPdL numbers ('6a') — different column SEMANTICS. |
| **mr** | 16% | ref2 off-by-one / different MR counting ('1' vs '2', 'MR1END' vs 'MR2END'). |

## Conclusion — NO refactor bug/missing-logic; it's inherent ref1↔ref2 design divergence
- ref1 (`reference_main_crypto`, standalone `aqsingle.py` System B) and ref2 (`reference_main_crypto2`, inline AQ
  System B) are the workspace's TWO reference monoliths, only ~67% similar. Their System B genuinely differs:
  AQnum rounding (ref1 ceil-1dp vs ref2 raw), GTA-type labels, tppdlnum semantics, MR counting.
- Since the golden IS ref1, ref2 diverging from it is EXPECTED (different, newer engine version) — NOT a bug,
  NOT missing logic in any refactor. Neither engine is "wrong"; they are different product versions.
- `new_main_crypto` faithfully reproduces ref2 100% (F-064/F-077), so it correctly inherits ref2's design
  (incl. raw AQnum, ref2 labels). It matches the golden less than ref1 simply because it refactors ref2, not ref1.

## The ONLY actual bug found in the whole investigation
The May poly npy DESCENDING → processed-backward ordering (F-076), which was FIXED (F-077): guard-sort ascending;
new==ref2 stayed 100% (peth 2823/2823, pbtc 2593/2593), June gate byte-exact, static-golden 3%→63%/49%, and the
"May crash" was eliminated. Everything ELSE (aqnum/aqgtatype/tppdl/mr divergence vs golden) is inherent ref1↔ref2.

## Practical
- Match the golden csv → use the **ref1 lineage** (`main_crypto` + `main_aqsingle`/`new_main_aqsingle`): ref1 vs
  golden = 91-100% (peth 100%).
- Want ref2/SERVER behavior → `new_main_crypto` (100% ref2).

## Cross-refs
F-078 (golden=ref1) · F-076/F-077 (poly order bug+fix) · F-074 (warm export) · F-001 (warm/cold) ·
`docs/SYSTEM-LINEAGE-MAP.md` (ref1↔ref2 ~67% similar).
