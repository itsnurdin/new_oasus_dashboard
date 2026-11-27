# aq_system/coordination — Job Orchestration (System C)

**Source:** `main_aqset/aq_system/coordination/`
**Reviewer agent:** `flink-architecture-reviewer` (run after edits here)

| Module | Responsibility |
|--------|----------------|
| `job_coordinator.py` | Main orchestrator — manages all zones/tasks |
| `zone_manager.py` | Zone lifecycle (zone1/2/3 time offsets) |
| `task_manager.py` | Task lifecycle and isolation |
| `health_monitor.py` | Zone/task health checking |
| `failure_handler.py` | Failure detection and recovery (target: 5–15s recovery) |
