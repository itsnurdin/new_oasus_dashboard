# TROUBLESHOOTING — new_main_crypto (error → exact fix)

> Append known errors + exact fixes. Check BEFORE debugging.

## Parity gate fails

### `extra_rows != 0` (row-count delta)
Row alignment is broken → % scores meaningless. Causes:
- Upsert order wrong (replace-vs-append) → duplicate/missing tracker rows. Fix: match `DataDetailTable 'tracker'`
  exactly — replace last row iff its `MC_id is None`, else append (L-010).
- AQlogic rows not dropped on one side. Fix: `score_parity` drops rows where `crossnum` empty AND
  (`AQnum` or `AQGTAtype`) set, on BOTH sides.
- Poly fed wrong direction → wildly different row count. Fix: feed poly DESCENDING (L-006).

### `row_exact_pct < 100` but `crossnum` matches
Diff is in a later column (MR/TpPdL/EntryType/ExitType/route). Inspect the first ~20 mismatches printed by
`score_parity`. Usually a route-builder or table-emission divergence (P5/P8). Re-verify against captured
reference inputs.

### `crossnum` diverges
CROSS sequence wrong (P3) — the keystone. Check EMA cold-start (L-001) and `last_cross` persistence (L-002).
A macd/signal diff at candle 1 cascades here.

### MC_id structural check fails (present/empty mismatch, or non-8-hex)
Per D-009, `MC_id` is a PURE 8-hex uuid (no timestamp suffix) — scored STRUCTURALLY only: `(ref-empty ==
cand-empty)` AND (when non-empty) candidate matches `^[0-9a-f]{8}$`, NEVER by value. A failure means a track
was minted where the reference emitted an empty MC_id (or vice-versa), or the id format drifted. Check that
`tracker_id.mint_track_id` produces the uuid at the SAME candle the reference does, and that empty-vs-present
matches row-for-row. (The earlier "timestamp suffix" framing was wrong — corrected by D-009.)

## Engine run errors

### peth/pbtc output stops ~2 days early / ~40% fewer rows
Poly fed ascending → engine `[::-1]` made it descending → processed backwards. Fix: `StaticNpyOHLCProvider`
must feed poly DESCENDING (L-006). (See the fuller entry "Poly peth/pbtc output ~40% shorter / stops early"
below for the exact row-count symptom and L-019/L-035.)

### OOM / very slow on full-month run
`SRManager.setlines` is O(n²·m) (L-007). Run a fresh subprocess per pair; don't run all 6 in one process for
heavy reference probes.

### Hang / network call during a "static" run
Something called a live path: `news.initialize()` (HTTP dailyfx.com — L-014), `Getdata.getDataHloc` (Polygon),
MT5 init, or `DatabaseHandler.connect`. Fix: ensure the static path uses `StaticNpyOHLCProvider`/`NoopTickProvider`/
`CsvRowSink` and never imports a live adapter; the reference harness must stub `Getdata`/`getDatabidask`/`DatabaseHandler`.

### Cross-pair contamination (pair B output depends on pair A)
A module-level global leaked. Fix: ensure `EngineState.fresh()` per pair builds independent instances; nothing
in `domain/` holds module-level mutable state. `manager.object_dict`, EMA state, `last_cross`, `idn`, SRM, and
all ~40 cycle vars must be per-EngineState (L-011/L-012).

### zsh `no matches found: http://...?...`
A `?` in a URL triggers zsh globbing in Bash tool calls. Quote the URL.

### Engine crashes on May-2025 data — `Magroute … magroute['route']` TypeError or `F02RRTrack RMSCode=[…][0]` IndexError
May data triggers latent reference bugs that June never exercises. Two crash sites:
- `domain/routes/mag_route.py` 5 route-recording assignments (`n1stC/nn2ndC/nn1stC/nnn2ndC/nnnn2ndC_route`) with
  no None-guard → `TypeError` when `magroute is None`. Fix (D-013): `"" if magroute is None else magroute['route']`
  — the exact pattern the reference uses for the deepest sibling `nnnnn2ndC_route` at `:1599` (port `:719`).
- `domain/routes/f02_f03.py` 3 `RMSCode = […][0]` sites → `IndexError` on empty list. Fix (D-013): apply the
  reference's own `rmstmp` len-guard from `__init__.py:1160-1164` (`if len(rmstmp)!=0: data["RMSCode"]=rmstmp[0]`).
Verify June parity is 100%/6 after adding guards (the guarded branches must never fire on June data).

### `3xn2ndC` crash — `magnetic_route()` returns None, orphan SA(o) left unmatched
`C5_Double` track reaches the `3xn2ndC` branch; `magnetic_route()` returns None for 2nd-cross MagCrossTypes (no
dispatcher branch) → any dereference of `magroute['route']` crashes. Fix (D-015): in `domain/routes/mag_route.py`,
3xn2ndC branch, add `if magroute is None:` as the FIRST sub-case — replicate void_F01 (close the open SA via
RMSCode → SA(c), MP=3, DeleteTrack=True, reset Start_Caproute/ActiveC5_RR/C5_RR). Make F021/F024/void_F01/
EntryLogType existing cases `elif`. Verify June 100%/6 after the fix (the guard fires only at 3xn2ndC+magroute=None;
June never produces that condition). See D-015.

### `score_parity` drops sharply on aeth after adding a mag-route guard — "only one active mag-route" type rule
Adding any rule that drops/blocks a mag-route track when another is already active WILL break June parity for
aeth. June 2026-06-06 14:19 LEGITIMATELY creates a parallel mag-route while another is active. The reference
engine deliberately allows concurrent mag-routes — it is by design, not a bug. REVERT immediately; concurrent
routes are valid reference behavior. Do not re-implement. See D-014 and L-032.

### `'SRManager' object has no attribute 'nextS'`
Caused by SR lines that do not bracket the current price. The server `.env allsr_ethusd_poly` (91 lines, min
1830) is stale for ETH at ~1610; `SRManager.setlines` finds no bracket → object never gets `nextS`. Fix: use
`sr_config.py` bracket constants — `ETH_SR` (96 lines, 1495–5012) and `BTC_SR` (50 lines, 40000–113500). Source:
`pipeline_runs/may_2025_A_to_B/sr_config.py`. Use `StaticSRConfigProvider` (reads `sr_config.SR_LEVELS`) or set
the `allsr_*` env vars from `sr_config` (not from the stale `.env`). See L-034.

### Poly peth/pbtc output ~40% shorter / stops early (e.g. peth ~1063 instead of ~1811 rows)
Polygon `list_aggs` returns ASCENDING; the npy is stored DESCENDING to match the live `get_aggs sort=desc` path.
`processDataRaw` does `dataRaw=dataRaw[::-1]` for poly only, restoring ascending order. If you feed the npy
ASCENDING, the reversal makes it DESCENDING and the engine processes candles backwards → fewer rows, premature
stop. Fix: `StaticNpyOHLCProvider` must pass poly data in the order stored in the npy (descending), no extra
reversal. See L-006/L-019/L-035.

## Repo / git

### Agent about to commit/push
STOP. Commit/push are MANUAL by the user only (D-005). No hooks, no CI push. Surface staged changes to the user
and let them commit.
