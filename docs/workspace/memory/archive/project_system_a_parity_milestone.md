---
name: project-system-a-parity-milestone
description: System A reached effective 100% 5-col parity within scope (S119); pipe code uncommitted
metadata: 
  node_type: memory
  type: project
  originSessionId: abe56a70-55f4-4ec8-80a7-0f8b97b7262f
---

> HISTORICAL (archived 2026-11-12): describes the old oasus_dev / main-repo / Mac workspace layout or a finished phase. Not current; see ../MEMORY.md for current notes.

⚠️ **METRIC CAVEAT (critical):** the parity % in this project is measured with
`compare_5col_coldstart.py --limit 300`, which covers only the **first ~300 ref rows/pair ≈ May 1-3**.
The npy input is a FULL MONTH (~3,600-4,400 ref rows/pair). **Always report full-month (`--limit 5000`)
— the 300-row number massively overstates parity.**

As of Session 119, on the **300-row window only**, System A is at effective 100% in-scope (MR/crossnum/
TpPdLtime=0, NoTime=0; peth 100% raw). **But the FULL MONTH is ~94-98%**: aeth 95.5 · abtc 97.7 · peth 94.2 ·
pbtc 97.2 · fxeth 94.7 · fxbtc 98.4; global crossnum 0 · MR 149 · TpPdLtime 269 · TpPdLnum 546.
**Full-month diffs classified (`classify_fullmonth_diffs.py`): ~2,365 in-scope vs ~353 OOS (F-026).** The
dominant in-scope root = **~1,700 missing/divergent ROUTE rows** (missing-track creation, F-006/F-012/F-028
family, ~970 timestamp-absent) concentrated in May 4-31. crossnum=0 across all ~16,300 rows (cross
detection solid). So full-month 100% is still substantial work; the F-026 AQ-gated TpPdLnum (companion
`pipe=None`) is deferred to System B per the 2026-06-18 decision.

**Fixes landed S119 (all faithful, regression-free, peth held 100):** F-032 (pbtc key-7 to-F03 head
insert), F-033 (aeth/fxeth 16:03 close-mapping gated to +2ndC), F-034 (fxeth RR-41PRc consumer branch).
See findings F-032/033/034, L-189/190/191, PHASE-B40-SESSION-119-REPORT.

**IMPORTANT — pipe code is UNCOMMITTED:** per the standing "no-commit-until-100%" policy, the S119 pipe
fixes (F-031..F-034) live on disk in `main_crypto/` / `refactor_crypto/` but are NOT committed (the
sub-repos have their own remotes: github.com/itsnurdin/main_crypto etc.). ECC docs ARE committed (to the
local workspace repo, which has no remote). A future session resuming must keep this code; do NOT
regenerate/reset before checking on-disk state. Regen is per-pair separate processes (env: all-6-in-one
OOMs); monolith traces run ONE at a time (delegate to a Sonnet subagent). Related: [[project-main-crypto-tracker]],
[[feedback-heavy-tasks-sonnet-subagent]].
