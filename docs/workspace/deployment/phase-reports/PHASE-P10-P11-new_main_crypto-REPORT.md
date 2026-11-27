# PHASE P10 + P11 REPORT — new_main_crypto: Live Adapters + Release Gate (refactor complete)

> Session: 2026-06-27. Spec: `reference_main_crypto2/` (READ-ONLY). **Commit/push MANUAL (user only).**
> P10 via workflow `wf_d72b213e-e62`; P11 completed by lead after the workflow's Harden agent hit a capacity limit.

## 1. Executive Summary
Completed the final two phases. **The System-A refactor is now complete: P0–P11, re-scoped per D-011.** The
entire System-A engine of `reference_main_crypto2` is ported into clean architecture and verified
byte-equivalent (per-candle state + emission transform) to the reference on all 6 pairs, modulo uuid.

- **P10 (live adapters, parity-neutral):** PASS — adapters added behind the ports, lazy-importing heavy deps.
- **P11 (release gate):** PASS — no-excluded-code guard (caught + fixed a real dead-code port), determinism
  guard, dead-code audit, full ladder green, no git hooks. Release tag held for explicit user instruction.

Final ladder: unit **684 pass** (51 package modules, 25 test files); parity gates P1/P2/P3 0-div /6, P7 0-div
/6, P9 first-class 0-div /6 + determinism; emission input-replay 0-div (71,821 calls). No active git hooks.

## 2. P10 — live adapters (behind the existing ports)
| Adapter | Port | Mirrors | Lazy dep | Tests |
|---|---|---|---|---|
| `PolygonOHLCProvider` | OHLCProvider | main2 Getdata (poly: get_aggs sort=desc → reverse) | `polygon` | 14 |
| `MT5OHLCProvider` | OHLCProvider | main2 Getdata (amarkets t-3h / fx +0) | `MetaTrader5` | 17 |
| `MT5TickProvider` | TickProvider | main2 getDatabidask (8-field tick) | `MetaTrader5` | (in test_mt5) |
| `PostgresRowSink` | RowSink | DatabaseHandler.batch_insert (26-col + pk + per-tz tables) | `psycopg2` | 43 |
| `Dispatcher` | — | main3/main4 multiproc (sequential; per-pair error isolation; NO auto-push) | none | 11 |

All heavy deps lazy-imported INSIDE methods → `import new_main_crypto` works without them. Credentials via
dsn/env only (G5; never `.env`). Parity-neutral: the P9 static state-gate stays 0-div (adapters don't touch the
domain).

## 3. P11 — release gate
- **`test_no_excluded_code.py` (4 tests):** scans the package source (tokenize skips STRING/COMMENT tokens; ast
  checks imports) for: reference/monolith imports (`reference_main_crypto2`/`main1..4`/`modules.cycles`);
  System-B AQ-pass symbols (AQfn_eth/btc, AQlogic, SingleStory, PrePostRange, VA2Check, Fpfa, SSRoute,
  ResetAQGlobal*, ePQfpFAPink, SingletonAQtimeConfig); dead modules (old_core1/2, percent, twin1/2,
  secondary_indicators, GlobalManagerCross); the AQlogic DataDetailTable branch; news HTTP. **Result: green
  after fixing one real violation (below).**
- **Determinism guard:** EngineRunner run twice → identical per-candle digests (aeth + peth), 0-div. Wired into
  the parity ladder.
- **Parity ladder:** `tests/parity/test_phase_gates.py` now wraps P0 scorer self-check, P1, P2/P3, **P7 state /6,
  P9 first-class state /6, P9 determinism** — the standing R12 ladder for this repo.
- **Manual-commit invariant (G1):** verified 0 active git hooks; no `.env` reads in the package.

## 4. Bug found & fixed (the guard's first catch)
| ID | Issue | Fix |
|---|---|---|
| B-5 (L-030) | `GlobalManagerCross` (DEAD per D-006/master-prompt) was ported into `global_core.py` (inert, unused) by the P4 port "for structural completeness" | Removed the class + both instantiations + its tests; P9 static gate stayed 0-div → confirmed parity-neutral. "Faithful" ≠ "copy the reference's dead code"; the exclusion list wins. |

## 5. Definition of done (re-scoped, D-011/F-060)
System-A parity = per-candle **state** equivalence /6 (P7) + emission-transform faithfulness (P8 input-replay) +
first-class-path equivalence /6 + determinism (P9). **All green.** Golden-row 5-col parity and the localhost:3000
load are the documented A+B follow-on (golden rows are System-B-seeded — F-060), out of System-A scope.

## 6. Release checklist
- [x] P0–P11 all complete & gated (re-scoped D-011).
- [x] Domain byte-equivalent to reference per-candle state /6 (modulo uuid).
- [x] Emission transform byte-faithful (input-replay 0-div, 71,821 calls).
- [x] First-class static path (no monkeypatch / no reference import) state-equivalent /6 + deterministic.
- [x] No-excluded-code guard green (System-B + dead code absent).
- [x] Unit suite 684 pass; parity ladder gates 0-div.
- [x] Manual-commit only — no git hooks, no `.env` reads (G1/G5).
- [ ] **Release tag — NOT created (awaiting explicit user instruction).**
- [ ] Golden-row parity + localhost:3000 — deferred to A+B integration (F-060), out of this refactor's scope.

## 7. Follow-on (out of scope, for the user)
- A+B row-assembler: fuse System-A state (this engine) + System-B AQ output to emit the golden
  `Transferdata_tablereal` rows; then `score_parity` vs golden + localhost:3000 become meaningful.
- Live operation: wire real Polygon/MT5/Postgres creds via env; the adapters + Dispatcher are ready.

**Commit status:** NOTHING committed (G1). All P0–P11 changes staged for USER review.
