# Parity Results — Cold-Start vs reference_main_crypto

> HISTORICAL / SUPERSEDED (2026-11-12): written for the old Mac oasus_dev layout; current entry points: docs/workspace/START-HERE.md and prompt/NEXT-SESSION-MASTER-PROMPT.md

> ## ✅ AUTHORITATIVE GATE (D-007 (b)) — S123 (2026-07-02): full-STATE cold B-vs-monolith = 100% on ALL 6 PAIRS
>
> `test_feed_compare_multipair.py` (flip-corrected + authentic-OA), full row count (9964), per-pair:
> **exact-row 9964/9964 = 100.00%** AND **all ~71 leaf state fields 100%** (`below100={}`) AND **all HARD
> fields 100%** AND **0 engine errors** — for aeth · abtc · peth · pbtc · fxeth · fxbtc. Committed gate =
> **18 passed** (3×6). This is the real "100% System B" (F-062; extends F-054 peth-only to all 6 pairs).
> all-state leaf counts: aeth/abtc/pbtc 697480 · peth 698177 · fxeth 698095 · fxbtc 699732.
> Production engine unchanged (flip = test-only `_MRMC_GATE_TRUTHINESS`, D-007). L2 47/47, L3 peth prod 14/14.
>
> ⚠️ **Two different measures — don't confuse them.** This file documents the OLD cold-start-vs-
> `reference_main_crypto` methodology. The CURRENT System-B parity target (per the full-refactor master
> prompt) is **field-by-field vs the 6 golden CSVs in `reference_static_data_aqsingle/`** via
> `python3.10 main_aqsingle/tests/compare_output.py all` (isolated, bypasses System A's gap — F-035).
>
> **S121 current B-vs-golden parity (exact-row %), after B34 Xpip `inf→None` fix (F-041):**
> aeth **68.4** · abtc **53.1** · peth **55.1** · pbtc **47.8** · fxeth **46.4** · fxbtc **54.2**
> (baseline before B34: 50.1 / 43.6 / 44.6 / 40.1 / 36.4 / 45.7). Full table + next-roots roadmap:
> `docs/main_aqsingle/PLAN-REFACTOR-FULL-AQSINGLE.md` (P0) and `docs/ECC/findings/F-042`.

**Last updated:** 2026-06-20 (Session 121 — added current B-vs-golden banner; cold-start section below unchanged)

## Methodology

| Item | Value |
|------|-------|
| **Baseline** | `reference_main_crypto` cold-start (NOT production CSVs — F-001) |
| **Reference input** | `pipeline_runs/may_2025_A_to_B/rows/{pair}_orginal_main.csv` |
| **Pipeline input** | `pipeline_runs/may_2025_A_to_B/rows/{pair}_may2025_full.json` |
| **Alignment key** | `(time, crossnum, action)` triple |
| **Comparison** | Field-by-field on `AQSingleData` |
| **Row window** | First 300 reference rows per pair |
| **Snapshot harness** | `python main_aqsingle/tests/compare_vs_reference.py all --limit 300` |
| **Replay harness (P2)** | `python main_aqsingle/tests/replay_compare.py all --limit 300` |
| **P1+P2 report** | `python main_aqsingle/tests/baseline_analysis.py --limit 300` |
| **Pytest** | `pytest main_aqsingle/tests/test_baseline_report.py -v` |
| **Replay pytest** | `pytest main_aqsingle/tests/test_replay_compare.py -v` |

**Deprecated:** `compare_output.py` vs `reference_static_data_aqsingle/` — warm EMA (F-001).

---

## Executive Summary

| Metric | Value |
|--------|------:|
| Total reference rows | 1,800 (300 × 6 pairs) |
| Triple-key aligned | 269 (14.9%) |
| Row-exact matches | 24 (1.3% of all ref; 8.9% of aligned) |
| Positive control | **peth: 19.4%** exact on aligned rows |
| Primary blocker | **B1: A-side timestamp gap** (1,407 missing rows) |

**Conclusion (P2 update):** System B logic is verified correct in pre-zone state (F-005).
B3 state carry-over in stored JSON is fixed by fresh-engine replay (F-007: pbtc 0%→3.2%).
Triple-key "aligned" rows carry different tracker payloads — strict MC_id+MR alignment
is 0/300 on all pairs (F-006). **Remaining parity gap is A-side** (B1 timestamp gap +
track identity), not B-side engine logic.

---

## Pair Summary (300 ref rows each)

| Pair | Align % | Aligned | Missing | Row Parity % | Exact | No-Time Missing |
|------|--------:|--------:|--------:|-------------:|------:|----------------:|
| aeth | 3.0% | 9 | 291 | 0.0% | 0 | 272 |
| abtc | 0.3% | 1 | 299 | 0.0% | 0 | 293 |
| **peth** | **41.3%** | **124** | 176 | **19.4%** | **24** | 132 |
| pbtc | 42.0% | 126 | 174 | 0.0% | 0 | 141 |
| fxeth | 2.0% | 6 | 294 | 0.0% | 0 | 284 |
| fxbtc | 1.0% | 3 | 297 | 0.0% | 0 | 285 |

First-row timestamp offset (pipeline vs reference):

| Pair | Reference starts | Pipeline starts |
|------|-----------------|-----------------|
| aeth | 2025-05-01 03:39:00 | 2025-05-01 00:38:00 |
| abtc | 2025-04-30 13:25:00 | 2025-05-01 00:25:00 |
| peth | 2025-05-02 11:34:00 | 2025-05-02 05:08:00 |
| pbtc | 2025-05-02 08:29:00 | 2025-05-02 03:20:00 |

---

## Top-3 Blockers (P1 ranked)

### B1 — A-Side Timestamp Gap (F-002) — PRIMARY

- **Impact:** 1,407 rows (93.5% of all missing)
- **Symptom:** Reference `time` not present in pipeline output at all
- **Root cause:** System A track-creation / emission timing differs from reference (L-155)
- **P2 action:** Chase main_crypto cycle-engine timing on May 2025 data

### B2 — Action-String Vocabulary (F-003) — MINOR

- **Impact:** 17 rows (same time+crossnum, different action text)
- **Examples:** ref=`MagBuy` vs pipe=`wait RMS`; ref=`nothing` vs pipe=`RMS`
- **P2 action:** A-side action-string emission fixes

### B3 — Zone/State Init on Aligned Rows (F-004) — SECONDARY (after B1)

- **Impact:** 949 `state_init` field-diffs on 269 aligned rows
- **Symptom:** Engine `cCycle=Z1`, `GTAtype=GVA-Post` while ref `None/Z3/Z6`
- **Positive control:** peth exact rows all at `cCycle=None` (F-005)
- **P2 action:** Bisect first pbtc aligned row where ref=None → ours=Z1

---

## Global Per-Field Divergence (269 aligned rows, all pairs)

| Field | Diffs | Total | Match % | Category |
|-------|------:|------:|--------:|----------|
| cMC-id | 245 | 269 | 8.9% | lock_ids |
| GTAtype | 237 | 269 | 11.9% | state_init |
| cCycle | 226 | 269 | 16.0% | state_init |
| cMR-id | 224 | 269 | 16.7% | lock_ids |
| vGVAFlag | 217 | 269 | 19.3% | route |
| AQcnt.VA1num | 213 | 269 | 20.8% | va_counting |
| setPrioTimestamp | 213 | 269 | 20.8% | state_init |
| DomainName | 183 | 269 | 32.0% | state_init |
| AQcnt.Xpip | 180 | 269 | 33.1% | va_counting |
| route.type | 161 | 269 | 40.1% | route |

### Category totals

| Category | Field-diffs |
|----------|------------:|
| va_counting | 1,042 |
| state_init | 949 |
| lock_ids | 469 |
| route | 378 |
| mr_flag | 286 |

---

## Relaxed Alignment Experiment

Does loosening the alignment key recover parity?

| Pair | Triple (align/exact) | Time+Crossnum | Time-only |
|------|---------------------|---------------|-----------|
| aeth | 9/0 | 10/0 | 28/0 |
| peth | 124/24 | 132/24 | 168/30 |
| pbtc | 126/0 | 131/0 | 159/0 |

Relaxing alignment adds rows but does **not** fix aeth/pbtc/fx parity — field
divergences persist even when timestamps match.

---

## peth Positive Control (F-005)

24 exact-match rows — all `cCycle=None`, early May 2 track lifecycle:

```
2025-05-02 11:34:00  n2ndC :+2ndC & n1stC: left route
2025-05-02 12:22:00  2xn2ndC  RMS
2025-05-02 13:16:00  2xn1stC  TPRMS,Magbuy
... (21 more)
```

---

## pbtc Divergence Pattern — P2 Resolution (F-007)

### Stored JSON (snapshot comparison): 126 aligned, 0 exact

cCycle confusion on stored snapshots:

| Reference | Ours (stored) | Count |
|-----------|---------------|------:|
| None | Z1 | 42 |
| Z3 | Z1 | 35 |
| Z1.1 | Z1 | 20 |
| Z6 | Z1 | 15 |

**Root cause (rows 0–3):** Pipeline starts at 03:20; engine reaches Z1 via
`VAProcessor.init_ccycle()` before reference window opens at 08:29. Stored JSON
snapshots carry pre-window state.

### Fresh-engine replay: 126 aligned, 4 exact (3.2%)

| Row | Time | ref cCycle | replay cCycle | Result |
|----:|------|------------|---------------|--------|
| 0 | 2025-05-02 08:29:00 | None | None | EXACT |
| 1 | 2025-05-02 08:31:00 | None | None | EXACT |
| 2 | 2025-05-02 08:35:00 | None | None | EXACT |
| 3 | 2025-05-02 08:39:00 | None | None | EXACT |

Remaining 122/126 replay divergences: different `MC_id` / `process_orders` from
A-side tracks (F-006), not B engine bugs.

---

## Timestamp Overlap (ref times in pipeline)

| Pair | Overlap % | Ref unique times | Overlap count |
|------|----------:|-----------------:|--------------:|
| aeth | 9.4% | 212 | 20 |
| abtc | 2.8% | 214 | 6 |
| peth | 56.1% | 214 | 120 |
| pbtc | 55.8% | 206 | 115 |
| fxeth | 4.9% | 206 | 10 |
| fxbtc | 5.5% | 217 | 12 |

Higher overlap (peth/pbtc) correlates with better alignment%; aeth's 9.4% explains
272 no-time missing rows.

---

## Payload Alignment — Strict vs Triple (F-006)

| Pair | Triple aligned | Strict (MC_id+MR) | Strict % | MC_id mismatch |
|------|---------------:|------------------:|---------:|---------------:|
| peth | 124 | 0 | 0.0% | 124 |
| pbtc | 126 | 0 | 0.0% | 126 |
| aeth | 9 | 0 | 0.0% | 9 |
| **All** | **269** | **0** | **0.0%** | **269** |

Triple-key alignment overstates comparability. Every "aligned" row is a different
magnetic track at the same timestamp.

---

## Replay-Window Parity (fresh engine from ref t0)

| Pair | Replay exact | Replay % | Stored JSON % | Delta |
|------|-------------:|---------:|--------------:|------:|
| peth | 24/124 | 19.4% | 19.4% | 0 |
| **pbtc** | **4/126** | **3.2%** | **0.0%** | **+3.2%** |
| aeth | 0/9 | 0.0% | 0.0% | 0 |
| abtc | 0/1 | 0.0% | 0.0% | 0 |
| fxeth | 0/6 | 0.0% | 0.0% | 0 |
| fxbtc | 0/3 | 0.0% | 0.0% | 0 |

---

## Commands

```bash
cd /Users/nurdin/Documents/SERVER_OASUS/oasus_dev

# Pair comparison
python main_aqsingle/tests/compare_vs_reference.py peth --limit 300 --verbose

# Full P1+P2 baseline report (includes replay + payload metrics)
python main_aqsingle/tests/baseline_analysis.py --limit 300
python main_aqsingle/tests/compare_vs_reference.py all --report --limit 300

# P2 replay-window comparison (correct mode for B-side zone bisection)
python main_aqsingle/tests/replay_compare.py all --limit 300
python main_aqsingle/tests/replay_compare.py pbtc --limit 300 --strict

# JSON export
python main_aqsingle/tests/baseline_analysis.py --limit 300 --json-out /tmp/p1_p2_baseline.json

# Tests
pytest main_aqsingle/tests/test_baseline_report.py -v
pytest main_aqsingle/tests/test_replay_compare.py -v
pytest main_aqsingle/tests/test_parity_vs_reference.py -v
```

## Findings Cross-Reference

| ID | Blocker | Summary |
|----|---------|---------|
| F-002 | B1 | A-side timestamp gap |
| F-003 | B2 | Action-string mismatch |
| F-004 | B3 | Zone divergence on aligned rows (partially harness artifact) |
| F-005 | — | peth positive control |
| F-006 | B1 | Triple-key insufficient — MC_id differs on all aligned rows |
| F-007 | B3 | Fresh-engine replay fixes pbtc state carry-over |

## A-Side 5-Col Parity (Sessions 99–100, F-008)

Harness: `python main_crypto/tests/compare_5col_coldstart.py all --limit 300`

| Pair | Triple align | 5-col exact | Status |
|------|------------:|------------:|--------|
| **peth** | 41.3% | **63.7%** | ✅ Session 101 (+6.4pp F-009) |
| **pbtc** | 42.0% | **62.7%** | ✅ Session 101 (+5.6pp F-009) |
| aeth | 3.0% | 11.1% | B1 blocker |

crossnum matches 100% on triple-aligned rows; MR/TpPdLnum gaps from MC_id track drift.

---

## Combined A+B Summary (Session 100)

| Layer | peth | pbtc | Harness |
|-------|-----:|-----:|---------|
| A 5-col (triple-key) | 57.3% | 57.1% | `compare_5col_coldstart.py` |
| B AQSingleData (replay) | 19.4% | 3.2% | `replay_compare.py` |
| Strict MC_id+MR | 0% | 0% | both harnesses |

---

## Next Session (101+)

1. **Pipeline re-run** after F-009 AQlogicAC fix
2. **Track-creation parity** — strict MC_id alignment on main_crypto
3. **P4:** 100% triple-key on peth/pbtc (A + B layers)
