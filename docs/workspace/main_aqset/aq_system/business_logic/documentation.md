# aq_system/business_logic — Core Trading Logic (System C)

**Source:** `main_aqset/aq_system/business_logic/`
**Reviewer agent:** `aq-logic-reviewer` (run after ANY edit here)

| Subpackage | Responsibility |
|------------|----------------|
| `overlaps/btsp/` | BTSP overlap detection — variants: norm, vgva, aqh, egva, wnv, safe, ghost, isoreg |
| `overlaps/atsp/` | ATSP (advanced) — same variants as BTSP |
| `overlaps/rt_validation/` | RT checks per domain type |
| `priority/` | Priority setup, currency selection, TSP management |
| `interrupts/` | AC, AO, NV interrupt handlers |
| `state_management/` | Global, eGVA, lockout state |
| `counters/` | BTSP/ATSP counters |
| `data_processing/` | Extraction, transformation, validation |
| `shared/` | Shared utilities |

## Hard Business Rules

1. TSP_MANAGER is GLOBAL — one holder for all 6 charts, NOT per-currency
2. Z0 and Z3 always skipped (hardcoded)
3. PreZone (17:00–00:59) only allows eGVA triggers
4. eGVA: `vGVAFlag==True` OR `DomainName=='eGVA'` OR `cCycle=='Z6'`
5. 17:00 reset clears all TSP holder state
6. Composite key isolation — no state cross-contamination between zones/tasks (R6)
