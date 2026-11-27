# F-064 — E2E: fresh-regenerated `new_main_crypto` (A+B fused, aq=True) matches `reference_main_crypto2` 100% on ALL 6 pairs

**Date:** 2026-07-02 · **System:** A→B fused (`new_main_crypto`, D-012 inline AQ pass) · **Status:** GROUND-TRUTHED
**Golden (READ-ONLY):** `reference_main_crypto2` engine output, frozen at `pipeline_runs/may_2025_A_to_B/rows_june_v2/{pair}_V5_maincrypto.csv` (D-008).

---

## What was tested (the true end-to-end A→B path for the reference_main_crypto2 lineage)

`new_main_aqsingle/` is an **empty, unstarted directory** (a planned future Rust rewrite). Per **D-012**,
`new_main_crypto` re-includes System B **inline** in its own `aq/` subpackage (`aq_pass.py`/`aqfn.py`/
`emission.py` — a verbatim port of `reference_main_crypto2`'s `AQlogic` branch, `__init__.py:1900-1926` +
the AQ loop `3468-4106`). So the end-to-end A→B pipeline **for matching reference_main_crypto2** is a single
`EngineRunner(aq=True)` run: raw npy OHLC → System-A cycles/tracker → inline System-B AQ pass →
fused `Transferdata_tablereal` rows. (Feeding the *other* System B, `main_aqsingle/`, would compare against a
DIFFERENT reference — the older `aqsingle.py` / warm CSVs — and is structurally capped ~46–68%, D-007. It is
NOT the reference_main_crypto2-faithful path.)

## Method (fresh, not trusting on-disk CSVs)

1. **Regenerate** each pair from scratch: `PYTHONPATH=new_main_crypto python3.10
   new_main_crypto/harness/gen_new_dashboard_csv.py --emit <pair>` (aq=True; input
   `main_crypto/datastatic/output_ohlc_{pair}_june.npy`; fresh subprocess per pair).
2. **Score** vs the frozen `reference_main_crypto2` golden with `new_main_crypto/harness/score_parity.py`
   (full 15-col SCORE_COLS) and `--core` (CORE-9 System-A columns). MC_id excluded from value scoring
   (uuid4, F-010/D-009) — validated structurally (8-hex).
3. **Full-CSV byte-diff**: every cell, every row, ALL columns (tracker + AQlogic rows), excluding only the
   uuid MC_id column (scratch helper `e2e_bytediff.py`).
4. **Determinism**: fresh regen vs a pre-run backup — differences must be MC_id-only.
5. **Adversarial re-verify**: an independent fresh-process re-run of both gates (L-194).

## Result — 100% on every layer, all 6 pairs (measured 2026-07-02)

| Pair | full rows (regen) | tracker rows (ref=cand) | full SCORE_COLS | CORE-9 | byte-diff cell-diffs |
|------|-------------------|-------------------------|-----------------|--------|----------------------|
| aeth | 1440 | 1089/1089 | 100% | 100% | 0 |
| abtc | 1457 | 1088/1088 | 100% | 100% | 0 |
| peth | 1811 | 1367/1367 | 100% | 100% | 0 |
| pbtc | 1541 | 1161/1161 | 100% | 100% | 0 |
| fxeth | 1450 | 1077/1077 | 100% | 100% | 0 |
| fxbtc | 1391 | 1044/1044 | 100% | 100% | 0 |

- `score_parity.py`: **GATE PASS 6/6 at 100%** on BOTH full SCORE_COLS and CORE-9 (0 extra rows, 100%
  row_exact / mc_struct / min_col every pair). Confirmed a second time by an independent fresh-process run.
- **Full-CSV byte-diff: 0 cell differences on all 6 pairs** — the fused A+B output is byte-for-byte identical
  to `reference_main_crypto2` except the per-run uuid `MC_id` (structurally valid 8-hex on every row).
- **Determinism**: fresh vs backup differs SOLELY in MC_id (row counts identical) → engine deterministic modulo uuid.
- Harness self-check `score_parity.py --ref-self` (golden vs golden) = 6/6 at 100% (scorer is sound).

## Conclusion

The clean-arch `new_main_crypto` A+B engine reproduces the `reference_main_crypto2` production engine's
full output **exactly** (100%, 0 cell-diff modulo uuid) on all 6 pairs, from a cold regeneration of the raw
static npy. This re-confirms P12 (F-060) from a fresh run and closes the user's "e2e A→B vs
reference_main_crypto2 = 100%" request on the correct (D-012 inline-AQ) lineage.

## Per-column drill-down — AQGTAtype + DomainName (aqsingle columns), all 6 pairs (S123-cont)

`score_parity.py` DROPS AQlogic rows before scoring — and `AQGTAtype`/`DomainName` are populated ONLY on
those single-story rows — so the SCORE_COLS gate does NOT actually verify them where they carry values. A
dedicated column check (positional row-index match + order-independent multiset), candidate vs golden on
ALL rows, confirms:

| Pair | AQGTAtype match | AQGTAtype populated (cand=gold) | distinct vals | DomainName match |
|------|-----------------|--------------------------------|---------------|------------------|
| aeth | 1440/1440 = 100% | 351 | 20 | 100% (empty) |
| abtc | 1457/1457 = 100% | 369 | 13 | 100% (empty) |
| peth | 1811/1811 = 100% | 444 | 24 | 100% (empty) |
| pbtc | 1541/1541 = 100% | 380 | 17 | 100% (empty) |
| fxeth | 1450/1450 = 100% | 373 | 18 | 100% (empty) |
| fxbtc | 1391/1391 = 100% | 347 | 13 | 100% (empty) |

- **AQGTAtype = SUBSTANTIVE 100%:** 2,264 populated values total across the 6 pairs (351+369+444+380+373+347),
  every one matching the golden by position, multiset-equal, 0 diffs (values e.g. `GVA-ResetPre`,
  `GVA-ResetPost`, `GVAHit25Set-`, `FS-GVA`, `fpfa-lt5(-blue)`, `sva_CME-blue/pink`).
- **DomainName = VACUOUS 100%:** `reference_main_crypto2` emits DomainName EMPTY in every tracker-table row
  (0 populated in golden AND candidate on all 6 pairs). The 100% reflects both sides being uniformly empty —
  faithful (not a bug), but no substantive value is being verified there. (The rich aqsingle state
  cCycle/VA/Xpip/GTAtype/zones is NOT emitted to this CSV at all — it lives in `main_aqsingle`, a different
  lineage, L-202.)
- Confirmed by an independent adversarial method (direct 2-column csv diff, distinct from the helper):
  peth 1811/1811 diffs=0, fxbtc 1391/1391 diffs=0.

## Cross-refs

D-008 · D-009 · D-012 · F-060 · F-061 · F-010 · L-202 · `docs/main_crypto/new_main_crypto/PROGRESS.md` (P12).
