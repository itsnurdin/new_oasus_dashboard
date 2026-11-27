# MASTER PROMPT: AQ Flink System C — Gold Standard Development 2026

> HISTORICAL / SUPERSEDED (2026-11-12): written for the old Mac oasus_dev layout; current entry points: docs/workspace/START-HERE.md and prompt/NEXT-SESSION-MASTER-PROMPT.md

> **Purpose:** Run this prompt in a fresh Claude Code session to begin and complete systematic
> development of System C (`aq_flink_system/`). Each session must read this prompt first.
> **Output directory:** `/Users/nurdin/Documents/SERVER_OASUS/oasus_dev/aq_flink_system/`
> **Estimated effort:** 6–8 sessions across 6 phases
> **Prerequisite:** System A (HLOC Main, 247/247 tests pass) and System B (AQ Single Story,
> 488/488 tests pass, 100% parity × 200 rows × 6 pairs) are COMPLETE.

---

## CONTEXT (Read Before Starting)

### What System C Is

System C (`aq_flink_system/`) is the **next-generation real-time stream processing system** that
replaces the legacy Spark/multiprocessing batch approach in `main_crypto/aq_system/`. It consumes
`AQSingleData` rows (produced by System B) from 6 data sources, runs multi-zone overlap detection
(BTSP/ATSP), manages a global TSP_MANAGER, evaluates RT validation, handles AC/AO/NV interrupts,
and writes results to a PostgreSQL `set_story_summary` table.

**Three Systems in OASUS:**
| System | Repo | Role | Status |
|--------|------|------|--------|
| A | `refactor_crypto/` | HLOC Main (C1-C6 cycle engine) | COMPLETE — 247/247 tests |
| B | `refactor_aqsingle/` | AQ Single Story (VA/Xpip/AC/AO) | COMPLETE — 488/488 tests |
| C | `aq_flink_system/` | AQ Set Story (BTSP/ATSP/TSP overlap) | **ACTIVE DEVELOPMENT** |

### What System C Processes

System C receives, per minute, rows from **6 data sources** (3 sources × 2 currencies):

| Source | Currency | Kafka Topic | PostgreSQL Table |
|--------|----------|-------------|-----------------|
| amarkets | EURUSD | aeth-topic | amarkets_eurusd_result |
| amarkets | USDCAD | abtc-topic | amarkets_usdcad_result |
| metaq | EURUSD | fxeth-topic | metaq_eurusd_result |
| metaq | USDCAD | fxbtc-topic | metaq_usdcad_result |
| poly | EURUSD | peth-topic | poly_eurusd_result |
| poly | USDCAD | pbtc-topic | poly_usdcad_result |

**Per-minute processing pipeline:**
```
All 6 sources at minute T
  │
  ├─ Zone Logic      → PreZone/PostZone determination
  ├─ RT Validation   → Validate current TSP holder's qualification
  ├─ BTSP Detection  → Select winner among 3 sources per currency
  ├─ ATSP Detection  → Advanced overlap (on top of BTSP)
  ├─ Interrupt Check → AC / AO / NV interrupt handling
  ├─ Decision        → Final winner selection per currency
  ├─ TSP_MANAGER     → Update global state if eligible
  └─ Output          → PostgreSQL set_story_summary row
```

### Key Invariants (NON-NEGOTIABLE)

1. **TSP_MANAGER is GLOBAL** — ONE holder for all 6 charts at any time. Never per-currency.
2. **Z0 and Z3 always skipped** — Hardcoded. Never hold TSP regardless of time.
3. **PreZone (17:00–00:59)** — Only eGVA-qualified winners can update TSP_MANAGER.
4. **17:00 Reset** — TSP_MANAGER clears at 17:00 every day (start of PreZone).
5. **eGVA detection** — ANY of: `vGVAFlag == True` OR `DomainName == 'eGVA'` OR `cCycle == 'Z6'`
6. **Domain whitelist** — Only 6 domains allowed in TSP_MANAGER:
   `eGVA, FHR, FHR-EZreg, SvAFrAZone, VASP-2, Xpip-VA0SP`
7. **Composite key format** — `{currency}_{task}_{zone}` — canonical, never deviate.
8. **Currency pair competition** — When BOTH currencies are TSP-eligible at the same minute,
   competition logic must determine the winner (NOT simple overwrite). Priority:
   `isoreg/safe > WNV/SNV > eGVA > AQH > ghost > norm`

### Current State (What Exists)

```
aq_flink_system/
├── run_aq_system_full.py        [2,543 lines] PRIMARY RUNNER — reads CSV → processes → outputs
├── aq_system/
│   ├── main.py                  [749 lines]  CLI (coordinator/zone-job/health-check/local-test)
│   ├── business_logic/
│   │   ├── overlaps/
│   │   │   ├── btsp/           BTSP variants: norm, vgva, aqh, egva, ghost, isoreg, safe, wnv, snv
│   │   │   ├── atsp/           ATSP variants: same set + shadow_void
│   │   │   └── rt_validation/  RT checkers: aqh (10 validators), fsp, fra, egva, norm, safe, etc.
│   │   ├── priority/           TSP_MANAGER, priority_checker, currency_selector
│   │   ├── interrupts/         AC, AO, NV interrupt handlers
│   │   ├── state_management/   Global, eGVA, AQH, lockout, history state
│   │   ├── counters/           BTSP/ATSP/task/currency/fpfa counters
│   │   └── shared/             business_context, composite_state_manager
│   ├── coordination/           Job orchestration (coordinator, zone/task managers, health)
│   ├── core/                   Models, enums, validators, exceptions (Pydantic)
│   ├── flink/                  Flink sources, sinks, serialization, environment
│   └── jobs/                   zone_job, task_stream_factory, specialized_jobs
├── static_data/                6 CSV files (amarkets/metaq/poly × EURUSD/USDCAD, ~7MB each)
├── tests/                      Unit + integration tests (partially populated)
└── documentation/              COMPLETE_PROJECT_GUIDE.md and supporting docs
```

**Key RT validation file:** `rt_aqh_checker.py` (2,261 lines) — 10 AQH type validators:
`B1-B3` (p-offPost), `C1-C3` (p-offPre), `D1-D3` (nonP-1SP), `E1-E3` (nonP-0SP)
→ **Recently updated (this development cycle):** `_validate_e3` tautology fixed, `_validate_c2`
restructured to CC1-CC5, `_validate_c3` restructured to CC1-CC3 with X-exception for or\*1.

**Known gaps (from COMPLETE_PROJECT_GUIDE.md):**
- Currency pair competition logic: NOT implemented (second currency overwrites first)
- Multi-zone support: ONE zone (zone1 only); zone2/zone3 not wired
- Flink cluster integration: designed but not operationally tested
- RT validation: B1-B3/C1-C3/D1-D3/E1-E3 validators — logic complete, not unit-tested

---

## SESSION START PROTOCOL

Read ALL of the following before writing any code. Execute the Read tool on each:

```
MANDATORY READS (in order — every session):
1.  CLAUDE.md (root workspace — non-negotiables)
2.  aq_flink_system/CLAUDE.md
3.  docs/ECC/PROGRESS.md (last 150 lines — current overall state)
4.  docs/ECC/LESSONS-LEARNED.md (full — non-obvious facts across all systems)
5.  aq_flink_system/documentation/COMPLETE_PROJECT_GUIDE.md (full — primary C system guide)
6.  aq_flink_system/documentation/SESSION_HISTORY.md (full — prior session context)
7.  aq_flink_system/run_aq_system_full.py lines 1–200 (imports + top-level globals)
8.  aq_flink_system/run_aq_system_full.py lines 1680–2050 (main processing loop)
9.  aq_flink_system/aq_system/business_logic/priority/tsp_manager.py (full — 955 lines)
10. aq_flink_system/aq_system/business_logic/shared/business_context.py (full — 756 lines)
11. aq_flink_system/aq_system/business_logic/overlaps/rt_validation/rt_aqh_checker.py
    (grep for class/def + read first 100 lines — 2,261 lines total)
12. aq_flink_system/tests/ (list all test files, grep for test function counts)
```

**Per-phase additional reads** (add to the mandatory list when starting a specific phase):

| Phase | Extra reads |
|-------|-------------|
| C0 Audit | All files in `aq_system/business_logic/overlaps/btsp/` and `atsp/` |
| C1 Stabilize | `run_aq_system_full.py` full; `static_data/README.md`; `static_data/QUICKSTART.md` |
| C2 RT Validation | All 14 files in `aq_system/business_logic/overlaps/rt_validation/` |
| C3 Competition | `documentation/CURRENCY_PAIR_TSP_COMPETITION.md`; `aq_system/business_logic/priority/` all files |
| C4 Multi-Zone | `aq_system/config/zones.yaml`; `aq_system/jobs/zone_job.py`; `aq_system/coordination/zone_manager.py` |
| C5 Flink | `aq_system/flink/` all files; `aq_system/coordination/` all files |

After reading, confirm your understanding by stating:
- What `process_all_minutes()` does (line ~1680 in run_aq_system_full.py)
- What the TSP_MANAGER `current_state` dict looks like when non-empty
- What BTSP type precedence order is (isoreg/safe > WNV/SNV > eGVA > AQH > ghost > norm)
- What the composite key format is and why it matters for state isolation

---

## IMPLEMENTATION PLAN

Follow this exact phase sequence. Do not skip phases. Do not implement ahead of phase.

---

### PHASE C0 — Deep Audit (NO CODE YET)

**Goal:** Understand exactly what is implemented, what is stub, what is incorrect, and
what is missing. Build a complete picture before touching anything.

**Duration estimate:** 1 session

#### C0.1 — Run the system against static data

```bash
cd aq_flink_system
python run_aq_system_full.py --startdate 2025-05-01 --enddate 2025-05-01 --limit 200
```

Record:
- Does it run without error?
- How many minutes processed?
- How many BTSP decisions made?
- Does the 17:00 reset trigger?
- Any exception tracebacks?

#### C0.2 — Run existing test suite

```bash
cd /Users/nurdin/Documents/SERVER_OASUS/oasus_dev
python -m pytest aq_flink_system/tests/ -v 2>&1 | tail -30
```

Record:
- How many tests pass / fail?
- Which test files have content vs placeholders?
- What business logic is covered vs uncovered?

#### C0.3 — Audit every business_logic file

For each directory under `aq_system/business_logic/`:
- Open the `__init__.py` and each `.py` file
- Mark each as: IMPLEMENTED / STUB / PARTIALLY-IMPLEMENTED / INCORRECT
- Note: does it match `run_aq_system_full.py`'s behavior?

**Key questions to answer:**
- Which BTSP overlap types are implemented (norm, vgva, aqh, egva, ghost, isoreg, safe, wnv, snv)?
- Which ATSP types are implemented?
- Which RT validators are implemented vs stubs?
- Is the interrupt handler (AC/AO/NV) implemented?
- Is `tsp_manager.py` consistent with `run_aq_system_full.py`'s TSP logic?

#### C0.4 — Document findings

Create `aq_flink_system/docs/C0-AUDIT-REPORT.md` with:
- Per-file implementation status table
- Gap list (what needs to be built)
- Inconsistency list (where `run_aq_system_full.py` and `aq_system/` disagree)
- Known bugs list

Create `aq_flink_system/docs/ECC/PROGRESS.md` (System C progress tracker) if it doesn't exist.

**Checklist:**
- [ ] C0.1: System runs end-to-end on static data
- [ ] C0.2: Existing tests catalogued (pass/fail/stub counts)
- [ ] C0.3: All business_logic files audited and status-tagged
- [ ] C0.4: C0-AUDIT-REPORT.md created with full gap analysis
- [ ] C0.4: C progress tracker initialized

---

### PHASE C1 — Stabilization (Run Clean End-to-End)

**Goal:** Get `run_aq_system_full.py` running fully against all 6 CSV files for a full date range,
with zero unhandled exceptions and verified business rule outputs.

**Duration estimate:** 1–2 sessions

**Source data:** `aq_flink_system/static_data/` — 6 CSV files (amarkets/metaq/poly × EURUSD/USDCAD)

#### C1.1 — Fix all import/startup errors

```bash
cd aq_flink_system
python run_aq_system_full.py --startdate 2025-05-01 --enddate 2025-05-03
```

Fix any `ImportError`, `AttributeError`, or startup crash. Document each fix.

#### C1.2 — Verify TSP_MANAGER invariants

For a 3-day run, grep the output logs to verify:
```bash
# Invariant 1: Z0/Z3 never hold TSP
grep "TSP Holder:" logs/tsp_manager.log | grep -E "Zone=(Z0|Z3)" | wc -l
# Expected: 0

# Invariant 2: 17:00 reset happens each day
grep "RESET at 17:00" logs/tsp_manager.log | wc -l
# Expected: 3 (one per day)

# Invariant 3: Only whitelisted domains hold TSP
grep "GLOBAL Updated:" logs/tsp_manager.log | grep -vE "eGVA|FHR|SvAFrAZone|VASP-2|Xpip-VA0SP" | wc -l
# Expected: 0
```

Fix any violations found.

#### C1.3 — Add regression test harness

Create `aq_flink_system/tests/regression/test_tsp_invariants.py`:

```python
class TestTSPManagerInvariants:
    """Core TSP_MANAGER business rules that must NEVER be violated."""

    def test_z0_never_holds_tsp(self): ...
    def test_z3_never_holds_tsp(self): ...
    def test_prezone_only_egva_updates_tsp(self): ...
    def test_17_00_reset_clears_tsp(self): ...
    def test_domain_whitelist_enforced(self): ...
    def test_tsp_is_global_not_per_currency(self): ...

class TestPreZoneLogic:
    """PreZone (17:00–00:59) boundary conditions."""

    def test_16_59_is_postzone(self): ...
    def test_17_00_is_prezone_and_triggers_reset(self): ...
    def test_00_00_is_prezone(self): ...
    def test_00_59_is_prezone(self): ...
    def test_01_00_is_postzone(self): ...

class TestEGVADetection:
    """eGVA qualification - any of three conditions."""

    def test_vgva_flag_true_qualifies(self): ...
    def test_domain_egva_qualifies(self): ...
    def test_cycle_z6_qualifies(self): ...
    def test_none_of_three_does_not_qualify(self): ...
    def test_combination_qualifies(self): ...
```

All tests must be TDD (written BEFORE implementation, RED → GREEN).

#### C1.4 — Baseline metrics

After a successful 1-week run, record:
- Total minutes processed
- Total BTSP decisions
- AC/AO/NV interrupt counts
- TSP_MANAGER update count
- EURUSD winner distribution (amarkets/metaq/poly %)
- USDCAD winner distribution

Save to `aq_flink_system/docs/C1-BASELINE-METRICS.md`.

**Checklist:**
- [ ] C1.1: Full run completes without unhandled exceptions
- [ ] C1.2: All 3 TSP invariants pass grep checks on 3-day run
- [ ] C1.3: `TestTSPManagerInvariants` (6 tests), `TestPreZoneLogic` (5 tests),
            `TestEGVADetection` (5 tests) — all RED then GREEN
- [ ] C1.4: Baseline metrics documented
- [ ] All existing tests still pass

---

### PHASE C2 — RT Validation Correctness

**Goal:** Verify and fix all RT validation logic in `rt_validation/`. The 10 AQH validators in
`rt_aqh_checker.py` are the most complex. They were recently restructured but need systematic
unit tests. All other RT checkers (FSP, FrA, eGVA, norm, safe, vGVA, WNV, ghost, isoreg,
snv, lockoutva2sp) need audit and test coverage.

**Duration estimate:** 1–2 sessions

**Key source files:**
- `rt_validation/rt_aqh_checker.py` (2,261 lines) — 10 validators: B1-B3/C1-C3/D1-D3/E1-E3
- `rt_validation/rt_aqh_qualifications.py` — AQH qualification logic
- `rt_validation/rt_fsp_checker.py` — FSP type RT check
- `rt_validation/rt_egva.py` — eGVA type RT check
- `rt_validation/rt_norm_checker.py` — norm type RT check
- `rt_validation/rt_safe_checker.py` — safe type RT check
- `rt_validation/rt_fra_checker.py` — FrA type RT check
- `rt_validation/rt_vgva_checker.py` — vGVA type RT check
- `rt_validation/rt_wnv_checker.py` — WNV type RT check
- `rt_validation/rt_ghost_checker.py` — ghost type RT check
- `rt_validation/rt_isoreg_checker.py` — isoreg type RT check
- `rt_validation/rt_snv_checker.py` — SNV type RT check
- `rt_validation/rt_lockoutva2sp_checker.py` — lockout VA2 SP check

#### C2.1 — AQH Validator Unit Tests (TDD)

For each of the 10 AQH type validators, create a test class with:
- One test per branch (or*1, or*2, or*3, ... or*N)
- One test for each Common Condition (CC1, CC2, ...) early-return failure
- One test for passing all branches
- One test for the overall pass/fail decision

**Test file:** `aq_flink_system/tests/unit/business_logic/test_rt_aqh_validators.py`

AQH validator structure quick reference:
```
B1 (p-offPost.RTQ-1): CC1 + CC2. or^1, or^2.
B2 (p-offPost.RTQ-2): CC1 + CC2. or^1, or^2, or^3.
B3 (p-offPost.RTQ-3): CC1 + CC2. or^1, or^2, or^3, or^4.
C1 (p-offPre.RTQ-1):  CC1 + CC2. or^1, or^2.
C2 (p-offPre.RTQ-2):  CC1–CC5. or*1, or*2, or*3.
C3 (p-offPre.RTQ-3):  CC1–CC3 (X-exception for CC3 on or*1). or*1–or*6.
D1 (nonP-1SP.RTQ-1):  CC1 + CC2. or^1, or^2.
D2 (nonP-1SP.RTQ-2):  CC1–CC3. or^1, or^2, or^3.
D3 (nonP-1SP.RTQ-3):  CC1–CC3. or^1, or^2, or^3, or^4.
E1 (nonP-0SP.RTQ-1):  CC1. or^1.
E2 (nonP-0SP.RTQ-2):  CC1 + CC2. or^1.
E3 (nonP-0SP.RTQ-3):  CC1 + CC2 (B1: sp0_pb_mce_count >= 1). or^1, or^2.
```

Key recently-fixed issues to verify:
- `_validate_e3` Branch 1: `sp0_pink_blue_mce_count >= 1` (was `>= 0`, always True — FIXED)
- `_validate_c2` gate: `cc5 = postmce_eq_2` — must be applied as early-return before or\*1
- `_validate_c3` CC3 X-exception: or\*1 evaluated BEFORE CC3 gate; or\*2–or\*6 gated by CC3

#### C2.2 — Other RT Checker Tests

For each of the remaining 11 RT checkers, create at least 3 tests:
1. Passes check (returns True/valid) under correct conditions
2. Fails check (returns False/invalid) under incorrect conditions
3. Edge case (boundary condition or None input)

**Test file:** `aq_flink_system/tests/unit/business_logic/test_rt_other_checkers.py`

#### C2.3 — Wire RT Validation into Processing Loop

Verify that `run_aq_system_full.py` (or `aq_system/business_logic/priority/tsp_manager.py`)
calls the correct RT checker for each domain type. Map:

| BTSP type / DomainName | RT checker called |
|------------------------|-------------------|
| norm | `rt_norm_checker.py` |
| vGVA | `rt_vgva_checker.py` |
| AQH | `rt_aqh_checker.py` (B/C/D/E sub-type) |
| eGVA | `rt_egva.py` |
| ghost | `rt_ghost_checker.py` |
| isoreg | `rt_isoreg_checker.py` |
| safe | `rt_safe_checker.py` |
| WNV | `rt_wnv_checker.py` |
| FrA | `rt_fra_checker.py` |
| FSP | `rt_fsp_checker.py` |

Fix any missing dispatch (checkers that are defined but never called).

**Checklist:**
- [ ] C2.1: AQH validator tests — 10 test classes, minimum 5 tests per validator
- [ ] C2.2: Other RT checker tests — 11 × 3 = 33 minimum tests
- [ ] C2.3: RT dispatch verified and wired for all 10 domain types
- [ ] All tests RED → GREEN (TDD)
- [ ] `pytest aq_flink_system/tests/` passes

---

### PHASE C3 — Currency Pair Competition

**Goal:** Implement the missing competition logic for when both EURUSD and USDCAD are
TSP-eligible at the same minute. This is a documented gap in the system (marked ⚠️ in
COMPLETE_PROJECT_GUIDE.md section 5).

**Duration estimate:** 1 session

**Reference:** `documentation/CURRENCY_PAIR_TSP_COMPETITION.md`

#### C3.1 — Understand the gap

Read `documentation/CURRENCY_PAIR_TSP_COMPETITION.md` fully. Document:
- When does "both currencies eligible" happen? (frequency on test data)
- What is the correct resolution algorithm?
- Which existing state fields carry the priority score?

Run a diagnostic to quantify the gap:
```bash
python run_aq_system_full.py --startdate 2025-05-01 --enddate 2025-05-07
grep "OVERWRITE" logs/tsp_manager.log | wc -l
```

#### C3.2 — Implement competition logic

In `aq_system/business_logic/priority/currency_selector.py` (or `tsp_manager.py`),
implement `resolve_currency_competition(eurusd_winner, usdcad_winner, current_state)`:

```python
def resolve_currency_competition(
    eurusd_result: dict | None,
    usdcad_result: dict | None,
    current_state: dict,
) -> dict | None:
    """
    When both currencies are TSP-eligible, determine the winner.

    Priority order:
    1. Keep current holder if still eligible (no change)
    2. TSP type priority: isoreg/safe > WNV/SNV > eGVA > AQH > ghost > norm
    3. Higher BTSP overlap score (if same type)
    4. EURUSD default (if all else equal)

    Returns:
        The winning currency's winner_data dict, or None if neither eligible.
    """
    ...
```

**Write TDD tests first:**

```python
class TestCurrencyCompetition:
    """Currency pair TSP competition — both currencies eligible."""

    def test_current_holder_kept_if_still_eligible(self): ...
    def test_isoreg_beats_egva(self): ...
    def test_safe_beats_aqh(self): ...
    def test_wnv_beats_norm(self): ...
    def test_same_type_higher_overlap_wins(self): ...
    def test_eurusd_default_wins_on_tie(self): ...
    def test_only_eurusd_eligible_returns_eurusd(self): ...
    def test_only_usdcad_eligible_returns_usdcad(self): ...
    def test_neither_eligible_returns_none(self): ...
```

#### C3.3 — Wire into processing loop

Replace the simple overwrite in `run_aq_system_full.py` (or `tsp_manager.py`) with
`resolve_currency_competition()`.

Verify no regression against C1 baseline metrics (TSP update count should not regress
more than 5% — competition resolution may change some outcomes but shouldn't eliminate updates).

**Checklist:**
- [ ] C3.1: Competition gap quantified (how often both currencies eligible per week)
- [ ] C3.2: `resolve_currency_competition()` implemented with 9 TDD tests
- [ ] C3.3: Competition logic wired into processing loop
- [ ] C3.3: Before/after comparison logged and documented
- [ ] All prior tests still pass

---

### PHASE C4 — Multi-Zone Support

**Goal:** Extend from single-zone to 3-zone processing. Currently only zone1 (UTC offset 0)
is active. Activate zone2 (+3h) and zone3 (-3h) via the composite key isolation pattern.

**Duration estimate:** 1 session

**Reference:** `aq_system/config/zones.yaml`; `aq_system/jobs/zone_job.py`

#### C4.1 — Understand zone isolation

Read `aq_system/config/zones.yaml` and `aq_system/coordination/zone_manager.py`.
Map: how does each zone get its own state? How does the composite key ensure isolation?

Composite key pattern:
```
{currency}_{task}_{zone}
Examples:
  EURUSD_main_zone1  ← zone1 (UTC+0)
  EURUSD_main_zone2  ← zone2 (UTC+3 view)
  EURUSD_main_zone3  ← zone3 (UTC-3 view)
```

Each zone processes the same source data but with a time offset applied to `AQSingleData`
fields (specifically: `PreZone/PostZone` boundary moves ±3 hours).

#### C4.2 — Activate zone2 and zone3

In `run_aq_system_full.py` (or the appropriate coordinator), extend the processing loop:

```python
ACTIVE_ZONES = ["zone1", "zone2", "zone3"]
ZONE_OFFSETS = {"zone1": 0, "zone2": 3, "zone3": -3}  # hours

for zone_id in ACTIVE_ZONES:
    offset_hours = ZONE_OFFSETS[zone_id]
    adjusted_time = current_time + timedelta(hours=offset_hours)
    # ... run the same BTSP/ATSP logic with adjusted_time
    # ... use composite key: f"{currency}_{task}_{zone_id}"
```

**Critical:** Zone2/zone3 each get their OWN TSP_MANAGER state (keyed by zone).
State MUST NOT bleed between zones.

#### C4.3 — Zone isolation tests

```python
class TestZoneIsolation:
    """Zone state isolation via composite key."""

    def test_zone1_state_independent_from_zone2(self): ...
    def test_zone2_time_offset_is_3_hours(self): ...
    def test_zone3_time_offset_is_minus_3_hours(self): ...
    def test_composite_key_format_correct(self): ...
    def test_prezone_different_per_zone(self): ...
    def test_17_00_reset_per_zone_not_global(self): ...
```

**Checklist:**
- [ ] C4.1: Zone isolation mechanism understood and documented
- [ ] C4.2: zone2 and zone3 activated with correct time offsets
- [ ] C4.3: 6 zone isolation tests — TDD, all GREEN
- [ ] 3-zone run verified: 3× decision count vs 1-zone baseline
- [ ] No state bleed between zones confirmed

---

### PHASE C5 — Regression Test Suite & Behavioral Verification

**Goal:** Build a comprehensive regression test suite that verifies System C behavior against
`run_aq_system_full.py` golden outputs. This is the "parity harness" for System C — equivalent
to what `diff_engine.py` is for System A.

**Duration estimate:** 1 session

#### C5.1 — Golden output capture

Run `run_aq_system_full.py` for a fixed 3-day range and capture the golden results:

```bash
python run_aq_system_full.py --startdate 2025-05-01 --enddate 2025-05-03
cp results/minute_logs.json tests/fixtures/golden_2025_05_01_3days.json
cp results/final_results.csv tests/fixtures/golden_2025_05_01_3days.csv
```

These become the golden reference. Any future change that deviates from these outputs
(outside of intentional improvements) is a regression.

#### C5.2 — Behavioral regression harness

Create `aq_flink_system/tests/regression/test_behavioral_regression.py`:

```python
class TestBehavioralRegression:
    """Compare live run against golden output snapshot."""

    GOLDEN_FIXTURE = "tests/fixtures/golden_2025_05_01_3days.json"

    def test_total_decisions_unchanged(self):
        """Total decision count must match golden."""
        ...

    def test_winner_distribution_unchanged(self):
        """EURUSD and USDCAD winner source distributions must match."""
        ...

    def test_tsp_update_count_unchanged(self):
        """TSP_MANAGER update count must match golden."""
        ...

    def test_egva_holder_sequences_match(self):
        """eGVA holder transitions must match golden sequence."""
        ...

    def test_domain_distribution_unchanged(self):
        """DomainName distribution across all decisions must match."""
        ...
```

#### C5.3 — Business rule snapshot tests

For 10 specific minutes from the golden output where interesting events happen (17:00 reset,
eGVA win during PreZone, Z3 skip, competition resolution), create snapshot tests:

```python
class TestSnapshotMinutes:
    """Per-minute snapshot tests for key business events."""

    def test_17_00_reset_minute_2025_05_01(self): ...
    def test_prezone_egva_win_2025_05_01_20_15(self): ...
    def test_z3_skip_example(self): ...
    def test_competition_resolution_example(self): ...
    # ... 6 more specific minute snapshots
```

**Checklist:**
- [ ] C5.1: Golden fixtures captured and committed
- [ ] C5.2: 5 behavioral regression tests — all GREEN
- [ ] C5.3: 10 snapshot minute tests — all GREEN
- [ ] Total test count: ≥ 60 new tests in this phase
- [ ] Full test suite: `pytest aq_flink_system/tests/ -v` shows all GREEN

---

### PHASE C6 — Production Hardening

**Goal:** Prepare System C for production use — Flink integration, PostgreSQL output,
structured logging, Docker, CI/CD hooks.

**Duration estimate:** 2 sessions

#### C6.1 — PostgreSQL output

Wire the `aq_system/data_adapters/sst_writer.py` to write to the `set_story_summary` table.
Verify schema matches `run_aq_system_full.py`'s CSV output schema.

```python
class TestDatabaseOutput:
    def test_sst_writer_inserts_correct_schema(self): ...
    def test_sst_writer_handles_duplicate_timestamps(self): ...
    def test_sst_writer_rollback_on_error(self): ...
```

#### C6.2 — Replace print() with structured logging

`run_aq_system_full.py` uses `print()` and basic logging throughout. Replace with:
- `logging.getLogger(__name__)` in all `aq_system/` modules
- Structured log fields: `{timestamp, currency, zone_id, event_type, btsp_type, domain}`
- Separate log handlers: `processing.log`, `tsp_manager.log`, `egva_manager.log`

#### C6.3 — Local Flink mode

Verify `aq_system/main.py --mode local-test` runs without Kafka/cluster dependencies:
```bash
python -m aq_system.main --mode local-test --zone-id zone1 --task main --limit 50
```

Fix any startup errors in local-test mode. Add smoke test:
```python
def test_local_test_mode_starts_without_error(): ...
def test_local_test_mode_processes_50_events(): ...
```

#### C6.4 — Performance baseline

Run a 1-month test and measure:
```bash
time python run_aq_system_full.py --startdate 2025-05-01 --enddate 2025-05-31
```

Record:
- Total minutes: expected ~44,640 (31 days × 1440 min/day)
- Processing time
- Memory peak
- Events/second throughput

Target: 5,000+ events/second per CLAUDE.md performance spec.

**Checklist:**
- [ ] C6.1: `sst_writer.py` wired and 3 DB tests passing
- [ ] C6.2: All `print()` in `aq_system/` replaced with structured logging
- [ ] C6.3: `--mode local-test` runs cleanly, 2 smoke tests passing
- [ ] C6.4: 1-month run completes; performance baseline documented
- [ ] Phase report created

---

## ARCHITECTURE REQUIREMENTS (Gold Standard)

### Code Quality

1. **Type annotations on all functions** — every arg and return type
2. **Docstrings on all public methods** — include reference to `run_aq_system_full.py`
   line number where the equivalent logic lives (the primary spec)
3. **Max 400 lines per file** — `rt_aqh_checker.py` (2,261 lines) is a known violation;
   do not create new violations
4. **No print() statements** — `logging.getLogger(__name__)` only
5. **Pydantic models** — use existing `core/models/` for all data structures
6. **Composite key isolation** — ALL state must be keyed by `{currency}_{task}_{zone}`

### TDD Requirements (MANDATORY)

For every new function or bug fix:
```
1. Write test class with expected behavior (RED — must fail first)
2. Run test: confirm it fails
3. Implement minimal code to pass (GREEN)
4. Run test: confirm it passes
5. Refactor for clarity (IMPROVE)
```

**No implementation before test. No exception.**

### Behavioral Equivalence

- `run_aq_system_full.py` is the **primary spec** for business logic behavior.
  When `aq_system/business_logic/` diverges from it, the runner wins.
- If `run_aq_system_full.py` has a bug, document it in LESSONS-LEARNED.md
  but do NOT replicate it silently. Mark it as DIVERGENCE.
- All invariants from CLAUDE.md rule #6 (composite key) are non-negotiable.

### State Management

- TSP_MANAGER state: ONE dict per zone (not per currency, not global across zones)
- EGVA_MANAGER state: Per-currency per zone
- AQH state: Per-currency per zone, keyed by composite key
- Never share state between zones — composite key isolation is the ONLY safe pattern
- All state must be serializable to JSON (required for Flink RocksDB checkpointing)

---

## FILE STRUCTURE TARGET

After all phases complete, `aq_flink_system/` should have:

```
aq_flink_system/
├── run_aq_system_full.py            [EXISTING — primary runner, do not refactor]
├── aq_system/
│   ├── business_logic/
│   │   ├── overlaps/
│   │   │   ├── btsp/               [EXISTING — verify all 9 types implemented]
│   │   │   ├── atsp/               [EXISTING — verify all 10 types implemented]
│   │   │   └── rt_validation/      [EXISTING — all 14 checkers verified + tested]
│   │   ├── priority/
│   │   │   ├── tsp_manager.py      [EXISTING — competition logic added in C3]
│   │   │   └── currency_selector.py [UPDATED in C3 with competition resolution]
│   │   ├── interrupts/             [EXISTING — verify wired correctly]
│   │   └── state_management/       [EXISTING — verify per-zone isolation]
│   ├── data_adapters/
│   │   ├── db_reader.py            [EXISTING]
│   │   └── sst_writer.py           [UPDATED in C6 — wired to PostgreSQL]
│   └── [all other directories unchanged]
├── tests/
│   ├── regression/
│   │   ├── test_tsp_invariants.py          [NEW — C1, 16 tests]
│   │   ├── test_behavioral_regression.py   [NEW — C5, 5 tests]
│   │   └── test_snapshot_minutes.py        [NEW — C5, 10 tests]
│   ├── unit/
│   │   ├── business_logic/
│   │   │   ├── test_rt_aqh_validators.py   [NEW — C2, 50+ tests]
│   │   │   ├── test_rt_other_checkers.py   [NEW — C2, 33+ tests]
│   │   │   ├── test_currency_competition.py [NEW — C3, 9 tests]
│   │   │   └── test_zone_isolation.py      [NEW — C4, 6 tests]
│   │   └── [existing tests]
│   └── fixtures/
│       ├── golden_2025_05_01_3days.json    [NEW — C5]
│       └── golden_2025_05_01_3days.csv     [NEW — C5]
└── docs/
    ├── C0-AUDIT-REPORT.md                  [NEW — C0]
    ├── C1-BASELINE-METRICS.md              [NEW — C1]
    └── ECC/
        ├── PROGRESS.md                     [NEW/UPDATED every session]
        ├── LESSONS-LEARNED.md              [NEW/UPDATED every session]
        └── TROUBLESHOOTING.md              [NEW/UPDATED every session]
```

---

## ACCEPTANCE CRITERIA (System C Definition of Done)

### Phase Gates (must pass before advancing)

| Gate | Criterion | Test |
|------|-----------|------|
| C0 → C1 | Audit complete, all files status-tagged | C0-AUDIT-REPORT.md exists |
| C1 → C2 | Full run clean, 16 invariant tests GREEN | `test_tsp_invariants.py` all pass |
| C2 → C3 | 83+ RT validation tests GREEN | `test_rt_aqh_validators.py` + `test_rt_other_checkers.py` |
| C3 → C4 | Competition logic 9 tests GREEN, no regression | `test_currency_competition.py` |
| C4 → C5 | 3-zone run working, 6 isolation tests GREEN | `test_zone_isolation.py` |
| C5 → C6 | Golden fixtures captured, 15 regression tests GREEN | All regression tests |
| C6 → DONE | DB wired, local-test clean, performance baseline | Smoke tests + perf doc |

### Final Acceptance Criteria (Gold Standard)

- [ ] `run_aq_system_full.py` runs 31-day range without unhandled exceptions
- [ ] All 5 TSP_MANAGER invariants verified via regression tests
- [ ] All 10 AQH type validators (B1-B3, C1-C3, D1-D3, E1-E3) have unit tests
- [ ] Currency pair competition implemented and tested
- [ ] 3-zone isolation verified (zone1/zone2/zone3 independent state)
- [ ] Golden regression fixtures captured and tests passing
- [ ] PostgreSQL output wired and tested
- [ ] `--mode local-test` runs cleanly
- [ ] 100+ total new tests added for System C
- [ ] No print() statements in `aq_system/` (all structured logging)
- [ ] All functions have type annotations
- [ ] `docs/ECC/PROGRESS.md` updated every session
- [ ] Phase report at `docs/deployment/phase-reports/PHASE-C{N}-SESSION-{M}-REPORT.md`
     for every completed phase

---

## SESSION END PROTOCOL (MANDATORY — do not skip)

At end of every session working on System C:

1. **Run the full test suite:**
   ```bash
   python -m pytest aq_flink_system/tests/ -v 2>&1 | tail -10
   ```
   Record pass/fail count.

2. **Run smoke test on static data:**
   ```bash
   cd aq_flink_system
   python run_aq_system_full.py --startdate 2025-05-01 --enddate 2025-05-01 --limit 200
   echo "Exit code: $?"
   ```
   Must exit 0.

3. **Update `aq_flink_system/docs/ECC/PROGRESS.md`** — append session entry:
   - Phase C sub-phase completed
   - Tests added (before → after)
   - Key discoveries
   - Next steps

4. **Update `aq_flink_system/docs/ECC/LESSONS-LEARNED.md`** — append non-obvious findings

5. **Update `aq_flink_system/docs/ECC/TROUBLESHOOTING.md`** — append any errors + exact fixes

6. **Update root `docs/ECC/PROGRESS.md`** — append System C session entry

7. **Create phase report** at `docs/deployment/phase-reports/PHASE-C{N}-SESSION-{M}-REPORT.md`
   when a phase is complete. Use `docs/deployment/phase-reports/TEMPLATE.md`.
   Must include: executive summary, files changed, logic before/after, test report, bugs table,
   discoveries, deferred items, next phase preview.

8. **NEVER commit** — stage only. User commits.

---

## CRITICAL WARNINGS

### DO NOT

- Do NOT modify `main_crypto/` files — read-only source of truth
- Do NOT modify `refactor_aqsingle/` or `refactor_crypto/` — System A/B complete
- Do NOT share TSP_MANAGER state between zones — composite key isolation is mandatory
- Do NOT use `print()` — use `logging.getLogger(__name__)`
- Do NOT skip TDD — write tests first, always
- Do NOT implement currency competition by modifying the overwrite — use `currency_selector.py`
- Do NOT advance a phase without the phase gate test passing

### MUST DO

- MUST read `run_aq_system_full.py`'s processing loop as the canonical spec for business logic
- MUST cite `run_aq_system_full.py` line numbers in docstrings (equivalent to aqsingle.py
  line references in System B)
- MUST use composite key `{currency}_{task}_{zone}` for ALL state isolation
- MUST verify no Z0/Z3 holders after every change to TSP update logic
- MUST verify 17:00 reset after every change to PreZone logic
- MUST run the full test suite before declaring a phase complete

### KNOWN NON-OBVIOUS FACTS

- **TSP_MANAGER is GLOBAL, not per-currency** — a single dict `{}` or `current_state`, NOT
  `defaultdict`. USDCAD holder can be active while processing EURUSD minute. This is correct.
- **Z0 and Z3 are ALWAYS skipped** — not only during PreZone. Even in PostZone, a Z0/Z3
  winner cannot hold TSP.
- **eGVA detection is an OR of 3 conditions** — `vGVAFlag == True` (not just truthy) OR
  `DomainName == 'eGVA'` (exact string) OR `cCycle == 'Z6'` (exact string).
- **GhostFlg dict truthiness bug** — any dict is truthy even with `status=None`. Always
  check `GhostFlg.get('status')` not `bool(GhostFlg)`. This was a known Bug 1 in Session 3.
- **Domain whitelist is restrictive** — only 6 domains: `eGVA, FHR, FHR-EZreg, SvAFrAZone,
  VASP-2, Xpip-VA0SP`. FSP, EZreg, cMCELanding, and others are SKIPPED.
- **AQH validator or\* vs or^**: or*N = numbered OR branch (all alternative paths, enumerated);
  or^N = OR-escape branch (passes even if prior branches failed). In C2/C3, all branches are
  or\* (alternative paths). In B-type/D-type validators, they are or^ (escape branches).
- **C3 X-exception for CC3**: or\*1 is exempt from the no-#2-postMCE condition. The or\*1
  branch is evaluated BEFORE the CC3 gate in `_validate_c3`. After or\*1 fails, CC3 is applied
  as a hard gate before or\*2–or\*6.
- **static_data/ has a venv** — when running `find` or `grep` across the repo, always
  exclude `static_data/venv/` to avoid scanning hundreds of library files.
- **run_aq_system_full.py is the running spec** — `aq_system/business_logic/` contains the
  modular architecture but may be incomplete or inconsistent. When they conflict,
  `run_aq_system_full.py` behavior is authoritative until explicitly superseded.

---

## KNOWN GAPS (CARRY-FORWARD FROM PRIOR SESSIONS)

| Gap | File/Location | Impact | Phase to fix |
|-----|--------------|--------|--------------|
| Currency competition | `run_aq_system_full.py:2016–2022` | Both-eligible overwrites | C3 |
| Zone2/zone3 inactive | `coordination/zone_manager.py` | Only zone1 processing | C4 |
| Missing competition unit tests | `tests/unit/` | Regression risk | C2/C3 |
| AQH validators untested | `rt_validation/rt_aqh_checker.py` | Validator bugs undetected | C2 |
| No regression harness | `tests/regression/` | No safety net for changes | C5 |
| print() throughout runner | `run_aq_system_full.py` | Not production-grade | C6 |
| sst_writer not wired | `data_adapters/sst_writer.py` | No DB output | C6 |

---

*Prompt version: 1.0 — Created 2026-05-14*
*Status: Ready to execute — System A (247/247), System B (488/488) COMPLETE*
*Next session: Start with Phase C0 — Deep Audit*
