---
name: project-locked-engine-nmc-newaq
description: User LOCKED new_main_crypto + new_main_aqsingle as the engine (2026-10-18); similarity numbers vs main_crypto + main_aqsingle
metadata:
  type: project
---

User decision 2026-10-18: use **new_main_crypto + new_main_aqsingle** going forward; main_crypto + main_aqsingle is legacy (comparison only).

Similarity (Sept 2026, 6 pairs, 11,274 rows): locked vs legacy = 7.89% full CORE-row match, 38.19% detection-time as-is (peth 92%, pbtc 94%, amarkets/fx ~5-7% due to time-basis offset; 88-93% after best shift amarkets -1h / fx +2h). Locked vs LIVE server dashboard = 100%; legacy vs server = 7.89%.

**Why:** server runs ref2 engine, which new_main_crypto reproduces byte-exact; legacy is ref1 lineage.
**How to apply:** default to the locked pair for any load/run; don't re-litigate. Process-B Sept 4-5 check: AQ numbers 30/32 match, Single-Action labels unverifiable (B replay state empty, xlabels=[]); new_main_aqsingle has IndexError in va_processor._to_hour. See `docs/workspace/Progress/12-LOCKED-ENGINE-AND-PROCESS-B-SEPT45-CHECK.md` and [[project-new-main-aqsingle-rewrite]]. (2026-11-12: the engine family now continues with System C = `new_main_aqset_story`, see [[project-workspace-layout-20261112]].)
