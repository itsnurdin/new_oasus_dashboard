# reference_main_crypto2 — the SERVER's production main_crypto (V2 engine)

> Created S122-cont-7 (2026-06-26/27). The dashboard June data now comes from THIS engine.

## What it is
A copy of the server's live engine at `oasusserver:/home/nurdin/main_crypto/`, pulled to
`reference_main_crypto2/` (workspace root, **gitignored**). It is a **newer/different** engine than the
local `reference_main_crypto/`:

| | `reference_main_crypto` (old) | `reference_main_crypto2` (server, V2) |
|---|---|---|
| `modules/cycles/__init__.py` | 4247 lines | **4667 lines** |
| AQ logic | `misc/aqsingle.py` (2105 lines) | NO separate aqsingle.py (inline/restructured) |
| Data load | `main1.loaddatastatic` | `main2.Getdata.getDataHloc()` |
| poly order | as-is | `processDataRaw` reverses (`dataRaw[::-1]`) |
| non-poly tz | −3h all | amarkets −3h, **fx +0** |
| pbtc June | **CRASHES** (`frozenset(None)` AQ-pass) | **runs clean (no crash)** |

**R13 applies:** treat the copied scripts as READ-ONLY. Run via in-process monkeypatch only; never edit
them (and NEVER edit the server originals — user mandate). `.env` was copied at user request (binary scp,
contents never displayed) and is gitignored.

## How to run June static data through it
`pipeline_runs/may_2025_A_to_B/gen_v2_dashboard_csv.py <pair>` (pair ∈ aeth abtc peth pbtc fxeth fxbtc).
- Sets `sys.path`/cwd to `reference_main_crypto2`, sets `allsr_*` env (from `sr_config.py`).
- Monkeypatches `main2.Getdata.getDataHloc` → returns June npy (`main_crypto/datastatic/output_ohlc_{pair}_june.npy`)
  in the exact dict shape the engine expects (non-poly `t=int(row[0])*1000+(0 if fx else -3h)`; poly dicts as-is),
  and `getDatabidask` → None. Stubs `DatabaseHandler` (`_NoopDB`).
- Calls `main1.process_message(None, currency_pair, platform)`; dumps `modules.cycles.Transferdata_tablereal`
  → `pipeline_runs/may_2025_A_to_B/rows_june_v2/{pair}_V5_maincrypto.csv` (dashboard schema).

## ⚠️ POLY CANDLE ORDERING (critical — S122-cont-8)
The engine reverses poly input (`main1.py:27` `dataRaw=dataRaw[::-1]`) because Polygon's live
`get_aggs(sort=desc)` returns DESCENDING and the reversal restores ascending. Our June npy was fetched
ASCENDING (`list_aggs`), so it must be fed **DESCENDING** (`list(_o_raw)[::-1]`) — otherwise the engine
reverses it to descending and processes poly BACKWARDS (incomplete/mismatched output: peth stops ~2 days
early, ~40% fewer rows). The generator's poly branch does this. amarkets/fx are NOT reversed (fed as-is).

## Results (S122-cont-8, June 2026, all 6 — poly ordering FIXED)
| pair | rows | opens | closes | orphan closes | bad ExitType | unpaired | span |
|---|---|---|---|---|---|---|---|
| aeth | 1440 | 351 | 351 | 0 | 0 | 0 | → Jun 25 14:06 |
| abtc | 1457 | 369 | 369 | 0 | 0 | 0 | → Jun 25 14:06 |
| peth | 1811 | 445 | 444 | 0 | 0 | 0 | → Jun 25 14:10 |
| pbtc | 1541 | 382 | 380 | 0 | 0 | 0 | → Jun 25 14:10 |
| fxeth | 1450 | 372 | 373 | 0 | 0 | 0 | → Jun 25 14:06 |
| fxbtc | 1391 | 347 | 347 | 0 | 0 | 0 | → Jun 25 14:06 |

All 6: 0 orphan closes, 0 tuple-garbage ExitType, **0 unpaired** — every exit(c) pairs to an entry(o) of
the same MC_id. Poly now matches amarkets/fx density and full span.

## Poly data provenance (Q: same .env as server?)
YES. `june_2026_fetch/fetch_poly_june.py` reads `API_KEY_NEW` from the server's
`/home/nurdin/main_crypto/.env` in-process (key never printed), fetching `X:ETHUSD`/`X:BTCUSD` 1-min
aggregates Jun 1–27 — same key/source the server's live engine uses. Raw npy is 100% complete (no gaps).

## Deployment
Deployed all 6 to `dashboard2` server (`/home/admin/dashboard2/data/rows/`). Backup:
`rows_v2_backup_20260626_234948`. Rollback: `cp rows_v2_backup_20260626_234948/*.csv data/rows/`.
Caveat: V2 has fewer rows / slightly different spans than the prior reference deploy (newer engine) — it is
the server's own authoritative output.

## Why this superseded the refactor fix
The `main_crypto` refactor emits orphan AQlogicAC close rows for every pair (516 pbtc); multiple surgical
fixes (engine gate, FIX-10 gate, `_emit_close_row` MC_id guard) all failed the empirical aeth test
(stayed 543) — the refactor's deferred AQ-pass row-set is too divergent to fix without a pbtc oracle.
The server's own engine produces clean paired output directly, so we use it.
