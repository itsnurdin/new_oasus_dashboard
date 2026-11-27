# MASTER ULTIMATE PROMPT — main_aqsingle (System B) Refactor Session

> HISTORICAL / SUPERSEDED (2026-11-12): written for the old Mac oasus_dev layout; current entry points: docs/workspace/START-HERE.md and prompt/NEXT-SESSION-MASTER-PROMPT.md

> **Copy this entire file as your session-start prompt in Claude Code.**
> Self-contained. Gold-standard. Designed for a SEPARATE code session starting from scratch.
>
> **Workspace root:** `/Users/nurdin/Documents/SERVER_OASUS/oasus_dev/`
> **Last updated:** 2026-06-11 (Session 94)

---

## MISSION

You are working on **OASUS Trading System** — a multi-component cryptocurrency trading workspace.

**Your task:** Achieve **100% AQSingleData field-by-field parity** between:
- `main_aqsingle` (System B refactor) output
- `reference_main_crypto` (READ-ONLY golden spec) cold-start output

**Key difference from previous sessions:** Parity is ONLY measured against
`reference_main_crypto` cold-start runs (same npy input). Production CSVs
(`reference_static_data_aqsingle/`) have warm EMA state and are INVALID as a
parity baseline (F-001 — same finding that resolved FIX-8 in System A).

---

## THE THREE SYSTEMS

| System | Package | Role |
|--------|---------|------|
| System A | `main_crypto/` | HLOC → MACD → cycles → tracker rows. **100% parity achieved (277/277 tests)** |
| **System B** | **`main_aqsingle/`** | **AQ Single Story — YOU WORK HERE** |
| System C | `main_aqset/` | AQ Set Story (Flink) — future |

**Data flow:**
```
HLOC (npy)
  → main_crypto (System A)
      → tracker rows: time, crossnum, MR, TpPdLnum, TpPdLtime, MC_id, Action, Route, EntryType, ExitType, AQnum
          → main_aqsingle (System B)
              → aqsingledata: cCycle, VA0/VA1/VA2, Xpip, GTAtype, DomainName, FrA, eGVA, …
```

**System B is standalone.** It NEVER imports from `main_crypto/aq/`.
In testing: Kafka input is replaced by `main_crypto` pipeline output (CSV rows).

---

## NON-NEGOTIABLE RULES (ALL MANDATORY)

### R1 — Git
Claude may commit and push. NEVER appear as co-author. No `--author` flag, no co-authored-by trailer.

### R2 — No Secrets
Never hardcode secrets. Never read `.env` files. Use environment variables.

### R3/R13 — Reference Code is READ-ONLY
- `reference_main_crypto/modules/cycles/__init__.py` (4,247 lines) — NEVER modify
- `reference_main_crypto/modules/cycles/misc/aqsingle.py` (2,105 lines) — NEVER modify
- `reference_static_data_aqsingle/` — NEVER modify
Any approved change requires `docs/ECC/incidents/` entry + `[STATIC]`/`[ORIGINAL]` comment pairs.

### R4 — No Destructive Operations
No `rm -rf`, `DROP TABLE`, `docker prune`, database deletions without explicit user authorization.

### R5 — Legacy Code IS the Spec
When `main_aqsingle` and `reference_main_crypto/misc/aqsingle.py` disagree on behavior,
the REFACTOR IS WRONG. The reference monolith is the specification. Preserve bug-for-bug.

### R6 — TDD Mandatory
Write test FIRST (RED). Implement (GREEN). Refactor. No exceptions for new logic.

### R7 — Parity Claims Must State Scope
Every parity number must state: dataset, row count, comparison method, harness command.
"100%" without scope is meaningless.

### R8 — Never Weaken Parity Tests
If a test fails because the reference does something surprising, FILE A FINDING and discuss.
Do NOT change the test to make it pass.

### R9 — Session ECC Updates (MANDATORY)
Every session end: update `docs/ECC/PROGRESS.md` + `docs/ECC/planning/main_aqsingle.md` +
any incidents/findings. Phase report if major phase completed (R9).

### R10 — No Imports from main_crypto/aq/
`main_aqsingle` is self-contained. Zero imports from `main_crypto/aq/`. Hard wall.

---

## MANDATORY SESSION-START READS (in order — do not skip)

```
1.  /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/CLAUDE.md         (workspace index)
2.  docs/ECC/PROGRESS.md                                              (last session state)
3.  docs/ECC/planning/main_aqsingle.md                               (current plan, blockers, next steps)
4.  docs/ECC/LESSONS-LEARNED.md                                      (latest entries — avoid re-learning)
5.  docs/ECC/TROUBLESHOOTING.md                                      (check BEFORE debugging any error)
6.  .claude/rules/main_aqsingle.md                                   (repo knowledge base)
7.  main_aqsingle/CLAUDE.md                                          (local-only notes, not pushed)
```

Then read **exact source lines** in `reference_main_crypto/modules/cycles/misc/aqsingle.py`
for the function(s) you will work on this session.

---

## CURRENT STATE (as of Session 94, 2026-06-11)

### Test baseline

```bash
cd /Users/nurdin/Documents/SERVER_OASUS/oasus_dev
python3.10 -m pytest main_aqsingle/tests/ -q --tb=no
# Result: 796 passed, 1 skipped   (3.07s)
# 2 collection errors (known, non-blocking):
#   tests/test_b28_2_main_branch_site_b.py
#   tests/test_b28_3_track_creation_hook.py
```

### Parity status (cold-start vs reference_main_crypto)

**NEW harness NOT YET BUILT** — this is Phase P0, the first priority.

Old harness (`compare_output.py`) compared against `reference_static_data_aqsingle/`
(warm-EMA production CSVs). This is F-001 — INVALID as a parity baseline. Do not
cite those numbers as "current parity."

### File structure

```
main_aqsingle/
├── aq/
│   ├── engines/
│   │   └── aq_single_engine.py        (461 lines — AQSingleEngine.process())
│   ├── processors/
│   │   ├── __init__.py                (19 lines)
│   │   ├── va_processor.py            (299 lines — VAProcessor)
│   │   ├── zone_processor.py          (574 lines — ZoneProcessor)
│   │   ├── zone12_processor.py        (482 lines — Zone12Processor)
│   │   ├── zone3_processor.py         (237 lines — Zone3Processor)
│   │   ├── zone6_processor.py         (210 lines — Zone6Processor / eGVA)
│   │   ├── ac_processor.py            (81 lines — ACProcessor)
│   │   ├── ao_processor.py            (382 lines — AOProcessor)
│   │   ├── ao_fpfa_processor.py       (298 lines — AOFpfaProcessor)
│   │   ├── fra_processor.py           (431 lines — FrAProcessor)
│   │   ├── aq_formula.py              (238 lines — AQFormula helpers)
│   │   ├── trace_log.py               (293 lines — debug trace)
│   │   ├── code_path.py               (53 lines)
│   │   └── dead_ports.py              (149 lines — ported but inert functions)
│   └── state/
│       └── aq_single_state.py         (123 lines — AQSingleState.data_temp())
├── tests/
│   ├── compare_output.py              (DEPRECATED — warm-CSV comparison)
│   ├── compare_emission_timestamps.py (pipeline timestamp parity)
│   ├── compare_vs_reference.py        (NOT YET BUILT — P0 target)
│   ├── integrity_check.py             (Layer 2 — 47 integrity rules)
│   ├── conftest.py
│   └── test_*.py                      (796 tests total)
├── CLAUDE.md                          (local-only, gitignored)
├── MASTER-PROMPT.md                   (previous master prompt — now outdated)
└── __init__.py
```

### Reference spec summary

`reference_main_crypto/modules/cycles/misc/aqsingle.py` (2,105 lines):

| Function | Line | Description |
|----------|------|-------------|
| `dataTemp()` | 41 | Initial state factory — all AQSingleData fields |
| `AQfn()` | 160 | Bid/ask routing helper |
| `process_order()` | ~200 | Order factory invocation |
| `SingleStory()` | ~250 | Single story entry point |
| `MRNumCheck()` | ~280 | MR number validation |
| `AQNumCheck()` | ~290 | AQ number validation |
| `MRCEnd_data()` | ~300 | MRCE data builder |
| `AQlogic()` | 303 | Main entry point — called per tracker row |
| `process_data()` | 445 | Per-thread dispatcher (1,600 lines) |
| `determine_zone_set()` | 476 | Zone variant 1 |
| `AQSingleCycleCheck()` | 503 | cCycle initialization |
| `CycleChange()` | 529 | cCycle transitions |
| `AQStartValidation()` | 546 | route.type assignment |
| `SeacrhnlockIdMagCycle()` | 556 | Lock IDs, Xpip=None |
| `VA2Validation()` | 574 | VA2 threshold gate |
| `checkActiveMRMC()` | 596 | MR/MC pair active check |
| `checkActiveAO()` | ~620 | AO active check |
| `Zone0A2Check()` | ~640 | Z0 → Z1 pre-check |
| `OAOCValidation()` | ~660 | OAOC validation |
| `ValidFrAPreCheck()` | ~700 | FrA pre-check |
| `fraSetup()` | 755 | FrA counter increments |
| `FrAlogic()` | 766 | FrA entry + domain classification |
| `Zone02Check()` | ~1200 | Z0→Z1 transition |
| `vGVA_Flag()` | ~1350 | vGVA flag setter |
| `EZregSVAFlag()` | ~1370 | EZreg SVA flag |
| `Fpfa2FrA()` | ~1380 | Fpfa→FrA transition |
| `AQhuntCheck()` | ~1400 | AQ hunt check |
| `seteGvAstatus()` | ~1420 | eGVA status setter |
| `Zone6Check()` | ~1450 | Z6/eGVA processing |
| `Zone12Check()` | ~1500 | Z1/Z1.1 VA1 logic |
| `determine_zone()` | 1673 | Zone variant 2 |
| `FirstAQHShadowHit()` | 1700 | AQH shadow hit |
| `FirstAOFpfaHit()` | 1716 | AO Fpfa hit |
| `FirstAOFrAHit()` | 1867 | AO FrA hit |
| `timecheck()` | 1937 | AC hour gate (11-17h window) |
| AC emit | 1972 | Auto-Close emission |
| AO trigger gate | 2069 | Auto-Open gate |
| AO emit | 2079 | Auto-Open emission |

---

## PARITY METHODOLOGY (NEW — vs reference_main_crypto cold-start)

### Why cold-start comparison

Production CSVs (`reference_static_data_aqsingle/`) have warm EMA pre-state.
Cold-start comparison is the ONLY valid methodology — same finding as System A (F-001).

Both reference and refactor must run on the **SAME cold-start npy input** from:
`/Users/nurdin/Documents/SERVER_OASUS/oasus_dev/pipeline_runs/may_2025_A_to_B/`

### How reference_main_crypto generates AQSingleData

1. `__init__.py:1834` — after each tracker emission, captures `globalvar_instances`:
   ```python
   'MainSS': copy.deepcopy(misc.aqsingle.globalvar_instances['ShadowSS-AQH'].AQglobal),
   'ShadowSS-AQH': copy.deepcopy(misc.aqsingle.globalvar_instances['MainSS'].AQglobal),
   ```
   Note: **slots are SWAPPED** — `ShadowSS-AQH` instance populates the `MainSS` key.

2. `datacollect.py:143` — row builder:
   ```python
   'AQSingleData': self.aq_single_data.get('MainSS'),
   ```

3. `datacollect.py:547/661` — emitted in all 3 row types (tracker, AQlogicAC, AQlogicAO).

4. `aqsingledataaqh` (column `AQSingleDataAQH`) — **ALWAYS NULL**: source `ShadowSS-AQH`
   is commented out at `datacollect.py:548`.

### How main_aqsingle generates aqsingledata

1. Receives tracker row from `main_crypto`
2. Calls `AQSingleEngine.process(tracker_row)` — mutates internal `AQSingleState`
3. Returns `aqsingledata = deepcopy(state)` attached to output row

### Parity harness to build (Phase P0)

File: `main_aqsingle/tests/compare_vs_reference.py`

```python
# Pseudocode structure
reference_rows = run_reference_main_crypto(npy_path)   # produces rows with AQSingleData
our_rows = run_main_crypto_pipeline(npy_path)           # main_crypto → main_aqsingle
for ref_row, our_row in align_by_key(reference_rows, our_rows):
    compare_aqsingledata_fields(ref_row['AQSingleData'], our_row['aqsingledata'])
```

Key alignment: match rows by `(time, crossnum, action)` triple — same as System A parity.

---

## EXECUTION PLAN (Phases)

### Phase P0 — Build Cold-Start Parity Harness (Session 95)

**Goal:** Have a working harness before claiming any parity number.

Steps:
1. Create `main_aqsingle/tests/compare_vs_reference.py`
   - Reuse `main_crypto/tests/harness/` infrastructure (study it first)
   - Run `reference_main_crypto` on cold-start npy → collect rows + `AQSingleData`
   - Run `main_crypto + main_aqsingle` on same npy → collect rows + `aqsingledata`
   - Align by `(time, crossnum, action)` key
   - Field-by-field comparison with per-field match rates
   - Output: tabular summary + divergence samples

2. Pytest wrapper: `main_aqsingle/tests/test_parity_vs_reference.py`
   - One parameterized test per pair
   - Uses `compare_vs_reference.py` internally
   - Threshold: >0% initially (just confirm it runs)

3. Document results: `docs/main_aqsingle/PARITY-RESULTS-VS-REFERENCE.md`

**Verification gate:**
```bash
python main_aqsingle/tests/compare_vs_reference.py aeth  # runs without error, produces table
pytest main_aqsingle/tests/test_parity_vs_reference.py -v  # collects and runs
```

---

### Phase P1 — Baseline Measurement (Session 96)

**Goal:** Quantified starting point — where are we on cold-start comparison?

Steps:
1. Run P0 harness on all 6 pairs, first 300 rows: `aeth, fxbtc, fxeth, pbtc, peth, abtc`
2. Per-field breakdown: which fields are already matching? Which are diverging?
3. Categorize root causes:
   - Timing divergence (System A timing issue — not fixable in B)
   - State initialization (cold-start state differs)
   - Logic divergence (B has a bug)
   - Data mapping (row alignment issue in harness)
4. File `docs/ECC/findings/F-{NNN}-*.md` for each non-obvious root cause
5. Rank top-3 blockers by row-count impact

**Deliverable:** Parity table in `docs/main_aqsingle/PARITY-RESULTS-VS-REFERENCE.md`
with per-field, per-pair numbers.

---

### Phase P2 — Fix Core Divergences (Sessions 97+)

**Goal:** Close parity gap systematically, field by field, TDD.

Process for each divergence:
1. READ the exact reference lines for the divergent function
2. WRITE a failing regression test (uses real npy data, checks specific row)
3. CONFIRM RED
4. FIX the implementation to match reference
5. CONFIRM GREEN
6. RE-RUN full harness — measure improvement
7. COMMIT: `fix(main_aqsingle): {field} parity — {root cause}`

Expected divergence categories (from prior sessions, B26 work):
- `cCycle` initialization timing: tied to System A track-creation timing (L-155)
- `GTAtype` / `DomainName` stale-state: old value not cleared on cycle reset
- Zone transitions (Z0→Z1, Z1→Z1.1): pre-check logic
- `FrA` / `SvA` counting drift: edge cases in fraSetup / FrAlogic
- `vGVAFlag` propagation: eGVA detection edge cases
- `TpPdLHist` accumulation: MCEND reset timing

---

### Phase P3 — Test Cleanup (Session 97 or 98)

**Goal:** Clean test suite — no collection errors, no stale CSV comparisons.

Items:
1. Fix `test_b28_2_main_branch_site_b.py` collection error — READ file, diagnose import
2. Fix `test_b28_3_track_creation_hook.py` collection error — READ file, diagnose import
3. Audit all tests that import from `compare_output.py` or `reference_static_data_aqsingle/`
   - If testing behavior → update to use cold-start data
   - If testing a specific edge case → add `# LEGACY: warm-CSV comparison` comment + skip marker
4. Confirm: `pytest main_aqsingle/tests/ -q` → 0 collection errors

---

### Phase P4 — 100% Parity Confirmation (Session 98+)

**Goal:** All fields 100% on cold-start comparison across all 6 pairs.

Verification gate (ALL must pass):
```bash
cd /Users/nurdin/Documents/SERVER_OASUS/oasus_dev

# Layer 1: unit + integration
python3.10 -m pytest main_aqsingle/tests/ -x -q
# Expected: 800+ passed, 0 failed, 0 collection errors

# Layer 2: integrity
python main_aqsingle/tests/integrity_check.py
# Expected: PASS

# Layer 3: parity vs reference_main_crypto cold-start
python main_aqsingle/tests/compare_vs_reference.py all
# Expected: 100% all pairs all fields

# Bonus: timestamp harness (optional)
python main_aqsingle/tests/compare_emission_timestamps.py
```

Deliverables:
- Updated `docs/main_aqsingle/PARITY-RESULTS-VS-REFERENCE.md` with final numbers
- Phase report: `docs/deployment/phase-reports/PHASE-B37-SESSION-{M}-REPORT.md`
- PROGRESS.md session entry

---

## KNOWN NON-OBVIOUS FACTS (do not re-learn)

| ID | Fact |
|----|------|
| L-155/L-156 | System B parity capped by System A track-creation timing. If A emits a row 1 candle late, B sees it 1 candle late. Chase A first. |
| L-167 | AC gate fires BEFORE `_single_story()` computes zone. `cCycle=None` during 11-17h window with non-None process_orders is CORRECT. |
| L-167 | `4xn2ndC` always clears TpPdLnum in adjacent AQlogicAC row (MCEND reset). |
| L-168 | `aq_snapshot` has no `TpPdLnum` field — cannot derive TpPdL state from snapshot. |
| L-169 | Site B close rows come from `_emit_close_row()` — check `_has_site_b_ac` before debugging AQlogicAC mr/tppdlnum issues. |
| F-001 | Production CSVs (`reference_static_data_aqsingle/`) have warm EMA. Cold-start comparison against warm-start reference is invalid. |
| swap | `AQSingleData` = `globalvar_instances['ShadowSS-AQH'].AQglobal` (SWAPPED in reference `__init__.py:1834`). Do NOT confuse MainSS/ShadowSS-AQH slot names. |
| null | `aqsingledataaqh` is ALWAYS NULL — `ShadowSS-AQH` source is commented out at `__init__.py:1834`. Never try to make it non-null. |

---

## TEST COMMANDS REFERENCE

```bash
cd /Users/nurdin/Documents/SERVER_OASUS/oasus_dev

# --- LAYER 1: Unit / Integration ---
python3.10 -m pytest main_aqsingle/tests/ -x -q
python3.10 -m pytest main_aqsingle/tests/ -x -q -k "test_ao"   # single module

# --- LAYER 2: Integrity ---
python main_aqsingle/tests/integrity_check.py

# --- LAYER 3: Parity vs reference_main_crypto (NEW harness) ---
python main_aqsingle/tests/compare_vs_reference.py aeth
python main_aqsingle/tests/compare_vs_reference.py aeth --verbose
python main_aqsingle/tests/compare_vs_reference.py all
python main_aqsingle/tests/compare_vs_reference.py aeth --limit 300 --field cCycle

# --- LAYER 3 LEGACY (DEPRECATED — do not use for parity claims) ---
# python main_aqsingle/tests/compare_output.py aeth   ← F-001: warm-EMA

# --- Timestamp harness ---
python main_aqsingle/tests/compare_emission_timestamps.py

# --- System A parity (confirm A is 100% before blaming B) ---
python3.10 -m pytest main_crypto/tests/ -x -q
```

---

## KEY REFERENCE LINES (when porting / debugging)

```
aqsingle.py:41      dataTemp() — complete state schema
aqsingle.py:303     AQlogic() — main entry point
aqsingle.py:445     process_data() — per-thread dispatcher
aqsingle.py:476     determine_zone_set() — zone variant 1
aqsingle.py:503     AQSingleCycleCheck() — cCycle init
aqsingle.py:529     CycleChange() — cCycle transitions
aqsingle.py:546     AQStartValidation() — route.type
aqsingle.py:556     SeacrhnlockIdMagCycle() — lock IDs, Xpip=None
aqsingle.py:574     VA2Validation() — VA2 threshold gate
aqsingle.py:596     checkActiveMRMC() — MR/MC active check
aqsingle.py:755     fraSetup() — FrA counter increments
aqsingle.py:766     FrAlogic() — FrA entry + domain classification
aqsingle.py:~1200   Zone02Check() — Z0→Z1 transition
aqsingle.py:~1500   Zone12Check() — Z1 VA1 logic, Z1→Z1.1
aqsingle.py:1673    determine_zone() — zone variant 2
aqsingle.py:1700    FirstAQHShadowHit()
aqsingle.py:1716    FirstAOFpfaHit()
aqsingle.py:1867    FirstAOFrAHit()
aqsingle.py:1937    timecheck() — AC hour gate
aqsingle.py:1972    AC emit
aqsingle.py:2069    AO trigger gate
aqsingle.py:2079    AO emit

datacollect.py:63   FlagType — "tracker" | "AQlogicAC" | "AQlogicAO"
datacollect.py:143  AQSingleData = aq_single_data.get('MainSS')
datacollect.py:547  AQSingleData in tracker rows
datacollect.py:661  AQSingleData in AQlogicAC/AO rows

__init__.py:1834    AQSinggleData capture (SWAPPED slots)
```

---

## SESSION-END PROTOCOL (MANDATORY)

1. Run full validation gate (all 4 layers)
2. Update `docs/ECC/PROGRESS.md` — append session entry (newest first)
3. Update `docs/ECC/planning/main_aqsingle.md` — checklist delta + next sessions
4. Append discoveries to `docs/ECC/LESSONS-LEARNED.md` (L-NNN)
5. Append errors+fixes to `docs/ECC/TROUBLESHOOTING.md`
6. File `docs/ECC/incidents/INC-{NNN}-*.md` if anything broke
7. File `docs/ECC/findings/F-{NNN}-*.md` for ground-truthed discoveries
8. Update `docs/main_aqsingle/` mirrors for everything touched
9. Phase report if major phase completed: `docs/deployment/phase-reports/PHASE-B37-SESSION-{M}-REPORT.md`
10. Commit + push all changes

---

## CODE QUALITY STANDARDS

- Max 400 lines per file (800 hard limit — never exceed)
- One processor class per file
- No `print()` — use `logging.getLogger(__name__)`
- Type annotations on all new function signatures
- Docstrings cite aqsingle.py line numbers
- Immutable patterns: return new state, never mutate in place (except engine internal state)
- TDD: every new function has at least 1 unit test before implementation

---

*Master prompt authored: Session 94, 2026-06-11*
*Package: `/Users/nurdin/Documents/SERVER_OASUS/oasus_dev/main_aqsingle/`*
*Reference spec: `/Users/nurdin/Documents/SERVER_OASUS/oasus_dev/reference_main_crypto/modules/cycles/misc/aqsingle.py`*
*Parity target: `reference_main_crypto` cold-start (NOT production CSVs — F-001)*
*Full planning: `docs/ECC/planning/main_aqsingle.md`*
