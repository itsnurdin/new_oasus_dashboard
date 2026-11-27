# How To Run — System A (main_crypto)

> HISTORICAL / SUPERSEDED (2026-11-12): written for the old Mac oasus_dev layout; current entry points: docs/workspace/START-HERE.md and prompt/NEXT-SESSION-MASTER-PROMPT.md

**Last Updated:** 2026-06-11

---

## Prerequisites

```bash
python3 --version   # 3.10+

# Recommended interpreter (workspace standard):
/Users/nurdin/anaconda3/bin/python --version

# NPY data
ls /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/main_crypto/datastatic/
# Expected: aeth.npy, abtc.npy, peth.npy, pbtc.npy, fxeth.npy, fxbtc.npy
```

---

## 1. Run May 2025 A→B Pipeline (primary)

Generates tracker rows + attaches System B snapshot per row.

```bash
cd /Users/nurdin/Documents/SERVER_OASUS/oasus_dev

# All 6 pairs (parallel subprocesses)
/Users/nurdin/anaconda3/bin/python pipeline_runs/may_2025_A_to_B/run_a_to_b_may2025.py

# Single pair, quiet terminal (logs to file)
/Users/nurdin/anaconda3/bin/python pipeline_runs/may_2025_A_to_B/run_a_to_b_may2025.py --pairs peth --silent

# Debug log window
/Users/nurdin/anaconda3/bin/python pipeline_runs/may_2025_A_to_B/run_a_to_b_may2025.py \
  --pairs peth --log-level DEBUG
```

**Outputs:**

| Artifact | Path |
|----------|------|
| Pipeline CSV | `pipeline_runs/may_2025_A_to_B/rows/{pair}_may2025_rows.csv` |
| Per-pair log | `pipeline_runs/may_2025_A_to_B/logs/{pair}.log` |
| Summary | `pipeline_runs/may_2025_A_to_B/SUMMARY.json` |

---

## 2. Cold-Start 5-Column Parity

Compare pipeline vs reference cold-start CSV (NOT warm production CSVs).

```bash
cd /Users/nurdin/Documents/SERVER_OASUS/oasus_dev

# All pairs summary
/Users/nurdin/anaconda3/bin/python main_crypto/tests/compare_5col_coldstart.py all --limit 300

# Single pair verbose
/Users/nurdin/anaconda3/bin/python main_crypto/tests/compare_5col_coldstart.py peth --limit 300 --verbose
```

**Reference baseline:** `pipeline_runs/may_2025_A_to_B/rows/{pair}_orginal_main.csv`

Regenerate reference (rare — uses legacy orginal_main):

```bash
/Users/nurdin/anaconda3/bin/python pipeline_runs/may_2025_A_to_B/run_orginal_main.py
```

---

## 3. Test Ladder (R12)

```bash
cd /Users/nurdin/Documents/SERVER_OASUS/oasus_dev

# Full unit + integration (109 tests; 108 pass)
/Users/nurdin/anaconda3/bin/python -m pytest main_crypto/tests/ -q \
  --ignore=main_crypto/tests/test_parallel_parity.py

# Stop on first failure
/Users/nurdin/anaconda3/bin/python -m pytest main_crypto/tests/ -x -q \
  --ignore=main_crypto/tests/test_parallel_parity.py

# Single test module
/Users/nurdin/anaconda3/bin/python -m pytest main_crypto/tests/test_f02_rr_pdl_ms_cbs_resolve.py -v
```

---

## 4. Production Launcher (live system)

```bash
cd /Users/nurdin/Documents/SERVER_OASUS/oasus_dev/main_crypto
python run.py
```

Uses async `TradingSystemApp` — separate from May parity pipeline. Requires full deployment config.

---

## 5. PYTHONPATH Notes

Pipeline inserts workspace root:

```python
sys.path.insert(0, str(WORKSPACE_ROOT))
```

Imports use `refactor_crypto.*` shims → `main_crypto.*`. No manual `PYTHONPATH` needed when running from workspace root.

---

## 6. Typical Dev Session

```bash
cd /Users/nurdin/Documents/SERVER_OASUS/oasus_dev

# 1. Edit main_crypto/cycles/processors/tracker/_f02_rr.py (example)

# 2. Re-run affected pair
/Users/nurdin/anaconda3/bin/python pipeline_runs/may_2025_A_to_B/run_a_to_b_may2025.py --pairs peth --silent

# 3. Check parity
/Users/nurdin/anaconda3/bin/python main_crypto/tests/compare_5col_coldstart.py peth --limit 300 --verbose

# 4. Run tests
/Users/nurdin/anaconda3/bin/python -m pytest main_crypto/tests/ -q --ignore=main_crypto/tests/test_parallel_parity.py
```

---

## 7. Dashboard (optional)

```bash
# See DASHBOARD-GUIDE.md for FastAPI + frontend setup
```

---

## 8. Do Not Modify

| Path | Reason |
|------|--------|
| `reference_main_crypto/` | Read-only spec (R13) |
| `reference_static_data_aqsingle/` | Golden warm exports (R3) |

---

## Related

- [INTEGRATION.md](INTEGRATION.md) — A→B boundary
- [PARITY-RESULTS.md](PARITY-RESULTS.md) — current numbers
- [ARCHITECTURE.md](ARCHITECTURE.md) — system design
