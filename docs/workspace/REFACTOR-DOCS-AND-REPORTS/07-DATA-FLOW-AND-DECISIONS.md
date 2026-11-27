# 07 — Data-Flow Diagrams, Decision Table & Glossary

> The map of the whole refactor set: how the two reference monoliths flow into four refactor tracks and the dashboard, which repo+dataset you use for a given goal, and what every term of art means. Read this last — it stitches together [00-INDEX.md](00-INDEX.md), [01-REFERENCES.md](01-REFERENCES.md), [02-REFACTOR-TRACKS.md](02-REFACTOR-TRACKS.md), [03-DATA-SOURCES-AND-DATASETS.md](03-DATA-SOURCES-AND-DATASETS.md), [04-PARITY-METHODOLOGY.md](04-PARITY-METHODOLOGY.md), [05-PARITY-RESULTS.md](05-PARITY-RESULTS.md), and [06-FINDINGS-AND-LESSONS.md](06-FINDINGS-AND-LESSONS.md).

---

## 1. The two lineages at a glance

There are **two reference monoliths** — genuinely different engines, **66.9% similar** by difflib on their System-A cores (2981 shared lines, 1337 ref1-only, 1757 ref2-only, 470 diff hunks; see [01-REFERENCES.md](01-REFERENCES.md)). Everything downstream inherits from one of them. Keep the lineages mentally separate — a number that is "100%" against ref2 says nothing about ref1.

| | **ref1** = `reference_main_crypto` (OLDER) | **ref2** = `reference_main_crypto2` (NEWER, from oasusserver) |
|---|---|---|
| System-A core | `modules/cycles/__init__.py` — **4247 lines** | `modules/cycles/__init__.py` — **4667 lines** |
| System-B (AQ) shape | **standalone** `modules/cycles/misc/aqsingle.py` (**2105 lines**) | **inline** in `__init__.py` (AQ-pass loop 3468–4106 + helpers 143–265); **no `aqsingle.py`** |
| Refactor children | `main_crypto` (A), `main_aqsingle` (B), `new_main_aqsingle` (B) | `new_main_crypto` (A+B fused) |
| Produced the golden CSVs? | **Yes** — `reference_static_data_aqsingle/` is ref1 lineage (F-078) | No |

Both are READ-ONLY golden specs (R3/R13/G2) — never modified. The engine runs **System A then System B inline, per candle**: `HLOC npy → A (cycles / tracker rows) → B (AQ single story) → dashboard`.

---

## 2. Data-flow diagram — references → refactor tracks → dashboard

The two lineages are drawn as separate columns. The only place they meet is the **golden CSV** (ref1 lineage) and the shared **npy inputs / dashboard** at the edges.

```
                        SHARED INPUTS  (main_crypto/datastatic/output_ohlc_{pair}_{march,may,june}.npy)
                        6 pairs: aeth abtc (amarkets)  ·  peth pbtc (poly)  ·  fxeth fxbtc (fx)
                        tz — ref1/golden lineage (INC-001): amarkets -2h · fx +1h · poly none
                             ref2 lineage (new_main_crypto): amarkets -3h · fx 0 · poly none
                        poly MAY npy stored DESCENDING (F-076) — everything else ASCENDING
                                                    │
                 ┌──────────────────────────────────┴───────────────────────────────────┐
                 ▼                                                                        ▼
   ═══════════ ref1 LINEAGE ═══════════                              ═══════════ ref2 LINEAGE ═══════════
   reference_main_crypto  (4247L __init__.py                        reference_main_crypto2 (4667L __init__.py,
     + standalone aqsingle.py 2105L)                                  AQ inline 3468–4106 + helpers 143–265)
                 │                                                                        │
                 │  ~66.9% shared core  ◄───────────  GENUINELY DIFFERENT ENGINES  ─────►│
                 │                                                                        │
      ┌──────────┼───────────────┐                                                       │
      ▼          ▼               ▼                                                        ▼
 ┌─────────┐ ┌──────────────┐ ┌────────────────────┐                       ┌──────────────────────────────┐
 │main_    │ │main_aqsingle │ │new_main_aqsingle   │                       │ new_main_crypto              │
 │crypto   │ │(System B)    │ │(System B, from-    │                       │ (System A + B FUSED)         │
 │(System A│ │standalone    │ │ scratch rewrite of │                       │ clean-arch rewrite of ref2   │
 │ only)   │ │port of       │ │ aqsingle.py, imports│                      │ EngineRunner(aq=True) runs   │
 │AQ-pass  │ │aqsingle.py   │ │ nothing from A/B)  │                       │ inline B via aq/aq_pass.py   │
 │excluded │ │(PROVEN)      │ │ P0–P5 COMPLETE     │                       │ (port of ref2 3468–4106,D012)│
 │(F-020/  │ │              │ │ MCMR + aq_single_  │                       │                              │
 │ F-026)  │ │              │ │ output contract    │                       │                              │
 │FROZEN   │ │              │ │                    │                       │                              │
 │2026-06- │ │              │ │                    │                       │                              │
 │30       │ │              │ │                    │                       │                              │
 └────┬────┘ └──────┬───────┘ └─────────┬──────────┘                       └───────────────┬──────────────┘
      │             │                   │                                                  │
      │ GATE:       │ GATE:             │ GATE: cold B-vs-monolith                         │ GATE (G4): score_parity.py
      │ 5-col cold  │ cold B-vs-        │ oracle vs ref1 aqsingle                          │ CORE-9 + 15-col + byte-diff
      │ vs ref1     │ monolith oracle   │ (dual-oracle: also vs                            │ vs rows_june_v2 (ref2 golden)
      │ (D-007)     │ (D-007)           │ proven main_aqsingle)                            │ MC_id excluded (D-009/F-010)
      ▼             ▼                   ▼                                                  ▼
  ~87–98%/pair   100%/6 pairs       100%/6 pairs                                   JUNE 100%/6 byte-exact (F-064)
  crossnum 100%  HARD fields        D-007 gate fields                              MAY byte-identical (F-077)
  (see 05)       (F-062)            (F-070)

   ─── ref1 also produced (warm, live) ──►  reference_static_data_aqsingle/*.csv  (GOLDEN, 6 CSVs)
                                            DIAGNOSTIC target only — warm-live, NOT a cold gate (F-001/F-074)
                                            ref1 row-exact 41–92.5% · ref2 7–11% ⇒ golden = ref1 (F-078)

   ─── A→B pipeline runners assemble tracker rows into dashboard CSV dataset dirs (see §4 / 03-DATA-SOURCES) ──►

                 ┌───────────────────────────────────────────────────────────────────────┐
                 ▼                                                                         ▼
        pipeline_runs/may_2025_A_to_B/rows*/  (18 dataset dirs, one CSV per pair)   ─►  DASHBOARD
                                                                                         dashboard/
                                                                                         React (vite :3000)
                                                                                         + FastAPI (:8000)
                                                                                         reads PIPELINE_ROWS_DIR
                                                                                         → point it at ANY rows* dir
```

**How to read it:** pick a lineage (left = ref1, right = ref2), follow a track down to its **gate** (the comparison that can legitimately reach 100%), then note the dataset dirs (`rows*/`) that feed the dashboard. The golden CSV sits off to the side of ref1 as a *diagnostic* target, never a gate — see [04-PARITY-METHODOLOGY.md](04-PARITY-METHODOLOGY.md) for why the two comparison **types** must never be conflated.

Supporting pieces that are **not** independent engines (see [02-REFACTOR-TRACKS.md](02-REFACTOR-TRACKS.md)): `refactor_crypto` (thin shim / Phase-0 harness intermediate — compares main_crypto vs refactor_crypto, not a reference), `refactor_aqsingle` (pure re-export shim into main_aqsingle), `new_aqset` (EMPTY, future System C), `new_main_crypto_rust` (Rust skeleton; the Python `new_main_crypto` is the live track).

---

## 3. "Which repo / dataset do I use?" — decision table

Start from your **goal**, read across to the track, the gate/harness, and the dataset dir. Details of each dataset dir are in [03-DATA-SOURCES-AND-DATASETS.md](03-DATA-SOURCES-AND-DATASETS.md); the harness commands and column sets are in [04-PARITY-METHODOLOGY.md](04-PARITY-METHODOLOGY.md); the numbers are in [05-PARITY-RESULTS.md](05-PARITY-RESULTS.md).

### 3a. By goal → track + reference

| Goal | Use this track | Compare against (reference) | Lineage |
|---|---|---|---|
| Reproduce the **ref2 SERVER engine** (A+B) exactly | `new_main_crypto` | `reference_main_crypto2` → frozen golden `rows_june_v2` | ref2 |
| Get **System-A tracker rows** the "clean" ref1 way | `main_crypto` | `reference_main_crypto` (cold, 5-col) | ref1 |
| Get the **AQ single story** (System B) — proven port | `main_aqsingle` | ref1 `aqsingle.py` (cold B-vs-monolith oracle) | ref1 |
| Get System B from an **independent from-scratch** rewrite | `new_main_aqsingle` | ref1 `aqsingle.py` (dual-oracle: monolith + main_aqsingle) | ref1 |
| **Match the golden production CSV** | *(diagnostic, no track is a 100% gate)* | `reference_static_data_aqsingle/*.csv` (warm-live, ref1) | ref1 |
| Feed the **dashboard** with any result set | *(any)* | n/a — point `PIPELINE_ROWS_DIR` at a `rows*/` dir | either |

### 3b. By comparison → harness + dataset dirs

| I want to measure… | Harness / command | Candidate dir | Reference dir |
|---|---|---|---|
| new_main_crypto A+B vs ref2 (June gate) | `PYTHONPATH=new_main_crypto python3.10 new_main_crypto/harness/score_parity.py [--core]` | `rows_june_new` | `rows_june_v2` |
| new_main_crypto vs ref2 (May) | same, May feed (F-077) | `rows_may_new` | `rows_may_ref` |
| main_crypto A vs ref1 (5-col cold) | `python3.10 main_crypto/tests/compare_5col_coldstart.py all --limit 5000` | main_crypto run | ref1 cold (`{pair}_orginal_main.csv` in `rows/`) |
| main_aqsingle B vs monolith (cold-oracle) | `main_aqsingle/tests/test_feed_compare_multipair.py` | main_aqsingle | ref1 `aqsingle.py` live |
| new_main_aqsingle B vs monolith | `new_main_aqsingle/tests/harness/feed_compare_new_vs_mainaq.py` | new_main_aqsingle | ref1 `aqsingle.py` + main_aqsingle |
| any cold engine vs golden (diagnostic) | per-column / row-exact align on `(time, action)` + tz hour-shift | any run | `reference_static_data_aqsingle/*.csv` |

### 3c. Dataset-dir cheat sheet (the 18 `rows*/` dirs)

| Dir | Contents | Lineage / role |
|---|---|---|
| `rows/` | main_crypto A→B pipe (`{pair}_may2025_rows.csv`) + ref1 cold-start (`{pair}_orginal_main.csv`) + old V5 | ref1 |
| `rows_may_new` | new_main_crypto (ref2) MAY output | ref2 |
| `rows_june_new` | new_main_crypto (ref2) JUNE candidate | ref2 |
| `rows_june_v2` | **ref2 JUNE golden** (frozen; `gen_ref_dashboard_csv.py`) | ref2 — the gate reference |
| `rows_may_ref` | ref2 MAY output (`probe_ref_may.py`) | ref2 |
| `rows_may_ref1` | ref1 monolith MAY output (`gen_ref1_may_dashboard_csv.py`) | ref1 |
| `rows_refactor_ab` | main_crypto A + main_aqsingle B (`run_a_to_b_may2025.py`) | ref1 A→B |
| `rows_refactor_ab_new` | main_crypto A + new_main_aqsingle B | ref1 A→B |
| `rows_nmc_A_mainaqsingle_B` | HYBRID: new_main_crypto A + ref1 B (row-replay, `tools/replay_A_into_B.py`) | mixed |
| `rows_nmc_A_newaqsingle_B` | HYBRID: new_main_crypto A + new_main_aqsingle B | mixed |
| `rows_nmc_full` | new_main_crypto May+June merged | ref2 |

Additional dirs present on disk (`rows_june`, `rows_june_baseline`, `rows_june_reference`, `rows_june_rerun`, `rows_live7d`, `rows_may_ref1_origSR`, `rows_serverrange`) are intermediate/experimental snapshots; treat the table above (and `rows_june_new`, the canonical new_main_crypto June candidate) as the canonical set and confirm contents before relying on the extras.

---

## 4. Golden CSV column reference

The 6 golden CSVs in `reference_static_data_aqsingle/` are **live production DB exports** (warm EMA), verified lowercase columns (from `poly_ethusd.csv` header):

```
pk, time, crossnum, mr, mc_id, entrytype, exittype, aqnum, aqgtatype, formula, action,
ms_cbs_tppdl, cross_data, open, close, bid, ask, macd, signal, mdl, pdl, mdh, pdh,
route, tppdlnum, tppdltime, aqsingledata, aqsingledataaqh
```

Row counts: `amarkets_ethusd` 4661 · `amarkets_btcusd` 4465 · `poly_ethusd` 4411 · `poly_btcusd` 4871 · `fx_ethusd` 4323 · `fx_btcusd` 4438. These are the ref1 lineage (F-074/F-078) and are **not a valid 100% gate** for any cold engine (F-001). See [03-DATA-SOURCES-AND-DATASETS.md](03-DATA-SOURCES-AND-DATASETS.md) and [05-PARITY-RESULTS.md](05-PARITY-RESULTS.md).

---

## 5. Glossary

Terms are grouped for orientation. F-numbers and paths point at the ground truth; see [06-FINDINGS-AND-LESSONS.md](06-FINDINGS-AND-LESSONS.md) for the finding details.

### 5a. Systems & pipeline stages

| Term | Meaning |
|---|---|
| **System A** | The HLOC/cycle engine: `HLOC npy → MACD/signal → cross → C1–C6 cycles → tracker rows`. In the monolith it is `modules/cycles/__init__.py`. Refactored by `main_crypto` (ref1) and by the A-half of `new_main_crypto` (ref2). |
| **System B** | The AQ Single Story: consumes A's tracker rows → cCycle, VA0/VA1/VA2, Xpip, zones, AC/AO. In ref1 it is standalone `aqsingle.py` (2105L); in ref2 it is **inline** in `__init__.py` (loop 3468–4106). Refactored by `main_aqsingle`, `new_main_aqsingle`, and the B-half of `new_main_crypto`. |
| **System C** | AQ Set Story / GTA aggregation (Flink). Out of scope here; `new_aqset` is an empty placeholder. |
| **A+B fused** | An engine that runs A then B inline per candle in one pass (ref2, and `new_main_crypto` via `EngineRunner(aq=True)`), vs ref1's split A engine + standalone B module. |
| **tracker rows** | The per-candle System-A output records that carry `time, crossnum, MR, TpPdLnum, TpPdLtime, action, route, EntryType, ExitType, …` — the unit of System-A parity scoring. |
| **AQ-pass** | The System-B block the System-A refactor **excludes** on purpose: ref1 `__init__.py` lines 3847–3874 (`AQlogic` / `AQlogicAC` / `AQlogicAO`). Deferred out of `main_crypto` scope (F-020/F-026). An AQlogic row is identifiable as `crossnum` empty AND (`AQnum` or `AQGTAtype`) set — dropped from both sides before System-A scoring. |

### 5b. Reference & lineage

| Term | Meaning |
|---|---|
| **ref1** | `reference_main_crypto` — the OLDER monolith (4247L core + standalone `aqsingle.py`). Parent of `main_crypto`, `main_aqsingle`, `new_main_aqsingle`. Produced the golden CSVs. |
| **ref2** | `reference_main_crypto2` — the NEWER SERVER monolith (4667L, AQ inline). Parent of `new_main_crypto`. |
| **golden / golden CSV** | `reference_static_data_aqsingle/*.csv` — live production DB exports (warm EMA), ref1 lineage. A **diagnostic** target, never a cold gate (F-001/F-074/F-078). |
| **poly** | The Polygon-sourced pairs `peth`/`pbtc`. Notable because the **MAY poly npy is stored DESCENDING** (newest-first) — the anomaly behind F-076; every other pair/month is ASCENDING. Poly has **no tz offset**. |
| **monolith** | Either reference `__init__.py` engine used live as the parity oracle (as opposed to a static exported CSV). |

### 5c. Parity types, gates & metrics

| Term | Meaning |
|---|---|
| **gate** | A comparison that **can and must reach 100%**: a refactor vs *its own* reference on the *same* npy with the *same* engine logic. This is what proves the refactor faithful. |
| **diagnostic** | A comparison that is *informative but not expected to hit 100%*: any cold engine vs the warm-live golden CSV. Never weaken a gate to a diagnostic (F-001). |
| **cold / cold-start** | Engine run from a cold EMA state (no warm-up carried in), reproducibly, from the npy. All gates are cold-vs-cold. |
| **warm / warm-live** | State carried from live production (warm EMA). The golden CSVs are warm; comparing them to cold output is meaningless as a gate (F-001). |
| **cold-oracle** | The System-B gate style (D-007): run the reference `aqsingle` monolith **live cold** as the oracle and compare field-by-field, rather than diffing against a stale CSV. |
| **CORE-9** | The authoritative System-A-only column set in `score_parity.py`: `time, crossnum, MR, EntryType, ExitType, action, route, TpPdLnum, TpPdLtime`. Scored with `--core`. System-B (`AQnum`, `AQGTAtype`) and price/cross cols are excluded. |
| **15-col / SCORE_COLS** | The full new_main_crypto column set: CORE-9 + `AQnum, AQGTAtype, cross, open, close, formula` (verified in `new_main_crypto/harness/score_parity.py:47`). |
| **5-col** | The main_crypto (ref1 System-A) gate columns: `time` (alignment), `crossnum`, `MR`, `TpPdLnum`, `TpPdLtime`; aligned on triple-key `(time, crossnum, action)`. |
| **HARD / FLOOR** | System-B (cold-oracle) field tiers. **HARD** must be 100%: `VA0num, VA2num, Fpfa.SVAcnt, MRFlag.cMR, MRFlag.nMR`. **FLOOR** must be ≥ a floor: `cCycle, DomainName, GTAtype, cMC-id, VA1num, Xpip, cMR-id`. |
| **row-exact vs per-column** | **per-column** match% scores each column independently; **row-exact** requires *every* scored column to match on a row — strictly lower. A gate demands row-exact 100%. |
| **byte-diff / byte-exact** | The strongest new_main_crypto check: the candidate CSV is byte-identical to the reference (0 cell-diff, 0 extra rows), on top of column/row scoring. |
| **MC_id / cMC-id uuid** | The `MC_id` column is a per-run uuid4 prefix (8 hex chars, no timestamp) — non-deterministic, so **excluded from value matching** everywhere (D-009/F-010). new_main_crypto instead checks it *structurally* (empty-parity + `^[0-9a-f]{8}$`). |
| **inf ↔ None** | A known equivalence excluded from System-B scoring: `inf` and `None` are treated as equal to avoid false mismatches (F-041). |

### 5d. Environment & mechanics

| Term | Meaning |
|---|---|
| **npy** | The HLOC input arrays `main_crypto/datastatic/output_ohlc_{pair}_{march,may,june}.npy`, one per pair per month. The single shared input to every track. |
| **tz offset** | Per-broker millisecond shift on timestamps. **Two DISTINCT conventions — do not conflate:** (1) **ref1/golden/INC-001** — amarkets `-7200000` (−2h), fx `+3600000` (+1h), poly none (also used by the `main_crypto` A→B pipe, `run_a_to_b_may2025.py:77`). (2) **ref2 lineage (`new_main_crypto`)** — amarkets **−3h** (`_AMARKETS_OFFSET_MS`), fx **0**, poly pass-through (`static_npy_ohlc.py:33,53`; ref2 `main2.py:323`). Wrong-tz timestamps depress the `tppdltime` diagnostic on amarkets/fx (poly = 100%). |
| **pairs** | The 6 instruments: `aeth`/`abtc` (amarkets ETH/BTC), `peth`/`pbtc` (poly ETH/BTC), `fxeth`/`fxbtc` (fx ETH/BTC). |
| **aqnum rounding** | golden `aqnum` = `round_up_two_decimals(ref2 raw aqnum)` on ~92.7% of rows; ref1 ceil-rounds to 1dp, ref2 keeps raw 2dp — a lineage difference, not a bug (F-079). |
| **PIPELINE_ROWS_DIR** | The dashboard backend env var: point it at any `rows*/` dir (§3c) to serve that result set at vite `:3000` / FastAPI `:8000`. See `docs/dashboard/PUSH-REFERENCE-RESULTS-TO-3000.md`. |

---

## 6. See also

- [00-INDEX.md](00-INDEX.md) — entry point / reading order for this doc set.
- [01-REFERENCES.md](01-REFERENCES.md) — the two monoliths in depth (66.9% similarity, file layouts).
- [02-REFACTOR-TRACKS.md](02-REFACTOR-TRACKS.md) — each refactor track's scope, status, and structure.
- [03-DATA-SOURCES-AND-DATASETS.md](03-DATA-SOURCES-AND-DATASETS.md) — npy inputs, orderings, dataset dirs, golden CSVs.
- [04-PARITY-METHODOLOGY.md](04-PARITY-METHODOLOGY.md) — the two comparison types, columns, keys, harnesses.
- [05-PARITY-RESULTS.md](05-PARITY-RESULTS.md) — the measured numbers per track and per pair.
- [06-FINDINGS-AND-LESSONS.md](06-FINDINGS-AND-LESSONS.md) — F-001..F-079 and the lessons behind them.
