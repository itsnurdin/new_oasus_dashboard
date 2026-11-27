# F-015 — F02 RR `ResetValid,TPFS,RR` must emit MRxEND close marker (FIXED)

**Status:** ✅ FIXED (Session 116, 2026-06-17). Faithful port of reference MR-close emission.
**Affects:** fxeth, aeth, pbtc (and abtc MR1END rows) 5-col MR parity.
**Severity:** MEDIUM — MR-column close-marker gap; second faithful fix of the Session 116 loop.

## Symptom

`find_first_divergence.py fxeth` → first 5-col diff @ **2025-05-01 06:21** (`MR` only:
ref `MR1END` vs pipe `1`). crossnum (`-1stC`), action (`ResetValid,TPFS,RR`), TpPdLnum (6) all
match — only the MR close marker differs.

## Root (confirmed, no guessing)

`ResetValid,TPFS,RR` is emitted by the F02-RR n1stC `Final_TPFake` branch
(`_f02_rr.py:511-526`, ref `F02RRTrack` `__init__.py:278-303`) — an RR transition that ALWAYS
closes the current MR leg and inserts the successor MISC_MAGROUTE_MAIN. The closing row's MR must
therefore be the `MRxEND` marker (`patch_mr_close`: `close_mr_num` 0→`MR1END`, 1→`MR2END`,
≥2→`MCEND`).

**Ground truth:** every reference row with action `ResetValid,TPFS,RR` (all 26 abtc + aeth/etc.)
shows `MR1END`/`MR2END`/`MCEND` — **never numeric**. The pipe patched the `close_mr_num>=1` cases
(MR2END/MCEND) via the existing `_add_m1 and close_mr_num>=1` clause, but **missed
`close_mr_num==0` → `MR1END`** (the `==0` special clause only matched action `"ResetValid,RR"`, a
different action). So leg-1 closes (fxeth 06:21, abtc 05-09/05-15/05-19/05-25, …) emitted numeric MR.

## Fix

`_f02_rr.py` — add `action_str == "ResetValid,TPFS,RR"` as an unconditional patch clause in BOTH
the row-emit patch (`patch_mr_close`) and the `site_b_force_mr_close` return. Faithful because the
reference unconditionally emits `MRxEND` for this action; cannot regress a matching row (no
reference `ResetValid,TPFS,RR` row is numeric, so the only currently-matching pipe rows are the
already-patched `MRxEND` ones, which keep the same value).

## Results (all 6 CSVs fresh, `compare_5col_coldstart.py all --limit 300`)

| pair | before (dual-sentinel only) → after F-015 |
|------|-------------------------------------------|
| fxeth | 71.9 → **74.0%** (06:21 now MR1END) |
| pbtc | 87.3 → **88.2%** |
| aeth | 74.7 → **75.8%** |
| abtc | 95.6 (held; MR1END rows now match) |
| fxbtc | 91.0 (held) |
| peth | **100.0 held** |

Global **MR diffs 139 → 131** (90.7→91.2%); crossnum 100%; TpPdLnum 95.5; TpPdLtime 99.4.
Combined with F-014 (dual-sentinel), Session 116 took global MR **157 → 131 diffs**; every pair
improved or held vs the session-start baseline — **no regression**.

## Code

`main_crypto/cycles/processors/tracker/_f02_rr.py` `_run_rr_f02_track` (on disk; not committed —
no pair at 100% yet, per the no-commit-until-100% directive).
