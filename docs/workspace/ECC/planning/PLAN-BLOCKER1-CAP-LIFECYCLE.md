# PLAN — Blocker #1: Close the System-A full-month gap (cap-lifecycle reconstruction)

> **Status:** SCOPED (Session 120). The remaining System-A in-scope parity work. **Multi-session,
> R5-gated, high-regression** (it touches the parity-critical `_core.py`/`_cap_handlers.py` — the INC-002
> incident area). DO NOT rush as a single edit (F-038 was disproven + reverted twice; INC-002).
> Grounded in F-035 (root map) + F-037 (birth root, twice-verified) + L-189..L-194.

## What this blocker is (and is NOT)

- **IS:** the full-month (`--limit 5000`) System-A 5-col gap. Baseline: aeth 95.5 · abtc 97.7 · peth 94.2 ·
  pbtc 97.2 · fxeth 94.7 · fxbtc 98.4; **crossnum 0 across all ~16,300 rows** (cross detection solid).
  ~2,365 in-scope diffs (F-035 classification): **~1,700 missing/divergent ROUTE rows** (dominant) +
  TpPdLnum value-diff 260 + TpPdLtime value-diff 256 + MR 149. (353 OOS = F-026 AQ companion.)
- **Is NOT a System-B DEVELOPMENT blocker.** System B is developed/tested against
  `reference_static_data_aqsingle/` independently; A's gap only CAPS end-to-end parity MEASUREMENT
  (B1 = 93.5% of missing B-rows trace to an absent A-side timestamp, F-035). Blockers #2 (green B suite)
  and #3 (LEVER-1 close-MR) — the true System-B prerequisites — are DONE (S120).

## Root (established, twice-verified — do NOT re-litigate)

The ~1,700 missing route rows are dominated by **birth/creation** failures (F-037): 49 fully-missing + 31
same-depth partials = fresh-MC magnetic-route lineages the pipe doesn't spawn/emit. Sub-classes:
1. **MCEND simultaneous-birth (15):** ref opens AND closes a new MC at MR=MCEND (`2xn1stC/Void_F01`) on the
   SAME candle (fxbtc 05-01 04:04 MC 680bec81; fxeth 05-12 03:22 MC 3f533b5f). The pipe emits only the
   prior MC's close. **NOT** the F-038 same-candle cap-buy dispatch (disproven: no cap-buy at the birth
   candle; and DoubleTrack's `MP<3` guard fires on neither side at MP=3). **Root = cap COEXISTENCE** — a
   separate already-alive cap the monolith keeps and the pipe drops (F-028 §tFinal "2 coexisting caps").
2. **Fresh MR=1 births (25 partial + most of the 49):** cap→MAGROUTE_MAIN transition fires at the wrong
   cross-depth / not at all (cap-lifecycle diverged upstream).
3. **TS-absent (6):** no cap accumulated at the birth candle (deepest).

The `track_active` gate, `:502` delete, DoubleTrack guard, and `_mag_cross_def` are all FAITHFUL ports
(verified). The divergence is the **cap population/coexistence lifecycle** — which caps are created, kept,
and coexist across the cap create/reinsert/delete cycle — NOT a single missing branch.

## Why it's multi-session (the F-038 / INC-002 lesson)

F-028 (cap MSPdL dict-order) + F-029 (cap-id) fixed sub-problems; F-031/F-032/F-034 fixed adjacent
route/order issues. The births need the NEXT layer: faithful reconstruction of (a) cap cross-depth at
creation, (b) multi-cap coexistence count (monolith keeps ≥2 caps at an fC where the pipe keeps 1), and
(c) the coupled `_magroute_del_old_double_cap` / `trackActive_delOldDoubleCap(newid)` / cap create-delete
sites. This is a COORDINATED multi-site port (planning §83-88). A naive single-site edit mis-fires
(F-036 RRPZ broke 12 rows for lack of `AddMaxcap1` state; F-038 was disproven twice) — **L-193: verify the
monolith's discriminating STATE exists in the pipe before keying a fix on it.**

## The plan (sequenced, each step gated; STOP + revert on any regression)

**Discipline (mandatory):** read-only investigation via tool-restricted `Explore`/`Plan` agents (NOT
`general-purpose` — L-194/INC-002) or in-loop; monolith traces run ONE at a time (OOM; the lighter
PrepCap/`xlabels[cData]`+`os._exit` hook, NOT full `process_message`); every code step → all-6 per-pair
regen (separate processes — all-in-one OOMs) + `compare_5col_coldstart.py all --limit 5000` + suite;
HARD GATES: **crossnum stays 0, peth-300 stays 100, F-022/23/24/27/28/29/31/32/34 hold, no NEW broken rows**
(check the diff, not just net — L-193). Revert on any regression (surgically — pipe code is uncommitted
across sessions; `git checkout` would lose F-022..F-034).

1. **Session A — Confirm the coexisting-lineage root. ✅ DONE (S120, F-040).** Confirmed CSV-level across 3
   non-FX examples (aeth 09:58/16:01, peth 02:22): the monolith spawns a distinct short **Void_F01 lineage**
   (`2xn1stC/MCEND/Void_F01`, a NEW MC) the pipe never creates; the pipe's existing lineage instead closes
   via `-1stC` (F01Void,TPRMS / ResetValid,RR / HITivSTPv,TPRMS). Root = track POPULATION/coexistence
   (F-006/F-028), NOT same-candle dispatch (F-038 re-disproven). Signature: monolith `2xn1stC/Void_F01`
   (new MC) vs pipe `-1stC/<close>` (existing MC). **Tooling note:** FX pairs broke the per-candle window
   hook (tz offset, INC-001) — use non-FX (aeth/peth) for internal traces.
2. **Session B — Pin the cap create/retain divergence. ✅ DONE (S121-cont, F-058).** Dual cap-inventory
   trace at aeth 05-19 09:58: **MONOLITH = 1 track** (clean CAP BUY double, idt 09:08); **PIPE = 2 tracks**
   (a stale **01:59** lineage R1→RR + a late cap idt 09:22). **Corrected direction:** the pipe does NOT
   under-create — it **OVER-RETAINS the older 01:59 lineage** the monolith already closed; that stale track
   absorbs the 09:58 cross (`-1stC` close) so the cap never spawns the Void_F01 MCEND birth (F-006/F-030).
   **Session C entry = pin where the monolith CLOSES the 01:59 lineage but the pipe keeps it** (the
   close/delete transition = the faithful-fix target). Tooling: patch `main1.perMinute` (not
   `modules.cycles.process` — from-import binding); `xlabels[i-1]` for time; os._exit past window.
   **Session B-cont (next): dual-trace the 01:59 lineage backward** to that close candle. No code yet.
3. **Session C — Implement the smallest faithful coexistence fix + gate.** TDD first; verify the monolith
   discriminator state exists in the pipe (L-193); apply; full regen + 5col@5000 + suite; keep ONLY if it
   recovers birth rows with zero regression + crossnum 0 + peth 100; else revert + document.
4. **Sessions D+ — Iterate** the remaining birth sub-classes (fresh MR=1, TS-absent) and then the
   TpPdLnum/TpPdLtime value-diffs (260/256), each as its own gated step.

## Tools (built, read-only, reusable)

`classify_fullmonth_diffs.py`, `cluster_missing_routes.py`, `cluster_earliest_divergence.py`,
`cluster_birth_creation.py`, `trace_pipe_capinv_birth.py` (pipe cap inventory), `trace_mono_tracker_order_1208.py`
(monolith order template). Findings: F-035 (root map), F-037 (birth root + corrections), F-028/F-029 (cap
sub-fixes), F-006/F-012 (family). Lessons: L-189..L-194.
