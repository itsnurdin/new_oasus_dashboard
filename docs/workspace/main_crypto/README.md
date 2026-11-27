# System A — main_crypto Documentation Hub

> Last verified: 2026-11-12. Part of the OASUS workspace SSOT `docs/workspace/`: canonical in the hub repo `new_main_crypto`,
> mirrored into the other OASUS repos by `tools/workspace/sync_workspace_docs.py` (edit only in the hub). Historical hub of the
> legacy `main_crypto` track (frozen 2026-06-30, `../Progress/01-SYSTEM-A-main_crypto-legacy.md`); its commands and paths are
> those of the old workspace layout (`main_crypto/`, `refactor_crypto/`, `reference_*`, `docs/...` = `docs/workspace/...`).
> The current System A repo is `new_main_crypto` (`../WORKSPACE-MAP.md`).

**Last Updated:** 2026-06-11  
**System:** OASUS Trading — Cycle / HLOC Engine (System A)  
**Code:** `main_crypto/` · **Shim:** `refactor_crypto/` · **Spec:** `reference_main_crypto/` (read-only)

---

## Parity Status (verified 2026-06-11)

**Pertanyaan: Apakah sudah 100% match code dan output?**

| Dimension | Answer |
|-----------|--------|
| **Code = reference monolith line-by-line** | **Tidak** — refactored into ~342 Python modules + mixin composition |
| **Output = reference cold-start CSV (all pairs)** | **Tidak** — hanya **peth** yang 100% @ limit 300 |
| **peth @ limit 300 (primary pair)** | **300/300 aligned · 300/300 exact (100%)** ✅ |
| **Other pairs (aeth/abtc/pbtc/fxeth/fxbtc)** | Low triple-align % — not yet at parity target |

Detail: [CODE-AND-OUTPUT-PARITY.md](CODE-AND-OUTPUT-PARITY.md)

Verify:

```bash
cd /Users/nurdin/Documents/SERVER_OASUS/oasus_dev
/Users/nurdin/anaconda3/bin/python pipeline_runs/may_2025_A_to_B/run_a_to_b_may2025.py --pairs peth --silent
/Users/nurdin/anaconda3/bin/python main_crypto/tests/compare_5col_coldstart.py peth --limit 300 --verbose
/Users/nurdin/anaconda3/bin/python main_crypto/tests/compare_5col_coldstart.py all --limit 300
/Users/nurdin/anaconda3/bin/python -m pytest main_crypto/tests/ -q --ignore=main_crypto/tests/test_parallel_parity.py
```

---

## Start Here

| Document | Description |
|----------|-------------|
| **[SYSTEM-A-COMPLETE-GUIDE.md](SYSTEM-A-COMPLETE-GUIDE.md)** | **Master doc** — architecture, data flow, OOP, variables, scripts, integration |
| [CODE-AND-OUTPUT-PARITY.md](CODE-AND-OUTPUT-PARITY.md) | Code vs output 100% match — explicit answer + verification |
| [HOW-TO-RUN.md](HOW-TO-RUN.md) | Reproduction commands |
| [PARITY-RESULTS.md](PARITY-RESULTS.md) | Current parity tables |

---

## Documentation Index

### Core

| Document | Description |
|----------|-------------|
| [ARCHITECTURE.md](ARCHITECTURE.md) | Layers, OOP design, processor chain, track types |
| [DATA-FLOW.md](DATA-FLOW.md) | End-to-end candle → row flow, mermaid diagram |
| [MODULE-REFERENCE.md](MODULE-REFERENCE.md) | Every module/script and its function |
| [VARIABLES-AND-STATE.md](VARIABLES-AND-STATE.md) | Track dict keys, globals, row columns, action catalog |
| [INTEGRATION.md](INTEGRATION.md) | A→B→C boundaries, refactor_crypto shim, reference repos |

### Domain deep-dives

| Document | Description |
|----------|-------------|
| [cycles/processors/tracker/README.md](cycles/processors/tracker/README.md) | TrackerProcessor mixin decomposition |
| [cycles/processors/documentation.md](cycles/processors/documentation.md) | Processor overview |
| [cycles/state/documentation.md](cycles/state/documentation.md) | Cycle state models |
| [trading/tracking/documentation.md](trading/tracking/documentation.md) | Tracker manager |
| [types_setup/enums/documentation.md](types_setup/enums/documentation.md) | Enums reference |
| [core/engine/description.md](core/engine/description.md) | CycleEngine notes |

### Analysis & tooling

| Document | Description |
|----------|-------------|
| [CODE-ARCHITECTURE-COMPARISON.md](CODE-ARCHITECTURE-COMPARISON.md) | Reference vs refactor structure |
| [CROSS-VERSION-COMPARISON.md](CROSS-VERSION-COMPARISON.md) | Multi-version output comparison |
| [WARM-START-ANALYSIS.md](WARM-START-ANALYSIS.md) | Warm vs cold-start parity (F-001) |
| [DASHBOARD-GUIDE.md](DASHBOARD-GUIDE.md) | Pipeline dashboard |
| [VERSIONS.md](VERSIONS.md) | Pipeline version history |

### Other files and folders here (added 2026-11-12 so the index covers the whole folder)

| Item | Description |
|------|-------------|
| [CLAUDE.md](CLAUDE.md) | Old `refactor_crypto` rules file ("Refactor Crypto - Clean Architecture Rewrite"), historical |
| [OOP-REFACTOR-PLAN.md](OOP-REFACTOR-PLAN.md) · [REFACTOR-SCORECARD.md](REFACTOR-SCORECARD.md) | OOP refactor plan and its scorecard (Session 115) |
| [PHASE-4-FIRST300-STRATEGY.md](PHASE-4-FIRST300-STRATEGY.md) | Phase-4 strategy: first-300-row exact match vs `reference_main_crypto` |
| [REFERENCE-MAIN-CRYPTO2-V2-ENGINE.md](REFERENCE-MAIN-CRYPTO2-V2-ENGINE.md) | `reference_main_crypto2`, the server's production engine (V2) |
| [PLAN-REFERENCE-TO-DASHBOARD2-SERVER.md](PLAN-REFERENCE-TO-DASHBOARD2-SERVER.md) · [MASTER-PROMPT-REFERENCE-TO-DASHBOARD2.md](MASTER-PROMPT-REFERENCE-TO-DASHBOARD2.md) | Plan + historical prompt: reference output to the dashboard2 server |
| [REPO-STRUCTURE.md](REPO-STRUCTURE.md) | Old workspace repo structure (2026-06-15) |
| [usage.MD](usage.MD) | Old run / structure notes for `refactor_crypto` |
| [archive/](archive/README.md) · [prompt/](prompt/README.md) | Archived docs; legacy System A prompts |
| [new_main_crypto/](new_main_crypto/README.md) | Planning suite + port atlas of the System A rewrite `new_main_crypto` |

---

## Quick Architecture

```
main_crypto/          ← SSOT implementation
├── core/engine/      CycleEngine, ProcessingContext
├── cycles/
│   ├── processors/   Status, Cross, Tracker, RowBuilder
│   │   └── tracker/  F02/F03/magroute mixins (Session 93+)
│   ├── state/        GlobalState, CycleStateManager
│   ├── strategies/   MagneticRoute, capacity, C3–C5
│   └── validators/   sling, twin, F02/F03
├── indicators/       cross, MACD, Signal
├── trading/tracking/ tracker singleton
└── types_setup/      enums, SRManager, models

refactor_crypto/      ← shim: from main_crypto.X import Y
pipeline_runs/        ← May 2025 A→B integration runner
```

---

## 5-Column Parity Columns

```
time | crossnum | MR | TpPdLnum | TpPdLtime
```

Alignment: triple key `(time, crossnum, action)` on cold-start reference `{pair}_orginal_main.csv`.

---

## Data Sources

| Item | Path |
|------|------|
| NPY input (May 2025) | `main_crypto/datastatic/{pair}.npy` |
| Reference cold-start CSV | `pipeline_runs/may_2025_A_to_B/rows/{pair}_orginal_main.csv` |
| Pipeline output | `pipeline_runs/may_2025_A_to_B/rows/{pair}_may2025_rows.csv` |
| Warm production CSV (not A parity) | `reference_static_data_aqsingle/*.csv` |

---

## Tests

| Layer | Count | Command |
|-------|------:|---------|
| pytest unit/integration | 109 | `pytest main_crypto/tests/ -q --ignore=main_crypto/tests/test_parallel_parity.py` |
| cold-start parity CLI | — | `python main_crypto/tests/compare_5col_coldstart.py peth --limit 300 --verbose` |

---

## Related Workspace Docs

- `docs/ECC/PROGRESS.md` — session history
- `docs/ECC/planning/main_crypto.md` — current roadmap
- `.claude/rules/main_crypto.md` — agent rules
