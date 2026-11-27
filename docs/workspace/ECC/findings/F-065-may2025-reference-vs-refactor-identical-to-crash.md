# F-065 — May-2025 held-out: new_main_crypto reproduces reference_main_crypto2 EXACTLY up to the reference's own crash (fresh re-run confirms F-061)

**Date:** 2026-07-03 · **System:** A+B fused (`new_main_crypto`, aq=True) vs `reference_main_crypto2` · **Status:** GROUND-TRUTHED
**Dataset:** May 2025 static npy (`output_ohlc_{pair}_may.npy`) — HELD-OUT (refactor was only tuned on June).
**Method:** reference via `harness/probe_ref_may.py` (monkeypatch, reference unedited G2) → `rows_may_ref/`;
refactor via `harness/gen_new_dashboard_csv.py --emit <pair> --month may` → `rows_may_new/`; row-index-aligned
cell compare excluding uuid MC_id (`scratchpad/may_compare.py`). Confirmed by a dynamic Sonnet workflow AND a
direct re-diff.

## Result matrix (May 2025, all 6 pairs)

| Pair | reference | refactor | rows identical (pre-crash) | refactor-only tail | verdict |
|------|-----------|----------|-----------------------------|--------------------|---------|
| aeth  | OK 2803 | OK 2803 | **2803 / 2803 (all)** | 0 | ✅ FULL byte-identical (0 cell-diff) |
| fxeth | OK 2696 | OK 2696 | **2696 / 2696 (all)** | 0 | ✅ FULL byte-identical (0 cell-diff) |
| abtc  | CRASH @row 2339 | runs → 2623 | **2338 / 2338** | 284 | ✅ identical-to-crash |
| fxbtc | CRASH @row 2350 | runs → 2652 | **2349 / 2349** | 302 | ✅ identical-to-crash |
| peth  | CRASH @row 2026 | runs → 2237 | **2025 / 2025** | 211 | ✅ identical-to-crash * |
| pbtc  | CRASH @row 1892 | runs → 2124 | **1891 / 1891** | 232 | ✅ identical-to-crash * |

- **aeth + fxeth:** the guarded branches never fire → the refactor is **byte-for-byte identical** to the
  reference for the whole month (0 cell-diff over all 16 common columns, MC_id excluded).
- **abtc/fxbtc/peth/pbtc:** `reference_main_crypto2` CRASHES mid-month on its OWN latent May bugs (F-061:
  Magroute `magroute=None` @ `:1287`; F02RRTrack empty-list `[0]` @ `:363/375`). Every row the reference
  produced BEFORE dying matches the refactor **exactly**. The only "diff" the mechanical index-aligned diff
  reports is the **single crash-boundary row**: the reference's last row is a half-written crash STUB (only
  time/open/close/cross populated, all detection fields empty), while the refactor — not crashing (D-013/D-015
  guards) — has already advanced to the next real candle. Re-diffing rows `0..(N-2)` gives **0 diffs** on all 4.
- The refactor's `beyond_crash` tail (211–302 rows) is a documented **parity-safe guarded continuation** with
  **NO reference ground-truth** (the reference is dead there) — do NOT claim byte-faithfulness beyond the crash.

## Conclusion

The port reproduces `reference_main_crypto2` **exactly on every row the reference emitted**, on out-of-sample
May data: 2/6 full-month byte-identical; 4/6 identical up to the reference's own latent-bug crash. This
re-confirms **F-061** from a fresh run — the refactor is faithful (identical output where the reference runs,
faithful-up-to-crash where the reference dies of its own bugs).

## Secondary observation (NOT fixed — new_main_crypto is manual-commit, G1)

On a FRESH regen (2026-07-03), pbtc + peth now **crash** in the refactor at `new_main_crypto/domain/routes/
mag_route.py:671` — `EntryLogType(magroute["AQ"] if 'AQ' in magroute else None, …)` with `magroute=None` →
`TypeError: argument of type 'NoneType' is not iterable`. This is a THIRD latent unguarded site (beyond the
D-013 `f02_f03` and D-015 `mag_route:513` guards), reached only in the **beyond-reference-crash** region
(unvalidated anyway). abtc/fxbtc regen fresh fine; aeth/fxeth unaffected. The pbtc/peth compare above therefore
used the last successfully-generated refactor output (2026-06-29); their pre-crash identical-to-reference match
(1891/2025 rows) is unaffected (those rows precede the crash region). The whole `new_main_crypto/` tree is
untracked (G1, nothing committed) — this `:671` site is flagged for the engine owner, not fixed here.

## Dashboard

Refactor May output (`rows_may_new/`, all 6 pairs) pushed to `localhost:3000` (backend :8000,
`PIPELINE_ROWS_DIR=rows_may_new`), incl. the `AQGTAtype`/`DomainName` columns. LOCAL only.

## Cross-refs

F-061 · F-064 · D-013 · D-015 · L-202 · `docs/main_crypto/new_main_crypto/DECISIONS.md` (D-013/D-015).

## RE-VERIFIED 2026-07-05 (S125-cont6) — comprehensive cell-level re-check (both months)
User asked to re-confirm new_main_crypto (aq=True = System A + `new_main_crypto/aq/` System B) vs
`reference_main_crypto2` for May AND June. Fresh full-column cell diff (ALL rows, not just tracker rows;
MC_id uuid excluded), tool `<scratch>/comprehensive_nmc_vs_ref2.py`:
- **JUNE: 0 cell-diff / 0 extra rows on ALL 6 pairs → FULL byte-identical.**
- **MAY:** aeth/fxeth **0 cell-diff / 0 extra = FULL byte-identical**; abtc/peth/pbtc/fxbtc **exactly 11 cell-diffs
  = the SINGLE crash-boundary stub row** (excluding it → **0 diffs**), + a guarded refactor-only tail
  (+284/+211/+232/+302). Proven concrete: peth diverges only at row 2025/2026 (ref stub = time-only, empty
  detection; cand = real candle). Confirms the original F-065 verdict verbatim. new_main_crypto is 100% faithful
  on every row the reference emits; a literal "full-May 100%" is impossible because ref2 itself crashes (its own
  latent bugs @ :1287 / :363-375), not a refactor defect.
