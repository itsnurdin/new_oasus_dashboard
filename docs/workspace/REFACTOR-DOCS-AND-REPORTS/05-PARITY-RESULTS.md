# 05 — Parity Results: All Measured Percentages

> The scoreboard. Every parity number in the OASUS refactor, organized by the one distinction that makes sense of all of them: **refactor-vs-its-reference GATES** (which reach 100%) versus **cold-engine-vs-golden-CSV DIAGNOSTICS** (which never do, by design).

This document reports numbers only. For *how* they are measured (columns, alignment keys, exclusions, harness commands) read **04-PARITY-METHODOLOGY.md** first. For what each engine refactors from what, see **02-REFACTOR-TRACKS.md**; for the datasets the numbers run on, **03-DATA-SOURCES-AND-DATASETS.md**; for the findings behind the numbers, **06-FINDINGS-AND-LESSONS.md**.

---

## 0. The one rule for reading this page

There are **two comparison types** and they must never be conflated (see 04-PARITY-METHODOLOGY.md §"Two comparison types"):

| Type | What it compares | Same npy / same engine family? | Expected ceiling |
|------|------------------|-------------------------------|------------------|
| **(1) GATE** — refactor vs ITS reference | A refactor package vs the monolith it was ported from, on identical cold-start input | Yes | **100% achievable** |
| **(2) DIAGNOSTIC** — cold engine vs golden CSV | Any cold engine vs `reference_static_data_aqsingle/` (warm live-production exports) | No (warm vs cold) | **< 100% by design** (F-001, F-074) |

Section **F1** below is entirely Type (1): these are the real acceptance gates. Section **F2** is entirely Type (2): these are health diagnostics whose sub-100% numbers are *expected* and, as it turns out, forensically useful (they proved the golden CSVs descend from ref1, not ref2 — F-078).

The two reference monoliths (see 01-REFERENCES.md):

- **ref1** = `reference_main_crypto` — OLDER; System-A core `modules/cycles/__init__.py` = **4247 lines**; System-B is the **standalone** `modules/cycles/misc/aqsingle.py` = **2105 lines**.
- **ref2** = `reference_main_crypto2` — NEWER (SERVER/oasusserver); System-A core `__init__.py` = **4667 lines**; System-B is **inline** (AQ-pass loop lines 3468–4106). No `aqsingle.py`.
- They are **66.9% similar** — genuinely different engines (~1/3 of code differs). This is why "vs golden" numbers diverge sharply between them (F-079).

---

## F1 — GATES: refactor vs its own reference (the 100%s)

Each track is scored against the exact monolith it was ported from, on the same cold-start npy. These are the numbers that decide whether a refactor is "done".

### F1.1 Summary — one row per track

| Track | Refactors | Reference | Gate columns | Dataset | Result |
|-------|-----------|-----------|--------------|---------|--------|
| `new_main_crypto` (A+B fused) | ref2 `__init__.py` (4667L) | **ref2** | CORE-9 + 15-col + full-CSV byte-diff | June (`rows_june_v2`) | **100.0% / 6 pairs** (F-064) |
| `new_main_crypto` (A+B fused) | ref2 | **ref2** | full-CSV byte-diff | May (after F-077 fix) | **byte-identical** (4/6 fully; 2/6 up to ref2's own crash) |
| `main_crypto` (A only) | ref1 `__init__.py` (4247L) | **ref1** | 5-col cold-start | May (`--limit 5000`) | **~87–98% / pair** (crossnum 100%) |
| `main_aqsingle` (B only) | ref1 `aqsingle.py` (2105L) | **ref1** | cold B-vs-monolith HARD fields | 6-pair feed | **100% / 6 pairs** (F-062) |
| `new_main_aqsingle` (B only) | ref1 `aqsingle.py` (2105L) | **ref1** | cold B-vs-monolith D-007 fields | 6-pair feed | **100% / 6 pairs**, 0 errors (F-070) |

Four of the five gates are at 100%. Only `main_crypto` (the frozen A-only ref1 track) is below 100% — and that gap is the subject of §F1.4.

---

### F1.2 `new_main_crypto` vs `reference_main_crypto2` — JUNE (primary gate, G4)

**What is measured:** the A+B fused output of `new_main_crypto` (run with `EngineRunner(aq=True)`) against `rows_june_v2/` (the frozen ref2 June golden, produced by `gen_ref_dashboard_csv.py` from `reference_main_crypto2`). Three nested checks, all on the **same June npy**:

- **CORE-9** columns: `time, crossnum, MR, EntryType, ExitType, action, route, TpPdLnum, TpPdLtime`.
- **Full 15-col SCORE_COLS**: CORE-9 + `AQnum, AQGTAtype, cross, open, close, formula`.
- **Full-CSV byte-diff**: every cell of every column.

`MC_id` (a per-run uuid) is excluded everywhere (D-009 / F-010). Harness: `PYTHONPATH=new_main_crypto python3.10 new_main_crypto/harness/score_parity.py [--core]` (`new_main_crypto/harness/score_parity.py`, 9021 bytes).

| Pair | CORE-9 | Full 15-col | Full-CSV byte-diff | Tracker rows | Extra rows |
|------|--------|-------------|--------------------|--------------|-----------|
| aeth  | 100.0% | 100.0% | 0 cell-diff | 1089 | 0 |
| abtc  | 100.0% | 100.0% | 0 cell-diff | 1088 | 0 |
| peth  | 100.0% | 100.0% | 0 cell-diff | 1367 | 0 |
| pbtc  | 100.0% | 100.0% | 0 cell-diff | 1161 | 0 |
| fxeth | 100.0% | 100.0% | 0 cell-diff | 1077 | 0 |
| fxbtc | 100.0% | 100.0% | 0 cell-diff | 1044 | 0 |
| **All 6** | **100.0%** | **100.0%** | **0 cell-diff, 0 extra** | 6826 total | 0 |

**Row alignment:** each generated tracker row matches the golden row 1:1 (0 extra, 0 missing). This is the strongest result in the workspace — a byte-exact reproduction of the ref2 June golden across all 6 pairs (F-064).

---

### F1.3 `new_main_crypto` vs `reference_main_crypto2` — MAY (after the poly fix, F-077)

**What is measured:** same engine, same byte-diff check, but on **May** npy — the dataset that exposed the poly-descending bug (F-076). Before the fix, poly pairs matched golden at ~3%. After FIX #2 (guard-sort ascending in `static_npy_ohlc.bars()` and `probe_ref_may._build_ohlc`, F-077), `new_main_crypto` reproduces the ref2 **May** output byte-for-byte:

| Pair | new_main_crypto May rows / ref2 May rows | Cell-diff | Status |
|------|------------------------------------------|-----------|--------|
| aeth  | 2803 / 2803 | 0 | byte-identical |
| fxeth | 2696 / 2696 | 0 | byte-identical |
| peth  | 2823 / 2823 | 0 | byte-identical |
| pbtc  | 2593 / 2593 | 0 | byte-identical |
| abtc  | — | 0 up to crash | identical up to ref2's own crash |
| fxbtc | — | 0 up to crash | identical up to ref2's own crash |

**Note on abtc / fxbtc:** ref2 itself crashes partway through those two May pairs; `new_main_crypto` reproduces ref2 **identically up to the point ref2 crashes**. That is faithful behavior, not a refactor defect — the reference is the spec (R5), including its crash. The May crash that *new_main_crypto* previously exhibited was itself a symptom of feeding poly candles backward, and was **eliminated** by F-077 (see 06-FINDINGS-AND-LESSONS.md, F-076/F-077).

> ⚠️ **Deployment caveat:** the F-077 fix was applied **on disk but is UNCOMMITTED** — `new_main_crypto/` is a manual-commit-only track (guardrail G1). The 100%/byte-exact numbers above reflect the working tree, not a committed release.

---

### F1.4 `main_crypto` vs `reference_main_crypto` — 5-col cold-start (System-A, ref1)

**What is measured:** the System-A-only output of `main_crypto` against ref1 (`reference_main_crypto`), cold-start, on **May** npy. This track is **frozen since 2026-06-30**. Columns: `time` (used to align), `crossnum`, `MR`, `TpPdLnum`, `TpPdLtime`. Rows aligned on the triple-key `(time, crossnum, action)`; AQ-pass rows dropped and `MC_id` excluded (the AQ block is out of System-A scope, F-020/F-026). Harness: `python3.10 main_crypto/tests/compare_5col_coldstart.py all --limit 5000` (`main_crypto/tests/compare_5col_coldstart.py`, 16682 bytes).

**Per-pair 5-col score (May, `--limit 5000`):**

| Pair | 5-col parity |
|------|--------------|
| aeth  | 88.7% |
| abtc  | 91.9% |
| peth  | 87.1% |
| pbtc  | 95.5% |
| fxeth | 89.3% |
| fxbtc | 98.4% |
| **Range** | **~87–98% / pair** |

**Per-column global (across the 5-col set):**

| Column | Match |
|--------|-------|
| crossnum   | **100%** |
| TpPdLtime  | 95.8% |
| TpPdLnum   | 94.1% |
| MR         | 93.4% |

`crossnum` is a perfect match on every pair; the residual gap is concentrated in `MR` and the two `TpPdL*` columns. This is the one gate not at 100%, and it is deliberately parked (frozen track) rather than chased — the newer `new_main_crypto` track (F1.2/F1.3) supersedes it for A-side work.

---

### F1.5 `main_aqsingle` and `new_main_aqsingle` vs monolith — cold B-vs-monolith oracle (System-B, ref1)

**What is measured:** two independent System-B ports of ref1's `aqsingle.py` (2105L), each scored against the monolith via the **cold B-vs-monolith oracle** (D-007) — the AQ Single story is replayed from System-A tracker rows and compared field-by-field against the monolith's own AQ output on the same feed.

- **HARD fields (must be 100%):** `VA0num, VA2num, Fpfa.SVAcnt, MRFlag.cMR, MRFlag.nMR`.
- **FLOOR fields (≥ floor):** `cCycle, DomainName, GTAtype, cMC-id, VA1num, Xpip, cMR-id`.
- **Exclusions:** uuid `cMC-id` (F-010) and `inf`↔`None` (F-041).

| Track | Refactor style | Harness | Result |
|-------|----------------|---------|--------|
| `main_aqsingle` | proven port | `main_aqsingle/tests/test_feed_compare_multipair.py` | **100% / 6 pairs** on HARD + ~71 leaf state fields (F-062) |
| `new_main_aqsingle` | from-scratch, imports nothing from main_aqsingle/main_crypto (F-067) | `new_main_aqsingle/tests/harness/feed_compare_new_vs_mainaq.py` | **100% / 6 pairs** on D-007 gate fields, **0 errors** (F-070) |

`new_main_aqsingle` additionally passes a **dual-oracle** test suite of **2677 tests** — it is checked both against the live monolith *and* against the already-proven `main_aqsingle`, and includes the MCMR / `aqsingletype` column plus the `aq_single_output` Pydantic contract (P0–P5 complete; F-067..F-070).

> The System-B **warm-CSV** number (`compare_output.py` ~46–68%) is **not** a gate — it is the golden-diagnostic and belongs to §F2 (F-001).

---

## F2 — DIAGNOSTIC: cold engine vs golden CSV (never 100%, by design)

The golden set is `reference_static_data_aqsingle/` — **six live-production DB exports with warm EMA state** (their README says "import into remote PostgreSQL `forex` DB"). Because they are warm-live and every refactor engine runs cold-start, **no cold engine can hit 100% against them** (F-001, F-074). What follows is therefore a *health diagnostic*, not an acceptance gate — but comparing **both** monoliths side-by-side against the golden set answered a real question: *which lineage produced the golden CSVs?*

### F2.0 The golden set — files, sizes, columns

Verified row counts (data rows, excluding the 1 header line):

| Golden CSV | Data rows |
|------------|-----------|
| `amarkets_ethusd.csv` | 4661 |
| `amarkets_btcusd.csv` | 4465 |
| `poly_ethusd.csv`     | 4411 |
| `poly_btcusd.csv`     | 4871 |
| `fx_ethusd.csv`       | 4323 |
| `fx_btcusd.csv`       | 4438 |

Golden columns (lowercase, verified from `poly_ethusd.csv` header): `pk, time, crossnum, mr, mc_id, entrytype, exittype, aqnum, aqgtatype, formula, action, ms_cbs_tppdl, cross_data, open, close, bid, ask, macd, signal, mdl, pdl, mdh, pdh, route, tppdlnum, tppdltime, aqsingledata, aqsingledataaqh`.

**Alignment for all §F2 tables:** rows aligned on `(time, action)` with a best per-pair tz hour-shift applied (the golden timestamps carry the production tz offset, INC-001). See 04-PARITY-METHODOLOGY.md §"Golden-diagnostic alignment".

---

### F2.1 ref1 vs golden AND ref2 vs golden — per-column (global, side by side)

**What is measured:** each monolith run cold, then compared **column-by-column** against the golden set (each column scored independently across all aligned rows — this is the *lenient* metric; it does not require a whole row to match).

| Column | ref1 vs golden | ref2 vs golden |
|--------|:--------------:|:--------------:|
| crossnum  | 100% | 99% |
| mr        | 91%  | 78% |
| aqgtatype | 67%  | 17% |
| tppdlnum  | 92%  | 59% |
| aqnum     | 91%  | 53% |
| entrytype | 98%  | 96% |
| exittype  | 96%  | 93% |
| route     | 99%  | 99% |

ref1 beats ref2 on every column, and by large margins on the AQ-derived columns (`aqgtatype` 67 vs 17, `tppdlnum` 92 vs 59, `aqnum` 91 vs 53).

---

### F2.2 ref1 vs golden AND ref2 vs golden — row-exact (per pair, side by side)

**What is measured:** the **strict** metric — a row counts only if **all compared columns match** on that row (same aligned-row set as F2.1). Row-exact is always ≤ the per-column numbers.

| Pair | ref1 row-exact | ref2 row-exact |
|------|:--------------:|:--------------:|
| peth  | **92.5%** (best) | 10.4% |
| aeth  | 41.5% | 7.6% |
| abtc  | 55.2% | 7.6% |
| pbtc  | 46.3% | 10.5% |
| fxeth | 51.4% | 7.4% |
| fxbtc | 42.2% | 11.1% |

**The decisive contrast:** ref1 lands in the **41–92.5%** band; ref2 sits at **7–11%** on every pair. A ~1/3-different engine (66.9% similar) cannot reproduce the golden rows, but ref1 largely can — especially poly (peth 92.5%).

---

### F2.3 The poly proof — peth ref1 vs golden = 100%

**What is measured:** `tppdltime, tppdlnum, mr` on peth only, over the **full 3045/3045** timestamp overlap between ref1's cold output and the golden `poly_ethusd.csv`.

| Field | peth: ref1 vs golden |
|-------|:--------------------:|
| tppdltime | 100% (3045 / 3045) |
| tppdlnum  | 100% |
| mr        | 100% |

Poly has **no tz offset** (INC-001), so the embedded timestamps line up exactly, and ref1 reproduces the golden poly rows perfectly on the full overlap. This is the single cleanest proof that **golden poly = ref1 output** (F-075, F-078).

---

### F2.4 Focused table — tppdltime / tppdlnum / mr (global, both engines)

**What is measured:** the three columns most sensitive to the ref1↔ref2 engine difference, scored globally per-column against golden (same lenient metric as F2.1).

| Field | ref1 vs golden | ref2 vs golden |
|-------|:--------------:|:--------------:|
| tppdltime | 56.5% | 53.7% |
| tppdlnum  | 91.7% | 58.6% |
| mr        | 90.5% | 78.4% |

`tppdltime` is low for **both** engines (56.5 / 53.7) — see F2.6, it is a tz artifact, not an engine gap. `tppdlnum` and `mr` cleanly separate the two lineages (ref1 91.7/90.5 vs ref2 58.6/78.4).

---

### F2.5 The `aqnum` rounding finding — 92.7%

**What is measured:** the relationship between the golden `aqnum` and each engine's raw `aqnum`, over rows where **both** carry a value.

- Golden `aqnum` = `round_up_two_decimals(ref2's raw aqnum)` on **92.7%** of both-value rows.
- ref1 **ceil-rounds to 1 decimal place**; ref2 **keeps raw 2 decimals**.

This is the mechanism behind ref1's higher per-column `aqnum` (91% vs ref2's 53% in F2.1): the golden's rounding convention happens to track ref1's family, while ref2's raw 2-dp values miss. It is a formatting/rounding difference between lineages, **not a refactor bug** (F-079).

---

### F2.6 `tppdltime` tz artifact — amarkets/fx low, poly = 100%

**What is measured:** `tppdltime` match rate per venue for both engines, isolating the effect of the production tz offset baked into the golden timestamps (INC-001).

| Venue | tz offset (INC-001) | ref1 tppdltime | ref2 tppdltime |
|-------|---------------------|:--------------:|:--------------:|
| amarkets | −7,200,000 ms (−2h) | ~30% | ~28–63% |
| fx       | +3,600,000 ms (+1h) | ~30% | ~28–63% |
| poly     | none                | **100%** | high |

The low amarkets/fx numbers are **the tz offset applied to the embedded `tppdltime` timestamp**, not a logic gap. Poly (no offset) matches at 100%, confirming the field itself is correct once the tz is neutralized. This artifact drags the *global* `tppdltime` in F2.4 down for both engines.

---

## F2.7 Conclusion of the golden diagnostic

Putting §F2 together:

1. **ref1 >> ref2 vs golden** — row-exact **41–92.5%** (ref1) versus **7–11%** (ref2), and ref1 wins every per-column comparison (F2.1).
2. **peth ref1 = 100%** on the full 3045-row poly overlap (F2.3), plus the `aqnum` rounding (F2.5) tracks the ref1 family.
3. Therefore **the golden CSVs descend from the ref1 lineage**, not ref2 (**F-078**, corroborated by F-074/F-075).
4. The ref2-vs-golden gap is the **inherent ref1↔ref2 engine difference** (66.9% similar): `aqnum` raw-vs-ceil, `aqgtatype` label sets ('GVA-ResetPost' vs 'Invalid VA0'), `tppdlnum` semantics ('C5' vs '6a'), `mr` off-by-one — **not a refactor defect** (**F-079**).
5. **Neither monolith is 100% vs golden**, and that is **correct**: golden is a warm-live export, every engine here runs cold (**F-001 / F-074**).

**Net:** the gates in §F1 are the real acceptance criteria and four of five are at 100% (the fifth, `main_crypto`, is a frozen ~87–98% A-only track). The golden diagnostic in §F2 is *supposed* to be below 100%; its value was forensic — it pinned the golden's lineage to ref1.

---

## Cross-references

- **04-PARITY-METHODOLOGY.md** — the columns, alignment keys, exclusions, and harness commands behind every table here.
- **03-DATA-SOURCES-AND-DATASETS.md** — the npy inputs and the `pipeline_runs/may_2025_A_to_B/rows*` dataset dirs named above (`rows_june_v2`, `rows_may_ref`, `rows_may_ref1`, etc.).
- **02-REFACTOR-TRACKS.md** — which package refactors what, from which reference.
- **01-REFERENCES.md** — ref1 vs ref2 monolith details, the 66.9% similarity, and the golden set.
- **06-FINDINGS-AND-LESSONS.md** — F-001, F-010, F-041, F-062, F-064, F-070, F-074..F-079, INC-001.
- **07-DATA-FLOW-AND-DECISIONS.md** — the A→B→dashboard flow and decisions D-007/D-009/D-012, guardrails G1/G4.
- **00-INDEX.md** — the map of this documentation set.
