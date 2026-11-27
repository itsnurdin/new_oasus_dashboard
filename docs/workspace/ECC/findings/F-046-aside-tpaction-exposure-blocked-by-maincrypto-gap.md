# F-046 — A-side TPAction exposure is blocked: main_crypto's pipeline doesn't produce structured TPAction

**Status:** ✅ ground-truthed (Session 121). Attempted the A-side fix; reverted clean. Identifies a main_crypto feature gap.
**Repo:** main_crypto (System A) / pipeline_runs · **Family:** A→B contract · follows F-045 (B faithful given authentic TPAction).

## Goal

Operationalize F-045's conclusion in the live A→B pipeline (`run_a_to_b_may2025.py`): feed System B the
**authentic** TPAction from main_crypto instead of the accumulator's lossy reconstruction from tracker-row
action text.

## Attempt

Threaded `engine.global_state.tp_action` into System B's `aq_data['tpaction']` (env-gated `AUTHENTIC_TPACTION=1`,
read AFTER `process_cycle` since main_crypto reassigns `tp_action = tmp_aq_tpaction` at `cycle_engine.py:458`).
Ran peth, 2000 candles.

## Blocker (ground-truthed)

`engine.global_state.tp_action` is **EMPTY throughout the pipeline** (`tp_seen=0` over 2000 candles, 58 tracker
emissions, 1974 AQ calls). The pipeline's System-A path is `tracker_processor.process_active_tracks(...)`
(run_a_to_b:503) + `engine.process_cycle(...)` — and that path does **not** populate the structured
`global_state.tp_action`:
- The structured TPAction-producing code exists (`main_crypto/core/engine/cycle_engine.py:336-350`,
  `_handle_tp_completion` appends `{orders, CloseTime, cMP, lMP, id_mag}`) but is **not exercised** in the
  pipeline path (or is immediately reassigned to the empty output of main_crypto's internal stub
  `AQLogicEngine` at :458).
- main_crypto's pipeline only emits **tracker rows** (action strings like `TPRMS`, `MagBuy`) — the SAME lossy
  source the accumulator already reconstructs from. The structured `{cMP, lMP, id_mag}` TPAction is not
  produced/exposed.

So the authentic structured TPAction is **not available to expose** from main_crypto's current pipeline. The
run_a_to_b threading was a no-op (fed nothing) and was **reverted clean** (env-gated, never affected the
default pipeline).

## The clean fix (main_crypto-side, not a pipeline tweak)

To do the A-side TPAction exposure properly, **main_crypto must produce + expose the structured TPAction** in
its pipeline output path:
1. In `tracker_processor` / the cycle engine's TP path, build the structured TPAction entry
   (`{orders: RMSCode, CloseTime, cMP: track.MP, lMP: track.Last_MP, id_mag}`) when a MISC_MAG_TP track TPs —
   matching the monolith (`__init__.py:3377/3441/3709`). main_crypto already has the shape at
   cycle_engine.py:336-350; it must be wired into the pipeline path (and not clobbered by the internal stub
   AQLogicEngine reassign at :458).
2. Expose it: either populate `global_state.tp_action` per candle in the pipeline path, or add it to the
   tracker-row output (and the A→B Kafka `aq_single_input` contract) so System B / the accumulator consumes
   the authentic `{cMP, lMP, id_mag}` instead of reconstructing from `action`/`mr` text.

This is a **System-A (main_crypto) architectural change**, distinct from the System-B refactor and from a
run_a_to_b tweak. It is the prerequisite for faithful live A→B parity. (Capped by System A's own parity until
A reaches 100%, F-035.)

## Net

System B is proven faithful given authentic TPAction (F-045). The deployment fix is gated on main_crypto
producing/exposing the structured TPAction — currently a feature gap. No working A-side change was landed;
the pipeline is unchanged. 100% vs warm `reference_static_data` remains impossible (uuid F-010 + warm-EMA F-001).

---

## ADDENDUM — RESOLVED: structured TPAction now produced + threaded A→B (S121)

The blocker is fixed. Root: main_crypto's TPAction-producer (`_handle_tp_completion`) lived in a
**dead/overridden** CycleEngine class (cycle_engine.py has 3 `class CycleEngine` defs; the active one,
line 1069, lacked it). The pipeline's real path is `tracker/_core.py::process_active_tracks`.

**Producer (System A, committed main_crypto 6e8e774, pushed):** added `_append_tp_action(track, time)` at
the magexit guard (`tracker/_core.py:551`), faithful to monolith `__init__.py:3377`:
`{orders: track.data['RMSCode'], CloseTime: time.strftime('%Y-%m-%d %H:%M:%S'), cMP: track.data['MP'],
lMP: track.data['Last_MP'], id_mag: track.id.split(':')[0]}` → appended to the `GlobalState()` singleton
(refactor_crypto.GlobalState is a shim to main_crypto's — same instance the pipeline reads). Purely
ADDITIVE (no emitted tracker row changed). TDD: 5 tests (RED→GREEN; main_crypto `tests/` is gitignored so
they live on disk). **No A parity regression** — the 5 failing tests in `main_crypto/tests/` are
PRE-EXISTING (confirmed by re-running with the call neutralized; e.g. `test_cap_tracks_purged_on_f02_mcend`
fails identically without the change — it's the F-006/F-028 cap-coexistence issue, unrelated to tp_action).

**Consumer (pipeline, committed pipeline_runs e152960):** `run_a_to_b_may2025.py` with `AUTHENTIC_TPACTION=1`
captures the per-candle tp_action delta around `process_active_tracks` and overrides the accumulator's lossy
reconstruction in `_aq_data['tpaction']`. Env-gated (default OFF → existing pipeline unchanged). `MAX_CANDLES`
added for slice-testing. NOTE: pipeline_runs' only git remote (`aqset`) points to the WRONG repo
(main_aqset.git) — committed locally only; do NOT push pipeline_runs there.

**Validated end-to-end (peth, 4000 candles, AUTHENTIC_TPACTION=1):** `status=ok`, 0 errors,
**tp_seen 0→6** (main_crypto now produces structured TPAction) and **authentic_tp_fed=3** (System B consumed
authentic TPAction; the rest had no matching accumulator order). The mechanism works; counts are small in the
early-Z0 slice and would grow over the full month.

**Net:** the deployment-correct data flow now exists — System A produces authentic structured TPAction and the
pipeline feeds it to System B (proven faithful given authentic TPAction, F-045). Remaining caps: System A's own
parity (F-035, chase A to 100%) and monolith version drift (B26.1); 100% vs warm CSVs stays impossible
(uuid F-010 + warm-EMA F-001).
