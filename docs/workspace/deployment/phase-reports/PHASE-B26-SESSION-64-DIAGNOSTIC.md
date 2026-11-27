# Phase B26 — Multi-Pair Parity Gap Diagnostic
> **Date:** 2026-05-20
> **Session:** 64
> **Phase Status:** DIAGNOSTIC (no code changes — investigation only)
> **Author:** Claude Code + nurdinhijra

---

## 1. Executive Summary

After Phase B25 brought `aeth` first-200-row parity to 100%, the same B25-A/B25-B fixes did **not** generalize to the other 5 pairs. Layer 3 baseline as of Session 64:

| Pair | Parity (first 200) | Rows exact | Top diff field | Diff count |
|------|-------------------|------------|----------------|------------|
| aeth | **100.0%** | 200/200 | — | 0 |
| abtc | 24.0% | 48/200 | AQcnt.Xpip | 133 |
| peth | 27.0% | 54/200 | AQcnt.FrA | 125 |
| pbtc | 40.5% | 81/200 | GTAtype | 93 |
| fxeth | 52.0% | 104/200 | AQcnt.Fpfa.SVAcnt | 51 |
| fxbtc | 55.5% | 111/200 | AQcnt.Xpip | 53 |

Each pair has a distinct dominant failure mode. This document captures the root-cause hypothesis for each, derived from verbose-diff inspection at the first-divergence rows. **No code changes were made this session** — the next sessions will target one root cause at a time with TDD.

---

## 2. Per-Pair Diagnosis

### 2.1 fxeth (52.0%) — DomainName drift after SA-order TPs

**Symptom:** Rows 15–23 show `DomainName engine=SvAFrAZone, ref=FSP`. Rows 28–38 show `AQcnt.FrA engine=None, ref=0.0` and `cMR-id engine=0, ref=5`.

**Reference flow at fxeth rows 11–15:**
```
row 11 FSA(o)-1, action='TP2x+,to F02FS', aqnum=-4.0  → ref DomainName=?
row 12 MR1END,  action='ResetValid,TPFS,RR'           → ref DomainName=?
row 13 MR1END,  action=''                              → ref DomainName=None
row 14 SA(o)-2, action='RMS', aqnum=''                 → ref DomainName=None, FrA=None
row 15 BA(o)-2, action='TPRMS,Magbuy', aqnum=2.8       → ref DomainName=FSP, FrA=None
```

**Engine output at row 15:** `DomainName=SvAFrAZone, FrA=None`.

**Hypothesis:** At row 12, the FSA TPFS event is paired with `mr='MR1END'` → `active_mrmc='MRE2nMR'`. In `fra_processor.fra_logic` (line 165) the FSA early-return guard is:
```python
if tpaction_orders[0] == "FSA" and active_mrmc not in ("MRE2nMR", "cMCEHit"):
    return True
```
For `MRE2nMR`, the FSA guard does **not** fire → Branch 2 runs (line 184): `MRE2nMR and fra is None and domain != "SvAFrAZone"` → `FrA = aq_num` → `_apply_route_type_z1` (pink route) → `DomainName = "SvAFrAZone"`. This persists into row 15.

**Why aeth doesn't show this:** aeth's first 200 rows never hit an `FSA + MR_END` combination in the same row. fxeth does.

**Candidate fix area:** Either the FSA early-return guard needs to also catch `MRE2nMR` for the FSA case, OR Branch 2 needs to handle FSA orders differently. Need to read `aqsingle.py:807-836` to see the exact spec — the FSA guard at line 774-775 only covers non-MRE2nMR cases by design, but the FSA-MRE2nMR path may have its own behaviour. **Action: diff our Branch 2 against aqsingle.py:807-836.**

---

### 2.2 fxbtc (55.5%) — SVAcnt off-by-one + row-0 warm start

**Symptom A (row 0):** 13-field cascade. Engine shows `cCycle=None, FrA=0` (data_temp defaults). Reference shows `cCycle=Z0, FrA=None, cMR=5, mc_id=58f249ae-...` — mid-cycle state.

**Symptom B (rows 27–49+):** `AQcnt.Fpfa.SVAcnt engine=6, ref=5` (persistent +1 drift, 23 rows in first 200).

**Hypothesis A:** The CSV begins mid-stream (2025-05-01 00:17:00); production state at row 0 was already in Z0 with an open mc. The engine starts cold from `AQSingleState.data_temp()`. The harness has a `seed_from_ref=True` option (`compare_output.py:497`) but it's not enabled by default; comment cites "B20.4 warm-start experiment" → L-115.

**Hypothesis B:** SVAcnt drift is likely cascaded from warm-start. If the engine processes row 0 differently than production did, every subsequent SVAcnt increment compounds. Alternative: a duplicate `fpfa_hit` call (Step 3a + Step 3b in `compare_output.py:608`).

**Candidate fix area:** First, retry `seed_from_ref=True` for fxbtc and re-measure — if SVAcnt drift also resolves, warm-start is the single root cause. **Action: run `compare_output.py fxbtc --seed-from-ref --limit 200`** (need to add CLI flag if absent).

---

### 2.3 pbtc (40.5%) — Z3→Z1 confusion (19 rows)

**Symptom:** `ref=Z3 → engine=Z1: 19 rows`. Top field diffs: GTAtype (93), SVAcnt (88), cMR-id (56).

**Hypothesis:** Engine fails to transition Z1→Z1.1→Z3 at some condition pbtc hits. Zone3Check has multiple branches; one of them is mis-gated for pbtc's TpPdL/route combinations. SVAcnt also drifts — likely the same root cause as fxbtc (Z1 instead of Z3 means SvAFpZone path runs but with the wrong cCycle, mis-counting SVA increments).

**Candidate fix area:** Trace the first `ref=Z3 → engine=Z1` row in pbtc and identify which Zone3Check branch should have fired but didn't. **Action: inspect pbtc first-divergence row in detail.**

---

### 2.4 peth (27.0%) — Z3 over-fire (30 rows)

**Symptom:** `ref=None → engine=Z3: 17 rows`, `ref=Z0 → engine=Z3: 13 rows`. Engine fires Z3 when reference says None/Z0. Also missing Z1.1 (4) and Z6 (4).

**Hypothesis:** Inverse of pbtc — engine transitions to Z3 too eagerly. peth-specific data hits a Zone3Check entry condition that production guards against. Top diff `AQcnt.FrA: 125 rows` suggests FrA cascades into wrong cCycle.

**Candidate fix area:** Investigate the first `ref=None/Z0 → engine=Z3` row. Likely a missing guard in `Zone3Check` entry conditions. **Action: peth first-divergence inspection.**

---

### 2.5 abtc (24.0%) — Z0→Z1 confusion (11 rows)

**Symptom:** `ref=Z0 → engine=Z1: 11 rows`. Top diffs: Xpip (133), FrA (100), MaxCapAQSingle (98), MRFlag.cMR (96).

**Hypothesis:** Engine transitions Z0→Z1 prematurely. The MRFlag.cMR diff at 96 rows is the largest signal — this is the MR transition flag that triggers Z0→Z1 in Zone02Check. Likely abtc has data where production keeps MRFlag.cMR=None but our engine sets it.

**Candidate fix area:** Inspect MRFlag.cMR setting logic in Zone02Check vs aqsingle.py spec. **Action: abtc first MRFlag.cMR divergence inspection.**

---

### 2.6 aeth (100%) — Holds steady

No diffs in first 200 after B25 fixes. Need to verify full 4,661-row parity holds (deferred to a Layer 3 run on full CSV).

---

## 3. Cross-Cutting Observations

1. **`AQcnt.FrA` is in top-3 diff for every failing pair.** B25-A/B fixed FSA-route FrA for aeth, but other pairs hit different FrA branches (especially MRE2nMR with FSA, and SA TPs in different cycle contexts).

2. **`AQcnt.Fpfa.SVAcnt`** drifts in 4 pairs (fxeth, pbtc, fxbtc, peth). This is `ao_fpfa_processor.py` territory. Likely double-increment via Step 3a + Step 3b in `compare_output.py:608+`.

3. **`cMR-id`** drifts in 4 pairs. This is set in `Zone02Check` and `_apply_route_type_z1`. Likely tied to `_append_tp_with_overrides` cMP/lMP derivation for the various `mr` formats (numeric, MRxEND, MCEND).

4. **Warm-start mismatch (fxbtc row 0)** is unique to fxbtc — other CSVs start with reference state matching `data_temp()` (or close to it).

---

## 4. Recommended Next Session (B26.1) — Single-Bug TDD Target

Of the five failing pairs, the cleanest next attack is **fxeth FSA+MRE2nMR DomainName drift** because:

- fxeth cCycle distribution is **perfect** (0 confusions) — pure field-value issue
- Only ~80 rows have diffs; fixing this one path could push fxeth >85%
- Diagnosis is well-localized: `fra_processor.fra_logic` Branch 2 vs `aqsingle.py:807-836`
- Failure mode is reproducible from a single FSA(o)+MR_END row pair

**Proposed B26.1 TDD checklist:**
1. Read `reference_main_crypto/modules/cycles/misc/aqsingle.py:756-890` (full FrAlogic)
2. Build synthetic fixture: FSA(o)-1 open at row N, MR1END+TPFS at row N+1, then SA(o)-2 + TPRMS+Magbuy at row N+2
3. Assert reference behaviour: after MR_END, DomainName should NOT be SvAFrAZone for FSA orders
4. Run RED → fix `fra_logic` Branch 2 → run GREEN
5. Re-measure fxeth parity

---

## 5. Files Touched This Session

| File | Change |
|------|--------|
| `docs/deployment/phase-reports/PHASE-B26-SESSION-64-DIAGNOSTIC.md` | NEW — this document |

No code changes. No test changes. Investigation only.

---

## 6. Validation Gate (Session-Start Baseline)

| Layer | Result |
|-------|--------|
| Layer 1 (pytest) | 603 passed |
| Layer 2 (integrity_check) | 47/47 rules pass |
| Layer 3 (compare_output, first 200) | aeth 100%, others 24–55.5% (see §1) |
| Layer 4 (test_parallel_parity) | not re-run (no code changes) |

---

## 7. Next Phase Preview

- **B26.1:** fxeth FSA+MRE2nMR DomainName fix (single-pair, single-branch)
- **B26.2:** SVAcnt double-increment audit (multi-pair impact)
- **B26.3:** fxbtc warm-start re-evaluation (single-pair)
- **B26.4:** pbtc Z3 entry condition (single-pair)
- **B26.5:** peth Z3 over-fire guard (single-pair)
- **B26.6:** abtc Z0→Z1 MRFlag.cMR root cause (single-pair)

---

## 8. B26.1 Pre-Fix Spec Cross-Check (Session 64 follow-up)

Cross-checked `fra_processor.py` Branch 1/2/3 against `aqsingle.py:776-852`:

| Branch | Refactor file:line | Spec file:line | Verdict |
|--------|--------------------|----------------|---------|
| Branch 1 (active_mrmc=True, FrA=None) | fra_processor.py:175-181 | aqsingle.py:777-806 | MATCH |
| Branch 2 (MRE2nMR, FrA=None, !SvAFrAZone) | fra_processor.py:183-189 | aqsingle.py:807-836 | MATCH |
| Branch 3 (active_mrmc=True, FrA!=None, !SvAFrAZone) | fra_processor.py:191-213 | aqsingle.py:837-845 | MATCH (DomainName preserved when FrA=None via else-branch at line 209) |
| Branch 4 (MRE2nMR, FrA!=None) | fra_processor.py:215-223 | aqsingle.py:846-852 | MATCH |
| `_apply_route_type_z1` blue | fra_processor.py:309-324 | aqsingle.py:781-797 | MATCH for typed-float `fra` (preserved-DomainName case unreachable: `fra` is set to `aq_num` before this call) |
| `_apply_route_type_z1` pink | fra_processor.py:325-335 | aqsingle.py:798-806 | MATCH |

**Conclusion:** No spec-level bug in `fra_logic`. The fxeth row-15 `DomainName=SvAFrAZone` (engine) vs `DomainName=FSP` (ref) **must come from a different code path**:

- The engine produces `FrA=None` at row 15 (matches reference). If fra_logic Branch 1/2 had fired, FrA would be set to `aq_num=2.8`. So `fra_logic` was either skipped entirely, or returned via the FSA early-return guard (line 165).
- `SvAFrAZone` is reachable from: (a) fra_logic Branch 1/2 pink (would set FrA), (b) fra_logic Branch 4 (requires FrA!=None), (c) fra_logic Z0 Branch 5.1 (FrA!=None, cCycle=Z0), or (d) NONE — DomainName was set to SvAFrAZone in an EARLIER candle and persists.

Hypothesis updated: **DomainName=SvAFrAZone was set at fxeth rows 11–12 (FSA(o)-1 → TPFS,RR MR1END) by fra_logic Branch 2 firing for the FSA TP** (FSA early-return doesn't fire for `MRE2nMR`, per line 165 guard). Then `_open()` at row 14/15 doesn't reset DomainName — it stays SvAFrAZone into the BA cycle, where ref expects FSP.

**Next session concrete action:**
1. Add an instrumentation harness that snapshots `state["DomainName"]` and `state["AQcnt"]["FrA"]` after EACH candle group in `compare_output.py` for fxeth rows 10–16
2. Identify exactly which candle first sets `DomainName=SvAFrAZone` in the engine
3. Compare against the reference at that same candle
4. Determine: is the issue (a) `_open()` failing to reset DomainName for a new cycle, OR (b) Zone02Check failing to override DomainName=SvAFrAZone with FSP when conditions warrant

This is a 1–2 hour focused investigation, not a multi-session refactor.
