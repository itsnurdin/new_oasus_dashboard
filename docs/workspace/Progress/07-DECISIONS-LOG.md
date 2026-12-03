# 07 — Consolidated Decisions Log (D-NNN, both namespaces)

> Part of the `docs/Progress/` progress-tracking set (see `00-INDEX.md`). Living document — append new
> decisions here immediately when made (see `.claude/rules/progress-docs.md`).
> Last updated: 2026-12-04 (Table 4 added: operator decisions D-10 / D-11 / D-12 of the B + C series)

## ⚠️ Namespace note — separate D-NNN numbering sequences (two main ones, plus the dashboard-v2 log)

This workspace has **two independent decision logs that reuse the same ID scheme** — `D-009` in one
namespace has nothing to do with `D-009` in the other. Always state which namespace when citing an ID.

| Namespace | Source file | Scope | IDs |
|---|---|---|---|
| **Workspace-level** | `docs/ECC/DECISIONS.md` | Cross-repo workspace conventions (git, secrets, monoliths, System-B parity target) | D-001–D-007 |
| **new_oasus_dashboard** | `new_oasus_dashboard/docs/DECISIONS.md` | Dashboard-v2 decisions (indexed from D23, Table 3) | D1-D26 (no hyphen) |
| **new_main_crypto track** | `docs/main_crypto/new_main_crypto/DECISIONS.md` | Scope/architecture deviations specific to the `new_main_crypto/` refactor of `reference_main_crypto2` | D-001–D-015 |
| **B + C operator series** | `new_main_aqsingle/docs/DECISIONS.md` section 2 + `new_main_aqset_story/docs/DECISIONS.md` | Operator answers on Single Story (B) / Set Story (C) rules, one id series shared by both repos (D-1..D-8 2026-12-01, D-9 2026-12-02, D-10..D-12 2026-12-04); indexed from D-10 in Table 4 | D-1–D-12 |

---

## Table 1 — Workspace-level decisions (`docs/ECC/DECISIONS.md`)

| ID | Date | Title | Summary | Consequences / status |
|---|---|---|---|---|
| D-001 | 2026-04-11 | Single Git Repo at Root | One git repo at `oasus_dev/` root; `main_crypto`/`refactor_crypto`/etc. are subdirectories of one history. | (+) unified history, atomic cross-repo changes. (−) `.gitignore` must exclude large data/secrets carefully. |
| D-002 | 2026-04-11 | Single `.claude/` at Root, Per-Repo CLAUDE.md | One unified `.claude/` (hooks/agents/commands/settings) + per-repo `CLAUDE.md` files for targeted context. | (+) consistent hooks/permissions; (+) targeted context per subdirectory. |
| D-003 | 2026-04-11 | ECC State Under `docs/ECC/` | All ECC project-state files (PROGRESS, DECISIONS, findings, etc.) live under `docs/ECC/`. | Clean separation of project state from reference docs. |
| D-004 | 2026-04-11 | Claude Never Commits (Defense in Depth) | Block commits at 3 layers: `settings.json` deny list, `pre-bash-safety.sh` hook, CLAUDE.md rule. | (+) triple redundancy against accidental commits. (−) user must always commit manually. **Superseded/refined by later per-repo policy** — see `new_main_crypto` D-005 below, which is an explicit *override* of the workspace's separate global auto-push convention for that one repo. |
| D-005 | 2026-04-11 | `main_crypto` Monoliths Read-Only | `modules/cycles/__init__.py` (4,238L) and `modules/cycles/misc/aqsingle.py` (2,105L) are READ-ONLY without explicit user approval. | (+) protects production-critical reference code; (+) forces refactor work into `refactor_crypto`/successor repos instead. Generalized later to R13 (covers `reference_main_crypto2` too). |
| D-006 | 2026-04-11 | `.env` Files Never Read or Committed | `.env` gitignored + blocked in `settings.json` deny list + blocked in `pre-bash-safety.sh`; `.env.example` provided instead. | (+) credentials never exposed in git history or to Claude. (−) manual `.env` setup required. |
| D-007 | 2026-06-23 | System-B Parity Target & Canonical Spec redefinition | Load-bearing decision from a 5-advisor decision council. Warm-CSV byte-exact 100% (`reference_static_data_aqsingle`) is **retired as a target** — it's structurally impossible (`mc_id=uuid4()` non-deterministic, F-010; warm EMA state, F-001; April-revision export of a process that no longer runs, F-044 §3). **Cold B-vs-monolith faithfulness on authentic TPAction is the real "100% System B" target** (structural core already 100%). The April-revision monolith is the canonical spec; do **NOT** adopt the June monolith's `checkActiveMRMC` truthiness gate (Session 65 proved it craters parity 100%→29%). System B keeps `is not None` (`zone_processor.py:181`). Report **three non-fungible numbers**, never one blended: (a) warm-CSV diagnostic (~46–68%), (b) cold B-vs-monolith faithfulness (the real gate), (c) live A→B pipeline (capped by System A's own parity). | (+) ends the impossible-target mirage; (+) gives a falsifiable regression gate (the cold oracle, commit `f1f316e`); (−) "System B parity" can no longer be quoted as one headline %. This decision underlies `docs/Progress/04-SYSTEM-B-new_main_aqsingle.md` and `03-SYSTEM-B-main_aqsingle.md`. |

---

## Table 2 — `new_main_crypto` track decisions (`docs/main_crypto/new_main_crypto/DECISIONS.md`, full text sourced)

| ID | Title | Summary | Status / consequence |
|---|---|---|---|
| D-001 | Refactor the SERVER engine (`reference_main_crypto2`), not the old refactor | `main_crypto`'s refactor diverges from spec (orphan AQlogic rows, deferred AQ-pass too divergent to fix surgically). `reference_main_crypto2` (4667-line SERVER production engine) is the authoritative spec; port **it** into `new_main_crypto`. | Founding decision for the whole `new_main_crypto` track. |
| D-002 | Parity defined as identical-modulo-`mc_id` | `mc_id=uuid4()` (F-010) excluded from parity scoring; all other SCORE_COLS must be byte-identical. | **Partly SUPERSEDED by D-009** — see below (the original timestamp-suffix assumption was wrong). |
| D-003 | System-B single-story is OUT of scope (inline exclusion) | No `aqsingle.py` in this engine; single-story logic is inline at `__init__.py:3468–4106` (+ helpers). Excluded; AQlogic rows dropped before scoring. `MRCEnd` stays (dual-use, see G3/`new_main_crypto/CLAUDE.md`). | Later **partially reversed by D-012** for output-assembly purposes (the AQ pass IS ported into `new_main_crypto/aq/`, but the System-A *core* scope defined here is unchanged). |
| D-004 | Clean architecture with ports; static run is FIRST-CLASS | Domain has zero I/O/globals; I/O behind injected ports (OHLC/Tick/SRConfig/RowSink). One `EngineState.fresh()` per (pair,platform) replaces ~40 module globals. | Architectural foundation for the whole rewrite. |
| D-005 | Commit/push are MANUAL (user only) — **overrides workspace auto-push (G1)** | No agent/CI auto-commit or auto-push for this repo; documented in `CONTRIBUTING.md`+`CLAUDE.md`. Explicitly overrides the workspace's global git-workflow auto-push rule. | **Still in effect as of 2026-07-25** — `new_main_crypto/` remains entirely uncommitted in the workspace repo (by design, not an oversight). See `docs/Progress/10-NEXT-ACTIONS-AND-PENDING.md`. |
| D-006 | Dead code is NOT ported | `old_core1/2.py`, `percent/`, `twin1/`, `twin2/`, top-level `cycles/variables.py`, `news.py` active logic, `secondary_indicators.py`, `GlobalManagerCross` confirmed dead/dormant — spec is `modules/cycles/__init__.py` ONLY. | P11 has a no-excluded-code test guarding against accidental inclusion. |
| D-007 | Phase-gated, faithful-first | P0–P11 in order, each gated at 100% parity (modulo mc_id) on all 6 pairs; replicate monolith behavior verbatim, no "improvements"; any forced deviation gets a new D-entry. | Governs the whole P0–P12 phase progression (see `docs/Progress/02-SYSTEM-A-new_main_crypto.md`). |
| D-008 | Golden reference generated ONCE and frozen | P0 produces `rows_june_v2/{pair}_V5_maincrypto.csv` as the immutable RHS of every later gate — never regenerated mid-refactor (would shuffle uuids, muddy diffs). | Standing convention. |
| D-009 | `MC_id` checked STRUCTURALLY, not by timestamp suffix (ground-truth correction) | The original D-002/PLAN assumption (deterministic `:%Y%m-%d%H-%M%S:` suffix) was **wrong** — ground-truth of the frozen golden CSVs shows `MC_id` is always exactly 8 hex chars (uuid4 prefix), no suffix. `score_parity.py` now checks it **structurally**: `(ref-empty == cand-empty)` AND (if non-empty) `^[0-9a-f]{8}$`. | Faithful-first deviation, recorded per G6. `mc_id_structural` replaces the planned `MC_id_suffix` scorer column. |
| D-010 | Rust skeleton relocated, not deleted (path collision) | `new_main_crypto/` was occupied by a month-old untracked Rust workspace skeleton (separate Rust/Go refactor track). Moved to `new_main_crypto_rust/` (non-destructive, `RELOCATED.md` pointer left) to free the path for this Python rewrite. | Nothing deleted; Rust track fully preserved, resumable from `new_main_crypto_rust/`. |
| D-011 | System-A parity gate re-scoped to per-candle STATE equivalence | Ground truth (F-060): golden CSVs are bootstrapped/upsert-driven ENTIRELY by the excluded System-B `DataDetailTable("AQlogic")` emission — a System-A-only engine structurally cannot seed the row list (proven: reference itself with AQ pass disabled emits 0 rows). So `row_exact==100%` vs golden is **structurally unachievable** for a System-A-only refactor. Re-scoped the gate to per-candle in-memory STATE equivalence (P7 already proves 0 divergences, all 6 pairs); golden-row parity deferred to a future A+B integration. | **SUPERSEDED by D-012** (the day after) once the user asked for full golden-OUTPUT parity — the A+B assembler was built instead of stopping at state-equivalence. |
| D-012 | A+B row-assembler: port the inline System-B AQ pass for golden-output parity (user, 2026-06-27) | Per F-060/D-011, golden-row parity requires the excluded AQ pass. Built an "A+B assembler": faithfully port `reference_main_crypto2`'s inline AQ block (`__init__.py:3468–4106` + helpers `143–265` + `DataDetailTable "AQlogic"` branch `1900–1926` + `C4Buy.py:423–461`), wire it into `cycle_engine.step` AFTER `DataDetailTable("tracker")` (reference order). New phase **P12 "A+B"**. Gate: `score_parity.py` vs golden = 100%/6. | **This is the decision that made new_main_crypto's current 100%/6 byte-exact June output possible.** Relaxes the P11 no-excluded-code guard for AQ symbols only, kept out of the System-A domain module. Toggle: `EngineRunner(aq=True)`. |
| D-013 | Parity-safe None/empty guards to let the engine RUN on May data (user opt-2, 2026-06-28) | F-061: `reference_main_crypto2` has latent unguarded bugs (no None-guard on `magroute['route']`; `RMSCode=[...][0]` on empty list) that May-2025 data triggers but June never did. User chose to make May run (not crash-match). Guards use the reference's **own sibling-site patterns** (not invented behavior) — e.g. the reference's own deepest-sibling guard pattern at `__init__.py:1599`, and its own `rmstmp` len-guard at `__init__.py:1160-1164`. | **Proven parity-safe:** June never hits the guarded branches → June regenerated + scored 100%/6, identical row counts. **Honest May caveat:** `aeth`/`fxeth` May remain byte-identical to reference (guards never fire); `abtc`/`fxbtc`/`peth`/`pbtc` May post-guard rows are **UNVALIDATED vs reference** past the point where the reference itself crashes (best-effort continuation, not verified-faithful). |
| D-014 | "Only one active mag-route" track-drop rule — **TRIED & REVERTED** (user, 2026-06-29) | User hypothesis: dropping a new mag-route track when another is already active would fix the abtc/May crash. Implemented + tested honestly. **Result: reverted** — (1) did NOT stop the crash (root is independent, see D-015), (2) **broke June parity 6/6→5/6** (aeth −15 rows) because the reference **deliberately allows concurrent mag-routes** — June legitimately depends on it. | **⚠️ DO NOT RE-APPLY.** Confirms engine-logic changes to mag-route creation break June parity; any future crash-fix must target the actual `C5_Double→3xn2ndC→magnetic_route None` path (D-015) and re-verify June. |
| D-015 | `3xn2ndC` magroute=None → void_F01 close-then-delete (user-approved; June-safe) ✅ 2026-06-29 | Root: at the abtc/May crash, `magnetic_route()` returns `None` for 2nd-cross MagCrossTypes (no branch) so the reference's own `void_F01` close-then-delete sub-case (`__init__.py:1309-1319`) is never reached → unguarded deref → crash → orphan track. Fix: add `if magroute is None:` as the FIRST sub-case in the `3xn2ndC` branch, replicating `void_F01` (close via RMSCode → SA(c), MP=3, DeleteTrack=True). Other cases become `elif`. | **Verified:** abtc May no longer crashes (full month, 2339→2623 rows); June preserved 100%/6 (CORE-9 + full SCORE_COLS), suite 741 pass. **Honest caveat:** still a deviation (reference itself crashes here); abtc May output past the fix-point has no reference ground-truth, validated by user domain review only, not a golden diff. |

---

## Table 3 — `new_oasus_dashboard` decisions D23-D26 (`new_oasus_dashboard/docs/DECISIONS.md`, a third namespace; added 2026-12-01)

The dashboard-v2 repo keeps its own D-numbering (D1-D26, no hyphen). Only D23-D26 are indexed here; D1-D22 are in its `docs/DECISIONS.md`.

| ID | Date | Title | Summary | Consequences / status |
|---|---|---|---|---|
| D23 | 2026-12-01 | Candle source | New Postgres table `candles_m1` in DB `forex`, loaded from the System A 1-minute archive (Sept 2026 first) by guarded, user-run migrations in `new_main_dashboard/backend/migrations/`. The Go API reads it with SELECT: `GET /api/v2/pairs/{chart}/candles` (`tf` 1/5/15/60/240, buckets aligned to 17:00 ET, gaps never filled, 503 when the table is missing). Never a candle from `*_result` open / close rows | DECIDED. Migration 080 + candle load (259,169 rows) applied 2026-12-01; ADR 0008 |
| D24 | 2026-12-01 | Chart renderer | `lightweight-charts` exactly `5.3.0` (Apache-2.0), attribution logo on; client-only; ET clock plotted as fake-UTC seconds; SST / PIPE records as series markers; the marker table stays as the accessible fallback; the custom canvas price layer and the unused `recharts` dependency are removed | DECIDED. Shipped in v0.1.9; ADR 0008 |
| D25 | 2026-12-01 | Max CAP meaning | `max_cap` = the per-event V printed in `{MaxCap +V}` / `{InV MaxCap +Vp}`; `max_cap_cum` = the running sum right after that event, toward the goal 25p (CAP-01) or 17.5p (CAP-02, InV rows). Set Story shows V and `Sigma x / 25p` (`/ 17.5p` for InV); the CSV export appends both columns | DECIDED. System C writes both since commit 545eeb1 (15 columns) |
| D26 | 2026-12-01 | Max CAP scope | Written by C only on the rows that print the token (34 VM rows in Sept 2026, 7 of them InV); every other row NULL, shown as a dash, never 0. Sept 2026 backfilled by migrations 081 (columns + CHECKs) and 082 (34 rows). Fields optional on the wire; `max_cap_cum` may be below `max_cap` (example: fxbtc and abtc, trading day 25-26 Sep, 26 Sep 09:22 ET, V 22.8, Sigma 0) | DECIDED. 081 + 082 applied 2026-12-01; v0.1.9 serves the values |

---

## Table 4 — B + C operator decision series (`new_main_aqsingle` / `new_main_aqset_story` `docs/DECISIONS.md`; added 2026-12-04)

A fourth namespace: the operator answers of the Single Story / Set Story fix sessions share one id series across B and C
(D-1..D-8 2026-12-01: B D-7 P21 first POSITIVE MR1 close, B D-8 FrA ends at the EZreg start, the rest C AMB-147..153; D-9 2026-12-02:
C AMB-154). Not the workspace D-NNN of Table 1, not the gold-prod audit queue D-1..D-13 of 2026-11-20. Only D-10..D-12 are indexed here;
the full text is in the repo `docs/DECISIONS.md` named in each row. Times are ET with chart + trading day (17:00 -> 16:59).

| ID | Date | Title | Summary | Consequences / status |
|---|---|---|---|---|
| D-10 | 2026-12-04 | B P27: no AQH after any vGVA (B + C mirror) | User 2026-12-04 "harusnya tidak ada AQH setelah any vGVA untuk personal chart"; AskUserQuestion: every AQH kind, rest of the trading day, keep the row labelled `invalid-<AQH> (after vGVA)`, any vGVA counts. Once a chart had a vGVA on an earlier row of the trading day, no AQH of any kind starts later that day: no FSP / FrA route, no P16 entry. Switch `RuleConfig.aqh_after_vgva_block_enabled` (True). C mirror: `feed/views.is_entry_trigger` skips a ` (after vGVA)` part (DRV-16 / STAT-04) | CURRENT. Sept: aeth / fxeth / peth 19-20 Sep 20 Sep 02:58 (vGVA 01:31), pbtc 20-21 Sep 21 Sep 09:02 (vGVA 01:17), peth 26-27 Sep 27 Sep 06:01 (vGVA 01:49) invalid, their FrA / landing / regSVA followers emptied. Canonical B regenerated (OA-INC-12); records: B `docs/DECISIONS.md` 2026-12-04, C `docs/DECISIONS.md` 2026-12-04 |
| D-11 | 2026-12-04 | B P28: the eGVA does not carry over 17:00 | User 2026-12-04 question on abtc 28-29 Sep 29 Sep 09:50 `#1-postMCE marker` without an eGVA that day; answer "Ya, satu batch (Rek.)". A zone eGVA status already set when the label day changes (P8 reset deferred while an MC runs across 17:00) is a carry: it does not set the chart eGVA flag of the new day; a trigger inside the new day still does. Switch `RuleConfig.egva_day_carry_block_enabled` (True). B only (C never reads the eGVA status, AMB-65) | CURRENT. Sept (8 label rows): abtc 28-29 Sep 29 Sep 09:50 -> `cMCE`, 13:30 -> `1.SP cMCE`; aeth and fxeth 18-19 Sep 19 Sep 09:03 / 14:08 and pbtc 27-28 Sep 28 Sep 05:01 / 10:58 the same. Canonical B regenerated (OA-INC-12); record: B `docs/DECISIONS.md` 2026-12-04 |
| D-12 | 2026-12-04 | C AMB-155: InV FrA1 landing = cMRE- or nMRE-Landing | INV-17 (Lucid [FHR.InV-1] 4d0NNsBQhXsI): the auto-dePrio of the iSP also fires on an nMRE-Landing, in both branches (the FrA1 AC that is the landing; a landing after the FrA1 AO before the FrA2 AO); the cMCE-Landing never counts. `AMB_155_INV_NMRE_LANDING_AUTO_DEPRIO = True` | CURRENT. Sept on the previous canonical B: exactly 1 row, abtc 26-27 Sep 27 Sep 02:21 nMRE-Landing status `None` -> `#dePrio #iSP` (month 897 rows). Record: C `docs/DECISIONS.md` 2026-12-04 |

---

## How to add a new decision (R15 / progress-docs rule)

1. Decide which namespace: workspace-wide convention → append to `docs/ECC/DECISIONS.md` (next `D-NNN` in that
   sequence) AND add a row to **Table 1** above. `new_main_crypto`-specific architecture/scope deviation →
   append to `docs/main_crypto/new_main_crypto/DECISIONS.md` AND add a row to **Table 2** above.
2. Never renumber or delete a superseded decision — mark it `SUPERSEDED by D-NNN` (see D-002, D-003, D-011
   above for the pattern) and keep both entries.
3. This file (`docs/Progress/07-DECISIONS-LOG.md`) must be updated in the **same session** the source
   DECISIONS.md is touched — see `.claude/rules/progress-docs.md`.

## Cross-references
`docs/ECC/DECISIONS.md` · `docs/main_crypto/new_main_crypto/DECISIONS.md` · `docs/Progress/08-FINDINGS-INDEX.md`
(F-NNN findings referenced above) · `docs/Progress/02-SYSTEM-A-new_main_crypto.md` (D-009/D-011–D-015 in context)
· `docs/Progress/03-SYSTEM-B-main_aqsingle.md` (D-007 in context).
