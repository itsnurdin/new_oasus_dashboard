# F-077 — Fix #2 (guard sort ascending) applied & VERIFIED: May poly now forward, gate intact, +bonus crash eliminated

**Date:** 2026-07-05 (S125-cont10) · **Status:** DONE (fix applied on-disk; new_main_crypto UNTRACKED/G1 — not committed) · **Follows:** F-076

## Fix applied (2 files, both new_main_crypto — manual-commit/G1, on-disk only)
1. `new_main_crypto/…/infrastructure/data_sources/static_npy_ohlc.py::bars()` — added a chronological guard
   `bars.sort(key=lambda b: b["t"])` (ASCENDING). No-op for ascending npy (June + amarkets/fx); fixes the
   DESCENDING May poly npy (F-076). new_main_crypto has no internal reverse, so it needs ascending input.
2. `new_main_crypto/harness/probe_ref_may.py::_build_ohlc()` — poly now `sorted(dict(r)…, key=t, reverse=True)`
   (DESCENDING) so the ref2 engine's internal `main1.py:27 [::-1]` reverses it to ascending → forward. (Old
   `list(raw)[::-1]` assumed ascending npy; broke on descending May poly.)

## Verification (all PASS)
| Check | Result |
|---|---|
| **June gate** — June peth new(fixed) vs `rows_june_v2` (ref2 golden) | **1811/1811, 0 cell-diff = 100% BYTE-EXACT** (fix did NOT break the validated gate) ✅ |
| **vs ref2 (May peth)** — new(fixed) vs ref2(fixed, forward) | **2823/2823, 0 cell-diff = 100% IDENTIK** ✅ |
| **vs ref2 (May pbtc)** — new(fixed) vs ref2(fixed, forward) | **2593/2593, 0 cell-diff = 100% IDENTIK** ✅ |
| **vs static golden (peth)** | 3.4% → **63.1%** (1921/3045) ✅ |
| **vs static golden (pbtc)** | 2.9% → **48.9%** (1711/3497) ✅ |
| **emission direction (May poly)** | BACKWARD → **FORWARD** (2822/2822, 2592/2592) ✅ |

## BONUS discovery — the May "crash" was a SYMPTOM of backward feeding, not an inherent ref2 bug
With forward feeding, `reference_main_crypto2` on May poly runs **clean, NO crash**: peth **2823** rows (was
crash@2026 backward), pbtc **2593** rows (was crash@1892 backward) — "REFERENCE OK". F-065's "ref2 crashes
mid-May on 4 pairs" was caused by processing the DESCENDING npy BACKWARD (the F-061 sites `:1287`/`:363` hit on
reversed data). Fed forward, ref2 completes the full month. new_main_crypto matches it exactly (0 cell-diff,
same 2823/2593 counts). ⇒ May poly is now FULL-MONTH byte-identical new==ref2, not just "identical-to-crash".

## Interpretation
- The ~37%/51% residual vs static golden is the genuine warm(live)-vs-cold gap (F-074/F-001), no longer ordering.
- "100% code refactor vs reference_main_crypto2" holds AND is now stronger on May poly (full-month, no crash).
- Root defect was upstream input ordering (F-076); the guard sort is the durable fix (safe for all other data).

## Not committed
new_main_crypto is manual-commit (G1) — the 2 file edits are applied on-disk (verified) but NOT git-committed.
Dashboard `rows_may_new` peth/pbtc updated to the fixed forward output (:3000 now shows corrected May poly).

## Cross-refs
F-076 (root cause) · F-074/F-075 (static=warm/lineage) · F-065 (now amended: May crash = backward artifact) ·
F-064 (June gate) · F-001 (warm/cold).
