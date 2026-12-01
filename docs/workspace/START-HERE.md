# OASUS — START HERE (workspace onboarding for every Claude Code session)

> Canonical: hub repo `new_main_crypto/docs/workspace/START-HERE.md`; mirrored into `docs/workspace/` of every OASUS repo
> by `tools/workspace/sync_workspace_docs.py`. Imported (`@docs/workspace/START-HERE.md`) by every repo `CLAUDE.md` and by the
> generated workspace-root `CLAUDE.md`. Last verified 2026-11-13. Keep this file short; details live in the files it links.

## 1. What OASUS is
Crypto trading-analytics pipeline over 6 charts: `peth`, `pbtc` (Polygon ETH/BTC), `fxeth`, `fxbtc` (fx MT5), `aeth`, `abtc`
(amarkets MT5). Data flow:

```
HLOC candles -> A new_main_crypto (cycles, tracker rows)
             -> B new_main_aqsingle (Single Story per chart, 6 CSVs, 99-100 columns)
             -> C new_main_aqset_story (Set Story across the 6 charts, 15-column sst rows (13 + max_cap, max_cap_cum), LOCAL csv)
             -> new_main_dashboard/backend/migrations (SQL) -> VM `oasusserver` Postgres forex.sst -> page "Crypto Set Story"
```
Current work (Nov 2026): validate the Set Story of Sept 2026 day by day (rules = Lucid, examples = gsheet) and load each
validated day into the VM table `sst` ("deployment"). State + next step: `DEPLOYMENT-PLAN.md`.

## 2. Workspace root and the six repos (all required)
The workspace root `<ROOT>` = the folder that holds the six repos side by side. **Its path differs per PC** (never hardcode it;
from inside a repo it is `..`). Registry: `new_main_crypto/tools/workspace/repos.json`.

| Repo (`<ROOT>/...`) | System | Role | GitHub (private) |
|---|---|---|---|
| `new_main_crypto` | A + **HUB** | workspace SSOT (`docs/workspace/`, shared rules, `tools/workspace/`), System A engine, `data_source/` (Sept 2026 inputs, B outputs, hardcode CSVs), `pipeline/` | `itsnurdin/new_main_crypto` |
| `new_main_aqsingle` | B | Single Story engine | `itsnurdin/new_main_aqsingle` |
| `new_main_aqset_story` | C | Set Story engine (current) | `itsnurdin/new_main_aqset_story-` (trailing dash) |
| `new_main_dashboard` | dashboard | React + FastAPI, VM load migrations, audits | `itsnurdin/new_main_dashboard` |
| `new_main_aqset` | C-legacy | Flink design, reference only | `itsnurdin/new_main_aqset` |
| `new_oasus_dashboard` | dashboard-v2 | New dashboard monorepo (`web/` Next.js 16, `api/` Go read-only API, `contracts/`, `deploy/` compose `oasus-v2` on :3001, `docs/`); replaces `new_main_dashboard` step by step (cutover P6; status in its `docs/PROGRESS.md`, `docs/DECISIONS.md`); `sst` migrations stay in `new_main_dashboard` | `itsnurdin/new_oasus_dashboard` |

Workspace docs + shared rules are edited ONLY in the hub and mirrored (`.claude/rules/workspace-ssot.md`).

## 3. First minutes on any PC (in order)
1. `python <ROOT>/new_main_crypto/tools/workspace/bootstrap_workspace.py` (add `--fetch`; `--write-root-claude` once per PC).
   New PC: follow `NEW-PC-SETUP.md` first (clone, Python 3.10, SSH alias, symlinks, Claude setup).
2. Read: this file -> `Progress/00-INDEX.md` -> `DEPLOYMENT-PLAN.md` -> `Progress/10-NEXT-ACTIONS-AND-PENDING.md` ->
   the repo `CLAUDE.md` + its `.claude/rules/` -> `memory/MEMORY.md` (user feedback = binding working style).
3. Pick ONE mode (section 4), say which to the user, then work.
4. End: SSOT updates (`.claude/rules/session-protocol.md` end table), `sync_workspace_docs.py --apply` + `--check`, commit every
   touched repo, push only after the user says so.

## 4. Modes
| Mode | When | Read first | Guard |
|---|---|---|---|
| **1 DEPLOY** | load a validated trading day (or a glossary/label fix) into VM `sst` | `DEPLOYMENT-CHECKLIST.md`, `Progress/13c-SST-LOAD-FROM-SYSTEM-C-RUNBOOK.md` | backup -> dry-run `BEGIN..ROLLBACK` -> user "go" for THIS write -> apply -> verify (R16, R7) |
| **2 VALIDATE** | check a trading day of the Set Story vs gsheet + Lucid (local only) | `DEPLOYMENT-PLAN.md` (day table), `new_main_aqset_story/CLAUDE.md` | no VM write; report every diff with chart + day + time |
| **3 ENGINE CHANGE** | change B or C logic after a user decision | the repo `CLAUDE.md`, `docs/spec/` (C), tests | TDD; full suite green; golden report; never hardcode a glossary |
| **4 HEALTH / READ-ONLY** | inspect VM rows, API, containers | `SERVER-AND-ACCESS.md`, `.claude/rules/server-access.md` | SELECT / GET / `docker ps|logs` only |
| **5 SSOT / DOCS** | docs, rules, memory, hand-off | `.claude/rules/workspace-ssot.md` | edit hub only, sync mirrors |

## 5. Hard rules (full text: `.claude/rules/non-negotiables.md` R1-R17)
- R16: the VM is READ-ONLY. Every write (SQL apply, file, docker) needs the user's fresh, explicit approval for that write;
  "Jangan mengubah script di SERVER". The auto-mode classifier may still block a remote write: then prepare the script and let
  the user run it; verify read-only afterwards.
- R4: no secrets; never open `.env`, keys, credential files; never print passwords. R7: no destructive ops without approval.
- R1: commits carry no Claude attribution; push only with approval. R13: raw A rows / canonical B output are read-only inputs.
- R17: no machine-specific absolute paths in rules, docs, prompts, scripts. Workspace docs live in the hub.
- Logic source = **Lucid** "Copy of Horokono" (doc `7d4d5eba-4df4-4540-b1e5-6b31e9859e7c`); the gsheet holds EXAMPLES. Glossary
  and labels are computed by the engine ("natural, tidak hardcode"); hardcodes exist only as listed CSV rows the user approved.
- Glossary grammar: `<pass|fail> <ACTION> - {tag}` (`.claude/rules/sst-set-story.md`, `main_aqset_story.md`).

## 6. Working style the user expects (from `memory/`)
- The user writes Indonesian; answer in Indonesian, short and concrete.
- Every row / label / diff names the **chart, the trading day (e.g. 8-9 Sep) and date+time** (`memory/feedback-always-chart-and-day-context.md`).
- Show the mapping / preview and ask before any VM write; "nothing hide" - report rows the sheet omits, never drop them.
- Single Story (B) is compared LOCAL vs gsheet only, never vs the VM. Raw A data is never modified.
- Heavy runs (full replays) go to a sub-agent; independent checks run in parallel; validate agent results before acting.

## 7. Where things live
| Need | File (relative to `docs/workspace/` unless a repo is named) |
|---|---|
| Repo internals, contracts, cross-repo file paths, test commands | `WORKSPACE-MAP.md` |
| VM state per day, next step, open decisions | `DEPLOYMENT-PLAN.md` |
| Per-day load gate | `DEPLOYMENT-CHECKLIST.md` |
| Load procedure (exact commands) | `Progress/13c-SST-LOAD-FROM-SYSTEM-C-RUNBOOK.md` |
| Load history (migrations 021-082) | `Progress/13-SERVER-CRYPTO-SET-STORY-SEPT-LOAD.md` |
| Server, SSH alias, DB, API, backups | `SERVER-AND-ACCESS.md` |
| New PC | `NEW-PC-SETUP.md` |
| Starter prompt for a new session | `prompt/NEXT-SESSION-MASTER-PROMPT.md` |
| Memory (feedback + project facts) | `memory/MEMORY.md` |
| Living status / decisions / findings / parity | `Progress/00-INDEX.md` and files `01`-`14` |
| Set Story engine rules + user decisions (AMB flags) | `new_main_aqset_story/docs/DECISIONS.md` (decisions), `new_main_aqset_story/aqset_story/config/thresholds.py` (constants), `new_main_aqset_story/docs/spec/SPEC.md` section (g) (AMB table) |
| Dashboard load tools (generators, audits) | `new_main_dashboard/backend/migrations/` |

## 8. Terms in one line each
Trading day = 17:00 -> 17:00 (UTC), named "D-1 to D" (8-9 Sep = 8 Sep 17:00 .. 9 Sep 16:59). PreZone 17:00-00:59, PostZone
01:00-16:59. `#Set=N` = Nth occurrence of a Set action in the trading day across all 6 charts. Status tokens `#tSP-N`, `eGVA #tSP-N`,
`#iSP`, `#dePrio`, `#isoeGVA`. Stages RT Scan -> RTQ gates -> btSP -> atSP. HC = user hardcode (`single_story_hardcodes.csv` for B,
`single_story_label_hardcodes.csv` for B labels, `set_story_hardcodes.csv` with `scope` counter|label|time|drop for C). AMB-nn = ambiguity default in C `config/thresholds.py`. Sheet blocks
G1..G6 = trading days 4-5 .. 9-10 Sep (golden fixtures `g1..g5`).
