# PHASE P6 REPORT — new_main_crypto: Cycle State Machine (status FSM)

> Session: 2026-06-27. Spec: `reference_main_crypto2/` (READ-ONLY). Parity = byte-identical modulo uuid.
> **Commit/push MANUAL (user only).** Port + gate delegated to a focused Opus agent; gate re-verified by lead.

## 1. Executive Summary
Ported `process()` §F (the status state machine, 4307-4665) + the tandem-rehydration preamble (1993-2004)
into `domain/cycle_state_machine.py`. Established FIRST that the FSM is **isolated** from the tracker loop
(L-027), enabling a standalone parity gate before P7 exists.

**P6 GATE: PASS — 0 core divergences on all 6 pairs** (status, C1..C6 identity, tandem, last_tandem, PdHPN,
PdH2nd). Lead independently re-ran `aeth` (amarkets/tuple-npy) + `peth` (poly/dict-npy) = both 0 div. Full
unit suite **578 passed**.

## 2. Files changed
| File | Type | Lines | Note |
|---|---|---|---|
| `domain/cycle_state_machine.py` | new | ~415 | `tandem_rehydrate` + `transition` (13 flat status guards) |
| `domain/routes/mag_route.py` | edit | +36 | appended `magObj` (state-threaded) + `magRRF01` |
| `domain/engine_state.py` | edit | +6 | `_idmagC5` field (R8 stale-id persistence) |
| `tests/unit/test_cycle_state_machine.py` | new | ~310 | 10 FSM tests |
| `harness/probe_state_machine.py` | new | ~290 | the P6 gate (ref capture + standalone replay + diff) |

## 3. Isolation proof (L-027 — the enabling insight)
`status`/`C1..C6`/`PdHPN`/`PdH2nd` are written ONLY by the tandem preamble + §F; the tracker loop
(2010-3443) writes them **0 times** (grep-verified). Status transitions are independent of the cap-guard
outcome. ⇒ the FSM core is verifiable standalone by replaying (preamble + §F) over the verified CROSS
sequence and diffing vs the reference per-candle process-exit state. Tracker-coupled side-effects
(MaxCap_number, C3CapStart, track contents) are EXCLUDED → P7 gate.

## 4. Faithful-port risks reproduced (verified by grep + gate)
R1 flat 13-`if` (not elif); R2 unconditional `BBB_DETECTION` append @status==4; R3 unconditional BBB close
@status==8; R4 `BBB_NNC31ST = + 1` (always 1); R6 status==3 double-deepcopy (both C1,C2 → old C2);
R9 `tracker.insert(0,…)` for MISC_MAGROUTE; R10 `round(getPercentage,5)` @status==5 only; R11 timeskip
window `[2023-12-22 17:01, 2023-12-24 16:59]`; R13 PdH2nd recycle at C5→C2 rollback only; the 4 tandem
rollbacks (C4C2/C5C2/C6C2/12→3 tandem=True); R8 `_idmagC5` cross-call persistence.

## 5. magObj wiring
`magObj(state, id, dataMag, …)` → `state.mag_store.create_object(id)` (the per-pair `MagObjectStore` already on
EngineState mirrors the reference `manager` singleton) + `state.to_delete_objmag.append(obj)` when MP==3. No
new manager field needed.

## 6. Testing
- 10 new FSM unit tests pass (happy path 0→12, 12→3 handoff, 4 rollbacks, double-deepcopy, BBB_NNC31ST,
  unconditional BBB append, timeskip freeze).
- Full unit suite: **578 passed**.
- P6 gate: aeth 0/36208, peth 0/35613 (lead re-run); abtc/pbtc/fxeth/fxbtc 0 (agent) — **0 div /6**.

## 7. Known issues / deferred to P7
- Duplicate no-op `magRRF01` in mrce.py (P5) AND mag_route.py (P6) — consolidate to mag_route (harmless: no
  shared state). 
- Cap/mag tracker SIDE-EFFECTS (MaxCap_number, C3CapStart, full tracker payloads) — the blocks are ported
  inside `transition()`, but their full input-replay parity is the P7 tracker-loop gate.

## 8. Next phase
**P7 — tracker dispatch loop** (`process()` §A+B+C, 1965-3443, MINUS the AQ pass 3468-4106): the hard core.
Wires mag_route/f02_f03/cap_route dispatch + orders/history/TPAction/LatestData mutation + the cap side-effects
+ `to_remove_tracker` cleanup. Gate (P7): LatestData/orders/history/TPAction/tracker identical to a
System-A-only reference per candle, all 6 pairs (modulo uuid).

**Commit status:** NOTHING committed (G1). All changes staged for USER review.
