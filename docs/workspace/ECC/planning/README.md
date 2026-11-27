# ECC Planning — Per-Repo Roadmaps

> Last verified: 2026-11-12. Part of the OASUS workspace SSOT `docs/workspace/`: canonical in the hub repo `new_main_crypto`,
> mirrored into the other OASUS repos by `tools/workspace/sync_workspace_docs.py` (edit only in the hub). The roadmaps below
> were written for the old layout (`main_crypto/`, `main_aqsingle/`, `main_aqset/`). Current plans: the VM deployment plan
> `../../DEPLOYMENT-PLAN.md`; a repo plan goes here (`{repo}.md`) or into that repo's own `docs/` (R11).

One planning file per primary repo. **MANDATORY:** update the relevant file(s) every session
(via `/checkpoint` or `/end-session`).

| File | Repo | Role |
|------|------|------|
| [main_crypto.md](main_crypto.md) | `main_crypto/` | System A — primary refactor (cycle engine + tracker) |
| [main_aqsingle.md](main_aqsingle.md) | `main_aqsingle/` | System B — AQ Single Story |
| [main_aqset.md](main_aqset.md) | `main_aqset/` | System C — AQ Set Story (Flink) |
| [PLAN-100PCT-5COL-PARITY.md](PLAN-100PCT-5COL-PARITY.md) | `main_crypto/` | System A — 100% faithful refactor + 5-column output match (Session 118) |
| [PLAN-BLOCKER1-CAP-LIFECYCLE.md](PLAN-BLOCKER1-CAP-LIFECYCLE.md) | `main_crypto/` | System A — Blocker #1, full-month gap via cap-lifecycle reconstruction (Session 120) |
| [PLAN-F043-CLUSTER-SESSION.md](PLAN-F043-CLUSTER-SESSION.md) | `main_aqsingle/` | System B — F-043 coupled lock-state cluster (resolved by F-054) |
| [PLAN-GOLD-PROD-FIX-20261120.md](PLAN-GOLD-PROD-FIX-20261120.md) | A / B / C | CURRENT: gold production standard fix track (sessions S1-S15, gates, risks); work packages in `../../AUDIT-2026-11-20-GOLD-PROD-HANDOFF.md` |
| [OPERATOR-DECISIONS-20261120.md](OPERATOR-DECISIONS-20261120.md) | A / B / C | Every operator decision collected in sessions S5 / S10 / S12 (38 open, 5 resolved by default), with options and recommendations |

## Rules

1. Each file holds: current goal, phase checklist, parity targets, blockers, next 3 sessions.
2. Plans are **forward-looking** — session history goes to `../PROGRESS.md`, not here.
3. When a phase completes, check it off here AND create the phase report under
   `docs/deployment/phase-reports/`.
4. Anything discovered that changes the plan → update the file in the same session (no deferral).
