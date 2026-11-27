# Phase B26.2 — SVAcnt Drift Investigation (CONVERGES ON B26.1 INTERMEDIATE-STATE MYSTERY)
> **Date:** 2026-05-21
> **Session:** 69
> **Phase Status:** INVESTIGATION — same intermediate-state class as B26.1; pivoting to deterministic refactor work
> **Author:** Claude Code + nurdinhijra

---

## 1. Executive Summary

Session 69 traced the SVAcnt drift in fxeth (engine SVAcnt=2 vs ref=1 at row 41 onwards). Root
cause located precisely at **fxeth row 41 (mr='MR1END', cCycle=Z3, DomainName=SvAFpZone)**:

- **Reference output:** every Fpfa field UNCHANGED from row 40 (SVAcnt=1, Dom=SvAFpZone, GTAtype="GTA MR0-SVA1")
- **Our engine output:** Zone3Check Branch 2 (MRE2nMR / SvAFpZone) fires → SVAcnt 1→2, Dom→FpfaHR, GTAtype→"SVA2 MR1-Fpfa"

For Branch 2 to be skipped in production at row 41, `active_mrmc != "MRE2nMR"` must hold. The
truthy gate at production line 607 (`if cMR-id and ...`) would correctly skip MRE2nMR when
`cMR-id=0` (which both engine snapshot and ref snapshot show at row 41).

**This is the SAME class of bug as B26.1.** Production correctly truthy-skips MRE2nMR here.
Our `is not None` port fires it spuriously. Applying the B26.1 truthy fix would resolve fxeth
row 41 correctly — but ALSO regresses aeth 100→29% per Session 67 because aeth row 44's same
state DOES require Branch 2 to fire (the "two bugs cancel out" pattern).

| Metric | Result |
|--------|--------|
| Layer 1 tests | 620 + 4 xfail (unchanged) |
| Layer 2 integrity | 47/47 ✅ |
| Layer 3 fxeth | 52.0% (unchanged) |
| New tests added | 0 (investigation only) |
| Files changed | 0 — investigation only |

---

## 2. Detailed Diagnosis

### 2.1 fxeth row 41 — Reference state (per CSV inspection)

| Field | Row 40 | Row 41 | Δ |
|-------|--------|--------|---|
| cCycle | Z3 | Z3 | none |
| cMR-id | 0 | 0 | none |
| cMC-id | b34867be-aa8 | b34867be-aa8 | none |
| DomainName | SvAFpZone | SvAFpZone | **unchanged** |
| GTAtype | 'GTA MR0-SVA1' | 'GTA MR0-SVA1' | **unchanged** |
| Xpip | 2.8 | 2.8 | none |
| FrA | 0.0 | 0.0 | none |
| NV | 'noNV' | 'noNV' | none |
| IsoSafe | 'safefp' | 'safefp' | none |
| **SVAcnt** | **1** | **1** | **unchanged** |
| Fpcnt | 0 | 0 | none |

Production row 41 is a complete state-snapshot of row 40. Zone3Check ran (or didn't) without
mutating any Fpfa field.

### 2.2 Engine state at row 41 (current, no fix applied)

| Field | Row 40 | Row 41 (engine) | Δ |
|-------|--------|------------------|---|
| DomainName | SvAFpZone | **FpfaHR** | CHANGED |
| GTAtype | 'GVA MR0-SVA1' | **'SVA2 MR1-Fpfa'** | CHANGED |
| SVAcnt | 1 | **2** | CHANGED |

Engine fires Zone3Check Branch 2 (MRE2nMR path) at row 41.

### 2.3 Critical comparison vs aeth row 44 (B26.1 case)

| Variable | aeth row 44 | fxeth row 41 | Same? |
|----------|-------------|--------------|-------|
| cCycle | Z3 | Z3 | ✓ |
| cMR-id (snapshot) | 0 | 0 | ✓ |
| mr column | 'MR1END' | 'MR1END' | ✓ |
| tpaction cMP/lMP | (1, 0) | (1, 0) | ✓ |
| c_mr = mr_num_check(1,0) | 4 | 4 | ✓ |
| DomainName (pre) | SvAFpZone | SvAFpZone | ✓ |
| NV | 'noNV' | 'noNV' | ✓ |
| IsoSafe | 'isoregfp' | 'safefp' | DIFFERS |
| Xpip | 6.4 | 2.8 | DIFFERS |
| `_xpip_ok` | False (IsoSafe wrong) | False (Xpip<20) | ✓ (both False) |
| **Reference: Branch 2 fired?** | **YES** (SVAcnt 3→4) | **NO** (unchanged) | **OPPOSITE** |

**The puzzle:** with identical Branch 2 entry conditions (cCycle, DomainName, NV) and identical
`active_mrmc` derivation inputs (cMR-id=0, c_mr=4), production fires Branch 2 for aeth but NOT
for fxeth. The static spec at `aqsingle.py:1371-1392` provides no differentiating gate.

### 2.4 Implication

B26.2 (SVAcnt drift) and B26.1 (DomainName drift) share the SAME root cause class:

> Production's `active_mrmc` evaluation at MR_END candles differs from a literal port of
> `aqsingle.py:597-621`. The behaviour is per-row-context-dependent in ways not visible from
> snapshot comparison or static spec reading.

The B26.1 hypotheses (H1 older-revision, H2 missing inner-function setter, H3 sequence-of-calls)
all apply equally to B26.2. Both will resolve together — neither resolves alone.

---

## 3. Recommendation: PIVOT to Deterministic Work

Sessions 64–69 have now invested 6 sessions in B26.x bugs. The puzzle is genuine but high-cost
to resolve without production-direct invocation. Continuing to drill here is poor ROI.

### Deterministic targets that DON'T require intermediate-state archaeology

Per `DEPLOYMENT-CHECKLIST.md` §2.4–2.5:

1. **Section 2.4 missing-function ports** — 11 functions verifiably absent from our codebase:
   - `Zone0A2Check` (aqsingle.py:648) — small (12 lines), well-bounded
   - `checkActiveAO` (aqsingle.py:623) — parallel structure to `check_active_mrmc`
   - `AnoAO`, `setlockIDMRMC`, `FirstAOeGVA`, `EZregSVAFlag`, `Fpfa2FrA`, `AQfn`, `AQNumCheck`, `MRCEnd_data`, `round_up_two_decimals`

2. **Section 2.5 partial-function completion** — Zone02Check full body (`aqsingle.py:883–989`) is
   currently only a skeleton; the missing branches MAY include the H2 setter that resolves
   B26.1/B26.2

3. **B10.2+** — Zone3Check full path (`aqsingle.py:1346–1414`) — same as above; missing branches
   may contain the resolution

These are deterministic refactor work. Each provides a clear before/after delta, lockable with
TDD tests, and may incidentally resolve the B26.x intermediate-state mystery.

---

## 4. Discoveries → LESSONS-LEARNED

### L-143: When multiple bugs converge on the same intermediate-state pattern, treat them as ONE blocked work item

Sessions 64–69 classified B26.1 (fxeth DomainName), B26.6 (abtc MRFlag.cMR), B26.3 (fxbtc warm-start),
and B26.2 (multi-pair SVAcnt) as four separate bugs. Investigation revealed:

- B26.6 + B26.3 collapse to ONE bug (warm-start) — both BTC CSVs start mid-cycle (Session 68)
- B26.1 + B26.2 collapse to ONE bug (active_mrmc evaluation at MR_END) — both manifest the
  "production fires/skips Zone3Check Branch 2 in ways snapshot can't predict"

**Practical rule:** when investigating multiple parity bugs, look for shared symptoms (same
candle-row class, same processor branch, same field-mutation pattern). Group them. Two bugs
that show the same intermediate-state symptom should be treated as one investigation, not
parallel tracks. The aggregation saves investigation cost and produces clearer pivot signals.

Will be added to LESSONS-LEARNED.md as L-143.

---

## 5. Files Changed

| File | Change |
|------|--------|
| `docs/deployment/phase-reports/PHASE-B26-SESSION-69-REPORT.md` | NEW — this document |
| `docs/ECC/PROGRESS.md` | Session 69 entry |
| `docs/ECC/LESSONS-LEARNED.md` | L-143 added |

No code changes. No test changes.

---

## 6. Status of B26 Sub-Items After Session 69

- [~] **B26.1** — fxeth DomainName — BLOCKED on production-direct invocation
- [~] **B26.2** — multi-pair SVAcnt — BLOCKED (same class as B26.1)
- [x] **B26.3** — fxbtc warm-start — COMPLETE (Session 68)
- [ ] **B26.4** — pbtc Z3 entry — likely resolves with B10.2+
- [ ] **B26.5** — peth Z3 over-fire — likely resolves with B10.2+
- [x] **B26.6** — abtc MRFlag.cMR — COMPLETE (Session 68 — same root cause as B26.3)

Two BLOCKED, two DONE, two awaiting B10.2+. Pivot to deterministic structural work next session.
