# Phase B26.13 — B26.4 / B26.5 Investigation (Trace vs Harness Divergence Discovered)
> **Date:** 2026-05-21
> **Session:** 76
> **Phase Status:** INVESTIGATION — Standalone trace + verbose harness output diverge for the same engine state. Root cause requires further bisection.
> **Author:** Claude Code + nurdinhijra

---

## 1. Executive Summary

Session 76 attempted to resolve B26.4 (pbtc Z3↔Z1 confusion, 19 rows) and B26.5 (peth Z3
over-fire, 30 rows) per Session 75's recommendation. The investigation revealed:

- **pbtc row 33 (engine=Z1 vs ref=Z3 in compare_output.py)**: A standalone trace replicating
  the harness flow shows **engine actually transitions to Z3 correctly** at row 33 — matching
  reference. The Z1→Z3 transition via Zone12Check's cMCEHit landing IS firing properly.
  Yet `compare_output.py --verbose` reports engine=Z1 at row 33. The divergence between the
  standalone trace and the harness needs further bisection.

- **peth row 81 (engine=Z0 vs ref=Z1)**: Standalone trace reveals our engine already has
  `cCycle=Z1` by row 80 (a cascading divergence — ref had cCycle=Z0 then transitioned to Z1
  at row 81; our engine transitioned EARLIER and stayed Z1). This is a multi-row cascade,
  not a single-row miss.

Neither is a clean single-fix issue. Both require further investigation.

| Metric | Result |
|--------|--------|
| Layer 1 tests | 700 passed (unchanged) ✅ |
| Layer 2 integrity | 47/47 ✅ |
| Layer 3 aeth | 100% ✅ |
| New tests added | 0 (investigation only) |
| Files changed | 0 (documentation only) |

---

## 2. Detailed Investigation

### 2.1 pbtc row 33 — Zone12Check cMCEHit landing trace

Standalone trace at pbtc rows 32-34:

```
row 32 ts=2025-05-02 09:04:00 action='Nothing' mr='3'
  PRE:  cCycle=Z1 Dom=SvAFrAZone Xpip=2.2 cMR-id=0
  POST: ENG cCycle=Z1 Dom=SvAFrAZone | REF cCycle=Z1 Dom=SvAFrAZone   ✓ MATCH

row 33-34 ts=2025-05-02 09:24:00 action='HITivSTPv,TPRMS' mr='MCEND'
  PRE:  cCycle=Z1 Dom=SvAFrAZone Xpip=2.2 cMR-id=0
  tpaction cMP=4 lMP=2 → c_mr=6; active_mrmc='cMCEHit'
  POST row 33: ENG cCycle=Z3 Dom=cMCELanding | REF cCycle=Z3 Dom=cMCELanding   ✓ MATCH
  POST row 34: ENG cCycle=Z3 Dom=cMCELanding | REF cCycle=Z3 Dom=cMCELanding   ✓ MATCH
```

Standalone trace shows engine transitions Z1→Z3 correctly at row 33-34 (active_mrmc='cMCEHit'
triggers Zone12Check's cMCEHit landing at `zone12_processor.py:345`).

**But `compare_output.py --verbose pbtc --limit 35`** reports:
```
[pbtc] row 33 (2025-05-02 09:24:00): 8 diff(s)
    cCycle  engine=Z1  ref=Z3
```

The harness reports `engine=Z1`. Either:
1. My standalone trace omits some state-management that the harness has, OR
2. The harness has a regression that doesn't show in standalone replay

**The trace and harness should be equivalent — they SHOULD produce the same engine state.**
This divergence is itself a finding that needs root-cause investigation.

### 2.2 peth row 81 — Z0→Z1 cascading divergence

Standalone trace at peth rows 80-82:

```
row 80 ts=2025-05-04 03:20:00 action='' mr='1'
  PRE:  cCycle=Z1 Dom=VA1SP-Blue Xpip=None cMR-id=0
  POST: ENG cCycle=Z1 Dom=VA1SP-Blue | REF cCycle=Z0 Dom=Xpip/MCE-SP

row 82 ts=2025-05-04 03:44:00 action='to F03' mr='1'
  PRE:  cCycle=Z1 Dom=VA1SP-Blue Xpip=None cMR-id=0
  POST: ENG cCycle=Z1 Dom=VA1SP-Blue | REF cCycle=Z1 Dom=FSP
```

**Engine already has cCycle=Z1 at row 80, but reference still has cCycle=Z0 there.** The
divergence happened EARLIER (sometime before row 80). Reference then transitions Z0→Z1 at
row 81; our engine was already in Z1 and stays.

This is a **cascading-divergence** issue — the row 81 diff is a SYMPTOM, not a root cause.
The actual bug fires at some row < 80 where our engine transitioned to Z1 prematurely.

To resolve B26.5 properly, we'd need to bisect the first row where engine and reference
diverge on cCycle in peth, then trace the transition logic at that earlier row.

---

## 3. What Remains Unknown

Both B26.4 and B26.5 require further investigation:

| Issue | Required next step |
|-------|--------------------|
| **B26.4 (pbtc row 33)** | Bisect why standalone trace produces Z3 but harness produces Z1 at the same engine state. Likely some state-management difference (ctx dict, pending closes, prev_snapshot tracking). |
| **B26.5 (peth row 81)** | Bisect the FIRST peth row where engine and reference diverge on cCycle — likely well before row 80. Then read the transition logic that fired in engine but not reference (or vice versa). |

Both are **deterministic investigations** (no intermediate-state mystery), but the bisection
itself is non-trivial.

---

## 4. Files Changed

| File | Change |
|------|--------|
| `docs/deployment/phase-reports/PHASE-B26-SESSION-76-REPORT.md` | NEW — this document |
| `docs/ECC/PROGRESS.md` | Session 76 entry |
| `docs/ECC/LESSONS-LEARNED.md` | L-149 — standalone-trace vs harness-output divergence is itself a finding |

No code changes. No test changes.

---

## 5. Discoveries → LESSONS-LEARNED

### L-149: When a standalone trace and harness disagree on the same engine state, the disagreement itself is the bug

Session 76's investigation of pbtc row 33 hit a surprising result: a standalone replay of the
harness flow produces engine cCycle=Z3 at row 33 (matching reference), but the actual
`compare_output.py --verbose` reports engine cCycle=Z1.

This means **the harness has a hidden state-management step that's affecting engine output**
in a way not visible from the standalone trace.

**Practical rule:** When debugging a parity gap by writing a standalone trace:

1. **Verify the standalone trace EXACTLY mirrors the harness flow** before drawing conclusions.
   Replicate every step: `_intercept_ref_row`, pending-close flushes (Step 3a/3b/3c per
   `compare_output.py:608+`), ctx state tracking (`prev_snapshot`, `pending_mcend_close`,
   `pending_rms_close`, `pending_exittype_closes`).

2. If standalone trace shows DIFFERENT output than the harness for the same row, the
   difference itself is a finding. Either:
   - The trace is missing a state-management step → identify and add it
   - The harness has a regression that doesn't show in clean replay → check recent
     `compare_output.py` changes

3. **Don't propose a fix based only on the standalone trace** if it disagrees with the
   harness. The harness IS the source of truth for parity scoring (per
   `DEPLOYMENT-CHECKLIST.md` Section 5.1).

This is the inverse of L-145 (when a chained Edit corrupts state). Here a clean trace
produces "correct" output while the harness produces "wrong" — and the harness is what we
care about.

---

## 6. Recommendation for Next Session

**Session 77 target:** Bisect the pbtc row 33 trace-vs-harness divergence.

Concrete steps:

1. Add a `--row-trace` flag to `compare_output.py` that prints engine state PRE and POST each
   candle group, plus `ctx` dict contents.

2. Run `python main_aqsingle/tests/compare_output.py pbtc --limit 35 --row-trace` and compare
   line-by-line against my Session 76 standalone trace output.

3. Identify the FIRST state-management difference. Common culprits:
   - `ctx["prev_snapshot"]` not being checked in my trace
   - `pending_exittype_closes` flush after the engine call (my trace omits this)
   - Auto-warm-start not applied identically

4. Once identified, document the harness-vs-trace gap as either:
   - A harness bug to fix
   - A trace technique correction (update L-149 with the specific difference)

5. With the trace bug fixed (or harness behavior understood), re-trace pbtc rows 33-34 to
   identify the actual Z1→Z3 transition gap.

Alternative: pivot to a different B26 sub-issue if pbtc investigation is too costly.
