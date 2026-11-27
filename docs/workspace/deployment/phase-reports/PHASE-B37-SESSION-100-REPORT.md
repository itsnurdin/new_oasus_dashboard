# PHASE-B37-SESSION-100-REPORT — Parity Re-Measurement

**Date:** 2026-06-11
**Repos:** main_crypto (A) + main_aqsingle (B)
**Phase:** P4 prep — combined parity assessment
**Result:** SUCCESS — A-side >50% target MET; B-side deferred to track identity

---

## Session 100 Objectives

1. Re-run cold-start parity on all 6 pairs
2. Target peth/pbtc >50%
3. Document combined A+B state

---

## A-Side (System A) — 5-Col Cold-Start

Harness: `compare_5col_coldstart.py --limit 300` (triple-key)

| Pair | Triple align | 5-col exact | Target >50% |
|------|------------:|------------:|:-----------:|
| **peth** | 41.3% | **57.3%** | ✅ MET |
| **pbtc** | 42.0% | **57.1%** | ✅ MET |
| aeth | 3.0% | 11.1% | ❌ B1 blocker |
| abtc | 0.3% | 0.0% | ❌ |
| fxeth | 2.0% | 0.0% | ❌ |
| fxbtc | 1.0% | 0.0% | ❌ |

**Conclusion:** peth/pbtc A-side 5-col target achieved via correct triple-key harness.

---

## B-Side (System B) — AQSingleData Replay

Harness: `replay_compare.py --limit 300` (fresh engine from ref t0)

| Pair | Replay exact | Replay % |
|------|-------------:|---------:|
| peth | 24/124 | 19.4% |
| pbtc | 4/126 | 3.2% |
| others | 0 | 0.0% |

B-side parity remains capped by A-side track payload (F-006): strict MC_id align = 0.

---

## Combined Test Gate

```bash
pytest main_aqsingle/tests/ -q                 # 839 passed, 1 skipped
pytest main_crypto/tests/test_5col_coldstart.py -v  # 12 passed
pytest main_crypto/tests/test_aqlogic_ac_row.py -v    # 3 passed
# Combined workspace run: 854 passed, 1 skipped
python main_crypto/tests/compare_5col_coldstart.py all --limit 300
python main_aqsingle/tests/replay_compare.py all --limit 300
```

---

## Next Work (Session 101+)

1. Re-run pipeline after F-009 → expect AQlogicAC row improvements
2. Chase strict MC_id track-creation parity (main_crypto)
3. P4: 100% triple-key on peth/pbtc (A 5-col + B AQSingleData)
