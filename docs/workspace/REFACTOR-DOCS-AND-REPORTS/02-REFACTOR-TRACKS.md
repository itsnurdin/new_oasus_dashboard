# Refactor Tracks — What Refactors What

> Purpose: the definitive map of every refactor package in the OASUS workspace — which reference monolith it rewrites, which System (A / B / A+B) it covers, how its parity is gated, and where it stands today.

This document is the "which folder does what" reference. Read [01-REFERENCES.md](01-REFERENCES.md) first for the two reference monoliths, then this file, then [04-PARITY-METHODOLOGY.md](04-PARITY-METHODOLOGY.md) and [05-PARITY-RESULTS.md](05-PARITY-RESULTS.md) for how the gates are measured and the numbers they produce. Datasets are catalogued in [03-DATA-SOURCES-AND-DATASETS.md](03-DATA-SOURCES-AND-DATASETS.md); findings referenced by F-number are indexed in [06-FINDINGS-AND-LESSONS.md](06-FINDINGS-AND-LESSONS.md).

---

## The two reference lineages (read this first)

There are **two** read-only golden monoliths, and they are **genuinely different engines** (66.9% line-similarity on their `__init__.py` — roughly one third differs). Every refactor track descends from exactly one of them. Getting the lineage right is the single most important thing to understand about this workspace.

| Lineage | Reference monolith | System-A core | System-B (AQ) | Tracks descended from it |
|---|---|---|---|---|
| **ref1** (OLDER) | `reference_main_crypto/` | `modules/cycles/__init__.py` — 4247 lines | **STANDALONE** `modules/cycles/misc/aqsingle.py` — 2105 lines | `main_crypto` (A), `main_aqsingle` (B), `new_main_aqsingle` (B), `refactor_crypto` (support), `refactor_aqsingle` (support) |
| **ref2** (NEWER, SERVER / oasusserver) | `reference_main_crypto2/` | `modules/cycles/__init__.py` — 4667 lines | **INLINE** in `__init__.py` (AQ-pass loop lines 3468–4106 + helpers 143–265; there is **no** `aqsingle.py`) | `new_main_crypto` (A+B fused), `new_main_crypto_rust` (skeleton) |

Because ref1 keeps System B in a separate file and ref2 fuses it into the main engine loop, the two lineages refactor into fundamentally different shapes: ref1 tracks split A and B into separate packages; the ref2 track (`new_main_crypto`) rebuilds A and B **together** and can toggle B on with a single flag. See [01-REFERENCES.md](01-REFERENCES.md) for the full monolith comparison and [06-FINDINGS-AND-LESSONS.md](06-FINDINGS-AND-LESSONS.md) F-078 for the proof that the production golden CSVs are ref1-lineage output.

---

## Master table — track → reference → system → gate → status

| Track (folder) | Refactors FROM | System | Gate (comparison target) | Status | Headline parity |
|---|---|---|---|---|---|
| **`main_crypto`** | ref1 `__init__.py` (4247L), **excl.** AQ-pass block 3847–3874 | **A** | 5-col cold-start vs `reference_main_crypto` (ref1) | **Frozen** since 2026-06-30 | ~**87–98% / pair** (crossnum **100%**) |
| **`main_aqsingle`** | ref1 `aqsingle.py` (2105L) | **B** | Cold B-vs-monolith oracle (D-007) | Proven | **100% / 6 pairs** on HARD fields (~71 leaf fields, F-062) |
| **`new_main_aqsingle`** | ref1 `aqsingle.py` (2105L) — from scratch | **B** | Dual cold-oracle (vs monolith AND vs `main_aqsingle`) | **P0–P5 COMPLETE** | **100% / 6 pairs** vs monolith (F-070), 2677 tests |
| **`new_main_crypto`** | ref2 `__init__.py` (4667L) — A+B fused | **A + B** | `score_parity.py` (CORE-9 + 15-col + byte-diff) vs `rows_june_v2` | Live track (manual-commit / G1) | **100% / 6 June byte-exact** (F-064); May byte-identical after poly fix (F-077) |
| `refactor_crypto` | ref1 (intermediate rewrite / shim) | A (+B re-export) | Phase-0 harness: `main_crypto` vs `refactor_crypto` (NOT a reference) | Support | n/a |
| `refactor_aqsingle` | — (pure re-export of `main_aqsingle.aq`) | B | none (shim) | Support | n/a |
| `new_aqset` | — (future System C) | C | none | **Empty** placeholder | n/a |
| `new_main_crypto_rust` | ref2 (Rust port of `new_main_crypto`) | A+B | none yet | Skeleton (relocated) | n/a |

Data flow the tracks sit inside: `HLOC npy → System A (cycles / tracker rows) → System B (AQ single story) → dashboard`. The monolith runs A then B inline per candle; the ref1 tracks split that boundary into two packages, while the ref2 track keeps it fused. See [07-DATA-FLOW-AND-DECISIONS.md](07-DATA-FLOW-AND-DECISIONS.md).

---

## Track 1 — `main_crypto` (System A, ref1)

**Lineage:** ref1. **System:** A only.

### What it refactors
Clean-architecture rewrite of the ref1 System-A engine, `reference_main_crypto/modules/cycles/__init__.py` (4247 lines), covering the pipeline `HLOC → MACD/signal → cross detection → C1–C6 cycles → tracker rows`.

**Explicitly out of scope: the AQ-pass block, lines 3847–3874** of the ref1 monolith. That block (`PrePostRange` + `SingletonAQtimeConfig`, `misc.aqsingle.AQlogic`, and the `AQlogicAC` / `AQlogicAO` companion-row emissions) is System B and is deferred to the `main_aqsingle` track. `main_crypto` never ports `aqsingle.py`, the `MRCEnd_data` close-counter, the close-MR combine, or the `aqsingletype` column (F-020, F-026). Line 3858 (the `"tracker"` emission) stays in scope; only its AQ-derived inputs are deferred.

### Architecture notes
The monolith is decomposed into a clean-arch package (`main_crypto/cycles/processors/…`, indicators, trading, types) following the many-small-files rule — the tracker emission that was one giant function in the monolith is split across small processor modules. The A→B pipeline runner used to produce datasets for downstream comparison is `pipeline_runs/may_2025_A_to_B/run_a_to_b_may2025.py`.

### Parity gate
5-column **cold-start** comparison against its own reference, `reference_main_crypto` (ref1), on the same npy input. Columns: `time` (used for alignment), `crossnum`, `MR`, `TpPdLnum`, `TpPdLtime`, aligned on the triple key `(time, crossnum, action)`. AQ-pass rows are dropped before scoring and `MC_id` is excluded (uuid per run, F-010).

```bash
python3.10 main_crypto/tests/compare_5col_coldstart.py all --limit 5000
```

Do **not** score `main_crypto` against the production golden CSVs in `reference_static_data_aqsingle/` — those are warm-EMA live exports and are not cold-comparable (F-001). The only valid gate is `main_crypto` vs `reference_main_crypto`. See [04-PARITY-METHODOLOGY.md](04-PARITY-METHODOLOGY.md).

### Status & headline number
**Frozen since 2026-06-30.** 5-col cold-start MAY (`--limit 5000`) per pair: aeth 88.7 · abtc 91.9 · peth 87.1 · pbtc 95.5 · fxeth 89.3 · fxbtc 98.4 (5-col %). Per-column globals: crossnum **100%**, TpPdLtime 95.8, TpPdLnum 94.1, MR 93.4. Full per-pair table in [05-PARITY-RESULTS.md](05-PARITY-RESULTS.md).

**Key F-refs:** F-020, F-026 (AQ-pass exclusion boundary), F-001 (warm-vs-cold), F-010 (MC_id excluded).

---

## Track 2 — `main_aqsingle` (System B, ref1)

**Lineage:** ref1. **System:** B only.

### What it refactors
Standalone, proven port of the ref1 System-B module `reference_main_crypto/modules/cycles/misc/aqsingle.py` (2105 lines). It consumes System-A tracker rows (Kafka `aq_single_input` in production, CSV in testing) and produces the AQ Single Story: `cCycle`, `VA0`/`VA1`/`VA2`, `Xpip`, zones, and AC/AO logic.

### Architecture notes
The core engine is `main_aqsingle/aq/engines/aq_single_engine.py`; `process()` returns a deepcopy of state (immutability). The package must **not** import from `main_crypto/aq/` — the only permitted external references are the read-only ref1 `aqsingle.py` spec and the golden data under `reference_static_data_aqsingle/`. The close-MR / MCMR counter (`mrc_end_data`, port of `aqsingle.py:270-297`) is wired in and exposed as `MCMR` in `AQSingleEngine.snapshot()` — this track is the System-B owner of the close-MR that `main_crypto` intentionally defers.

### Parity gate
**Cold B-vs-monolith oracle** (decision D-007): feed the same input to this engine and to the live ref1 monolith and compare snapshots. HARD fields (must be 100%): `VA0num, VA2num, Fpfa.SVAcnt, MRFlag.cMR, MRFlag.nMR`. FLOOR fields (must meet a floor): `cCycle, DomainName, GTAtype, cMC-id, VA1num, Xpip, cMR-id`. Excludes the uuid `cMC-id` (F-010) and `inf`↔`None` (F-041).

```bash
python -m pytest main_aqsingle/tests/test_feed_compare_multipair.py -q
```

The warm-CSV `compare_output.py` route (~46–68%) is a **diagnostic** only, not a gate — golden CSVs are warm-live (F-001).

### Status & headline number
Proven. **100% / 6 pairs** on the HARD fields, holding across ~71 leaf state fields (F-062). System-B parity is capped by System-A track-creation timing, so it tracks `main_crypto` upstream.

**Key F-refs:** F-062 (100% cold-oracle), F-001 (warm-CSV is diagnostic), F-010, F-041.

---

## Track 3 — `new_main_aqsingle` (System B, ref1, from scratch)

**Lineage:** ref1. **System:** B only.

### What it refactors
An **independent, from-scratch** clean-architecture rewrite of the same ref1 `aqsingle.py` (2105 lines) — a second, greenfield implementation of System B built to cross-check the proven `main_aqsingle`. It imports **nothing** from `main_aqsingle` or `main_crypto` (F-067), so the two System-B ports are genuinely independent.

### Architecture notes
Package layout: `new_main_aqsingle/new_main_aqsingle/aq/`. **11 processors** (verified on disk) plus an engine:

| Processor module | Role area |
|---|---|
| `aq_formula.py` | AQ formula / MCMR |
| `va_processor.py` | VA0/VA1/VA2 counters |
| `ac_processor.py` | Auto-Close |
| `ao_processor.py` | Auto-Open |
| `ao_fpfa_processor.py` | AO Fpfa |
| `fra_processor.py` | FrA |
| `zone_processor.py` | zone base |
| `zone12_processor.py` | Zone 1/2 |
| `zone3_processor.py` | Zone 3 |
| `zone6_processor.py` | Zone 6 (eGVA) |
| `dead_ports.py` | dead-code ports (fidelity) |

Engine seam: `new_main_aqsingle/new_main_aqsingle/aq/engine/aq_single_engine.py`. The track also ports MCMR / the `aqsingletype` column and defines the `aq_single_output` Pydantic contract (System-B → System-C boundary).

### Parity gate
**Dual cold-oracle** — the distinguishing feature of this track. It is validated against **both** the live ref1 monolith **and** the already-proven `main_aqsingle`, using the same D-007 field set as Track 2. 2677 tests span both oracles.

```bash
python new_main_aqsingle/tests/harness/feed_compare_new_vs_mainaq.py
```

### Status & headline number
**P0–P5 COMPLETE.** Cold-oracle **100% vs the monolith on all 6 pairs** with 0 errors (F-070), **2677 tests** green.

**Key F-refs:** F-067 (independence), F-070 (100% cold-oracle), and F-068..F-071 (rewrite series).

---

## Track 4 — `new_main_crypto` (System A + B fused, ref2)

**Lineage:** ref2 (the **only** ref2-lineage engine track). **System:** A **and** B, fused.

### What it refactors
Clean-architecture rewrite of the **newer** SERVER monolith `reference_main_crypto2/modules/cycles/__init__.py` (4667 lines). Because ref2 has System B **inline** (no `aqsingle.py`), this track rebuilds A and B together. The inline System-B AQ pass is ported to `new_main_crypto/new_main_crypto/aq/aq_pass.py` (503 lines on disk; port of the ref2 loop lines 3468–4106, decision D-012) and is turned on with `EngineRunner(aq=True)`.

### Architecture notes
The engine applies tz normalization internally via `_AMARKETS_OFFSET_MS = -(3*60*60*1000)` (**−3h**) to amarkets pairs and `0` to fx pairs; poly passes through with no offset (`static_npy_ohlc.py:33,53`). This matches the ref2 monolith exactly (`reference_main_crypto2/main2.py:323`: `0 if fx else -(3*60*60*1000)`). **Important:** this **−3h/0** is the **ref2-lineage** offset — it is DISTINCT from the ref1/INC-001 offset (amarkets −2h, fx +1h) used by the golden CSV and by the `main_crypto` A→B pipe (`run_a_to_b_may2025.py:77` `_MT5_TZ_OFFSET_MS = -2h`). Do not conflate the two (see 03-DATA-SOURCES-AND-DATASETS.md §1.5). Because the fused engine covers both systems in one pass, its gate can measure the full A+B output row rather than System A in isolation.

### Parity gate (G4)
`harness/score_parity.py`, scored against the **frozen ref2 June golden** `pipeline_runs/may_2025_A_to_B/rows_june_v2` (generated from `reference_main_crypto2`):

- **CORE-9** = `time, crossnum, MR, EntryType, ExitType, action, route, TpPdLnum, TpPdLtime`
- **Full 15-col SCORE_COLS** = CORE-9 + `AQnum, AQGTAtype, cross, open, close, formula`
- Plus a **full-CSV byte-diff**

`MC_id` uuid is excluded (D-009 / F-010).

```bash
PYTHONPATH=new_main_crypto python3.10 new_main_crypto/harness/score_parity.py --core
```

### Status & headline number
Live track, **manual-commit only** (governance G1 — files may be applied on disk but not committed until the user commits). **JUNE = 100.0% / 6** on CORE-9 + full 15-col + byte-diff (0 cell-diff, 0 extra rows; F-064). **MAY** is **full-month byte-identical** to ref2 after the poly-ordering fix (F-077): e.g. aeth 2803/2803, fxeth 2696/2696, peth 2823/2823, pbtc 2593/2593 cell-diff-free (abtc/fxbtc identical up to ref2's own crash point). Full row counts in [05-PARITY-RESULTS.md](05-PARITY-RESULTS.md).

**Key F-refs:** F-064/F-065 (June 100% / May faithful), **F-076** (root cause: May poly npy stored DESCENDING → backward processing), **F-077** (fix: guard-sort ascending; May crash eliminated), D-009/D-012.

---

## Supporting repos (not independent engines)

These exist to build harnesses, re-export code, or hold future/alternate implementations. None is a reference and none has its own parity gate against a monolith.

### `refactor_crypto` (support, ref1)
An intermediate rewrite / thin shim layer over the ref1 System-A code (contains `aq`, `core`, `cycles`, `indicators`, `trading`, `types_setup`). It is used by the Phase-0 harness that compares `main_crypto` against `refactor_crypto` — note that `refactor_crypto` is an **intermediate comparison target, not a reference monolith**. The authoritative `main_crypto` gate remains `main_crypto` vs `reference_main_crypto` (Track 1).

### `refactor_aqsingle` (support, ref1)
A **pure re-export shim**. Its `aq/__init__.py` documents itself as "shim package re-exporting from `main_aqsingle.aq`." No independent logic; it exists so downstream code can import a stable path.

### `new_aqset` (placeholder, System C)
**Empty** directory — reserved for the future System C (AQ Set Story / GTA aggregation) rewrite. The current System-C implementation lives in `main_aqset/` (Flink); `new_aqset` has no code yet.

### `new_main_crypto_rust` (skeleton, ref2)
A Rust skeleton port of the ref2-lineage `new_main_crypto` engine (Cargo workspace with `crates/`, `Cargo.toml`, protobuf `buf` config, Dockerfile; includes a `RELOCATED.md`). The **live** ref2 track is the Python `new_main_crypto`; the Rust tree is a skeleton, not the production path.

---

## Quick lineage recap

- **ref1-lineage** (older monolith, standalone `aqsingle.py`): `main_crypto` (A), `main_aqsingle` (B), `new_main_aqsingle` (B, from scratch), plus supports `refactor_crypto` and `refactor_aqsingle`.
- **ref2-lineage** (newer SERVER monolith, inline AQ): `new_main_crypto` (A+B fused), plus the `new_main_crypto_rust` skeleton.

Because the two monoliths differ by ~1/3, a number produced against ref1 is **not** interchangeable with one produced against ref2. Always name the reference when quoting a parity figure — see [04-PARITY-METHODOLOGY.md](04-PARITY-METHODOLOGY.md) (the two comparison types) and [05-PARITY-RESULTS.md](05-PARITY-RESULTS.md). For why the production golden CSVs belong to the ref1 lineage, see [01-REFERENCES.md](01-REFERENCES.md) and F-078 in [06-FINDINGS-AND-LESSONS.md](06-FINDINGS-AND-LESSONS.md).
