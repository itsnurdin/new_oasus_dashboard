# INC-001 — fx tz_offset change broke fxeth/fxbtc parity

**Date detected:** 2026-06-10
**Date resolved:** 2026-06-10 (documented; root cause is structural, see findings)
**Status:** RESOLVED
**Repo(s):** reference_main_crypto (untracked), pipeline_runs
**Severity:** MEDIUM

## What broke

`reference_main_crypto/orginal_main/main2.py` was modified on 2026-06-08:
fx platform tz_offset changed from `+3600000` (original live offset, UTC-1 server)
to `-7200000` (same as amarkets). fxeth/fxbtc 5-col parity vs
`reference_static_data_aqsingle/` dropped to 0% in `run_orginal_main.py` runs.

## Impact

- fxeth, fxbtc parity readings invalid for runs between 2026-06-08 and 2026-06-10
- Investigation time lost chasing "why is nothing 100% now"

## Root cause

1. `reference_main_crypto/` is **completely untracked in git** — file modifications are
   invisible to `git status`/`git diff`. The change was only found via `stat` mtime.
2. Underlying parity for aeth/abtc/fxeth/fxbtc is structurally capped anyway: reference
   CSVs are production PostgreSQL exports with warm EMA state; static batch starts EMA cold
   → MACD/cross timing differs in the early window regardless of tz offset.

## Timeline

- 2026-06-08 — tz_offset change made in `orginal_main/main2.py` (lines 310–315)
- 2026-06-10 — 0% parity observed; mtime forensics identified the change
- 2026-06-10 — root cause documented; original offset preserved as comment in file

## Fix

Original live offset retained in-file as a comment:
`tz_offset_ms = (1 * 60 * 60 * 1000) if self.platform == "fx" else -(2 * 60 * 60 * 1000)`.
Parity work moved to the EMA warm-start problem (the real blocker).

## Prevention

- New rule: treat `reference_main_crypto/` as **READ-ONLY**; any modification requires an
  incident entry + an in-file `[STATIC]`/`[ORIGINAL]` comment pair (see R5 / session protocol).
- This incident log now exists to catch silent changes to untracked reference code.
