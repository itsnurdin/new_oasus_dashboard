# PLAN — 100% Faithful Refactor + 100% Output Match (System A: main_crypto vs reference_main_crypto)

> **Single source of truth** for reaching BOTH (a) 100% faithful code refactor and (b) 100% 5-column
> output match on all 6 pairs. Owns the roadmap; references granular findings (F-0xx) for mechanism detail.
> **Last updated: Session 118 (2026-06-17)** — full rewrite for the effective path to 100%.
> Companion (execution): [`docs/PROMPT-MASTER-100PCT-PARITY-WORKFLOW.md`](../../PROMPT-MASTER-100PCT-PARITY-WORKFLOW.md).

---

## 1. Mission & Definition of Done

**Two goals, one metric.** The refactor (`main_crypto`, the "pipe") must be a **faithful behavioral
port** of the legacy monolith (`reference_main_crypto`, READ-ONLY golden spec, R5/R13). The proxy for
"faithful" is **byte-identical output on 5 columns**, cold-start, all 6 pairs:

- **(a) 100% OUTPUT MATCH** — `time`, `crossnum`, `mr`, `tppdlnum`, `tppdltime` identical for
  aeth, abtc, peth, pbtc, fxeth, fxbtc on the same cold-start May-2025 npy.
- **(b) 100% FAITHFUL REFACTOR** — every divergence closed by porting the **exact** monolith logic
  (cite the line), never by guessing/heuristics. When (a) = 100% with zero non-faithful patches, (b)
  is achieved by construction. Any remaining non-faithful compensating branch (e.g. a guard absent
  from the spec) is a refactor defect even if output matches — track and retire them.

**Metric / harness:** `python main_crypto/tests/compare_5col_coldstart.py <pair|all> --limit N`
(triple-key align on `(time, crossnum, action)`; the ONLY valid comparison — NOT vs
`reference_static_data_aqsingle/*.csv`, which are warm-EMA production exports, F-001).

### ⛔ PARITY SCOPE — EXCLUDE the AQ-pass block (System B / `aqsingle.py` DEFERRED) — user, 2026-06-18

**The System-A refactor target is `reference_main_crypto/modules/cycles/__init__.py` EXCLUDING the
aqsingle-connected AQ-pass block, lines 3847–3874:** `PrePostRange`/`SingletonAQtimeConfig` (3847-3848),
the `misc.aqsingle.AQlogic(...)` call (3851, **System B**), and the `AQlogicAC` (3865) + `AQlogicAO`
(3874) `DataDetailTable_new` emissions. **ALL `aqsingle.py`/System B logic is done LATER and must NOT be
ported into `main_crypto`** — incl. `MRCEnd_data` (AQ-position close counter / MCMR), the close-MR
combine, and the **aqsingletype** column (`MRCEnd_data` already lives in System B,
`main_aqsingle/aq/processors/aq_formula.py:176-221`). Line `3858` (the `"tracker"` row) STAYS in scope;
only its AQ-derived inputs (`data_single`/`history` MCMR) are deferred.
- **Out of System-A scope (do NOT chase in main_crypto):** the close-row `mr` AQ-MCMR combine (**F-020**)
  and the history-half of the companion TpPdLnum (**F-026**; faithful rule route-first→history→None,
  `datacollect.py:622-629`, route-first half implementable in A). F-001-analogous: don't measure across
  the A/B boundary.
- **Harness action:** drop reference rows from the `AQlogicAC`/`AQlogicAO` flags + the AQ-MCMR
  close-combine before scoring → the "true" System-A parity (DoD below is measured on THIS scoped set).

**DONE when ALL hold simultaneously (on the AQ-block-EXCLUDED scoped set):**
1. `compare_5col_coldstart.py all --limit 300` = **100.0%** every pair, AND
2. full-run (no `--limit`) = **100.0%** every pair, AND
3. full suite green: `PYTHONPATH=. python -m pytest main_crypto/tests/ -q` (baseline 419 pass / 2
   pre-existing global-tracker isolation fails — fix those too for a clean (b)), AND
4. **zero non-faithful compensating branches remain** (each fix cites an exact monolith line), AND
5. **zero regression** at every step; phase report (R9) filed; pipe code committed (no-commit rule lifts).

**Hard constraints (non-negotiable):**
- **Faithful port only (R5).** Every fix cites the exact reference line (`__init__.py` / `C4Buy.py` /
  `datacollect.py` / `dummy.py` / `aqsingle.py`). Can't cite it → don't fix it yet.
- **Reference repos READ-ONLY (R3/R13).** Wrap/monkeypatch at runtime to trace; never edit.
- **Debug-before-fixing.** Dual-run the monolith at the diverging row to capture ground-truth inputs
  BEFORE writing any fix (F-018 was a subsystem built on a hypothesis that fired 0×; do the trace).
- **Bisect to the EARLIEST divergence, then trace the surviving track/cap FORWARD** to what it becomes
  — count/symptom alone hides the root (F-023 lesson: one un-invalidated cap spawned a spurious track).
- **No-commit-until-100% for pipe CODE** (ECC/docs commit every session). **No secrets/.env (R4). No
  destructive ops (R7).** A parity number without dataset+row-count+harness is meaningless (L-157).

---

## 2. Current State (Session 118) — 5 of 6 pairs ≥ 86%, MR the dominant remaining field

| Pair | 5-col match | gap driver |
|------|------:|------|
| peth | **100.0%** | DONE (only R-D action-label alignment artifact; 5 fields match) |
| fxbtc | **97.3%** | residual R-A (other tracks) |
| abtc | **97.0%** | F-020 (gated) + R-E |
| aeth | **93.0%** | **F-025 (+9.7)**; residual R-A (later roots) + F-020 (gated) |
| fxeth | **92.7%** | F-024 (+6.2); residual F-020 (gated) + R-A |
| pbtc | 87.1% | F-024 (+0.4); R-A (own earliest root) + F-020 (gated) |

**Global field diffs (vs reference, 300 rows/pair):** MR **55** · TpPdLnum (abtc/pbtc/fxeth residual) ·
crossnum **0 (100%)**. Suite **423 pass / 2 pre-existing fail** (3 new F-025 tests). (S117 baseline was
MR 125; S118 progression 125→106→99→82→**55** via F-022/23/24/**25**.) **aeth now 3rd-highest pair.**

### 2b. SCOPED parity (AQ-pass EXCLUDED — the TRUE System-A target) — Session 118

After applying the §Parity-Scope exclusion to the harness (`compare_5col_coldstart.py`: drop
AQlogicAC/AO rows + the F-020 coincident-close tracker-MR combine; `--full` restores old behavior):

| Pair | full | **SCOPED** | scoped gap driver |
|------|-----:|-----------:|------|
| peth | 100.0% | **100.0%** | DONE |
| abtc | 97.0% | **99.5%** | 1 R-A MR + tiny residual |
| fxbtc | 97.3% | **99.5%** | residual R-A |
| aeth | 93.0% | **98.1%** | 1 R-A MR (16:03) + residual |
| fxeth | 92.7% | **96.4%** | R-A MR (07:36/16:03) + NoTime 20 (missing tracks) |
| pbtc | 87.1% | **92.9%** | R-A MR (11:42) + NoTime 29 (missing tracks) + TpPdLnum |

**Scoped global MR diffs: 9** (was 55 full) — of which **4 are genuine in-scope R-A** (aeth 16:03,
pbtc 11:42, fxeth 07:36, fxeth 16:03 — all `ref=3 / pipe=2|MR2END`, an MR-progression off-by-one);
the rest are F-020 coincident-close (out of scope). **4 pairs now ≥98%.** The TRUE remaining System-A
work: (a) the ~4 R-A MR-progression off-by-ones; (b) pbtc/fxeth `NoTime` (pipe missing tracks =
deep creation-anchor R-A) + TpPdLnum. DoD is measured on THIS scoped set.

**Landed S118 (faithful, validated, zero regression):**
- **F-022** — fxbtc nn1stC-range `Lowest` gated on `t_fc==2` (typo; monolith `:401` = `tFcNum==1`) froze
  `nnPdL` → flipped the `:407` fork. Fix `t_fc==1`. → fxbtc 91.3→97.3, abtc 96.0→97.0.
- **F-023** — DoubleTrack capinsert (`_magroute_main.py:1217`) omitted the `invalidCap` marking
  (monolith `:3409`) → stale cap promoted to a spurious key-3 track. Fix: call
  `_magroute_prepare_cap_route_start`. → fxeth 83.3→86.5.
- **F-020 audited → GATED** (see §3). **R-C confirmed already faithful.** Two isolatable-fix
  hypotheses dual-run-REFUTED before any edit (aeth-14:16 = F-020 gated; fxeth-invalidCap-count).
- **fxeth 07:23 pinned to exact lines** (ready-to-implement, see §3 R-A).

---

## 3. The TWO levers to 100% (everything else is small)

### LEVER 1 — F-020 close-combine (~41% of diffs, ~79) — **GATED on an architecture decision**
[[F-020-history-close-combine-table-assembly-port]]
- **Mechanism:** the monolith assembles final rows via `DataDetailTable_new` (`__init__.py:2007`) →
  `datacollect.DataTableManager` (`create_table_entry:126`, `_process_mr_data:76`, `dataTpPdL:112`),
  fed the global `history` close-event ledger (`dummy.py:8`, appended at `open():52`/`closeV2():91`).
  When a `history` close coincides (same candle) with a route emission, MR = `mr_map(int(MCMR.split('*')[0])+1)`
  (history-first), crossnum/action/MC_id = route, TpPdL = route-first-None-stays-None; plus the
  `flag=ac` companion.
- **Why GATED:** the close MR is `MRCEnd_data` — an **AQ-position counter** (`aqsingle.py:391`, MCMR
  prefixes `0/2/4/5/6`). The pipe computes close MR from the **route-track MP** (`_mr_close_field`,
  `0→MR1END`) — a DIFFERENT scale with **no faithful recovery** (abtc 20:13 AQ `0→'1'` vs pipe
  `MR1END`; aeth 14:16 AQ `2→'3'` vs pipe `'1'`). The pipe does NOT run the AQ subsystem in System A's
  tracker loop. The combine transform is portable; the **MCMR source is not** without the AQ-close pass.
- **THE DECISION (needs human sign-off — A↔B boundary):**
  - **Option A1 — port `MRCEnd_data` into System A.** Faithful to the monolith (which runs AQ inline via
    `dummy`); replicate the AQ-position open/close ledger + `MRCEnd_data` cMP/lMP accounting inside the
    tracker loop. No A↔B coupling, but duplicates ~part of `aqsingle.py`.
  - **Option A2 — share `MRCEnd_data` from System B `main_aqsingle`** (already ports `aqsingle.py`). No
    duplication, but creates a System-A→System-B dependency (the data flow is A→B; this is a backward
    edge — coordinate with `main_aqsingle` planning).
  - **Recommendation:** A1 (faithful, self-contained, no boundary violation) unless duplication cost is
    deemed too high. Either way it is a **multi-unit subsystem port**, NOT one candle-fix.
- **Payoff:** ~79 diffs across abtc/pbtc/fxbtc/aeth/fxeth in one structural unit — the single biggest
  jump. Subsumes F-016 `_apply_close_route_combine` (terminal-only special case).

### LEVER 2 — R-A magroute MC/MR-progression & cross-depth (~the rest) — **isolatable, one root at a time**
[[F-012-magroute-main-negative-cross-hit-misclassification]]
- **Mechanism:** the pipe lands on a different/lagging MC track or its route MP runs off by a step
  (NOT a combine — no-close route rows carry the diff; all MC_ids differ). System-A magroute / cap-buy
  timing. **S118 proved these are isolatable one-by-one** (each "Phase-4, no single edit" verdict fell
  to a bisect): F-022 (frozen running-low), F-023 (missing invalidCap marking).
- **Pinned, ready-to-implement (next, highest-value):**
  - **fxeth 07:23 — pipe n1stC handler INCOMPLETE port.** `_magroute_main.py:216-221` ports only the 4
    setup lines of monolith `Magroute` n1stC (`:1091-1114`) and OMITS **`:1099-1104`**
    (`trackActive==False and magroute['2ndAction']=="RR" → data['MP']+=1` + insert `MISC_MAGROUTE`(RR,
    n2nC) + delete) and **`:1105-1106`** (`trackActive==True and EntryLogType!="" → delete`). Monolith
    MP 0→1 at 07:05; pipe stays 0 → wrong fork at 07:30. **Fix:** mirror the existing 2xn1stC RR pattern
    (`_magroute_main.py:442-445`) keyed on `magroute.get("2ndAction")=="RR"` + `TrackerQuery.track_active`.
    Multi-line lifecycle port (MP + insert + delete + magdata `'n2nC'` variant) → full validation.
- **Still to bisect (use the proven method, §6):** aeth key-3 @ 05-03 09:16 (creation-timing,
  downstream of the +1stC@08:34 close depth); pbtc earliest fork (02:26 / 11:33–13:45). Each: bisect
  cheapest/earliest → dual-run → trace forward → cite exact monolith line → port → validate.

### Small residuals (~12 diffs, after the two levers)
- **R-B** (~9) — TpPdL companion carry-gap: ref copies route TpPdL onto the non-close trailing
  companion; pipe blanks it (inverse of F-020; intertwined with the AQ-lifecycle ledger). pbtc 06:32,
  fxeth 07:05.
- **R-D** (1) — peth 20:24 action-label `HITvSTPiv,TPRMS` vs pipe `HITivSTPiv` (spelling + dropped
  `,TPRMS`). 5-col-neutral (peth already 100%); fix only for a clean alignment key + faithful action builder.
- **R-E** (~2) — F02RMS close-row placement: pipe over-emits a synthetic SA(c) nulling TpPdL where ref
  keeps the route value (inverse of F-020). abtc 07:53, fxbtc 07:53.

---

## 4. The EFFECTIVE Roadmap to 100% (re-sequenced by leverage, S118)

> Lesson from S118: strict earliest-first-per-pair is slow and serial. The fastest path is **lever
> order + parallel investigation**: decide F-020, parallel-bisect all R-A roots at once, then implement
> the isolatable ones in sequence. Each implement step keeps the per-fix loop (§6).

### Phase 0 — Standing protocol (every session)
- Regen pairs as **SEPARATE processes** (`run_a_to_b_may2025.py --pairs X --workers 1 --silent`) — the
  all-6-in-one run dies after pair 1. Clear bytecode (`find main_crypto -name __pycache__ -exec rm -rf {} +`)
  after every edit. Suite via `PYTHONPATH=.`. Measure `compare_5col_coldstart.py all --limit 300`.
- **Efficiency:** during iteration run a targeted test subset; full 419-suite only before commit.

### Phase 1 — DECIDE + EXECUTE F-020 (LEVER 1, ~41%) — *biggest single jump*
1. **Human decision:** Option A1 (port `MRCEnd_data` into System A) vs A2 (share from System B). [§3]
2. Build the AQ-position open/close `history` ledger (mirror `dummy.open/closeV2/close`) + `MRCEnd_data`
   cMP/lMP accounting at the pipe's existing open/close sites; port `create_table_entry` combine into
   `_core.py` per-candle assembly; subsume F-016.
3. **Acceptance (dual-run):** aeth 14:16 MR=3 · aeth/fxeth 04:23 companion TpPdL=None · abtc 20:13 MR=1 /
   03:33 MR=1 · peth STAYS 100% · suite green · all-6 re-measure (expect global MR 99→≪, abtc→~100%).
4. **Guards:** combine ONLY on a genuine same-candle `history` close event (no-event candle = byte-identical
   to today → peth/R-B/R-E safe). Source MCMR from the ledger, never from emitted MR strings.

### Phase 2 — R-A isolatable fixes (LEVER 2) — *parallel-bisect, then implement in sequence*
1. **Parallel investigation (one read-only Workflow):** bisect each pair's earliest R-A route divergence
   simultaneously, dual-run, trace the surviving track/cap FORWARD, and pin each to an exact monolith
   line. Output: a ranked list of pinned, ready-to-implement roots (template: the S118 audits).
2. **Implement in sequence** (coupled, regression-sensitive — NOT parallel):
   - **fxeth 07:23** n1stC RR-branch port (`:1099-1106`) — already pinned, do first.
   - aeth key-3 @ 09:16 creation-timing; pbtc earliest fork.
   - Each via the per-fix loop (§6): TDD → port faithful → regen → measure all-6 → full suite → ECC.
3. **Gate:** peth 100% + all prior gains held; suite green; each fix cites an exact monolith line.

### Phase 3 — Small residuals (R-B / R-D / R-E)
- R-B companion TpPdL carry (may fall out of F-020's ledger); R-D peth action-string (faithful builder);
  R-E F02RMS synthetic-close placement. Each small, isolated, faithful.

### Phase 4 — Refactor-completeness sweep (the "100% refactor" half of the mission)
- **Retire non-faithful compensating branches** still on disk (any guard absent from the spec that
  currently masks a divergence) — replace with the faithful upstream fix. Audit `tracker/` for these.
- Fix the **2 pre-existing global-tracker isolation test failures** (test-infra; a clean suite is part
  of "100% refactor").
- Confirm no dead/heuristic code paths remain vs the monolith for the 5-col pipeline.

### Phase 5 — 100% confirmation + commit
- `compare_5col_coldstart.py all --limit 300` = 100% all 6 · full-run (no limit) = 100% · suite green ·
  dual-run spot-checks · zero non-faithful branches · phase report (R9) · **commit pipe code** (no-commit
  rule lifts at 100%).

---

## 5. Tooling

| Tool | Purpose |
|------|---------|
| `compare_5col_coldstart.py <pair\|all> --limit N [--verbose]` | parity metric (≤8 sample_diffs/pair) |
| `dump_all_diffs.py [pair\|all]` | ALL 5-col diffs grouped by pattern (per-pair inventory) |
| `run_a_to_b_may2025.py --pairs X --workers 1 --silent` | regen ONE pair (separate process) |
| `trace_table_combine.py <pair> [HH:MM…]` | (RO) `create_table_entry` combine I/O — F-020 ground truth |
| `trace_f02rr_fxbtc.py` / `trace_pipe_f02rr_fxbtc.py` | (RO) F02RR running-low dual-run (F-022) |
| `trace_capcount_fxeth.py` / `trace_capcount_mono_fxeth.py` | (RO) cap+MAGROUTE_MAIN population (F-023) |
| `trace_magroute_fxeth.py` | (RO) `Magroute` Cross/MP/MagCrossType wrap (fxeth 07:23) |
| `inspect_fxeth.py` / `inspect_fxbtc.py` (/tmp) | (RO) CSV-level track bisect by anchor |
| Workflow `ra-root-audit` / `ra-creation-anchor-audit` (saved) | RO parallel per-pair bisect templates |

**RO trace recipe:** reset `modules`/`main1`/`main2` from sys.modules; set `allsr_{ccy}_{platform}` env
from `sr_config`; patch `DatabaseHandler`→no-op; for NON-poly set
`modules.types.initialize = lambda lines,data: SRM.setlines(lines, data[:1])`; monkeypatch the target
monolith fn (or wrap the pipe via `run_pair`); run `python -u` (full run ≈ minutes; output flushes at end).
**CAVEAT:** a live monolith re-run DRIFTS from the ref CSV after early candles (aeth 08:34) — trust the
ref CSV as the parity target; use traces only for early-candle / candle-local mechanism.

---

## 6. Proven Method (the per-fix loop + the two discipline upgrades from S118)

1. **Measure** → pick the **earliest** diverging ROUTE row (not a companion) across pairs.
2. **Bisect the cheapest/earliest track** at the CSV level: find the candle where it goes from
   byte-identical to divergent.
3. **Trace the surviving track/cap FORWARD** (dual-run, read-only) — a single un-invalidated/lagging
   element spawns the visible diff later; count/symptom alone hides it (F-023).
4. **Cite the exact monolith line** the pipe violates/omits. Confirm which lever (F-020 / R-A / R-B…).
5. **TDD:** failing test (RED) for the acceptance row → faithful port (GREEN). Revert-probe to confirm
   the test is a genuine guard.
6. **Clear bytecode → regen affected pairs (separate processes) → measure all-6 → full suite.**
7. **Validate:** target diffs closed, NO pair regressed, peth 100% held, suite 419/2 (or better).
8. **ECC update** same session (PROGRESS + this plan + finding + docs mirror R10 + phase report R9).

**Cross-check rule:** never act on an agent/audit "isolatable" verdict that contradicts existing
dual-run ground truth — re-verify (S118 caught aeth-14:16 mislabeled as an F-022 candidate; it's F-020).

---

## 7. Risk Register

| # | Risk | Mitigation |
|---|------|-----------|
| 1 | F-020 is the biggest lever but GATED on an A↔B decision | Surface the decision (§3); prefer A1 (faithful, self-contained). |
| 2 | F-020 combine over-generalizes → regresses R-B/R-E/peth | Combine ONLY on a genuine same-candle `history` close; peth is a hard gate. |
| 3 | R-A fixes touch the magroute core (drives every track) | Per-fix loop + full 419-suite + peth/abtc/fxbtc/fxeth gains as gates; revert on regression. |
| 4 | Premature "no single edit" verdict wastes the root | Bisect + trace-forward before accepting Phase-4 (S118: 3 such roots fell to a bisect). |
| 5 | Acting on an agent verdict that contradicts ground truth | Cross-check vs existing dual-run traces (§6). |
| 6 | Stale bytecode / mixed-vintage CSVs mask results | `rm -rf __pycache__` + regen ALL affected pairs before measuring. |
| 7 | Editing reference repos | READ-ONLY (R3/R13); wrap at runtime only. |
| 8 | 8-min full suite per fix slows iteration | Targeted subset during iteration; full suite before commit. |

---

## 8. Definition-of-Done Checklist (path to 100%)

- [~] **LEVER 1 — F-020:** DECIDE A1 vs A2 → port `MRCEnd_data` + ledger + combine → abtc≈100%, global
  MR 99→≪, peth 100% held. *(Gated on decision; biggest single jump.)*
- [~] **LEVER 2 — R-A:** ✅ F-022 (fxbtc/abtc) · ✅ F-023 (fxeth) · ✅ F-024 (fxeth/aeth/pbtc — n1stC
  RR-branch MP-progression) · ✅ **F-025** (aeth +9.7 — swallowed `CBSPdL=None` TypeError aborting
  `2xn1stC→to F03`; the HITFN_F03→MAGROUTE_MAIN builder leaked a present-but-None CBSPdL) · ⛔ **pbtc
  earliest = F-026 (DEFERRED)**: companion-TpPdLnum `companion_tppdl.py` peth-fitted action-heuristic is
  the WRONG AXIS (over- AND under-copies pbtc; should be crossnum/AQlogicAC-state per L-167) — GATED on
  the AQ layer + peth-100% risk → bundle with LEVER-1 AQ work · ⏭ fxbtc/abtc/fxeth residual R-A. FOUR
  isolatable wins so far (global MR 125→55);
  parallel-bisect remaining → implement in sequence. **NEW lesson (L-187): when a monolith transition
  simply doesn't happen and route/gate/depth look faithful, suspect a swallowed exception — audit all
  PdLMag/PdLHit MSPdL/CBSPdL reads for present-but-None before `>=`/`<=`.**
- [x] **R-C** — confirmed already faithful (S118).
- [ ] **R-B / R-D / R-E** — small residuals; faithful cleanup.
- [ ] **Refactor-completeness** — retire non-faithful compensating branches; fix the 2 isolation-test fails.
- [ ] **Phase 5** — all 6 = 100% (`--limit 300` AND full-run), suite green, zero non-faithful branches,
  phase report, **commit pipe code**.

**S118 standing state:** peth 100 · fxbtc 97.3 · abtc 97.0 · fxeth 92.7 · pbtc 87.1 · aeth 83.3;
global MR 82 / TpPdLnum 53 / TpPdLtime 6 / crossnum 0. F-022 + F-023 + F-024 on disk (uncommitted).
**Fastest path to 100%: decide F-020 (A1, ~41%) + parallel-bisect remaining R-A (aeth 09:16, pbtc),
then implement isolatable roots in sequence.** Three R-A wins this session prove R-A is isolatable —
the method (bisect → trace forward → cite line → port) works repeatedly.
