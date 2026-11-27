# F-076 — ROOT CAUSE of poly ~3% match: May poly npy stored DESCENDING → processed BACKWARD in time

**Date:** 2026-07-05 (S125-cont9) · **Status:** GROUND-TRUTHED (decisive test) · **Scope:** input-data ordering (poly, May)
**Trigger:** user asked for deep analysis of why poly only ~3% vs static golden while new_main_crypto=100% vs ref2 — bug/issue?

## Root cause (a real DATA-ORDERING issue, NOT a System-A/B logic bug)
The May poly npy files are stored **DESCENDING** (newest-first), inconsistent with every other input:

| npy | order |
|---|---|
| amarkets/fx May (aeth/abtc/fxeth/fxbtc) | ASCENDING |
| **poly May (peth/pbtc)** | **DESCENDING** (first=2025-06-08, last=2025-05-02) |
| poly June (peth/pbtc) | ASCENDING |
| all June | ASCENDING |

new_main_crypto's poly ingestion does NOT normalize order: `static_npy_ohlc.bars()` passes poly through
("Native ascending dicts — pass through" — assumption WRONG for May), and `pipeline.prepare()` does NOT sort by
time. ⇒ May poly is processed **BACKWARD in time** → cross/EMA/cycle detection runs on reversed data → garbage
alignment vs the (forward-processed) static golden.

## Evidence
1. **Emission direction (new_main_crypto May):** aeth/abtc/fxeth/fxbtc = 100% FORWARD (0 backward steps);
   **peth = 1686 backward vs 550 forward steps; pbtc = 1607 backward vs 516** → poly processed BACKWARD.
2. **DECISIVE TEST** — reverse May poly npy to ascending (SortedAscProvider), rerun new_main_crypto peth (aq=True,
   full engine, 53371 candles, no crash): emission → 2822/2822 FORWARD; static-golden overlap
   **3.4% → 63.1%** (104 → 1921 / 3045 rows). ~18× improvement from the ordering fix ALONE.
3. June poly npy is ASCENDING → processed forward → June = 100% (why June never showed this).

## Why it did NOT break the ref2 gate (new_main_crypto still 100% faithful)
Both paths feed the SAME descending May-poly npy and process it backward identically:
- ref2 (probe_ref_may harness): descending npy → `_build_ohlc [::-1]` → ascending → engine `main1.py:27 [::-1]`
  → descending → processes backward.
- new_main_crypto: descending npy → provider pass-through → (no reverse, no sort) → processes backward.
⇒ new_main_crypto == ref2 (100% cell-diff=0) for May poly — BOTH backward. The refactor is faithful to ref2;
the ordering defect is UPSTREAM (input data), affecting both engines the same way. The "100% refactor vs ref2"
claim is intact; the May-poly OUTPUT is simply mis-ordered at the source.

## Classification
- **NOT** a System-A or System-B logic bug, **NOT** missing detection logic.
- **IS** an input-data ordering inconsistency (May poly npy descending) + **missing normalization** (no
  chronological sort guard on ingestion). L-006 documents "feed poly DESCENDING because the engine `[::-1]`
  reverses" — but new_main_crypto has NO internal `[::-1]`, so it needs ASCENDING; the May poly npy (descending)
  violates that, while June poly npy (ascending) satisfies it.

## Fix options (not applied — new_main_crypto is manual-commit, G1)
1. Regenerate/normalize the May poly npy to ASCENDING (match June poly + amarkets/fx), OR
2. Add a chronological-sort guard in `StaticNpyOHLCProvider.bars()` / `pipeline.prepare()` (sort ascending by `t`).
Either lifts May-poly static-golden overlap 3.4%→63.1%. Residual ~37% is the genuine warm(live)-vs-cold gap (F-074/F-001).

## Cross-refs
F-074 (static=warm live export) · F-075 (poly golden lineage) · F-001 (warm/cold) · F-064/F-065 (ref2 gate) ·
L-006 (poly feed order) · `docs/main_crypto/new_main_crypto/TROUBLESHOOTING.md`.
