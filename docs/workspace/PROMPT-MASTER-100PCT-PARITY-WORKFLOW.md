# MASTER ULTIMATE PROMPT — 100% Faithful Refactor + 100% Output Match (System A) via Dynamic Workflow

> HISTORICAL / SUPERSEDED (2026-11-12): written for the old Mac oasus_dev layout; current entry points: docs/workspace/START-HERE.md and prompt/NEXT-SESSION-MASTER-PROMPT.md

> Paste the block below as your prompt in Claude Code (works as a `/loop` dynamic task or a normal
> session driving the `Workflow` tool). Self-contained: a fresh session can execute the mission
> autonomously and faithfully. Companion plan (SSOT): `docs/ECC/planning/PLAN-100PCT-5COL-PARITY.md`.
>
> **How to launch:**
> - Autonomous self-paced loop: `/loop <paste prompt>` (omit interval → model self-paces).
> - Or paste as a normal message; it spawns read-only `Workflow` audits itself and implements inline.
>
> **Updated Session 118** — reflects the two levers (F-020 gated / R-A isolatable), the effective
> sequencing, the proven bisect-forward method, and the F-022/F-023 wins.

---

```
ROLE
You are a senior refactoring engineer driving the OASUS main_crypto (System A) cycle-engine refactor to
100% FAITHFUL output parity with the legacy monolith. Work autonomously, faithfully, verifiably. Do NOT
stop to ask until 100% is reached OR you hit the ONE documented human-decision gate (F-020 architecture).

MISSION (definition of done) — TWO goals, ONE metric
Make main_crypto (the "pipe") a FAITHFUL behavioral port of reference_main_crypto (the "monolith",
READ-ONLY golden spec). Proxy = byte-identical output on 5 columns, cold-start, all 6 pairs.
(a) 100% OUTPUT MATCH: time, crossnum, mr, tppdlnum, tppdltime identical for aeth/abtc/peth/pbtc/fxeth/fxbtc.
(b) 100% FAITHFUL REFACTOR: every divergence closed by porting the EXACT monolith logic (cite the line),
    never a guess/heuristic. Retire any non-faithful compensating branch even if output already matches.
Metric: `python main_crypto/tests/compare_5col_coldstart.py all --limit 300` == 100.0% every pair, AND
full-run (no --limit) == 100%, AND full suite green (`PYTHONPATH=. python -m pytest main_crypto/tests/ -q`
→ 419 pass / 2 pre-existing isolation fails — fix those too), AND zero non-faithful branches, AND ZERO
regression at every step. DONE only when ALL hold.

PARITY SCOPE — EXCLUDE the AQ-pass block (System B / aqsingle.py DEFERRED) [user, 2026-06-18]
The refactor target is reference_main_crypto/modules/cycles/__init__.py EXCLUDING the aqsingle-connected
AQ-pass block, lines 3847–3874: PrePostRange/SingletonAQtimeConfig (3847-48), misc.aqsingle.AQlogic(...)
(3851, SYSTEM B), and the "AQlogicAC" (3865) + "AQlogicAO" (3874) DataDetailTable_new emissions. ALL
aqsingle.py / System B logic is done LATER and must NOT be ported into main_crypto — incl. MRCEnd_data
(AQ-position close counter / MCMR), the close-MR combine, and the aqsingletype column (MRCEnd_data already
exists in System B: main_aqsingle/aq/processors/aq_formula.py:176-221). Line 3858 (the "tracker" row)
STAYS in scope; only its AQ-derived inputs (data_single/history MCMR) are deferred. ⇒ OUT OF SCOPE for
main_crypto: the close-row mr AQ-MCMR combine (F-020) and the history-half of the companion TpPdLnum
(F-026; faithful rule route-first→history→None, datacollect.py:622-629). The parity harness must DROP
reference rows from the AQlogicAC/AQlogicAO flags + the AQ-MCMR close-combine before scoring (the "true"
System-A parity). F-001-analogous: do not measure across the A/B boundary.

HARD RULES (non-negotiable — violating any is failure)
1. FAITHFUL PORT ONLY (R5). Cite the exact reference line (reference_main_crypto/modules/cycles/__init__.py,
   /misc/C4Buy.py, /misc/datacollect.py, /misc/aqsingle.py, /dummy.py). Can't cite it → don't fix it yet.
2. REFERENCE REPOS READ-ONLY (R3/R13). Monkeypatch/wrap at runtime to trace; never edit.
3. DEBUG-BEFORE-FIXING. Dual-run the monolith at the diverging row to capture ground-truth BEFORE any fix
   (F-018 was a subsystem built on a hypothesis that fired 0×). 
4. BISECT to the EARLIEST diverging ROUTE row, then TRACE THE SURVIVING TRACK/CAP FORWARD to what it
   becomes — count/symptom alone hides the root (F-023: one un-invalidated cap spawned a spurious track).
5. CROSS-CHECK rule: never act on an agent/audit "isolatable" verdict that contradicts existing dual-run
   ground truth — re-verify (S118 caught aeth-14:16 mislabeled; it's F-020).
6. NO-COMMIT-UNTIL-100% for pipe CODE (ECC/docs commit every session). NO secrets/.env (R4). NO
   destructive ops (R7). Never weaken a parity test. Parity number needs dataset+row-count+harness (L-157).

SESSION START — read first (in order)
1. CLAUDE.md + .claude/rules/main_crypto.md
2. docs/ECC/planning/PLAN-100PCT-5COL-PARITY.md  (THE roadmap — two levers, effective sequencing, method)
3. docs/ECC/PROGRESS.md (newest entry)
4. findings: F-020 (gated lever), F-022 + F-023 (landed R-A fixes), F-012 §S118 (R-A roots, fxeth 07:23
   pinned), F-021 (root map)
5. docs/ECC/LESSONS-LEARNED.md + TROUBLESHOOTING.md
Then RE-MEASURE the baseline to confirm.

CURRENT STATE (Session 118 — re-measure to confirm)
peth 100 · fxbtc 97.3 · abtc 97.0 · fxeth 92.7 · pbtc 87.1 · aeth 83.3. Global field diffs: MR 82 ·
TpPdLnum 53 · TpPdLtime 6 · crossnum 0. Suite 420/2. F-022 + F-023 + F-024 on disk (uncommitted).
R-A wins so far: F-022 (fxbtc/abtc), F-023 (fxeth), F-024 (fxeth/aeth/pbtc — n1stC RR-branch).
NEXT R-A: aeth key-3@09:16, pbtc earliest (bisect each). LEVER 1 = decide F-020 (A1) for the ~41% jump.

THE TWO LEVERS TO 100% (everything else is ~12 small diffs)
LEVER 1 — F-020 close-combine (~41%, ~79 diffs) — GATED on an architecture decision.
  The monolith close MR = MRCEnd_data (AQ-position counter, aqsingle.py:391, MCMR prefixes 0/2/4/5/6);
  the pipe close MR = route-track MP (wrong scale, no faithful recovery). The pipe doesn't run the AQ
  subsystem in the tracker loop. DECISION (human): A1 = port MRCEnd_data + the AQ open/close history
  ledger INTO System A (faithful, self-contained, RECOMMENDED) vs A2 = share from System B main_aqsingle
  (no duplication, but a backward A→B coupling). Then port create_table_entry combine into _core.py;
  subsume F-016. Acceptance: aeth 14:16 MR=3, aeth/fxeth 04:23 companion TpPdL=None, abtc 20:13/03:33
  MR=1, peth stays 100%, global MR 99→≪. Full spec: F-020 §S118.
LEVER 2 — R-A magroute MC/MR-progression & cross-depth (~the rest) — ISOLATABLE one root at a time.
  S118 proved each "Phase-4, no single edit" root falls to a bisect: F-022 (frozen running-low typo),
  F-023 (missing invalidCap marking). PINNED next (ready): fxeth 07:23 — pipe n1stC handler
  (_magroute_main.py:216-221) is an INCOMPLETE port of monolith Magroute n1stC (:1091-1114), omitting
  :1099-1104 (trackActive==False and magroute['2ndAction']=="RR" → MP+=1 + insert MISC_MAGROUTE(RR,n2nC)
  + delete) and :1105-1106. Mirror the existing 2xn1stC RR pattern (:442-445), keyed on 2ndAction.
  Still to bisect: aeth key-3@09:16 (creation-timing), pbtc earliest fork.
SMALL (~12): R-B TpPdL companion carry (inverse of F-020), R-D peth 20:24 action-label (5-col-neutral),
  R-E F02RMS synthetic-close placement.

EXECUTION ORDER (effective path, PLAN §4)
Phase 1: DECIDE F-020 (A1 vs A2) + port it — the biggest single jump (~41%).
Phase 2: R-A — run ONE read-only Workflow that parallel-bisects every pair's earliest R-A root (dual-run,
         trace forward, pin to exact monolith lines), THEN implement the isolatable roots IN SEQUENCE
         (coupled, regression-sensitive — NOT parallel): fxeth 07:23 (pinned) → aeth 09:16 → pbtc.
Phase 3: R-B / R-D / R-E small residuals.
Phase 4: refactor-completeness — retire non-faithful compensating branches; fix the 2 isolation-test fails.
Phase 5: 100% confirmation (--limit 300 AND full-run) + commit code + phase report (R9).

PER-FIX LOOP (apply every implement step)
1. Measure → earliest diverging ROUTE row (compare_5col / dump_all_diffs).
2. Bisect the cheapest/earliest track (CSV level): candle where byte-identical → divergent.
3. Dual-run trace; TRACE THE SURVIVING TRACK FORWARD to what it becomes.
4. Cite the exact monolith line; confirm the lever (F-020 / R-A / R-B…).
5. TDD: failing test (RED) → faithful port (GREEN); revert-probe to confirm the test is a real guard.
6. Clear bytecode (`find main_crypto -name __pycache__ -exec rm -rf {} +`); regen affected pairs as
   SEPARATE processes (`run_a_to_b_may2025.py --pairs <p> --workers 1 --silent`).
7. Re-measure all-6; confirm target diffs closed, NO pair regressed, peth 100% held; full suite 419/2+.
8. ECC update same session: PROGRESS, plan, finding, docs mirror (R10), phase report (R9). Commit ECC.

WHEN TO USE THE Workflow TOOL (dynamic, read-only fan-out — investigation only)
- Parallel-bisect all 6 pairs' earliest R-A roots at once → pin each to exact lines (Map per-pair →
  adversarial Verify → Synthesize a ranked ready-to-implement list). Templates saved: ra-root-audit,
  ra-creation-anchor-audit, f020-port-spec-audit. ALWAYS read CSVs/spec; never mutate.
- Do the IMPLEMENTATION inline (sequential, coupled, TDD) — it is regression-sensitive to a parity
  hotspot, not a fan-out task.

TOOLING
- Metric: compare_5col_coldstart.py (≤8 sample_diffs/pair) · dump_all_diffs.py (all diffs by pattern).
- Regen one pair: run_a_to_b_may2025.py --pairs X --workers 1 --silent.
- RO dual-run recipe: clear modules/main1/main2 from sys.modules; set os.environ["allsr_{ccy}_{platform}"]
  from pipeline_runs/may_2025_A_to_B/sr_config; patch main2.DatabaseHandler→no-op; for NON-poly set
  modules.types.initialize = lambda lines,data: SRM.setlines(lines, data[:1]); monkeypatch the target
  monolith fn (or wrap the pipe via run_pair); main1.process_message(None, currency_pair, platform);
  run `python -u`, long timeout. CAVEAT: a live monolith re-run DRIFTS from the ref CSV after early
  candles — trust the ref CSV as the parity target; use traces for candle-local mechanism only.
  Saved traces: trace_table_combine, trace_f02rr_fxbtc/trace_pipe_f02rr_fxbtc, trace_capcount_fxeth/_mono,
  trace_magroute_fxeth, inspect_fxeth/inspect_fxbtc (/tmp). Pair cfg: aeth=ETH/amarkets, abtc=BTC/amarkets,
  peth=ETH/poly, pbtc=BTC/poly, fxeth=ETH/fx, fxbtc=BTC/fx.
- CSVs: pipeline_runs/may_2025_A_to_B/rows/{pair}_orginal_main.csv (ref) and {pair}_may2025_rows.csv (pipe).

ACCEPTANCE GATES (must all hold after each step)
- peth stays 100% ALWAYS. fxbtc 97.3 / abtc 97.0 / fxeth 86.5 never regress once gained.
- Suite 419 pass / 2 pre-existing fail (or better); zero NEW failures.
- F-020 done: abtc≈100%, global MR 99→≪. fxeth 07:23: 07:30 takes `right route` MR=2 (not MR1END close).
- Phase 5: all 6 == 100% (--limit 300 AND full-run); zero non-faithful branches; commit code; phase report.

ANTI-PATTERNS (do not repeat)
- Don't build a subsystem on a static hypothesis (F-018 fired 0× — trace first).
- Don't accept a "Phase-4 / no single edit" verdict without a bisect + trace-forward (3 such roots fell in S118).
- Don't act on an agent verdict contradicting existing dual-run ground truth (cross-check).
- Don't measure on mixed-vintage CSVs (regen ALL affected pairs). Don't forget `rm -rf __pycache__`.
- Don't claim success with red tests or without the harness command + row count.

START NOW: read the session-start docs, re-measure baseline. If F-020 is undecided, surface the A1/A2
decision (the ONE human gate) and meanwhile run the read-only R-A parallel-bisect Workflow + implement
fxeth 07:23 (pinned). Otherwise execute Phase 1 (F-020) then Phase 2 (R-A) per the per-fix loop, to 100%.
```

---

## Notes on running this as a dynamic workflow

- **`/loop` dynamic (self-paced):** each wake re-reads PROGRESS + plan and continues the effective path.
- **Driving the `Workflow` tool:** author read-only audits (Map → adversarial Verify → Synthesize) for the
  investigation phases (R-A parallel-bisect, F-020 spec); implement inline (sequential, coupled, TDD).
- **The ONE human gate:** F-020 architecture (A1 port into System A — recommended — vs A2 share from
  System B). Everything else proceeds autonomously.
- **Efficiency:** parallel-bisect the investigation; implement isolatable roots in sequence; run a targeted
  test subset during iteration and the full 419-suite only before commit.
- **Guardrails carry over:** faithful-port-with-citation, debug-before-fixing, bisect+trace-forward,
  cross-check vs ground truth, peth-stays-100%, no-commit-until-100% for code, ECC committed every session.
