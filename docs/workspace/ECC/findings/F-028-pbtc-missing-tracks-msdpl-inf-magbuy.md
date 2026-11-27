# F-028 — pbtc missing-tracks root = key-3/R1 `MSPdL=inf` (pipe) vs finite (monolith) → magbuy 2-vs-1 cascade

**Status:** ROOT PINNED (Session 118); fix = MSPdL-source (cap-anchor), recurses earlier — multi-session.
**Repo:** main_crypto (System A) · **Family:** R-A creation-anchor / MSPdL (F-012 FIX-2, peth-20:24 relative).

## Symptom

pbtc scoped 5-col = 92.9%, capped by **`NoTime=29`** — 22 in-scope ref rows whose timestamps the pipe
never emits. ALL 22 are ONE track: **TpPdLnum=`7`, MC=`0baeeb`**, a key-7 MAGROUTE track the monolith
creates from 14:03 that the pipe NEVER creates.

## Bisect (symptom → root, each step traced)

1. Missing key-7 track (MC 0baeeb) born ~12:08 (`TpPdLtime 11:59`) in the monolith; pipe has no key-7.
2. The key-7 track is **spawned by the key-3 track's `2xn1stC → 'to F03'` at 11:59** (ref). The pipe's
   key-3 track at 11:59 does `-1stC → 'ResetInvalid'` (MR=2, no F03) → never spawns key-7.
3. Why: at 11:59 ref key-3 is **MP=3** (`MR=3`), pipe is **MP=2** (`MR=2`). The pipe's key-3 fails to
   advance MP 2→3 at **11:33**: ref `+1stC 'ResetValid,TPFS,RR'` (MR2END close + RR → MP++) vs pipe
   `3xn1stC 'nothing'` (stays MP=2, still in the magroute ladder).
4. The key-3 track's FIRST ref-vs-pipe divergence is **pbtc 10:56/10:57**: same `2xn2ndC MR=2`, but
   route action **`'TP 1/2x+'` (ref) vs `'nothing'` (pipe)** — a route-classifier INPUT divergence
   (same crossnum/depth/MP).

## Root (dual-run confirmed, both sides)

`route_engine._2xn2ndc_branch`: `'TP 1/2x+'` ⟸ `n2ndc==0.1 & n1stc_route==1 & magbuy==1 & nn2ndc==1`;
the pipe's `'nothing'` is the `magbuy!=1` path. `magbuy = 1 if fn > MSPdL else 2`.

| input @ pbtc 10:56, key R1 | monolith | pipe |
|---|---|---|
| n2ndC | 0.1 | 0.1 |
| n1stC_route | 1 | 1 |
| fn | 96306.39 | 96306.39 |
| CBSPdL | 96105.12 | 96105.12 |
| **MSPdL** | **95920.29 (finite)** | **inf** |
| ⇒ magbuy | **1** → `'TP 1/2x+'` | **2** → `'nothing'` |

**The sole divergence is `MSPdL`: monolith 95920.29 (finite), pipe `inf`.** The magbuy formula is
identical and faithful; the pipe simply never lowered `MSPdL` to the cap-anchor value the monolith has.
`fn > inf` is always False → magbuy=2 → the whole cascade. (Tools: `trace_pbtc_route_1057.py` pipe,
`trace_pbtc_mono_route_1057.py` monolith — both wrap `magnetic_route` / determine_route.)

## Fix path (next drill — recurses earlier, multi-session)

Find where the monolith sets/lowers this track's `PdLMag.MSPdL` to **95920.29** (a prep-cap / cap-buy
"running-low" of MSPdL) and why the pipe leaves it `inf`. Candidate area: the cap-buy lifecycle
(`_cap_handlers.py` MSPdL writes) + the MAGROUTE creation that carries MSPdL. This is the MSPdL-source /
cap-anchor reconstruction (same family as the **peth 20:24** "pipe MSPdL < ref running-low MSPdL" note
and F-012 FIX-2). NOT the magbuy formula (faithful) and NOT the inf→CBSPdL fallback (that's F-027's
`_hit_ms_pdl_for_magbuy`, a different path — here the monolith's MSPdL is genuinely finite, so the pipe
must produce the same finite value, not fall back). Once MSPdL is faithfully lowered, magbuy=1 → TP →
MP advances → to-F03 → key-7 spawns → the 22 rows appear.

**No code changed** (root pinned; fix recurses to the MSPdL/cap source). Parity unchanged
(pbtc 92.9 scoped). This is the dominant pbtc cap (the 22 `NoTime` rows).

## Session 118 (cont.) — MSPdL source DRILLED: the lowering WORKS; the bug is cap-RESTART/over-creation

Monolith mechanism: PrepCap runs MSPdL down to the running-low when `signal>macd` (or `fcrosses==0`)
and no cross — `data['MSPdL'] = C4Buy.Lowest(point, data['MSPdL'], 'l')` (`__init__.py:1773-1775`);
MSPdL seeds at `inf` (cap insert `:1778`). The pipe HAS this branch (`_cap_handlers.py:207-211`).

**Dual-trace verdict (`trace_pbtc_prepcap_mspdl.py`): the pipe's PrepCap DOES lower MSPdL and reaches
exactly 95920.29 at 07:55** — the lowering is faithful. BUT the trace shows **repeated `inf→finite`
re-lowerings** (06:41, 06:49, 07:01, 07:43, 07:53, 08:09, …) = MSPdL is **reset to `inf` over and over**
(cap RESTARTS, `_cap_handlers.py:225-233` RestartCap / `:290-299` new-PrepCap), each starting a fresh
lower. So the pipe **over-creates / restarts cap-buy tracks**, and the key-3 magroute (created ~09:28)
is spawned from a cap holding `inf`, NOT the 07:55 cap that holds 95920.29. The monolith keeps the
single cap (95920.29 preserved through to 10:56).

**REVISED root: spurious cap-RESTART/over-creation (loses the lowered MSPdL), NOT a missing lowering.**

## Session 118 (cont.) — DUAL-RAN the reset branch: it's faithful; the bug is the cap POPULATION (`tFinal`)

`trace_pbtc_mono_prepcap.py` (wraps monolith `PrepCap` `__init__.py:1718`) vs `trace_pbtc_prepcap_mspdl.py`
(pipe `_run_prepcap`):

- **Which reset fires:** the `tFinal && CROSS==0.1` reinsert (pipe `_cap_handlers.py:222`, monolith
  `:1776`) — fires repeatedly (08:08, 08:13, …) **faithfully in BOTH**. NOT a spurious extra branch.
- **The real divergence (decisive):** at 08:08 the monolith runs PrepCap **TWICE** — one cap
  `tFinal=True fc=1` → REINSERT (new cap MSPdL→inf), AND a **separate cap `tFinal=False fc=0` that KEEPS
  MSPdL=95920.29**. That surviving (non-final) cap holds 95920.29 **continuously 07:55→08:26+**, and the
  key-3 magroute (~09:28) is created from IT. **The pipe has only ONE cap** — its reinsert at 08:08
  deletes it (MSPdL→inf) and the next cap re-lowers to *different* values (95920.7, 95924.2…), never
  95920.29. So the pipe **does not maintain the surviving non-final cap** the monolith does.

**FINAL root: cap-POPULATION / `tFinal` handling — the pipe under-maintains the surviving non-final
cap (which holds MSPdL=95920.29); its single cap is reinserted/deleted, losing 95920.29.** This is the
**F-012 FIX-2a cap-population / `tFinal` / which-cap-wins** subsystem. The reinsert formula and the MSPdL
lowering are both faithful — the gap is how many caps coexist and which one survives to feed the magroute.

## Session 118 (cont.) — FIXED: cap-reinsert dict-key-order misport (the MSPdL "reset" was wrong)

The "2 caps at 08:08" was a red herring: `trace_pbtc_mono_prepcap.py` (logging cap id-time) shows it's
**ONE lineage** (`idt=0307-5000`) processed twice per reinsert candle, and **MSPdL stays 95920.29
THROUGH the reinsert**. Why: the ref `CAP_INSERT` magdata is
`{"1xCap":…, "2xCapPdH":-inf, "2xCapMdH":-inf, "MSPdL":inf, "time_MSPdL":…, **data}` with **`**data`
LAST** (`__init__.py:1778` for the 0.1 reinsert, `:1798` for the +2ndC reinsert). So `data['MSPdL']`
(=95920.29) **OVERRIDES** the explicit `inf` — the reinsert **PRESERVES** the accumulated cap data;
only the new `Track` resets the cross counters. The explicit `-inf/inf` are dead (always overridden).

**The pipe mis-ported the dict order:** `_cap_handlers.py:228` (0.1) and `:294` (+2ndC) put
`{**track_data, …, "MSPdL": inf, "time_MSPdL": …}` — `**track_data` FIRST, the resets LAST → the resets
WON → MSPdL wiped to `inf` on every cap reinsert. That wiped the running-low 95920.29 → magbuy=2 →
`'nothing'` → MP stuck → no to-F03 → missing key-7 (the whole F-028 cascade), and the same on fxeth 22:52.

**FIX (faithful, mirrors the ref):** reorder both reinsert dicts so **`**track_data` is LAST** (resets
first, overridden) — `_cap_handlers.py:228`, `:294`. Now the reinsert preserves MSPdL/2xCapPdH/2xCapMdH
(only the new Track resets cross counters), exactly like `**data` last. Verified via `trace_pbtc_route_
1057.py`: pbtc 10:57 now `2xn2ndC → 'TP 1/2x+', magbuy=1, MSPdL=95920.29` (was `'nothing'`/magbuy=2 /inf)
= monolith match. (The `→cap_buy` transition at `:273` was already correct — `**track_data` first, only
adds fields.)

**Results (per-pair separate-process regen — the all-6-in-one-process run stalls on MEMORY, an
environmental issue unrelated to the fix; each pair completes fine alone):**
- **pbtc: scoped 92.9→95.9 (+3.0), full 87.1→92.3 (+5.2)** — the pbtc 11:42 MR diff RESOLVED, key-7
  track now spawns (NoTime 29→27).
- **Global scoped MR diffs 9→3** (full 53→38). The 3 remaining are deeper roots (aeth/fxeth 16:03
  new-leg `-2ndC`-TP timing; fxeth 07:36 cross-depth/F-012) — NOT this cap root.
- **peth held 100%; aeth/abtc/fxbtc unchanged; fxeth full +0.2** (scoped −0.4 is a denominator artifact:
  NoTime 20→16, 4 more rows aligned). **No pair regressed.**
TDD: `test_f028_cap_reinsert_preserves_mspdl.py` (2 tests). Suite: **430 passed / 2 pre-existing fail** (zero new failures; 430 = 428 prior + 2 F-028 tests).. **Isolatable
2-line dict-reorder fix after all — the cap lifecycle was faithful; only the reinsert dict-key order
was wrong.**

### `tFinal` computation REFUTED as the fix (Session 118) — it's the cap COUNT, multi-session

Checked the obvious isolatable candidate: pipe `_cap_handlers.py:91` `t_final = scrosses>=1` vs monolith
`tFinal = isDone()` (`__init__.py:2577`, gated by a creation-candle guard the pipe HAS at `:111`).
**They are EQUIVALENT:** `BUY_CAPACITY_ROUTE = TrackEnum(0x34, None, sc=1)` (`action_enums.py:114`) and
`TrackEnum.isDone` returns `... and sc >= self.sc ...` with every other threshold 0 → `isDone() == sc>=1`.
So `t_final` is faithful — **NOT the bug.** The decisive monolith trace shows the real gap is the cap
COUNT: at 08:08 the monolith has **two coexisting cap lineages** (one `isDone fc=1` reinserting, one
`not-done fc=0` holding 95920.29); the pipe has **one** (reinserts → loses 95920.29). So the pipe
**under-creates/under-maintains** the second cap lineage. That is the deep cap-lifecycle reconstruction
(why the monolith keeps two caps coexisting through the reinsert window) — **NOT an isolatable single-line
fix**; it touches the cap creation/deletion/coexistence lifecycle (high regression risk, affects all
pairs). Multi-session, R5-gated (no speculative edit). The precise scope: trace the monolith's cap-track
INSERT/DELETE lifecycle (`DoubleTrack` `:1692`, the `CAP_INSERT`/reinsert sites, the `trackActive` gate)
07:50→09:30 to see where the second lineage is born/kept vs the pipe, then port faithfully.

### fxeth 22:52 relationship (the user's check) — CONFIRMED SAME ROOT

Dual-checked (`trace_fxeth_prepcap_mspdl.py`): the fxeth pipe shows the **identical cap-population
pattern** around the 22:52 anchor — PrepCap accumulates MSPdL (1834.5→1837.3→1840.9→…) then **REINSERTS
on each `cross==1`** (21:01, 21:09, 21:36), wiping it and re-lowering to different values, exactly like
pbtc 08:08. And the **row fingerprint matches**: the monolith HAS the missing **key-7 `'to F03'` track**
(Tt=05-01 22:52, MC d9648d, fxeth 05-02 01:22) that the pipe lacks — i.e. the monolith's surviving cap
fed that magroute while the pipe's didn't. So **pbtc 10:56 and fxeth 22:52 are the SAME cap-population /
`tFinal` root** — the pipe's reinserts wipe the accumulated MSPdL and the magroute is fed a cap without
it. (The earlier "over-creation" framing and this "under-maintains the surviving cap" framing are the
same defect: the pipe's cap-population/`tFinal` lifecycle differs from the monolith's, so the wrong cap
feeds the magroute.) **⇒ ONE faithful fix to the cap-population/`tFinal` lifecycle should lift BOTH pbtc
AND fxeth missing-track diffs** (and likely aeth's key-3 missing) — the **single highest-leverage
remaining R-A root**. (Airtight final check = an fxeth monolith `PrepCap` dual-run showing the surviving
cap, mirror of pbtc's; pipe-side + row-fingerprint already concordant.) No code changed.
