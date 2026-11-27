# Parity Results — Cold-Start 5-Column Comparison

**Last Updated:** 2026-06-11 (Session 102 cont. — peth 300/300 cold-start parity)  
**Test period:** May 2025 NPY cold-start  
**Reference:** `pipeline_runs/may_2025_A_to_B/rows/{pair}_orginal_main.csv`  
**Pipeline:** `pipeline_runs/may_2025_A_to_B/rows/{pair}_may2025_rows.csv`  
**Columns:** `crossnum | MR | TpPdLnum | TpPdLtime` (+ `time` for alignment)

---

## Executive Summary

| Question | Answer |
|----------|--------|
| 100% code match vs reference monolith? | **No** — OOP refactor (~91 files vs single 354KB `__init__.py`) |
| 100% output match all pairs? | **No** |
| 100% output match peth limit 300? | **Yes** — **300/300** aligned |
| 100% exact on aligned peth rows? | **Yes** — **300/300 (100%)** |

---

## Current Results (@ limit 300, triple-key alignment)

**Run date:** 2026-06-11 · Regenerate with:

```bash
python pipeline_runs/may_2025_A_to_B/run_a_to_b_may2025.py
python main_crypto/tests/compare_5col_coldstart.py all --limit 300
```

| Pair | Triple align | 5-col exact | Exact on aligned | Notes |
|------|------------:|------------:|-----------------:|-------|
| **peth** | **100.0%** (300/300) | **100.0%** (300/300) | ✅ | Primary development pair — **cold-start target met** |
| pbtc | 4.0% (12/300) | 58.3% (7/12) | partial | Early May gap |
| aeth | 0.0% (0/300) | — | — | Timestamp/action mismatch from row 0 |
| abtc | 0.0% (0/300) | — | — | Same class of gap |
| fxeth | 1.0% (3/300) | 0.0% | — | Minimal overlap |
| fxbtc | 0.3% (1/300) | 0.0% | — | Minimal overlap |

**Global (triple-aligned rows only):** crossnum **100%**, TpPdLtime **100%**, MR **98.7%**, TpPdLnum **98.4%**.

---

## peth Verified Fixed Rows (Session 102)

| ref[i] | Time | Action | Fix |
|--------|------|--------|-----|
| **298** | 2025-05-05 20:24 | `HITvSTPiv,TPRMS` | `_stp_hit_c5_valid` dual-sentinel STP-hit branch (`CBSPdL < MSPdL`) |
| 296–297 | 20:09–20:12 | STP insert / Nothing | Downstream of 20:06 RR chain |
| 282 | 2025-05-05 18:15 | `HITivSTPiv,TPRMS,toF03STP` | `_resolve_rr_pdl_ms_cbs` dual-sentinel gate |
| 283 | 2025-05-05 18:25 | `Nothing` | Downstream of 282 |
| 284 | 2025-05-05 18:33 | `HITivSTPv,TPRMS` | Downstream of 282 |
| 270–281 | 17:47–18:08 | MR1END / F02 chain | Duplicate addCross removed; Hit-F02 MSPdL guard |

---

## Session 102 Fix Detail — Mag-F02 RR Thresholds

**File:** `main_crypto/cycles/processors/tracker/_f02_rr.py`

When `PdLMag.MSPdL=inf` **and** `PdLMag.CBSPdL=-inf` at 5xn2ndC `F024-52PRd` insert:

1. `MSPdL` ← accumulated `PdLMag.nPdL`
2. `CBSPdL` ← cap-buy anchor from `TpPdL` or sibling MP=0 track

**Guard:** Resolution only when **both** sentinels present — avoids regressions on May 4 STP chains.

**Tests:** `test_f02_rr_pdl_ms_cbs_resolve.py` (4 tests)

---

## Session 102 Fix Detail — STP-hit C5 (ref[298] @ 20:24)

**File:** `main_crypto/cycles/processors/tracker/_magroute_builders.py` — `_stp_hit_c5_valid`

When Mag-F02 dual-sentinel resolve copies finite thresholds onto STP `PdLHit` with **`CBSPdL < MSPdL`**, reference STP-hit at `n_pdl <= p_pdl` treats **pdh_ok** as sufficient even if `n_pdl` is above both floors → route **`HITvSTPiv,TPRMS`**.

**Guard:** Only when both thresholds are finite **and** `CBSPdL < MSPdL` — preserves aligned `HITivSTPiv` rows where `CBSPdL > MSPdL` (e.g. ref[252] @ 13:21) and `HITivSTPv` at ref[284] @ 18:33 (`n_pdl > p_pdl`).

**Tests:** `test_stp_hit_c5_dual_sentinel.py` (3 tests)

---

## Progress Timeline (peth limit 300)

| Session | Aligned | Exact on aligned |
|---------|--------:|-------------------:|
| Start S102 | 293/300 | 293/293 |
| After Phase 1 (C5 phantom) | 293/300 | 293/293 |
| After Phase 2 (17:47 MR1END) | 293/300 | 293/293 |
| After RR threshold (18:15) | **299/300** | **299/299** |
| After STP-hit C5 (20:24) | **300/300** | **300/300** |

---

## Methodology

### Alignment modes

| Mode | Key |
|------|-----|
| **Triple (primary)** | `(time, crossnum, action)` |
| Strict | triple + `MC_id[:8]` + `MR` (0% — F-010 UUID) |
| time+crossnum | fallback for analysis |

### Commands

```bash
# Single pair verbose
python main_crypto/tests/compare_5col_coldstart.py peth --limit 300 --verbose

# All pairs summary table
python main_crypto/tests/compare_5col_coldstart.py all --limit 300

# JSON report
python main_crypto/tests/compare_5col_coldstart.py all --limit 300 --json-out /tmp/parity.json
```

---

## Legacy Warm-CSV Comparison (DEPRECATED — F-001)

Do **not** compare against `reference_static_data_aqsingle/*.csv` for System A cold-start work. Those exports use warm EMA state; parity numbers differ entirely.

See [WARM-START-ANALYSIS.md](WARM-START-ANALYSIS.md).

---

## Machine-Readable Artifacts

| File | Content |
|------|---------|
| [data/parity_summary.csv](data/parity_summary.csv) | Historical version comparison |
| [data/sync_points.csv](data/sync_points.csv) | First sync index per pair |
| `pipeline_runs/may_2025_A_to_B/SUMMARY.json` | Latest pipeline run stats |

---

## Findings Cross-Reference

| ID | Topic |
|----|-------|
| F-001 | Warm CSV not comparable to cold-start |
| F-010 | MC_id UUID not comparable across runs |
| F-006 | Triple key insufficient for full payload parity |

See `docs/ECC/findings/`.
