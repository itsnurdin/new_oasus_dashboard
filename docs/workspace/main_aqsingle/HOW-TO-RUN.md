# main_aqsingle — How To Run

> HISTORICAL / SUPERSEDED (2026-11-12): written for the old Mac oasus_dev layout; current entry points: docs/workspace/START-HERE.md and prompt/NEXT-SESSION-MASTER-PROMPT.md

**Last Updated:** 2026-06-11

All commands from workspace root (`/Users/nurdin/Documents/SERVER_OASUS/oasus_dev`).

## 4-Layer Validation (run all before claiming success — R12)

```bash
# Layer 1: Unit tests (839+)
pytest main_aqsingle/tests/ -v

# Layer 2: Integrity check (47 rules)
python main_aqsingle/tests/integrity_check.py

# Layer 3a: Cold-start parity vs reference_main_crypto (PRIMARY — Session 95+)
python main_aqsingle/tests/compare_vs_reference.py aeth
python main_aqsingle/tests/compare_vs_reference.py all --limit 300
pytest main_aqsingle/tests/test_parity_vs_reference.py -v

# Layer 3a.2: Replay-window parity — fresh engine from ref t0 (P2 — Session 97+)
python main_aqsingle/tests/replay_compare.py all --limit 300
pytest main_aqsingle/tests/test_replay_compare.py -v

# Layer 3a.1: P1+P2 baseline report (alignment, payload, replay metrics)
python main_aqsingle/tests/baseline_analysis.py --limit 300
pytest main_aqsingle/tests/test_baseline_report.py -v

# Layer 3b: DEPRECATED — warm-EMA production CSVs (F-001, do not cite for parity)
# python main_aqsingle/tests/compare_output.py aeth

# Layer 4: Cross-repo parity harness (must not regress)
pytest refactor_crypto/tests/test_parallel_parity.py -v
```

## Timestamp Parity Harness

```bash
python main_aqsingle/tests/compare_emission_timestamps.py
```

## Inputs

| Input | Source |
|-------|--------|
| Tracker rows (cold-start testing) | `pipeline_runs/may_2025_A_to_B/rows/{pair}_may2025_full.json` |
| Reference AQSingleData (cold-start) | `pipeline_runs/may_2025_A_to_B/rows/{pair}_orginal_main.csv` |
| Tracker rows (legacy warm CSV) | `reference_static_data_aqsingle/*.csv` — **DEPRECATED baseline (F-001)** |
| Tracker rows (production) | Kafka topic `aq_single_input` (from System A) |
| Spec | `reference_main_crypto/modules/cycles/misc/aqsingle.py` (READ-ONLY) |

## Output

`aqsingledata` per row: cCycle, VA0/VA1/VA2, Xpip, zone flags, AC/AO → Kafka `aq_single_output`.

See `PARITY-RESULTS-VS-REFERENCE.md` for cold-start baseline numbers.
