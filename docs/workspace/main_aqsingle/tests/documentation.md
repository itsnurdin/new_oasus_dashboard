# tests — 4-Layer Validation (System B)

**Source:** `main_aqsingle/tests/`

| Layer | Entry | What it proves |
|-------|-------|----------------|
| 1 Unit | `pytest main_aqsingle/tests/ -v` | 803+ tests, per-processor TDD suites |
| 2 Integrity | `integrity_check.py` | 47 cross-field integrity rules |
| 3a Parity (cold) | `compare_vs_reference.py {pair\|all}` | Field-by-field vs `reference_main_crypto` cold-start |
| 3a.1 Baseline | `baseline_analysis.py --limit 300` | P1+P2 report (B1/B2/B3, payload, replay) |
| 3a.2 Replay | `replay_compare.py {pair\|all}` | Fresh-engine window replay vs reference (P2) |
| 3b Parity (legacy) | `compare_output.py` | **DEPRECATED** — warm `reference_static_data_aqsingle` (F-001) |
| 4 Harness | `pytest refactor_crypto/tests/test_parallel_parity.py` | Cross-repo regression gate |

Extra:
- `compare_emission_timestamps.py` — timestamp-level parity (aeth May 6–7 slice)
- `test_parity_vs_reference.py` — pytest wrapper for cold-start harness (P0)
- `test_replay_compare.py` — pytest wrapper for replay-window harness (P2, 10 tests)
- `replay_compare.py` — fresh `AQSingleEngine` from reference `t0`; `--strict` adds MC_id+MR

## Rules

- All 4 layers run before any completion claim (R12)
- Parity claims state dataset + row count + command (L-157)
- Never weaken a parity test to make it pass
- Cold-start comparison is the only valid AQSingleData parity baseline (F-001)
