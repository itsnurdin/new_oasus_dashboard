# PHASE P4 REPORT — new_main_crypto: State Substrate

> Session: 2026-06-27. Repo: `new_main_crypto/` (Python clean-arch, System A). Spec: `reference_main_crypto2/`
> (READ-ONLY). **Commit/push MANUAL (user only — G1).** Workflow: `wf_7857493d-677`.
>
> **NOTE:** P4 was executed in the same session as P0–P3 and was originally folded into
> `PHASE-P0-P3-new_main_crypto-REPORT.md`. This report is retroactively created (per R9) to give P4 its own
> standalone entry. Numbers are sourced from `docs/main_crypto/new_main_crypto/PROGRESS.md` (2026-06-27 entry).

## 1. Executive Summary

Ported the **state substrate** — all domain data-holders that `EngineState` composes and `process()` depends on.
This phase covers everything between the keystone (P3, CROSS locked) and the route leaf builders (P5): constants,
track/tracker model, order book, global core, tracker-id factory, news calendar, and the two synthesis modules
(`engine_state.py`, `candle.py`).

| Phase | Gate | Result |
|---|---|---|
| P4 | 248 unit tests green; `fresh()` contamination-free; sub-states distinct; parity probes 0 div/6 | **PASS** |

Test count at P4 exit: **248 unit passed** (up from 44 at P3 exit). All P1/P2/P3 parity probes still 0 div/6.
Scorer self-check 100%/6 unchanged.

## 2. Files Changed / Created

| File | Type | Lines (approx) | Note |
|---|---|---|---|
| `new_main_crypto/domain/constants.py` | port | ~60 consts | TrackEnum + all engine integer/string constants; 57 unit tests |
| `new_main_crypto/domain/track.py` | port | — | Track / Tracker dataclasses; faithful field order + defaults; 66 unit tests |
| `new_main_crypto/domain/order_book.py` | port | — | Port of `dummy.py` (allOrders/allTracker/allData); MCMR f-string preserved |
| `new_main_crypto/domain/global_core.py` | port | — | GlobalCore + MagObjectStore; per-pair instance (no singleton); `GlobalManagerCross` initially included here but later removed by P11 no-excluded-code guard |
| `new_main_crypto/domain/tracker_id.py` | port | — | `mint_track_id()` → `uuid4().hex[:8]` isolation; 8-hex structural-only (D-009) |
| `new_main_crypto/domain/engine_state.py` | new | — | Synthesises substrate + ~42 `process()` globals at verbatim inits; `fresh()` per-pair; inert AQ fields (G3) |
| `new_main_crypto/domain/news_calendar.py` | port | — | No-op stub (reference news HTTP stubbed out for static mode) |
| `new_main_crypto/domain/candle.py` | new | — | Candle normalisation helper (MT5 tuple vs poly dict branch) |
| `new_main_crypto/tests/unit/test_constants.py` | new | — | 57 tests — all constant values vs reference verbatim |
| `new_main_crypto/tests/unit/test_track.py` | new | — | 66 tests — Track/Tracker construction, field defaults, mutation |
| `new_main_crypto/tests/unit/test_order_book.py` | new | — | 24 tests — OrderBook open/close byte-identical to dummy.py |
| `new_main_crypto/tests/unit/test_global_core.py` | new | — | GlobalCore isolation (per-pair, not singleton); MagObjectStore ops |
| `new_main_crypto/tests/unit/test_tracker_id.py` | new | — | UUID4 8-hex structural format; no timestamp suffix (D-009) |
| `new_main_crypto/tests/unit/test_engine_state.py` | new | — | `fresh()` returns clean state; sub-state objects are distinct instances; cycles-MagRouteGlobal ≠ GlobalCore's (L-004) |
| `new_main_crypto/tests/unit/test_news_calendar.py` | new | — | No-op returns correct shape; no HTTP calls |

## 3. Logic Ported — Faithful Highlights

- **constants.py — TrackEnum + ~60 consts:** All integer/string sentinel values verbatim from
  `reference_main_crypto2/__init__.py` global namespace. No invention; any renamed constant was aliased, not
  replaced.

- **track.py — Track / Tracker:** Field order matches the reference `Tracker`/`Track` class attribute order so
  that `fresh()` + deepcopy produce structurally identical snapshots. Mutable defaults (lists, dicts) use
  `field(default_factory=...)` to avoid shared-state across instances.

- **order_book.py (dummy.py port):** `allOrders`, `allTracker`, `allData` containers ported as-is. MCMR
  f-string (`f"{mrc_end_data(...)}*{id_mag}"`) preserved exactly — this is the close-MR format owned by
  System B (LEVER-1 resolved in main_aqsingle B33); System A carries it as an opaque string.

- **global_core.py — GlobalCore / MagObjectStore:** Per-pair instance (not module-level singleton). Keeps
  `MagObjectStore` identity semantics. `GlobalManagerCross` was originally included at P4 but was flagged and
  removed by the P11 no-excluded-code guard (the reference's `GlobalManagerCross` lives inside the dead-code
  `old_core2` region — it should not appear in the clean port).

- **engine_state.py — `fresh()`:** Composes all substrate dataclasses + initialises ~42 `process()` module
  globals at their verbatim reference values. `fresh()` is the per-pair factory — calling it twice returns two
  independent states with no shared mutable objects. This eliminates the cross-pair contamination that required
  subprocess isolation in the old `refactor_crypto` track (D-002 analogue, resolved at the architecture level).
  Sub-states confirmed distinct: `state_a.order_book is not state_b.order_book` etc. (L-004 — cycles-level
  `MagRouteGlobal` is separate from `GlobalCore`'s `MagRouteGlobal`).

- **candle.py:** Normalises raw candle input to a stable dict shape. Non-poly pairs deliver MT5 tuples (convert
  by index); poly pairs deliver dicts (pass through). Prevents the KeyError that surfaced in P1/P3 probes
  (B-1, PHASE-P0-P3 report).

## 4. Testing Report

| Scope | Count | Result |
|---|---|---|
| Unit tests (`pytest new_main_crypto/tests/unit/`) | **248 passed** | GREEN |
| P1 indicators probe (`probe_indicators.py`) | 0 div / 6 pairs | GREEN (regression-free) |
| P2 SR probe (`probe_cross_sr.py` SR window) | 0 div / 6 pairs | GREEN (regression-free) |
| P3 cross probe (`probe_cross_sr.py` CROSS seq) | 0 div / 6 pairs | GREEN (regression-free) |
| Scorer self-check (`score_parity.py --ref-self`) | 100% / 6 pairs | GREEN |

New test files added this phase: `test_constants.py` (57t), `test_track.py` (66t), `test_order_book.py` (24t),
`test_global_core.py`, `test_tracker_id.py`, `test_engine_state.py`, `test_news_calendar.py`.
Total new tests: **~204** (from 44 at P3 → 248 at P4).

## 5. Bugs Found and Fixed

No new bugs introduced in P4. The `GlobalManagerCross` inclusion was caught and removed later by P11 — not a
runtime bug at P4 (it was unused dead inclusion), but corrected for faithfulness.

## 6. Non-Obvious Discoveries → LESSONS-LEARNED

**L-004** (per PROGRESS): `cycles-MagRouteGlobal` (on `EngineState`) is a separate object from `GlobalCore`'s
`MagRouteGlobal`. They must not share identity — the reference maintains two independent route-global stores.
Verified in `test_engine_state.py`.

See `docs/main_crypto/new_main_crypto/LESSONS-LEARNED.md` for the full L-NNN catalog.

## 7. Known Issues / Deferred

- `GlobalManagerCross` removal deferred to P11 (no-excluded-code guard) — was not a blocking issue at P4.
- Full route-dispatch parity for `order_book` open/close fields deferred to P7 (requires live EngineState from
  a reference run to capture inputs).
- `engine_state.py` AQ fields (`aqsingle_data`, `tpaction`) are inert stubs at P4 — wired at P12 (A+B assembler).

## 8. Next Phase Preview (at time of P4)

- **P5**: Port route leaf builders — `variables.py`, `sling.py`, `mrce.py`, `c3_buy.py`, `c4_buy.py`,
  `f02_f03.py`, `mag_route.py`, `cap_route.py` as pure functions; unit-verified on captured inputs.
- **P6**: Cycle state machine (`process()` §F 4307–4665) → `cycle_state_machine.py`.
- **P7**: Tracker loop (the hard core — route dispatch + magObj + full route parity).
- **P8**: Table emission.
- **P9**: Full integration + localhost:3000 load.

## 9. Checklist Verification

- [x] `constants.py` — TrackEnum + ~60 consts, all verbatim.
- [x] `track.py` — Track/Tracker, field order faithful.
- [x] `order_book.py` — dummy.py port, MCMR f-string preserved.
- [x] `global_core.py` — per-pair instance (no singleton).
- [x] `tracker_id.py` — uuid4 8-hex isolation (D-009).
- [x] `engine_state.py` — `fresh()` contamination-free, sub-states distinct, ~42 globals at verbatim inits.
- [x] `news_calendar.py` — no-op stub.
- [x] `candle.py` — MT5 tuple / poly dict normalisation.
- [x] Structural gate: `fresh()` returns independent instances, cycles-MagRouteGlobal ≠ GlobalCore's.
- [x] 248 unit tests pass; all prior parity probes still 0 div/6.

**Commit status:** NOTHING committed (G1). Staged changes left for USER to review and commit.
