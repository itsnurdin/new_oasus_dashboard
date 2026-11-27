# Progress Documentation — `docs/workspace/Progress/` (R15, MANDATORY)

> Shared rule: canonical copy in the hub `new_main_crypto/.claude/rules/`, mirrored into every OASUS repo. The Progress tree
> itself is canonical in the hub `new_main_crypto/docs/workspace/Progress/` (mirrored; edit only in the hub, then sync).
> Established 2026-07-25 at the user's request; paths updated 2026-11-12 for the five-repo layout; the sixth repo `new_oasus_dashboard` keeps its own migration status in its `docs/PROGRESS.md` and `docs/DECISIONS.md` (2026-11-27).

## What this is (and isn't)
`docs/workspace/Progress/` is the **current, granular, always-up-to-date** progress index — one focused file per topic, never
one large dump. It does not replace the archival records:

| Location (under `docs/workspace/`) | Purpose | Update cadence |
|---|---|---|
| `Progress/` | **Living index** — current status per track/system, parity snapshot, decisions/findings lookup, pending items, VM loads | Every session / deployment / migration / refactor / decision |
| `DEPLOYMENT-PLAN.md` | VM `sst` state per trading day, next step, open user decisions | Every VM load or validation result |
| `ECC/PROGRESS.md` | Historical session log (chronological, newest first) | Every session (R8/R11) |
| `REFACTOR-DOCS-AND-REPORTS/` | Point-in-time snapshot (2026-07-05) | Frozen — supersede via `Progress/` |
| `ECC/findings/`, `ECC/DECISIONS.md` | Source-of-truth detail records | Unchanged (R11); `Progress/07`/`08` index them |

## The file set (do not add new top-level files without updating `00-INDEX.md`)
| File | Covers |
|---|---|
| `00-INDEX.md` | Master index + status dashboard — start here (after `../START-HERE.md`) |
| `01-SYSTEM-A-main_crypto-legacy.md` | System A, original track — FROZEN since 2026-06-30 |
| `02-SYSTEM-A-new_main_crypto.md` (+ `02b-*`) | System A, clean-arch track (`new_main_crypto`) |
| `03-SYSTEM-B-main_aqsingle.md` (+ `03b-*`) | System B, proven port (legacy) |
| `04-SYSTEM-B-new_main_aqsingle.md` | System B, locked rewrite (`new_main_aqsingle`) — Single Story changes P13-P19, hardcodes |
| `05-SYSTEM-C-main_aqset.md` | System C legacy Flink design (`new_main_aqset`); the Set Story engine `new_main_aqset_story` is tracked in its own repo docs + `13` |
| `06-PIPELINE-INTEGRATION-AND-DASHBOARD.md` | A->B pipeline wiring, dashboard serving |
| `07-DECISIONS-LOG.md` | Consolidated D-NNN lookup |
| `08-FINDINGS-INDEX.md` (+ `08b-*`) | One-liner index of F-NNN findings |
| `09-PARITY-RESULTS-CURRENT.md` | Current parity snapshot, every number scoped (L-157) |
| `10-NEXT-ACTIONS-AND-PENDING.md` | Open items, blockers, next-session priorities |
| `11-SEPT-2026-LOAD-AND-COMPARE.md` | Sept-2026 data archive, Single Story VM reloads, local-vs-server comparison |
| `12-LOCKED-ENGINE-AND-PROCESS-B-SEPT45-CHECK.md` (+ `12b-*`) | Locked-engine decision; Process-B Sept 4–5 check |
| `13-SERVER-CRYPTO-SET-STORY-SEPT-LOAD.md` | Chronological log of every VM `sst` load / fix (migrations 021-044+) |
| `13b-SST-SET-STORY-LOAD-RUNBOOK.md` | Runbook of the gsheet-era loads (4-7 Sep) — superseded for C loads by `13c` |
| `13c-SST-LOAD-FROM-SYSTEM-C-RUNBOOK.md` | Current runbook: System C output -> guarded migration -> VM (any PC) |
| `14-STANDALONE-REPOS-AND-LAPTOP2.md` | Repo split history (2026-10-27), laptop-2 results, security incident log, 2026-11-12 five-repo layout |

## Update triggers (MANDATORY — not just session-end)
1. **Session end** — update whichever files the session touched.
2. **Deployment / VM load** — `13` (log entry), `../DEPLOYMENT-PLAN.md`, and `06`/`09` when the pipeline or parity changed.
3. **Migration of a track** (renamed, moved, superseded, frozen) — the relevant `01-05` status line and `00-INDEX.md`.
4. **Refactor** — that track's file Timeline section (living summary; R9 phase report for big phases).
5. **Decision** — D-NNN in `ECC/DECISIONS.md` -> a row in `07-DECISIONS-LOG.md` in the same session; Set Story engine
   decisions in `new_main_aqset_story/docs/DECISIONS.md`.

## Granularity rule (do not violate)
Target 300–600 lines per file. If a topic outgrows that, split into `NNb-*.md`, `NNc-*.md` (cross-link both ways) and update
`00-INDEX.md`. Never fold unrelated topics into one file.

## Enforcement
`non-negotiables.md` R15, `session-protocol.md` end table, `workspace-ssot.md` (hub edit + sync).
