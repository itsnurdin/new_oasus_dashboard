# tests — System C Test Ladder

**Source:** `main_aqset/tests/` + repo-root test scripts

| Layer | Entry | What it proves |
|-------|-------|----------------|
| 1 Unit | `python -m pytest tests/ -x -q` | Unit suites (`tests/unit/`) |
| 2 Integration | `pytest tests/test_end_to_end_pipeline.py -q` | E2E pipeline |
| 3 Domain | `tests/test_btsp_3c_3d_fix.py`, `tests/test_rt_aqh_with_data.py` | BTSP/RT-AQH with data |
| 4 Smoke | `python -m aq_system.main --mode local-test --zone-id zone1 --task main --limit 50` | Live wiring |

Repo-root standalone scripts (legacy): `test_aq_logic.py`, `test_aq_bulk.py`,
`test_e2e_with_sst.py`, `test_with_pg_direct.py` (needs PostgreSQL).

## Rules

- Full ladder before session end if repo touched (R12)
- Parity vs legacy Spark output (`reference_main_crypto/aq_system/`) is the
  acceptance gate for BTSP/ATSP ports (R5)
