# OASUS Refactor & Parity — Documentation and Report Set

> **The single authoritative documentation + parity report for the OASUS refactor effort.** Covers every
> reference monolith and every refactor package: what refactors what, from which reference, on what data, how
> parity is measured, and the exact measured percentages. Authored S125 (2026-07-05); numbers ground-truthed
> this session. Companion: `docs/SYSTEM-LINEAGE-MAP.md`, `docs/SYSTEM-LINEAGE-MAP-REPORT.md`, `docs/ECC/findings/`.

---

## 0. The big picture in one screen

**2 reference monoliths** (READ-ONLY golden specs, ~67% similar → *different engines*):
- **ref1 = `reference_main_crypto`** (older): System A `__init__.py` 4247 L + **standalone `aqsingle.py` 2105 L** (System B).
- **ref2 = `reference_main_crypto2`** (newer/SERVER): `__init__.py` 4667 L, **System B INLINE** (no `aqsingle.py`).

**4 refactor tracks** (+ supporting shims):
| Track | Refactors | System | Gate result |
|-------|-----------|--------|-------------|
| `main_crypto` | ref1 | A | 5-col cold-start ~**87–98%/pair** (crossnum 100%); frozen |
| `main_aqsingle` | ref1 | B | cold-oracle **100%/6** |
| `new_main_aqsingle` | ref1 (from-scratch) | B | cold-oracle **100%/6**, 2677 tests |
| `new_main_crypto` | ref2 | A+B fused | **100%/6 June byte-exact**; May full-month byte-identical |

**1 production golden** = `reference_static_data_aqsingle/*.csv` — a **warm live-production DB export** produced by the **ref1 lineage** (not ref2, not cold-static).

---

## 1. The one distinction that resolves every question

There are **two fundamentally different comparisons** — never conflate them:

| | Type ① — **the GATE** | Type ② — **the DIAGNOSTIC** |
|---|---|---|
| What | Refactor **vs the reference it copies** (same npy, same engine logic) | Any **cold engine vs the warm golden CSV** |
| Example | new_main_crypto vs reference_main_crypto2 | ref1/ref2 vs reference_static_data_aqsingle |
| Achievable | **100%** (verified) | **< 100% by design** (warm-vs-cold, F-001/F-074) |

A "100%" claim in this repo is always Type ① (refactor vs its reference). The golden-CSV numbers are Type ② —
they are a diagnostic, never a 100% gate. See `04-PARITY-METHODOLOGY.md`.

---

## 2. Document map

| File | Contents |
|------|----------|
| `01-REFERENCES.md` | The two reference monoliths — sizes, System-A/B structure, 66.9% similarity, why never conflate |
| `02-REFACTOR-TRACKS.md` | Every refactor package — from-what-to-what, architecture, gate, status, lineage |
| `03-DATA-SOURCES-AND-DATASETS.md` | npy inputs + ordering (poly-May descending), tz offsets, golden CSV, `rows_*` dataset catalog, dashboard path |
| `04-PARITY-METHODOLOGY.md` | The two comparison types; per-gate columns/rows/keys/exclusions/harness; per-column vs row-exact |
| `05-PARITY-RESULTS.md` | **THE REPORT** — all measured %: gates (100%s) + golden diagnostics (ref1 vs ref2), with the exact columns/rows per table |
| `06-FINDINGS-AND-LESSONS.md` | F-001..F-079 index + key lessons (poly bug+fix, golden=ref1, ref1↔ref2 differences, warm/cold) |
| `07-DATA-FLOW-AND-DECISIONS.md` | Data-flow diagrams, "which repo do I use" decision table, glossary |

---

## 3. Executive parity summary (headline numbers)

**Gates (Type ① — refactor vs its reference):**
- `new_main_crypto` vs **ref2**: **100.0% / 6 pairs, June byte-exact** (CORE-9 + full 15-col + full-CSV byte-diff); **May full-month byte-identical** after the poly-order fix (F-077) — peth 2823/2823, pbtc 2593/2593, aeth/fxeth full-month, abtc/fxbtc identical-to-crash.
- `main_crypto` vs **ref1**: 5-col cold-start ~**87–98%/pair** (crossnum **100%**); frozen 2026-06-30.
- `main_aqsingle` & `new_main_aqsingle` vs monolith: cold-oracle **100% / 6 pairs**.

**Diagnostic (Type ② — vs the warm golden CSV) — NOT a gate, < 100% by design:**
- **ref1 vs golden** ≫ **ref2 vs golden** (row-exact 41–92.5% vs 7–11%) ⇒ **the golden is ref1's output** (F-078). peth ref1 = 100% on tppdltime/tppdlnum/mr (full overlap).

Full tables + the exact columns/rows behind each number: `05-PARITY-RESULTS.md`.

---

## 4. Answers to the recurring questions

- **Is new_main_crypto a 100% refactor?** Yes — of **ref2** (`reference_main_crypto2`): 100% June byte-exact, May full-month byte-identical. That is Type ①.
- **Then why doesn't it match `reference_static_data_aqsingle`?** Because that golden is **ref1's warm-live production output**, a *different engine + different (warm) condition* (F-074/F-078/F-079). Even ref2 itself only matches it partially; even ref1 (its own lineage) only ~41–92.5% cold (warm-vs-cold, F-001).
- **Was there ever a real bug?** One: the **May poly npy stored DESCENDING → processed backward** (F-076), **fixed** in F-077 (guard sort ascending) — after which the gates stayed 100% and the May crash was eliminated. Everything else "different" is inherent ref1↔ref2 engine divergence (F-079), not a bug.

---

*Every number here is reproduced with its methodology in `04-` and `05-`. Do not cite a percentage without its
comparison type (gate vs diagnostic) and the columns/rows it was measured on.*
