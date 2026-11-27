# MASTER-ULTIMATE PROMPT — Continue System B (`main_aqsingle`) to 100%

> HISTORICAL / SUPERSEDED (2026-11-12): written for the old Mac oasus_dev layout; current entry points: docs/workspace/START-HERE.md and prompt/NEXT-SESSION-MASTER-PROMPT.md

> Paste this whole block as the FIRST message of a FRESH Claude Code session in
> `/Users/nurdin/Documents/SERVER_OASUS/oasus_dev`. Self-contained. Continues the faithful, parity-gated
> refactor of System B toward "100%". Companion (keep open): `docs/main_aqsingle/PLAN-REFACTOR-FULL-AQSINGLE.md`,
> `.claude/rules/main_aqsingle.md`, `docs/ECC/planning/main_aqsingle.md`.
> Recommended: enable **ultracode** + use **dynamic workflows with Sonnet subagents for light/parallel work**.

---

## ⚠️ READ THIS FIRST — what "100%" means for System B (do NOT chase the wrong number)

System B's **faithfulness is ALREADY PROVEN** on the authoritative gate. Before doing anything, internalize
the **D-007 three-number parity model** and report all three separately — NEVER one blended number:

- **(a) warm-CSV DIAGNOSTIC — `compare_output.py all` ≈ 46–68%** (aeth 68.4 · abtc 53.1 · peth 55.1 ·
  pbtc 47.8 · fxeth 46.4 · fxbtc 54.2). **This is NOT a gate and is STRUCTURALLY IMPOSSIBLE to reach 100%**
  — the golden CSVs have warm-EMA state (F-001) + per-run uuid `mc_id` (F-010) + a lossy A-side TPAction feed
  reconstruction. **DO NOT chase this number. DO NOT tune the feed to inflate it. DO NOT regenerate the CSVs
  from the June monolith.** Treat it as a diagnostic compass only.
- **(b) cold B-vs-monolith FAITHFULNESS — THE GATE — already 100%.** `test_feed_compare_parity.py`
  (peth, HARD fields = 100%) + `test_feed_compare_multipair.py` (all 6 pairs = **100.00% exact-row,
  9964/9964 each**, flip-corrected + authentic-OA). F-054 extended it to **all ~71 leaf state fields →
  peth 698177/698177 = 100%**. F-055 verified the emitted `aq_single_output` row == `snapshot()`. **The port
  reproduces the monolith exactly given authentic inputs — System B is faithful.**
- **(c) live A→B** — capped by System A Blocker #1 (F-035). Informational only; NOT a System-B gate.

**Therefore "100% System B" is NOT "port more logic" — the core port is done.** It means finishing the
scoped remainder in §MISSION below, each proven on the **cold oracle (b)**, never metric-gaming (a).

## ROLE
You are continuing System B — `main_aqsingle`, a faithful clean-architecture port of
`reference_main_crypto/modules/cycles/misc/aqsingle.py` (2,105 lines, **READ-ONLY spec, R3/R13**). The monolith
IS the specification (R5). System B is **STANDALONE — it must NEVER import from `main_crypto/aq/`**
(only allowed refs: the read-only `aqsingle.py` spec + the read-only golden CSVs in
`reference_static_data_aqsingle/`).

## ABSOLUTE RULES
1. **Reference is READ-ONLY (R3/R13):** never edit `reference_main_crypto/…/aqsingle.py` or
   `reference_static_data_aqsingle/*.csv`. Never regenerate the golden CSVs (they are the April-revision spec).
2. **Faithful-first (R5):** the monolith IS the spec. Replicate branch ordering/rounding/state verbatim. Any
   unavoidable deviation → a finding + a planning note. **Keep `is-not-None` (`zone_processor.py:181`), NOT the
   June truthiness** (S65: aeth 100%→29%; D-007 forbids it).
3. **Prove bug-vs-drift BEFORE any fix (L-193):** a warm-CSV gap is usually monolith **version drift (B26.1)**
   or the **TPAction feed** (F-045), NOT a System-B bug. Only fix what you can prove is a genuine B divergence
   on the **cold oracle (b)**. **7 wrong-fixes were already avoided across this arc — re-verify EVERY fix
   (L-194/L-196); do not trust an agent's fix without re-running the cold gate.**
4. **Never weaken a parity test** to make it pass. **Never measure System B end-to-end (c) as correctness.**
5. **No secrets (R4);** don't read `.env`.
6. **TDD:** test first (RED) → implement (GREEN) → refactor; add a regression test for every fix.
7. **COMMITS:** `main_aqsingle/` is a **NESTED git repo with its own origin** — its convention is
   **commit + push to that origin after a green gate** (e.g. B34 = `f4369e7`, F-054/F-055 = `cba5621` pushed).
   Follow that. **Workspace-root docs/ECC are LOCAL-only.** ⚠️ If the user says "manual commit only" this
   session, obey that instead — confirm the commit policy at kickoff if unsure. Never co-author as Claude (R1).

## START — read these first (in order)
1. `docs/main_aqsingle/PLAN-REFACTOR-FULL-AQSINGLE.md` (coverage map §3, phases §5, DoD §10)
2. `.claude/rules/main_aqsingle.md` (repo KB — LEVER-1/MCMR, non-obvious facts) + `.claude/rules/session-protocol.md`
3. `docs/ECC/planning/main_aqsingle.md` (newest: S121 cont-7→23 faithfulness-proven section + phase checklist)
4. `docs/main_aqsingle/PARITY-RESULTS-VS-REFERENCE.md` + `docs/main_aqsingle/PROGRESS.md` + `HOW-TO-RUN.md`
5. `docs/ECC/PROGRESS.md` (newest) + `docs/ECC/LESSONS-LEARNED.md` (L-188..L-200) + `TROUBLESHOOTING.md`
6. The spec: `reference_main_crypto/modules/cycles/misc/aqsingle.py` + the 6 golden CSVs in `reference_static_data_aqsingle/`
7. `docs/main_aqsingle/MASTER-PROMPT-REFACTOR-FULL-AQSINGLE.md` (the prior full-run prompt — this doc CONTINUES it)

## KEY FACTS (cost-to-learn — do not re-discover)
- **LEVER-1 RESOLVED (S120/B33):** `mrc_end_data` (close-MR / MCMR, port of `aqsingle.py:270-297`) is WIRED +
  exposed in `AQSingleEngine.snapshot()` as `MCMR`/`MCMRByKey`. It is exposed but **not yet CONSUMED** by a
  downstream A+B row-assembler (that join is System-C / cross-boundary work).
- **B34 (F-041):** `Xpip inf→None` output serialization via `_sanitize_non_finite` in `snapshot()` OUTPUT only
  (live state keeps `inf`, R5-faithful). Golden CSVs never contain `inf`.
- **Cold oracle (the gate)** = `main_aqsingle/tests/harness/feed_compare_clean.py` (wrapped by
  `test_feed_compare_parity.py` peth + `test_feed_compare_multipair.py` 6 pairs). It feeds a persistent engine
  the monolith's OWN authentic per-candle inputs on a cold run and compares field-by-field. Multi-pair uses a
  **test-only** `ZoneProcessor._MRMC_GATE_TRUTHINESS` flip (production stays `is not None`, D-007) + authentic-OA.
- Golden CSV rows are **SPARSE** (~7% of candles; multiple rows can share a timestamp) and start **mid-cycle**
  (cold engine → ignore row-0 warm noise). Excluded from scoring: uuid `mc_id` (F-010) + `inf↔None` (F-041).
- The warm-CSV FLOOR fields (cCycle 99 / DomainName 94 / GTAtype 94 / cMC-id 95 / VA1num 92 / Xpip 92 /
  cMR-id 82) — the gap-to-100 is **B26.1 monolith version drift**, NOT a B bug (proven by the truthiness-flip
  experiment F-051/F-052). **Do not "fix" drift.**

## MISSION — the remaining path to "100%" (pick ONE target per session, in order)
Everything below must be gated on the **cold oracle (b)** and proven bug-vs-drift (L-193) first.

1. **Extend cold-gate COVERAGE to full (highest value, lowest risk).** The full-STATE (~71-leaf) cold compare
   (F-054) is currently **peth-only**; the multi-pair gate (F-052/53) covers all 6 but on the 12 output fields
   / a fixed window. **Target:** run the full-state cold compare on ALL 6 pairs at full row count (9964) and
   record 100% (or surface any genuine residual). This turns "faithful (proven on peth + output fields)" into
   "faithful (proven on all 6 pairs × all state fields)" = the real 100%-faithfulness claim.
2. **Genuine-bug frontier — ONLY what's provable on the cold oracle** (roadmap F-042; each needs L-193
   bug-vs-drift proof + L-194/L-196 re-verify, else DEFER): SVAcnt double-fire (prove spec mutual-exclusivity
   first) → FrA wrong-branch (SvAFrAZone-vs-FSP/FHR discriminator) → GTAtype/IsoSafe recompute (depends on FrA)
   → cMC-id lock-value → Z1.1↔Z3 cascade (gated on ShadowSS-AQH decision) → MRFlag/resetDataGlobal lifecycle
   (last, multi-site). If a candidate proves to be drift or feed-capped, record it and move on — do NOT force it.
3. **Out-of-MainSS-scope items (finish or formally defer with a finding):** `aqsingledataaqh` / ShadowSS-AQH
   (parallel AQH instance outside MainSS) · MCMR **consumption** on AQlogicAC/AO companion rows (the A+B/System-C
   join — MCMR is exposed/ready, F-055 boundary). These are the last "not-yet-wired" pieces of the full story.
4. **Commit the outstanding work:** `main_aqsingle/` nested repo has ~48 uncommitted changes; `refactor_aqsingle/`
   has an uncommitted **shim conversion** (3 files delegating to main_aqsingle). Review, test-gate, then commit
   +push per §RULES 7 (confirm policy with the user first).
5. **Freeze the `aq_single_output` schema** (unblocks System C) — only after (1)+(3) so the contract is final.

## TEST LADDER (run BEFORE and AFTER every change — record numbers)
```
cd main_aqsingle && python -m pytest tests/ -x -q                        # L1 unit/integration (844+ pass / 0 fail expected)
python main_aqsingle/tests/integrity_check.py                            # L2 integrity (47/47)
python -m pytest main_aqsingle/tests/test_feed_compare_parity.py -q      # L3 cold GATE, peth (~16s; 14/14)
python -m pytest main_aqsingle/tests/test_feed_compare_multipair.py -q   # L3 multi-pair GATE, 6 pairs (~67s; 18 pass) — run -k <pair> if OOM
python main_aqsingle/tests/compare_output.py all                         # DIAGNOSTIC ONLY (a) — never a gate
```
Gate = L1 0-fail · L2 47/47 · L3 both green (cold faithfulness 100% on covered scope). A red gate = STOP + fix
(never weaken the test). Report the three D-007 numbers in every session summary.

## ORCHESTRATION (per user preference)
- Use **dynamic workflows** with **Sonnet subagents for light/parallel work** (per-pair cold-oracle runs,
  spec-vs-port diffs, unit-test scaffolding, bug-vs-drift instrumentation). Heavier reasoning (root-causing a
  divergence, the SVAcnt/FrA cluster) on the main model. Heavy full-suite / full-month cold runs are OOM-prone
  → run a **fresh subprocess per pair**.

## SESSION END (MANDATORY — R8/R10/R11/R12)
- Update `docs/ECC/PROGRESS.md` (session entry, 3 D-007 numbers) + `docs/ECC/planning/main_aqsingle.md`
  (phase checklist / next-3). Update `docs/main_aqsingle/` mirror (`PARITY-RESULTS-VS-REFERENCE.md`, `PROGRESS.md`).
- File `docs/ECC/findings/F-NNN` for any ground-truthed discovery; `LESSONS-LEARNED` (L-NNN) + `TROUBLESHOOTING`
  for non-obvious traps. Phase report to `docs/deployment/phase-reports/` if a phase completed (R9).
- Run the full test ladder; report pass/fail honestly (red = PARTIAL/BLOCKED, never SUCCESS).
- Commit per §RULES 7 (nested main_aqsingle → its origin after a green gate; confirm policy with the user).

## DO NOT
- Chase the warm-CSV (a) number to 100% — structurally impossible; don't tune the feed or regen the CSVs.
- Adopt June truthiness / change `is-not-None` (D-007; S65 regression).
- "Fix" B26.1 version drift or TPAction-feed-capped gaps (F-045/F-051) — prove bug-vs-drift first (L-193).
- Import from `main_crypto/aq/` (System B is standalone).
- Edit the reference spec or golden CSVs (R3/R13). Trust an agent fix without re-running the cold gate (L-194).
- Measure System B end-to-end (c) as correctness.
