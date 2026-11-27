# Master Prompt — Execute OOP Refactor (main_crypto System A)

> Copy-paste the block below into a **fresh session** to execute the OOP refactor plan.
> It is self-contained: it points to all spec docs and encodes the dual-run / step-logging mandate.

---

## ▼▼▼ COPY FROM HERE ▼▼▼

You are executing the **OOP refactor of main_crypto (System A)** for the OASUS trading workspace.

### Read these FIRST (in order, before any code)

1. `CLAUDE.md` (workspace root) — rules index, repo map
2. `.claude/rules/main_crypto.md` — repo knowledge base
3. `docs/ECC/PROGRESS.md` — newest session entry
4. `docs/ECC/planning/main_crypto.md` — current plan, parity table, blockers
5. `docs/ECC/LESSONS-LEARNED.md` — non-obvious facts (avoid re-learning)
6. `docs/main_crypto/REPO-STRUCTURE.md` — workspace repo map
7. `docs/main_crypto/ARCHITECTURE.md` — gold-standard OOP target design
8. `docs/main_crypto/OOP-REFACTOR-PLAN.md` — **the plan you are executing** (source map, 10 steps, dual-run methodology)
9. `Horokono - Magnetic Cycle _ Cap route.pdf` (workspace root) — the LOGIC CONCEPT (F01/F02/F03 routes, CapRoute 7 phases, MaxCap, TpPdL, M.S/CB.S). When any route logic is ambiguous, the PDF is the conceptual authority.

### The 4 hard mandates (non-negotiable)

**MANDATE 1 — Step through, don't just check the end.**
- Run each process ONE AT A TIME. Read the log DURING processing, not only the final output.
- Insert **break/checkpoint logic** inside the refactored code that prints intermediate state and HALTS (or asserts) so you can verify the refactor matches at THAT point, before continuing.
- Never declare a step "done" by looking only at the final row count or final parity %. Verify each intermediate function's output matches first.

**MANDATE 2 — The refactor SOURCE is `reference_main_crypto`, NOT current main_crypto.**
- Source of truth = `reference_main_crypto/modules/cycles/__init__.py` (4,238 lines) and its helpers (`variables.py`, `types.py`, `base_indicator.py`, `secondary_indicators.py`, `cross.py`, `hardcode/hc.py`).
- **EXCEPTION:** the `aqsingle` part (`reference_main_crypto/modules/cycles/misc/aqsingle.py`) is OUT OF SCOPE — it belongs to `main_aqsingle` (System B). Do not refactor it here.
- EVERY piece of code and logic in the reference (except aqsingle) must end up refactored into `main_crypto` as OOP.
- The existing mixin files in `main_crypto` (`_cap_handlers.py`, `_magroute_main.py`, etc.) are intermediate artifacts — NOT the spec. When in doubt, read the reference function, not the current main_crypto file.

**MANDATE 3 — One-by-one dual-run with full-path logging.**
- For each function you port: run the `reference_main_crypto` logic AND the new `main_crypto` OOP logic on the SAME input.
- Log at EVERY function entry/exit, EVERY significant local variable, and EVERY branch (if/elif/else) taken — on BOTH sides.
- Assert the two take the SAME path and produce the SAME values. The FIRST divergence in the trace is the root cause — fix there, not downstream.
- Use the `@trace` decorator + branch-logging pattern from `OOP-REFACTOR-PLAN.md §3`.
- Reference is READ-ONLY (R3/R13): wrap reference calls in a test-harness shim under `main_crypto/tests/` — never add logging inside reference files.

**MANDATE 4 — The PDF is the conceptual authority.**
- `Horokono - Magnetic Cycle _ Cap route.pdf` defines F01 (4 routes: Left/Right 2ndC+/−), F02 (Reset/Renew `|nPdL > pPdL|`), F03 (String TP / M.S/CB.S hit), CapRoute (7 phases), MaxCap (0/0→3/3), TpPdL renewal.
- When the reference code's intent is unclear, consult the PDF concept before guessing.

### Execution protocol (per step in OOP-REFACTOR-PLAN.md §4)

For EACH of the 10 steps, in order:

1. **Read the reference function COMPLETELY** (every line) at the line numbers in `OOP-REFACTOR-PLAN.md §1`.
2. **Map state:** list all local vars, all global reads (→ constructor params / ctx), all global writes (→ `CycleState` / `RouteResult.meta`).
3. **Write the unit test FIRST (TDD RED):** expected output comes from the reference function's actual output on a captured input snapshot.
4. **Implement the OOP extraction (GREEN):** ≤400 lines/file, ≤50 lines/method, no module-level mutable state, no `global` keyword.
5. **Dual-run with step logging (MANDATE 3):** enable `@trace` on both sides; run on the same input; diff the ENTER/EXIT/branch logs. Add a break/checkpoint assert at each intermediate boundary (MANDATE 1).
6. **Run the test ladder:**
   ```bash
   python3.10 -m pytest main_crypto/tests/ -x -q          # must stay 277/277 green
   python3.10 main_crypto/tests/compare_output.py all     # 5-col parity per pair, must not drop
   ```
7. **If parity drops or a test fails:** STOP. Do NOT stack a second fix. Go back to the dual-run trace, find the FIRST diverging branch/variable, fix the root cause, re-run. (systematic-debugging: no fix without root-cause first.)
8. **Commit** the step (conventional commit, no Claude attribution per R1) and update `docs/ECC/PROGRESS.md` + `docs/ECC/planning/main_crypto.md`.

### Order of steps (from OOP-REFACTOR-PLAN.md §4)

1. Extract `TrackerQuery` bodies (`trackActive` etc., monolith 973–1085) — low risk
2. Extract `RowEmitter` from mixin (`DataDetailTable`, 1828+) — low risk
3. Extract `MagF02` (`F02RRTrack`, 269–466)
4. Extract `MagF03` (`F03HITTrack`/`F03STPTrack`/`F03`, 467–741) — **critical: F-013 zombie reinsert path must match exactly**
5. Extract `CapRoute` (`PrepCap`/`InitCap`/`DoubleTrack` + cap-buy dispatch) — 7 phases
6. Extract `MagF01` (`Magroute`, 1086–1671, 585L) — split into 4 sub-routes; **largest parity lever**
7. Delete the 6 mixin files; slim `TrackerProcessor` to a thin dispatcher
8. Extract `HlocProcessor` (`base_indicator.py`) — `macd`/`signal` are stateless fns; only reset `initial_sma`,`latest_ema12/26`
9. Extract `CycleState`; remove `GlobalState` singleton (one field at a time, 277 tests after each)
10. Rewrite parity harness in **Polars** (remove Pandas from production)

### Constraints (verify before every commit)

- R3/R13: `reference_main_crypto/` + `reference_static_data_aqsingle/` are READ-ONLY — never modify.
- R5: every extracted method produces IDENTICAL output to its reference function (dual-run proven).
- R12: full test ladder before session end; red tests = PARTIAL, never report SUCCESS.
- Gold standard: OOP · local variables (no `global`) · Polars over Pandas · ≤400 lines/file · ≤50 lines/method · `@dataclass(frozen=True)` for data containers.
- R1: commit + push allowed; never add Claude as co-author.
- Parity ground truth: ONLY `main_crypto` vs `reference_main_crypto` (cold npy), or `compare_output.py` (May 2025 full-output). NEVER vs `reference_static_data_aqsingle/*.csv` (warm EMA, F-001).

### Start

Begin with **Step 1 (TrackerQuery)**. Read `reference_main_crypto/modules/cycles/__init__.py` lines 973–1085 in full, then follow the 8-point execution protocol above. Do not skip the dual-run logging. Do not batch multiple steps. Report the dual-run trace comparison for Step 1 before moving to Step 2.

## ▲▲▲ COPY TO HERE ▲▲▲

---

## Notes for the operator (not part of the prompt)

- This prompt assumes the OOP scaffold from Session 114 exists (`routes/base.py`, `cap_route.py`, `mag_f01/f02/f03.py` stubs, `tracker.py` TrackerQuery stub).
- `compare_output.py` and dual-run test files live under `main_crypto/tests/` which is **gitignored** in the main_crypto repo — they stay local.
- Run one step per session if needed; Steps 5–6 (CapRoute, MagF01) are multi-session each.
- After Step 6, expect the biggest parity jump — most of the current 38–48% gap lives in `Magroute()`.
