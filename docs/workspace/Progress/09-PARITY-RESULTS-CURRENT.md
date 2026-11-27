# 09 — Current Parity Results (authoritative snapshot, all systems)

> Part of the `docs/Progress/` progress-tracking set (see `00-INDEX.md`). Living document — refresh whenever a
> parity number changes (see `.claude/rules/progress-docs.md`). Every number states dataset+scope+harness (L-157).
> Last updated: 2026-11-13

This file is the single place to look up "what is the parity right now" for any track in this workspace. It
distills `docs/REFACTOR-DOCS-AND-REPORTS/05-PARITY-RESULTS.md` (dated 2026-07-05, 271 lines, primary source —
read that file for the full derivation) and `04-PARITY-METHODOLOGY.md` (179 lines, the *why* behind every column
choice and exclusion). Do not quote a bare percentage from memory — always carry the dataset + harness command
with it.

---

## 0. The one rule for reading every number below (gate vs diagnostic)

There are exactly **two comparison types** in this workspace, and conflating them has cost multiple sessions
(F-001, F-074, F-076):

| Type | What it compares | Same input/engine family? | Ceiling |
|---|---|---|---|
| **(1) GATE** — refactor vs the *exact* monolith it was ported from | Same cold-start npy, same engine logic by construction | Yes | **100% is the target and is achievable** |
| **(2) DIAGNOSTIC** — any cold engine vs `reference_static_data_aqsingle/` golden CSVs | Golden is a **warm live-production** export; every engine here runs **cold** | No | **< 100% by design** — a cold engine structurally cannot reproduce a warm-EMA export (F-001, F-074) |

**Why Type 2 can never hit 100%:** the golden CSVs are DB exports with EMA state that has been accumulating for
months; a cold-start engine seeds MACD/signal EMAs from zero. The two EMA trajectories diverge for hundreds of
candles, cascading into every downstream column. So a sub-100% Type-2 number is *expected*, not a bug — its value
is forensic (it identified which reference lineage produced the golden set, §4 below), never a pass/fail contract.

**If you only remember one thing:** Section 1 below (the gates) is what decides whether a refactor is "done".
Section 4 (the golden diagnostic) is a health/lineage signal that will never reach 100% and must never be quoted
as "System X parity".

---

## 1. GATES — refactor vs its own reference (the real acceptance criteria)

### 1.1 Summary table

| Track | Refactors | Reference | Gate | Dataset | Result |
|---|---|---|---|---|---|
| `new_main_crypto` (A+B fused) | ref2 `__init__.py` (4667L) | **ref2** (`reference_main_crypto2`) | CORE-9 + full-15-col + full-CSV byte-diff | June (`rows_june_v2`) | **100.0% / 6 pairs**, 0 cell-diff, 0 extra rows (F-064) |
| `new_main_crypto` (A+B fused) | ref2 | **ref2** | full-CSV byte-diff | May (post F-077 fix) | **byte-identical** (4/6 pairs full-month; abtc/fxbtc identical up to ref2's own latent crash) |
| `main_crypto` (A only) | ref1 `__init__.py` (4247L) | **ref1** (`reference_main_crypto`) | 5-col cold-start | May (`--limit 5000`, full month) | **~87–98% / pair**, `crossnum` = 100% — **FROZEN track since 2026-06-30** |
| `main_aqsingle` (B only) | ref1 `aqsingle.py` (2105L) | **ref1** (live monolith) | cold B-vs-monolith oracle (D-007), HARD+FLOOR+~71 leaf fields | 6-pair candle feed | **100% / 6 pairs** (F-062, F-054) |
| `new_main_aqsingle` (B only) | ref1 `aqsingle.py` (2105L) | **ref1** (live monolith) | cold B-vs-monolith oracle (D-007) | 6-pair candle feed | **100% / 6 pairs**, 0 errors, **no F-052 flip needed** (F-070) |

**4 of 5 gates are at 100%.** Only `main_crypto` (the frozen ref1 A-only track) sits below 100%, and that is a
deliberate parking, not an open bug — the newer `new_main_crypto` track supersedes it for System-A work.

### 1.2 `new_main_crypto` vs ref2 — June (primary gate, guardrail G4)

Harness: `PYTHONPATH=new_main_crypto python3.10 new_main_crypto/harness/score_parity.py [--core]`

| Pair | CORE-9 | Full 15-col | Byte-diff | Tracker rows |
|---|---|---|---|---|
| aeth | 100.0% | 100.0% | 0 cell-diff | 1089 |
| abtc | 100.0% | 100.0% | 0 cell-diff | 1088 |
| peth | 100.0% | 100.0% | 0 cell-diff | 1367 |
| pbtc | 100.0% | 100.0% | 0 cell-diff | 1161 |
| fxeth | 100.0% | 100.0% | 0 cell-diff | 1077 |
| fxbtc | 100.0% | 100.0% | 0 cell-diff | 1044 |
| **All 6** | **100.0%** | **100.0%** | **0 cell-diff, 0 extra** | 6826 |

CORE-9 columns: `time, crossnum, MR, EntryType, ExitType, action, route, TpPdLnum, TpPdLtime`. Full 15-col adds
`AQnum, AQGTAtype, cross, open, close, formula`. `MC_id` excluded everywhere (per-run uuid, F-010/D-009).

### 1.3 `new_main_crypto` vs ref2 — May (after the F-077 poly-order fix)

| Pair | new_main_crypto rows / ref2 rows | Cell-diff | Status |
|---|---|---|---|
| aeth | 2803 / 2803 | 0 | byte-identical |
| fxeth | 2696 / 2696 | 0 | byte-identical |
| peth | 2823 / 2823 | 0 | byte-identical |
| pbtc | 2593 / 2593 | 0 | byte-identical |
| abtc | — | 0 up to crash | identical up to ref2's own latent crash |
| fxbtc | — | 0 up to crash | identical up to ref2's own latent crash |

abtc/fxbtc: ref2 itself crashes partway through May on its own latent bugs (F-061); `new_main_crypto` reproduces
ref2 identically up to the crash point — faithful behavior (R5: the reference IS the spec, crash included), not
a refactor defect.

> ⚠️ **Deployment caveat (still true as of 2026-07-26):** the F-077 poly-ordering fix is applied **on disk** in
> `new_main_crypto/` but has **not been swept into a workspace git commit** — `new_main_crypto/` is a
> manual-commit-only track (guardrail G1: Claude never auto-commits it, the user commits it manually). The
> 100%/byte-exact May numbers above reflect the current working tree, not a committed release. Re-confirmed
> durable across a second independent rerun on 2026-07-26 (identical row counts both times — the fix isn't
> at risk of silently reverting between runs, only of being lost if the working tree itself is ever reset).
> See `docs/Progress/10-NEXT-ACTIONS-AND-PENDING.md` item 1, and `docs/Progress/06-PIPELINE-INTEGRATION-AND-DASHBOARD.md`
> §5 for both rerun dates.

### 1.4 `main_crypto` vs ref1 — 5-col cold-start (FROZEN track)

Harness: `python3.10 main_crypto/tests/compare_5col_coldstart.py all --limit 5000` (full May-2025 month).
Columns: `crossnum, MR, TpPdLnum, TpPdLtime` (+`time` for alignment only). Alignment key: triple
`(time, crossnum, action)`. AQ-pass rows dropped, `MC_id` excluded (F-020/F-026 — System B is out of System-A
scope).

| Pair | 5-col parity |
|---|---|
| aeth | 88.7% |
| abtc | 91.9% |
| peth | 87.1% |
| pbtc | 95.5% |
| fxeth | 89.3% |
| fxbtc | 98.4% |

Per-column global: `crossnum` **100%**, `TpPdLtime` 95.8%, `TpPdLnum` 94.1%, `MR` 93.4%. `crossnum` is a clean
100% on every pair — the residual gap concentrates in `MR`/`TpPdL*`, root-caused to Phase-4 C1–C6 cycle-engine
timing (a dedicated multi-session effort, not a patch — see `docs/Progress/01-SYSTEM-A-main_crypto-legacy.md`).
**Track frozen since 2026-06-30**; this is the terminal number unless the frozen decision is revisited.

### 1.5 `main_aqsingle` / `new_main_aqsingle` vs monolith — cold B-vs-monolith oracle (D-007)

Both are independent ports of ref1's `aqsingle.py` (2105L), each scored by replaying System-A tracker rows
through the refactor **and** the live monolith and diffing field-by-field.

- **HARD fields (must be 100%):** `VA0num, VA2num, Fpfa.SVAcnt, MRFlag.cMR, MRFlag.nMR`.
- **FLOOR fields:** `cCycle, DomainName, GTAtype, cMC-id, VA1num, Xpip, cMR-id`.
- Exclusions: uuid `cMC-id`/`cMR-id` (F-010), `inf`↔`None` (F-041).

| Track | Harness | Result |
|---|---|---|
| `main_aqsingle` | `main_aqsingle/tests/test_feed_compare_multipair.py` | **100% / 6 pairs**, HARD + ~71 leaf state fields (F-062, F-054, 9964/9964 fields) |
| `new_main_aqsingle` | `new_main_aqsingle/tests/harness/feed_compare_new_vs_mainaq.py` | **100% / 6 pairs**, 0 errors (F-070), achieved **without** the F-052 flip toggle `main_aqsingle` needs — arguably more monolith-faithful |

`new_main_aqsingle` additionally carries a **dual-oracle** suite of **2677 tests** (vs the live monolith AND vs
the already-proven `main_aqsingle`), plus MCMR/`aqsingletype` + the `aq_single_output` Pydantic contract (P0–P5
complete, F-067..F-070).

> The System-B **warm-CSV** number (`compare_output.py`, ~46–68%) is **not a gate** — it is a Type-2 diagnostic
> (§4) and belongs nowhere near a "System B parity" headline (F-001, D-007).

---

## 2. Canon table — which number is the REAL gate, per track

| Track | THE gate (quote this) | NOT a gate (diagnostic only — never quote as "parity") |
|---|---|---|
| `main_crypto` | 5-col cold-start vs ref1, ~87–98%/pair (§1.4) | any comparison vs `reference_static_data_aqsingle/*.csv` |
| `new_main_crypto` | CORE-9 + 15-col + byte-diff vs ref2, 100%/6 June (§1.2) | comparison vs the golden CSVs (§4) — those prove golden is *ref1*-lineage, not a new_main_crypto defect |
| `main_aqsingle` | cold B-vs-monolith oracle vs ref1, 100%/6 (§1.5) | `compare_output.py` warm-CSV (~46–68%) |
| `new_main_aqsingle` | cold B-vs-monolith oracle vs ref1, 100%/6 (§1.5) | same as above |

A parity claim is only meaningful with: (1) which type, (2) which reference (ref1 or ref2 — they differ by
~1/3), (3) which columns/fields, (4) which dataset + row budget, (5) which harness command (L-157). Missing any
of these ⇒ treat the number as unverified.

---

## 3. Full methodology reference

For the exact column lists, alignment keys, universal exclusions (`MC_id`, `inf`↔`None`, AQ-pass rows) and every
harness command verbatim, see `docs/REFACTOR-DOCS-AND-REPORTS/04-PARITY-METHODOLOGY.md` (179 lines) — it is the
conceptual keystone this file summarizes and should be read in full before disputing any number here.

---

## 4. DIAGNOSTIC — cold engine vs golden CSV (never a gate, by design)

The golden set is `reference_static_data_aqsingle/` — six live-production DB exports with **warm EMA state**
(their own README says "import into remote PostgreSQL `forex` DB"). Because they are warm-live and every
refactor engine here runs cold, **no engine can hit 100% against them** (F-001, F-074). Its only value is
forensic: comparing *both* reference monoliths against the golden, side by side, answers "which lineage produced
the golden CSVs?"

### 4.1 Row-exact, per pair, both engines (the decisive table)

| Pair | ref1 row-exact | ref2 row-exact |
|---|---|---|
| peth | **92.5%** (best) | 10.4% |
| aeth | 41.5% | 7.6% |
| abtc | 55.2% | 7.6% |
| pbtc | 46.3% | 10.5% |
| fxeth | 51.4% | 7.4% |
| fxbtc | 42.2% | 11.1% |

ref1 lands in a **41–92.5%** band; ref2 sits at **7–11%** on every single pair. Since the two monoliths are only
66.9% similar, an engine that is not the golden's source lineage cannot reproduce it — and ref1 clearly can, far
better than ref2.

### 4.2 The clinching proof — peth ref1 vs golden = 100% (full overlap)

On the full **3045/3045** timestamp overlap between ref1's cold poly output and golden `poly_ethusd.csv`:
`tppdltime` 100%, `tppdlnum` 100%, `mr` 100%. Poly has no tz offset (INC-001), so timestamps line up exactly —
this is the cleanest available proof that **golden poly = ref1 output** (F-075, F-078).

### 4.3 Conclusion (F-078 / F-079)

1. **The golden CSVs descend from the ref1 lineage** (`reference_main_crypto`), **not ref2** — corroborated by
   F-074 (golden is warm, ref2 itself only partial-matches it) and F-075 (poly golden follows ref1).
2. The **ref2-vs-golden gap is the inherent ref1↔ref2 engine difference** (66.9% similar): `aqnum` raw-vs-ceil
   rounding convention (golden tracks ref1's ceil-to-1dp 92.7% of the time), `aqgtatype` label-set differences
   ('GVA-ResetPost' vs 'Invalid VA0'), `tppdlnum` semantics ('C5' vs '6a'), `mr` counting differences — **not a
   refactor defect** (F-079).
3. **Neither monolith is 100% vs golden**, and that is correct: golden is warm-live, both engines run cold
   (F-001/F-074).

**Net:** the §1 gates are the real acceptance criteria (4/5 at 100%); §4 is a forensic diagnostic that will never
reach 100% and whose only job was pinning the golden's lineage — which it did.

---

## Cross-references

`docs/REFACTOR-DOCS-AND-REPORTS/04-PARITY-METHODOLOGY.md` (full methodology) · `05-PARITY-RESULTS.md` (full
derivation, all sub-tables) · `06-FINDINGS-AND-LESSONS.md` (F-001, F-010, F-041, F-062, F-064, F-070, F-074–079)
· `07-DATA-FLOW-AND-DECISIONS.md` (D-007/D-009/D-012, guardrails G1/G4) · `docs/Progress/01…04` (per-track
narrative history) · `docs/Progress/06-PIPELINE-INTEGRATION-AND-DASHBOARD.md` (the 2026-07-25 rerun) ·
`docs/Progress/10-NEXT-ACTIONS-AND-PENDING.md` (open items).


## 2026-10-28 - Sept-2026 snapshot re-check (laptop 2)
| Gate | Dataset / rows | Command | Result |
|---|---|---|---|
| Local B output vs committed | 6 pairs, 11,274 rows | `gen_full_columns_csv.py` (scratch root) | 6/6 byte-identical |
| Local vs gsheet | blocks 1-6, 275 sheet labels | `compare_all_sept.py` | 261/275 (94.9%) on 2026-10-28; 255/275 since P18 rule 2 (2026-11-13 below) |
| Local vs server (load check) | 2026-09-01..30, 11,265 rows x 11 cols | `compare_vm_sept.py` (GET only) | 1 mismatching cell (PBTC 09-05 00:41 AQnum, hardcode) |
| B unit suite (standalone) | tests/ | `py -3.10 -m pytest tests -q` | 112 passed, 2663 skipped |
| A unit suite (standalone) | tests/ | `py -3.10 -m pytest tests --continue-on-collection-errors` | 443 passed, 10 skipped, 109 failed/error (all oracle/hardcoded-path) |

- 2026-11-02: VM Single Story reload #4 removed the 1-cell exception above. The PBTC 09-05 00:41 AQnum 1.1 was a TEST HARDCODE in the A->B runner (`gen_full_columns_csv.py`, removed in A `6a8c362`); after the fresh replay and the reload, local vs server (`compare_vm_sept.py`, GET only, 11,265 rows x 11 cols) = **0 mismatching cells**, still 0 after reloads #5-#7 (Progress 11).


## 2026-11-13 - re-measurement
`py -3.10 pipeline/sept_runners/compare_all_sept.py` (repo A, local B output vs the sheet 'sept 2026' Single-Action list) = **255/275** (92.7%; per chart ABTC 42/50, AETH 42/42, FXBTC 44/48, FXETH 27/31, PBTC 55/56, PETH 45/48) on the current B
(P13-P19, single-story hardcodes). The 261/275 above dates from 2026-10-28, before P18 rule 2 (B `3e10013`, 2026-11-02).
Classified row by row (`04`, 2026-11-13 entry): the 20 misses = the same 14 open diffs as 2026-10-28 + 6 sheet parts that P18
rule 2 drops by design (EZreg-0 `<c|n>MRE-Landing` + `regSVA`: FXBTC / ABTC 7 Sep 06:42, trading day 6-7 Sep; FXETH 8 Sep 02:56,
trading day 7-8 Sep). Current baseline: 255/275.
