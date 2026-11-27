# PROMPTS — Session Start & End Templates

> Pre-written session starters and closer scripts for the OASUS Trading System.  
> Copy, fill placeholders, paste at conversation start or end.  
> **SSOT:** This file is the canonical session protocol reference.

---

## MANDATORY SESSION START PROTOCOL

Every session MUST start by reading these docs **in this order**:

```
1. CLAUDE.md                              ← workspace rules, domain concepts, non-negotiables
2. docs/ECC/PROGRESS.md                  ← where we are, what was done last
3. docs/ECC/SESSION-PLAN.md              ← current phase, next steps
4. docs/ECC/LESSONS-LEARNED.md           ← non-obvious discoveries (avoid re-learning)
5. docs/ECC/TROUBLESHOOTING.md           ← if hitting errors, check here first
6. docs/deployment/REFACTOR-MAIN-LOGIC-PLAN.md  ← current refactoring phase details
```

**Per-task additions:**
- Refactoring work: `main_crypto/CLAUDE.md` + `refactor_crypto/CLAUDE.md`
- AQ Flink work: `aq_flink_system/CLAUDE.md` + `aq_flink_system/documentation/COMPLETE_PROJECT_GUIDE.md`
- Architecture decisions: `docs/ECC/ARCHITECTURE.md` + `docs/ECC/DECISIONS.md`

---

## MANDATORY SESSION END PROTOCOL

Every session MUST end by updating these docs:

```
1. docs/ECC/PROGRESS.md        ← append new session entry (use /end-session command)
2. docs/ECC/LESSONS-LEARNED.md ← append any non-obvious discoveries from this session
3. docs/ECC/TROUBLESHOOTING.md ← append any new errors encountered + their fixes
4. docs/deployment/REFACTOR-MAIN-LOGIC-PLAN.md ← update phase checklist if items completed
```

---

## Session Start Prompts

### 1. Generic Session Start (Copy-Paste Template)

```
Project: OASUS Trading System
Phase: [current phase from PROGRESS.md]

Mandatory reads (in order):
1. CLAUDE.md
2. docs/ECC/PROGRESS.md
3. docs/ECC/SESSION-PLAN.md
4. docs/ECC/LESSONS-LEARNED.md
5. docs/ECC/TROUBLESHOOTING.md
6. docs/deployment/REFACTOR-MAIN-LOGIC-PLAN.md

Goal: [your goal for this session]

Hard rules: see CLAUDE.md non-negotiables (8 rules)
```

---

### 2. Phase 1 — Unblock refactor_crypto (Fix Stubs)

```
Project: OASUS Trading System
Phase: Phase 1 — Unblock refactor_crypto

Mandatory reads:
1. CLAUDE.md
2. docs/ECC/PROGRESS.md
3. docs/ECC/LESSONS-LEARNED.md (especially L-004 through L-009)
4. docs/ECC/TROUBLESHOOTING.md (especially E-004)
5. docs/deployment/REFACTOR-MAIN-LOGIC-PLAN.md Phase 1 section
6. refactor_crypto/CLAUDE.md

Goal: Fix all undefined references and empty stubs so refactor_crypto
      can be fully imported without errors.

Known issues to fix (from Phase 0 gap report):
- tracker_manager (undefined in cycle_engine.py)
- add_to_history (undefined in cycle_processor.py)
- _update_pdh_tracking (undefined in status_processor.py)
- Empty: aq/engines/single_engine.py, aq/engines/collection_engine.py
- Empty: aq/data/storage.py, aq/data/adapters.py

Success criteria:
- All 5 probe_capabilities() checks return True for all 6 pairs
- TestRefactorCapabilities: 12/12 tests pass
- refactor_runner.py runs without ImportError for all 6 pairs

Hard rules: see CLAUDE.md non-negotiables
```

---

### 3. Phase 2 — Indicator Parity (PDH/PDL/MDH/MDL + bidask)

```
Project: OASUS Trading System
Phase: Phase 2 — Indicator Parity

Mandatory reads:
1. CLAUDE.md
2. docs/ECC/PROGRESS.md
3. docs/ECC/LESSONS-LEARNED.md (especially L-006)
4. docs/deployment/REFACTOR-MAIN-LOGIC-PLAN.md Phase 2 section
5. refactor_crypto/CLAUDE.md
6. main_crypto/CLAUDE.md

Goal: Verify and fix secondary indicator parity (PDH/PDL/MDH/MDL)
      and bidask timestamp alignment.

Source to read:
- main_crypto/modules/secondary_indicators.py
- main_crypto/main1.py combineData() function

Target to update:
- refactor_crypto/indicators/secondary_indicators.py

Test pattern: same 60-candle slice, both implementations, compare at same indices

Success criteria:
- PDH/PDL/MDH/MDL match within abs_tol=0.01 for all 6 pairs, 60 candles
- bid/ask populated and timestamp-aligned in refactor output
- Parity score ≥ 50%

Hard rules: see CLAUDE.md non-negotiables
```

---

### 4. Phase 4 — Cycle Engine (C1-C6 State Machine)

```
Project: OASUS Trading System
Phase: Phase 4 — Cycle Engine

Mandatory reads:
1. CLAUDE.md
2. docs/ECC/PROGRESS.md
3. docs/ECC/LESSONS-LEARNED.md (all entries)
4. docs/ECC/TROUBLESHOOTING.md (all entries)
5. docs/deployment/REFACTOR-MAIN-LOGIC-PLAN.md Phase 4 section
6. refactor_crypto/CLAUDE.md

Source: main_crypto/modules/cycles/__init__.py
Key sections: runMain, perMinute, process, handle_c1..c6

Target: refactor_crypto/cycles/processors/, refactor_crypto/core/engine/cycle_engine.py

WARNING: This is the most complex phase. Read the source carefully before writing any code.
Use the refactoring-guide agent for analysis.

Success criteria:
- MC_id, action, cross, crossnum fields populated
- C1-C6 transitions match main_crypto for aeth pair
- Parity score ≥ 65%

Hard rules: see CLAUDE.md non-negotiables (especially rule #5: legacy IS the spec)
```

---

### 5. Refactoring Session (general template)

```
Project: OASUS Trading System
Read: CLAUDE.md, main_crypto/CLAUDE.md, refactor_crypto/CLAUDE.md, docs/ECC/PROGRESS.md
Also read: docs/ECC/LESSONS-LEARNED.md, docs/deployment/REFACTOR-MAIN-LOGIC-PLAN.md

Goal: Extract [specific function/section] from main_crypto monolith to refactor_crypto

Context:
- Source: main_crypto/modules/cycles/__init__.py (lines [start]-[end])
  OR: main_crypto/modules/cycles/misc/aqsingle.py (lines [start]-[end])
- Target: refactor_crypto/[target/module/path.py]
- The legacy code IS the spec. Extracted code must produce identical results.

Workflow:
1. Use refactoring-guide agent to analyze the extraction
2. Read the source code thoroughly (do not skim)
3. Write unit tests FIRST (TDD — see common/testing.md)
4. Extract to target module
5. Run pytest refactor_crypto/tests/ to verify parity

Hard rules: see CLAUDE.md non-negotiables, especially rule #5 (behavioral equivalence)
```

---

### 6. Bug Fix Session

```
Project: OASUS Trading System
Read: CLAUDE.md, docs/ECC/PROGRESS.md, docs/ECC/TROUBLESHOOTING.md

Repo: [aq_flink_system | main_crypto | refactor_crypto]
Bug: [describe the bug]
Observed: [what happens]
Expected: [what should happen]
Reproduction: [how to reproduce — be specific]

Workflow:
1. Check docs/ECC/TROUBLESHOOTING.md for known issue
2. Reproduce the bug with minimal script
3. Write a failing test
4. Fix with minimal change (do NOT refactor around the bug)
5. Verify the test passes
6. Run full parity suite: pytest refactor_crypto/tests/test_parallel_parity.py
7. Update TROUBLESHOOTING.md with new error entry

Hard rules: see CLAUDE.md non-negotiables
```

---

### 7. Investigation Session

```
Project: OASUS Trading System
Read: CLAUDE.md, docs/ECC/PROGRESS.md

Question: [what do you need to understand?]
Context: [relevant background]

Instructions:
- Read relevant code files thoroughly (do NOT skim)
- Trace the data flow from input to output
- Document findings with file:line references
- Do NOT modify any code unless explicitly asked
- Update PROGRESS.md with findings via /checkpoint
- If discovery is non-obvious: add to LESSONS-LEARNED.md

Hard rules: see CLAUDE.md non-negotiables
```

---

### 8. AQ Flink Business Logic Session

```
Project: OASUS Trading System
Read: CLAUDE.md, aq_flink_system/CLAUDE.md, docs/ECC/PROGRESS.md
Also read: aq_flink_system/documentation/COMPLETE_PROJECT_GUIDE.md

Goal: [specific business logic task, e.g., "Fix BTSP norm detection for zone2"]

Context:
- Working in aq_flink_system/aq_system/business_logic/
- Composite key format: {currency}_{task}_{zone} — NEVER deviate
- TSP_MANAGER is GLOBAL (one instance for all 6 currency charts)
- Z0 and Z3 zones are always skipped
- eGVA: vGVAFlag==True OR DomainName=='eGVA' OR cCycle=='Z6'
- PreZone (17:00–00:59): only eGVA triggers allowed

Hard rules: see CLAUDE.md non-negotiables (especially rule #6: composite key format)
```

---

### 9. Cross-Repo Comparison Session

```
Project: OASUS Trading System
Read: CLAUDE.md, docs/ECC/ARCHITECTURE.md, docs/ECC/PROGRESS.md
Read all CLAUDE.md files: main_crypto/CLAUDE.md, refactor_crypto/CLAUDE.md, aq_flink_system/CLAUDE.md

Goal: Compare [specific feature/module] across repos

Instructions:
1. Find the implementation in main_crypto (legacy — the spec)
2. Find the implementation in refactor_crypto (modern)
3. Find the implementation in aq_flink_system (Flink)
4. Run /compare-implementations for main_crypto vs refactor_crypto
5. Document differences, gaps, and recommendations
6. Update docs/ECC/ARCHITECTURE.md refactoring map if needed
7. Update LESSONS-LEARNED.md with any non-obvious findings

Hard rules: see CLAUDE.md non-negotiables
```

---

## Session End Script (Run at Every Session Close)

Copy this template into PROGRESS.md under the new session header:

```markdown
## Session N — YYYY-MM-DD — [Phase name]

**Result:** SUCCESS | PARTIAL | BLOCKED

### Completed
1. [Item 1]
2. [Item 2]

### Key Discoveries (→ also add to LESSONS-LEARNED.md if non-obvious)
- [Discovery 1]

### Errors Encountered (→ also add to TROUBLESHOOTING.md if new)
- [Error 1]: [fix]

### Parity Status
- Overall score: X% ([pair] pair)
- Tests: X/48 passing
- Phase X checklist: X/Y items completed

### Files Modified
- [file 1] — [what changed]

### Next Session Start
[Paste the relevant session prompt from PROMPTS.md, fill in current phase]
```

---

## Quick Reference Commands

```bash
# Run full parity suite
pytest refactor_crypto/tests/test_parallel_parity.py -v

# Run single pair
pytest refactor_crypto/tests/test_parallel_parity.py -v -k aeth

# Run harness manually
python refactor_crypto/tests/harness/main_crypto_runner.py aeth --rows 3
python refactor_crypto/tests/harness/refactor_runner.py aeth --rows 3
python refactor_crypto/tests/harness/diff_engine.py aeth

# Run all pairs via shell script
./refactor_crypto/tests/harness/run_comparison.sh

# Check import capabilities
python -c "
from refactor_crypto.tests.harness.refactor_runner import probe_capabilities
for k, v in probe_capabilities().items():
    print(f'  {k}: {\"OK\" if v else \"FAIL\"}')"
```
