# F-009 — Synthetic AQlogicAC Row Shape Fix (MC_id + TpPdLnum)

**Date:** 2026-06-11
**Status:** CONFIRMED (code + pipeline re-run — see F-011)
**Repo(s):** main_crypto / pipeline runner
**Related:** F-008, L-179

## Claim

FIX-10 synthetic AQlogicAC rows in `run_a_to_b_may2025.py` incorrectly set
`MC_id=None` and copied `TpPdLnum` from the last real tracker row. Reference
empty-crossnum state rows carry `MC_id` from the active track but **never** carry
`TpPdLnum` when `action` is empty.

## Evidence

peth reference vs pipeline at `2025-05-02 13:16:00`:

```
REF  crossnum=''  MR=1  MC_id=277d866f  TpPdLnum=(empty)  action=''
PIPE crossnum=''  MR=1  MC_id=None      TpPdLnum=6a       _source=AQlogicAC
```

27 of 92 empty-crossnum reference rows had TpPdLnum mismatch before fix.

## Fix

Extracted `build_synthetic_aqlogic_ac_row()` in
`pipeline_runs/may_2025_A_to_B/aqlogic_ac_row.py`:

- `MC_id` ← `last_real["MC_id"]`
- `TpPdLnum` ← `None` always (state-only row)
- Site B close rows from `TrackerProcessor._emit_close_row` unchanged

## Consequence

- Improves triple-key alignment and 5-col parity for AQlogicAC rows after pipeline
  re-run.
- Does not fix MC_id track-identity divergence (F-006/F-008 strict=0).
- `test_aqlogic_ac_row.py` — 3 TDD tests GREEN.

## Action Required

Re-run pipeline to refresh `{pair}_may2025_rows.csv`:

```bash
python pipeline_runs/may_2025_A_to_B/run_a_to_b_may2025.py --pairs peth pbtc --silent
```
