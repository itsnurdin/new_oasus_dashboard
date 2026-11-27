# new_main_crypto — Refactor Planning Suite (index)

> Last verified: 2026-11-12. Part of the OASUS workspace SSOT `docs/workspace/`: canonical in the hub repo `new_main_crypto`,
> mirrored into the other OASUS repos by `tools/workspace/sync_workspace_docs.py` (edit only in the hub). Historical planning
> suite of the System A rewrite (P0-P12 complete, written in the old workspace layout); current status
> `../../Progress/02-SYSTEM-A-new_main_crypto.md`, current commit/push rule R1 in `.claude/rules/non-negotiables.md`.

Comprehensive plan to refactor `reference_main_crypto2/` (the SERVER's production System-A engine) into a
clean-architecture package `new_main_crypto/`, with **100% System-A coverage (excluding the inline AQ/single
block)** and **output identical to the spec on June-2026 static data (modulo uuid `mc_id`)** for all 6 pairs.

> ⚠ **Commit & push to the repo are MANUAL by the user only** — no agent/CI auto-commit, no auto-push, no hooks.

## Read in this order
| File | What |
|---|---|
| [CLAUDE.md](./CLAUDE.md) | Rules + non-obvious facts + single-exclusion + dead-code (read first) |
| [ARCHITECTURE.md](./ARCHITECTURE.md) | Target clean layout, ports, output contract, determinism |
| [PLAN-REFACTOR.md](./PLAN-REFACTOR.md) | 13 phases (P0–P12), checklist, scoring rubric, gate thresholds |
| [MASTER-PROMPT-REFACTOR.md](./MASTER-PROMPT-REFACTOR.md) | Self-contained prompt to run the refactor in a FRESH session |
| [DEPLOYMENT.md](./DEPLOYMENT.md) | Run static, parity gate, dashboard publish (local + server) |
| [PROGRESS.md](./PROGRESS.md) | Phase status board + session log |
| [DECISIONS.md](./DECISIONS.md) | D-NNN architecture/scope decisions |
| [LESSONS-LEARNED.md](./LESSONS-LEARNED.md) | L-NNN faithful-port traps & risks |
| [TROUBLESHOOTING.md](./TROUBLESHOOTING.md) | error → exact fix |
| [atlas/](./atlas/README.md) | Port specifications per reference region, written before each port (+ `atlas/aq/` for the inline AQ pass) |

## TL;DR
- **Status: COMPLETE — P0–P12. CORE-9 = 100%/6 pairs. Full-CSV 0 cell-diff (modulo uuid).**
- **Spec:** `reference_main_crypto2/modules/cycles/__init__.py` (4667 lines) + main1/main2 — **READ-ONLY**.
- **Exclude (System B — CORE scope):** inline AQ pass `__init__.py:3468–4106` + helpers `143–265` + AQlogic
  table branch `1900–1926` + AQfn `C4Buy.py:423–461`. Keep `MRCEnd` (dual-use) + tracker emission + Transferdata feed.
- **P12 A+B assembler (D-012):** re-includes the inline AQ pass as a faithful port in `new_main_crypto/aq/`
  (`aq_pass.py`, `aqfn.py`, `emission.py`) to achieve full golden-OUTPUT parity. Golden rows in `rows_june_v2/`
  are System-B-seeded (F-060); System-A-only emits 0 rows for AQlogic positions. D-012 OVERRIDES G3's
  exclusion for the output-assembly step; CORE-9 (the System-A behavioral gate) is unaffected.
- **Dead (never port):** `old_core1/2`, `percent/`, `twin1/2`, `cycles/variables.py`(top), `news.py`, `secondary_indicators.py`.
- **Parity gate:** `python3.10 new_main_crypto/harness/score_parity.py aeth abtc peth pbtc fxeth fxbtc` →
  row_exact 100% · per-col 100% · MC_id structural check (8-hex) · extra_rows 0, all 6 pairs (mc_id uuid excluded, D-009).
- **Flow gate (minute-by-minute):** `trace_flow.py` shows **0 diverging candles** — every route logic
  (Magroute branches, F02/F03, cap, sling, MRCEnd, OrderBook) identical at every minute, not just the output rows (PLAN §3.5).
- **Poly note:** peth/pbtc differ from amarkets/fx — must be fed DESCENDING (engine reverses `[::-1]`); already
  fixed once for the V2 server load (PLAN §3.6 / L-006).
- **Load target:** the new output goes to **`localhost:3000` ONLY** during the refactor — NOT the production server.
- **Golden ref:** `pipeline_runs/may_2025_A_to_B/rows_june_v2/{pair}_V5_maincrypto.csv` (frozen in P0).
- **Orchestration:** dynamic workflows; **Sonnet subagents for light/parallel work**; heavier reasoning on main model.

Source analysis: dynamic workflow `wf_4f573c19-305` (6 agents incl. 5 Sonnet analysts + architect synthesis), 2026-06-27.
