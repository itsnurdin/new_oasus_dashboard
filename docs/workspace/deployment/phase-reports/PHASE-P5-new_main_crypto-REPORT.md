# PHASE P5 REPORT — new_main_crypto: Route builders + sling + MRCEnd (leaf logic)

> Session: 2026-06-27. Spec: `reference_main_crypto2/` (READ-ONLY). Parity = byte-identical on June static,
> modulo uuid. **Commit/push MANUAL (user only).** Workflow: `wf_775275f5-f23` (8 agents, ~892k tok).

## 1. Executive Summary
Ported the route layer of System A as functions, faithful to the reference. Per PLAN P5 ("leaf logic, no
dispatch"), the **pure leaf builders are parity-verified NOW** (crafted inputs vs reference loaded in
isolation); the **stateful route mutators are ported** with pure sub-helpers verified and **full input-replay
parity deferred to P7** (where the tracker loop dispatches them with real captured state).

| Module | Source | Tests | Verified now / deferred |
|---|---|---|---|
| `routes/variables.py` | `misc/variables.py` (716) | 57 | all FO2/MAGROUTE/FO3 branches vs reference |
| `routes/sling.py` | `sling/*` | 45 | full truth tables (slingType/qualify/qualifyC6/qualifyC2 + HL/LL) |
| `routes/mrce.py` | `__init__.py` MRCEnd@1928 + magRRF01 | 27 | MRCEnd all branches; "MCEND" sentinel kept |
| `routes/c3_buy.py` | `misc/C3Buy.py` | 22 | C3Buy + TPRoute all branches |
| `routes/c4_buy.py` | `misc/C4Buy.py` route fns | 55 | pure builders verified; sr-dependent deep branches → P7 |
| `routes/f02_f03.py` | `__init__.py:268-864` | 24 | import + pure helpers; full parity → P7 |
| `routes/mag_route.py` | `__init__.py:866-1673` | 66 | AQMag/MagCrossDef/transform/EntryLogType verified; Magroute → P7 |
| `routes/cap_route.py` | `__init__.py:1686-1828` | 24 | InitCap fully verified; DoubleTrack/PrepCap → P7 |

All 8 modules import cleanly. **Full unit suite: 568 passed, 0 failed.** P1/P2/P3 parity re-checked: **0 div/6**.

## 2. Exclusions applied (faithful scope)
- `C4Buy.py` AQfn_eth@423 / AQfn_btc@443 — System B, NOT ported.
- `C4Buy.py` table helpers (tableinfo@5, routecheck@120, tableTransfer@128, dataTransferDetail@157,
  closeAction@207, tableTransferCombine@211, tableTransfer2@255) — table emission, belong to **P8**, NOT here.
- MRCEnd AQ-pass call sites 4043/4096 — System B, NOT ported (System-A sites 3347/3364/3370 are kept).

## 3. State-threading convention (L-026)
Pure functions keep their reference signature. Stateful functions gain a leading `state: EngineState` and map
module globals: `tracker→state.order_book.tracker`, `orders/history/idn→state.order_book.*`,
`open/close→state.order_book.open/close`, `LatestData→state.LatestData`, `TPAction→state.TPAction`,
`MagRouteGlobal→state.MagRouteGlobal` (cycles-level), `C1..C6/status/tandem/MaxCap_number/...→state.X`,
`cross()→cross(state.cross,…)`, uuid→`mint_track_id`.

## 4. Bugs found & fixed
| ID | Issue | Fix |
|---|---|---|
| B-3 | Duplicate `InitCap` in mrce.py (over-broad span 1674-1692 ∩ InitCap@1686); it INLINED a guessed `sling.qualify` (`C3>=C4`) | Removed mrce duplicate + its 7 tests; kept canonical `cap_route.InitCap` (calls real `sling.qualify`), verified in test_cap_route.py (L-025) |

## 5. Non-obvious discoveries → LESSONS
L-025 (over-broad spans → duplicate ports; audit `def` dedup), L-026 (route fn map + `magObj` is a P6/P7
helper called from tracker loop/state machine, not the route fns; state-threading convention).

## 6. Known issues / deferred to P6/P7
- `magObj@1679` not yet ported (called from tracker loop 2428.. + state machine 4560) — port with
  `state.mag_store` threading when wiring P6/P7 dispatch.
- Full input-replay parity of F02RRTrack/F03*/Magroute/DoubleTrack/PrepCap — requires live EngineState +
  captured inputs from a reference run; this IS the P7 tracker-loop gate.

## 7. Next phase
**P6** — cycle state machine (`process()` §F 4307-4665) → `cycle_state_machine.py`, mutating EngineState;
per-candle (status, C1..C6, tandem, cap/mag init) identical modulo uuid. Then **P7** tracker loop (wires route
dispatch + magObj + full route parity), **P8** table emission, **P9** full integration + localhost:3000.

**Commit status:** NOTHING committed (G1). All changes staged for USER review.
