# SESSION PLAN -- OASUS Trading System

## Phase Overview

| Phase | Status | Description |
|-------|--------|-------------|
| Phase 0 | **CURRENT** | ECC Bootstrap - git init, CLAUDE.md, .claude/, docs/ECC/ |
| Phase 1 | Pending | aq_flink_system stabilization - local-test, regression tests |
| Phase 2 | Pending | Refactoring map completion - audit stubs, fill gaps |
| Phase 3 | Pending | Business logic verification - side-by-side comparison |
| Phase 4 | Pending | Integration testing - Flink vs legacy equivalence |
| Phase 5 | Pending | Production readiness - Docker, monitoring, CI/CD |

---

## Phase 0 -- ECC Bootstrap (Current)

**Goal:** Initialize git, create all ECC infrastructure, document all three repos.

**Deliverables:**
- [x] Git init at root with comprehensive .gitignore
- [x] Root CLAUDE.md with workspace overview
- [x] Per-repo CLAUDE.md (aq_flink_system, main_crypto, refactor_crypto)
- [x] .claude/ with settings.json, hooks, commands, agents, rules
- [x] docs/ECC/ state files (ARCHITECTURE, SESSION-PLAN, PROGRESS, DECISIONS, PROMPTS, BOOTSTRAP-REPORT)
- [x] main_crypto/.env.example

**Exit criteria:** All files exist, hooks executable, commands discoverable, agents available.

---

## Phase 1 -- aq_flink_system Stabilization

**Goal:** Get the Flink system reliably running in local-test mode with verified business logic.

**Deliverables:**
- [ ] Run `run_aq_system_full.py` successfully with sample data
- [ ] Verify BTSP detection produces correct results
- [ ] Verify TSP_MANAGER state transitions
- [ ] Verify zone filtering (Z0/Z3 skipped, Z1/Z1.1 allowed)
- [ ] Write regression tests for core business logic
- [ ] Document any bugs or inconsistencies found

**Exit criteria:** Local-test mode runs end-to-end, regression tests pass, BTSP/TSP behavior verified.

**Reference:** `aq_flink_system/documentation/COMPLETE_PROJECT_GUIDE.md`

---

## Phase 2 -- Refactoring Map Completion

**Goal:** Audit every file in refactor_crypto, identify empty stubs, create extraction tracking.

**Deliverables:**
- [ ] Audit all refactor_crypto files for completeness
- [ ] List all 0-byte / stub files
- [ ] Create extraction tracking document with priorities
- [ ] Begin extracting highest-priority stubs (single_engine.py, collection_engine.py)
- [ ] Write tests for each extraction
- [ ] Update ARCHITECTURE.md refactoring map status

**Exit criteria:** Full audit complete, tracking document created, at least 3 stubs filled.

**Reference:** `refactor_crypto/plans/plan_refactor.txt` (370 lines)

---

## Phase 3 -- Business Logic Verification

**Goal:** Run main_crypto and refactor_crypto side by side, verify identical behavior.

**Deliverables:**
- [ ] Create test harness for side-by-side comparison
- [ ] Compare Main HLOC Processing outputs
- [ ] Compare AQ Single Story outputs
- [ ] Compare AQ Set Story outputs
- [ ] Document all behavioral differences
- [ ] Fix refactor_crypto where it diverges

**Exit criteria:** All three processes produce identical outputs in both repos.

---

## Phase 4 -- Integration Testing

**Goal:** Verify aq_flink_system produces equivalent results to main_crypto/aq_system (Spark batch).

**Deliverables:**
- [ ] Wire aq_flink_system to same data sources as main_crypto
- [ ] Run both systems on identical input data
- [ ] Compare output tables row-by-row
- [ ] Measure latency and throughput
- [ ] Document performance characteristics
- [ ] Fix any discrepancies

**Exit criteria:** Flink stream output matches Spark batch output for same inputs.

---

## Phase 5 -- Production Readiness

**Goal:** Prepare the full system for production deployment.

**Deliverables:**
- [ ] Docker Compose for full stack (Flink, Kafka, PostgreSQL)
- [ ] Health check endpoints
- [ ] Monitoring dashboards (Prometheus/Grafana)
- [ ] CI/CD pipeline (GitHub Actions or equivalent)
- [ ] Deployment documentation
- [ ] Runbook for common operations

**Exit criteria:** System deployable via docker compose, monitored, documented.
