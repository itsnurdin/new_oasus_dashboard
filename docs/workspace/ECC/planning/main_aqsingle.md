# Planning — main_aqsingle (System B, AQ Single Story)

> HISTORICAL / SUPERSEDED (2026-11-12): written for the old Mac oasus_dev layout; current entry points: docs/workspace/START-HERE.md and prompt/NEXT-SESSION-MASTER-PROMPT.md

**Last updated:** 2026-07-04 (Session 125)

---

## ✅ S125 — `new_main_aqsingle` from-scratch rewrite: **P0–P5 COMPLETE — 100% vs monolith on all 6 pairs (DoD MET)**

Full Definition-of-Done reached. **P4b** (direct live-monolith cold-oracle `feed_compare_new_vs_mainaq.py`):
**NEW-vs-monolith = 100.00% on the D-007 gate fields, ALL 6 pairs** (peth/abtc/aeth/pbtc/fxeth/fxbtc, 2964
candles each, 0 engine errors) — WITHOUT any flip toggle (new ports the monolith's `check_active_mrmc` directly).
NEW-vs-REF 64–90%/pair is `main_aqsingle`'s production is-not-None gate diverging from the monolith (F-052), which
by transitivity confirms new≡monolith. **P5**: MCMR/`aqsingletype` wired engine-side (`snapshot().MCMR`/`MCMRByKey`;
data_temp stays monolith-exact) + `aq_single_output` `AQSingleOutput` Pydantic contract (System-C ready). **Suite
2677 pass / 0 fail.** See **F-070**. `aqsingledataaqh`/ShadowSS-AQH remain formally out-of-MainSS (L-071).
Commits workspace-local (a7eacec + docs).

---

## ✅ S125 — `new_main_aqsingle` from-scratch rewrite: P0–P4a COMPLETE (all 11 processors + engine, 2667 tests)

The from-scratch, INDEPENDENT System-B rewrite (`new_main_aqsingle/`, ports the OLDER reference's
`aqsingle.py`; F-067) is complete through the engine seam. **Dual-oracle green** (vs live monolith AND proven
`main_aqsingle`):
- **P1b** `va_processor` (223) · **P2** `zone`/`zone12`/`zone3`/`zone6` · **P3** `ac`(693)/`ao_fpfa`(142)/
  `dead_ports`(100)/`fra`/`ao`(46) · **P4a** engine seam `AQSingleEngine.process` (engine-level Gate A vs the
  proven main_aqsingle engine, multi-candle AO/AC/TP sequence).
- **Full suite: 2667 pass / 0 fail.** Package independent (no main_aqsingle/main_crypto imports); all files ≤400 lines.

**How it got done:** initial P2/P3 fan-out (`wf_09a0d0dd-6d3`) hit the account session-limit twice (6:30am, then
3:20pm resets); resumed once from cache (`resumeFromRunId`), then finished `zone12`(fixed 5 red)/`zone3`/`ao` +
the engine **inline**. See **F-068** (block) + **F-069** (completion).

**Remaining:** **P4b** direct 6-pair live-monolith cold-oracle — DEFERRED (transitively proven via P4a + F-062;
direct run needs the F-052 flip toggle + is OOM-prone → post-reset sonnet sub-agent). **P5** MCMR/`aqsingletype`
+ `aqsingledataaqh`/ShadowSS-AQH + `aq_single_output` Pydantic contract freeze. PLAN §3.

**Also this session (System A + docs):** re-measured `main_crypto` vs `reference_main_crypto` (5-col, `--limit 5000`)
= byte-identical to F-066 (frozen; aeth 88.7/abtc 91.9/peth 87.1/pbtc 95.5/fxeth 89.3/fxbtc 98.4; crossnum 100%).
Authored `docs/SYSTEM-LINEAGE-MAP-REPORT.md` + refreshed `docs/SYSTEM-LINEAGE-MAP.md` (new_main_aqsingle now a live
track §2.5). See F-066 / F-068.

---

## ✅ S123 — MISSION #1 CLOSED: full-STATE cold gate = 100% on ALL 6 PAIRS (F-062)

The master-prompt MISSION #1 (widen the cold oracle from *peth-only full-state / all-6 output-fields* to
**all 6 pairs × all ~71 leaf state fields at full row count**) is **DONE**. Measured 2026-07-02 via the
committed `test_feed_compare_multipair.py` (flip-corrected, authentic-OA), per-pair (memory-safe on 16GB):

| Pair | exact-row | all-state leaf | below100 | HARD | b_errors |
|------|-----------|----------------|----------|------|----------|
| aeth | 9964/9964 | 697480/697480 | `{}` | 100% | 0 |
| abtc | 9964/9964 | 697480/697480 | `{}` | 100% | 0 |
| peth | 9964/9964 | 698177/698177 | `{}` | 100% | 0 |
| pbtc | 9964/9964 | 697480/697480 | `{}` | 100% | 0 |
| fxeth | 9964/9964 | 698095/698095 | `{}` | 100% | 0 |
| fxbtc | 9964/9964 | 699732/699732 | `{}` | 100% | 0 |

Committed gate = **18 passed** (3 tests × 6 pairs). **This is the real "100% System B" faithfulness claim
(D-007 number (b)) on the full matrix.** Production engine unchanged (flip is a test-only toggle, D-007).

**D-007 (a) diagnostic (compare_output.py, NOT a gate):** aeth 68.4 · abtc 53.1 · peth 55.1 · pbtc 47.8 ·
fxeth 46.4 · fxbtc 54.2 — unchanged vs B34 (no code edits this session; structurally capped, F-001/F-010/F-047).

**Test ladder:** L2 47/47 ✅ · L3 peth prod gate 14/14 ✅ · **L1 890 pass / 7 FAILED** ⚠️ — the 7 reds are
**pre-existing out-of-scope** untracked System-A TDD-RED scaffolds (F-063 / L-201 / E-032), NOT a System-B
regression; not weakened. See phase report `PHASE-B40-SESSION-123-REPORT.md`.

**Next (in master-prompt order):** MISSION #2 genuine-bug frontier is effectively empty on the cold oracle
(all HARD 100%, below100 empty on all 6 pairs) → the remaining path is **MISSION #3/#4/#5**:
(i) ✅ DONE (S123-cont) — dispositioned the 7 out-of-scope L1 reds via documented `@pytest.mark.skip`
(F-063; they assert the superseded pre-S122 `_emit_close_row` contract, covered now by tracked-green
`main_crypto/tests/test_exit_type_side_from_entry.py`) → **L1 clean-green 890/0/8skip/7xfail**;
(ii) commit the ~48 uncommitted `main_aqsingle` changes + the `refactor_aqsingle` shim conversion (§RULES 7 —
still pending user policy confirm); (iii) then freeze `aq_single_output` (unblocks System C). Out-of-MainSS
items (`aqsingledataaqh`/ShadowSS-AQH, MCMR consumption) remain formally deferred (System-C cross-boundary).

**Note (S123-cont) — separate track:** the e2e "A→B vs reference_main_crypto2 = 100%" request was fulfilled on
the `new_main_crypto` INLINE-AQ lineage (D-012), NOT `main_aqsingle` — see F-064 / L-202. `main_aqsingle` ports
a DIFFERENT reference (older `aqsingle.py`) and is gated on the D-007 cold oracle; it is not the repo that
matches reference_main_crypto2.

---

## ✅ S121 cont-7→23 — FAITHFULNESS PROVEN + OUTPUT-ROW CONTRACT CLOSED (D-007 reframe)

The warm-CSV `compare_output.py` numbers below (~46–68%) are the **D-007 DIAGNOSTIC**, NOT the gate
(irreproducible: uuid4 mc_id F-010 + warm-EMA F-001). Under the council's D-007 model the gate is the
**cold B-vs-monolith** comparison — and on that, the System-B port is now **verified faithful**:

- **F-052/F-053 — flip-corrected multi-pair cold gate (`test_feed_compare_multipair.py`):** with the B26.1
  `checkActiveMRMC` version drift neutralized (test-only `_MRMC_GATE_TRUTHINESS` toggle; production keeps
  `is not None`, D-007) + authentic-OA feed, **all 6 pairs = 100.00% exact-row** (9964/9964 each). The fxeth
  "catch" + the Z0 cMR-id residual were BOTH the same harness OA-reconstruction artifact, not System B bugs.
- **F-054 — full-STATE cold-compare:** extended to EVERY common leaf state field (~71 paths), not just the
  12 output fields → **peth 698177/698177 = 100%**, all 6 pairs PASS. Only engine-only fields = MCMR/MCMRByKey
  (LEVER-1) + ShadowVoidFraAO; **zero mono-only**. Gate now **18 passed** (6 pairs × 3).
- **F-055 — output-row / `aq_single_output` contract VERIFIED (by equivalence):** monolith trace shows the
  emitted `aqsingledata` column = `deepcopy(MainSS.AQglobal)` **verbatim, no projection**; the cold harness
  compared `snapshot()` against that exact object. VALUES (F-054) + EMISSION (no projection) + SCHEMA
  (`tests/test_output_contract.py`, 3 pass) ⇒ **emitted output-row payload == System B snapshot, all 6 pairs.**
- **Discipline:** 7 wrong-fixes avoided across the arc; production engine unchanged throughout.

**Remaining work is all OUT-of-MainSS-scope:** `aqsingledataaqh`/ShadowSS-AQH (parallel AQH instance) ·
MCMR consumption on AQlogicAC/AO companion rows (System-C cross-boundary join; MCMR is exposed/ready) ·
live A→B (capped by System A Blocker #1). The System-B faithfulness question is **answered**.

---

## 🔭 S121 STATUS — full-refactor run started (executing `MASTER-PROMPT-REFACTOR-FULL-AQSINGLE.md`)

- **LEVER-1 (below) is RESOLVED** (S120/B33 — MCMR wired + exposed; see `.claude/rules/main_aqsingle.md`).
- **P0 baseline (vs the 6 golden CSVs, `compare_output.py all`) — replaces the Session-44 "only Z0/Z1" claim
  (obsolete; engine now emits all zones):** aeth 50.1 · abtc 43.6 · peth 44.6 · pbtc 40.1 · fxeth 36.4 ·
  fxbtc 45.7. Leverage (L-192): the top lever is **`AQcnt.Xpip` (independent of zone)**, NOT cCycle.
- **B34 LANDED (committed+pushed `f4369e7`): Xpip `inf→None` output serialization** (F-041). +10.75 avg →
  aeth **68.4** · abtc **53.1** · peth **55.1** · pbtc **47.8** · fxeth **46.4** · fxbtc **54.2**. L1 844/0,
  L2 47/47. Zero-regression by construction.
- **Next roots roadmap (CORRECTED — F-042):** SVAcnt double-fire (prove spec mutual-exclusivity first) →
  FrA wrong-branch (port the SvAFrAZone-vs-FSP discriminator; do NOT touch the faithful `dataTemp` FrA:0) →
  GTAtype/IsoSafe recompute (after FrA) → cMC-id lock-VALUE bug (not harness truncation) → Z1.1↔Z3 cascade
  (gated on ShadowSS-AQH) → MRFlag/resetDataGlobal lifecycle (last). **Re-verify every agent fix (L-194/L-196).**
- Companion plan with the full coverage map + phases: `docs/main_aqsingle/PLAN-REFACTOR-FULL-AQSINGLE.md`.

---

## ✅ LEVER-1 (B-side close-MR) — RESOLVED (S120/B33); CONSUMPTION is System-C work

**Status: RESOLVED (S120/B33).** `mrc_end_data` is now wired into `process()` + exposed in `snapshot()`
as `MCMR`/`MCMRByKey` (see `.claude/rules/main_aqsingle.md` §LEVER-1, F-055 boundaries). The close-MR has
a clean System-B source. NOT YET CONSUMED by a downstream A+B companion-row assembler — that join (the
AQlogicAC/AO `mr` column = `history['MCMR']`) is descoped AQ-pass / System-C cross-boundary work (F-020/
F-026), not a System-B gap. The original deferred-task note is preserved below for history.

> _(historical note — superseded by the RESOLVED status above):_
> **Status: deferred (do later) — noted Session 118.** `mrc_end_data` (AQ-position close counter / MCMR,
prefixes 0/2/4/5/6) is **already ported** at `aq/processors/aq_formula.py:176-221` (= `aqsingle.py:270-297`)
but is a **stateless helper used only in unit tests** — NOT wired into `AQSingleEngine.process()` and NOT
exposed in the output snapshot (`AQSingleData` has no MCMR/close-MR field). **TODO:** (1) call
`mrc_end_data(aq_data, rrpz)` in `process()` at AQ-position close; (2) add an MCMR/close-MR field to the
state, formatted `f"{MCMR}*{id_mag}"` (per `aqsingle.py:398`); (3) expose it in `snapshot()` keyed by
candle-index/time + MC_id so it can be joined to a System-A row downstream.
**Why:** System B is the faithful OWNER of the close-MR / "aqsingletype" column. System A (`main_crypto`)
intentionally **excludes** the AQ-pass (`aqsingle.py`) from its scope — the close-row MR AQ-MCMR combine
(F-020) and companion-TpPdLnum history-half (F-026) are out of System-A scope, deferred to System B.
Until this is wired, the monolith's A+B-fused close-MR has no clean System-B source, and any unified
A+B output (matching the monolith) must wait on it. **No System-B work this session** (it remains
deferred per user). Full scope: F-020 §S118-cont, F-026, the LEVER-1 5-agent map. Caveat: gates on
`process_orders`/`tpaction` (cMP/lMP) being available at the engine boundary (a data-model wiring task).

---

## Mission

Standalone port of `reference_main_crypto/modules/cycles/misc/aqsingle.py` (2,105 lines).
Consumes System A tracker rows → produces AQ Single Story output:
`cCycle, VA0/VA1/VA2, Xpip, zones, AC/AO, GTAtype, DomainName, FrA, eGVA, etc.`

**Hard rule:** must NOT import from `main_crypto/aq/`. Self-contained package.

---

## Parity Target (UPDATED 2026-06-11)

> **CRITICAL CHANGE**: Parity is now measured against `reference_main_crypto` cold-start output,
> NOT against `reference_static_data_aqsingle/*.csv` (production CSVs with warm EMA — F-001).

### Why This Matters (F-001)

Production CSVs (`reference_static_data_aqsingle/`) are warm-start exports. The EMA state was
pre-warmed before the visible window. A cold-start comparison against warm-start reference is
meaningless — early rows will always diverge due to EMA initialization, not logic bugs.

**Correct comparison:**
```
reference_main_crypto cold-start npy run
    → full row output including AQSingleData (via aqsingle.py:445 process_data)
        ↕ compare AQSingleData field-by-field
main_crypto (System A) cold-start npy run
    → tracker rows (time, crossnum, MR, TpPdLnum, TpPdLtime, MC_id, Action, Route, …)
    → feed to main_aqsingle (System B)
    → aqsingledata JSON output
```

Both pipelines run on the **same cold-start npy input** (e.g. `pipeline_runs/may_2025_A_to_B/`).

### Parity Columns to Compare

`aqsingledata` is a JSON blob. Key fields for parity (in priority order):

| Field | Path in AQSingleData | Parity target |
|-------|---------------------|---------------|
| `cCycle` | `['cCycle']` | 100% |
| `GTAtype` | `['GTAtype']` | 100% |
| `DomainName` | `['DomainName']` | 100% |
| `vGVAFlag` | `['vGVAFlag']` | 100% |
| `VA0num` | `['AQcnt']['VA0num']` | 100% |
| `VA1num` | `['AQcnt']['VA1num']` | 100% |
| `VA2num` | `['AQcnt']['VA2num']` | 100% |
| `Xpip` | `['AQcnt']['Xpip']` | 100% |
| `MRFlag.cMR` | `['MRFlag']['cMR']` | 100% |
| `route.type` | `['route']['type']` | 100% |
| `cMC-id` | `['cMC-id']` | 100% |
| `cMR-id` | `['cMR-id']` | 100% |
| `DomainAQ.*` | nested | 100% |
| `TpPdLHist` | `['TpPdLHist']` | 100% |

---

## Current State (2026-06-11, Session 96)

### Test baseline

```
815 passed, 1 skipped   (excl. 2 collection errors)
+12 new: test_baseline_report.py
+7: test_parity_vs_reference.py
2 collection errors: test_b28_2, test_b28_3 — P3 target
```

### Parity harness status

| Harness | Target | Result | Note |
|---------|--------|--------|------|
| **`compare_vs_reference.py`** | `reference_main_crypto` cold-start | **P0 COMPLETE** | `--report` flag added Session 96 |
| **`baseline_analysis.py`** | P1 root-cause report | **P1 COMPLETE** | Top blockers B1/B2/B3 ranked |
| `compare_output.py` | `reference_static_data_aqsingle/` (warm CSV) | **DEPRECATED** | F-001: warm-EMA makes early rows unmatchable |
| `compare_emission_timestamps.py` | `pipeline_runs/may_2025_A_to_B/rows/` vs reference | 4.1% (aeth 6-7) | Blocked by A→B pipeline wiring, not logic |

### File sizes (structural health)

| File | Lines | Status |
|------|-------|--------|
| `aq/processors/zone_processor.py` | 574 | OK |
| `aq/processors/zone12_processor.py` | 482 | OK |
| `aq/engines/aq_single_engine.py` | 461 | OK |
| `aq/processors/fra_processor.py` | 431 | OK |
| `aq/processors/ao_processor.py` | 382 | OK |
| `aq/processors/va_processor.py` | 299 | OK |
| Total processors + engine | 4,330 | No decomposition needed yet |

### AQSingleState

`aq/state/aq_single_state.py` — verbatim port of `dataTemp()` (aqsingle.py:41-151).
State fields: `AQcnt, MRFlag, vGVAFlag, cMC-id, cMR-id, route, cCycle, GTAtype,
DomainName, DomainAQ, FrA, MCEPreZone, MCEPostZone, TpPdLHist, PrevCycleData`.

---

## Phase Checklist

### Completed (B1–B36)

- [x] B1–B14 — core engine (VA counting, Xpip, zones, AC/AO)
- [x] B15 — infrastructure (git remotes, import repair, parity suite paths)
- [x] B16–B27 — integration tests, emission sites, Nx cross codes
- [x] B28 — Site B wiring in 6 dispatch branches + track-creation hook
- [x] B29–B36 — cycle-timing chase + FIX-10/FIX-11

### New Phases (Session 94+)

#### P0: New Parity Harness — COMPLETE (Session 95)

Goal: build a harness that compares `main_crypto + main_aqsingle` cold-start output
against `reference_main_crypto` cold-start output, field-by-field on `AQSingleData`.

- [x] `main_aqsingle/tests/compare_vs_reference.py` — dual-pipeline runner + JSON field comparator
- [x] `main_aqsingle/tests/test_parity_vs_reference.py` — pytest wrapper (7 tests)
- [x] Baseline measurement: first 300 rows per pair, all 6 pairs
- [x] `docs/main_aqsingle/PARITY-RESULTS-VS-REFERENCE.md` — results table

#### P1: Baseline Measurement — COMPLETE (Session 96)

- [x] Run P0 harness across all 6 pairs on cold-start npy
- [x] Categorize divergences: alignment (B1/B2) vs logic (B3 state_init/va_counting)
- [x] Top-3 blockers ranked: B1=1407 rows, B2=17 rows, B3=949 field-diffs
- [x] Findings F-002, F-003, F-004, F-005 filed
- [x] `baseline_analysis.py` + `test_baseline_report.py` (12 tests)
- [x] `PARITY-RESULTS-VS-REFERENCE.md` comprehensive update
- [x] Phase report: `PHASE-B37-SESSION-96-REPORT.md`

**Baseline (300 ref rows × 6 pairs):** 269 aligned (14.9%), 24 exact (1.3%).
**Positive control:** peth 19.4% exact at cCycle=None (F-005).

#### P2: Fix Core Divergences — BISSECTION COMPLETE (Session 97)

Priority order (data-driven from P1):

1. **B1 (A-side):** Improve row alignment — aeth 272 no-time missing rows — **PRIMARY REMAINING**
2. ~~**B3 (B-side):** Bisect pbtc `ref=None → ours=Z1`~~ — **CLOSED (F-007)**: state carry-over
   in stored JSON; fresh-engine replay fixes rows 0–3; remaining 122/126 divergences are
   A-side payload (F-006)
3. **B2 (A-side):** Action-string vocabulary (17 rows — minor)

Delivered Session 97:
- [x] `replay_compare.py` + `test_replay_compare.py` (10 tests)
- [x] `analyze_timestamp_overlap()` + `analyze_payload_alignment()` in baseline report
- [x] Findings F-006, F-007 filed; lessons L-176, L-177
- [x] pbtc replay: 0%→3.2% exact; peth 19.4% unchanged (positive control holds)
- [x] Strict alignment (MC_id+MR): 0/300 all pairs — triple-key overstates comparability

**P2 conclusion:** No further B-side code fixes until A-side track-creation parity improves.
Next work is **main_crypto** (B1), not main_aqsingle.

Rules: TDD (test first) · fix impl vs reference · never weaken tests · re-run baseline after each fix.

#### P3: Test Cleanup — COMPLETE (Session 98)

- [x] Fix test_b28_2, test_b28_3 collection errors — shim re-exports feature flags
- [ ] Audit tests referencing `reference_static_data_aqsingle` → update or mark legacy
- [x] `pytest main_aqsingle/tests/ -q` collects cleanly (839 passed, 0 errors)

#### P4: 100% Parity Confirmation

- [ ] All 6 pairs 100% on cold-start comparison
- [ ] `pytest main_aqsingle/tests/ -x -q` — 0 failures, 0 collection errors
- [ ] `python main_aqsingle/tests/integrity_check.py` — PASS
- [ ] `python main_aqsingle/tests/compare_vs_reference.py all` — 100%
- [ ] Phase report: `docs/deployment/phase-reports/PHASE-B37-SESSION-{M}-REPORT.md`

---

## Architecture Note: How Reference Generates AQSingleData

`reference_main_crypto` runs `aqsingle.py` INLINE in `__init__.py`:
- `__init__.py:1834` — captures `globalvar_instances['ShadowSS-AQH'].AQglobal` → `MainSS` slot (note the SWAP)
- `datacollect.py:143` — emits `AQSingleData = aq_single_data.get('MainSS')`
- `datacollect.py:547/661` — attaches `AQSingleData` in tracker/AC/AO rows

`main_aqsingle` replicates this per-row state via `AQSingleEngine.process(tracker_row)`.

---

## Non-Obvious Facts (accumulated)

- AC gate fires BEFORE `_single_story()` computes zone — `cCycle=None` during 11-17h window is CORRECT (L-167)
- `4xn2ndC` always clears `TpPdLnum` in adjacent AQlogicAC row (MCEND reset, L-167)
- `aq_snapshot` has no `TpPdLnum` field (L-168)
- System B parity capped by System A track-creation timing — chase A first (L-155/L-156)
- `aqsingledataaqh` = ALWAYS NULL (source commented out at `__init__.py:1834`)
- `aqsingledata` = `ShadowSS-AQH` instance feeds `MainSS` slot (SWAPPED at line 1834)

---

## Standing Tests (run every session)

```bash
cd /Users/nurdin/Documents/SERVER_OASUS/oasus_dev

# Layer 1: unit / integration
python3.10 -m pytest main_aqsingle/tests/ -x -q

# Layer 2: integrity
python main_aqsingle/tests/integrity_check.py

# Layer 3: parity vs reference_main_crypto (NEW — once P0 harness is built)
python main_aqsingle/tests/compare_vs_reference.py all

# Layer 3 LEGACY (DEPRECATED — warm-EMA, do NOT use for parity claims, F-001)
# python main_aqsingle/tests/compare_output.py all
```

---

## Next 3 Sessions

1. **Session 101** — Re-run A→B pipeline (peth/pbtc) after F-009 AQlogicAC fix; re-measure
2. **Session 102** — A-side strict MC_id alignment — track-creation parity on main_crypto
3. **Session 103** — P4: target 100% triple-key 5-col + AQSingleData on peth/pbtc

---

## Blockers / Deferred

| ID | Description | Dependency |
|----|-------------|------------|
| BLOCK-1 | Cold-start parity harness not yet built | None — P0 priority |
| BLOCK-2 | test_b28_2, test_b28_3 collection errors | Investigation needed |
| BLOCK-3 | compare_output.py still targets warm CSVs | Superseded by P0 harness |
| DEFER-1 | Kafka integration test | After parity achieved |
| DEFER-2 | System C `aq_single_output` schema freeze | After parity achieved |
