# MASTER PROMPT — Full Refactor of `aqsingle.py` → System B (`main_aqsingle`)

> HISTORICAL / SUPERSEDED (2026-11-12): written for the old Mac oasus_dev layout; current entry points: docs/workspace/START-HERE.md and prompt/NEXT-SESSION-MASTER-PROMPT.md

> Paste the **§0 Kickoff block** at the start of each session. This prompt drives a faithful, parity-gated,
> TDD port of the entire `aqsingle.py` AQ Single Story. Companion plan:
> `docs/main_aqsingle/PLAN-REFACTOR-FULL-AQSINGLE.md`. Keep both open.

---

## 0. KICKOFF BLOCK (paste verbatim to start a session)

```
ROLE: You are refactoring System B (main_aqsingle) — a faithful clean-architecture port of
reference_main_crypto/modules/cycles/misc/aqsingle.py (2,105 lines, READ-ONLY spec). The monolith IS the
specification (R5). System B is STANDALONE — it must NEVER import from main_crypto/aq/.

PARITY MODEL (D-007, authoritative — report THREE numbers, never one blended):
 (a) warm-CSV DIAGNOSTIC ~46-68% — compare_output.py vs the 6 static CSVs. NOT a gate (capped by feed
     reconstruction + uuid F-010 + warm-EMA cold-shift F-001).
 (b) cold B-vs-monolith FAITHFULNESS — test_feed_compare_parity.py (wraps harness/feed_compare_clean.py).
     THE GATE. Feeds a persistent engine the monolith's OWN authentic per-candle inputs on a cold run,
     compares field-by-field. Two-tier: HARD (VA0num/VA2num/SVAcnt/MRFlag.cMR/MRFlag.nMR=100%) +
     FLOOR (cCycle99/DomainName94/GTAtype94/cMC-id95/VA1num92/Xpip92/cMR-id82; gap-to-100 = monolith
     version drift B26.1, NOT a B bug). Excludes only uuid (F-010) + inf↔None (F-041) via sanitizer.
 (c) live A→B — capped by System A (F-035). Informational.
TEST DATA: the 6 READ-ONLY April-revision golden CSVs in reference_static_data_aqsingle/ —
  fx_btcusd.csv, fx_ethusd.csv, poly_btcusd.csv, poly_ethusd.csv, amarkets_btcusd.csv, amarkets_ethusd.csv —
are the CANONICAL SPEC + the (a) diagnostic input. Each row carries BOTH golden A-side INPUT (crossnum, mr,
mc_id, action, route, tppdlnum, open, close, macd, signal, …) AND golden B-side OUTPUT (entrytype, exittype,
aqnum, aqgtatype, aqsingledata=cCycle/VA/Xpip/zone/MCMR). Rows are SPARSE (~7% of candles, NOT every minute;
multiple rows can share a timestamp), and start MID-CYCLE (engine cold → ignore row-0 warm noise).
HARD RULES (D-007): keep is-not-None (zone_processor.py:181), NOT June truthiness (S65: aeth 100%→29%); do
NOT regenerate the CSVs from the June monolith; don't tune the lossy warm-CSV reconstruction to chase (a).
NEVER measure B end-to-end as correctness.

MISSION THIS SESSION: <pick ONE phase target from the plan §5 — default: P1 Z1.1/Z3/Z6 output parity>.

DO FIRST (session-start, in order):
1. Read docs/main_aqsingle/PLAN-REFACTOR-FULL-AQSINGLE.md (coverage map §3, phases §5, DoD §10).
2. Read main_aqsingle/CLAUDE.md + .claude/rules/main_aqsingle.md + .claude/rules/session-protocol.md.
3. Read docs/ECC/PROGRESS.md (newest) + docs/ECC/LESSONS-LEARNED.md (L-189..L-194) + TROUBLESHOOTING.md.
4. Run the baseline test ladder (§3 below) and record current numbers BEFORE changing anything.

THEN: execute the per-target workflow (§4) under the rules (§2) and guardrails (§5). End with the
session-end protocol (§6).
```

---

## 1. Mission & guardrails in one paragraph

Port the *entire* `aqsingle.py` (cCycle, VA0/VA1/VA2, Xpip, zones Z0/Z1/Z1.1/Z3/Z6, AC/AO, FrA/SvA, eGVA +
DomainAQ, ghost/AQH/IsoSafe/NV variants, MCMR/close-MR) into `main_aqsingle/` so that the **cold
B-vs-monolith oracle** (`test_feed_compare_parity.py`) holds its two-tier gate (HARD fields=100%, FLOOR
fields ≥ floor — D-007), **without ever modifying the monolith** and **without importing from
`main_crypto/aq/`**. The warm-CSV `compare_output.py` (~46–68%) is a DIAGNOSTIC, not the gate. Measure
ISOLATED (cold oracle / static CSVs) — never end-to-end (System A's gap caps it; F-035).

---

## 2. Non-negotiable rules (enforce every edit)

1. **Monolith is READ-ONLY (R3/R13).** Never edit `aqsingle.py` / `__init__.py`. Learn via reading + tests.
2. **TDD always.** Write the failing test FIRST (RED) citing the `aqsingle.py` line range → implement
   minimal (GREEN) → refactor. No implementation before a red test.
3. **Fix implementation, not tests** — UNLESS a test is *provably wrong vs the spec*; then correct/retire
   it with a documented reason (precedent: F-039). Never weaken a parity test to pass.
4. **Faithfulness > cleverness.** Match the monolith's branch logic exactly; docstrings cite line numbers.
5. **Standalone.** No `from main_crypto.aq …`. Only allowed externals: the read-only `aqsingle.py` spec +
   `reference_static_data_aqsingle`.
6. **Style:** type hints on all signatures; no `print()` (use `logging.getLogger(__name__)`); ≤400 lines/file;
   immutable-friendly; small focused modules.
7. **Commit & push** after each green milestone (R1 — Claude commits, NEVER co-author). ECC every session
   (R8/R11). Phase report on phase completion (R9). Docs mirror under `docs/main_aqsingle/` (R10).

---

## 3. The validation ladder (run BEFORE and AFTER changes — R12)

```bash
cd /Users/nurdin/Documents/SERVER_OASUS/oasus_dev
python3.10 -m pytest main_aqsingle/tests/ -q -p no:cacheprovider               # L1 unit (baseline: 838 pass/7 xfail/0 fail)
python3.10 main_aqsingle/tests/integrity_check.py                              # L2 integrity (47/47)
python3.10 -m pytest main_aqsingle/tests/test_feed_compare_parity.py -q        # L3 THE GATE — cold B-vs-monolith (D-007 (b); ~16s; skips if reference absent)
python3.10 main_aqsingle/tests/harness/feed_compare_clean.py                   # L3 full cold report (HARD/FLOOR per field)
python3.10 main_aqsingle/tests/compare_output.py all                          # DIAGNOSTIC ONLY — warm-CSV (D-007 (a), ~46-68%, NOT a gate)
# DIAGNOSTIC source (READ-ONLY April golden, R13; canonical SPEC; do NOT regenerate from June monolith):
#   reference_static_data_aqsingle/{fx_btcusd,fx_ethusd,poly_btcusd,poly_ethusd,amarkets_btcusd,amarkets_ethusd}.csv
#   Sparse event rows (~7% of candles); start mid-cycle (engine cold → ignore row-0 warm noise).
```
Red L1/L2 at session end ⇒ Result: PARTIAL/BLOCKED in PROGRESS (never report success with red).

---

## 4. Per-target refactor workflow (the loop)

For each function/zone in the plan's coverage map (§3) that fails parity:

1. **Measure & localize.** Run the cold report `harness/feed_compare_clean.py` → find the failing field
   (HARD below 100%, or a FLOOR field below floor). For zone localization, `compare_output.py <pair>` is a
   useful DIAGNOSTIC (which zone/field diverges) — but it is NOT the gate. Identify the responsible
   `aqsingle.py` nested fn via the coverage map (PLAN §3.2).
2. **Read the spec.** Open the exact `aqsingle.py` line range. Understand the branch + its INPUT STATE
   (which globals/flags it reads — e.g. AddMaxcap1, vGVAFlag, Void_F01_Check, FrA).
3. **Verify the discriminator exists in the port (L-193).** Before keying a fix on a flag/state, confirm
   the port actually maintains that state at the fix site. If it doesn't, the real fix is to port that
   state's lifecycle — not to approximate it. (This is why F-036 was reverted.) Confirm the divergence is a
   genuine B bug, NOT monolith version drift (B26.1, D-007) — drift fields stay at their FLOOR, don't chase.
4. **TDD RED.** Write a unit test reproducing the divergence (a small fixture or a real golden row),
   asserting the faithful value. Run → it FAILS.
5. **Implement GREEN.** Minimal faithful change in the right processor. Docstring cites the line range.
6. **Validate.** L1 + L2 + L3 cold guard (`test_feed_compare_parity.py`). HARD GATE: HARD fields stay 100%,
   no FLOOR field drops below floor (the target field improves; nothing regresses — L-193). Warm-CSV
   diagnostic may be re-checked for insight but never gates.
7. **Commit** (conventional message, cite the spec lines + which cold-oracle field moved). Update ECC.

---

## 5. Guardrails / red-flag checklist (the INC-002 lessons)

- ⛔ **No code-writing sub-agents.** Do code in-loop. For read-only investigation use tool-restricted
  `Explore`/`Plan` agents that physically lack Edit/Write (L-194). A prose "read-only" instruction to a
  `general-purpose` agent is NOT enforced — it caused INC-002 (a rogue agent wrote + re-restored unauthorized
  code). If an agent re-fires repeatedly with growing scope, `TaskStop` it and inspect `git diff`.
- ⛔ **Don't trust an agent's "tests passed."** Re-verify in the loop.
- ⛔ **Don't measure B against end-to-end** (A caps it) NOR chase the warm-CSV diagnostic to 100% (impossible
   — uuid/warm-EMA, D-007). The gate is the cold oracle. Use static CSVs as the canonical SPEC (PLAN §0A).
- ⛔ **Don't adopt the June monolith's truthiness gate** (`checkActiveMRMC`); keep `is not None`
   (`zone_processor.py:181`) — S65 proved truthiness craters parity (aeth 100%→29%, D-007).
- ⛔ **Don't bend `_core.py` / System A** for System B parity — A and B are separate (this refactor touches
  only `main_aqsingle/`).
- ✅ **Net gains can hide regressions** — always re-run the cold guard (`test_feed_compare_parity.py`) and
   confirm HARD=100% + no FLOOR field dropped.
- ✅ **When a faithful edit regresses, suspect a LATENT/missing-state bug it exposes** (L-188/L-193), not the
  edit.
- ✅ **Heavy/OOM-prone runs:** one at a time; prefer the lighter targeted harness; per-pair not all-in-one.

---

## 6. Session-end protocol (MANDATORY — R8/R9/R10/R11/R12)

1. Run the full ladder (§3); record pass/fail + L3 parity deltas per zone/pair.
2. Update `docs/ECC/PROGRESS.md` (newest entry) + `docs/main_aqsingle/PLAN-REFACTOR-FULL-AQSINGLE.md`
   (coverage-map cells, phase status, parity table).
3. File `docs/ECC/findings/F-NNN` for any ground-truthed discovery; `incidents/INC-NNN` for anything broken.
4. Append `docs/ECC/LESSONS-LEARNED.md` (L-NNN) for non-obvious facts.
5. Phase report `docs/deployment/phase-reports/PHASE-{N}-SESSION-{M}-REPORT.md` if a phase completed (R9).
6. Update `docs/main_aqsingle/` mirror for every process/script touched (R10).
7. Commit + push (R1, no co-author). State Result: SUCCESS / PARTIAL / BLOCKED honestly.

---

## 7. Current state & recommended first target (S121, post D-007)

- **Done:** B0–B14 (VA/Xpip/AC/AO/FrA/eGVA/zone processors scaffolded), B33/LEVER-1 (MCMR close-MR wired +
  exposed). L1 838 pass / 0 fail; L2 47/47; L3 cold guard 14/14. P0 baseline measured (warm-CSV diagnostic
  ~46–68%, EXPECTED/capped per D-007 — not a deficiency).
- **Parity model settled (D-007):** cold B-vs-monolith is the gate; structural core already ~100% (F-045);
  the FLOOR gap is monolith version drift (B26.1), not a B bug. The warm-CSV diagnostic's dominant cCycle
  confusion (`ref=Z3/Z1 → engine=Z1.1`) is a feed/reconstruction artifact lead, NOT a gate failure.
- **Frontier / recommended first targets (in order):**
  1. **Extend the cold-oracle coverage** beyond peth / 11 TP-candles / 2 id_mag → more pairs/candles, so the
     gate exercises all zones with authentic TPAction (the highest-value next step — turns the guard from
     narrow to comprehensive).
  2. **Drive any HARD field < 100% or FLOOR field at risk** via the §4 loop (cold report → bisect → TDD →
     faithful fix).
  3. Port-completeness: walk the coverage map (PLAN §3) marking each fn ✅ cold-faithful or ⛔ deferred.
- **First session, concretely (F-048):** the cold gate is GREEN (14/14; overall 78.8%). Z3 (24.3%) was
  DECOMPOSED via the harness's existing per-zone×per-field table: the killer is **`AQcnt.Xpip` + `AQcnt.VA1num`
  co-failing on the same candles, concentrated in Z3 (24.3%) and Z1 (83%), PERFECT in Z0/Z1.1** — NOT the
  drift fields (DomainName/GTAtype = 100% in Z3). **ROOT PINNED (F-049):** single root = **stale Xpip**
  (VA1num=float(Xpip) just mirrors it). At Z0/AO/aqnum=0 candles the monolith nulls Xpip via `Zone02Check`
  (`aqsingle.py:921` `Xpip = AQnum if AQnum>0 and vGVAFlag is True else None`) but the engine's AO-branch
  path (`process_orders is None`) holds the stale value → corrupts downstream Z1/Z3 (repro: peth idx 2920,
  2025-05-04 03:20, B.Xpip=8.3 vs M=None). **CONVERGENCE (F-049, S121-cont10): the Xpip/VA1 root is NOT
  isolated — it is DOWNSTREAM of the F-043 coupled cluster.** Trajectory shows engine `FrA=0.0` +
  `DomainName='SvAFrAZone'` vs monolith `FrA=None` + `DomainName='FHR'` (diverged upstream); because
  DomainName='SvAFrAZone', `AOProcessor.fra_hit` early-returns (ao_processor.py:250-255) → never nulls Xpip.
  `match_ao_ts`/`oaoc_validation` are FAITHFUL. **There is NO one-line Xpip fix — forcing it metric-games a
  symptom and regresses (L-188/L-193).** REAL next work = the **F-043 cluster** (the DomainName-selection +
  FrA-reset lock-state lifecycle that puts the engine on the SvAFrAZone branch where the monolith takes
  FHR/FrA-None): a coordinated multi-site port (F-043/F-044), NOT a quick fix. Per D-007 the cold gate is
  already GREEN (these are FLOOR fields); decide deliberately whether to take on the cluster.
  `compare_output.py` = localization diagnostic only.

---

## 8. Quick reference — spec ↔ port map (the big ones)

| Zone / feature | `aqsingle.py` | Port module |
|---|---|---|
| Z1 / Z1.1 / Z2 | `Zone12Check` 1416–1603 | `aq/processors/zone12_processor.py` |
| Z3 | `Zone3Check` 1346–1414 | `aq/processors/zone3_processor.py` |
| Z6 / eGVA | `Zone6Check` 1075–1232 | `aq/processors/zone6_processor.py` |
| Z0 / Z2 | `Zone02Check` 883–989 | `aq/processors/zone_processor.py` |
| FrA / SvA | `ValidFrAPreCheck`/`FrAlogic` 692–882 | `aq/processors/fra_processor.py` |
| VA / cCycle | `AQSingleCycleCheck`/`VA2Validation` 504–596 | `aq/processors/va_processor.py` |
| AC | (close path) | `aq/processors/ac_processor.py` |
| AO / AnoAO / variants | `AnoAO`/`checkActiveAO`/ghost/AQH 1605–1730 | `aq/processors/ao_processor.py`, `ao_fpfa_processor.py` |
| close-MR / MCMR | `MRCEnd_data` 270–298 | `aq_formula.mrc_end_data` + engine MCMR (LEVER-1 ✅) |
| AQ pass entry | `AQlogic`/`process_data` 304–2105 | `aq/engines/aq_single_engine.py` |
```
