# PHASE-B37-SESSION-101-REPORT — F-009 Re-Run + Track Identity

**Date:** 2026-06-11
**Repos:** main_crypto pipeline + harness
**Result:** SUCCESS — 5-col parity 63%; MC_id non-comparable confirmed

---

## Work Completed

1. Re-ran `run_a_to_b_may2025.py --pairs peth pbtc --silent` (22s)
2. Verified F-009 AQlogicAC row shape in new CSVs
3. Re-measured A-side and B-side parity
4. Investigated strict MC_id alignment (F-010)
5. Bisected remaining MR divergences

---

## Parity After Re-Run

### A-side 5-col (triple-key, 300 ref rows)

| Pair | Before | After | Delta |
|------|-------:|------:|------:|
| peth | 57.3% | **63.7%** | +6.4pp |
| pbtc | 57.1% | **62.7%** | +5.6pp |

Field match on triple-aligned rows:

| Field | Before | After |
|-------|-------:|------:|
| TpPdLnum | 77.0% | **87.0%** |
| MR | 66.5% | 66.5% |
| crossnum | 100% | 100% |

### B-side replay (unchanged)

| Pair | Replay % |
|------|---------:|
| peth | 19.4% |
| pbtc | 3.2% |

---

## F-009 Verification

AQlogicAC at `2025-05-02 13:16:00`:
```
MC_id=0e508e73  TpPdLnum=None  _source=AQlogicAC  ✓
```

---

## F-010 — MC_id Not Comparable

- peth ref vs pipe: **0 overlapping MC_id prefixes** (uuid4 per track)
- Reference track `277d866f` never appears in pipeline output
- Strict align = 0% is **expected**, not a failure — remove from parity gates

---

## Remaining MR Gap (peth triple-aligned)

| Reference MR | Pipeline MR | Count |
|-------------|-------------|------:|
| 2 | 1 | 8 |
| 3 | 1 | 6 |
| MR1END | 1 | 5 |
| MR2END | 1 | 4 |

Interpretation: reference track is **ahead** in MR lifecycle at same triple key.
Next session: chase track-creation / MR progression timing (not UUID).

---

## Test Gate

```bash
python pipeline_runs/may_2025_A_to_B/run_a_to_b_may2025.py --pairs peth pbtc --silent
python main_crypto/tests/compare_5col_coldstart.py all --limit 300
pytest main_crypto/tests/test_5col_coldstart.py -v   # 12 passed (≥60% gate)
pytest main_crypto/tests/test_aqlogic_ac_row.py -v   # 3 passed
```

---

## Next Session (102)

1. Chase MR lifecycle offset — why ref MR=2/3 when pipe MR=1 at same triple key
2. Target 80%+ triple-key 5-col on peth/pbtc
3. B-side: expect improvement once A-side MR alignment improves
