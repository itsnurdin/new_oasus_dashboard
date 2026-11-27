# Findings Index & Key Lessons

Cross-reference index of the ground-truthed findings (F-001..F-079) plus the narrative of what was a **real bug** versus an **inherent reference-engine difference** — the "what we actually learned" layer over the raw parity numbers.

> Read the parity numbers themselves in [05-PARITY-RESULTS.md](05-PARITY-RESULTS.md); read *how* they are measured in [04-PARITY-METHODOLOGY.md](04-PARITY-METHODOLOGY.md); read *what refactors what* in [02-REFACTOR-TRACKS.md](02-REFACTOR-TRACKS.md) and *from which reference* in [01-REFERENCES.md](01-REFERENCES.md). This doc explains **why** the numbers are what they are.

---

## 1. Where findings live

The authoritative, full-length findings are one Markdown file each under `docs/ECC/findings/F-NNN-*.md`. Each one records a single ground-truthed discovery (a "finding" = a claim proven with a decisive test, distinct from an "incident" = something that broke, under `docs/ECC/incidents/`). Lessons condensed to one paragraph live in `docs/ECC/LESSONS-LEARNED.md` (L-NNN); the higher-level system picture is in `docs/SYSTEM-LINEAGE-MAP.md` + `docs/SYSTEM-LINEAGE-MAP-REPORT.md`.

- **Range on disk:** `F-001` .. `F-079` — **78 files** total. **`F-038` does not exist** (numbering skips from `F-037` to `F-039`).
- The largest finding by far is `F-012` (magroute negative-cross misclassification, ~52 KB) — a deep System-A cross-classification investigation.
- This index gives a one-line pointer per finding. Open the file under `docs/ECC/findings/` for the full evidence, tables, and code citations.

---

## 2. Findings index (F-001..F-079)

Grouped by theme. The one-liners below are drawn from the finding file titles/slugs in `docs/ECC/findings/`; the numbers inside each finding are the ground truth.

### 2.1 Parity-reference nature & provenance (the "what is the golden?" thread)

| F# | One-line summary |
|----|------------------|
| F-001 | Reference CSVs (`reference_static_data_aqsingle/`) carry production **warm EMA state**; a cold-start batch cannot match the early window. |
| F-010 | `MC_id` is a per-run **uuid** — not comparable across runs; excluded from every gate. |
| F-041 | `Xpip` `inf` gets serialized to `None`; `inf`↔`None` excluded from comparisons. |
| F-072 | Serving `new_main_crypto` on `:3000` + tz-normalized diagnostic compare vs the static golden. |
| F-074 | The static golden is a **warm live-production export**, NOT `reference_main_crypto2`'s cold-static output. |
| F-075 | The **poly** golden follows the **ref1** lineage, not ref2 — explains the ~15-row poly overlap for ref2. |
| F-078 | **DEFINITIVE:** the static golden was produced by **ref1 (`reference_main_crypto`)**, not ref2. |
| F-079 | The ref2-vs-golden gap is the **inherent ref1↔ref2 engine difference**, not a bug/missing logic. |

### 2.2 The poly May ordering bug (the one real, decisive bug of this session)

| F# | One-line summary |
|----|------------------|
| F-076 | **ROOT CAUSE** of poly ~3% match: the May poly npy is stored **DESCENDING** → `new_main_crypto` processed it **backward in time**. |
| F-077 | **FIX applied & VERIFIED:** guard-sort ascending; June gate intact at 100% byte-exact, May crash eliminated as a bonus. |

### 2.3 System-A (main_crypto vs ref1) cross/cycle/tracker mechanics

| F# | One-line summary |
|----|------------------|
| F-002 | A-side timestamp gap blocks triple-key alignment. |
| F-003 | `action`-string mismatch blocks triple alignment. |
| F-004 | Zone divergence on already-aligned rows. |
| F-005 | peth positive control proves the B-logic path. |
| F-006 | Triple key alone is insufficient for full payload parity. |
| F-007 | Replaying with a fresh engine fixes pbtc state carry-over. |
| F-008 | Triple key unlocks A-side to ~57% parity. |
| F-009 | `AQlogicAC` row-shape fix. |
| F-011 | F-009 pipeline rerun improves 5-col parity. |
| F-012 | Magroute main negative-cross-hit misclassification (largest finding). |
| F-013 | Pipeline track machinery goes dormant mid-run. |
| F-014 | abtc magroute n2ndC sign seed from the F02 transition. |
| F-015 | F02 RR resetValid / TPFS / MR1END close marker. |
| F-016 | `DataDetailTable` / `TableTransferCombine` row assembly. |
| F-017 | F02RR final-TPfake missing n1stC route recompute. |
| F-018 | `MRCEnd` order/tpaction accounting unifies void-F01 MR. |
| F-019 | 4xn1stC → F03 close marker is MP-based. |
| F-020 | History close-combine table-assembly port (System-B boundary). |
| F-021 | Remaining-divergence root map. |
| F-022 | F02RR nn1stC range "lowest tfc" typo. |
| F-023 | DoubleTrack capinsert missing `invalidcap` marking. |
| F-024 | Magroute n1stC RR-branch MP progression. |
| F-025 | Swallowed `TypeError` (cbspdl None) aborts to F03. |
| F-026 | pbtc earliest-companion `TpPdLnum` on the wrong axis (System-B boundary). |
| F-027 | `action` needs MR/close RR-space alignment (mismatch). |
| F-028 | pbtc missing tracks: `msdpl` inf / magbuy. |
| F-029 | Cap re-insert id/time drift. |
| F-030 | pbtc key7 track-active suppression. |
| F-031 | pbtc stpf03 PDL seed p-vs-n. |
| F-032 | pbtc key7 processing order. |
| F-033 | Magroute `isDone` MR-close only on +2ndC. |
| F-034 | Magroute RR 41prc branch missing. |
| F-035 | Full-month divergence root map. |
| F-036 | RR maxcap RRPZ action and MR. |
| F-037 | Birth/creation root map. |
| F-066 | System-A `main_crypto` vs `reference_main_crypto` fresh-parity snapshot (S124). |

### 2.4 System-B (`main_aqsingle` port of ref1 `aqsingle.py`)

| F# | One-line summary |
|----|------------------|
| F-039 | System-B 9 red-tests disposition. |
| F-040 | Blocker-1 session A: coexisting lineage confirmed. |
| F-042 | System-B next-roots roadmap (corrected). |
| F-043 | System-B coupled lockstate cluster. |
| F-044 | System-B parity ceiling + the authentic-tpaction path. |
| F-045 | System-B proven faithful *given* authentic tpaction. |
| F-046 | A-side tpaction exposure blocked by the main_crypto gap. |
| F-047 | Fixture-replay is fragile — the live harness is the oracle. |
| F-048 | Cold-oracle reconfirmed; Z3 outlier. |
| F-049 | Z3/Z1 `Xpip` stale on the AO root. |
| F-050 | F-043 cluster keystone pinned. |
| F-051 | Phase-D cold gap decomposed. |
| F-052 | Phase-D coverage across 6 pairs: drift is universal. |
| F-053 | FLIP-corrected multi-pair gate. |
| F-054 | System-B 100% faithful on all pairs. |
| F-055 | Output-row contract verified by equivalence. |
| F-056 | `MCMRByKey` ledger bloats per-row serialization. |
| F-062 | Full-state cold gate = **100% on all 6 pairs** (~71 leaf fields). |

### 2.5 `new_main_crypto` (A+B fused rewrite of ref2)

| F# | One-line summary |
|----|------------------|
| F-057 | peth June freeze: refactor cap-coexistence bug. |
| F-058 | Blocker-1 session B: pipe over-retains stale lineage. |
| F-059 | The AQ-pass tpaction filter is a no-op; System-A is isolated. |
| F-060 | Golden rows are System-B-seeded; System-A alone emits empty. |
| F-061 | `new_main_crypto` faithful on held-out May data. |
| F-063 | L1 red 7 tests are out-of-scope untracked System-A scaffolds. |
| F-064 | E2E `new_main_crypto` A+B matches `reference_main_crypto2` **100% on all 6** (June). |
| F-065 | May 2025 reference-vs-refactor identical up to ref2's own crash. |
| F-073 | `new_main_crypto` A + `main_aqsingle` B row-replay hybrid. |

### 2.6 `new_main_aqsingle` (from-scratch rewrite of ref1 `aqsingle.py`)

| F# | One-line summary |
|----|------------------|
| F-067 | From-scratch rewrite started (imports nothing from main_aqsingle/main_crypto). |
| F-068 | P1b wave-A green; P2/P3 blocked by session limit. |
| F-069 | P2–P4a complete: all processors + engine green. |
| F-070 | P4b/P5 complete: **100% vs monolith on all 6 pairs** (0 errors). |
| F-071 | A+B pipe wired to `new_main_aqsingle`, served on `:3000`. |

> For the four-track map (`main_crypto`, `main_aqsingle`, `new_main_aqsingle`, `new_main_crypto`) and which reference each targets, see [02-REFACTOR-TRACKS.md](02-REFACTOR-TRACKS.md).

---

## 3. Key Lessons

Five lessons carry most of the interpretive weight of this documentation set. Each answers a question that repeatedly cost sessions to answer.

### 3.1 The poly May npy was stored DESCENDING — a real data-ordering bug (F-076 → F-077)

This is the one **genuine bug** discovered in the reference-parity investigation (as opposed to inherent engine differences). It masqueraded as a catastrophic parity failure and even as a crash.

**Symptom.** The poly pairs (`peth`/`pbtc`) matched the static golden at only **~3%**, while `new_main_crypto` matched `reference_main_crypto2` at **100%** for the same pairs — a contradiction that demanded explanation.

**Root cause (F-076).** The May poly npy inputs are stored **DESCENDING** (newest candle first), inconsistent with every other input in the workspace:

| npy input | Order |
|-----------|-------|
| amarkets / fx May (`aeth`, `abtc`, `fxeth`, `fxbtc`) | ASCENDING |
| **poly May (`peth`, `pbtc`)** | **DESCENDING** (first candle `2025-06-08`, last `2025-05-02`) |
| poly June (`peth`, `pbtc`) | ASCENDING |
| all June | ASCENDING |

`new_main_crypto`'s poly provider assumed ascending input ("pass-through") and `pipeline.prepare` performed no sort, so the poly series was fed **backward in time**. Backward MACD/EMA evolution makes cross and cycle detection produce garbage — hence the ~3% golden match. (Verified ordering counts: `peth`/`pbtc` May = 53371 candles descending; the ASCENDING pairs = 54720 candles each. See [03-DATA-SOURCES-AND-DATASETS.md](03-DATA-SOURCES-AND-DATASETS.md).)

**Fix (F-077).** Two on-disk edits, both in `new_main_crypto` (manual-commit-only track, G1 — applied but **not committed**):

1. `new_main_crypto/…/infrastructure/data_sources/static_npy_ohlc.py::bars()` — added a chronological guard `bars.sort(key=lambda b: b["t"])` (ASCENDING). No-op for already-ascending npy (June + amarkets/fx); it fixes the descending May poly. `new_main_crypto` has no internal reverse, so it requires ascending input.
2. `new_main_crypto/harness/probe_ref_may.py::_build_ohlc()` — poly now feeds **DESCENDING** so the ref2 engine's internal `main1.py:27 [::-1]` reverses it back to ascending. (The old `list(raw)[::-1]` assumed ascending npy and broke on descending May poly.)

**Before → after numbers (F-077).**

| Check | Before | After |
|-------|--------|-------|
| `new_main_crypto` vs ref2 — June gate (byte-exact) | 100% | **100%** (unchanged — no regression) |
| `new_main_crypto` == ref2 on May (peth / pbtc row counts) | broken | **peth 2823/2823, pbtc 2593/2593** (0 cell-diff) |
| Decisive test: peth vs golden | 3.4% | **63.1%** |
| pbtc vs golden | ~3% | **~49%** |
| May run | **crashed** | **crash ELIMINATED** |

**The bonus.** The May crash was itself a *symptom* of the backward feed, not a separate defect — feeding the series in chronological order removed it. One data-ordering guard fixed both the parity collapse and the crash.

**Why the golden match rises only to ~63%, not 100%.** Because even correctly-ordered, the golden is a **warm live export** compared against a **cold** engine (§3.4), and for poly it is the **ref1** lineage compared against `new_main_crypto`'s **ref2** lineage (§3.2/§3.3). Fixing the ordering removed the *bug*; the residual gap is *inherent*.

### 3.2 The golden CSV is ref1's output — not ref2's (F-078, F-075)

Early sessions implicitly assumed `reference_static_data_aqsingle/` (the golden CSVs) was `reference_main_crypto2` (ref2) output. **It is not.** Running *both* monoliths on the same May static data and comparing tz-normalized against the golden settled it (F-078):

| Column (global, 6 pairs) | **ref1** (`reference_main_crypto`) | **ref2** (`reference_main_crypto2`) |
|--------------------------|-----------------------------------|-------------------------------------|
| crossnum | 100% | 99% |
| mr | **91%** | 78% |
| aqgtatype | **67%** | 17% |
| tppdlnum | **92%** | 59% |
| aqnum | **91%** | 53% |
| entrytype | 98% | 96% |
| exittype | 96% | 93% |
| route | 99% | 99% |

Row-exact per pair is even starker: **ref1 = 41.5–92.5%** (peth best at 92.5%) versus **ref2 = 7.4–11.1%**. The clincher: for **peth**, ref1 matches the golden **100%** on `tppdltime`/`tppdlnum`/`mr` across the full 3045/3045 timestamp overlap — a warm-vs-cold discrepancy could not produce a perfect poly overlap unless the golden *is* ref1's timing (F-075). Conclusion: **golden = ref1 lineage** (F-078).

**Practical consequence.** This is why the two reference monoliths matter (see [01-REFERENCES.md](01-REFERENCES.md)): `main_crypto`/`main_aqsingle`/`new_main_aqsingle` refactor **ref1** and can in principle be measured (diagnostically) against the golden; `new_main_crypto` refactors **ref2** and therefore *should not* be expected to match the golden closely — it should match **ref2** (which it does, 100% on June; §3.3, F-064). Comparing a ref2 refactor against a ref1 golden measures the ref1↔ref2 engine gap, not refactor fidelity.

### 3.3 ref1↔ref2 differences are inherent — not refactor bugs (F-079)

The two monoliths are **genuinely different engines**: difflib on the two `__init__.py` files reports **66.9% similarity** (2981 shared lines, 1337 ref1-only, 1757 ref2-only, 470 diff hunks) — about one-third differs. ref1 has System-B as a **standalone `aqsingle.py` (2105 lines)**; ref2 has System-B **inlined** in `__init__.py`. So the ref2-vs-golden gap decomposes into concrete, characterizable **behavior differences**, each proven not to be a bug (F-079, sampled on peth, 2399 aligned rows):

| Column | Nature of the inherent difference |
|--------|-----------------------------------|
| **aqnum** | ref2 emits **raw 2-decimal** (`-0.18`, `8.69`); the golden (ref1) applies `round_up_two_decimals` = ceil→1dp (`-0.1`, `8.7`). **Proven:** golden == `ceil(ref2*10)/10` on **92.7%** (572/617) of both-value rows. ref1's `aqsingle.py` rounds `AQnum`; ref2's inline AQ does not. |
| **aqgtatype** | Different **label vocabularies** — ref2 uses `'GVA-ResetPost'`, `'fpfa-lt5'`, `'sva-Fpfa'`; ref1/golden uses `'Invalid VA0'`, etc. Different AQ-classification logic and emission candles. |
| **tppdlnum** | Different **semantics** — e.g. ref2 emits `'C5'` where the golden emits `'6a'`. |
| **mr** | Off-by-one **counting** difference between the two engines. |

None of these is a missing-logic defect in a refactor; they are two different production engines that were both, at different times, the source of truth. `new_main_crypto` (ref2 refactor) faithfully reproduces **ref2's** behavior — hence 100% vs ref2 (F-064) while diverging from the ref1 golden exactly along these four axes.

### 3.4 Warm-vs-cold: the golden can never be a 100% gate for a cold engine (F-001, F-074)

The golden CSVs are **live production PostgreSQL exports** (the README even instructs importing them into a remote `forex` DB) generated by an engine carrying **months of accumulated EMA12/EMA26 state** (F-001). Any static batch run initializes EMA from the *first* npy candle, so MACD/signal differ in the early window and crosses fire at different candles. Early-window 100% parity for the amarkets/fx pairs is therefore **unreachable** without warm-start EMA injection.

F-074 confirmed this from the ref2 side: ref2's **own** cold-static May output does **not** match the golden 100% either (crossnum 99, mr 77, aqnum 56, aqgtatype 16, …) — and those numbers are virtually identical, to the decimal, to `new_main_crypto` vs the same golden. If the *reference itself* cannot hit 100% against the golden when run cold, no cold refactor can. The golden is a **diagnostic**, never a gate.

There is also a **tz-offset overlay** on the embedded `tppdltime` for the MT5 pairs (amarkets/fx) — INC-001 offsets (amarkets `-7200000 ms`, fx `+3600000 ms`, poly none) shift the *embedded* timestamp, dropping `tppdltime` to ~28–63% for both monoliths; poly (no offset) reaches 100%. See [03-DATA-SOURCES-AND-DATASETS.md](03-DATA-SOURCES-AND-DATASETS.md) and INC-001.

### 3.5 Two comparison TYPES — never conflate them

The single most important discipline in this workspace, threaded through F-001 / F-074 / F-075 / F-078 / F-079 and formalized in [04-PARITY-METHODOLOGY.md](04-PARITY-METHODOLOGY.md):

| | **Type 1 — Refactor vs ITS reference** | **Type 2 — Any cold engine vs the golden CSV** |
|---|---|---|
| What it measures | Refactor fidelity (same npy, same engine logic) | Cold-batch output vs a warm live-production export |
| Role | **THE GATE** | **DIAGNOSTIC only** |
| 100% achievable? | **Yes** (and achieved: new_main_crypto vs ref2 = 100%/6 June, F-064; main_aqsingle & new_main_aqsingle = 100%/6 cold-oracle, F-062/F-070) | **No** — warm-vs-cold + lineage differences forbid it |
| Example numbers | new_main_crypto June byte-exact 100%/6 | ref1 row-exact 41–92.5%; ref2 row-exact 7–11% |

Every parity claim in this set states which type it is, plus dataset + row count + harness command (per `.claude/rules/main_crypto.md` and L-157). A "100% match" without that scope is meaningless. When a diagnostic (Type 2) number looks alarming, the first question is always *lineage and warmth* (§3.2–§3.4), not *"which line of code is broken?"* — because in every case investigated this session, the Type-2 gap was **inherent**, and the only real code bug (§3.1) was found precisely because it violated a **Type-1** expectation (poly should be 100% vs ref2, yet the run crashed).

---

## 4. The bug-vs-inherent-difference verdict (summary)

| Observation | Verdict | Evidence |
|-------------|---------|----------|
| poly ~3% golden match + May crash | **REAL BUG** (data ordering) → fixed | F-076 / F-077 |
| golden ≠ ref2 cold output | **NOT a bug** — golden is ref1 lineage | F-078 / F-075 |
| ref2 vs golden: aqnum / aqgtatype / tppdlnum / mr gaps | **NOT a bug** — inherent ref1↔ref2 engine difference | F-079 |
| amarkets/fx early-window mismatch vs golden | **NOT a bug** — warm-vs-cold EMA | F-001 / F-074 |
| amarkets/fx `tppdltime` low vs golden | **NOT a bug** — tz offset on embedded timestamp | INC-001 (F-074) |

**Bottom line:** across the entire reference-parity investigation, exactly **one** real defect was found (the descending May poly npy, F-076), and it was fixed with a single ordering guard that also eliminated a crash (F-077). Every other apparent "gap" against the golden is an *inherent property* of comparing across engine lineages (ref1↔ref2, F-078/F-079) or across warmth states (warm-live vs cold-batch, F-001/F-074) — which is why the real gates are Type-1 refactor-vs-its-reference comparisons, all of which are green (see [05-PARITY-RESULTS.md](05-PARITY-RESULTS.md)).

---

*Sibling docs:* [00-INDEX.md](00-INDEX.md) · [01-REFERENCES.md](01-REFERENCES.md) · [02-REFACTOR-TRACKS.md](02-REFACTOR-TRACKS.md) · [03-DATA-SOURCES-AND-DATASETS.md](03-DATA-SOURCES-AND-DATASETS.md) · [04-PARITY-METHODOLOGY.md](04-PARITY-METHODOLOGY.md) · [05-PARITY-RESULTS.md](05-PARITY-RESULTS.md) · [07-DATA-FLOW-AND-DECISIONS.md](07-DATA-FLOW-AND-DECISIONS.md)
