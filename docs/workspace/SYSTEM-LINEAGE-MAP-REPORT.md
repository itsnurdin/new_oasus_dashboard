# OASUS System Lineage Mapping — Complete Report (Two References · Four Refactor Packages · Three Lineages)

> **Purpose.** The exhaustive, authoritative mapping of every OASUS engine lineage: which refactor package
> targets which reference monolith, the *measured* parity of each, the exact gate + harness that proves it,
> what is deferred, and — above all — **why these lineages must never be conflated**. This is the deep
> companion to the concise `docs/SYSTEM-LINEAGE-MAP.md`.
>
> **Authored:** 2026-07-04 (S125). **Scope discipline:** every parity number below states dataset + row count +
> harness (L-157). Numbers are *measured*, never estimated. **Sources:** `CLAUDE.md`, `.claude/rules/*`,
> findings F-001/F-010/F-020/F-026/F-035/F-060/F-062/F-064/F-065/F-066/F-067, decisions D-007/D-009/D-011/D-012.

---

## 0. TL;DR (read this first)

There are **TWO different reference monoliths** in this workspace. They are only **~67% similar** — genuinely
different engines. Built against them are **four refactor packages** grouped into **three refactor lineages**:

| # | Lineage | Reference (READ-ONLY golden) | Refactor package(s) | System | Measured status |
|---|---------|------------------------------|---------------------|--------|-----------------|
| 1a | **Older-ref, System A** | `reference_main_crypto` (4247 L) | `main_crypto/` | A (cycles) | ~**87–98%/pair** 5-col (frozen) |
| 1b | **Older-ref, System B** | `reference_main_crypto` → `aqsingle.py` (2105 L) | `main_aqsingle/` | B (AQ single) | **100%** cold-oracle, all 6 pairs |
| 1c | **Older-ref, System B (2nd impl)** | `reference_main_crypto` → `aqsingle.py` (2105 L) | `new_main_aqsingle/` | B (AQ single) | **P0–P1b done**, P2–P5 in progress |
| 2 | **Newer-ref, System A+B** | `reference_main_crypto2` (4667 L) | `new_main_crypto/` | A+B (inline) | **100%/6** (June byte-exact) |

**The one rule that prevents every mistake:** *the target package follows from **which reference the golden
data came from**, not from the package name.* "100% on one reference" says **nothing** about the other.

---

## 1. The two reference monoliths are genuinely different engines (measured)

Both are READ-ONLY golden specs (R3/R13/G2). `difflib` on `modules/cycles/__init__.py`, 2026-07-03:

| Metric | Value |
|--------|-------|
| `reference_main_crypto/…/__init__.py` | **4247 lines** (older) |
| `reference_main_crypto2/…/__init__.py` | **4667 lines** (newer, from `oasusserver` — the SERVER engine) |
| Similarity ratio | **66.9%** |
| Identical shared lines | 2981 (70.2% of ref · 63.9% of ref2) |
| Lines only in `reference_main_crypto` | 1337 |
| Lines only in `reference_main_crypto2` | 1757 |
| Diff hunks | 470 |

### 1.1 The decisive structural difference — where System B lives

| | `reference_main_crypto` (older) | `reference_main_crypto2` (newer SERVER) |
|---|---|---|
| System B (AQ single story) | **standalone module** `modules/cycles/misc/aqsingle.py` (**2105 L**) | **NO `aqsingle.py`** — AQ pass is **inline** in `__init__.py` |
| AQ-pass call site | `__init__.py:3847–3874` invokes `misc.aqsingle.AQlogic` (+ `AQlogicAC`/`AQlogicAO`) | `orders_copy` AQ-pass loop `__init__.py:3468–4106` + helpers `143–265` |
| Consequence | System A and System B are cleanly separable → two packages (`main_crypto` + `main_aqsingle`) | System A+B are fused → one package (`new_main_crypto`, `aq=True`) |

⇒ A refactor proven 100% against `reference_main_crypto2` (`new_main_crypto`) is **not** a refactor of
`reference_main_crypto`, and vice-versa. They diverge on ~1/3 of the engine.

---

## 2. The three lineages, package by package

### Lineage 1a — `main_crypto/` (System A of the OLDER reference)

| Field | Value |
|-------|-------|
| **Role** | Clean-architecture rewrite of the legacy cycle engine: HLOC → MACD/signal → cross → C1–C6 cycles → tracker rows. |
| **Spec** | `reference_main_crypto/modules/cycles/__init__.py` (4247 L), **EXCLUDING** the AQ-pass block (`3847–3874`; that is System B's job — the F-020/F-026 scope decision, user 2026-06-18). |
| **Parity gate** | 5-column cold-start: `time, crossnum, MR, TpPdLnum, TpPdLtime` vs `reference_main_crypto` on the SAME May-2025 npy; AQ-pass rows (`AQlogicAC`/`AQlogicAO`) dropped; `MC_id` (uuid, F-010) excluded; align triple-key `(time, crossnum, action)`. |
| **Harness** | `python3.10 main_crypto/tests/compare_5col_coldstart.py all --limit 5000` |
| **Inputs** | ref = `pipeline_runs/may_2025_A_to_B/rows/{pair}_orginal_main.csv` (2026-06-14) · pipe = `{pair}_may2025_rows.csv` (engine run 2026-06-28) |
| **Status** | **Frozen since 2026-06-30** (effort pivoted to `new_main_crypto`). Numbers below reflect the current committed engine. |
| **Key findings** | crossnum keystone exact (F-066); residual gaps F-012/F-026/F-029/F-035/F-036 (MR/TpPdL columns + missing route rows May 4–31). |
| **Deferred / out-of-scope** | The entire AQ pass (System B / `aqsingle.py`); the close-row MR AQ-MCMR combine (F-020); the companion-TpPdLnum history-half (F-026). |

### Lineage 1b — `main_aqsingle/` (System B of the OLDER reference — the PROVEN port)

| Field | Value |
|-------|-------|
| **Role** | Standalone port of `reference_main_crypto/modules/cycles/misc/aqsingle.py` (2105 L). Consumes System-A tracker rows (Kafka in prod, CSV in test) → AQ single story: cCycle, VA0/VA1/VA2, Xpip, zones, AC/AO. |
| **Spec** | `aqsingle.py` (2105 L). Every module docstring cites `aqsingle.py:<line>`. **Standalone** — must NEVER import from `main_crypto/aq/`. |
| **Parity gate (D-007)** | The **cold B-vs-monolith oracle**: feed a persistent engine the monolith's OWN authentic per-candle inputs on a cold run; compare field-by-field. Two-tier: **HARD** (`VA0num`/`VA2num`/`SVAcnt`/`MRFlag.cMR`/`MRFlag.nMR`) = 100%; **FLOOR** (`cCycle`/`DomainName`/`GTAtype`/`cMC-id`/`VA1num`/`Xpip`/`cMR-id`) ≥ recorded floor. Excludes only uuid `cMC-id` (F-010) + `inf`↔`None` (F-041). |
| **Harness** | `pytest main_aqsingle/tests/test_feed_compare_multipair.py -q` (all 6 pairs; F-052/F-053) · `test_feed_compare_parity.py` (peth guard) |
| **Status** | **cold-oracle = 100% on all 6 pairs × ~71 leaf state fields** (F-062, S123). |
| **NOT the gate** | The warm-CSV `compare_output.py` (~46–68%) is a **DIAGNOSTIC only** — structurally capped (F-001 warm-EMA + F-010 uuid + F-047 lossy feed). Do NOT chase it. |
| **Deferred (documented)** | `aqsingledataaqh`/ShadowSS-AQH (parallel AQH instance); MCMR *consumption* on AQlogicAC/AO companion rows (System-C join; MCMR itself is exposed/ready — LEVER-1/B33/F-055). `Zone6Check_old` (dead). |

### Lineage 1c — `new_main_aqsingle/` (System B of the OLDER reference — from-scratch 2nd impl)

| Field | Value |
|-------|-------|
| **Role** | A fresh, INDEPENDENT clean-arch Python port of the SAME `aqsingle.py` (2105 L) as `main_aqsingle`. **User decision (2026-07-03):** full from-scratch rewrite. |
| **Why a 2nd impl?** | Its value is the **cross-check**: it must agree with **BOTH** the monolith **AND** the proven `main_aqsingle` on the cold oracle. Any divergence from either localizes a bug instantly. |
| **Independence** | The package imports **NOTHING** from `main_aqsingle`/`main_crypto` (F-067). Only the *tests* import `main_aqsingle` (as a read-only oracle). |
| **Parity gate** | Inherits D-007 (cold oracle) + a **triple-oracle bonus** (new == monolith == main_aqsingle). Per-processor unit gates: **gate A** = new method vs proven `main_aqsingle` method on a branch grid (return + mutated state); **gate B** = new method vs the source-extracted monolith closure (`_extract_nested` + `_FakeGV`). |
| **Method (gold-standard)** | Every gate compares against the **live monolith function** (source-extracted, exec'd in an isolated namespace) — not a hand-copied expectation — so the port is proven faithful and can't silently drift. Quirks kept verbatim (e.g. `round_up_two_decimals` rounds to *one* decimal; inf/None/nan sentinel branch order). |
| **Status (S125, 2026-07-04)** | **P0** (`data_temp()` verbatim, 3/3) + **P1a** (`aq_formula` helpers, 122 grid tests) + **P1b** (`va_processor`: zones/cCycle/VA2/MR-MC/route/lock, dual-oracle) — **green** (348-test suite). **P2/P3** (zone/FrA/AO processors) fanned out; **P4** (full engine wiring + 6-pair cold oracle) + **P5** (MCMR + `aq_single_output` Pydantic contract) remaining. |
| **Plan** | `docs/main_aqsingle/PLAN-NEW-AQSINGLE-REWRITE.md` (full 49-def→module map, P0–P5 roadmap). Finding F-067. |

### Lineage 2 — `new_main_crypto/` (System A **+B** of the NEWER SERVER reference)

| Field | Value |
|-------|-------|
| **Role** | Clean-arch Python rewrite of `reference_main_crypto2` (4667 L). Per **D-012** it re-includes System B **inline** in `new_main_crypto/aq/` (`aq_pass.py`/`aqfn.py`/`emission.py` = port of ref2's inline AQ pass — NOT `main_aqsingle`, which ports a different reference). Toggle `aq=True`. |
| **Spec** | `reference_main_crypto2` (4667 L), READ-ONLY. **Distinct** from `reference_main_crypto` (older 4247 L). |
| **Parity gate (G4)** | `new_main_crypto/harness/score_parity.py` — **CORE-9** System-A cols (`time, crossnum, MR, EntryType, ExitType, action, route, TpPdLnum, TpPdLtime`) + full 15-col SCORE_COLS + full-CSV byte-diff, vs frozen `reference_main_crypto2` golden (`rows_june_v2/`), `MC_id` (uuid) excluded (D-009). System-B AQ cols (`AQnum`/`AQGTAtype`) not in the core gate. |
| **Harness** | `python new_main_crypto/harness/score_parity.py --core` |
| **Status** | **100% on all 6 pairs.** June: CORE-9 + full SCORE_COLS + **0 cell-diff** (F-064). May (held-out): aeth/fxeth byte-identical; other 4 identical up to the reference's OWN latent-bug crash (F-061/F-065). |

### Supporting repos (not independent engines)
- `refactor_crypto/` — thin shim / older intermediate rewrite; Phase-0 harness compares `main_crypto` vs
  `refactor_crypto` (NOT vs a reference). Ignore for reference-parity questions.
- `refactor_aqsingle/` — pure re-export shim into `main_aqsingle`.
- `new_aqset/` — EMPTY (planned future System-C rewrite).
- `new_main_crypto_rust/` — Rust skeleton (the Python `new_main_crypto` is the live track).

---

## 3. Data-flow per lineage

```
   reference_main_crypto (OLDER, 4247 L)                    reference_main_crypto2 (NEWER SERVER, 4667 L)
   ─────────────────────────────────────                    ─────────────────────────────────────────────
     ├─ System A ── refactor ─▶ main_crypto/                   └─ System A+B ── refactor ─▶ new_main_crypto/
     │              (5-col cold-start gate;                                     (aq=True; CORE-9 + full
     │               ~87–98%/pair, frozen)                                      SCORE_COLS + byte-diff = 100%/6)
     │                                                                          golden = rows_june_v2 (frozen)
     └─ System B (aqsingle.py, 2105 L)
          ├─ refactor ─▶ main_aqsingle/       (cold B-vs-monolith oracle = 100%/6)   ◀── PROVEN
          └─ refactor ─▶ new_main_aqsingle/   (from-scratch 2nd impl; triple-oracle: == monolith AND main_aqsingle)
                                                P0–P1b green; P2–P5 in progress

              ~67% code overlap between the two references (measured)  →  DO NOT CONFLATE
```

**Full pipeline (production):** `HLOC → A (cycles/tracker rows) → B (AQ single, 6 pairs) → C (AQ set / GTA)`.

**Dashboard (`localhost:3000`)** reads `{pair}_V5_maincrypto.csv` from a chosen `PIPELINE_ROWS_DIR`:
`rows_june_v2` (ref2 golden) · `rows_june_new` (new_main_crypto) · `rows_may_ref1` (reference_main_crypto May) ·
`rows_may_ref` (reference_main_crypto2 May) · `rows_may_new` (new_main_crypto May).

---

## 4. All measured parity in one place

### 4.1 System A — `main_crypto` vs `reference_main_crypto` (5-col cold-start, FULL May-2025, `--limit 5000`)
**Re-measured S125 (2026-07-04) — byte-identical to S124/F-066 (track frozen since 2026-06-30).**

| Pair | Time% (coverage) | Triple-aligned% | **5col%** | TC% | NoTime (unaligned) |
|------|------------------|-----------------|-----------|-----|--------------------|
| aeth | 95.5% | 85.2% | **88.7%** | 81.1% | 185 |
| abtc | 95.3% | 86.8% | **91.9%** | 85.1% | 170 |
| peth | 95.3% | 82.7% | **87.1%** | 77.2% | 208 |
| pbtc | 94.7% | 87.6% | **95.5%** | 89.4% | 203 |
| fxeth | 93.9% | 80.0% | **89.3%** | 77.5% | 268 |
| fxbtc | 94.6% | 91.2% | **98.4%** | 95.5% | 191 |

**Global field divergences (triple-aligned rows):**

| Field | Diffs | Total | **Match%** | Read |
|-------|-------|-------|------------|------|
| **crossnum** | 0 | 15435 | **100.0%** | Cross detection is EXACT — the hardest keystone. |
| **TpPdLtime** | 647 | 15435 | **95.8%** | Residual TpPdL timing (F-026). |
| **TpPdLnum** | 908 | 15435 | **94.1%** | Residual TpPdL numbering (F-026). |
| **MR** | 674 | 10158 | **93.4%** | Residual MR (F-012/F-020 close-combine out of scope). |

*Not 100%.* ~5% coverage gap (`NoTime` = ref rows `main_crypto` never emits — mostly missing route rows
May 4–31, F-035 track-creation timing).

### 4.2 Cross-track comparison

| Track | Reference | Gate | Result | Finding |
|-------|-----------|------|--------|---------|
| `main_crypto` (A) | reference_main_crypto | 5-col cold-start | ~87–98%/pair (crossnum 100%) | F-066 |
| `main_aqsingle` (B) | reference_main_crypto | cold B-vs-monolith oracle | **100%/6** (HARD) | F-062 |
| `new_main_aqsingle` (B, 2nd) | reference_main_crypto | triple oracle (unit + cold) | P0–P1b green; P2–P5 WIP | F-067 |
| `new_main_crypto` (A+B) | reference_main_crypto2 | CORE-9 + SCORE_COLS + byte-diff | **100%/6** (byte-exact June) | F-064/F-065 |

**Why `main_crypto` is 87–98% but `new_main_crypto` is 100%:** different reference (~67% similar) and a more
mature refactor. They are NOT comparable — measuring one against the other's golden is a category error.

---

## 5. "Which repo do I touch?" — decision table

| You have… | → Target package | Gate | NEVER do |
|-----------|------------------|------|----------|
| A golden from `reference_main_crypto2` (`rows_june_v2`) | `new_main_crypto` (`aq=True`) | CORE-9 + byte-diff | measure it against `main_aqsingle` |
| An `aqsingle.py` question / `reference_static_data_aqsingle` | `main_aqsingle` (proven) / `new_main_aqsingle` (2nd impl) | cold B-vs-monolith oracle | measure `main_aqsingle` vs `reference_main_crypto2` |
| A System-A cycle/cross/tracker question on the older ref | `main_crypto` | 5-col cold-start | compare against warm `reference_static_data_aqsingle/*.csv` (F-001) |
| A from-scratch System-B port task "from reference_main_crypto" | `new_main_aqsingle` | triple oracle | import `main_aqsingle` into the package (tests only, F-067) |

---

## 6. Parity-methodology appendix (avoid every known trap)

- **L-157 — scope or it's meaningless.** Every parity number states dataset + row count + harness command.
  "100%" alone is noise.
- **The crossnum keystone.** In the System-A 5-col gate, `crossnum` = 100% means cross detection (the hardest,
  most cascade-sensitive column) is exact; residual gaps are downstream (MR/TpPdL), not in the engine's core.
- **F-001 — warm vs cold.** `reference_static_data_aqsingle/*.csv` are production exports with **warm EMA**
  state. Cold-start `main_crypto`/`main_aqsingle` output is NOT comparable to them. The only valid System-A
  comparison is `main_crypto` vs `reference_main_crypto` on the SAME npy; the only valid System-B gate is the
  cold B-vs-monolith oracle (authentic per-candle feed), NOT the warm CSVs.
- **F-010 — uuid columns.** `MC_id`/`cMC-id` are uuids regenerated per run; excluded from every gate.
- **F-041 — `inf`↔`None`.** The monolith holds `Xpip = inf` as an in-memory sentinel; production JSON serializes
  it to `None`. Output gates sanitize non-finite floats to `None` (the golden CSVs never contain `inf`).
- **F-020 / F-026 — the A/B boundary.** System A intentionally defers the AQ-pass close-MR combine (F-020) and
  the companion-TpPdLnum history-half (F-026) to System B. Don't measure across the boundary.
- **D-007 — the April-faithful gate.** Keep the `is not None` gate (never the June truthiness — S65 regression).
  Do NOT regenerate golden CSVs to make a number move.

---

## 7. Cross-reference index

| Ref | One-line |
|-----|----------|
| **F-001** | `reference_static_data_aqsingle` CSVs are warm-EMA exports — not cold-comparable. |
| **F-010** | `MC_id`/`cMC-id` uuids are not comparable across runs — excluded from gates. |
| **F-020** | Close-row MR AQ-MCMR combine is System B's job (out of System-A scope). |
| **F-026** | Companion-TpPdLnum history-half deferred to System B (faithful rule route-first→history→None). |
| **F-035** | Missing route rows May 4–31 — System-A track-creation timing gap. |
| **F-041** | `inf`↔`None` sentinel handling in output serialization. |
| **F-047** | Lossy feed — a warm-CSV diagnostic cap, not a gate. |
| **F-052/F-053** | Flip-corrected multi-pair cold-oracle gate, all 6 pairs. |
| **F-055** | MCMR exposed/ready (LEVER-1) — consumption is System-C cross-boundary. |
| **F-060** | Golden rows are System-B-seeded; System A emits empty AQ cols by design. |
| **F-062** | `main_aqsingle` cold-oracle = 100% on all 6 pairs × ~71 leaf fields. |
| **F-064** | `new_main_crypto` A+B matches `reference_main_crypto2` 100%/6 (June, 0 cell-diff). |
| **F-065** | May held-out: `new_main_crypto` faithful to `reference_main_crypto2` up to the ref's own crash. |
| **F-066** | `main_crypto` vs `reference_main_crypto` fresh parity (this report's §4.1). |
| **F-067** | `new_main_aqsingle` from-scratch rewrite started (P0+P1a); P1b added S125. |
| **L-157** | A parity number without validated methodology/scope is misleading. |
| **D-007** | The authoritative System-B cold-oracle gate model (HARD/FLOOR, `is not None`). |
| **D-009** | Exclude `MC_id` uuid from `new_main_crypto` scoring. |
| **D-012** | `new_main_crypto` re-includes System B inline (ref2 has no `aqsingle.py`). |
| **R3/R13/G2** | `reference_main_crypto` + `reference_main_crypto2` are BOTH READ-ONLY golden specs. |

---

*End of report. Concise companion: `docs/SYSTEM-LINEAGE-MAP.md`. Repo map + rule index: root `CLAUDE.md`.*
