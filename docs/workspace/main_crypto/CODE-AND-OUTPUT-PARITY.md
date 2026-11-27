# Code & Output Parity — System A (main_crypto)

> HISTORICAL / SUPERSEDED (2026-11-12): written for the old Mac oasus_dev layout; current entry points: docs/workspace/START-HERE.md and prompt/NEXT-SESSION-MASTER-PROMPT.md

**Last verified:** 2026-06-11  
**Verification commands run:** pipeline + `compare_5col_coldstart.py` + pytest

---

## Executive Answer (Indonesian)

| Pertanyaan | Jawaban |
|------------|---------|
| **Apakah code 100% match dengan reference monolith?** | **Tidak.** Code direfactor ke ~342 modul Python + mixin OOP. Struktur, nama file, dan organisasi berbeda dari `reference_main_crypto/modules/cycles/__init__.py` (~354 KB monolith). |
| **Apakah output 100% match untuk semua pair?** | **Tidak.** Hanya **peth @ limit 300** cold-start yang sudah **300/300 (100%)**. Pair lain (aeth, abtc, pbtc, fxeth, fxbtc) masih jauh di bawah target. |
| **Apakah output peth sudah 100%?** | **Ya** — triple-key alignment **300/300**, 5-col exact **300/300 (100%)** vs `peth_orginal_main.csv`. |

**Kesimpulan:** Behavioral parity untuk pair utama (peth) tercapai pada **5 kolom output**; **code parity line-by-line tidak** — dan itu memang desain refactor (spec = reference, implementasi = main_crypto).

---

## Executive Answer (English)

| Dimension | 100% match? | Evidence |
|-----------|:-----------:|----------|
| **Source code structure** vs `reference_main_crypto` | **No** | Monolith → modular OOP; see [CODE-ARCHITECTURE-COMPARISON.md](CODE-ARCHITECTURE-COMPARISON.md) |
| **Runtime behavior** (all pairs, all rows) | **No** | Only peth cold-start @ 300 rows verified |
| **Output (peth, limit 300, cold-start)** | **Yes** | `compare_5col_coldstart.py` → 300/300 aligned, 300/300 exact |
| **Output columns compared** | Partial by design | `crossnum`, `MR`, `TpPdLnum`, `TpPdLtime` (+ `time` for alignment) |
| **pytest unit/integration** | **108/109 pass** | 1 pre-existing threshold test fails on pbtc (not peth regression) |

---

## Verification Procedure (mandatory)

```bash
cd /Users/nurdin/Documents/SERVER_OASUS/oasus_dev

# 1. Regenerate pipeline output (required before compare — stale CSV gives wrong %)
/Users/nurdin/anaconda3/bin/python pipeline_runs/may_2025_A_to_B/run_a_to_b_may2025.py --pairs peth --silent

# 2. 5-column cold-start parity
/Users/nurdin/anaconda3/bin/python main_crypto/tests/compare_5col_coldstart.py peth --limit 300 --verbose
/Users/nurdin/anaconda3/bin/python main_crypto/tests/compare_5col_coldstart.py all --limit 300

# 3. Test ladder
/Users/nurdin/anaconda3/bin/python -m pytest main_crypto/tests/ -q --ignore=main_crypto/tests/test_parallel_parity.py
```

---

## Latest Results (2026-06-11)

### peth @ limit 300

```
[peth] triple-key 5-col parity
  Aligned : 300/300
  Exact   : 300 (100.0%)
```

### All pairs @ limit 300

| Pair | Triple align | 5-col exact | Notes |
|------|-------------:|------------:|-------|
| **peth** | **100.0%** (300/300) | **100.0%** | ✅ Target met |
| pbtc | 4.0% (12/300) | 58.3% | Early May gap |
| aeth | 0.0% | — | Timestamp/action mismatch from row 0 |
| abtc | 0.0% | — | Same class |
| fxeth | 1.0% | 0.0% | Minimal overlap |
| fxbtc | 0.3% | 0.0% | Minimal overlap |

### pytest

```
108 passed, 1 failed
FAILED test_5col_coldstart.py::test_peth_has_best_a_side_parity
  → pbtc parity_pct 58.3% < 60% threshold (not a peth regression)
```

---

## What “100% Output Match” Means Here

### Compared (cold-start parity)

| Column | Match rule |
|--------|------------|
| Alignment key | `(time, crossnum, action)` triple key |
| `crossnum` | Exact string match on aligned rows |
| `MR` | Exact string match |
| `TpPdLnum` | Exact string match |
| `TpPdLtime` | Exact string match |

### Not compared (by design)

| Item | Finding ID | Reason |
|------|------------|--------|
| `MC_id` UUID values | F-010 | Non-deterministic across runs |
| Full row payload (all 40+ columns) | — | Scope = 5-col parity |
| Warm production CSVs | F-001 | Different from cold-start `orginal_main` |
| Line-by-line Python source | — | Refactor goal is behavioral parity, not clone |

---

## What “100% Code Match” Would Require

Not current goal. Would need:

1. Identical file layout to `reference_main_crypto/`
2. No mixin decomposition, no `refactor_crypto` shim
3. Same global-variable patterns (not `GlobalState` dataclass)

**Current approach:** `reference_main_crypto/` = **read-only spec**; `main_crypto/` = **maintainable port** validated by output parity.

See [CODE-ARCHITECTURE-COMPARISON.md](CODE-ARCHITECTURE-COMPARISON.md) for structural diff.

---

## Session 102 Fixes Enabling peth 300/300

| Fix | ref row | File |
|-----|---------|------|
| C5 phantom guards | 15:46, 17:27 | `magnetic_strategies.py`, `_magroute_*` |
| Duplicate `addCross` removed | 17:47 MR1END | `cycle_engine.py` |
| Mag-F02 RR dual-sentinel resolve | 18:15 | `_f02_rr.py` `_resolve_rr_pdl_ms_cbs` |
| STP-hit C5 when `CBSPdL < MSPdL` | **20:24** | `_magroute_builders.py` `_stp_hit_c5_valid` |

Details: [PARITY-RESULTS.md](PARITY-RESULTS.md)

---

## Related Documents

- [PARITY-RESULTS.md](PARITY-RESULTS.md) — tables and timeline
- [WARM-START-ANALYSIS.md](WARM-START-ANALYSIS.md) — why warm CSV ≠ cold-start
- [CROSS-VERSION-COMPARISON.md](CROSS-VERSION-COMPARISON.md) — multi-version output analysis
