# F-059 — The AQ pass's TPAction filter is a NO-OP on June data → System A is cleanly isolated for P7

**Date:** 2026-06-27
**Repo:** new_main_crypto (Python clean-arch refactor of `reference_main_crypto2`)
**Phase:** P7 (tracker dispatch loop) — gate design

## Context
The PLAN warned (P7 step + L-008) that to verify the tracker loop against a "System-A-only" reference, the AQ
pass (`__init__.py:3468–4106`) might need to be disabled, because its FIRST line —
`TPAction = [item for item in TPAction if item['orders'] is not None]` (line 3468) — is the one place System B
could mutate System-A state (`TPAction`) that the next candle's tracker loop reads (via `MRCEnd`'s `tpactcnt`).

## Finding (ground-truthed) — with a CORRECTION (see below)
Instrumented the reference via `new_main_crypto/harness/probe_tracker_loop.py --capture` (monkeypatch-wraps
`DataDetailTable`; the `"tracker"` call at line 3433 is the end of the tracker loop, BEFORE the AQ pass). It
records, per candle, the count of `TPAction` items with `orders is None` (what the filter would remove).

**Result for `aeth` (36,208) and `peth` (35,613): total TPAction-filter impact = 0.** The filter (line 3468)
never removes anything on June data.

## ⚠ CORRECTION (P7 build, supersedes the original claim)
The original claim — "the full reference run == a System-A-only run" — was **INCOMPLETE and is WRONG as
stated.** The TPAction *filter* is inert, but the AQ pass ALSO **closes System-A orders** via `close()` at
`__init__.py:3571 / 3629`. On June data those closes DO fire, so the full reference's `orders`/`history`/
`TPAction` are NOT a System-A-only run. This is exactly the PLAN L-008 boundary scenario.

**Resolution (used by the P7 gate, no reference edit — G2 preserved):** `probe_tracker_loop.py` captures with
the AQ pass NEUTRALIZED via a frame-aware `orders` subclass (`_AQDisabledOrders`): its `.copy()` returns `[]`
ONLY when called from the cycles `process()` frame (the AQ pass's `orders_copy = orders.copy()`), so the AQ
loop body never runs and performs no closes; every other `.copy()` (e.g. `dummy.close`) behaves normally.
This yields a TRUE System-A-only reference. Both frozen captures (`_p7_captures/{aeth,peth}_ref_p7.pkl`) were
(re)generated under this AQ-disabled reference; the P7 gate compares the standalone port replay against it and
passes at **0 divergences** on aeth + peth.

## Consequence
- The P7 gate DOES disable the AQ pass — but via caller-frame discrimination, not by editing the read-only
  reference. F-001-analogous: don't measure across the A/B boundary — here we surgically remove only the AQ
  pass's System-A side-effects (its order closes) to expose the System-A-only subset.

## State trajectory (aeth, for porting reference)
max tracker=5, max orders=2, history→703 entries, LatestData→1080 entries by end of month. The tracker stays
tiny (≤5); orders/history/LatestData are the growing structures. (peth capture pending for the poly path.)

## Caveat
Verified on `aeth` (and to be confirmed on `peth`). If a different pair/period ever shows non-zero filter
impact, the gate must switch to a System-A-only reference (disable the filter). The probe measures this every
run, so a regression would be caught.
