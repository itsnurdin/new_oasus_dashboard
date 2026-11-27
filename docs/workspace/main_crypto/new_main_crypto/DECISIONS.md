# DECISIONS — new_main_crypto (D-NNN)

> Architecture/scope decisions. Append-only. Any deviation from the monolith spec MUST be recorded here.

## D-001 — Refactor the SERVER engine (`reference_main_crypto2`), not the old refactor (`main_crypto`)
The existing `main_crypto` refactor diverges from the spec (orphan AQlogic rows, deferred AQ-pass too divergent
to fix surgically). The server's own production engine (`reference_main_crypto2`, 4667-line core) is the
authoritative System-A spec and runs cleanly (incl. pbtc). We refactor IT into `new_main_crypto`.

## D-002 — Parity defined as identical-modulo-`mc_id`  ⟶ **partly SUPERSEDED by D-009**
`mc_id` is `uuid4()` (F-010) — non-deterministic per run. Parity scoring EXCLUDES it. All other SCORE_COLS
must be byte-identical. **NOTE (D-009):** the original assumption that the MC_id column carried a deterministic
`:%Y%m-%d%H-%M%S:` timestamp suffix was WRONG — the column is a pure 8-hex uuid prefix with no suffix; it is
checked STRUCTURALLY (present/empty + 8-hex), not by any suffix. See D-009.

## D-003 — System-B single-story is OUT of scope (inline exclusion)
There is no `aqsingle.py`; the single logic is inline at `__init__.py:3468–4106` (+ helpers 143–265, AQlogic
table branch 1900–1926, AQfn 423–461). EXCLUDED. AQlogic rows dropped before scoring. `MRCEnd` stays (dual-use).

## D-004 — Clean architecture with ports; static run is FIRST-CLASS
Domain has zero I/O/globals; I/O behind ports (OHLC/Tick/SRConfig/RowSink) injected by `EngineRunner`. Static
run uses `StaticNpyOHLCProvider` (no monkeypatching `Getdata`, no module-reset). One `EngineState.fresh()` per
(pair,platform) replaces ~40 module globals → no cross-pair contamination.

## D-005 — Commit/push are MANUAL (user only) — overrides workspace auto-push
For THIS repo, no agent/CI auto-commit, no auto-push, no git hooks. Documented in `CONTRIBUTING.md` + `CLAUDE.md`.
This intentionally overrides the workspace global git-workflow auto-push rule (conflict resolved in favor of the
explicit task instruction).

## D-006 — Dead code is NOT ported
`old_core1/2.py`, `percent/`, `twin1/`, `twin2/`, `cycles/variables.py`(top-level), `news.py` active logic,
`secondary_indicators.py`, `GlobalManagerCross` — confirmed dead/dormant. The spec is `modules/cycles/__init__.py`
ONLY. A P11 no-excluded-code test guards against accidental inclusion.

## D-007 — Phase-gated, faithful-first
P0–P11 in order; each gated at 100% parity (modulo mc_id) on all 6 pairs. Replicate monolith behavior verbatim
(branch ordering, rounding, upsert order); no "improvements". Any forced deviation → a new D-entry here.

## D-008 — Golden reference is generated ONCE and frozen
P0 authors `gen_ref_dashboard_csv.py` and produces `rows_june_v2/{pair}_V5_maincrypto.csv` — the immutable RHS
of every later gate. Never regenerated mid-refactor (would shuffle uuids and muddy diffs).

## D-009 — `MC_id` is checked STRUCTURALLY, not by timestamp suffix (ground-truth correction)
The PLAN/MASTER-PROMPT assumed the stored `MC_id` column carried a deterministic `:%Y%m-%d%H-%M%S:`
timestamp suffix that could be compared. Ground-truth of the 6 frozen golden CSVs (S-this) shows the column
is ALWAYS exactly 8 hex chars — the uuid4 prefix `id.split('-',1)[0]` (L-003), with NO timestamp. `MC_id`
is therefore fully uuid-derived / non-deterministic. `score_parity.py` EXCLUDES it from value-matching and
instead checks it STRUCTURALLY per scored row: `(ref-empty == cand-empty)` AND (when non-empty, candidate
matches `^[0-9a-f]{8}$`). This is the strongest deterministic check the column admits. The `mc_id_structural`
column in the scorer replaces the planned `MC_id_suffix`. Faithful-first deviation, recorded per G6.

## D-015 — `3xn2ndC` magroute=None → void_F01 close-then-delete (user-approved; June-safe) ✅ (2026-06-29)
User's domain diagnosis (CORRECT, verified): at the abtc/May crash, `C5_Double` opened SA(o)-2 at 23:45 (RMS)
but the `3xn2ndC` crash left it as an ORPHAN — it should hit TPRMS → SA(c) (close) BEFORE the track is removed.
The reference's OWN `3xn2ndC` `void_F01` sub-case (`:1309-1319` / port `:535-544`) IS exactly that close-then-
delete path (RMSCode from the open order → SA(c), set MP=3, DeleteTrack=True), but it's selected via
`magroute['route']=="void_F01"` — and `magnetic_route()` returns None for 2nd-cross MagCrossTypes (no branch),
so void_F01 is never reached → crash → orphan.

**Fix (`domain/routes/mag_route.py`, 3xn2ndC branch):** add `if magroute is None:` as the FIRST sub-case →
replicate void_F01 (close the open SA via RMSCode → SA(c), MP=3, DeleteTrack=True, reset
Start_Caproute/ActiveC5_RR/C5_RR). The F021/F024/void_F01/EntryLogType cases become `elif` (only evaluated when
magroute is not None → no None-deref).

**Verified (the honest gate):**
- abtc May: **no longer crashes** — runs FULL month (2339→2623 rows, → 2025-06-08); the orphan SA(o) now pairs
  with `SA(c)-MCEND` at 00:32. ✅ (user's required behavior)
- **June: 100%/6 (CORE-9 AND full SCORE_COLS)** — the guard fires ONLY at `3xn2ndC` with `magroute=None`, a
  condition June never reaches (June's 3xn2ndC always has a valid magroute → never crashed there). June-parity
  PRESERVED. ✅ Suite 741 pass.

**Why this one is June-safe (unlike D-013 top-guard / D-014 track-drop which broke June):** it is LOCAL to the
`3xn2ndC` branch + gated on `magroute is None`. The earlier failed guards fired at branches June DOES exercise
(n1stC; legitimate mag-inits). This one's trigger is the exact May-only crash condition.

**Honest caveat:** still a deviation (reference crashes here; we chose its void_F01 path). abtc May output past
00:32 has NO reference ground-truth — validated by the user's domain review (close-before-delete is correct),
NOT by a golden. June + the always-clean pairs remain byte-faithful.

## D-014 — "Only one active mag-route" track-drop rule — TRIED & REVERTED (user, 2026-06-29)
User hypothesis: at the abtc/May crash, a new `TpPdL=7` mag-route track was initialized at 00:05 while a
`C5_Double` mag-route was still active; the new track should be dropped invalid (generalized: drop ANY new
mag-route track when another is still active). Implemented at `tracker_loop.py` (the cap-buy→mag `TpPdL=7`
creation site) and TESTED honestly. **Result: REVERTED — wrong on both counts:**
1. **Did NOT stop the crash.** abtc still crashed identically @candle 49176. The crash is on the `C5_Double`
   track reaching `3xn2ndC` (→ `magnetic_route` returns None, no 2nd-cross branch → unguarded deref, the F-061
   bug), INDEPENDENT of track 7's existence. Dropping track 7 doesn't change C5_Double's path.
2. **Broke June parity (6/6 → 5/6).** `aeth` June diverged (−15 rows, row_exact 24.8%): at 2026-06-06 14:19
   June LEGITIMATELY creates a parallel mag-route that the rule killed. **Key finding: the reference engine
   DELIBERATELY ALLOWS concurrent mag-routes — June depends on it.** So "only one active mag-route" is NOT the
   reference's behavior; enforcing it diverges → breaks the faithful June gate.
**Conclusion:** confirms (again) that engine-logic changes to mag-route creation break June parity. The real May
crash is the `C5_Double→3xn2ndC→magnetic_route None` path (F-061), not the parallel-track creation. Reverted to
faithful; June restored 100%/6. Any future crash-fix must target that path AND re-verify June (high regression risk).

## D-013 — Parity-safe None/empty guards to let the engine RUN on May data (user opt-2, 2026-06-28)
**Context (F-061):** `reference_main_crypto2` has latent unguarded bugs that May-2025 data triggers but June never
did — `Magroute` `…['Xn2ndC_route'] = magroute['route']` with no None-guard (crashes when magroute=None) and
`F02RRTrack` `RMSCode = […][0]` on an empty list. The faithful port reproduced these crashes exactly (proving
100% faithfulness on held-out data). User chose to make May RUN (option 2).

**Decision:** apply guards at the unguarded crash sites — **using the reference's OWN sibling-site patterns**, so
this is NOT invented behavior:
- `domain/routes/mag_route.py`: the 5 route-recording assignments (`n1stC/nn2ndC/nn1stC/nnn2ndC/nnnn2ndC_route`)
  → `"" if magroute is None else magroute['route']` — the EXACT pattern the reference uses for the deepest
  sibling `nnnnn2ndC_route` at `__init__.py:1599` (port `:719`). The reference inconsistently guards only the
  deepest one; this makes the port consistent.
- `domain/routes/f02_f03.py`: the 3 `RMSCode = […][0]` sites → the reference's OWN `rmstmp` len-guard from
  `__init__.py:1160-1164` (`rmstmp = […]; if len(rmstmp)!=0: data["RMSCode"]=rmstmp[0]`; leave unchanged if empty).

**Parity-safety (PROVEN):** June never hits the None/empty branches, so the guards never fire on June →
**June regenerated + scored 100%/6 (CORE-9 AND full SCORE_COLS), identical row counts** after the guards. The
guards only change behavior on the May edge cases the reference crashes on.

**Honest caveat (scope of faithfulness for May):**
- `aeth`/`fxeth` May: the guards never fire (they ran clean pre-guard) → output remains **byte-identical to the
  reference** (F-061 verified).
- `abtc`/`fxbtc`/`peth`/`pbtc` May: the guard lets the engine CONTINUE past where the reference CRASHES. The
  reference produces NO output there, so the post-guard May rows for these 4 pairs are **UNVALIDATED vs the
  reference** — they are the port's best-effort continuation, NOT a verified-faithful result. Do not claim
  byte-faithfulness for these 4 May pairs beyond the crash point. (June + the 2 clean May pairs ARE faithful.)

This is a permanent code guard (reference-pattern-consistent, June-parity-safe). Revert only if strict
crash-reproduction is ever required.

## D-012 — A+B row-assembler: port the inline System-B AQ pass to achieve golden output parity (user, 2026-06-27)
After P0–P11 (System-A complete), the user requested that the static-June OUTPUT match the golden CSVs. Per
F-060 that requires the EXCLUDED System-B inline AQ pass (it seeds `Transferdata_tablereal` and emits/interleaves
both AQlogic rows AND — via the seed — enables the System-A tracker rows). **Decision:** build an "A+B assembler"
by faithfully porting `reference_main_crypto2`'s inline AQ block — `__init__.py:3468–4106` (the `orders_copy`
loop), helpers `143–265` (VA2Check/FrA/Fpfa/SingleStory/PrePostRange/ResetAQGlobalPre/Post/ePQfpFAPink/SSRoute),
the `DataDetailTable "AQlogic"` branch `1900–1926`, and `C4Buy.py:423–461` (AQfn_eth/btc) — and wire it into
`cycle_engine.step` AFTER `DataDetailTable("tracker")` (reference order, line 3468). This is a NEW phase
(P12 "A+B") that re-includes System B for THIS engine only (the golden = reference_main_crypto2's inline AQ, NOT
main_aqsingle which ports a different reference). Gate: `score_parity.py` vs golden = 100%/6. The no-excluded-code
guard (P11) will be relaxed for the AQ symbols ONLY in the new System-B module (kept out of the System-A domain).
Static run uses NoopTick (getDatabidask→None) — matches golden generation; AQfn uses its inf fallbacks. This
SUPERSEDES the D-011 deferral for the output gate (D-011's System-A state gate remains the System-A exit).

## D-011 — System-A parity gate re-scoped to per-candle STATE equivalence (golden row parity needs System B)
**Ground truth (F-060):** the golden CSVs (dumped from `Transferdata_tablereal`) are bootstrapped + upsert-driven
ENTIRELY by the EXCLUDED System-B `DataDetailTable("AQlogic")` emission. The kept System-A `"tracker"` branch
cannot seed an empty list (every write guarded by `Transferdata_tablereal[-1]['MC_id']` → IndexError on empty →
swallowed). Proven: the reference itself, with the AQ pass disabled, emits 0 rows. So
`score_parity row_exact == 100% vs golden` is STRUCTURALLY UNACHIEVABLE for a System-A-only refactor.
**Decision (user, 2026-06-27):** re-scope the System-A parity gate to **per-candle in-memory STATE equivalence**
(orders/history/LatestData/TPAction/tracker vs the System-A-only reference) — which P7 already proves at 0
divergences on all 6 pairs. The table-emission code is ported + verified faithful via an input-replay test
(`probe_emission.py`: given the reference's real per-candle inputs, the ported `DataDetailTable("tracker")`/
`tableTransferCombine` reproduces the reference's row mutation byte-for-byte). **Golden-row (5-col) parity is
DEFERRED to a future A+B integration** that fuses System-A state with System-B AQ output to emit the rows — out
of this refactor's System-A scope (G3). This generalizes the old-track lessons F-001/F-020/F-026 to the whole
emission. `score_parity.py` remains as the eventual A+B gate; it is NOT the System-A exit gate.

## D-010 — Rust skeleton relocated, not deleted (path collision)
`new_main_crypto/` was occupied by a month-old, **untracked** Rust workspace skeleton (a separate Rust/Go
refactor track). Per user decision it was MOVED to `new_main_crypto_rust/` (non-destructive; `RELOCATED.md`
pointer left) to free the path for this Python clean-arch refactor. Nothing deleted; the Rust track is fully
preserved and can resume from `new_main_crypto_rust/`.
