# 00 — Progress Index & Status Dashboard

> **Current state (2026-12-04) — read first.** Workspace = six sibling repos in a root folder that differs per PC; hub
> `new_main_crypto` owns this tree (mirrored into every repo). Onboarding: `../START-HERE.md`. Deployment = System C
> (`new_main_aqset_story`) Set Story rows loaded into the VM table `sst`: the whole September 2026 window is loaded from C
> (last row load = migration 086, 2026-12-04: whole Sept month replaced from C on the new canonical B (897 -> 876 rows), then 087 Max CAP backfill (36 rows, 9 InV); Pipeline Data reload #27 the same day, then reload #28 (B P29 / D-13, abtc + aeth, no `sst` migration, `sst` unchanged at 1146); migrations 080-082 added the table `candles_m1` and the `sst` columns `max_cap` / `max_cap_cum`; `sst` = 1146 rows; 085 = `candles_m1.spread` (2026-12-02), next migration 088; open: the operator's visual check and the `compare_vm_sept.py` BASE / login, `10` V-5 / V-6). The current VM state is stated only in
> `../DEPLOYMENT-PLAN.md` section 2 (never restated here; the 2026-11-13 figures 1538 / next 047 were superseded). Paths `docs/Progress/`, `docs/ECC/` in older text below mean `docs/workspace/Progress/`,
> `docs/workspace/ECC/` today.

> **2026-12-13 (gold-prod live program, read with the note above):** P1 foundation done locally in A / B / C / D (nothing
> pushed, nothing applied); program, gates and runbooks: `../deployment/PROGRAM-GOLD-PROD-LIVE.md`; next VM step = sst
> migration 108 PREPARED, NOT APPLIED (`../DEPLOYMENT-PLAN.md` top entry). Observation 2026-12-13 08:38 ET (read-only):
> legacy `crypto_live` is `Up` again (started 05:40:44 ET) although D-31 records it stopped; operator gate G0.

> **2026-12-14 (gold-prod P3, read with the notes above):** G0..G3 answered (D-39..D-42); 108, DB P0/P1, P1_012 and
> **P3 live (D-43) LIVE 2026-12-13 16:18 ET:** worker `oasus-live` v0.1.0 + api/web v0.1.28, `live_serving` on; /set-story shows TD 12-13 Dec as LIVE provisional (pbtc, abtc; ETH held on SR edge, fx down INC-004). Log: `deployment/P3-LIVE-DESIGN.md` section 12.
> P3_030 applied on 2026-12-13 (P3_030: UNVERIFIED on the VM by the hub refresh, see the PGP header). D-43 (operator 2026-12-13): start P3 now and show realtime live rows at /set-story before
> the P4 shadow. Design: `../deployment/P3-LIVE-DESIGN.md` (revision 2); program status: `../deployment/PROGRAM-GOLD-PROD-LIVE.md`;
> open items: `10-NEXT-ACTIONS-AND-PENDING.md` P3 block.

> This is the living, granular progress-tracking set for the OASUS workspace, established
> 2026-07-25 at the user's request (see `.claude/rules/progress-docs.md`, R15). Every file below is a
> focused, single-topic document — none is a dump. Update the relevant file(s) immediately on every
> session, deployment, migration, refactor, or decision (see "How to keep this current" below).
>
> This set is **additive**, not a replacement: `docs/ECC/PROGRESS.md` keeps the chronological session-by-session
> log; `docs/REFACTOR-DOCS-AND-REPORTS/` remains a frozen, council-audited snapshot dated 2026-07-05;
> `docs/ECC/findings/` and `docs/ECC/DECISIONS.md` remain the full-text source-of-truth records. `docs/Progress/`
> is the **current-state view** layered on top of all of them.

## Status Dashboard

| # | File | Track / Topic | Status | Last updated |
|---|------|----------------|--------|--------------|
| 01 | [SYSTEM-A-main_crypto-legacy](01-SYSTEM-A-main_crypto-legacy.md) | System A — `main_crypto` vs `reference_main_crypto` (ref1) | 🔴 **FROZEN/superseded** since 2026-06-30 | 2026-07-25 |
| 02 | [SYSTEM-A-new_main_crypto](02-SYSTEM-A-new_main_crypto.md) | System A — `new_main_crypto` vs `reference_main_crypto2` (ref2) | 🟢 **ACTIVE** — primary System-A effort | 2026-07-25 |
| 02b | [new_main_crypto May-2025 investigation](02b-SYSTEM-A-new_main_crypto-may2025-investigation.md) | Companion deep-dive: F-059→F-079 golden-lineage saga | 🟢 CLOSED/ground-truthed | 2026-07-25 |
| 03 | [SYSTEM-B-main_aqsingle](03-SYSTEM-B-main_aqsingle.md) | System B — `main_aqsingle` (proven port) vs ref1 `aqsingle.py` | 🟢 **ACTIVE** — production default engine | 2026-07-25 |
| 04 | [SYSTEM-B-new_main_aqsingle](04-SYSTEM-B-new_main_aqsingle.md) | System B — `new_main_aqsingle` (locked engine; Single Story P13-P19, hardcodes) | 🟢 **ACTIVE** — locked B; Sept Single Story changes logged (latest: P29 / D-13) | 2026-12-04 |
| 05 | [SYSTEM-C-main_aqset](05-SYSTEM-C-main_aqset.md) | System C legacy — `new_main_aqset` (Flink design) | ⚪ Reference only; the Set Story engine is `new_main_aqset_story` (own repo docs + file 13) | 2026-07-25 |
| 06 | [PIPELINE-INTEGRATION-AND-DASHBOARD](06-PIPELINE-INTEGRATION-AND-DASHBOARD.md) | A→B pipe wiring, `AQ_ENGINE` toggle, `replay_A_into_B`, dashboard serving | 🟢 **ACTIVE** — May-2025 hybrid confirmed live on `:3000` (re-verified 2026-07-26) | 2026-07-26 |
| 07 | [DECISIONS-LOG](07-DECISIONS-LOG.md) | Consolidated D-NNN (workspace + new_main_crypto namespaces) | 🟢 Live lookup table (latest: D-43) | 2026-12-14 |
| 08 | [FINDINGS-INDEX](08-FINDINGS-INDEX.md) | One-liner index of all F-NNN findings (78/78 indexed) | 🟢 Live lookup table | 2026-07-25 |
| 09 | [PARITY-RESULTS-CURRENT](09-PARITY-RESULTS-CURRENT.md) | Authoritative current parity snapshot, all 5 tracks, gate-vs-diagnostic | 🟢 Live snapshot | 2026-07-25 |
| 10 | [NEXT-ACTIONS-AND-PENDING](10-NEXT-ACTIONS-AND-PENDING.md) | Open items, blockers, stale-doc flags | 🟢 Live checklist | 2026-12-04 |
| 11 | [SEPT-2026-LOAD-AND-COMPARE](11-SEPT-2026-LOAD-AND-COMPARE.md) | Sept-2026 data capture, server+local 3-way load, comparison | 🟢 DONE 2026-10-10 | 2026-10-10 |
| 12 | [LOCKED-ENGINE-AND-PROCESS-B-SEPT45-CHECK](12-LOCKED-ENGINE-AND-PROCESS-B-SEPT45-CHECK.md) | **LOCKED: new_main_crypto + new_main_aqsingle**; similarity vs legacy; Process-B Sept 4–5 check | 🟢 superseded by 04 (P15) + `compare_all_sept.py` (status pointer 2026-10-28) | 2026-10-28 |
| 12b | [SEPT45-LOCAL-VS-VM-TABLE](12b-SEPT45-LOCAL-VS-VM-TABLE.md) | Sept 4–5 local vs VM comparison table | 🟢 reference | 2026-10-28 |
| 13 | [SERVER-CRYPTO-SET-STORY-SEPT-LOAD](13-SERVER-CRYPTO-SET-STORY-SEPT-LOAD.md) | VM `sst` load log: 4-7 Sep gsheet loads (021-026), B-script month (025-028), System C days 5-6 / 6-7 / 7-8 Sep (029-046) | 🟢 log through migration 079 (2026-11-29); current state: DEPLOYMENT-PLAN section 2 | 2026-11-29 |
| 13b | [SST-SET-STORY-LOAD-RUNBOOK](13b-SST-SET-STORY-LOAD-RUNBOOK.md) | Runbook of the gsheet-era loads (4-7 Sep) | ⚪ superseded for C loads by 13c | 2026-10-28 |
| 13c | [SST-LOAD-FROM-SYSTEM-C-RUNBOOK](13c-SST-LOAD-FROM-SYSTEM-C-RUNBOOK.md) | Current runbook: C output -> `gen_sst_from_c.py` -> backup -> dry-run -> go -> apply -> verify (any PC) | 🟢 current | 2026-11-12 |
| 14 | [STANDALONE-REPOS-AND-LAPTOP2](14-STANDALONE-REPOS-AND-LAPTOP2.md) | Repo split history (2026-10-27), laptop-2 results, security incident log, 2026-11-12 five-repo layout + hub | 🟡 key rotation still open (user) | 2026-11-12 |
| 15 | [OCT-2026-LOCAL-DATA](15-OCT-2026-LOCAL-DATA.md) | Oct 2026 local HLOC + spread archive, validation findings (fx server history, amarkets DST), reload commands, candles_m1 plan; sections 7-11 decision batches 2026-12-08 / 09 (applied on the VM), section 12 fx candle holes + live-log validation | 🟢 DONE locally 2026-12-05; section 12 open (hardcode content) | 2026-12-09 |
| 16 | [NOV-2026-LOCAL-DATA](16-NOV-2026-LOCAL-DATA.md) | Nov 2026 local HLOC + spread archive (TD 11-02..11-30, ET = EST, cold start + TD 11-01 pill), A / B / C rows, `candles_m1` Nov and `sst` migration 104 PREPARED (not applied), reload commands, runbook order + guard md5s | 🟡 PREPARED, VM steps need the operator's go | 2026-12-11 |

Workspace-level docs next to this folder: `../START-HERE.md` (onboarding), `../WORKSPACE-MAP.md`, `../DEPLOYMENT-PLAN.md`,
`../DEPLOYMENT-CHECKLIST.md`, `../SERVER-AND-ACCESS.md`, `../NEW-PC-SETUP.md`, `../memory/MEMORY.md`,
`../prompt/NEXT-SESSION-MASTER-PROMPT.md`.

## One-paragraph orientation (if you read nothing else)

This workspace refactors **two** legacy monoliths (`reference_main_crypto` = ref1, 4247 lines, standalone
`aqsingle.py`; `reference_main_crypto2` = ref2, 4667 lines, inline AQ — 66.9% similar to each other, NOT
interchangeable) into **four** packages across **three** systems. System A has two competing tracks:
`main_crypto` (vs ref1, now **frozen**, ~87-98%/pair 5-col parity, crossnum 100%) and `new_main_crypto`
(vs ref2, **active**, 100%/6 pairs byte-exact on June, May byte-identical after a poly-ordering fix that is
still **uncommitted on disk**). System B also has two tracks: `main_aqsingle` (proven port, **100%/6 pairs**
cold-oracle vs the ref1 monolith, production default) and `new_main_aqsingle` (from-scratch independent
rewrite, **also 100%/6 pairs**, Definition-of-Done met 2026-07-04/05, more monolith-faithful than the proven
port on one axis — no F-052 flip needed). System C (`main_aqset`, Flink) has been dormant since 2026-06-10.
A pipeline-integration + dashboard layer (file 06) lets any A-track feed any B-track and serve the result to
`localhost:3000` for visualization — but cross-lineage combinations (e.g. `new_main_crypto` A + `main_aqsingle`
B) are explicitly **hybrids that match no single golden reference**, not parity-gated pipelines.

## Resolved: May-2025 rerun + dashboard (was "in flight" as of 2026-07-25, now confirmed twice)

The `new_main_crypto` + `new_main_aqsingle` May-2025 rerun → `localhost:3000` reload completed and was
independently **re-verified on two separate days** (2026-07-25, then again 2026-07-26 after the prior day's
background dashboard processes had died) — both runs reproduced identical row counts (16190 total, see
`docs/Progress/06-PIPELINE-INTEGRATION-AND-DASHBOARD.md` §5). **Operational lesson now on record:** the
`dashboard/` backend/frontend are plain background shell processes and do **not** survive a session
boundary — expect to restart them (cheap, ~1 minute, procedure in file 06) any time `:3000` is needed again
after a break. The still-open item is unrelated to the dashboard: the F-077 poly-ordering fix in
`new_main_crypto/` remains uncommitted on disk (see `10-NEXT-ACTIONS-AND-PENDING.md`).

## How to keep this current (R15 — mandatory, see `.claude/rules/progress-docs.md`)

- **Session end** → update whichever `01`-`06` files this session touched, plus `10` if anything new is
  pending or resolved.
- **Deployment** (dashboard reload, pipeline rerun, new service) → update `06` and `09`.
- **Migration** (a track renamed/moved/frozen/superseded) → update that track's `01`-`05` file's status
  line AND this dashboard table.
- **Refactor** (a phase/session completes) → update that track's file's Timeline section.
- **Decision** (new D-NNN anywhere) → append a row to `07` in the same session it's made.
- **New finding** (new F-NNN anywhere) → append a row to `08` in the same session it's made.
- **Granularity** — never let any file here exceed ~600 lines; split into `NNb-*.md` (as already done for
  `02b`) rather than letting one file grow unboundedly, and update this table when you do.

## Relationship to other knowledge bases (don't duplicate, cross-link instead)

| If you want... | Go to |
|---|---|
| The full chronological session log (what happened, in order, session by session) | `docs/ECC/PROGRESS.md` |
| The full text of a specific finding or decision | `docs/ECC/findings/F-NNN-*.md`, `docs/ECC/DECISIONS.md` |
| A frozen, council-audited comprehensive snapshot (dated 2026-07-05) | `docs/REFACTOR-DOCS-AND-REPORTS/00-INDEX.md` |
| Per-repo test ladders / non-obvious repo facts | `.claude/rules/testing.md`, `.claude/rules/{main_crypto,main_aqsingle,main_aqset_story,main_aqset}.md` |
| Non-negotiable workspace rules (R1-R17) | `.claude/rules/non-negotiables.md` |
| Hub / mirror protocol, generic paths | `.claude/rules/workspace-ssot.md` |
