# `docs/workspace/Progress/` - Living progress index (R15)

Last verified: 2026-11-12

## Purpose
Current-state progress files, one focused file per topic (`.claude/rules/progress-docs.md`). Part of the OASUS workspace
SSOT `docs/workspace/`: canonical in the hub repo `new_main_crypto`, mirrored into the other OASUS repos by
`tools/workspace/sync_workspace_docs.py` (edit only in the hub). Inside these files `docs/...` means `docs/workspace/...`;
`main_crypto/`, `reference_*`, `refactor_crypto/` are folders of the old workspace layout, not among the five OASUS repos.

## Contents
| Item | Type | What it is for |
|------|------|----------------|
| `00-INDEX.md` | file | Master index + status dashboard - start here (after `../START-HERE.md`) |
| `01-SYSTEM-A-main_crypto-legacy.md` | file | System A legacy track (frozen) |
| `02-SYSTEM-A-new_main_crypto.md` / `02b-SYSTEM-A-new_main_crypto-may2025-investigation.md` | file | System A clean-arch track (repo `new_main_crypto`) + May-2025 golden-lineage investigation |
| `03-SYSTEM-B-main_aqsingle.md` | file | System B proven port (legacy) |
| `04-SYSTEM-B-new_main_aqsingle.md` | file | System B locked rewrite (repo `new_main_aqsingle`): Single Story changes P8-P19, hardcodes |
| `05-SYSTEM-C-main_aqset.md` | file | System C legacy Flink design (repo `new_main_aqset`) |
| `06-PIPELINE-INTEGRATION-AND-DASHBOARD.md` | file | A->B wiring, `AQ_ENGINE`, replay, dashboard serving |
| `07-DECISIONS-LOG.md` / `08-FINDINGS-INDEX.md` | file | D-NNN and F-NNN lookup indexes |
| `09-PARITY-RESULTS-CURRENT.md` | file | Authoritative parity snapshot (scoped numbers) |
| `10-NEXT-ACTIONS-AND-PENDING.md` | file | Open items, blockers, next priorities |
| `11-SEPT-2026-LOAD-AND-COMPARE.md` | file | Sept-2026 capture, Single Story loads and VM reloads, local-vs-server comparison |
| `12-LOCKED-ENGINE-AND-PROCESS-B-SEPT45-CHECK.md` | file | Locked engine decision + Process-B Sept 4-5 check |
| `12b-SEPT45-LOCAL-VS-VM-TABLE.md` | file | Sept 4-5 table: user list vs local replay vs VM (companion of `12` sections 2/5) |
| `13-SERVER-CRYPTO-SET-STORY-SEPT-LOAD.md` | file | Chronological log of every VM `sst` load / fix (migrations 021-044+) |
| `13b-SST-SET-STORY-LOAD-RUNBOOK.md` | file | Runbook of the gsheet-era loads (4-7 Sep); superseded for System C loads by `13c` |
| `13c-SST-LOAD-FROM-SYSTEM-C-RUNBOOK.md` | file | Current runbook: System C output -> guarded migration -> VM (any PC) |
| `14-STANDALONE-REPOS-AND-LAPTOP2.md` | file | Repo split (2026-10-27), portable Sept pipeline, laptop-2 hand-off, security incident log, five-repo layout |

## How it is used / entry points
- Update the touched file(s) immediately on session end, deployment, migration, refactor or decision (R15); a VM load also
  updates `../DEPLOYMENT-PLAN.md`.

## Conventions
- One focused file per topic, 300-600 lines; split into `NNb-*.md` / `NNc-*.md` and update `00-INDEX.md` when a topic grows.
- Edit only the hub copy (`new_main_crypto/docs/workspace/Progress/`), then run `sync_workspace_docs.py --apply`; edits made
  in a mirror are not synced back.

## Related
- `../ECC/README.md`
- `../../../.claude/rules/progress-docs.md` (shared rule, mirrored)
- Parent: `../README.md`
- Workspace start: `docs/workspace/START-HERE.md`
