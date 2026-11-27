# Phase B26.1a — Production cMR-id Flow Archaeology (INVESTIGATION)
> **Date:** 2026-05-20
> **Session:** 67
> **Phase Status:** INVESTIGATION COMPLETE — pursuing B26.1 directly is blocked; recommendation to pivot to B26.6 or B10.2+ for next concrete fix
> **Author:** Claude Code + nurdinhijra

---

## 1. Executive Summary

Session 67 completed a deep intermediate-state instrumentation of aeth row 44 to identify why
the B26.1 truthiness fix (`bool(stored_mr)` matching `aqsingle.py:607,613,616,619` spec) regresses
aeth from 100% to 29%. The investigation produced **definitive negative findings** rather than
a fix:

- **Row 44 has ZERO cMR-id mutations during candle processing** in our engine
- `aq_data.tpaction[0]` for MR1END = `{cMP: 1, lMP: 0}` → `c_mr=4` (verified)
- With truthiness gate: `bool(stored_mr=0) == False` → MRE2nMR not fired → Zone3Check Branch 2 skipped → `SVAcnt` stays at 3 (reference has 4) → cascading 71-point parity regression
- Reference output proves production's `Zone3Check.Branch 2` DID fire at row 44 (`GTAtype="SVA4 MR1-Fpfa"` only emitted by the hardcoded literal at `aqsingle.py:1381` line equivalent)
- **Production has the same truthiness gate** (`aqsingle.py:607`: `if cMR-id and ...`) — yet output requires Branch 2 to fire when `cMR-id=0`
- **Three explanations remain UNRESOLVED:** (1) intermediate setter in production flow we haven't ported, (2) the reference CSVs were produced by an older `aqsingle.py` revision using `is not None`, (3) a side-effect from an inner function (e.g., `MRNumCheck`, `MaxCapAQSingle` accumulator) that mutates cMR-id in production but not in our port

| Metric | Result |
|--------|--------|
| Layer 1 tests | 607 passed + 4 xfailed (unchanged) |
| Layer 2 integrity | 47/47 ✅ |
| Layer 3 aeth | 100% ✅ (no code changes shipped) |
| New tests added | 0 (investigation only) |
| Production setters audited | 37 occurrences of `cMR-id'] = ` in aqsingle.py |

---

## 2. Investigation Method (per L-140)

Session 66's L-140 prescribed intermediate-state instrumentation. Session 67 executed:

1. **`TrackedDict` cMR-id mutation logger** — every assignment to `state["cMR-id"]` logs the
   stack trace and value
2. **`check_active_mrmc` call logger** — logs every invocation with `(c_process, stored_mr, c_mr, tpaction_cMP_lMP, return_value)`
3. **B26.1 truthiness fix applied via monkey-patch** (not committed) to reproduce the regression
4. **Run aeth rows 40-48** and dump all mutations + active_mrmc calls per candle
5. **Compare** with production setter audit (37 cMR-id setters in `aqsingle.py`)

### Trace output at aeth row 44 (truthy fix applied)

```
=== row 44-45 ts=2025-05-01 08:48:00 action='+2ndC' mr='MR1END'
    aq_data.tpaction[0]: {'orders': 'TP_1x+_1c3d1a3a', 'CloseTime': '2025-05-01 08:48:00',
                          'cMP': 1, 'lMP': 0, 'id_mag': '1c3d1a3a'}
    check_active_mrmc #1: cProcess=Fpfa  stored_mr=0  c_mr=4  tp_cMP_lMP=(1, 0) → None
    [NO cMR-id mutations logged]
    SNAP: cMR-id=0 DomainName=SvAFpZone cCycle=Z3 SVAcnt=3 GTAtype='GVA MR0-SVA2'
```

**Reference at row 44:** `cMR-id=0`, `DomainName=FpfaHR`, `SVAcnt=4`, `GTAtype='SVA4 MR1-Fpfa'`

Both engine and reference have `cMR-id=0` in snapshot. Yet reference DID fire Branch 2.
Our engine, with the spec-correct truthy gate, doesn't.

---

## 3. Production cMR-id Setter Audit (37 occurrences)

Audit of every `cMR-id'] = ` in `aqsingle.py`:

| Line | Function | Trigger condition | Could fire at row 44 (Z3, MR1END)? |
|------|----------|------------------|------------------------------------|
| 560 | SeacrhnlockIdMagCycle Z0 | `cCycle=Z0 AND Flag=New` | NO (cCycle=Z3) |
| 568 | SeacrhnlockIdMagCycle Z1 | `cCycle=Z1 AND Flag=New` | NO (cCycle=Z3) |
| 794, 801 | FrAlogic Z1 Branch 1 blue/pink | `cCycle in (Z1, Z1.1) AND active_mrmc=True AND FrA=None` | NO (cCycle=Z3) |
| 824, 831 | FrAlogic Z1 Branch 2 blue/pink | `cCycle in (Z1, Z1.1) AND active_mrmc=MRE2nMR AND FrA=None AND DomainName!=SvAFrAZone` | NO (cCycle=Z3) |
| 866 | FrAlogic Z0 Branch 5.0 | `cCycle=Z0 AND ...` | NO (cCycle=Z3) |
| 926 | Zone02Check VA0 init | `cCycle=Z0 AND Xpip=None AND TpPdL in PreZone` | NO (cCycle=Z3) |
| 1090, 1215, 1243 | Zone6Check / eGVA paths | Various Z6 / eGVA conditions | NO (cCycle=Z3) |
| **1367** | Zone3Check Branch 1 | `active_mrmc=cMCEHit AND DomainName!=eGVA` | NO (c_mr=4, not 6) |
| **1374** | Zone3Check Branch 2 inner-if | `active_mrmc=MRE2nMR AND _xpip_ok AND c_mr=5` | NO (c_mr=4) |
| **1396, 1407** | Zone3Check Branch 3 | `active_mrmc=True AND DomainName in (FpfaHR,waitFpfaHR)` | YES if active_mrmc=True |
| 1453+ | Zone12Check FrA-continuation, AQH paths | Various Z1.1 / FrA conditions | NO (cCycle=Z3) |
| ao_fpfa_processor.fpfa_hit branches | NV/IsoSafe paths | AO trigger | YES if FirstAOFpfaHit fires |

**Critical observation:** NO setter in Zone3Check Branch 2 itself sets cMR-id. So Branch 2 firing
doesn't change cMR-id. If production fires Branch 2 with `stored_mr=0`, the truthy gate fails by
spec — yet production output proves it fires.

**The puzzle:** the production flow at Z3+MR1END candle has SOMETHING that bypasses the truthy
gate, but it's not visible by static reading of `aqsingle.py`.

---

## 4. Three Remaining Hypotheses

### H1: Older aqsingle.py revision (most likely)

The `reference_static_data_aqsingle/*.csv` files were generated by a **previous version** of
`aqsingle.py` that used `if cMR-id is not None` (our current "buggy" behaviour). The version we're
porting from has been updated to truthy gating but the reference CSVs predate this change.

**Test:** If we keep `is not None`, aeth holds 100% AND we're matching the version that produced
the reference. The "spec" in the current aqsingle.py is from a newer revision.

**Implication:** B26.1 should NOT land. Our current `is not None` IS the correct spec for matching
the reference output we have.

### H2: Side-effect setter in an inner function

Some inner function called inside Zone3Check or before it (e.g., `MRNumCheck`, `AQhuntCheck`,
`MaxCapAQSingle += ...`) has a global side-effect on cMR-id that we haven't ported.

**Test:** Diff every inner function call in production Zone3Check vs our port. Find one that
touches cMR-id we missed.

**Implication:** B26.1 + the missing side-effect port would land cleanly.

### H3: Sequence-of-calls difference

Production's `process_data` dispatcher calls a sequence of checks (Zone02Check → Zone12Check →
Zone3Check → Zone6Check) and the cumulative state mutations differ from our port. Some earlier
check fires a cMR-id setter that we don't fire.

**Test:** Add the `TrackedDict` instrumentation to production directly (load `aqsingle.py` and
inject the tracker into `globalvar_instances.AQglobal`). Run aeth row 44 through production.
Compare with our engine trace.

**Implication:** Same as H2 — find and port the missing setter.

---

## 5. Recommendation: Pivot

**B26.1 is not actionable** without resolving H1/H2/H3. Continuing to drill is high cost / low
clarity / low marginal value. Three sessions (64, 65, 66, 67) have been spent on this single
fix; the remaining 5 pairs (24-55% parity) have OTHER independent root causes.

**Recommended next session targets** (per `DEPLOYMENT-CHECKLIST.md` Section 2.6):

1. **B26.6** — abtc MRFlag.cMR (96 row diffs). MRFlag.cMR is set in Zone02Check VA0 init path
   from `aq_data['tpaction'][0]['lMP']`. abtc's first MRFlag.cMR diff row should reveal a
   different bug class than cMR-id truthiness.

2. **B26.3** — fxbtc warm-start. Single-pair row-0 state mismatch. Enable `--seed-from-ref`
   conditionally for fxbtc OR document as expected.

3. **B10.2+** — Zone3Check full path (per DEPLOYMENT-CHECKLIST §2.1). Brings Zone3 to spec
   completeness; may incidentally surface the missing cMR-id setter from H2/H3.

4. **B11** — Fpfa Fpcnt + waitFpfaHR (per §2.2). Addresses SVAcnt drift across 4 pairs.

---

## 6. Files Changed

| File | Type | Notes |
|------|------|-------|
| `docs/deployment/phase-reports/PHASE-B26-SESSION-67-REPORT.md` | NEW | This document |
| `docs/ECC/PROGRESS.md` | UPDATED | Session 67 entry |
| `docs/ECC/LESSONS-LEARNED.md` | UPDATED | L-141 — "production output may not match the current spec" |

No code changes. No test changes.

---

## 7. Discoveries → LESSONS-LEARNED

### L-141: Reference output may reflect an OLDER spec revision than current source

The reference_static_data CSVs may have been generated by a different revision of the source
spec than the one currently checked in. When a "spec-correct" fix per the current source
regresses parity, this is a strong signal that the spec evolved AFTER the reference was generated.

**Practical rule:** if a fix that exactly matches the current `aqsingle.py` text causes parity
regression on a previously-passing pair, prefer the older behaviour the reference was generated
against — and DOCUMENT the spec-vs-reference divergence — rather than commit to the spec text.

Will be added to LESSONS-LEARNED.md as L-141.

---

## 8. Status of B26 Sub-Items

- [~] **B26.1** — truthiness fix discovered but BLOCKED. Three remaining hypotheses (§4) require
  either older-aqsingle archaeology (H1) or production-direct invocation (H3) to resolve.
- [ ] **B26.1a** — INVESTIGATION COMPLETE; no actionable fix until H1/H2/H3 resolved
- [ ] **B26.2** — SVAcnt double-increment — separate root cause; can proceed
- [ ] **B26.3** — fxbtc warm-start — separate root cause; can proceed
- [ ] **B26.4** — pbtc Z3 entry — likely co-resolves with B10.2+ Zone3Check completion
- [ ] **B26.5** — peth Z3 over-fire — likely co-resolves with B10.2+ Zone3Check completion
- [ ] **B26.6** — abtc MRFlag.cMR — separate root cause; can proceed (RECOMMENDED NEXT)
