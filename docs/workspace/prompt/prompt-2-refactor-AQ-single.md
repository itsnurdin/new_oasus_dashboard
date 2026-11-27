# MASTER PROMPT: Refactor AQ Single Story (System B) — Gold Standard 2026

> HISTORICAL / SUPERSEDED (2026-11-12): written for the old Mac oasus_dev layout; current entry points: docs/workspace/START-HERE.md and prompt/NEXT-SESSION-MASTER-PROMPT.md

> **Purpose:** Run this prompt in a fresh Claude Code session to start and complete the AQ Single Story refactoring from main_crypto into refactor_crypto.
> **Prerequisite:** System A (HLOC Main) is at 100% parity for 4/6 pairs (247/247 tests pass). Read that context first.
> **Scope:** `main_crypto/modules/cycles/misc/aqsingle.py` (2,105 lines) → `refactor_crypto/aq/` (clean modular extraction)
> **Parity target:** ≥ 98% on all 6 pairs for AQSingleData field

---

## CONTEXT (Read Before Starting)

### What System B Is

System B (AQ Single Story) is the second processing stage in OASUS. It receives each row emitted by System A (`Transferdata_tablereal`) and computes the **AQSingleData** field — a large nested dict attached to every row. This dict tracks:
- **VA0/VA1/VA2** counters — value action counts at different granularities
- **Xpip** — pip-distance accumulation metric
- **Zone detection** — PreZone (17:00–00:59, eGVA only) vs PostZone (01:00–16:59, normal)
- **AC logic (Auto-Close)** — triggers when VA thresholds are exceeded, resets counters
- **AO logic (Auto-Open)** — triggers when zone/pattern conditions are met
- **cCycle, cMR-id, cMC-id** — cycle and route tracking across rows
- **DomainName, DomainAQ** — domain classification (eGVA, vGVA, etc.)
- **GTA** — aggregation fields for the Set Story (System C)
- **FrA, SvA, Fpfa** — fractional accumulation tracking
- **MCEPreZone, MCEPostZone** — morning pre/post zone counters
- **route** — AQ route type (capacity/magnetic) with timing fields
- **lockoutSingle, SingleType, GTAtype** — single story classification

### Current State

- `refactor_crypto/aq/state/aq_single_state.py` — EXISTS: Contains `AQSingleState` class with `dataTemp()` factory (initial zero-state dict). This is the initial state attached to every System A row.
- `refactor_crypto/aq/orders/c4buy.py` — EXISTS: C4Buy order logic
- All other `refactor_crypto/aq/` files (engines, processors, services, models) — **MOVED TO ARCHIVE**. They were dead stubs. Start fresh from the spec.
- The parity harness already captures and compares the `AQSingleData` field — once System B is implemented, parity tests will automatically detect correctness.

### The Spec

**Primary spec:** `main_crypto/modules/cycles/misc/aqsingle.py` (2,105 lines)
**Supporting spec:** `main_crypto/modules/cycles/__init__.py` lines 144–268 (AQ helpers: VA2Check, FrA, Fpfa, SingleStory, PrePostRange, ResetAQGlobalPre, ResetAQGlobalPost, SSRoute)
**Supporting spec:** `main_crypto/modules/cycles/misc/variables.py` (AQ variable definitions)
**Calling context:** `main_crypto/modules/cycles/__init__.py` — `AQlogic()` is called at line ~3842 per row

### What Already Works

- `AQSingleState.dataTemp()` — exact initial state (all zeros/None) ✓
- `AQSingleState.snapshot()` — deep copy of state for row attachment ✓
- The parity harness compares `AQSingleData` field row-by-row ✓
- All 247 parity tests pass with `AQSingleData = initial_state` (System A rows carry the initial state)

---

## SESSION START PROTOCOL

Read ALL of these before writing any code:

```
MANDATORY READS:
1.  CLAUDE.md (root — non-negotiables)
2.  refactor_crypto/CLAUDE.md
3.  docs/ECC/PROGRESS.md (last 150 lines — current state)
4.  docs/ECC/LESSONS-LEARNED.md (FULL — critical non-obvious facts)
5.  docs/ECC/TROUBLESHOOTING.md (FULL — known errors)
6.  docs/deployment/REFACTOR-MAIN-LOGIC-PLAN.md (Phase 7 section + acceptance criteria)
7.  main_crypto/modules/cycles/misc/aqsingle.py (FULL — 2,105 lines, this is the SPEC)
8.  main_crypto/modules/cycles/__init__.py lines 144–270 (AQ helper functions)
9.  main_crypto/modules/cycles/misc/variables.py (if exists — AQ variable defs)
10. refactor_crypto/aq/state/aq_single_state.py (existing — dataTemp() factory)
11. refactor_crypto/tests/harness/refactor_runner.py (full — how AQSingleData is attached to rows)
12. refactor_crypto/tests/harness/diff_engine.py (full — how AQSingleData parity is scored)
13. refactor_crypto/tests/test_parallel_parity.py (grep for AQSingleData — existing parity tests)
14. docs/deployment/phase-reports/PHASE-9-SESSION-16-REPORT.md (initial AQSingleData port)
```

After reading, confirm your understanding by stating:
- What `AQlogic()` receives as arguments (from aqsingle.py line 304)
- What `process_data()` does (aqsingle.py line 446)
- What the `globalvar_instances` dict holds
- What `dataTemp()` returns (structure summary)

---

## IMPLEMENTATION PLAN

Follow this exact sequence. Do not skip phases. Do not implement ahead of phase.

---

### PHASE B1 — Understand the Spec Completely (NO CODE YET)

Before writing a single line, do a complete read-and-map of `aqsingle.py`:

1. **Map `AQlogic()` (line 304)** — List every argument it receives and what each means
2. **Map `process_data()` (line 446)** — List every kwarg and its purpose
3. **Map `globalvar_instances`** — What keys it holds, one entry per currency pair
4. **Map the AQ state dict** — Group all fields from `dataTemp()` into logical categories:
   - Counter fields (VA0, VA1, VA2, Xpip, etc.)
   - Flag fields (vGVAFlag, VA2Flag, noVAcMCE, etc.)
   - ID tracking fields (cMC-id, cMR-id, cCycle, cMR, etc.)
   - Zone tracking fields (MCEPreZone, MCEPostZone)
   - Route fields (route.type, Xpip2FraTime, VA2Time, cMCEtime)
   - GTA fields (GTA.single, GTA.set, GTAtype, lockoutSingle)
   - Domain fields (DomainName, DomainAQ.*)
   - FrA/SvA/Fpfa fields
   - History fields (TpPdLHist, PrevCycleData)

5. **Identify the calling pattern** — How does main_crypto call AQlogic() per row? Find exact call site in `main_crypto/modules/cycles/__init__.py`. What arguments are passed? What `Transferdata_tablereal` fields does it consume?

6. **Document your findings** in `docs/ECC/AQ-SINGLE-SPEC-MAP.md` before proceeding.

---

### PHASE B2 — Parity Baseline (Measure Before Implementing)

Before any implementation, establish baseline:

```bash
# Run current parity (AQSingleData = initial state on all rows)
python refactor_crypto/tests/harness/diff_engine.py aeth
python refactor_crypto/tests/harness/diff_engine.py abtc
python refactor_crypto/tests/harness/diff_engine.py fxeth
python refactor_crypto/tests/harness/diff_engine.py fxbtc
python refactor_crypto/tests/harness/diff_engine.py peth
python refactor_crypto/tests/harness/diff_engine.py pbtc
```

Save these numbers. Every sub-phase must not regress existing parity.

---

### PHASE B3 — AQSingleEngine (Core Entry Point)

**Target file:** `refactor_crypto/aq/engines/aq_single_engine.py` (NEW)

Create the main AQ Single Story engine that mirrors `AQlogic()` from aqsingle.py:

```python
class AQSingleEngine:
    """
    Port of main_crypto aqsingle.AQlogic().
    Processes one Transferdata_tablereal row and updates AQSingleData state.
    
    Called once per emitted row, per currency pair.
    State persists across rows (not reset per row).
    """
    
    def __init__(self, pair: str):
        self._state: dict = AQSingleState().data_temp()
        self._pair: str = pair
    
    def process(
        self,
        row: dict,           # One Transferdata_tablereal row
        dataindex: int,      # Candle index
        xlabels: list,       # x-axis labels
        time_config: dict,   # Time configuration
    ) -> dict:
        """
        Process one row. Returns updated AQSingleData state snapshot.
        Updates internal state in-place (stateful across rows).
        
        Returns:
            Deep copy of current AQSingleData state dict.
        """
        ...
    
    def snapshot(self) -> dict:
        """Return deep copy of current state (for row attachment)."""
        return copy.deepcopy(self._state)
    
    def reset(self) -> None:
        """Reset state to initial (for new pair run)."""
        self._state = AQSingleState().data_temp()
```

**Implementation rules:**
- Port `AQlogic()` logic function-by-function — do NOT rewrite, do NOT redesign
- Every branch in aqsingle.AQlogic() must have a corresponding branch in AQSingleEngine.process()
- Preserve all variable names from aqsingle.py (cMP, lMP, TPAction, etc.) as local variables
- Add NO business logic that isn't in aqsingle.py — the spec IS the law
- Add detailed comments mapping each code section to aqsingle.py line numbers

---

### PHASE B4 — VA Counters & Zone Detection

**Target file:** `refactor_crypto/aq/processors/va_processor.py` (NEW)

Extract and test in isolation:

```python
class VAProcessor:
    """
    Handles VA0/VA1/VA2 counter logic and PreZone/PostZone detection.
    Port of main_crypto AQlogic() VA counting sections.
    """
    
    @staticmethod
    def detect_zone(timestamp_ms: int) -> str:
        """
        Returns 'PreZone' or 'PostZone' based on hour.
        PreZone:  17:00–00:59 (17 <= hour OR hour == 0)
        PostZone: 01:00–16:59
        
        Port of PrePostRange() in cycles/__init__.py line 189.
        """
        ...
    
    @staticmethod  
    def increment_va0(state: dict, row: dict) -> None:
        """Increment VA0 counter. Exact port from aqsingle.py."""
        ...
    
    @staticmethod
    def increment_va1(state: dict, row: dict, zone: str) -> None:
        """Increment VA1 counter with zone context."""
        ...
    
    @staticmethod
    def increment_va2(state: dict, row: dict, zone: str, route: str) -> None:
        """Increment VA2 counter with zone + route context."""
        ...
    
    @staticmethod
    def should_trigger_ac(state: dict) -> bool:
        """Returns True if VA thresholds indicate AC should trigger."""
        ...
```

**Write parity tests FIRST (TDD):**
```python
class TestVAProcessorParity:
    """VA counter logic matches main_crypto AQlogic() behavior."""
    
    def test_detect_zone_prezone_at_17h(self):
        # 17:00:00 UTC = PreZone
        ...
    
    def test_detect_zone_postzone_at_12h(self):
        # 12:00:00 UTC = PostZone
        ...
    
    def test_va0_increments_on_valid_row(self):
        ...
```

---

### PHASE B5 — Xpip Tracker

**Target file:** `refactor_crypto/aq/processors/xpip_processor.py` (NEW)

```python
class XpipProcessor:
    """
    Handles Xpip accumulation tracking.
    Port of Xpip logic in aqsingle.py.
    """
    
    @staticmethod
    def update(state: dict, row: dict, zone: str) -> None:
        """
        Update Xpip value for current row.
        Increments or resets based on AQ conditions.
        Exact port from aqsingle.py Xpip section.
        """
        ...
    
    @staticmethod
    def reset(state: dict) -> None:
        """Reset Xpip to 0."""
        state['AQcnt']['Xpip'] = 0
```

Write unit tests first. Cross-verify Xpip values against main_crypto output at known candle indices.

---

### PHASE B6 — AC Logic (Auto-Close)

**Target file:** `refactor_crypto/aq/processors/ac_processor.py` (NEW — REPLACE ARCHIVED STUB)

```python
class ACProcessor:
    """
    Auto-Close logic — triggers when VA thresholds exceeded.
    Port of handle_ac() section in aqsingle.py.
    
    On trigger:
    - Generates AQ exit signal
    - Resets VA counters (VA0, VA1, VA2)
    - Updates state flags
    - Appends to AQ output
    """
    
    def process(self, state: dict, row: dict, zone: str) -> bool:
        """
        Returns True if AC triggered this row.
        Mutates state in-place.
        Exact port from aqsingle.py AC section.
        """
        ...
```

---

### PHASE B7 — AO Logic (Auto-Open)

**Target file:** `refactor_crypto/aq/processors/ao_processor.py` (NEW — REPLACE ARCHIVED STUB)

```python
class AOProcessor:
    """
    Auto-Open logic — triggers when zone/pattern conditions met.
    Port of handle_ao() section in aqsingle.py.
    
    On trigger:
    - Generates AQ entry signal
    - Updates GTA counters
    - Appends to AQ output
    """
    
    def process(self, state: dict, row: dict, zone: str, mr_data: dict) -> bool:
        """
        Returns True if AO triggered this row.
        Mutates state in-place.
        Exact port from aqsingle.py AO section.
        """
        ...
```

---

### PHASE B8 — Wire Into RefactorRunner

Modify `refactor_crypto/tests/harness/refactor_runner.py` to call `AQSingleEngine.process()` per emitted row:

**Current state (what the runner does now):**
```python
t_row["AQSingleData"] = aq_single_state.snapshot()  # initial state only, no processing
```

**Target state (after Phase B8):**
```python
# Initialize per pair (before the candle loop)
aq_engine = AQSingleEngine(pair=pair)

# Per emitted row (inside tracker_rows loop and cross-event fallback):
updated_aq = aq_engine.process(
    row=t_row,
    dataindex=i,
    xlabels=xlabels,
    time_config=time_config,
)
t_row["AQSingleData"] = updated_aq
```

**Important:** AQSingleEngine state persists across rows for the same pair. Reset between pairs.

**Verify no regressions:**
```bash
pytest refactor_crypto/tests/test_parallel_parity.py -v
```
All 247 tests must still pass before advancing.

---

### PHASE B9 — Parity Measurement & Iteration

After wiring:
```bash
python refactor_crypto/tests/harness/diff_engine.py aeth
python refactor_crypto/tests/harness/diff_engine.py fxeth
python refactor_crypto/tests/harness/diff_engine.py peth
python refactor_crypto/tests/harness/diff_engine.py pbtc
python refactor_crypto/tests/harness/diff_engine.py abtc
python refactor_crypto/tests/harness/diff_engine.py fxbtc
```

**Target parity:** AQSingleData field: ≥ 95% for all pairs

For each mismatch found, follow this diagnosis protocol:
1. Find the exact candle index where AQSingleData first diverges
2. Add targeted debug logging (NOT print statements — use `logger.debug()`)
3. Compare state dict field-by-field at that candle index
4. Find the corresponding logic in aqsingle.py
5. Fix, re-run, re-measure
6. Remove debug logging before committing

---

## ARCHITECTURE REQUIREMENTS (Gold Standard 2026)

### Code Quality

1. **Zero module-level mutable state** — AQSingleEngine holds state as instance variable, not module-level
2. **Type annotations on all functions** — every arg and return type annotated
3. **Docstrings on all public methods** — include reference to aqsingle.py line number
4. **Max 400 lines per file** — if a processor grows beyond this, split immediately
5. **No print() statements** — use `logging.getLogger(__name__).debug/info/warning/error` only
6. **No hardcoded business values** — business constants go in `types_setup/constants.py` or inline with clear comments referencing spec line numbers
7. **Immutable snapshots** — `snapshot()` must always return `copy.deepcopy()`, never a reference

### TDD Requirements (MANDATORY)

**For every component, write tests BEFORE implementation:**

```
1. Write test class with expected behavior (RED — tests fail)
2. Implement minimal code to make test pass (GREEN)
3. Refactor for clarity (IMPROVE)
4. Verify coverage via parity run
```

Add to `test_parallel_parity.py`:
- `TestAQSingleVACounterParity` — VA0/VA1/VA2 logic
- `TestAQSingleZoneDetectionParity` — PreZone/PostZone
- `TestAQSingleXpipParity` — Xpip accumulation
- `TestAQSingleACLogicParity` — AC trigger conditions
- `TestAQSingleAOLogicParity` — AO trigger conditions
- `TestAQSingleFullParity` — end-to-end AQSingleData field match

### State Management

- `AQSingleEngine._state` is the ONLY mutable state for System B
- Never access `globalvar_instances` (main_crypto pattern) — use instance state instead
- State must be resettable per pair: `aq_engine.reset()` between pairs
- State snapshot for row attachment: always `copy.deepcopy()` — never reference

### Behavioral Equivalence (NON-NEGOTIABLE)

- **aqsingle.py IS the specification.** Every behavior must match exactly.
- If aqsingle.py has a bug, replicate the bug. Do not "fix" it. Document it.
- If aqsingle.py has undocumented behavior, reproduce it. Add a comment with the aqsingle.py line number.
- Side-by-side comparison: run `diff_engine.py aeth` after every sub-phase. Never let parity regress without documented justification.

---

## FILE STRUCTURE TARGET

After completion, `refactor_crypto/aq/` should look like:

```
refactor_crypto/aq/
├── __init__.py
├── engines/
│   ├── __init__.py
│   └── aq_single_engine.py      # AQSingleEngine — main entry point (NEW)
├── processors/
│   ├── __init__.py
│   ├── va_processor.py          # VA0/VA1/VA2 + zone detection (NEW)
│   ├── xpip_processor.py        # Xpip accumulation (NEW)
│   ├── ac_processor.py          # Auto-Close logic (NEW)
│   └── ao_processor.py          # Auto-Open logic (NEW)
├── state/
│   ├── __init__.py
│   └── aq_single_state.py       # EXISTING — dataTemp() factory (keep, don't modify)
└── orders/
    ├── __init__.py
    ├── c4buy.py                  # EXISTING — C4Buy orders (keep, don't modify)
    ├── factory.py                # EXISTING archived stub (keep archived)
    └── actions.py                # EXISTING archived stub (keep archived)
```

Do NOT create `services/`, `models/`, `data/` — they were archived as dead stubs. Only create what the spec requires.

---

## ACCEPTANCE CRITERIA (System B Definition of Done)

### Minimum for Phase B Completion

- [ ] `AQSingleEngine.process()` handles all branches in aqsingle.AQlogic()
- [ ] VA0/VA1/VA2 counters match main_crypto for aeth first 10 rows
- [ ] Xpip values match main_crypto for aeth first 10 rows
- [ ] Zone detection: PreZone/PostZone correct for all 6 pairs
- [ ] AC trigger conditions produce identical events as main_crypto
- [ ] AO trigger conditions produce identical events as main_crypto
- [ ] AQSingleData field parity: ≥ 95% for aeth
- [ ] AQSingleData field parity: ≥ 90% for all 6 pairs
- [ ] All existing 247 tests still pass (no regressions)
- [ ] At least 50 new parity tests added for System B logic
- [ ] No print() statements in production code
- [ ] All functions have type annotations
- [ ] All public methods have docstrings with aqsingle.py line references

### Gold Standard (Full Production Completion)

- [ ] AQSingleData field parity: ≥ 98% for all 6 pairs
- [ ] All sub-fields of AQSingleData compared and matched
- [ ] cMC-id, cMR-id tracking matches main_crypto exactly
- [ ] DomainName, DomainAQ fields match
- [ ] GTA.single, GTA.set fields match
- [ ] FrA, SvA, Fpfa fields match
- [ ] MCEPreZone, MCEPostZone counters match
- [ ] route.type, Xpip2FraTime, VA2Time fields match
- [ ] lockoutSingle, SingleType, GTAtype match
- [ ] TpPdLHist matches (historical data)
- [ ] ≥ 100 parity tests covering System B
- [ ] Unit test coverage ≥ 80% for all aq/ modules
- [ ] Phase B report created at docs/deployment/phase-reports/PHASE-B1-SESSION-N-REPORT.md

---

## SESSION END PROTOCOL (MANDATORY — do not skip)

At end of every session working on System B:

1. **Run the full test suite:**
   ```bash
   pytest refactor_crypto/tests/test_parallel_parity.py -v 2>&1 | tail -5
   ```
   Record pass/fail count.

2. **Run parity for all 6 pairs:**
   ```bash
   for pair in aeth abtc fxeth fxbtc peth pbtc; do
       echo -n "$pair: " && python refactor_crypto/tests/harness/diff_engine.py $pair 2>/dev/null | grep "Parity"
   done
   ```

3. **Update `docs/ECC/PROGRESS.md`** — append session entry with:
   - Phase B sub-phase completed
   - AQSingleData parity delta (before → after)
   - Test count delta
   - Key discoveries
   - Next steps

4. **Update `docs/ECC/LESSONS-LEARNED.md`** — append any non-obvious discoveries

5. **Update `docs/ECC/TROUBLESHOOTING.md`** — append any new errors + exact fixes

6. **Create phase report** at `docs/deployment/phase-reports/PHASE-B{N}-SESSION-{M}-REPORT.md`
   Use `docs/deployment/phase-reports/TEMPLATE.md` as base.
   Must include: executive summary with parity delta, every file changed, before/after code, test report, bugs table, discoveries, deferred items.

7. **NEVER commit** — stage only. User commits.

---

## CRITICAL WARNINGS

### DO NOT

- Do NOT modify `main_crypto/modules/cycles/misc/aqsingle.py` — it's the read-only spec
- Do NOT modify `main_crypto/modules/cycles/__init__.py` — read-only
- Do NOT run multiple pairs in the same Python process without subprocess isolation (GlobalState contamination — Session 24)
- Do NOT use `print()` — use logging
- Do NOT skip TDD — write tests first
- Do NOT advance phases without running the full 247-test suite
- Do NOT modify `refactor_crypto/aq/state/aq_single_state.py` without careful parity verification
- Do NOT implement AQ Set Story (System C) in this phase — strictly out of scope

### MUST DO

- MUST port logic function-by-function from aqsingle.py — no creative rewriting
- MUST cite aqsingle.py line numbers in all docstrings and comments
- MUST maintain backwards compatibility with the `AQSingleData` dict structure (shape must match dataTemp() exactly)
- MUST verify parity after every sub-phase
- MUST handle the `globalvar_instances` pattern: main_crypto uses one global dict keyed by currency — refactor uses one `AQSingleEngine` instance per pair

### KNOWN NON-OBVIOUS FACTS (from LESSONS-LEARNED.md)

- `globalvar_instances[currency]` holds the per-pair AQ state in main_crypto — equivalent to `AQSingleEngine._state` in refactor
- `AQlogic()` is called with the ALREADY-EMITTED row — it receives Transferdata_tablereal row as `datapoint`, NOT the raw candle
- `process_data()` is the main dispatcher — study its **kwargs carefully
- `dataTemp()` returns a deep nested dict — all mutations in main_crypto are in-place; in refactor, state lives on the engine instance
- The `time_config` argument to AQlogic() controls time-based zone boundaries — verify test timestamps are consistent
- AQ state is per-currency, per-run — NEVER shared between pairs
- `cMC-id` and `cMR-id` are string IDs from the System A row's `MC_id` and magnetic route ID fields

---

*Prompt version: 1.0 — Created 2026-04-19*
*Status: Ready to execute — System A at 100% parity for 4/6 pairs, 247/247 tests pass*
