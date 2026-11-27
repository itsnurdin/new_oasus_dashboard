# F-066 — Fresh System-A parity: main_crypto vs reference_main_crypto (S124, full-month May-2025)

**Date:** 2026-07-03 · **Track:** `main_crypto` (System A of the OLDER `reference_main_crypto`) · **Status:** MEASURED
**Trigger:** user asked to measure main_crypto System-A parity vs `reference_main_crypto` now.
**Harness (canonical):** `main_crypto/tests/compare_5col_coldstart.py all --limit 5000`.

## Scope (L-157 compliant)
- **Dataset:** FULL May-2025 static npy, all reference rows per pair (`--limit 5000`).
- **Comparison:** main_crypto (`rows/{pair}_may2025_rows.csv`, engine run 2026-06-28) vs
  `reference_main_crypto` (`rows/{pair}_orginal_main.csv`, 2026-06-14).
- **Columns:** `time, crossnum, MR, TpPdLnum, TpPdLtime` (5-col). Align triple-key `(time,crossnum,action)`.
- **Exclusions:** AQ-pass rows (AQlogicAC/AO — System B scope, F-020/F-026) dropped; MC_id (uuid, F-010) excluded.
- Track is **frozen since 2026-06-30** (superseded by new_main_crypto) — numbers reflect the current committed engine.

## Result — per pair (full month)
| Pair | Time% (coverage) | Triple% | 5col% | TC% | NoTime |
|------|------|------|------|------|------|
| aeth | 95.5% | 85.2% | 88.7% | 81.1% | 185 |
| abtc | 95.3% | 86.8% | 91.9% | 85.1% | 170 |
| peth | 95.3% | 82.7% | 87.1% | 77.2% | 208 |
| pbtc | 94.7% | 87.6% | 95.5% | 89.4% | 203 |
| fxeth | 93.9% | 80.0% | 89.3% | 77.5% | 268 |
| fxbtc | 94.6% | 91.2% | 98.4% | 95.5% | 191 |

## Result — global field divergences (triple-aligned rows)
| Field | Diffs | Total | Match% |
|-------|-------|-------|--------|
| crossnum | 0 | 15435 | **100.0%** |
| TpPdLtime | 647 | 15435 | 95.8% |
| TpPdLnum | 908 | 15435 | 94.1% |
| MR | 674 | 10158 | 93.4% |

## Interpretation
- **crossnum = 100%** — cross detection (the parity keystone) is exact.
- Residual: MR ~93.4%, TpPdL ~94–96% field-level; per-pair 5col 87–98%. Plus ~5% coverage gap (`NoTime` =
  ref rows main_crypto never emits — mostly missing route rows May 4–31, F-035 track-creation timing).
- **NOT 100%.** Gaps classified into F-012/F-026/F-029/F-035/F-036 (multi-session cycle-engine work, paused).
- Contrast: `new_main_crypto` vs `reference_main_crypto2` = **100%/6** (F-064) — a DIFFERENT, newer reference
  (~67% similar), and a more mature refactor.

## Methodology note (caught a false measurement)
An ad-hoc comparison first reported MR 0.0% — a false alarm caused by reading lowercase `mr` from the reference
CSV whose column is capitalized `MR` (both files share the capitalized schema). The canonical
`compare_5col_coldstart.py` (which handles the schema + AQ-pass exclusion) is the correct tool. (L-157: a
parity number without validated methodology is misleading.)

## Cross-refs
`docs/SYSTEM-LINEAGE-MAP.md` · F-035 · F-026 · F-020 · F-010 · F-001 · F-064 · L-157 · L-193.
