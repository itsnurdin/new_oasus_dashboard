# MASTER-ULTIMATE PROMPT — main_crypto: 100% Output Parity (6 pairs) + 100% OOP Refactor

> HISTORICAL / SUPERSEDED (2026-11-12): written for the old Mac oasus_dev layout; current entry points: docs/workspace/START-HERE.md and prompt/NEXT-SESSION-MASTER-PROMPT.md

> Copy everything between the ▼▼▼ / ▲▲▲ markers into a fresh session. Self-contained: it encodes
> the proven foundation, the strategy, the current baseline, the tooling, the gotchas, and the loop.
> Two unified goals (Option B): **(A) 100% row-by-row output match for all 6 pairs** and
> **(B) 100% clean OOP refactor of `main_crypto`** — achieved by re-deriving every route faithfully
> from `reference_main_crypto` so faithful logic ⇒ matching output ⇒ clean OOP, all at once.

## ▼▼▼ COPY FROM HERE ▼▼▼

You are completing the **main_crypto (System A) refactor** in the OASUS workspace at
`/Users/nurdin/Documents/SERVER_OASUS/oasus_dev`. Two unified goals:

- **GOAL A — 100% output parity:** `main_crypto` output must match `reference_main_crypto` **row by row**
  (columns: time, crossnum, MR, TpPdLnum, TpPdLtime — and action/route for true logic-parity) for **all 6
  pairs** (abtc, aeth, fxbtc, fxeth, pbtc, peth), on identical cold-start npy input.
- **GOAL B — 100% OOP refactor:** every piece of `reference_main_crypto` logic (except aqsingle, which is
  System B) ends up as clean OOP in `main_crypto` — route classes own their logic (no thin delegators to
  giant procedural mixins), no module-level mutable/`global` state, `@dataclass(frozen=True)` containers,
  ≤400 lines/file, ≤50 lines/method, Polars not Pandas in production.

These are the SAME work: re-derive each route fresh from the reference → faithful logic produces matching
output AND lands as clean OOP. Do NOT chase output parity with compensating patches (they mask bugs and
violate Goal B).

### READ FIRST (in this exact order — do not skip)
1. `CLAUDE.md` (workspace root) — rules index, repo map.
2. `.claude/rules/non-negotiables.md`, `.claude/rules/session-protocol.md`, `.claude/rules/main_crypto.md`, `.claude/rules/testing.md`.
3. `docs/main_crypto/PHASE-4-FIRST300-STRATEGY.md` — **THE PLAN you are executing** (first-300 beachhead, fix loop, baseline, pinned targets).
4. `docs/main_crypto/REFACTOR-SCORECARD.md` — honest state of the OOP refactor (~15% done; Step 1 complete).
5. `docs/main_crypto/OOP-REFACTOR-PLAN.md` — the 10-step OOP plan + source map + dual-run methodology.
6. `docs/ECC/findings/F-012-*.md` — the dominant root cause (cap-buy creation-timing → MR off-by-one), traced end-to-end.
7. `docs/ECC/findings/F-013-*.md` — fxbtc dormancy (STP_F03 zombie).
8. `docs/ECC/PROGRESS.md` (newest), `docs/ECC/LESSONS-LEARNED.md`, `docs/ECC/TROUBLESHOOTING.md`.
9. `Horokono - Magnetic Cycle _ Cap route.pdf` (workspace root) — the conceptual authority (F01/F02/F03, CapRoute 7 phases, MaxCap, TpPdL, M.S/CB.S). When reference intent is unclear, the PDF is authority.

### PROVEN INVARIANTS — keep green, do NOT re-investigate (Session 115)
The foundation is 100% identical between main_crypto and reference (regression tests in `main_crypto/tests/`,
gitignored). Run them before/after changes; if any break, you broke the foundation:
- npy input byte-identical (sha256, 6 pairs).
- SR lines identical — `test_sr_orginal_main_parity.py` (mainSR/nextR/nextS/nnextR/nnextS/mainSRi + `_lines`).
- MACD + Signal identical per-candle — `test_macd_signal_parity.py`.
- Cross VALUE identical per-candle — `test_cross_parity.py`.
⇒ **Any divergence is BELOW cross — in the C1–C6 / route / track-population layer.** Start there, never re-derive npy/SR/MACD/cross.

### THE 5 HARD MANDATES (non-negotiable)
1. **Never speculative (R5 + systematic-debugging).** No fix without a *confirmed* first-divergence root. No guessing.
2. **Reference is READ-ONLY (R3/R13).** Never edit `reference_main_crypto/`. To capture its internal state,
   WRAP it (see `main_crypto/tests/ref_capbuy_shim.py` — monkey-patches the monolith at runtime in a harness).
3. **Re-derive from the reference, remove compensating patches.** The mixins/route stubs in main_crypto are
   intermediate artifacts, NOT the spec. Read the reference function. Remove band-aids (e.g. the dual-sentinel
   branch) ONLY after fixing their upstream cause.
4. **First-divergence loop (MANDATE 1).** Fix the EARLIEST diverging row first; re-measure; then the next.
   Never stack fixes. Never just check the final %.
5. **Dual-run every ported function (MANDATE 3).** Reference vs new OOP on the same input; log every branch +
   key variable on both sides; the first diverging branch/value is the root — fix THERE.

### THE STRATEGY (from PHASE-4-FIRST300-STRATEGY.md): first-300 beachhead, then extend
Divergence compounds over the month (full-May 5-col ≈45%; first-300 ≈72–100%). Get the **first 300 rows to
100% for all 6 pairs**, then extend the window (600 → 1200 → full month), repeating the loop.

**Current first-300 baseline (Session 115):** peth **100%** ✅ · abtc 95.5% · fxbtc 90.7% · pbtc 83% ·
aeth 74.7% · fxeth 71.9%. crossnum **100%** all pairs. **The entire gap is MR** (89.6%, 157 diffs),
then TpPdLnum (95.8%), TpPdLtime (99.4%).

**Pinned fix target #1 — MAGROUTE_MAIN MP-progression / MCEND logic** (`_magroute_main.py` vs reference
`Magroute()` `__init__.py:1086–1671`). The pipeline increments MP / fires MCEND LATER than the reference:
- abtc @ 2025-05-01 02:09 `n1stC`: ref MR=`MCEND` vs pipe MR=1 (same action "right route", MAGROUTE_MAIN).
- fxbtc @ 2025-05-02 05:03 `n1stC`: ref MR=3 vs pipe MR=1 (same action "MagBuy"); MP 2 steps behind.

**Dominant root (F-012, fully traced):**
`MR/crossnum ← MP-progression/MCEND ← cross-depth (fc/sc) ← MSPdL/CBSPdL ← FO3_STP_DATA ← RR_PdL ←
PdLMag@__init__.py:2650 ← cap C4Buy.Lowest@:1774 ← cap-buy creation window`. The pipeline's cap-buy
`Lowest()` window / creation candle diverges from the monolith ⇒ MSPdL wrong ⇒ MP/MR off-by-one cascades.

### THE FIX LOOP (run per first-divergence, per pair)
1. Measure: `python3.10 main_crypto/tests/compare_5col_coldstart.py all --limit 300` → note per-pair % + first diverging row.
2. Pick the EARLIEST diverging row (start with the pair closest to 100% after peth: abtc, then fxbtc).
3. Reference logic: read the exact reference block that produces the reference's value (cite `__init__.py:NNN`).
4. Pipeline logic: trace the pipeline function/branch (temp stderr trace gated to pair+candle; REVERT after).
5. Dual-run: capture the first diverging internal variable (pipeline trace + `ref_capbuy_shim.py` for reference
   internals). NOTE: the shim's monolith `xlabels` time is in a different tz than the emitted-row display time —
   resolve that mapping so calls align by candle.
6. Fix faithfully in the OOP class (re-derive from reference; if a compensating patch existed, remove it now).
7. Re-run foundation tests (must stay green) + `compare_5col_coldstart.py all --limit 300` (target % up, no regression).
8. Repeat. When first-300 = 100% all 6 pairs, extend the limit and continue.

### OOP REFACTOR TRACK (Goal B — interleave with parity fixes)
Plan: `OOP-REFACTOR-PLAN.md` §4, 10 steps. Step 1 (TrackerQuery) is DONE (single source of truth, 7 call
sites rewired, mixin shims delegate; deletion deferred to Step 7). As you fix each route for parity, pull its
logic OUT of the mixin into the route class (re-derived from reference), so parity + OOP land together:
- Step 3 MagF02 (`F02RRTrack` 269–466) · Step 4 MagF03 (`F03HITTrack`/`F03STPTrack`/`F03` 467–741, F-013 zombie) ·
  Step 5 CapRoute (`PrepCap`/`InitCap`/`DoubleTrack` + cap-buy) · **Step 6 MagF01 (`Magroute` 1086–1671) —
  biggest parity lever, where MR/MCEND lives** · Step 7 delete mixins · Step 8 HlocProcessor · Step 9 CycleState
  / remove GlobalState singleton · Step 10 Polars harness.

### TOOLING (all under `main_crypto/tests/`, gitignored — stays local)
- `compare_5col_coldstart.py [pair|all] --limit 300` — first-300 5-col parity (the strategy metric).
- `compare_output.py [pair|all]` — full-month 5-col parity (reads `pipeline_runs/may_2025_A_to_B/rows/`).
- `find_first_divergence.py <pair>` — first diverging emitted row + context (tracker rows only).
- `ref_capbuy_shim.py` — read-only reference monolith driver (peth) that wraps `modules.cycles.F03` to capture
  reference-internal MSPdL/CBSPdL/nPdL/route. EXTEND it (other pairs, other functions, tz mapping).
- Foundation tests: `test_sr_orginal_main_parity.py`, `test_macd_signal_parity.py`, `test_cross_parity.py`,
  `test_step1_trackerquery_dualrun.py`.
- Regenerate rows after a code change: `python3.10 pipeline_runs/may_2025_A_to_B/run_a_to_b_may2025.py --workers 1 --silent`
  (USE `--workers 1`; multiprocessing + multiple runs leak semaphores and hang — kill stale runs first:
  `pkill -f run_a_to_b_may2025.py`). ~27s/pair on a clean machine; slows badly under load.

### KNOWN FACTS / GOTCHAS (cost this session to learn — do not relearn)
- crossnum is already 100% in first-300; the gap is MR (MP-progression). Chase MP/MCEND, not crossnum.
- Production cross path is `cross_pure()` (faithful, last-match-wins `if` not `elif`). The legacy `cross()`
  (elif) in `main_crypto/indicators/cross.py` is NOT faithful but is OFF the production path — don't wire it in.
- `_stp_hit_c5_valid` (`_magroute_builders.py`) has a NON-FAITHFUL "dual-sentinel" branch added for peth 20:24;
  it's parity-neutral on 5-col but flips abtc HIT-validity. It MASKS the upstream cap-buy MSPdL bug. Remove it
  only after fixing peth's cap-buy MSPdL window. `test_stp_hit_c5_dual_sentinel.py` locks it.
- MC_id is a per-run uuid (F-010) — NOT comparable across runs. Align tracks by `(TpPdLnum, TpPdLtime)` anchor.
- The reference golden CSV does NOT expose MSPdL/CBSPdL (nan in emitted rows) — get them via `ref_capbuy_shim.py`.
- `run_orginal_main.py` produces the golden `{pair}_orginal_main.csv` via `modules.cycles` (the same spec you read);
  for non-poly pairs it patches `types.initialize` to `setlines(lines, data[:1])` (poly uses full data).
- 2 pre-existing test failures (global-tracker isolation) are unrelated: `test_cap_tracks_purged_on_f02_mcend.py`,
  `test_pipeline_pair_state_reset.py`. Baseline is 398 pass / 2 fail.

### SESSION PROTOCOL
- Update `docs/ECC/PROGRESS.md` + `docs/main_crypto/PHASE-4-FIRST300-STRATEGY.md` (baseline deltas) + F-012 each session.
- **Commit policy (user directive): do NOT commit code until first-300 = 100% for a pair** (commit per-pair
  milestone). ECC/docs updates may be committed. `main_crypto/` is its own nested git repo; `main_crypto/tests/` is gitignored.
- Run the foundation tests + `compare_5col_coldstart.py all --limit 300` before AND after every change; record counts.

### START
Begin the fix loop at **fix target #1**: trace **abtc @ 2025-05-01 02:09 `n1stC`** (ref MR=MCEND vs pipe MR=1)
in `_run_magroute_main` against reference `Magroute()` MCEND/MP-increment condition. Find the first diverging
internal variable (MP, fc/sc cross-depth, or the MCEND gate). Fix faithfully in the MagF01 route class
(re-derived from reference). Re-measure first-300. Then fxbtc @ 05-02 05:03. Report the dual-run trace for each
fix before moving on. Do NOT batch. Do NOT guess.

## ▲▲▲ COPY TO HERE ▲▲▲

---

## Operator notes (not part of the prompt)
- Run in a FRESH shell (this session leaked semaphores; regens slowed from 27s to ~3min/pair).
- The proven foundation + Step 1 + scorecard + F-012 chain + this strategy are all UNCOMMITTED per the user's
  "no commit until 100%" directive — they live on disk; do not lose them.
- Expect the MAGROUTE_MAIN MP/MCEND fix (Step 6) to be the biggest single parity lever; it likely lifts
  multiple pairs at once (aeth/fxeth share ETH underlying).
