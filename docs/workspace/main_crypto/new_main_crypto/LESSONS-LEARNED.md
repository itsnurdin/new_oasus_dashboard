# LESSONS-LEARNED — new_main_crypto (L-NNN)

> Non-obvious facts + risks distilled from the `reference_main_crypto2` analysis. Append as you learn more.

## Engine behavior (faithful-port traps)
- **L-001 EMA cold-start is one-way & branch-order-sensitive.** `intial_sma`(sic) flips False at the first
  list-call to `ema()` (`base_indicator.py:57` is an `else`, not `elif`). Any deviation shifts MACD from candle 1
  → cascades into every CROSS and crossnum. Port branch ordering verbatim. `macd`/`signal` are FUNCTIONS — do NOT
  store `latest_macd`/`latest_signal`.
- **L-002 CROSS sequence is the parity keystone (P3).** One mismatched CROSS desyncs `crossnum` + every row.
  `last_cross` persists across all candles (no mid-stream reset); cold-start `None` applies softer thresholds.
- **L-003 `mc_id` is `uuid4()` (F-010).** 14 active sites, form `str(uuid4())+':'+xlabels[i].strftime('%Y%m-%d%H-%M%S:')`.
  It becomes MC_id (C4Buy.py:65/92 `id.split('-',1)[0]`; close rows via history MCMR `split('*')[-1]`). ALWAYS
  excluded from row-exact scoring. **The MC_id COLUMN is a PURE 8-hex uuid prefix (NO timestamp) — scored
  STRUCTURALLY only: present/empty match + `^[0-9a-f]{8}$`, never by value (D-009 — corrects the earlier
  "timestamp suffix" wording).** Isolate behind `tracker_id.mint_track_id`.
- **L-004 Two distinct `MagRouteGlobal` dicts.** cycles-level (keys `NewStartCapRoute`/`RRStartCapRoute`) vs
  `GlobalCore` (keys `NewC3`/`NewC4`/`RRC5`…). Both written at different sites. Unifying prematurely silently
  diverges cap/mag routing. Keep DISTINCT on `EngineState` until every set/get is traced.
- **L-005 `tracker` must be a `Tracker()` instance**, never a plain list — it has `addCross/insert/remove/isDone`
  and Track objects carry live cross counters. `dummy.py:10` `tracker=[]` then `:12 Tracker()` wins; the fresh
  factory must use `Tracker()`.
- **L-006 Poly fed DESCENDING.** peth/pbtc must enter the pipeline newest-first; `processDataRaw` reverses
  `[::-1]` to ascending. Omitting (or double-reversing) processes candles backwards → catastrophic divergence
  (peth stops ~2 days early, ~40% fewer rows — observed in V2 before the fix).
- **L-007 `SRManager.setlines` sees the FULL candle history** (not last-2) → O(n²·m) over a cold-start month.
  Preserve the exact scan even if slow; optimizing risks mainSR divergence. Full-month runs slow/OOM — use a
  fresh subprocess per pair for reference probes.
- **L-008 AQ pass must be ABSENT, not stubbed with `pass`.** `TPAction` appended at 3347 accumulates unconsumed
  (harmless for tracker rows — verify no OOM on full month). The `AQglobal` global-declaration must still resolve
  → keep an inert `EngineState` field.
- **L-009 `MRCEnd` is dual-use.** Excluding the AQ pass does NOT mean excluding `MRCEnd` — its System-A entry
  sites (3347/3364/3370) are load-bearing for the MR column. Port the function; drop only its AQ-pass calls (4043/4096).
- **L-010 Transferdata_tablereal upsert is order-critical.** Replace the last row when its `MC_id is None`, else
  append. Wrong replace-vs-append → duplicate/missing rows → breaks row alignment in `score_parity`.
- **L-011 `idn` starts at 0 per pair.** Legacy relies on one-process-per-pair to guarantee it. `EngineState.fresh()`
  makes the reset explicit; never share state across pairs.
- **L-012 `xlabels` is shared by reference** between main1/types/cycles after `xlabel_set`. In new_main_crypto it
  lives once on `EngineState`, referenced (not copied) by `sr_manager` and the loop.

## Process / repo
- **L-013 `old_core1/2.py` (~4400 LOC) resemble the live engine but are DEAD.** Spec = `modules/cycles/__init__.py`
  ONLY. Don't let a session use old_core as spec.
- **L-014 `percent`/`twin1`/`twin2` are imported but all call sites are commented (dormant).** `news.py` active
  logic is dead (and would HTTP dailyfx.com — never call `news.initialize()`). `secondary_indicators.py` not in the
  hot path. Porting any of these wires inert code into the engine → divergence risk. Guard with P11 no-excluded-code test.
- **L-015 The golden reference harness does NOT exist in `reference_main_crypto2`.** It must be authored in P0
  from the scouted spec (`pipeline_runs/may_2025_A_to_B/gen_v2_dashboard_csv.py` is the working template). Treat P0
  as real engineering. June npy lives in `../main_crypto/datastatic/` (outside the new repo — pin absolute path).
- **L-016 Workspace global rules mandate auto-push; the task forbids it for new_main_crypto.** Resolve in favor of
  the task: manual commit/push only, no hooks/CI push. Document in `CONTRIBUTING.md`.
- **L-017 Output parity ≠ flow parity.** Two engines can reach the same CSV row by different internal paths.
  Verify route logic MINUTE-BY-MINUTE (`trace_flow.py`, PLAN §3.5): CROSS/status/C1..C6, which Magroute/F02/F03/cap/
  sling/MRCEnd branch fired, OrderBook open/close — all identical at every candle, all 6 pairs (modulo uuid). A flow
  diff at any minute is a hard fail even if the output row matches.
- **L-018 Load the refactor output to `localhost:3000` ONLY.** Validate on the LOCAL dashboard during the refactor.
  Pushing to the production server (`54.183.150.92:3000`) is a SEPARATE, explicitly user-authorized step — never part
  of the refactor gate. (The local backend reads `PIPELINE_ROWS_DIR`; point it at `rows_june_new/`; vite proxies `/api`.)
- **L-019 Poly differs from amarkets/fx and was already fixed once.** peth/pbtc must be fed DESCENDING (engine
  reverses `[::-1]`); ascending feed processes them backwards (peth stopped ~2 days early / ~40% fewer rows in V2
  before the fix → peth 1063→1811, pbtc 1392→1541). tz: amarkets −3h, fx +0, poly ms. `StaticNpyOHLCProvider` must
  replicate this per-platform contract; `trace_flow.py` on peth/pbtc is the minute-by-minute guard.

## Verified during the P0–P3 build (ground-truthed)
- **L-020 The June npy row shape differs by platform.** amarkets/fx npy rows are raw **tuples**
  `(t_s, o, h, l, c, v, n, vw)` (build dicts: `c=float(Decimal(str(r[4])))`, `t=int(r[0])*1000+off`).
  **poly npy rows are already dicts** with keys `v,vw,o,c,h,l,t,n` (pass through). Both npy files are stored
  ASCENDING. Engine order after `processDataRaw`: amarkets/fx fed ascending + NOT reversed → ascending; poly
  fed descending + `[::-1]` → ascending. So `alldata` is ASCENDING for every pair before annotation.
- **L-021 The static path uses `writeRequiredProperties(alldata, stremData=True)`** (`main1.py:33`), first call
  (list has no 'macd') → the B1 sub-branch → **macd rounded to 5** at i≥35, 2 at the seed band 26–34, None below
  26; signal rounded to 2. (Mode A round-2-everywhere is NOT the static path.) Reproduced verbatim in P1.
- **L-022 CROSS is computed for every candle with `point['i'] >= 36`** (`process()` guards `point['i'] < 36:
  return {}`). `perMinute(i, data[:i][-2:])` → `process(point=data[-1], lastpoint=data[0])`, so the per-candle
  call is `cross(candle[c-1], candle[c])` for c=36..N-1, threaded through the persistent `last_cross`.
- **L-023 Isolation-exec beats importing the reference package for probes.** `modules.cross`/`modules.cycles`
  drag in the whole engine (heavy, OOM-prone) and use relative imports. To probe a single reference unit, read
  the file text and `exec` just the needed function/class span in a fresh namespace (resets module globals per
  pair for free). Used for cross.py (lines 7–44) and types.py SRManager (1–117). `base_indicator.py` has no
  relative imports → plain `importlib` isolated load works.
## Verified during the Post-P12 May-data work (D-013/D-014/D-015)
- **L-031 When adding parity-safe guards, use the reference's OWN sibling-site patterns (D-013).** The reference
  `__init__.py` inconsistently guards `nnnnn2ndC_route` (at `:1599`) against None but leaves the 4 shallower
  siblings unguarded. When porting, make the port CONSISTENTLY apply that same guard pattern to all 5 siblings —
  that is not an improvement over the reference, it is extending the reference's own stated intention. Similarly
  the `rmstmp` len-guard at `:1160-1164` exists right beside the unguarded `[0]` calls. Always search the same
  reference file for the guard pattern before inventing one. **Critical rule: verify that June never fires the
  guarded branch (regenerate + score_parity 100%/6) before declaring the guard parity-safe.** Guards that fire
  on June are NOT safe — they change faithful behavior.
- **L-032 The reference DELIBERATELY ALLOWS concurrent mag-routes — DO NOT enforce "only one active" (D-014).
  HIGHEST-VALUE ANTI-RE-LEARN ENTRY.** A "only one active mag-route at a time" rule SOUNDS like a reasonable
  invariant but it is WRONG for this engine. June 2026-06-06 14:19 legitimately creates a parallel mag-route
  while another is active; dropping it collapses aeth June from 100% to 24.8% row_exact (−15 rows). The rule
  was tried to fix abtc/May crash — it did not even help there (crash is upstream). NEVER re-attempt any
  enforcement of a single-active-mag-route constraint. The reference's behavior is concurrent-routes-allowed
  by design. Any future mag-route invariant hypothesis MUST be verified against June aeth before proceeding.
- **L-033 A local, tightly-gated fix is the only safe way to address 3xn2ndC magroute=None (D-015).** The
  `3xn2ndC` branch in `mag_route.py` can receive magroute=None (2nd-cross MagCrossTypes have no `magnetic_route`
  dispatcher branch → returns None). The reference crashes here; our fix replicates the reference's own
  `void_F01` close-then-delete sub-case (`__init__.py:1309-1319` / port `:535-544`) as a FIRST sub-case gated
  on `magroute is None`. This is June-safe BECAUSE it is simultaneously (a) local to the `3xn2ndC` branch and
  (b) conditioned on `magroute is None` — a state June's 3xn2ndC calls never produce. The fix must remain an
  `if magroute is None:` FIRST sub-case (not a fallback) so the existing F021/F024/void_F01 paths become `elif`
  and are never evaluated when magroute is None.
- **L-034 The server `.env allsr_ethusd_poly` (91 lines, min 1830) is STALE — use `sr_config` bracket lines.**
  When running on recent (post-2025) ETH price data (~1610), `SRManager.setlines` finds no SR lines that bracket
  the current price → `'SRManager' object has no attribute 'nextS'` crash. The `.env allsr_*` exports are
  production snapshots from when ETH was ~1830+; they do not bracket ETH at ~1610. Fix: use the workspace
  `sr_config.py` constants instead — `ETH_SR` (96 lines, 1495–5012) and `BTC_SR` (50 lines, 40000–113500) which
  are deliberately wide and bracket current prices. Source: `pipeline_runs/may_2025_A_to_B/sr_config.py`.
  `StaticSRConfigProvider` reads from `sr_config.SR_LEVELS`; `EnvSRConfigProvider` reads env vars at runtime —
  ensure the env vars are populated from `sr_config` (not the stale `.env`).
- **L-035 Polygon `list_aggs` returns ASCENDING; the engine reverses to ascending via `[::-1]` for poly only.**
  The live `get_aggs` call uses `sort=desc` (descending). The static npy stores data DESCENDING for poly to
  match the live path. `StaticNpyOHLCProvider` for peth/pbtc must feed the candle list DESCENDING — the engine's
  `processDataRaw` `[::-1]` then restores ascending order. If you accidentally feed poly npy ASCENDING, the
  engine processes candles backwards (peth ~40% fewer rows, output stops ~2 days early — see also L-006/L-019).
  Symptom: peth/pbtc row counts drop sharply vs expected (peth 1811→~1063). Fix: check `StaticNpyOHLCProvider`
  returns poly data in the same order as stored in the npy (i.e., already descending, no extra reversal).

## Verified during the P10/P11 build
- **L-030 The no-excluded-code guard caught a real dead-code port (`GlobalManagerCross`).** The P4 port of
  `global_manager.py` faithfully copied `GlobalManagerCross` (+ instantiated it module-level and per-GlobalCore)
  "for structural completeness", but the master-prompt DEAD list (D-006) explicitly says never to port it
  (it is instantiated-but-never-used in the reference). The P11 `test_no_excluded_code.py` (tokenize+ast scan of
  the package, skipping strings/comments) flagged it. Faithful fix = REMOVE it (class + both instantiations + its
  tests); the P9 static state-gate stayed 0-div afterward, proving it was inert/parity-neutral. Lesson: "faithful
  to the reference" does NOT mean "copy the reference's dead code" — the exclusion list overrides structural
  mimicry; a source-scanning guard is the way to enforce it. Live adapters must lazy-import heavy deps
  (psycopg2/MetaTrader5/polygon) INSIDE methods so the package imports without them.

## Verified during the P7 build
- **L-028 The AQ pass is inert toward System A on June data → capture the gate from the FULL reference.** The
  one System-B→System-A feedback path is the TPAction filter at `__init__.py:3468`
  (`TPAction = [item for item in TPAction if item['orders'] is not None]`). Measured impact = 0 on aeth + peth
  (F-059), so the full reference run == a System-A-only run and the P7 gate needs NO AQ-disabling. Capture point:
  monkeypatch-wrap `DataDetailTable`; the `"tracker"` call (line 3433) is the end of the tracker loop, BEFORE
  the AQ pass, and its args are (LatestData, history, orders). ALSO: `DataDetailTable` writes only
  `Transferdata_tablereal` (the P8 sink), not LatestData/history — so P7 (in-memory state) and P8 (row emission)
  are cleanly separable. Gate digests must be O(1)/candle (digest only the LAST/changed entry of the growing
  orders/history/LatestData lists + the full small tracker) — digesting whole growing lists each candle is
  O(n²) and hangs. `tableinfo` (C4Buy.py:5) builds LatestData rows and is needed INSIDE the P7 loop (not pure P8).

- **L-029 The AQ pass closes System-A orders — the P7 gate MUST disable it (correcting L-028/F-059).** L-028
  was incomplete: the AQ pass's TPAction *filter* (3468) is inert, BUT the AQ pass also calls `close()` on
  System-A orders at `__init__.py:3571/3629`, which DO fire on June data. So the full reference's
  orders/history/TPAction are NOT System-A-only — measuring the port against the full reference would wrongly
  flag the port for NOT performing those AQ closes. Fix (no reference edit, G2): a frame-aware `orders` subclass
  whose `.copy()` returns `[]` ONLY when called from the cycles `process()` frame (the AQ pass's
  `orders_copy = orders.copy()`), so the AQ loop body never runs; `dummy.close()`'s own `.copy()` is unaffected.
  This gives a true System-A-only reference. Also: digest comparisons must normalize default object reprs
  (memory addresses of the SRManager/`cross` fn that leak into `track.data['sr']`/`data['Cross']`) to a stable
  class/function NAME token — those are inert, not parity-relevant; comparing identity would be a false divergence.
  P7 gate (probe_tracker_loop.py --gate) passes 0-div with these two corrections.

## Verified during the P6 build
- **L-027 The cycle state machine is ISOLATED from the tracker loop — verify it standalone.** In `process()`,
  `status`/`C1..C6`/`PdHPN`/`PdH2nd` are written ONLY by the tandem preamble (1993-2004) and §F (4307-4665);
  the tracker loop (2010-3443) writes them ZERO times (proven by grep). The status TRANSITION never depends on
  the cap-guard outcome (status is set regardless). So the FSM's core evolution (status, C1..C6 identity,
  tandem, last_tandem, PdHPN, PdH2nd) can be parity-gated by replaying (preamble+§F) over the already-verified
  CROSS sequence and diffing vs the reference's per-candle process-exit state — WITHOUT the tracker loop (P7).
  Only the tracker-COUPLED side-effects (MaxCap_number, C3CapStart, which tracks get created) need P7. Gate:
  `harness/probe_state_machine.py` → 0 core divergences /6. Faithful-port traps that the gate confirms: the
  flat 13-`if` chain (same-candle rollbacks never re-fire earlier guards), `BBB_NNC31ST = + 1` (unary-positive,
  always 1), the status==3 double-deepcopy (both C1 and C2 become the OLD C2), round(getPercentage,5) at
  status==5 but not status==7. The reference's `idmagC5` is a function-local read OUTSIDE the guard that sets
  it — it survives across `process()` calls via the one-process-per-pair module frame; mirror with a persisted
  `EngineState._idmagC5` field (R8).

## Verified during the P5 build
- **L-025 Over-broad port spans cause duplicate definitions — verify dedup.** The mrce span "1674-1692"
  (magRRF01 + magObj + InitCap@1686) overlapped the cap_route span; two agents both ported `InitCap`, and the
  mrce copy INLINED a guessed `sling.qualify` (`C3>=C4`) instead of calling it. Faithful fix: keep ONE canonical
  `cap_route.InitCap` that calls the real `sling.qualify(state.C3['mdl']['macd'], state.C4['mdl']['macd'])`;
  delete the duplicate. When fanning out ports, give each agent NON-overlapping line spans, or audit for dup
  `def`s afterward (`grep -rn "def <name>"`).
- **L-026 Route function map + dispatch boundary.** The route logic is real functions in `__init__.py`:
  f02_f03 = F02RRTrack@268/EntryInF03@464/F03HITTrack@474/F03STPTrack@577/F03@737; mag helpers @866-1078 +
  Magroute@1080-1673; cap = InitCap@1686/DoubleTrack@1695/PrepCap@1721; MRCEnd@1928. `cross()` is called once
  per candle at `__init__.py:1988` (`CROSS = cross(lastpoint, point)`), guarded by `point['i'] < 36`. `magObj`
  (@1679) is called ONLY from the tracker loop (2428/2546/2601/2731/2790/2914) and state machine (4560) — NOT
  from the route fns — so it is a P6/P7 helper (port with `state.mag_store` threading then), correctly absent
  from the P5 route modules. State-threading convention: pure fns keep their signature; stateful fns gain a
  leading `state: EngineState` and map globals (tracker→state.order_book.tracker, LatestData→state.LatestData,
  MagRouteGlobal→state.MagRouteGlobal, C1..C6/status/...→state.X, open/close→state.order_book.open/close).
- **L-024 P1/P2/P3 are byte-identical to the reference on all 6 pairs** (~36k candles each, 0 divergences):
  macd/signal (P1), SR window mainSRi+bracket (P2), full CROSS sequence (P3). The keystone path is locked; any
  later divergence is downstream of these, not in them.
