# OASUS System Lineage Map — Two References, Three Refactor Tracks

> **Purpose:** the single authoritative map of which refactor repo targets which reference engine,
> the measured parity of each, and why they must never be conflated. Created S124 (2026-07-03);
> **updated 2026-07-04 (S125)** — `new_main_aqsingle` promoted to a live track (§2.5); System-A parity
> re-measured and confirmed stable (§4). Deep companion report: **`docs/SYSTEM-LINEAGE-MAP-REPORT.md`**.
> **Companion:** `CLAUDE.md` (repo map), `docs/ECC/findings/F-062/F-064/F-065/F-066/F-067`, `.claude/rules/*`.
> **Full doc + parity report set:** `docs/REFACTOR-DOCS-AND-REPORTS/` (8 files — references, tracks, data sources,
> parity methodology + results, findings, data-flow; authored via workflow + council, S125).

---

## 0. TL;DR

There are **TWO different reference monoliths** in this workspace, and **three refactor tracks** built
against them. "100% on one reference" does **NOT** imply anything about the other — they are only
**~67% similar** (measured below).

| Reference (READ-ONLY golden) | Core size | System B shape | Refactored by | Parity status |
|---|---|---|---|---|
| **`reference_main_crypto`** (older) | `modules/cycles/__init__.py` = **4247 L** | **standalone `aqsingle.py` (2105 L)** | A → `main_crypto/` · B → `main_aqsingle/` | A ~**87–98%/pair** (frozen) · B **100% cold-oracle** |
| **`reference_main_crypto2`** (newer SERVER) | `modules/cycles/__init__.py` = **4667 L** | **inline** in `__init__.py` (no aqsingle.py) | A+B → `new_main_crypto/` | **100%/6** (June byte-exact; May faithful-to-crash) |

---

## 1. The two references are genuinely different engines (measured)

`reference_main_crypto/modules/cycles/__init__.py` (4247 L) vs
`reference_main_crypto2/modules/cycles/__init__.py` (4667 L), `difflib` on 2026-07-03:

- **Similarity ratio: 66.9%** (identical shared lines: 2981 = 70.2% of ref / 63.9% of ref2).
- **1337 lines only in `reference_main_crypto`**, **1757 lines only in `reference_main_crypto2`**, **470 diff hunks**.
- **System B differs structurally:** `reference_main_crypto` has a **standalone `aqsingle.py` (2105 L)**;
  `reference_main_crypto2` has **NO `aqsingle.py`** — its AQ/single-story is **inline** in `__init__.py`
  (the `orders_copy` AQ-pass loop `3468–4106` + helpers `143–265`).

⇒ A refactor proven 100% against ref2 (`new_main_crypto`) is **not** a refactor of ref, and vice-versa.

---

## 2. The three refactor tracks

### 2.1 `main_crypto/` — System A of `reference_main_crypto` (the OLDER reference)
- **Spec:** `reference_main_crypto/modules/cycles/__init__.py` (4247 L), EXCLUDING the AQ-pass block
  (lines 3847–3874; System B is `main_aqsingle`'s job — F-020/F-026 scope decision, 2026-06-18).
- **Parity gate:** 5-col cold-start (`time, crossnum, MR, TpPdLnum, TpPdLtime`) vs
  `reference_main_crypto` on the SAME May-2025 npy, AQ-pass rows dropped, MC_id (uuid) excluded.
  Harness: `main_crypto/tests/compare_5col_coldstart.py` (align triple-key `(time,crossnum,action)`).
- **STATUS: frozen/superseded since 2026-06-30** (effort pivoted to `new_main_crypto`). See §4 for the
  fresh measurement.

### 2.2 `main_aqsingle/` — System B of `reference_main_crypto` (the OLDER reference)
- **Spec:** `reference_main_crypto/modules/cycles/misc/aqsingle.py` (2105 L) — the older reference's
  standalone System B. Every module docstring cites `aqsingle.py:<line>`. **Standalone package** — must
  NEVER import from `main_crypto/aq/` (R10 main_aqsingle). Zero `reference_main_crypto2` references.
- **Parity gate (D-007):** the **cold B-vs-monolith oracle** (`test_feed_compare_multipair.py`) — feeds a
  persistent engine the monolith's OWN authentic per-candle inputs on a cold run, field-by-field.
- **STATUS: cold-oracle = 100% on all 6 pairs × all ~71 leaf state fields** (F-062, S123). The warm-CSV
  `compare_output.py` ~46–68% is a DIAGNOSTIC only (structurally capped: F-001 warm-EMA + F-010 uuid +
  F-047 lossy feed), NOT the gate — do not chase it.
- **Deferred (out-of-MainSS, documented):** `aqsingledataaqh`/ShadowSS-AQH (parallel AQH instance) +
  MCMR *consumption* on AQlogicAC/AO companion rows (System-C cross-boundary join; MCMR is exposed/ready,
  LEVER-1/F-055). Also `Zone6Check_old` (dead). ⇒ MainSS AQ Single Story is faithful-100%; a few
  out-of-scope pieces are formally deferred, so it is not literal "every line of aqsingle.py".

### 2.3 `new_main_crypto/` — System A **+B** of `reference_main_crypto2` (the NEWER SERVER reference)
- **Spec:** `reference_main_crypto2` (4667 L). Clean-arch Python rewrite. Per **D-012** it re-includes
  System B **inline** in `new_main_crypto/aq/` (`aq_pass.py`/`aqfn.py`/`emission.py` = port of ref2's inline
  AQ pass — NOT `main_aqsingle`, which ports a different reference).
- **Parity gate (G4):** `score_parity.py` — CORE-9 System-A cols + full 15-col SCORE_COLS + full-CSV
  byte-diff, vs frozen `reference_main_crypto2` golden (`rows_june_v2/`), MC_id (uuid) excluded (D-009).
- **STATUS: 100% on all 6 pairs.** June: CORE-9 + full SCORE_COLS + **0 cell-diff** (F-064). May (held-out):
  aeth/fxeth byte-identical, other 4 identical up to the reference's OWN latent-bug crash (F-061/F-065).

### 2.5 `new_main_aqsingle/` — System B of `reference_main_crypto` (from-scratch clean-arch, 2nd impl)
- **Spec:** `reference_main_crypto/modules/cycles/misc/aqsingle.py` (2105 L) — the SAME older-reference System B
  as `main_aqsingle` (§2.2), but a fresh, INDEPENDENT Python clean-arch port. Imports NOTHING from
  `main_aqsingle`/`main_crypto` (per F-067). Its value = it must agree with BOTH the monolith AND the proven
  `main_aqsingle` on the cold oracle (a double/triple cross-check).
- **Parity gate:** inherits D-007 — the cold B-vs-monolith oracle (HARD=100%/FLOOR≥floor) **plus** a triple-oracle
  bonus (new_main_aqsingle == monolith == main_aqsingle). Per-processor unit gates compare each ported method vs
  the proven `main_aqsingle` method (gate A) and vs the source-extracted monolith closure (gate B).
- **STATUS (2026-07-04, S125): P0–P5 COMPLETE — Definition-of-Done MET.** All 11 processors + engine ported;
  **direct live-monolith cold-oracle = 100.00% NEW-vs-monolith on the D-007 gate fields, ALL 6 pairs** (0 engine
  errors, no flip toggle needed — it ports the monolith's `check_active_mrmc` directly). MCMR/`aqsingletype`
  wired engine-side + `aq_single_output` Pydantic contract frozen. **Suite 2677 / 0 fail.** NEW-vs-`main_aqsingle`
  is 64–90%/pair only because the proven port's PRODUCTION is-not-None gate diverges from the monolith without
  the F-052 flip — new_main_aqsingle is monolith-exact where main_aqsingle needs a test-only flip. See
  F-067/F-068/F-069/**F-070**, `docs/main_aqsingle/PLAN-NEW-AQSINGLE-REWRITE.md`. Workspace-local only.

### 2.4 Supporting repos (not independent engines)
- `refactor_crypto/` — thin shim / older intermediate rewrite; a Phase-0 harness compares `main_crypto`
  vs `refactor_crypto` (NOT vs a reference) — ignore for reference-parity questions.
- `refactor_aqsingle/` — pure re-export shim into `main_aqsingle`.
- `new_aqset/` — **EMPTY** (planned future System-C rewrite; 0 files).

---

## 3. Data-flow per lineage

```
reference_main_crypto (OLDER, 4247L)                 reference_main_crypto2 (NEWER SERVER, 4667L)
  ├─ System A  ── refactor ──▶ main_crypto/             └─ System A+B ── refactor ──▶ new_main_crypto/
  │                (5-col cold-start gate)                              (aq=True; CORE-9 + byte-diff gate)
  └─ System B  ── refactor ──▶ main_aqsingle/                          golden = rows_june_v2 (frozen)
      (aqsingle.py 2105L)      (cold B-vs-monolith oracle)
                        ~67% code overlap between the two references (measured)
```

Dashboard (`localhost:3000`) reads `{pair}_V5_maincrypto.csv` from a chosen `PIPELINE_ROWS_DIR`:
`rows_june_v2` (ref2 golden) · `rows_june_new` (new_main_crypto) · `rows_may_ref1` (reference_main_crypto May) ·
`rows_may_ref` (reference_main_crypto2 May) · `rows_may_new` (new_main_crypto May).

---

## 4. FRESH parity measurement — `main_crypto` (System A) vs `reference_main_crypto` (S124 2026-07-03; RE-CONFIRMED S125 2026-07-04)

> **S125 re-measurement (2026-07-04):** the canonical harness was re-run (`compare_5col_coldstart.py all
> --limit 5000`) and returned **byte-identical numbers** to the S124 table below — expected, since the track is
> frozen (no engine change since 2026-06-30). This confirms the ~87–98%/pair figures are stable, not drifting.

**Harness (canonical):** `python3.10 main_crypto/tests/compare_5col_coldstart.py all --limit 5000`
**Inputs (on disk):** main_crypto = `rows/{pair}_may2025_rows.csv` (engine run 2026-06-28) · reference =
`rows/{pair}_orginal_main.csv` (2026-06-14). **Scope:** FULL May-2025 static, all ref rows, AQ-pass rows
dropped, MC_id excluded, align triple-key `(time,crossnum,action)`. This track is frozen since 2026-06-30,
so these reflect the current committed engine state (no engine change since).

**Per-pair (full month, `--limit 5000`):**

| Pair | Time% (coverage) | Triple-aligned% | **5col%** | TC% | NoTime (unaligned) |
|------|------------------|-----------------|-----------|-----|--------------------|
| aeth | 95.5% | 85.2% | **88.7%** | 81.1% | 185 |
| abtc | 95.3% | 86.8% | **91.9%** | 85.1% | 170 |
| peth | 95.3% | 82.7% | **87.1%** | 77.2% | 208 |
| pbtc | 94.7% | 87.6% | **95.5%** | 89.4% | 203 |
| fxeth | 93.9% | 80.0% | **89.3%** | 77.5% | 268 |
| fxbtc | 94.6% | 91.2% | **98.4%** | 95.5% | 191 |

**Global field divergences (triple-aligned rows):**

| Field | Diffs | Total | **Match%** |
|-------|-------|-------|------------|
| **crossnum** | 0 | 15435 | **100.0%** |
| **TpPdLtime** | 647 | 15435 | **95.8%** |
| **TpPdLnum** | 908 | 15435 | **94.1%** |
| **MR** | 674 | 10158 | **93.4%** |

**Read:** cross detection is **exact (crossnum 100%)** — the hardest keystone. Residual gaps are in
MR / TpPdL columns (~94–96% field-level), plus a ~5% coverage gap (`NoTime` = ref rows main_crypto never
emits — mostly missing route rows May 4–31, F-035 track-creation timing). **Not 100%.** Gaps are classified
into findings F-012/F-026/F-029/F-035/F-036 (multi-session cycle-engine reconstruction), paused 2026-06-30.

**Contrast:** `main_crypto` vs `reference_main_crypto` = ~87–98%/pair (NOT 100%), whereas `new_main_crypto`
vs `reference_main_crypto2` = **100%/6**. Different reference, different maturity.

---

## 5. Answering the two common questions

**Q: Is `new_main_crypto` a 100% refactor of `reference_main_crypto`?**
No. It refactors `reference_main_crypto2` (different engine, ~67% similar) — 100% there (F-064/F-065). The
refactor of `reference_main_crypto`'s System A is `main_crypto`, currently ~87–98%/pair (§4), not 100%.

**Q: Is System B 100% refactored from `reference_main_crypto`?**
The refactor of `reference_main_crypto`'s System B (`aqsingle.py`) is `main_aqsingle` — **faithful 100% on
the cold-oracle** for the MainSS AQ Single Story (F-062), with a few out-of-MainSS pieces formally deferred
(§2.2). `new_main_crypto/aq/` does NOT port this `aqsingle.py` (it ports ref2's inline AQ).

---

## 6. Golden-rule cheat-sheet (avoid conflation)

- Target repo follows from **which reference the golden is**, not the name:
  `reference_main_crypto2` → `new_main_crypto (aq=True)`; older `aqsingle.py` / `reference_static_data` → `main_aqsingle`.
- Never measure `main_aqsingle` against `reference_main_crypto2` (wrong reference; structurally can't be 100%).
- Never measure `main_crypto` against warm `reference_static_data_aqsingle/*.csv` (F-001 warm-EMA).
- `reference_main_crypto` and `reference_main_crypto2` are BOTH READ-ONLY (R3/R13/G2).
