# F-013 — Pipeline track machinery goes dormant mid-run; triple-key metric was misleading

**Status:** OPEN (critical — dominant parity blocker)
**Date:** 2026-06-14 (Session 112, user-prompted repo-vs-repo recheck)
**Affects:** abtc, fxbtc, aeth (early dormancy); peth/pbtc/fxeth (over-emission)
**Severity:** CRITICAL — invalidates the prior "3 pairs up / 71–95%" parity narrative

## What triggered this

User insisted on comparing the actual repo outputs (main_crypto vs reference_main_crypto)
on the full May run — NOT the 300-row triple-key CSV harness. Regenerated the reference fresh
via `run_orginal_main.py` (runs `reference_main_crypto/orginal_main/`) and compared FULL output.

## Finding 1 — the prior parity metric was misleading

`compare_5col_coldstart.py` scored only the **first 300 ref rows**, **triple-key aligned**,
and counted **only aligned rows**. That measured the early window where output exists and
ignored every ref row with no pipeline match. True full-output repo-vs-repo 5-col parity:

| pair | refRows | pipeRows | 5-col matched | ref-match% | (old harness said) |
|------|---------|----------|---------------|-----------|--------------------|
| aeth | 4444 | 2530 | 1036 | **23%** | 74.7% |
| abtc | 3652 | 670 | 355 | **9%** | 95.5% |
| peth | 4411 | 6547 | 2526 | **57%** | 100% |
| pbtc | 3852 | 5880 | 2388 | **61%** | 83.0% |
| fxeth | 4414 | 6733 | 2623 | **59%** | 71.9% |
| fxbtc | 3586 | 572 | 286 | **7%** | 89.6% |

No pair is at 100% on full output. peth (best) is 57% ref-match.

## Finding 2 — track machinery goes DORMANT mid-run (no crash)

| pair | ref last time | pipe last EMIT | last_emit_candle / processed | errors |
|------|--------------|----------------|------------------------------|--------|
| abtc | 2025-06-08 | **2025-05-05** | 7148 / 54720 | 0/0/0 |
| fxbtc | 2025-06-08 | **2025-05-04** | ~ / 54720 | 0/0/0 |
| aeth | 2025-06-07 | **2025-05-16** | 22287 / 54720 | 0/0/0 |
| peth/pbtc/fxeth | 2025-06 | full range | — | over-emits ~150% |

abtc processes all 54,720 candles but the tracker emits its LAST row at candle 7148. After
that, 4,138 crosses occur yet `tracker_emissions` stays 670 (`cross_fallback_emissions=4138`,
NOT used). No exceptions (cycle/tracker/sr errors all 0). So the C1–C6 → track-creation
machinery silently goes dormant: all tracks die and none are recreated for the rest of the run.

This is the dominant blocker — far bigger than the MR off-by-one (F-012). It is almost
certainly a stuck global-state flag or a C1–C6 status that never re-enters the cycle-start
path after a certain transition (candidates: `Start_Caproute`, `start_caproute`,
`active_c5_rr`, status stuck != the value that spawns new cycles).

## ROOT CAUSE PINPOINTED (Session 112 cont.) — self-reinserting MISC_STP_F03 zombie

Traced abtc dormancy onset (candle 7148, 2025-05-05 11:11) to ground truth:

- The status machine is NOT stuck — it cycles C1→C6 normally after 7148 (reaches C5/status 9
  **4,903 times**). Tracks ARE created (2,057 inserts; active_tracks=2 for 33,302 candles).
- But **0 rows emit** because ONE track is a permanent zombie: id `91823551`, cycle
  `MISC_STP_F03` (`"(MISC.)STRING TP"`), appears in **47,571** post-7148 PAT-ENTRY lines
  (every other track ~200-280). Born as MISC_C4_CAP @ 03:48 → C4_CAP_BUY → … → STP_F03.
- It is always the OLDEST active track with `MP != 3`, so `_magroute_track_active`
  (`_magroute_builders.py:584`, faithful port of monolith `trackActive` :973 which DOES
  include STP_F03) returns True for every newer track → the `trackActive` row-gate
  SUPPRESSES all emissions for the rest of the run.

Why the zombie never dies: its `_for = TP_ON_NEXT_1ST_CROSS (0x42, fc=1)`. When `isDone`
fires, `_run_stp_f03`'s is_done block (`_f03_route.py:86-263`) computes a non-terminal
`route_name` and takes the **`else` "hit_hit" branch (lines 251-263)**: `delete_track=True`
BUT `insert_track = Track(same_id, MISC_STP_F03, TP_ON_NEXT_1ST_CROSS, new_stp_data)` — it
**reinserts a fresh STP_F03 with the same id**, resetting crosses. This repeats forever; MP
never reaches 3 (terminal), so the track perpetually self-renews and never leaves the tracker.

**Fix target:** `_run_stp_f03` is_done route-terminal logic — the hit_hit reinsert must
eventually terminate (reach MP=3 / delete without reinsert) per the monolith F03STPTrack
(`reference_main_crypto/modules/cycles/__init__.py` ~674-733). Compare the terminal
conditions; the port is missing the branch that stops the reinsert chain. Regression-sensitive
(247 parity tests) — needs the exact monolith condition before editing.

## Over-emission (peth/pbtc/fxeth)

Opposite symptom: these run the full range but emit ~150% of ref rows — extra/duplicate
track emissions. Likely the same root family (track population), inverted.

## Next actions (re-prioritised)

1. **Bisect the dormancy** — for abtc, trace candles ~7100–7200 (May 5): what status/global
   flags hold when the last track dies? Why does no new C3/C4/C5 cycle start afterward?
   Compare the C1–C6 status sequence + global flags vs what the monolith does past that point.
   This is the highest-leverage fix (could restore abtc/fxbtc/aeth large row deficits).
2. **Replace the parity metric** — use full-output repo-vs-repo 5-col (both directions +
   row-count ratio) as the official gauge; retire the 300-row triple-key number (misleading).
3. Over-emission (peth/pbtc/fxeth) and MR/TpPdL (F-012) AFTER dormancy is fixed — they're
   measured on contaminated output until the run completes end-to-end.

## CORRECTION (Session 113, 2026-06-15) — F03 machinery is a FAITHFUL PORT; root cause is UPSTREAM

A line-by-line comparison of every component F-013 blamed proves the dormancy is **NOT** a
bug in the F03/STP machinery. The stated fix target ("make the `_run_stp_f03` hit_hit reinsert
terminate") is **WRONG and would break the 247 March parity tests.**

| Component | refactor | monolith spec | verdict |
|-----------|----------|---------------|---------|
| route `_compute_f03_stp_hit` (`_magroute_builders.py:1024`) | 4-way on `c5_ok × n_gt_p` | `F03('STP-hit')` `__init__.py:790-826` | **identical port** |
| reinsert payload `_make_fo3_stp_data('hit_hit')` (`:376-409`) | preserves `C5_New/MSPdL/CBSPdL/MP/2ndCPNum` | `FO3_STP_DATA('hit_hit')` variables.py `:649-678` | **identical port** |
| `2ndCPNum` accounting (`_f03_route.py:306-312`) | `+1` if `cross==1` else `0` | `:605-616` | **identical port** |
| terminal exits (MP=3 / exit MAGROUTE_MAIN) | gated on `route` + `two_ndcp==2` (`:137,148,155,224`) | `:674,684,691,717` | **identical port** |
| `trackActive` gate (`_magroute_track_active:584`) | compares `split(":")[1]` id-time, MP!=3 | `:986` | **identical port** |
| `HITivSTPiv` reinsert | `:239-255` reinserts STP_F03 | **`:723-733` the monolith ALSO reinserts** | **same behavior** |

**Two myths busted:**
1. *"Same-id reinsert keeps the track perpetually oldest" — FALSE.* The monolith reinsert id is
   `seg0:seg1:currentTime:`, but the gate parses `split(":")[1]` = `seg1` = the ORIGINAL
   timestamp. The id-time is frozen at creation in BOTH. So the gate behaves identically.
2. *"The reinsert chain must be made to terminate" — FALSE.* The monolith reinserts in the exact
   same `HITivSTPiv` branch. Forcing termination diverges from spec → breaks parity. The prior
   session was correct to defer the edit.

**Actual root cause:** route + payload + gate are all identical ports, so **given identical track
state the refactor produces identical routes and identical termination to the monolith.** The
pipe's STP_F03 zombie perpetually classifies as `HITivSTPiv` (`not c5_ok` AND `nPdL ≤ pPdL`) ONLY
because its **input state** (`C5_New / MSPdL / CBSPdL / MP` + cross-sequence at creation) differs
from the monolith's. Raw `cross` is identical (F-012:129), so this is **track-creation-state
divergence** — the SAME upstream cap-buy → MAGROUTE_MAIN / C5 creation root cause as F-012 /
Phase-4. Either (a) the monolith never creates this STP_F03 lineage, or (b) it creates it with
state that yields a terminal route. Both reduce to track-creation parity.

**Reclassification:** F-013 dormancy is a **downstream amplifier of F-012**, not an independent
blocker. Do NOT patch `_f03_route.py`. The fix lives in the C1–C6 cap-buy → MAGROUTE_MAIN track
creation chain. Next decisive evidence = instrument the abtc run to dump the zombie's
`C5_New/MSPdL/CBSPdL/MP/nPdL/pPdL` at successive isDone events and confirm via
`trace_track_creation.py` whether the lineage is EXTRA (pipe-only) or SHIFTED.

## Note on prior session claims

FIX-11 and F-012 FIX 1 are still valid spec-aligned fixes (247 March parity tests green), but
the "3 pairs up" gains were measured on the misleading 300-row metric and do NOT mean those
pairs are near-complete. The honest baseline is the table in Finding 1.
