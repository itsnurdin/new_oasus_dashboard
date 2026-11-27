# PLAN - gold production standard for A / B / C (fix track from the audit of 2026-11-20)

> Canonical in the hub `new_main_crypto/docs/workspace/ECC/planning/` (mirrored). Planning view of the work in
> `docs/workspace/AUDIT-2026-11-20-GOLD-PROD-HANDOFF.md`, which holds the **what**: findings, work packages, acceptance criteria
> and the decision queue. This file holds the **how and when**: session split, dependencies, gates, risks and done criteria.
> Session prompt: `docs/workspace/prompt/PROMPT-GOLD-PROD-FIX-SESSION.md`.
> Master prompt for another PC (pull + sync first, full context and paths): `docs/workspace/prompt/MASTER-PROMPT-GOLD-PROD-FIX-ANY-PC.md`.
> Findings detail: C `docs/reports/code_quality_and_logic_audit_20261120.md` (quality) and
> C `docs/reports/logic_findings_detail_20261120.md` (logic).

## 1. Goal and scope

| Repo | Grade now | Target | Behaviour change allowed |
|---|---|---|---|
| A `new_main_crypto` | D+ | B+ (G1-G10 met; god functions split behind the gate) | none: the B CSVs are byte-identical |
| B `new_main_aqsingle` | C+ | A- (G1-G11; typed state, RuleConfig, rule tables) | none: the B CSVs are byte-identical |
| C `new_main_aqset_story` | B+ | A (G1-G11; mypy 0; every feed input has a writer) | only Wave 2 producers, row by row, after a user decision and an AMB entry |

Out of scope: rewriting into another language, changing the dashboard, any VM write that is not a C row change approved in Wave 2.

## 2. Baseline (2026-11-20, measure again at the start of every session)

| Item | Value | Command |
|---|---|---|
| C tests | 3707 passed, coverage 98% | `python3.10 -m pytest tests -p no:cacheprovider -o addopts="" -q` |
| C mypy | 104 errors in 27 files | `python3.10 -m mypy aqset_story` |
| C month | 897 rows = VM (sst 1167), `out/c_sept_full.csv` | month run 2026-08-31 17:00 .. 2026-09-30 16:59 |
| B tests | 177 passed / 2663 skipped (oracle repos absent) | `python3.10 -m pytest tests -q -p no:cacheprovider` |
| B mypy | 20 errors in 5 files | `python3.10 -m mypy aq --ignore-missing-imports` (from the package dir) |
| A tests | 456 passed / 119 skipped | `python3.10 -m pytest tests/ -q` |
| A mypy | 26 errors in 8 files | `python3.10 -m mypy new_main_crypto` |
| B output gate | `data_source/rows_sept_nmc_newaq_full_B/` (6 CSVs) | `gen_full_columns_csv.py --out <tmp>` then `diff -r` |
| Next VM migration | 066 | `new_main_dashboard/backend/migrations/README.md` |

## 3. Dependency graph

```
Wave 0 (tooling A/B/C) ──► Wave 1 (C quality) ──► C-Q6 writer test ──► Wave 2 (C producers, one at a time)
        │                         │                                        ▲
        │                         └──► Wave 2b (C clear code fixes)        │ user decisions D-1, D-3, D-4, D-7, D-8
        ├──► Wave 3 (B): B-W1 ► B-W2 ► B-W3 ► B-W4 ► B-W5..B-W11
        └──► Wave 4 (A): A-W1 ► A-W2 ► A-W3 (needs D-11) ► A-W4 ► A-W5..A-W10
```

- Wave 2 waits for C-Q6, because the writer test shows each producer turning its `KNOWN_UNWRITTEN` entry off.
- Change B (Wave 3) before A (Wave 4): the B gate regenerates through A, so a stable A keeps the B diff readable.
- Wave 3 and Wave 4 never change rows. When a diff appears, revert and investigate. Never "accept" a B or A row change.

## 4. Session split (one session = one row; each ends green, committed and pushed)

| S | Scope | Main work packages | Gate at the end | Models |
|---|---|---|---|---|
| S1 | Tooling in all repos | W0-1..W0-5 | ruff 0 (with ignore list), mypy within baseline, all tests as baseline, CI green | Sonnet for config, Haiku for checks |
| S2 | C types | C-Q1 (mypy 104 → 0 in batches), C-Q3 | mypy 0 on `state/`, `contract/`, `engine/`; month byte-identical | Sonnet |
| S3 | C structure | C-Q2, C-Q4, C-Q5, C-Q9, C-Q10, C-Q11 | month byte-identical; no function over 50 lines | Sonnet |
| S4 | C completeness + performance | C-Q6 (rule coverage + writer test), C-Q7 (per-minute index + benchmark), C-Q12 (hypothesis) | writer test lists the known unwritten inputs; month faster and identical | Sonnet |
| S5 | C latent code fixes | C-F1..C-F6 (Wave 2b), C-Q8 | month byte-identical (otherwise stop and report) | Sonnet |
| S6 | C producers I | C-L1 (`va0_valid` + D-1), C-L5 (`fra_kind`), C-L7 FSP-F1 part | month diff per row, sheet check, user "go", AMB, migration 066+ | Opus for Lucid reading, Sonnet for the run |
| S7 | C producers II | C-L2 (`btsp_rivals`), C-L3 (tie-break times) | same as S6 | same |
| S8 | C producers III | C-L4 (VA2 RT validity), C-L6 (FrA-xPip rescan, with D10), C-L8, C-L9 | same as S6; `KNOWN_UNWRITTEN` empty | same |
| S9 | B correctness + config | B-W1, B-W2, B-W3, B-W4 | B CSVs byte-identical; mypy 0 | Sonnet |
| S10 | B structure | B-W5..B-W8 | byte-identical; no function over 50 lines | Sonnet |
| S11 | B state + tests | B-W9..B-W11 | byte-identical; coverage at least 80% standalone | Sonnet |
| S12 | A errors, logging, types | A-W1, A-W2, A-W3 (D-11), A-W4, A-W5 | B CSVs byte-identical; mypy 0 | Sonnet |
| S13 | A structure I | A-W6, A-W7, A-W8 | byte-identical; characterisation tests in | Sonnet |
| S14 | A structure II | A-W9 (`transition`, `Magroute`, `tracker_loop`, `variables`, `run_aq_pass` one per commit), A-W10 | byte-identical after every commit | Opus for the split plan, Sonnet for the edits |
| S15 | Close-out | re-audit A / B / C (small workflow, at most 4 Sonnet agents), new grades, update this plan | grades reached or a list of what is left | Sonnet |
| S16 | Mechanical burn-down | C done (0 long functions / shims / type-ignore); A format 0, mypy 1, ruff 3073 -> 1824, 11 Hypothesis properties; B format 0, ruff 905 -> 269, 0 long functions. PARTIAL (rest needs decisions), report `PHASE-GOLDPROD-S16-REPORT.md` |
| S15c | Third audit | A B+, B A- (held), C A (held); verifier and critic stages failed (billing error), lead re-measured; report S16 section 17 |
| S16c | A G7 split | A: 0 functions over 100 lines (was 21), 8 over 50 (was 42), 0 files over 800 (was 4); differential gate; report S16 section 16 |
| S15b | Re-audit after S16 | A B, B A- (held), C A: targets reached (A thin; A G7 counts worse after formatting); report S16 section 12 |

Token rule (user): use small workflows. Sonnet or Haiku do the checks; one heavy run per sub-agent.

## 5. Per-commit loop (every work package)

1. Measure the baseline (section 2) and save the before-artefacts to the scratchpad (month CSV, B CSVs).
2. Write the test first (RED), then the change (GREEN), then refactor.
3. Run the gate: the repo tests plus the byte-identical diff (or, for Wave 2, the per-row diff with chart, trading day and time).
4. `/verify` (pre-commit), then a code review: `python-reviewer`; add `trading-domain-reviewer` for A domain code and `aq-logic-reviewer` for B.
5. Commit with a conventional message and no Claude attribution, `git pull --ff-only`, push.
6. Update the tracker in the hand-off (section 7) and this plan (section 8). Add a line to the repo `docs/PROGRESS.md`.
7. Docs change in the hub: `sync_workspace_docs.py --apply` and `--check`. On this Mac the C folder is `new_main_aqset_story-`, so run with `--root` set to a symlink root.

## 5b. Reference patterns adopted (user-supplied external service monorepo, checked 2026-11-20)

The user pointed at an external production service monorepo as a "gold" structure reference (not part of OASUS; not named
here). What it does well and how this track uses it:

| Pattern in the reference | Adopted here | Where |
|---|---|---|
| One shared tool config in `pyproject.toml` (ruff rule families with a commented ignore list, mypy, bandit) | yes | each repo `pyproject.toml` |
| Wide ruff selection incl. `S` (bandit), `RUF`, `PT`, `RET`, `SIM`, `C4`, per-file ignores for tests | yes, plus `C90` / `PL` / `BLE` / `T20` / `TRY` for G2 / G7 / G9 / G10 | `[tool.ruff.lint]` |
| "No inline suppression comments" as a hard rule | yes (debt lives in the generated per-file list, never in `# noqa`) | rules `coding-style.md` |
| Progressive mypy (strict flags, per-module overrides for untyped third-party code) | yes, with a shrink-only per `file::code` baseline instead of `ignore_errors` blocks | `[tool.mypy]`, `quality/mypy-baseline.json` |
| Ruff version pinned in CI ("an unpinned formatter release reddens a green branch") | yes | `quality/constraints-dev.txt`, pre-commit `rev` |
| Reusable CI jobs: lint, SAST, dependency scan, test discovery, unit, integration, contract | partly: quality, tests (3.10 + 3.12), pip-audit; data jobs manual | `.github/workflows/ci.yml` |
| Custom pre-commit hooks for project rules (PII in logs, hardcoded compose values) | planned: an R17 absolute-path hook and a "no write under data_source/" hook (S3 / S12) | `.pre-commit-config.yaml` |
| `tests/unit`, `tests/integration`, `tests/contracts` split; `--strict-markers` | planned for B (S11) and C (S4); A already has `unit/`, `integration/`, `parity/` | `tests/` |
| PR template + conventional PR titles linted in CI | not adopted (single owner, no PR flow) | - |

## 6. Risks and mitigations

| Risk | Where | Mitigation |
|---|---|---|
| A refactor changes output silently | A, B (oracle tests skip on this Mac) | The byte-identical gate on all 6 B CSVs after every commit. Never batch two god-function splits in one commit |
| A feed producer cascades into many rows | C Wave 2 | One producer per commit. A per-row diff explained with chart, trading day and time. Live sheet check, including strikethrough. Ask the user before committing |
| A faithful-port quirk is "fixed" by accident | A (D-013 magroute guards, A1), B (dead ports, quirk comments) | Characterisation tests first (A-W8). Quirks change only by user decision (D-11) |
| mypy fixes change behaviour | C, B | Annotation-only commits are separate from logic commits. Run the month gate after each batch |
| Global flag removal changes the test mode | B (`conftest.py` flips flags) | The `PROD` and `ORACLE_PARITY` presets reproduce today's two modes exactly. Run the suite under both |
| Mirror sync misses C | hub | Sync with `--root <symlink root>` and confirm `--check` shows all four repos `in sync` |
| VM drift | C Wave 2 | Backup, dry-run, apply, verify. `gen_sst_from_c.py compare` gives Sept C = VM after each migration |

## 7. Done criteria (the whole track)

- G1-G11 of the hand-off hold in A, B and C. CI is green on `main` in each repo.
- mypy shows 0 errors in all three (the baselines are removed). ruff shows 0, with the ignore lists empty or each line justified.
- C: `KNOWN_UNWRITTEN` is empty, the rule-coverage test is green, and every Wave 2 row change is approved, recorded as an AMB and loaded into the VM (Sept C = VM).
- B and A: the output stays byte-identical to the baseline from the start of the track.
- Re-audit (S15) grades: A at least B, B at least A-, C at least A.
- Docs: the hand-off tracker, this plan, the repo `docs/PROGRESS.md` files and the hub ECC `PROGRESS.md` are up to date.

## 8. Status

| S | Status | Date | Commits | Notes |
|---|---|---|---|---|
| audit | DONE | 2026-11-20 | C `3e74b54`, docs A `d96c580` / C `46c9fc4` | 3 latent C fixes; plan and hand-off written |
| S1 | DONE | 2026-11-20 | C `f544da6` `9effa6f` `0743691` `371072b`; B `d788a23` `d04a235` `24b5e9f`; A `48a6561` `faf3aa1` | Wave 0. New baselines (strict mypy counts more than the default: C 149 vs 104, B 26 vs 20, A 267 vs 32): ratchet files in each repo `quality/`. Tests C 3715 / B 186 / A 465 passed. CI status needs the `itsnurdin` GitHub account (the `gh` CLI on the audit Mac is logged into another account) |
| S2 | DONE | 2026-11-20 | C `95bf576` | C mypy 149 -> 0 (3 parallel Sonnet batches, verified: full mypy, 3716 passed, month byte-identical). C-Q3 "rename" = the shadowed `egva_triggers` import was dropped (no API rename needed) |
| S9 | DONE | 2026-11-20 | B `886c69a`, `3692942`, `6c22b7b` | B-W1 reset, B-W2 RuleConfig presets, B-W3 monkey-patch, B-W4 mypy 26 -> 0 |
| S3 | DONE | 2026-11-20 | C `cf008a9`, `255569f`, `987934e` | C-Q2/4/5/9/10/11; no function > 50 lines; 3799 passed |
| S4 | DONE (C-Q7 at -17 %, not -30 %) | 2026-11-20 | C `1fea0b1`, `3257cdd`, `9f0b285` | rule coverage + writer test (79 KNOWN_UNWRITTEN, 41 beyond the audit: D-13); event index; hypothesis; 3863 passed, coverage 97.2 % |
| S5 | DONE | 2026-11-20 | C `2142a25` | Wave 2b C-F1..C-F6 + C-Q8; 3924 passed; month byte-identical |
| S10 | DONE | 2026-11-20 | B `013db6c` | B-W5..B-W8; 274 passed; 6 B CSVs byte-identical |
| S12 | PARTIAL (A-W4 at 19 errors, A-W3 waits for D-11) | 2026-11-20 | A `e8c4b20` | A-W1/2/5 done; new GATE A (System A regenerates the raw A rows); 528 passed |
| S6-S8 | DONE (flags off) 2026-11-21 | C `e0fa40c` `d85f9e1` | | Producers behind PROPOSED flags; switching them on and C-L6 / C-L8 / D-13 wait for the user (C `docs/reports/wave2_decision_briefs_20261121.md`) |
| S11 | DONE | 2026-11-21 | B `59922d0` `ce60343` `d07ecc6` `9d027dd` `93c85f4` `e795ae0` `06a4536` `c127b89` `f245b73` `897ed72`..`505d67c` `001bf62` `b34c968` | B-W9 complete (every processor through StateDelta, AST guard), B-W11 standalone month + sheet scenarios (coverage 89.5 %), B-W10 rule matrix + AO rule table, B-W9 typed sub-states + 6 rules migrated; 6 B CSVs byte-identical after every commit. Finding: ORACLE_PARITY raises IndexError on 11 Sept rows (retired VA0-init) |
| S13 | DONE | 2026-11-21 | A `af425a7` `4acc4e8` `0ad772d` `0b1ac42` `d6d7ee0` `11bfec3` `678613d` `2ee337e` | A-W6 (index hoist with rebuild; snapshot iteration REFUSED with evidence), A-W7 (paths, Settings, entry points, parameterised runners), A-W8 (72 tests, coverage 82.5 %); GATE A committed as `pipeline/sept_runners/gate_a_rows.py`; GATE A + 6 B CSVs identical after every merge |
| S14 | DONE (A-W9, A-W10, A-W3) | 2026-11-21 | A `1a1dd46` `35aeae2` `4db4ed7` `abe2bde` `7eb2b16`..`9986082` `fc14f0c` `8ff05c8` `270dc80` | A-W9: five functions split by 5 parallel worktree agents, merged one by one; GATE A + 6 B CSVs identical after every merge; independent review no CRITICAL / HIGH |
| S15 | DONE (grades: A B-, B A-, C A-; targets of A and C one notch short) | 2026-11-21 | docs only | 3 read-only auditors; report `deployment/phase-reports/PHASE-GOLDPROD-S15-REPORT.md` with measurements and the ranked remaining gaps; open: mechanical burn-down (S16 if wanted) + the operator decisions |
