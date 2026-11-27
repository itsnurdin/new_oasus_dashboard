# main_aqset — Progress Pointer

Repo-level progress lives in the workspace ECC knowledge base (single source of truth):

- **Session history:** `../ECC/PROGRESS.md`
- **Forward plan:** `../ECC/planning/main_aqset.md`
- **Legacy session log:** `main_aqset/documentation/SESSION_HISTORY.md` (pre-mirror era)

## State (2026-06-10)

- Architecture designed & structured (business_logic, coordination, flink, jobs)
- 5 docker topologies defined; RocksDB state backend planned
- NOT production-ready
- Blockers: System B `aq_single_output` schema freeze; BTSP/ATSP parity vs legacy Spark
