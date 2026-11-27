# 04 — Parity Methodology: Gates, Columns, Rows, Keys

> How correctness is measured across every OASUS refactor: the two kinds of comparison, the exact columns and alignment keys per gate, what is excluded and why, the harness commands, and how to read the numbers.

This is the conceptual keystone of the doc set. Read it before reading [05-PARITY-RESULTS.md](05-PARITY-RESULTS.md) (the numbers) or [06-FINDINGS-AND-LESSONS.md](06-FINDINGS-AND-LESSONS.md) (the findings). For *what refactors what* see [02-REFACTOR-TRACKS.md](02-REFACTOR-TRACKS.md); for *the reference monoliths* see [01-REFERENCES.md](01-REFERENCES.md); for *the input data and golden CSVs* see [03-DATA-SOURCES-AND-DATASETS.md](03-DATA-SOURCES-AND-DATASETS.md).

---

## 1. The single most important distinction: two comparison TYPES

Every parity number in this workspace is one of exactly two kinds. **Never conflate them.** Reading a diagnostic number as if it were a gate has cost multiple sessions (F-001, F-074, F-076).

| | **TYPE 1 — Refactor vs ITS reference** | **TYPE 2 — Any cold engine vs the golden CSV** |
|---|---|---|
| What is compared | A refactor package vs the *exact* monolith it was ported from | A refactor (or a reference monolith) vs `reference_static_data_aqsingle/*.csv` |
| Same input? | **Yes** — same npy, run through the reference engine and the refactor on identical cold-start feed | **No** — golden is a live warm-EMA production DB export; the engine runs cold |
| Same engine logic? | **Yes, by construction** — the refactor is a faithful port of that reference | **No necessarily** — golden was produced by the ref1 lineage (F-078); ref2 differs from ref1 by ~1/3 (F-079) |
| Role | **THE GATE** — the pass/fail contract | **DIAGNOSTIC** — a health signal, a triangulation tool |
| Ceiling | **100% is achievable and is the target** | **100% is impossible for a cold engine** (F-001) |
| If it's below target | It's a **refactor bug** — fix the refactor | It may be warm-vs-cold drift or an inherent ref1↔ref2 engine difference — **not necessarily a bug** (F-074, F-079) |

**Why Type 2 can never be a 100% gate for a cold engine (F-001 / F-074).** The golden CSVs are exports from the live production PostgreSQL `forex` DB (their own README says "import into remote PostgreSQL `forex` DB"). Live production runs with **warm EMA state** — the MACD/signal EMAs (`latest_ema12`, `latest_ema26`) have been accumulating over months of prior candles. A cold-start engine seeds those EMAs from zero on the static npy. The two EMA trajectories differ for hundreds of candles until they converge, which shifts cross detection, which shifts cycle timing, which shifts every downstream column. So the golden is structurally un-reproducible by a cold engine — it can only ever be a *diagnostic* of relative faithfulness, never a hard 100% contract. See [03-DATA-SOURCES-AND-DATASETS.md](03-DATA-SOURCES-AND-DATASETS.md) §golden for the CSV inventory and warm-export provenance.

**Corollary — the golden identifies lineage, not correctness.** Because Type 2 is diagnostic, it is still *useful*: comparing both reference monoliths against the golden proves which lineage produced it. ref1 scores row-exact 41–92.5% vs golden; ref2 scores 7–11% (see [05-PARITY-RESULTS.md](05-PARITY-RESULTS.md)). That gap is the evidence for F-078: **the golden = ref1 lineage output**. Neither hits 100% — because both are cold vs a warm export.

---

## 2. The gates at a glance

There are three engine tracks, and each has its own Type-1 gate. (`refactor_crypto`/`refactor_aqsingle` are shims, not independent engines — see [02-REFACTOR-TRACKS.md](02-REFACTOR-TRACKS.md).)

| Track | System | Reference (Type-1 target) | Gate name | Columns | Alignment key | Harness |
|---|---|---|---|---|---|---|
| `main_crypto` | A | `reference_main_crypto` (ref1, 4247L) | **5-col cold-start** | `crossnum, MR, TpPdLnum, TpPdLtime` (+`time`) | triple `(time, crossnum, action)` | `main_crypto/tests/compare_5col_coldstart.py` |
| `main_aqsingle` | B | ref1 `aqsingle.py` (2105L) monolith | **cold B-vs-monolith oracle** (D-007) | HARD 5 + FLOOR 7 + ~71 leaf fields | replay-aligned candle stream | `main_aqsingle/tests/test_feed_compare_multipair.py` |
| `new_main_aqsingle` | B | ref1 `aqsingle.py` monolith (live) | **cold-oracle, dual** (D-007) | HARD 5 / FLOOR 7 (12-field gate) | replay-aligned candle stream | `new_main_aqsingle/tests/harness/feed_compare_new_vs_mainaq.py` |
| `new_main_crypto` | A+B fused | `reference_main_crypto2` (ref2, 4667L) | **CORE-9 + full-15-col + byte-diff** (G4) | CORE-9, SCORE_COLS-15, whole-CSV | positional (tracker rows, AQlogic dropped) | `new_main_crypto/harness/score_parity.py` |

The remaining sections detail each gate exactly: columns, key, exclusions, command.

---

## 3. Exclusions that apply everywhere

Three exclusions are universal — they are removed before *any* value comparison, in *every* gate, because they are provably non-deterministic or provably out of a track's scope.

| Exclusion | What it is | Why excluded | Finding |
|---|---|---|---|
| **`MC_id` / `cMC-id`** | An 8-hex-char slice of a `uuid4` (`id.split('-',1)[0]`, L-003) | Regenerated fresh every run; carries **no** deterministic timestamp (the PLAN wrongly assumed a `:%Y%m-%d…:` suffix; ground-truth shows 8 hex chars only). Value-matching it is meaningless. | **F-010**, D-009 |
| **`inf` ↔ `None`** | A non-finite float in one engine vs `None`/NaN in the other | The two representations are semantically identical for these counters; treating them as a mismatch is a false diff. Sanitized (`inf`/`nan` → `None`) before compare. | **F-041** |
| **AQ-pass rows** | The System-B rows the monolith emits inside System A (`AQlogicAC`/`AQlogicAO`), and the AQ-MCMR close-MR combine | Out of System-A scope by decision — `aqsingle.py`/System B is a *separate* track and must not be ported into `main_crypto`. Dropped from System-A gates. | **F-020, F-026** |

**How each excluded item is handled instead of value-matched:**
- `MC_id` is checked *structurally* — the harness verifies **presence parity** (both rows have one or both don't) and the **8-hex format** when present, not the value. In `score_parity.py` this is the `mc_id_structural` metric (must be 100%), computed at `new_main_crypto/harness/score_parity.py:135-136`.
- `inf`↔`None` is normalized by a sanitizer that maps non-finite floats to `None` before diffing (`feed_compare_new_vs_mainaq.py:86-93`).
- AQ-pass rows are filtered by a row classifier: `compare_5col_coldstart.py:_is_aq_pass_row` (line 106) drops `AQlogicAC`/`AQlogicAO` rows for System A; `score_parity.py:is_aqlogic` (line 74) drops AQlogic rows so only System-A tracker rows are scored.

---

## 4. System-A gate — `main_crypto` 5-col cold-start (vs ref1)

**Contract.** `main_crypto` is a clean-arch rewrite of ref1's `modules/cycles/__init__.py` (4247L) **excluding** the AQ-pass block (lines 3847–3874; System B is deferred, F-020/F-026 — see [01-REFERENCES.md](01-REFERENCES.md) and [02-REFACTOR-TRACKS.md](02-REFACTOR-TRACKS.md)). The gate compares `main_crypto` output against the **ref1 monolith run on the same cold-start npy** — never against the golden CSV (that would be Type 2; see §1 and F-001).

**Columns compared** (`compare_5col_coldstart.py:37` `TARGET_COLS`):

| Column | Role |
|---|---|
| `time` | **alignment only** (not a scored value) |
| `crossnum` | cross-detection code (n1stC/n2ndC/Nx) |
| `MR` | magnetic-route counter |
| `TpPdLnum` | take-profit PDL number |
| `TpPdLtime` | take-profit PDL timestamp |

**Alignment key** — triple `(time, crossnum, action)` (`align_key`, line 52). A strict variant `strict_align_key` (line 61) additionally binds `MC_id[:8]` and `MR` for payload-strict alignment when disambiguating collisions.

**Exclusions.** MC_id (F-010), and the AQ-pass rows (F-020/F-026) via `_is_aq_pass_row` (`EXCLUDE_AQ_PASS = True`, line 103). The dropped rows are precisely: `AQlogicAC` (empty `crossnum`, an AQ close marker in `ExitType` such as `BA(c)-2`/`SA(c)-`) and `AQlogicAO` (empty `crossnum` + empty `action` + an open marker in `EntryType`, no route). Tracker range-info rows (empty crossnum but a descriptive action like `n2ndC :+2ndC`) **stay** in scope.

**Harness command:**
```bash
python3.10 main_crypto/tests/compare_5col_coldstart.py all --limit 5000
```
`all` = all 6 pairs; `--limit 5000` = full-month row budget (a small `--limit 300` covers only May 1–3 and *overstates* parity — always state the limit with any number, L-157).

**Status.** Track **frozen since 2026-06-30**; ~87–98%/pair with `crossnum` at a clean 100%. Full per-pair numbers in [05-PARITY-RESULTS.md](05-PARITY-RESULTS.md) §F1.

---

## 5. System-B gate — cold B-vs-monolith oracle (D-007)

This gate governs **both** System-B refactors: `main_aqsingle` (the proven port) and `new_main_aqsingle` (the from-scratch rewrite). Both are ports of ref1's `aqsingle.py` (2105L), so both are measured the same way: replay the System-A tracker rows through the refactor **and** through the *live* monolith `aqsingle` code, candle-by-candle, and compare the emitted state.

**Why an oracle, not a CSV.** System B's output is a rich nested state object, not a flat row — so the gate diffs the **live monolith's in-memory state** against the refactor's, on the identical feed. That is a Type-1 comparison (same logic, same input). The warm golden CSV comparison (`compare_output.py`) is **diagnostic only** and runs far lower (~46–68%) purely from warm-vs-cold drift (F-001) — it is *not* the gate.

**Two field tiers** (`main_aqsingle/tests/test_feed_compare_multipair.py:38`, `new_main_aqsingle/.../feed_compare_new_vs_mainaq.py:157`):

| Tier | Fields | Requirement |
|---|---|---|
| **HARD** | `AQcnt.VA0num`, `AQcnt.VA2num`, `AQcnt.Fpfa.SVAcnt`, `MRFlag.cMR`, `MRFlag.nMR` | **MUST be 100%** on every pair. A sub-100% HARD field is a real logic defect, not tolerable drift. |
| **FLOOR** | `cCycle`, `DomainName`, `GTAtype`, `cMC-id`, `VA1num`, `Xpip`, `cMR-id` | Must meet/exceed a per-field floor; the overall exact-row floor is `OVERALL_FLOOR = 99.5` (line 59), measured at 100.00% under the flip-corrected + authentic-OA feed. |

**Exclusions.** `cMC-id`/`cMR-id` are uuid-derived → excluded from value-match, checked loosely (`_UUID_LOOSE_KEYS`, `feed_compare_new_vs_mainaq.py:174`); `inf`↔`None` sanitized (F-041, line 86).

**Two harness subtleties that cost sessions (baked into the gate):**
1. **The MR/MC gate choice (D-007).** The monolith's `cMR-id and …` truthiness gate vs the APRIL-faithful `is not None` gate differ per pair and *fully explain* the cold-oracle gap on the Z1/Z1.1/Z3 cluster + the HARD field `SVAcnt` (F-051/F-052). The engine and the gate keep `is not None`. **Never ship truthiness** — S65 showed golden 100%→29% when truthiness was used.
2. **Authentic OA-None feed (F-053).** The monolith's `process_orders["OA"] = order.OA()` (`aqsingle.py:198-207`) can legitimately be `None`. Feeding the monolith's *authentic* OA-None decision (harness wraps `process_order` to stash it) is required, otherwise a HARNESS artifact makes HARD `VA0num`/`MRFlag.cMR` read 86.5% under flip. This is a harness-fidelity fix, not an engine change.

**Harness commands:**
```bash
# main_aqsingle (proven port) — flip-corrected multi-pair gate, all 6 pairs (~67s)
python -m pytest main_aqsingle/tests/test_feed_compare_multipair.py -q
# single-pair cold guard (peth, ~16s; skips if reference_main_crypto absent)
python -m pytest main_aqsingle/tests/test_feed_compare_parity.py -q

# new_main_aqsingle (from-scratch rewrite) — dual-oracle harness
python new_main_aqsingle/tests/harness/feed_compare_new_vs_mainaq.py
```

**"Dual-oracle" (new_main_aqsingle only).** Because `new_main_aqsingle` imports nothing from `main_aqsingle`/`main_crypto` (F-067), it is validated against **two** oracles at once: the *live ref1 monolith* AND the *already-proven `main_aqsingle`*. Its 2677 tests exercise both. This double-locks the from-scratch port.

**Status.** Both System-B tracks: **100%/6 pairs** on the D-007 gate fields (main_aqsingle: HARD + ~71 leaf fields, F-062; new_main_aqsingle: gate fields, 0 errors, F-070). See [05-PARITY-RESULTS.md](05-PARITY-RESULTS.md) §F1.

---

## 6. new_main_crypto gate — CORE-9 + full-15-col + byte-diff (vs ref2)

`new_main_crypto` is the **A+B fused** clean-arch rewrite of ref2 (`reference_main_crypto2`, 4667L) — unlike ref1, ref2 has System B *inline* in `__init__.py` (no `aqsingle.py`), so `EngineRunner(aq=True)` runs the inline System-B pass (`new_main_crypto/aq/aq_pass.py`, port of ref2 loop 3468–4106, D-012). The gate therefore covers **both A and B columns on one row**, compared against the **frozen ref2 golden** dataset `rows_june_v2` (produced from ref2 itself; see [03-DATA-SOURCES-AND-DATASETS.md](03-DATA-SOURCES-AND-DATASETS.md) §D2).

Three nested checks, strictest last (`new_main_crypto/harness/score_parity.py`):

| Check | Columns | Definition |
|---|---|---|
| **CORE-9** (`--core`) | `time, crossnum, MR, EntryType, ExitType, action, route, TpPdLnum, TpPdLtime` (`CORE_COLS`, line 57) | The authoritative **System-A-only** behavioural gate. Excludes System-B AQ cols and price/cross cols. |
| **Full 15-col** (`SCORE_COLS`, line 47) | CORE-9 **+** `AQnum, AQGTAtype, cross, open, close, formula` | Adds the System-B AQ columns (`AQnum`,`AQGTAtype`) + price/cross columns. This is the A+B contract. |
| **Full-CSV byte-diff** | every column, every row | Whole-file cell-by-cell diff; "0 cell-diff, 0 extra rows" is byte-exact parity. |

**Row selection & alignment.** AQlogic rows are dropped so only System-A tracker rows are scored (`tracker_rows`, line 81; `is_aqlogic`, line 74 = empty `crossnum` AND (`AQnum` or `AQGTAtype`) set). Rows are then aligned **positionally** (index `i` in ref vs cand, over `min(len(ref),len(cand))`); `extra_rows = len(cand) - len(ref)` must be 0.

**`passed` is strict** (`PairResult.passed`, line 99): `extra_rows == 0` **and** `row_exact_pct == 100.0` **and** `mc_id_structural == 100.0` **and** *every* per-column % == 100.0. Nothing partial slips through.

**Exclusions.** `MC_id` value excluded (F-010, D-009), checked structurally instead (presence parity + 8-hex format, line 135); `DomainName` not scored by value (comment line 46).

**Harness commands:**
```bash
# System-A-only CORE-9 gate
PYTHONPATH=new_main_crypto python3.10 new_main_crypto/harness/score_parity.py --core
# full 15-col SCORE_COLS gate (drop --core)
PYTHONPATH=new_main_crypto python3.10 new_main_crypto/harness/score_parity.py
```

**Status.** **JUNE = 100.0%/6** — CORE-9 + full 15-col + byte-diff, 0 cell-diff, 0 extra rows (F-064). **MAY** = full-month byte-identical after the poly ordering fix (F-077); the May crash was a symptom of feeding poly backward, eliminated by the fix (F-076/F-077). Per-pair row counts in [05-PARITY-RESULTS.md](05-PARITY-RESULTS.md) §F1. The relevant reference-ordering hazard (May poly npy stored DESCENDING) is detailed in [03-DATA-SOURCES-AND-DATASETS.md](03-DATA-SOURCES-AND-DATASETS.md) and [06-FINDINGS-AND-LESSONS.md](06-FINDINGS-AND-LESSONS.md) (F-076).

---

## 7. Two metrics you must not confuse: per-column % vs row-exact %

Every gate reports both. They answer different questions and the second is always ≤ the first.

| Metric | Question | How computed | Character |
|---|---|---|---|
| **Per-column match %** | "For column *C*, on what fraction of aligned rows does *C* match?" | Each column scored **independently** — a row can contribute a hit for `crossnum` and a miss for `MR` | Lenient; diagnoses *which column* is drifting |
| **Row-exact %** | "On what fraction of rows do **all** scored columns match simultaneously?" | A row counts only if **every** scored column matches (byte-identical) | Strict; a single bad column on a row zeroes the whole row |

**Worked intuition.** If 5 columns are each 95% but their misses fall on *different* rows, row-exact can collapse far below 95% (worst case ~75%). This is exactly why golden-diagnostic row-exact numbers (§F2 in results) look brutal — e.g. ref2 per-column `crossnum` 99% / `route` 99% but row-exact only 7–11% — the misses are scattered across many columns and rows. Per-column % tells you *what* differs; row-exact % tells you *how often a whole row is perfect*.

**Alignment note for the golden diagnostic (Type 2).** Because golden timing drifts (warm) from a cold engine, the diagnostic aligns on `(time, action)` **plus a best per-pair tz hour-shift** — the embedded `tppdltime` carries a tz offset (INC-001: amarkets −2h, fx +1h, poly none), so amarkets/fx `tppdltime` reads low (~28–63%) for *both* references while poly (no offset) reads 100%. That is an alignment artifact of the diagnostic, not a refactor defect (see [06-FINDINGS-AND-LESSONS.md](06-FINDINGS-AND-LESSONS.md), INC-001).

---

## 8. How to read any parity claim in this workspace

A parity number is meaningless without its scope (L-157). Every number in [05-PARITY-RESULTS.md](05-PARITY-RESULTS.md) states:

1. **Which TYPE** — Type-1 gate (target 100%) or Type-2 golden diagnostic (100% impossible)?
2. **Which reference** — ref1 or ref2? (They differ by ~1/3; F-078/F-079.)
3. **Which columns** — 5-col? CORE-9? full-15? HARD/FLOOR? per-column or row-exact?
4. **Which dataset + row budget** — May vs June, and `--limit` (a small limit overstates parity).
5. **Which harness command** — so the number is reproducible.

If a claim is missing any of these, treat it as unverified. See [07-DATA-FLOW-AND-DECISIONS.md](07-DATA-FLOW-AND-DECISIONS.md) for the decisions (D-007, D-009, D-012) that fixed these gate definitions, and [06-FINDINGS-AND-LESSONS.md](06-FINDINGS-AND-LESSONS.md) for the findings (F-001, F-010, F-020, F-026, F-041, F-062, F-064, F-074, F-076–F-079) referenced above.
