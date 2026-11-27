# 03 — Data Sources, NPY Ordering & Dataset Directories

> The inputs and outputs of every refactor: the raw `.npy` HLOC feeds (per pair, per month), the
> critical candle-ordering anomaly that broke poly parity (F-076/F-077), the timezone offsets
> (INC-001), the warm-live golden CSVs, the `rows*` dataset directory catalog, and the dashboard
> data path. Read alongside [02-REFACTOR-TRACKS.md](02-REFACTOR-TRACKS.md) (what refactors what),
> [04-PARITY-METHODOLOGY.md](04-PARITY-METHODOLOGY.md) (how parity is measured), and
> [05-PARITY-RESULTS.md](05-PARITY-RESULTS.md) (the numbers).

---

## 0. Where data sits in the flow

```
HLOC .npy  ──►  System A (cycles / tracker rows)  ──►  System B (AQ single story)  ──►  dashboard
(datastatic)     main_crypto / new_main_crypto            main_aqsingle / new_*             (:3000)
```

The monolith runs A then B inline, per candle. In the refactored world, each stage reads a
deterministic input and writes CSV rows that the next stage (or the dashboard) consumes. There are
three distinct classes of data on disk:

| Class | Where | Role |
|-------|-------|------|
| **Raw HLOC `.npy`** | `main_crypto/datastatic/output_ohlc_*.npy` | Cold-start engine input (the only valid refactor-vs-reference feed) |
| **Golden CSV** | `reference_static_data_aqsingle/*.csv` | Warm-live production DB export — a **diagnostic** target, not a cold gate (F-001/F-074) |
| **Pipeline outputs** | `pipeline_runs/may_2025_A_to_B/rows*/` | The CSVs each engine/lineage emits; also what the dashboard serves |

---

## 1. NPY inputs (raw HLOC feed)

### 1.1 Location & naming

```
main_crypto/datastatic/output_ohlc_{pair}_{month}.npy      # OHLC — the engine input
main_crypto/datastatic/output_bidask_{pair}_{month}.npy    # bid/ask sidecar (march is large; may/june are tiny stubs)
```

- `{month}` ∈ `march`, `may`, `june`.
- `{pair}` ∈ the six pairs below.
- Engines read the **OHLC** files. The `output_bidask_*` files exist but the may/june variants are
  ~278 B stubs; only the march bid/ask files carry real data. Parity work uses the OHLC feed.

### 1.2 The six pairs

| Pair | Platform | Instrument | NPY row format | tz-offset family |
|------|----------|-----------|----------------|------------------|
| `aeth` | amarkets | ETH/USD | MT5 tuple `(t_s, o, h, l, c, v, n, vw)` | amarkets |
| `abtc` | amarkets | BTC/USD | MT5 tuple | amarkets |
| `peth` | poly (Polygon) | ETH/USD | dict `{v,vw,o,c,h,l,t,n}` | poly (none) |
| `pbtc` | poly (Polygon) | BTC/USD | dict | poly (none) |
| `fxeth` | fx | ETH/USD | MT5 tuple | fx |
| `fxbtc` | fx | BTC/USD | MT5 tuple | fx |

**Row-format gotcha (verified):** MT5 pairs (amarkets, fx) store each candle as a raw NumPy `void`
**tuple** with the timestamp in **Unix seconds** at index 0; poly pairs store each candle as a
**dict** with the timestamp under key `"t"` in **Unix milliseconds**. Adapters must branch on
platform — see `new_main_crypto/new_main_crypto/infrastructure/data_sources/static_npy_ohlc.py:48-63`
(`poly` → `dict(r)` pass-through; MT5 → build `{o,h,l,c,t}`, `t = int(r[0]) * 1000 + offset`).

### 1.3 May candle counts + ordering (VERIFIED via `numpy`)

| Pair | May candles | Stored order | June candles | June order |
|------|-------------|--------------|--------------|-----------|
| `aeth` | 54720 | **ASCENDING** | 36244 | ASCENDING |
| `abtc` | 54720 | **ASCENDING** | — | ASCENDING |
| `peth` | 53371 | **DESCENDING** ⚠ | 35649 | ASCENDING |
| `pbtc` | 53371 | **DESCENDING** ⚠ | 35649 | ASCENDING |
| `fxeth` | 54720 | **ASCENDING** | — | ASCENDING |
| `fxbtc` | 54720 | **ASCENDING** | — | ASCENDING |

Verification (May): `peth`/`pbtc` first `t=1749370200000`, last `t=1746168000000` → newest-first
(**DESCENDING**). `aeth` first `t=1746078300`, last `t=1749365400` → oldest-first (**ASCENDING**).
June `peth`/`pbtc` first `t=1780272000000`, last `t=1782411000000` → **ASCENDING**. So the
descending anomaly is confined to the **May poly** files.

### 1.4 Why ordering matters — F-076 / F-077 (the poly parity root cause)

The cycle engines process candles **in input order with no internal reverse** on the static-npy
path. A DESCENDING feed is therefore processed **backward in time**, which corrupts poly cycle
detection.

| Finding | What |
|---------|------|
| **F-076** (root cause) | May poly npy is stored DESCENDING. `new_main_crypto`'s poly provider assumed ascending ("pass-through") and `pipeline.prepare` did no sort → candles fed **backward in time** → poly cycle detection garbage → **~3% golden match**. |
| **F-077** (fix) | Guard-sort ascending in `static_npy_ohlc.bars()` **and** `probe_ref_may._build_ohlc`. June gate stayed **100% byte-exact**; new==ref2 May reached **100%** (peth 2823, pbtc 2593); vs-golden **3%→63% (peth) / 49% (pbtc)**; the **May crash was eliminated** (the crash was a symptom of backward feeding). Decisive test: peth 3.4% → 63.1%. |

The fix is a single normalization, verified in
`static_npy_ohlc.py:64-69`:

```python
# F-076 GUARD: the engine processes candles in input order (no internal reverse), so the
# feed MUST be chronological-ASCENDING. ... but the May poly npy is stored DESCENDING → without
# this it is processed BACKWARD in time (F-076). Sort ascending by timestamp to normalize.
bars.sort(key=lambda b: b["t"])
```

Because the sort keys on the timestamp, it is a **no-op for already-ascending feeds** (June, all
amarkets/fx) — so the byte-exact June gate is preserved — and only reorders the May poly files.

> The reference monolith reverses a DESCENDING *live* poly feed on ingest via `dataRaw = dataRaw[::-1]`
> (ref2 `main1.py:27`, verified). The stored npy captured that pre-reverse order for May poly, which is why
> the refactor has to re-sort. See [06-FINDINGS-AND-LESSONS.md](06-FINDINGS-AND-LESSONS.md) (F-076/F-077).
>
> **Note:** F-077 was applied on-disk to `new_main_crypto` files which are **UNTRACKED**
> (manual-commit policy / G1) — the fix is present in the working tree, not yet committed.

### 1.5 Timezone offsets (INC-001) — two lineages, do not conflate

The embedded candle timestamp gets a platform-specific offset. **There are two different offset
tables** depending on which engine lineage you are in — mixing them silently shifts the `tppdltime`
column and tanks time-aligned parity (this is exactly what INC-001 was).

| Platform | ref1 lineage (`reference_main_crypto`, golden-CSV world) | ref2 lineage (`new_main_crypto` static path) |
|----------|--------------------------------------------------------|----------------------------------------------|
| amarkets | `-7_200_000 ms` (**−2 h**) | `-10_800_000 ms` (**−3 h**) |
| fx | `+3_600_000 ms` (**+1 h**) | `0` |
| poly | none (carries its own ms) | none (pass-through) |

- **ref1 lineage** offsets are documented in `docs/ECC/incidents/INC-001-*.md`: the original live
  offset is `fx +1h`, `amarkets −2h`. INC-001 fired when someone changed fx from `+3600000` to
  `-7200000` in ref1's `main2.py`, dropping fxeth/fxbtc to 0% — the fix restored
  `(1h if fx else -2h)`.
- **ref2 lineage** offsets are what `new_main_crypto` actually applies on the static path:
  `_AMARKETS_OFFSET_MS = -(3*60*60*1000)` and `offset = 0 if platform=='fx'`
  (`static_npy_ohlc.py:33,53`), mirroring ref2's `main2.py` line 323 (`fx ⇒ 0, else −3h`).
- **Consequence for golden diagnostics:** the offset lands on the embedded `tppdltime`, so
  amarkets/fx time-alignment vs the golden CSV is depressed for **both** references, while **poly
  (no offset) aligns at 100%** — see [05-PARITY-RESULTS.md](05-PARITY-RESULTS.md) §F2 and INC-001.

---

## 2. Golden CSV — `reference_static_data_aqsingle/`

### 2.1 What it is

Six CSVs that are **live production PostgreSQL exports** (warm EMA state), staged for re-import into
a remote `forex` DB (per the folder's `README.md`/`insert_forex_data.py`). They were produced by
the **ref1 lineage** — proven definitively in **F-078** (poly ref1-vs-golden = 100% on
`tppdltime/tppdlnum/mr`, ref1 91–100% per-column vs ref2 53–99%). See
[01-REFERENCES.md](01-REFERENCES.md) for the ref1↔ref2 distinction and
[05-PARITY-RESULTS.md](05-PARITY-RESULTS.md) §F2 for the diagnostic numbers.

### 2.2 Files & row counts (VERIFIED)

| File | Rows | Pair mapping |
|------|------|--------------|
| `amarkets_ethusd.csv` | 4661 | aeth |
| `amarkets_btcusd.csv` | 4465 | abtc |
| `poly_ethusd.csv` | 4411 | peth |
| `poly_btcusd.csv` | 4871 | pbtc |
| `fx_ethusd.csv` | 4323 | fxeth |
| `fx_btcusd.csv` | 4438 | fxbtc |

Row counts exclude the header. The folder also ships docs
(`README.md`, `INDEX.md`, `QUICKSTART.md`, `SCRIPT_DOCUMENTATION.md`, `TECHNICAL_REFERENCE.md`),
the loader `insert_forex_data.py`, and a `result_persection/` subdir.

### 2.3 Columns (VERIFIED — all lowercase)

```
pk, time, crossnum, mr, mc_id, entrytype, exittype, aqnum, aqgtatype, formula, action,
ms_cbs_tppdl, cross_data, open, close, bid, ask, macd, signal, mdl, pdl, mdh, pdh,
route, tppdlnum, tppdltime, aqsingledata, aqsingledataaqh
```

Note the **lowercase** column names and DB-export extras (`pk`, `bid`, `ask`, `aqsingledata`,
`aqsingledataaqh`) that the refactor CSVs (CamelCase, no DB keys) do not carry — the parity harness
maps aliases before scoring (see [04-PARITY-METHODOLOGY.md](04-PARITY-METHODOLOGY.md)).

### 2.4 Why it is NOT a valid 100% gate for any cold engine

The golden CSV starts from **warm EMA state** (live production), while every refactor runs the EMA
**cold** from the start of the npy. MACD/signal/cross timing therefore diverges in the early window
regardless of correctness (**F-001** warm-vs-cold + **F-074** warm-live). It is a **diagnostic**
target only — the real gates compare each refactor to *its own* reference on the *same* npy (see
[04-PARITY-METHODOLOGY.md](04-PARITY-METHODOLOGY.md) §"two comparison types").

---

## 3. Dataset directory catalog — `pipeline_runs/may_2025_A_to_B/rows*/`

Each `rows*` directory holds per-pair CSVs, almost always named `{pair}_V5_maincrypto.csv` (the
dashboard-servable name), plus lineage-specific companions. The distinguishing question for each dir
is **which A-engine × which B-engine × which reference produced it**.

### 3.1 The dirs the parity story depends on

| Directory | Files | Produced by (A × B, lineage) | Generator |
|-----------|-------|------------------------------|-----------|
| `rows/` | `{pair}_may2025_rows.csv`, `{pair}_orginal_main.csv`, `{pair}_V5_maincrypto.csv`, old V5/backups (40 files) | **main_crypto A→B pipe** (May) + **ref1 cold-start** (`_orginal_main`) + old V5 | `run_a_to_b_may2025.py` |
| `rows_may_new` | `{pair}_new_maincrypto.csv` + `{pair}_V5_maincrypto.csv` (12) | **new_main_crypto (ref2) MAY** output | `harness/gen_ref_dashboard_csv.py` family |
| `rows_june_new` | `{pair}_new_maincrypto.csv`, `_sysAonly_ref.csv`, `_V5_maincrypto.csv` (18) | **new_main_crypto (ref2) JUNE** (candidate) | new_main_crypto harness |
| `rows_june_v2` | `{pair}_V5_maincrypto.csv` (6) | **ref2 JUNE golden** (frozen) | `new_main_crypto/harness/gen_ref_dashboard_csv.py` (= reference_main_crypto2) |
| `rows_may_ref` | `{pair}_V5_maincrypto.csv` (6) | **ref2 MAY** output | `new_main_crypto/harness/probe_ref_may.py` |
| `rows_may_ref1` | `{pair}_V5_maincrypto.csv` (+ `.bak`) (7) | **ref1 monolith MAY** output | `pipeline_runs/may_2025_A_to_B/gen_ref1_may_dashboard_csv.py` |
| `rows_refactor_ab` | `{pair}_V5_maincrypto.csv` (6) | **main_crypto A + main_aqsingle B** (ref1 A→B pipe) | `run_a_to_b_may2025.py` |
| `rows_refactor_ab_new` | `{pair}_V5_maincrypto.csv` (6) | **main_crypto A + new_main_aqsingle B** (ref1 A→B pipe) | `run_a_to_b_may2025.py` |
| `rows_nmc_A_mainaqsingle_B` | `{pair}_V5_maincrypto.csv` (6) | **HYBRID: new_main_crypto A + main_aqsingle B** (row-replay) | `tools/replay_A_into_B.py` |
| `rows_nmc_A_newaqsingle_B` | `{pair}_V5_maincrypto.csv` (6) | **HYBRID: new_main_crypto A + new_main_aqsingle B** (row-replay) | `tools/replay_A_into_B.py` |
| `rows_nmc_full` | `{pair}_V5_maincrypto.csv` (6) | **new_main_crypto May + June merged** | new_main_crypto harness |

### 3.2 Reading the file suffixes inside `rows/`

The base `rows/` dir mixes several lineages of the same pair, so the suffix disambiguates:

| Suffix | Meaning |
|--------|---------|
| `_may2025_rows.csv` | main_crypto A→B pipe output (System-A + System-B, May) |
| `_orginal_main.csv` | ref1 (`reference_main_crypto`) cold-start reference output |
| `_V5_maincrypto.csv` | the dashboard-servable name (see §4) |
| `_V6_refmaincrypto.csv`, `_ref_old_script.csv`, `_V2_backup.csv`, `_full.json` | earlier/backup/JSON variants |

### 3.3 Other `rows*` dirs present (context / older runs)

`rows_june`, `rows_june_baseline`, `rows_june_reference`, `rows_june_rerun`, `rows_live7d`,
`rows_may_ref1_origSR`, `rows_serverrange` also exist. These are earlier June baselines, a 7-day
live capture, an alternate ref1-SR run, and a server-range slice — not part of the current gate
story. Treat `rows_june_v2` (ref2 June golden) and `rows_may_ref1` (ref1 May) as the authoritative
reference outputs.

> **Generator locations (VERIFIED):** `run_a_to_b_may2025.py`,
> `gen_ref1_may_dashboard_csv.py`, and `tools/replay_A_into_B.py` live under
> `pipeline_runs/may_2025_A_to_B/`; `gen_ref_dashboard_csv.py` and `probe_ref_may.py` live under
> `new_main_crypto/harness/`.

---

## 4. Dashboard data path (`:3000`)

The `dashboard/` app renders any of the §3 dataset dirs. It is a two-process app:

| Piece | Tech | Port | Reads |
|-------|------|------|-------|
| Frontend | React (Vite) | **3000** | calls relative `/api/v1/pipeline/all` |
| Backend | FastAPI | **8000** | CSV files from env `PIPELINE_ROWS_DIR` |

- **Proxy:** `dashboard/frontend/vite.config.js:8-15` — dev server on port `3000`, proxies `/api`
  → `http://localhost:8000` (override with `VITE_API_URL`), and websockets → `ws://localhost:8000`.
- **Backend CSV read:** `dashboard/backend/app/api/pipeline.py:16-28` reads
  `{pair}_V5_maincrypto.csv` for all six pairs from
  `ROWS_DIR = os.environ.get("PIPELINE_ROWS_DIR", ".../pipeline_runs/may_2025_A_to_B/rows")`.
- **Serving a specific lineage:** point `PIPELINE_ROWS_DIR` at any §3 dir whose files follow the
  `{pair}_V5_maincrypto.csv` naming (all the 6-file dirs do) — e.g. set it to
  `.../rows_june_v2` to view the ref2 June golden, or `.../rows_may_ref1` for the ref1 May output.
- **Redis** is optional; the backend degrades gracefully without it.
- Full walkthrough: `docs/dashboard/PUSH-REFERENCE-RESULTS-TO-3000.md`.

---

## 5. Cross-references

| For… | See |
|------|-----|
| The two reference monoliths (ref1 vs ref2) and the golden-CSV lineage | [01-REFERENCES.md](01-REFERENCES.md) |
| Which folder refactors what (tracks, engines) | [02-REFACTOR-TRACKS.md](02-REFACTOR-TRACKS.md) |
| Column sets, alignment keys, the two comparison types | [04-PARITY-METHODOLOGY.md](04-PARITY-METHODOLOGY.md) |
| The measured numbers (gates + golden diagnostics) | [05-PARITY-RESULTS.md](05-PARITY-RESULTS.md) |
| F-076/F-077/F-078 and INC-001 in narrative form | [06-FINDINGS-AND-LESSONS.md](06-FINDINGS-AND-LESSONS.md) |
| End-to-end data flow and design decisions | [07-DATA-FLOW-AND-DECISIONS.md](07-DATA-FLOW-AND-DECISIONS.md) |
| Doc-set map | [00-INDEX.md](00-INDEX.md) |
