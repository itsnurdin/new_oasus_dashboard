# F-057 — peth June-2026 track-creation freeze = REFACTOR cap-coexistence bug (dual-run confirmed)

**Status:** ✅ ground-truthed via reference dual-run (S121-cont, 2026-06-26). Concrete reproducible
instance of **Blocker #1** (cap-coexistence over-creation, F-023/F-030/F-037 family). Repo: main_crypto
(System A, refactor). NOT fixed (R5-gated, multi-session — INC-002 history). Reference untouched (R13).

## Context
While deploying June-2026 data to the dashboard, the refactor's System-A output for **peth** (poly ETH)
stopped emitting tracker rows at **June 8 16:24** despite processing all 35,649 candles (0 errors). The
other 5 pairs ran full to June 25. Investigated read-only (engine never modified).

## The freeze mechanism (refactor, evidence from logs + code)
Two tracks enter a permanent deadlock and absorb every subsequent cross (all → `tracker_rows=0`):
- **`be4344cb`** — MAGROUTE_MAIN at MP=4, born via **DoubleTrack capinsert** (`_magroute_main.py:1372`,
  June 8 10:07). On each further n1stC (4x/5x/6x…) it falls through to the no-op branch
  (`_magroute_main.py:1181-1184`): `fC += 1`, **no delete, no insert, no emit**. No max-MP/max-cross
  ceiling in `_core.py` → lives forever.
- **`94ea10b6`** — PrepCap stuck **RestartCap=True, 1xCap=4** (`_cap_handlers.py:92`). Its RestartCap-off
  gate (`:160-172`) needs a fresh 1stC + status 3 / (7 & C3MdL<C4MdL); since `be4344cb` absorbs every
  cross, the gate never fires → never advances.

Not a track-count explosion (peth holds 1–2 active tracks, same as healthy pbtc) — a **STATE deadlock**.

## DECISIVE dual-run: reference monolith does NOT freeze
Ran the reference monolith (`reference_main_crypto`) on the **same June peth npy** (monkeypatched
`main1.loaddatastatic` in-process — no reference file modified, R13; modeled on
`run_all_versions.run_v6_refmaincrypto`):

| | Refactor (main_crypto) | Reference monolith |
|---|---|---|
| tracker rows | 1,444 | **3,458** |
| last emit | **June 8 16:24** (frozen) | **June 25 07:17** |
| rows after June 8 | **0** | **2,245** |

→ **The reference continues to June 25; the refactor freezes at June 8. This is a REFACTOR BUG**, not a
faithful market-data outcome.

## SR confound ruled out
Refactor `ETH_SR` (sr_config.py) = 96 levels; reference poly-ETH `allsr_ethusd_poly` (main1.py:178) = 131.
All 96 refactor levels ⊆ the 131; the 35 extra reference levels are **all < 1495**. June peth price stayed
**1505–2017** (0 candles < 1495.25), so the active-range SR is **identical** on both sides. The freeze is
the cycle/cap engine code, not SR coverage. (Hypothesis checked and refuted — discipline note.)

## Classification
Confirms **Blocker #1 cap-coexistence** (the documented refactor over-creation root):
- F-023: a prior 'double' cap survives un-invalidated → spurious coexisting MAGROUTE.
- F-030: "the pipe carries an EXTRA coexisting older track… split the lineage into two."
- F-037: "the gap is cap COEXISTENCE/population."
peth-June is a clean reproducible instance: a DoubleTrack-capinsert C4 CAP + a RestartCap PrepCap that the
monolith resolves but the refactor deadlocks.

## Not fixed (deliberate)
Blocker #1 is R5-gated, multi-site, high-regression — a rushed cap-lifecycle fix already caused **INC-002**
and was reverted twice (F-029/F-038). No one-line fix. Out of scope for the dashboard/June-data task.

## Dashboard impact
peth on the dashboard shows the genuine **current refactor output** (thin, ends June 8) — correct to display
as-is. The 5 other pairs are full to June 25. Deploy remains valid. (The reference would produce a fuller
peth, but the dashboard intentionally shows the refactor's V5 output, not the reference's.)

## Artifacts
Dual-run script: `scratchpad/dualrun_ref_peth_june.py` (read-only monkeypatch). June npy:
`main_crypto/datastatic/output_ohlc_peth_june.npy` (35,649 candles, continuous to June 25, verified).

## Pin-divergence (read-only, S121-cont) — NOT isolatable; harness-confound caveat
User asked "can it be fixed for peth June?" → did the read-only pin (no engine change).
Dumped both engines' June peth emitted rows and compared:
- Reference: **2155** crossnum rows, first emit **May 31 20:05**, spans to June 25.
- Refactor: **704** crossnum rows, first emit **May 31 23:35**, frozen after June 8.
- **Pre-freeze window (June 1–7): refactor 520 emit / reference 551 emit, but only 27 common
  timestamps and 2 matching actions.** The two runs are on entirely different track lineages from
  the cold start — the June 8 freeze is just where the already-divergent refactor lineage deadlocks.

**Verdict on isolatability: NOT a single-candle isolatable fix.** It is the deep, pervasive
track-POPULATION divergence (F-006 / Blocker #1), present from June cold-start — not an F-022-style
"identical inputs / one divergent transition." A surgical "fix peth June" does not exist; the only
real fix is the coordinated multi-site cap-lifecycle port (cap-id + magroute-from-cap + invalidCap
check_id + the 5 trackActive_delOldDoubleCap sites), which F-029 measured to regress all 6 pairs and
which caused INC-002 when rushed. R5-gated, multi-session.

**HONEST CONFOUND:** this dual-run is NOT same-harness — the reference ran via bare
`main1.process_message`, the refactor via the full `run_a_to_b` pipeline (different cold-start/warmup/
tz/cross-fallback). 27/535 common timestamps is too divergent to be pure engine logic (refactor is
94–98% on May). So a clean "first divergence candle" CANNOT be pinned from this comparison. The SOLID
finding remains: reference does not freeze, refactor does (cap-coexistence deadlock). A clean pin would
require the `refactor_crypto` parallel-parity harness (feeds both engines identically) extended to June
peth — deferred. **Conclusion unchanged: not a surgical peth-June fix; it is deep Blocker #1.**

## Fix attempt (S121-cont, user: "coba fix") — root PRECISELY pinned; NOT a safe single-session fix
Disciplined investigation toward a fix (verified each hypothesis in code before any edit; engine NOT modified):

1. **Agent hypothesis #1 (missing invalidation at DoubleTrack capinsert) — REFUTED by code.** The F-023
   invalidation call IS present at `main_crypto/.../tracker/_magroute_main.py:1358`
   (`_magroute_prepare_cap_route_start(_new_cap_id)`), citing ref `:3409`. Not a missing single call.

2. **Real gap (code-cited, agent-verified):** the monolith calls `trackActive_delOldDoubleCap(newid)` to
   invalidate older MISC_C4_CAP caps at **5 sites** (`__init__.py:3409` RR_F02, `:3462` STP_F03, `:3511`
   HITFN_F03, `:3614` MAGROUTE, `:3819` MAGROUTE_MAIN). The refactor does DoubleTrack capinsert + the
   invalidation at **ONLY 1 cycle path** (MAGROUTE_MAIN, `_magroute_main.py:1358`) + status_processor:900.
   Verified read-only: `_f02_rr.py`, `_f03_route.py`, `_magroute.py` have **ZERO** DoubleTrack/capinsert/
   invalidation. So the refactor is **missing the entire DoubleTrack-capinsert mechanism at 4 of 5 monolith
   sites** (F02/F03/MAGROUTE) — not just an invalidation call. (The id-time `<` comparison itself is identical:
   refactor `_magroute_collect_old_double_cap` `_parse_id_time(t.id) < check_time` == monolith
   `trackActive_delOldDoubleCap` :1028.)

3. **Verdict: cannot be safely fixed in a single ad-hoc session.** The fix = porting DoubleTrack capinsert
   (+ its invalidation) into 3–4 cycle paths — the documented "COORDINATED multi-site port." F-029 measured
   that cap-lifecycle changes **regress all 6 pairs' 5-col parity**, and rushing them caused **INC-002**.
   This is the deep Blocker #1 (F-006/F-037), multi-session, R5-gated. **No engine edit made** (would near-
   certainly regress the other pairs + risk INC-002). The precise gap above is the spec for the dedicated effort.

**Safety net for that future effort:** current main_crypto parity suite is the regression gate (277 tests
+ 6-pair 5-col cold-start + peth-100%); any port must pass it all and revert on any regression.

## DEEP ROOT-CAUSE (S121-cont, ultracode adversarial workflow + self-verification) — CORRECTS the framing above
An 11-agent adversarial workflow (5 hypotheses → skeptic-refute each → opus synthesis) + my own code
verification OVERTURNED the earlier "missing-F02/F03-DoubleTrack multi-site" framing. The true root is
NARROWER and is NOT a cap-coexistence/DoubleTrack issue at all.

### The proximate freeze mechanism (HIGH confidence, ~95%)
The freeze = a **MISC_MAGROUTE_MAIN track stuck at MP=4** with **no terminal handler**, becoming an
immortal no-op sink that absorbs every subsequent cross. Evidence: ~22,131 `delete=False rows=0` dispatches
for the stuck track; the refactor emits **`MR='5'` ×10** which is IMPOSSIBLE in the reference (reference
peth MR maxes at MCEND, one `MR='4'`, **zero `MR='5'`**); the 5 other (non-freezing) pairs have **zero MP=4**
MAGROUTE entries. `process_active_tracks` keeps running to June 25 but emits 0 tracker rows after candle
11305 → CSV frozen. (The PrepCap RestartCap track is a SYMPTOM, not the cause — it reinserts normally but
never wins the cross stream.)

### How it reaches MP=4 + the actual divergence from the monolith
- At June 8 14:53 a track at MP=2 takes `4xn1stC` and the **RR-41PRc RR sub-branch applies `MP += 2`**
  (`main_crypto/.../tracker/_magroute_main.py:956`; monolith `:1535`), jumping MP 2→4 (skipping MP=3=MCEND).
  This branch is explicitly **"NOT exercised by the current parity dataset"** (its own comment) — so the May
  277-test parity suite NEVER covers it; peth-June is the first time it fires. (Refactor DOES delete the old
  track here — `:1004` `delete_track=True` — so the earlier "missing delete" guess was WRONG.)
- The RR leg (MISC_MAGROUTE '4n2nC_NEW') then, when isDone, reinserts a fresh **MISC_MAGROUTE_MAIN carrying
  `MP=4` VERBATIM** (`_magroute.py:181` `"MP": track_data.get("MP", 0)`), with NO MP-ceiling.
- **The monolith has MP-ceiling discipline the refactor lacks:** `__init__.py:529`
  `data['MP'] += 1 if data['MP'] < 3 else 0`, `:462` `MISC_RR_F02 ... if data['MP'] < 3 else None`,
  `:307`/`:356` `data['MP'] = 3` (explicit terminal). These cap/terminate the MR ladder at MP=3 so the
  monolith never sustains an MP=4 MAGROUTE_MAIN (→ zero `MR='5'`). The refactor carries MP=4 forward
  uncapped → the immortal sink.

### Two levels (honest)
1. **Proximate (HIGH conf, likely localized/guardable):** the refactor lacks the monolith's MP-ceiling/MP=3
   terminal in the RR-41PRc/4n2nC_NEW → MAGROUTE_MAIN lineage, so an MP=4 MAGROUTE_MAIN persists as a no-op
   sink → catastrophic freeze. Candidate fix family: restore MP-ceiling discipline (cap MP at 3 / terminate
   MP≥4) at `_magroute.py:181` or the RR-41PRc path — localized, in a branch UNTESTED by the May suite and
   never reached by the 5 other pairs (so low regression risk, unlike the cap-port).
2. **Ultimate (MEDIUM conf, deep):** WHY peth's lineage reached the RR-41PRc MP+=2 state at all (when the
   monolith's peth lineage is elsewhere doing a healthy MR 3→MR2END→… cycle) is the population-level lineage
   divergence (Blocker #1, harness-confounded, not cleanly pinnable). A MP-ceiling guard would STOP THE FREEZE
   (engine keeps emitting) but peth's June output would still DIVERGE from the reference (lineage already wrong).

### Corrected verdict
The earlier "fix = multi-site DoubleTrack port (F-029 regresses all pairs)" framing was WRONG for this freeze.
The freeze-LOCK is a specific MP-overflow robustness gap (missing MP-ceiling) in an under-tested branch —
plausibly a LOW-RISK localized fix (vs the high-risk cap port), but it cures the FREEZE, not peth's
correctness (which is the deep lineage divergence). Exact patch site needs one final monolith-path dual-run
(which MP<3 guard governs this lineage) to avoid a 3rd wrong guess. 4 wrong-fix framings avoided so far.

## FIX ATTEMPT 2 (S121-cont, user: "fix, mulai dari MP-ceiling") — MP-ceiling is UNFAITHFUL; do NOT implement
Before editing, verified the proposed F-057 "MP-ceiling" fix against the monolith. RESULT: it is NOT a
valid faithful fix — 5th wrong-fix avoided.

**Monolith MP sites (read all):** MP CAN exceed 3 via UNCONDITIONAL increments — `__init__.py:408/693/1100/
1169/1176/1220` (`MP += 1`) and `:1535` (`MP += 2`). The ONLY capped increment is `:529`
(`MP += 1 if MP < 3 else 0`) — a different branch (n2ndC HIT, not the peth lineage). The monolith manages MP
NOT by a blanket ceiling but by **explicit `MP = 3` terminal sets** at specific transitions (`:307/:356/679/
687/1154`) + close/delete logic. The 4n2nC_NEW reinsert `:3578` carries `j.data['MP']` UNCAPPED (= the refactor
`_magroute.py:181`); the MP=4 suppression guards at `:3570/:3573` are COMMENTED OUT.

**Therefore a blanket MP≤3 cap in the refactor would be UNFAITHFUL (R5 violation)** — the monolith allows MP>3
and would ITSELF no-op-freeze at MP=4 if it reached it. It simply never reaches MP=4 for peth (different
lineage). So the MP=4 immortal sink is a **downstream SYMPTOM of the upstream lineage divergence (Blocker #1)**,
not a standalone code bug with a localized faithful fix.

**The only faithful fix = make peth's refactor lineage take the same transitions as the monolith** (so it
reaches MP=3-terminal / closes where the monolith does) = the cold-start lineage/population divergence
(Blocker #1: 27/535 common timestamps pre-freeze). That is the deep, multi-session, harness-confounded work —
NOT a one-line MP guard. A faithful localized fix MIGHT exist (a specific missing `MP=3` terminal at the exact
transition peth diverges), but finding it requires pinning the FIRST faithful divergence via the
`refactor_crypto` parallel-parity harness extended to June peth (same-harness, both engines fed identically).

**No engine edit made. 5 wrong-fix framings now avoided** (multi-site DoubleTrack port; missing delete_track;
+ the MP-ceiling cap; + 2 refuted workflow hypotheses). The disciplined result: the freeze has NO safe
localized fix; matching the reference requires the Blocker #1 lineage work.
