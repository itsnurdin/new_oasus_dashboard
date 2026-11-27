# F-060 — The golden CSV rows are System-B-seeded; a System-A-only engine emits 0 rows to the parity sink

> **RESOLVED 2026-06-27 (P12 / D-012):** the System-B inline AQ pass was faithfully ported into a new `aq/`
> module ("A+B assembler") and wired after the tracker loop. The static-June output now matches the golden CSVs
> **byte-for-byte on all 6 pairs** (score_parity 100%/6 AND full-CSV 0 cell-diff incl. all AQlogic rows, modulo
> the uuid MC_id). The analysis below stands as the explanation of WHY System-A-alone emits nothing; the fix was
> to add the (excluded-by-default) System-B emission as an explicit, separately-gated A+B layer.


**Date:** 2026-06-27
**Repo:** new_main_crypto (Python clean-arch refactor of `reference_main_crypto2`, System A)
**Phase:** P8 (table emission) — ground-truthed during the port

## The finding (proven, three ways)
The parity target — the golden CSVs in `rows_june_v2/` — are dumped from `modules.cycles.Transferdata_tablereal`.
**That list is bootstrapped and driven by the EXCLUDED System-B `DataDetailTable("AQlogic")` branch, NOT by the
kept System-A `"tracker"` branch.**

1. **Structural:** in `DataDetailTable` (`__init__.py`), the `"tracker"` branch (1831–1899) guards EVERY write
   behind `Transferdata_tablereal[-1]['MC_id']` (lines 1858/1862/1870/1878/1886). On an empty list,
   `Transferdata_tablereal[-1]` raises `IndexError` → swallowed by the branch's `except IndexError` (1893) →
   no-op. So the `"tracker"` branch can NEVER create the first element. The ONLY unconditional `.extend()`
   (no `[-1]` guard) is in the EXCLUDED `"AQlogic"` branch (1914/1920), fired from `DataDetailTable(...,"AQlogic")`
   at line 4106 — INSIDE the AQ pass (`for o in orders_copy:` at 3470).
2. **Empirical:** running the READ-ONLY reference with the AQ pass neutralized (frame-aware `_AQDisabledOrders`)
   yields `len(Transferdata_tablereal) == 0` for aeth — identical to the System-A-only port.
3. **Golden row 0 is an AQlogic row:** `aeth` golden row[0] = `crossnum='' , MR=MR1END, AQnum=4.68,
   AQGTAtype=fpfa-lt5, ExitType=SA(c)-MR1END` — the System-B AQ-single-story signature (the rows `score_parity`
   DROPS). Every subsequent tracker row's replace-vs-append upsert decision depends on this seed existing.

## The other sink is not golden either
The `Transferdata` feed (`__init__.py:4163–4304`, which the master prompt says to "keep" as System A) DOES
self-seed (via its own `except IndexError → tableTransfer` null row + `generate_fake_data` gap-fill), but it is
a DENSE per-minute table: aeth = **36,211 rows** vs golden's **1,440**. row_exact vs golden = 0% (its rows are
mostly `crossnum='False'` null rows). So the `Transferdata` feed is a different artifact, NOT the golden source.

## Consequence (scope contradiction)
The master prompt's headline gate — `score_parity row_exact_pct == 100%` vs the golden CSVs — is
**STRUCTURALLY UNACHIEVABLE by a System-A-only refactor** as scoped (System B / AQ pass + `DataDetailTable
"AQlogic"` branch EXCLUDED), because the golden rows are System-B-emitted. This is the same A/B-output boundary
documented in the OLD main_crypto track (F-001 "don't measure across the A/B boundary"; F-020/F-026 "matching
the monolith's AQ-fused columns is System B's job"). It is now even more fundamental here: in
`reference_main_crypto2` the ENTIRE `Transferdata_tablereal` list is AQ-seeded, not just some columns.

## What IS true and verified for System A
- P7 proved the System-A in-memory state (orders/history/LatestData/TPAction/tracker) is byte-identical to the
  System-A-only reference per candle on ALL 6 pairs (0 divergences). The System-A engine is correct.
- The emission machinery (`tableTransferCombine`/`dataTransferDetail`/`closeAction`/`DataDetailTable "tracker"`)
  is faithfully ported + unit-tested (14 tests), but cannot be exercised end-to-end without a seed.

## Resolution options (user decision — see session report)
- **A. Re-scope the parity gate** to System-A-observable equivalence (P7's per-candle state gate IS the System-A
  parity; golden row parity deferred to A+B integration). Faithful, matches old-track lessons. RECOMMENDED.
- **B. Pull the minimal System-B seed into scope** (port `DataDetailTable "AQlogic"` 1900–1926 + the AQ-pass
  `orders_copy` driver + AQ data it needs) — contradicts the G3 exclusion; large; re-introduces System B.
- **C. Defer to a future A+B row-assembler** that fuses System-A state + System-B AQ output to emit golden rows.
