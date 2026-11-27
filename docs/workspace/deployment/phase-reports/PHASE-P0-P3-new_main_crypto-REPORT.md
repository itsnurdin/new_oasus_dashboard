# PHASE P0–P3 REPORT — new_main_crypto (Python clean-arch refactor of reference_main_crypto2)

> Session: 2026-06-27. Repo: `new_main_crypto/` (Python clean-arch, System A). Spec: `reference_main_crypto2/`
> (READ-ONLY). Parity = byte-identical on June static, modulo uuid `mc_id`. **Commit/push MANUAL (user only).**

## 1. Executive Summary
Bootstrapped the Python clean-architecture refactor and completed **P0 (foundation), P1 (indicators),
P2 (SR manager), P3 (cross detector — the parity keystone)** with hard gates GREEN on **all 6 pairs**.

| Phase | Gate | Result |
|---|---|---|
| P0 | `score_parity` ref-self = 100%/6 · `trace_flow` ref-self = 0 div/6 · 6 golden CSVs verified | **PASS** |
| P1 | macd/signal byte-identical per candle, 6 pairs | **PASS (0 div/6, ~36k candles/pair)** |
| P2 | SR window (mainSRi + bracket) identical, 6 pairs | **PASS (0 div/6)** |
| P3 | full CROSS sequence identical per candle, 6 pairs | **PASS (0 div/6)** — keystone locked |

Golden row counts re-verified (match expected): aeth 1440 · abtc 1457 · peth 1811 · pbtc 1541 · fxeth 1450 ·
fxbtc 1391. System-A tracker-row parity targets (AQlogic dropped): aeth 1089 · abtc 1088 · peth 1367 ·
pbtc 1161 · fxeth 1077 · fxbtc 1044.

Test ladder: unit 44 passed; parity probes P1/P2/P3 = 0 divergences/6; scorer self-check 100%/6.

## 2. Files Changed / Created
| File | Type | Lines | Note |
|---|---|---|---|
| `new_main_crypto/` (whole package skeleton) | new | ~50 files | scaffolded via workflow (domain/ports/application/infrastructure/tests) |
| `new_main_crypto/pyproject.toml`, `CONTRIBUTING.md`, `README.md` | new | — | CONTRIBUTING states manual-commit rule prominently (G1/D-005) |
| `harness/score_parity.py` | new | 175 | exact PLAN §2 scorer; AQlogic-drop; MC_id structural; exit-code gate |
| `harness/gen_ref_dashboard_csv.py` | new | 150 | faithful port of template; D-008 frozen-golden guard |
| `harness/probe_indicators.py` | new | 98 | P1 gate (macd/signal vs reference) |
| `harness/probe_cross_sr.py` | new | 150 | P2+P3 gate (SR window + CROSS sequence) |
| `harness/trace_flow.py` | new | 175 | minute-by-minute flow tracer (CROSS dim now; status/routes at P6/P7) |
| `domain/indicators.py` | port | 165 | EMAState + sma/ema/macd/signal/macD/annotate_candles |
| `domain/cross_detector.py` | port | 70 | CrossState + cross() 4-state FSM |
| `domain/sr_manager.py` | port | 165 | SRManager (per-pair); _updateLines no-call bug preserved |
| `domain/{constants,track,global_core,tracker_id,news_calendar}.py` | port (P4, in progress) | — | via P4 workflow |
| `tests/unit/test_keystone.py` | new | 9 tests | EMA latch, cross FSM, SR traps |
| `tests/parity/test_phase_gates.py` | new | 3 tests | wires probes into pytest ladder |
| `docs/.../atlas/*.md` | new | 15 specs | full source atlas of the reference engine |

## 3. Logic Refactored — Before vs After (faithful highlights)
- **EMA cold-start latch (L-001):** reference uses module globals `intial_sma`/`latest_ema12`/`latest_ema26`;
  ported to an `EMAState` dataclass threaded explicitly → no cross-pair contamination. Branch order, the
  `None in [ema12, ema26]` gate, the one-way `intial_sma=False` flip, and the `deepcopy` cold-start slice are
  verbatim.
- **Rounding split (L-021):** static path = `stremData=True` first-call → macd round **5** at i≥35, **2** at
  26–34. Reproduced exactly (Mode A round-2-everywhere is NOT used statically).
- **CROSS FSM:** plain-`if` (not elif) condition order + `status is False` fall-throughs + warm-branch
  `last_cross in (...)` alternation gates ported verbatim; `last_cross` lives on `CrossState`.
- **SRManager:** O(n·m) no-early-exit `setlines` (last-write-wins) and the **`self._updateLines` bare-reference
  bug at line 102** (NOT a call) preserved; `getPercentage` asymmetry preserved; per-pair (no singleton).

## 4. Testing Report
- `pytest new_main_crypto/tests/unit/` → **44 passed** (keystone + news_calendar + tracker_id so far).
- `probe_indicators.py` → P1 PASS, 0 div/6.
- `probe_cross_sr.py` → P2+P3 PASS, 0 div/6.
- `trace_flow.py --self` → 0 div/6; `trace_flow.py` (ref-cross vs new-cross) → 0 div/6.
- `score_parity.py --ref-self` → 100%/6, extra_rows 0, per-col 100, mc_struct 100.

## 5. Bugs Found and Fixed
| ID | Issue | Fix |
|---|---|---|
| B-1 | probe built poly candles from tuple indices → KeyError (poly npy rows are dicts) | branch poly → pass dicts through (L-020) |
| B-2 | PLAN assumed MC_id timestamp suffix; column is 8-hex uuid only | scorer checks MC_id structurally (D-009) |

## 6. Non-Obvious Discoveries → LESSONS-LEARNED
L-020 (npy shape by platform), L-021 (static round-2/5 split), L-022 (CROSS windowing c≥36),
L-023 (isolation-exec probe technique), L-024 (P1–P3 byte-identical /6). See LESSONS-LEARNED.md.

## 7. Known Issues / Deferred
- **P4 (state substrate)** in progress (order_book + a few unit tests still landing from the workflow).
- **P5–P9** (route builders, cycle state machine, tracker loop, table emission, full integration) NOT started —
  the bulk of the 4667-line `process()`; multi-session. The 15-region atlas + the green keystone de-risk them.
- `trace_flow.py` populates only the CROSS dimension until P6/P7 wire status/C1..C6/route events (per PLAN §3.5).

## 8. Next Phase Preview
- Finish/verify **P4**: assemble `engine_state.py` (composes substrate + ~40 process() globals + `fresh()`),
  `candle.py`; structural gate (fresh() contamination-free; OrderBook open/close byte-identical to dummy).
- **P5**: port route leaf builders (variables/c3_buy/c4_buy excl AQfn/sling/mrce) + cap/mag/f02_f03 as pure
  functions, unit-verified on captured inputs.
- Then P6 (state machine) → P7 (tracker loop, the hard core) → P8 (table emission) → P9 (full integration +
  localhost:3000 load).

## 9. Checklist Verification (PLAN §4)
- [x] P0 skeleton + CONTRIBUTING (manual-commit) + score_parity + trace_flow + 6 golden CSVs verified + self-checks.
- [x] P1 indicators — macd/signal identical /6.
- [x] P2 SRManager — window identical /6.
- [x] P3 cross detector — CROSS sequence identical /6 (keystone).
- [~] P4 state substrate — in progress.
- [ ] P5–P11 — pending.

**Commit status:** NOTHING committed (G1). Staged/unstaged changes left for the USER to review & commit.
