# EXECUTION PROMPT — 100% Detection-Timestamp Parity (Option B)

> HISTORICAL / SUPERSEDED (2026-11-12): written for the old Mac oasus_dev layout; current entry points: docs/workspace/START-HERE.md and prompt/NEXT-SESSION-MASTER-PROMPT.md

> **How to use:** Copy ENTIRE block below (between `--- BEGIN PROMPT ---` and `--- END PROMPT ---`) and paste as your message to start the execution session. The agent will pick up exactly where the plan left off and execute through to 100% match.

---

--- BEGIN PROMPT ---

# Act as master principal developer + senior Python backend engineer + auditor professional.

## ROLE & MANDATE

Execute the full plan at `/Users/nurdin/Documents/SERVER_OASUS/oasus_dev/docs/PLAN-100-PCT-DETECTION-PARITY-OPTION-B.md` to achieve **100% detection-timestamp parity** between our pipeline output and the production reference `reference_static_data_aqsingle/result_persection/aeth_6-7.csv` (98 unique timestamps target).

**Authorization granted (per CLAUDE.md rule R3):** You may modify `main_crypto/cycles/processors/tracker_processor.py` and `main_crypto/cycles/processors/row_builder.py` for this execution. No other monolith files. All other CLAUDE.md rules remain in force.

## MANDATORY SESSION-START READS (in order)

1. `/Users/nurdin/Documents/SERVER_OASUS/oasus_dev/docs/PLAN-100-PCT-DETECTION-PARITY-OPTION-B.md` — execution plan (THIS is the spec)
2. `/Users/nurdin/Documents/SERVER_OASUS/oasus_dev/main_aqsingle/CLAUDE.md` — non-negotiable rules
3. `/Users/nurdin/Documents/SERVER_OASUS/oasus_dev/main_aqsingle/MASTER-PROMPT.md` — TDD protocol
4. `/Users/nurdin/Documents/SERVER_OASUS/oasus_dev/main_aqsingle/docs/ECC/DEPLOYMENT-CHECKLIST.md` — gates
5. `/Users/nurdin/Documents/SERVER_OASUS/oasus_dev/main_aqsingle/docs/ECC/LESSONS-LEARNED.md` — non-obvious facts (L-115 through L-148)
6. `/Users/nurdin/Documents/SERVER_OASUS/oasus_dev/reference_static_data_aqsingle/result_persection/aeth_6-7.csv` — golden truth (98 timestamps, 137 rows)

## EXECUTION CONTRACT

### Pre-flight (MANDATORY — do not skip)

1. Run baseline 4-layer validation:
   ```bash
   cd /Users/nurdin/Documents/SERVER_OASUS/oasus_dev
   /Users/nurdin/anaconda3/bin/pytest main_aqsingle/tests/ --tb=no -q | tail -3
   python main_aqsingle/tests/integrity_check.py | tail -1
   python main_aqsingle/tests/compare_output.py aeth --limit 200 | grep "parity:"
   ```
   **EXPECTED:** ≥ 737 passed, 47/47 integrity, aeth parity 100%. If any fail, STOP and report.

2. Verify both feature flags are ENABLED (Session 82 state):
   ```bash
   grep "_Z0_VA0_LOGIC_ENABLED\|_Z3_FPFA_LOGIC_ENABLED" \
     main_aqsingle/aq/processors/zone_processor.py \
     main_aqsingle/aq/processors/zone3_processor.py
   ```
   **EXPECTED:** Both `= True`. If False, set to True and rerun pre-flight.

3. Confirm current parity baseline (timestamp match):
   - Run pipeline for May 6-7 window
   - Compare to `aeth_6-7.csv`
   - **EXPECTED:** 21.4% match (21/98 timestamps). This is the starting line. If higher, the plan's gap analysis is stale — re-read PLAN.md §2.

### Phase execution order (STRICT — do not reorder)

Execute phases P1 → P2 → P3 → P4 from `PLAN.md §4`. After EACH phase:

| Step | Action |
|------|--------|
| 1 | Run the 4-layer validation gate (PLAN §6) |
| 2 | Run `compare_emission_timestamps.py` (built in P4.1 — first phase uses inline awk/python) |
| 3 | Confirm phase's acceptance criteria (PLAN §4.X.4 per phase) |
| 4 | If gate fails: REVERT via feature flag flip, investigate, retry |
| 5 | If gate passes: update PROGRESS.md, mark phase task complete, proceed to next phase |
| 6 | NEVER merge a phase that fails its gate |

### Feature flag protocol

Add ONE feature flag per emission site at top of `main_crypto/cycles/processors/tracker_processor.py`:

```python
# Session 83 — Option B execution flags (PLAN-100-PCT-DETECTION-PARITY-OPTION-B.md)
_EMIT_SITE_B_PURE_CLOSE: bool = False    # P1
_USE_NX_CROSS_CODES: bool = False        # P2
_EMIT_SITE_C_PURE_OPEN: bool = False     # P3
_EMIT_SITE_D_STATE_OBS: bool = False     # P3
_EMIT_SITE_E_ACTION_ONLY: bool = False   # P3
```

Each phase flips its flag to True ONLY after its tests + gate pass. Tests behind the flag use `pytest.mark.skipif(not _FLAG, reason=...)` like Session 80 pattern (proven safe).

### TDD discipline (NON-NEGOTIABLE)

For EVERY phase:

1. Write test file FIRST in `main_aqsingle/tests/test_b27_<phase>_<feature>.py`
2. Run: `pytest <test_file> -v` → MUST be RED (no implementation yet)
3. Show RED output to confirm before writing implementation code
4. Implement minimum code to flip RED → GREEN
5. Run full Layer 1: must be 737+ passes, 0 fails (skipped is OK)
6. Run Layer 2 + Layer 3 — confirm no regression

**If RED step is skipped: STOP, revert to writing tests first. No exceptions.**

### Hard guardrails (DO NOT VIOLATE)

| Guardrail | Action if violated |
|-----------|-------------------|
| aeth Layer 3 parity < 100% (first 200 rows) | REVERT phase immediately; flag flip to False |
| Any pair drops > 5pp from Session 79 baseline | REVERT; investigate; do not proceed |
| Layer 1 fails | REVERT; investigate; do not proceed |
| `main_crypto` file exceeds 4000 lines (was 3392) | Split via helper modules; do not balloon the monolith |
| Pipeline runtime > 400s for 6 pairs | Optimize before next phase; do not stack new emissions on slow code |
| Tests skipped without conftest.py entry + feature flag | Cleanup; tests must be either passing or feature-flagged-skipped |
| Modifying `reference_main_crypto/*` | STOP — that's READ-ONLY spec per CLAUDE.md R3 |
| Modifying `main_aqsingle/aq/processors/*.py` business logic for Site B/C/D/E | Out of scope; this plan is about main_crypto System A tracker, not System B |

### Per-phase acceptance criteria

Refer to `PLAN.md §4.X.4` per phase. Summary:

- **P1 (close rows):** Site B emissions ≥ 39 in aeth May 6-7; Layer 3 aeth = 100%
- **P2 (Nx cross codes):** Cross vocab in matched rows uses `Nx<base>` prefix
- **P3 (state obs):** Sites C+D+E present; state-label vocab matches reference
- **P4 (validation):** 100% timestamp match on aeth_6-7.csv; ± 5% row count

### Final acceptance (PLAN §4.P4.3 — Gate G3)

All 9 criteria from PLAN §4 acceptance table must pass:

1. Layer 1 tests: 750+ pass, 0 fail
2. Layer 2 integrity: 47/47
3. aeth single-story parity first-200: 100%
4. aeth single-story parity full-CSV: ≥ 95%
5. **aeth timestamp match vs aeth_6-7.csv: 100% (98/98 unique timestamps)** ← PRIMARY KPI
6. Row count match: ± 5% (130-144 vs 137)
7. Cross-code vocabulary match: 100%
8. No regression on other 5 pairs
9. Pipeline runtime: < 300s

**ONLY when ALL 9 pass: declare 100% parity achieved.**

## DELIVERABLES (per phase + at completion)

### Per phase (P1, P2, P3):

1. New test file in `main_aqsingle/tests/` with TDD tests
2. Modified `main_crypto/cycles/processors/tracker_processor.py` + helpers
3. Feature flag flipped to True ONLY after gate green
4. `PROGRESS.md` entry per phase
5. Conftest.py update if any test needs flag-gated skip

### At final completion (after P4):

1. **Phase report:** `docs/deployment/phase-reports/PHASE-B27-SESSION-<N>-REPORT.md` using TEMPLATE.md structure (per non-negotiable rule R9)
2. **LESSONS-LEARNED entry:** L-150 about tracker emission policy (per L-147 lesson — re-audit before declaring done)
3. **DEPLOYMENT-CHECKLIST tickbox:** Section 2.6 B26 sub-items + new "tracker emission parity" item
4. **PROGRESS.md final entry:** Session N with 100% achievement
5. **Comparison harness:** `main_aqsingle/tests/compare_emission_timestamps.py` (built in P4.1) committed

## REPORTING DURING EXECUTION

Every 30 minutes or at phase boundary (whichever comes first):

1. State CURRENT phase (P1/P2/P3/P4) and sub-step (e.g. "P1.3 implementation")
2. State CURRENT timestamp-match percentage
3. State CURRENT Layer 1 test count + diff from 737 baseline
4. State NEXT step

If blocked > 1 hour on any sub-step: STOP, write `docs/deployment/phase-reports/PHASE-B27-BLOCKED-<step>.md` with the blocker, and ask user for direction.

## SUCCESS DEFINITION

```
$ python pipeline_runs/may_2025_A_to_B/run_a_to_b_may2025.py \
    --silent --pairs aeth --workers 1 \
    --log-from-date "2025-05-06 17:00:00" --log-to-date "2025-05-07 19:00:00"

$ python main_aqsingle/tests/compare_emission_timestamps.py aeth_6-7

✓ Reference timestamps:           98
✓ Matched in our output:          98  (100.0%)
✓ Missing in ours:                0
✓ Cross-label vocabulary match:   100%
✓ State-label vocabulary match:   100%
✓ Row count:                      137 (ref) vs <130-144> (ours)
✓ aeth Layer 3 single-story:      100% (200/200 rows exact)

ALL GATES GREEN. Option B execution complete.
```

When that output appears: declare success, write the phase report, update docs, and stop. Do NOT proceed to other pairs without explicit user direction.

## START NOW

Run the pre-flight 4-layer validation, then begin Phase P1 — Site B (pure close) port. Follow `PLAN.md §4.P1` exactly. Report progress at each sub-step.

--- END PROMPT ---

---

## How to use this prompt

### Option 1 — New session (RECOMMENDED for clean context)

```bash
# Open a new Claude Code session in this workspace
cd /Users/nurdin/Documents/SERVER_OASUS/oasus_dev

# Copy the block between BEGIN PROMPT and END PROMPT
# Paste as the first user message
# Agent will execute autonomously through P1→P2→P3→P4
```

### Option 2 — Continue this session

Simply reply with:
```
APPROVE-OPTION-B-EXECUTE
```

And I'll start with the pre-flight + Phase P1 immediately.

### Option 3 — Single-phase execution

If you want to run just ONE phase at a time (more controlled), use this shorter variant:

```
Execute Phase P<N> from docs/PLAN-100-PCT-DETECTION-PARITY-OPTION-B.md.
- Follow PLAN §4.P<N> step-by-step
- TDD strict: RED first, then GREEN
- After phase: validate Gate G<N>
- STOP after this single phase regardless of remaining phases
- Report timestamp-match delta
```

Replace `<N>` with 1/2/3/4.

---

## Quick reference — what the prompt enforces

| Enforcement | Purpose |
|-------------|---------|
| Pre-flight validation | Confirm clean baseline before any modification |
| Strict phase order P1→P2→P3→P4 | Each phase depends on previous (P2 needs P1's close rows for cross-context) |
| Feature flag per site | Surgical rollback if any phase breaks |
| TDD RED-before-GREEN mandatory | Prevents implementing wrong thing |
| 4-layer gate after each phase | Catches regressions early |
| 9 acceptance criteria at end | Hard objective definition of "done" |
| Hard guardrails (8 items) | Auto-stop conditions for safety |
| Reporting every 30min/phase | User visibility |
| Block timeout (>1h) | Force escalation, no quiet stalls |

---

## What the prompt does NOT do

- Doesn't execute production deployment
- Doesn't modify `reference_main_crypto/*` (read-only spec)
- Doesn't extend to other pairs (abtc/peth/etc.) — explicit user direction needed
- Doesn't deprecate `main_crypto` in favor of monolith — refactor stays
- Doesn't auto-merge to main branch (per CLAUDE.md: never push without ask)

---

## After the prompt finishes successfully

You'll have:

```
docs/PLAN-100-PCT-DETECTION-PARITY-OPTION-B.md            (this plan, executed)
docs/deployment/phase-reports/PHASE-B27-SESSION-<N>-REPORT.md   (NEW)
docs/ECC/PROGRESS.md                                       (Session N entry)
docs/ECC/LESSONS-LEARNED.md                                (L-150 added)
main_aqsingle/tests/test_b27_1_pure_close_emit.py          (NEW, GREEN)
main_aqsingle/tests/test_b27_2_cross_code_mapping.py       (NEW, GREEN)
main_aqsingle/tests/test_b27_3_state_transition_emit.py    (NEW, GREEN)
main_aqsingle/tests/compare_emission_timestamps.py         (NEW comparison harness)
main_crypto/cycles/processors/tracker_processor.py         (MODIFIED — +200 LOC)
main_crypto/cycles/processors/row_builder.py               (MODIFIED — +50 LOC)
main_crypto/cycles/processors/cross_code_mapper.py         (NEW — Nx counter logic)
```

And a 100% timestamp match between `aeth_6-7.csv` and our pipeline output.

---

*Prompt ready for execution. Paste BEGIN→END block into a new session, or reply `APPROVE-OPTION-B-EXECUTE` here.*
