# F-075 — Poly golden (reference_static_data_aqsingle) follows the ref1 lineage, NOT ref2 — root cause of the 15-row poly overlap

**Date:** 2026-07-05 (S125-cont8) · **Status:** GROUND-TRUTHED · **Scope:** parity-reference lineage (poly)
**Trigger:** user challenged "warm vs cold can't explain only 15 rows matching if it's a 100% refactor" — correct.

## Root cause (NOT warm-vs-cold, NOT a refactor bug): LINEAGE mismatch for poly
The near-zero poly (peth/pbtc) overlap between new_main_crypto and `reference_static_data_aqsingle` is because the
golden poly data was produced by the **OLDER `reference_main_crypto` (ref1) lineage**, while `new_main_crypto`
refactors the **newer `reference_main_crypto2` (ref2)** — and for POLY pairs ref1 and ref2 emit tracker rows at
genuinely different candles.

## Evidence (peth, 2025-05-03 sample + full month)
| times on 2025-05-03 | first few | ∩ golden |
|---|---|---|
| golden poly_ethusd | 12:34, 12:46, 12:48, 12:50, 13:03, 18:19 | — |
| **main_crypto (ref1)** | 12:34, 12:46, 12:48, 12:50, 13:03, 18:19 | **24/24 (exact)** |
| **new_main_crypto (ref2)** | 07:23, 07:30, 07:40, 08:25 | **0/24** |

- Full month: `main_crypto` (ref1) ∩ golden peth = **2901/3045 (~95%)**; `new_main_crypto` (ref2) ∩ golden = ~104 raw / 15 (time+action).
- **Not a timezone shift:** tested shifts −12h…+12h for new_main_crypto poly vs golden → max overlap only **119** at −3h. No shift aligns them ⇒ genuinely different emission candles, not an offset.
- `new_main_crypto` poly IS byte-exact to ref2 (June peth 1811/1811 0-diff; May peth 2025/2025 identical-to-crash, F-065) ⇒ it faithfully reproduces ref2's poly timing; the difference is ref1≠ref2, not a bug.

## Conclusion
1. `reference_static_data_aqsingle` **poly** = **ref1** (`reference_main_crypto`) output (main_crypto matches it ~95%).
2. `new_main_crypto` = 100% faithful refactor of **ref2** (`reference_main_crypto2`).
3. ref1 vs ref2 differ in poly System-A emission timing → new_main_crypto (ref2) vs golden-poly (ref1) only
   coincidentally shares ~15 rows. **Comparing against the wrong reference for poly**, not a defect.
4. amarkets/fx: ref1 and ref2 emit the same candles (both align with golden ~1800) → the divergence is poly-only.

## Practical implication
- Want the dashboard/output to match `reference_static_data_aqsingle` (ref1 production golden) on poly → use the
  **ref1 refactor (`main_crypto`)** for poly, not `new_main_crypto` (ref2).
- Want ref2 behavior → `new_main_crypto` is correct (100% vs ref2).
The static golden is NOT a valid gate for the ref2 refactor on poly (different reference), independent of F-001.

## Cross-refs
F-074 (static = warm live export) · F-001 (warm/cold) · F-064/F-065 (new_main_crypto vs ref2 100%/faithful) ·
F-072 (golden blend) · INC-001 (poly tz handling) · `docs/SYSTEM-LINEAGE-MAP.md`.
