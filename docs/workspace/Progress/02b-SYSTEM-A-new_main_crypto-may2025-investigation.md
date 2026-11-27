# 02b — new_main_crypto: the May-2025 / golden-lineage investigation (F-059 → F-079)
> Companion deep-dive to `02-SYSTEM-A-new_main_crypto.md` (part of the `docs/Progress/` set, see `00-INDEX.md`).
> This file tells one continuous investigative story, in chronological order, spanning 2026-06-27 → 2026-07-05.
> Status: all findings below are CLOSED/GROUND-TRUTHED · Last updated: 2026-07-25

## Why this file exists

After `new_main_crypto` reached 100%/6 parity on the June-2026 tuning dataset (P0–P12), a long chain of user
questions ("is this really faithful, or overfit to June?", "why doesn't it match the production golden CSV?",
"is the poly data broken?", "is this a bug?") drove a 21-finding investigative arc that (1) proved the engine
faithful on held-out data, (2) discovered a real data-ordering bug and fixed it, and (3) definitively resolved
a long-standing "why doesn't parity hit 100% against the production CSV" mystery — the answer being a
reference-lineage mismatch, not a refactor defect. This is exactly the kind of non-obvious, easy-to-relitigate
conclusion this progress-tracking set exists to preserve.

## Chapter 1 — F-059: the AQ-pass filter is a no-op, but the AQ pass itself DOES mutate System-A state (2026-06-27)

While designing the P7 gate (tracker dispatch loop), the team worried the AQ-pass's `TPAction` filter (ref2
`__init__.py:3468`) might contaminate a "System-A-only" reference capture. Measured: the filter removes **0**
items on June data for aeth/peth (36,208 / 35,613 candles) — a true no-op.

**But a correction followed immediately:** the AQ pass also **closes System-A orders** (`__init__.py:3571/3629`),
and those closes DO fire on June data. So "disable nothing, the full reference IS System-A-only" was **wrong**.
Fix: `probe_tracker_loop.py` neutralizes the AQ pass via a frame-aware `_AQDisabledOrders.copy()` that returns
`[]` only when called from the AQ-pass's own frame — surgically removing the AQ pass's side-effects on
System-A state without editing the read-only reference (G2 preserved). The P7 gate, built on this technique,
passed at 0 divergences on all 6 pairs.

## Chapter 2 — F-060: the golden rows are System-B-seeded; a System-A-only engine emits ZERO rows (2026-06-27, P8)

The deepest structural finding of the whole arc. Ground-truthed three independent ways:
1. **Structural code read:** the kept `"tracker"` `DataDetailTable` branch guards every write behind
   `Transferdata_tablereal[-1]['MC_id']` — on an empty list this raises `IndexError`, silently swallowed. It can
   **never create the first row**. The only unconditional `.extend()` (no guard) lives in the EXCLUDED
   `"AQlogic"` branch, fired from inside the AQ pass.
2. **Empirical:** running the reference with the AQ pass neutralized (same technique as F-059) gives
   `len(Transferdata_tablereal) == 0`.
3. **Golden row 0 IS an AQlogic row** — `crossnum=''`, `AQGTAtype=fpfa-lt5`, the AQ-single-story signature that
   `score_parity.py` drops before scoring.

**Consequence:** the master-prompt's headline gate ("`score_parity` row_exact == 100% vs golden") was
**structurally unachievable** for a System-A-only engine — the golden CSV's very existence depends on System B.
This generalizes the OLD `main_crypto` track's F-001/F-020/F-026 lesson ("don't measure across the A/B
boundary") — here it's even more fundamental, since ref2 fuses A and B into one file.

**Resolution:** re-scope System-A's own exit gate to per-candle STATE equivalence (already proven at 0
divergences by P7) — this became **D-011**. Golden-row parity was deferred to a future "A+B assembler" — which
the user then authorized immediately (**D-012**), delivered the same session as **P12** (see `02-...md`). F-060
carries a `RESOLVED` banner at its top recording this.

## Chapter 3 — F-061: held-out May-2025 faithfulness test (2026-06-28)

June was the *tuning* dataset — parity there alone can't rule out overfitting. May 2025 is genuinely held-out.
Running both the reference (`probe_ref_may.py`, reference never edited) and the port on the same May npy:

| pair | reference | port | verdict |
|---|---|---|---|
| aeth | OK 2803 rows | OK 2803 rows | byte-identical |
| fxeth | OK 2696 rows | OK 2696 rows | byte-identical |
| abtc | CRASH `:1287` TypeError (`magroute=None`) | identical crash site | identical crash |
| fxbtc | CRASH `:1287` TypeError | identical crash site | identical crash |
| peth | CRASH `:363` IndexError (empty-list `[0]`) | identical crash site | identical crash |
| pbtc | CRASH `:375` IndexError | identical crash site | identical crash |

Stronger evidence than in-sample June parity: the port doesn't just match output, it matches the reference's
own **latent bugs and crash sites exactly** — proof of true code-level (not output-level) faithfulness. The 4
crashes are **pre-existing bugs in `reference_main_crypto2` itself** (an internally-inconsistent None-guard: a
sibling site at `:1599` DOES guard the identical pattern, this one doesn't), triggered by May's price dynamics
but never by June's. This became the origin of decisions **D-013** (add reference-pattern guards so May *runs*)
and later **D-015** (fix the abtc-specific 3xn2ndC crash faithfully).

## Chapter 4 — F-064/F-065: full A+B fused engine confirmed 100%/faithful (2026-07-02 → 07-05)

After P12 (the A+B assembler) landed, a fresh cold regeneration + independent re-scoring confirmed:
- **June:** `score_parity` 100%/6 on full 15-col SCORE_COLS AND CORE-9; full-CSV byte-diff **0 cell-diff** on
  all 6 pairs (F-064). A dedicated per-column drill-down proved `AQGTAtype` is **substantively** 100% correct
  (2,264 populated values across 6 pairs, all position/value-matching) — `DomainName` is 100% too, but
  *vacuously*, since ref2 emits it empty in every row on both sides (not a bug, just nothing to verify there).
- **May (held-out):** re-confirms F-061 on a fresh run — aeth/fxeth full-month byte-identical (0 cell-diff);
  abtc/fxbtc/peth/pbtc identical up to the reference's own crash boundary, with the only mechanical "diff"
  being the crash-stub row itself (a half-written reference row) — excluding it gives 0 diffs (F-065, then
  RE-VERIFIED again 2026-07-05 with a full-column, not just tracker-row, cell diff: same verdict, "0 diff or
  crash-boundary-only diff" on all 6 pairs, both months).
- **Side note (not fixed, flagged only):** a fresh regen on 2026-07-03 found a THIRD unguarded site
  (`mag_route.py:671`, `EntryLogType(magroute["AQ"]...)` with `magroute=None`) crashing pbtc/peth — but only in
  the **beyond-reference-crash** region that was already unvalidated (no reference ground-truth there anyway).
  Flagged for the engine owner; `new_main_crypto` is manual-commit (G1), not touched by ECC.

## Chapter 5 — the golden-CSV mystery: why doesn't a "100% faithful" engine match the production golden? (F-072, F-074 → F-079, 2026-07-04/05)

With the engine proven 100% faithful to ref2 on BOTH June and (held-out) May, the user asked the obvious next
question: then why does comparing `new_main_crypto` against the **production golden CSVs**
(`reference_static_data_aqsingle/`) show such a mediocre match (crossnum ~99%, but aqgtatype ~16%, poly rows
barely overlapping at all)? This chapter is the resolution.

### F-072 (2026-07-04) — first pass, tz-normalized compare
An early tz-normalized comparison showed the static golden was "closer to ref2" than initially assumed — a
useful but incomplete first signal that got superseded by the more decisive tests below.

### F-074 — the golden is a WARM, live-production export, not any engine's cold-static output (2026-07-05)
Ran `reference_main_crypto2` itself, cold-static, on May data (`rows_may_ref/`) against the golden. **Even ref2
compared against its own alleged golden only gets:** crossnum 99% · aqnum 56% · aqgtatype 16% · poly ~15
aligned rows — numbers **virtually identical, to the decimal**, to `new_main_crypto` vs the same golden.
**Conclusion:** `reference_static_data_aqsingle` is proven (via its README: "import this data into … PostgreSQL
… forex DB") to be a **live-production database export** (warm EMA state, live feed timing) — not a cold
static run of ANY engine. This generalizes the old `main_crypto` track's F-001 lesson to `new_main_crypto`: the
static golden was NEVER a valid 100% gate for a cold-start refactor, even for the reference engine itself.

### F-075 — the poly (peth/pbtc) mystery has a DIFFERENT root: lineage, not warm/cold (2026-07-05)
The user pushed back correctly: "warm vs cold can't explain only 15 rows matching out of 3000+ if this is a
100% refactor." Right call. Root cause for poly specifically: the golden poly data follows the **ref1**
(`reference_main_crypto`, the OLDER monolith) lineage — `main_crypto` (the ref1 track) matches the golden poly
almost exactly (24/24 sample times, ~95% full month), while `new_main_crypto` (ref2) shares **0/24** sample
times. Tested tz shifts −12h…+12h: no shift aligns them — genuinely different emission candles, not an offset
bug. `new_main_crypto` IS byte-exact to ref2 on poly (June 0-diff) — the mismatch is `ref1 ≠ ref2` on poly
timing, not a `new_main_crypto` defect.

### F-076 — the REAL bug: May poly `.npy` stored DESCENDING, processed BACKWARD (2026-07-05)
Going deeper (user asked for "deep analysis... bug or issue?"), a genuine data-ordering bug surfaced: the May
poly npy files (unlike every other input, including June poly) are stored **newest-first** (descending).
`new_main_crypto`'s ingestion does not normalize order (assumed "poly passes through ascending," which was
wrong for May specifically) — so May poly was processed **backward in time**. Measured directly: peth had 1686
backward vs 550 forward emission steps; pbtc 1607 backward vs 516 forward. A decisive test — reverse the May
poly npy to ascending and rerun — jumped the static-golden overlap **3.4% → 63.1%** (104 → 1921/3045 rows) from
this fix alone. Crucially: this bug affects `new_main_crypto` AND `reference_main_crypto2` (run via the same
harness convention) **identically** — both process backward — which is *why* the "100% faithful to ref2" claim
never broke: the refactor was faithfully reproducing ref2's own backward-processed output. The defect is
upstream, in the input data / ingestion, not in either engine's logic.

### F-077 — the fix, applied and verified (2026-07-05)
Two files patched (on disk, **not committed** — G1): `static_npy_ohlc.py::bars()` gets a chronological
ascending-sort guard, and the harness's `probe_ref_may.py::_build_ohlc()` was corrected to feed poly descending
(so ref2's own internal `[::-1]` reverses it to ascending — forward). Verified:
- **June gate unaffected:** peth 1811/1811, 0 cell-diff, still 100% byte-exact (the fix is a no-op on
  already-ascending npys).
- **May now FULL-MONTH byte-identical new==ref2:** peth 2823/2823, pbtc 2593/2593, 0 cell-diff.
- **Static-golden overlap:** peth 3.4%→63.1%, pbtc 2.9%→48.9%.
- **Bonus:** fed forward, `reference_main_crypto2` no longer crashes on May poly at all (was previously thought
  to crash mid-month per F-065/F-061 — that "crash" was itself an artifact of backward feeding). Both engines
  now run the FULL May month cleanly for poly.
- **⚠️ Not committed:** `new_main_crypto` is manual-commit-only (G1); this fix sits on-disk, unpushed, un-git-added.

### F-078 — DEFINITIVE: the golden IS ref1's output, not ref2's (2026-07-05)
The user asked the decisive experiment directly: run BOTH monoliths (ref1 AND ref2) cold-static on May, compare
each to the golden, side by side. **Answer: ref1 wins by a landslide.**

| column (global, 6 pairs) | ref1 (`reference_main_crypto`) | ref2 (`reference_main_crypto2`) |
|---|---|---|
| crossnum | 100% | 99% |
| mr | **91%** | 78% |
| aqgtatype | **67%** | 17% |
| tppdlnum | **92%** | 59% |
| aqnum | **91%** | 53% |
| entrytype | 98% | 96% |
| exittype | 96% | 93% |
| route | 99% | 99% |

**Smoking gun:** peth (poly ETH) vs golden — ref1 = **100.0%** on crossnum/mr/aqgtatype/tppdlnum/entrytype/
exittype/route with **full 3045/3045 row overlap** (only `aqnum` at 92.5%, a rounding-mode difference, see
F-079). The golden `reference_static_data_aqsingle` is, **definitively**, a production export of the ref1
lineage (`reference_main_crypto` + its `aqsingle.py`) — not ref2. This means `new_main_crypto` (100% faithful to
ref2) structurally **cannot** match this golden, no matter how faithful it is — it refactors the wrong reference
for this particular CSV. To match `reference_static_data_aqsingle`, the correct lineage is `main_crypto`
(System A) + `main_aqsingle`/`new_main_aqsingle` (System B) — the ref1 tracks.

### F-079 — deep characterization: the ref1↔ref2 gap is inherent engine divergence, not a bug (2026-07-05)
Final chapter: since "ref2 vs golden" is really "ref2 vs ref1's output," what EXACTLY differs between the two
reference engines' System-B columns (peth, 2399 aligned rows)?

| column | % differ | nature |
|---|---|---|
| aqnum | 53% | ref2 emits RAW values (e.g. `-0.18`); golden (ref1) applies `round_up_two_decimals` = ceil-to-1dp (`-0.1`). **Proven: golden == ceil(ref2 × 10)/10 on 92.7% of rows** — ref1's `aqsingle.py` rounds AQnum; ref2's inline AQ does not. |
| aqgtatype | 82% | genuinely different label vocabulary (ref2: `'GVA-ResetPost'`, `'fpfa-lt5'`; ref1: `'Invalid VA0'`, …) — different classification logic entirely. |
| tppdlnum | 37% | different column SEMANTICS (ref2 emits cycle codes like `'C5'`; golden has TpPdL numbers like `'6a'`). |
| mr | 16% | off-by-one / different MR counting convention (`'1'` vs `'2'`, `'MR1END'` vs `'MR2END'`). |

**Conclusion: no refactor bug, no missing logic.** ref1 and ref2 are the workspace's two reference monoliths,
only ~67% similar (per the lineage map), and their System-B implementations genuinely differ in rounding,
labeling, semantics, and counting. `new_main_crypto` faithfully inherits ref2's design choices — matching the
golden less than ref1 simply because it correctly refactors a *different, newer* engine version. **The only
actual bug found in this entire multi-day investigation was F-076/F-077** (the May-poly descending-npy
ordering issue) — everything else is expected, inherent lineage divergence.

## Practical takeaway (apply this whenever anyone asks "why isn't X 100% vs the golden CSV")

- Want to match `reference_static_data_aqsingle` → use the **ref1 lineage**: `main_crypto` (A) +
  `main_aqsingle` / `new_main_aqsingle` (B). Expect ref1 vs golden ≈ 91–100% (residual = warm-vs-cold, F-001).
- Want ref2 / current-SERVER behavior → `new_main_crypto` is the correct, 100%-faithful choice; do **not**
  expect it to match the static golden, and do not treat a low match there as a defect.
- Never quote a "vs golden" percentage without naming which lineage you're comparing — see
  `04-PARITY-METHODOLOGY.md` / `docs/REFACTOR-DOCS-AND-REPORTS/04-PARITY-METHODOLOGY.md`.

## Cross-References

Findings in chronological order: F-059, F-060 (RESOLVED by D-011/D-012/P12), F-061, F-064, F-065 (+ re-verify
2026-07-05), F-072, F-074, F-075, F-076, F-077, F-078, F-079. Decisions: D-011, D-012, D-013, D-015. Parent
file: `02-SYSTEM-A-new_main_crypto.md`. Lineage synthesis:
`docs/REFACTOR-DOCS-AND-REPORTS/01-REFERENCES.md`, `docs/SYSTEM-LINEAGE-MAP.md`.
