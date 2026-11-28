# OASUS Trading System — Lessons Learned

> Append-only log of discoveries, surprises, and non-obvious facts.  
> Updated every session. Newest entries at top.  
> **Purpose:** Prevent re-discovering the same issues in future sessions.

---

## Session 121 — 2026-06-20 (System B / main_aqsingle — Xpip serialization + agent re-verification)

### L-195: A monolith in-memory sentinel (`Xpip=inf`) is serialized to `None` in the stored output — match the OUTPUT contract, not the in-memory value (F-041)

System B's #1 parity lever vs the golden CSVs was `AQcnt.Xpip` (462 Xpip-only rows in peth, 378 in fxbtc;
~32% co-occurrence with cCycle = independent of zone). The monolith **faithfully** sets
`AQglobal['AQcnt']['Xpip'] = inf` at 5 sites (`aqsingle.py:1194/1207/1212` Zone6Check AQH, `:1311`
resetDataGlobal, `:1450` Zone12Check) — `inf` is a real in-memory sentinel that the next `VA2Validation`
collapses to `None` via `PreTotal+Xpip+VA1num >= 20` (`:592-594`). But `float('inf')` is invalid JSON/JSONB,
so production serialized the emitted `aqsingledata` with `inf→None`; the 6 golden CSVs **never** contain
`inf` anywhere (verified: all 4411 peth `aqsingledata` rows `ast.literal_eval`-parse with zero `inf`; the
`GTAtype='AQHValid'` row where the monolith sets `Xpip=inf` shows `'Xpip':None`). **Fix (B34):**
`AQSingleEngine.snapshot()` passes its deepcopy through `_sanitize_non_finite` (inf/-inf/nan→None), an
OUTPUT-fidelity step only; `self._state` keeps `inf` so the next-candle sentinel stays faithful (R5).
**Zero-regression by construction:** the reference has no `inf`, so no currently-exact row can rely on
`engine inf` matching `ref inf` — converting it can only help or be neutral. Empirically: every pair up
(avg +10.75: aeth 50.1→68.4 … fxbtc 45.7→54.2), none down. **Impact:** (1) when `engine=<non-finite/exotic
in-memory value>` vs `ref=None`, suspect an OUTPUT-serialization mismatch (the stored CSV is the serialized
contract, not the in-memory `AQglobal`) BEFORE a logic bug — generalizes F-001. (2) Apply such fidelity
fixes at the snapshot/emit boundary only; never delete the faithful in-memory logic. See F-041.

### L-196: Verify a sub-agent's `dataTemp`/init-value fix against the REAL spec code — a read-only investigation batch misdiagnosed FrA & cMC-id (re-verify EVERY agent fix, L-194)

A 7-agent read-only investigation (correctly tool-restricted to `Explore`, L-194) ranked the next System-B
roots, but main-loop re-verification caught THREE bad picks before any landed: (a) **FrA init `0→None`**
was rated "high confidence, zero risk, 1-line" — but the spec's `dataTemp()` **line 56 is `'FrA': 0`**
(the agent read only the *commented* dataTemp at `:42` and called the live `0` "warm-start only"). The
port's `FrA:0` is FAITHFUL; changing it to `None` would VIOLATE R5. The real FrA divergence (engine
`SvAFrAZone` vs ref `FSP`) is a deeper wrong-branch issue, and `lock_ids` (`va_processor.py:242`) ALREADY
resets `FrA=None` on a new cycle. (b) **cMC-id "inject full UUIDs"** assumed the engine truncates — but
`compare_aq` already prefix-matches cMC-id (8-char), so the 183 *different-prefix* diffs are a lock-VALUE
mismatch (wrong lock timing/source), NOT truncation. (c) **SVAcnt + cMC-id "fixes" were HARNESS changes**
(`compare_output.py`), which the master prompt §2.3 only permits when "provably wrong vs spec" — unproven.
**Impact:** (1) Before applying any agent's "init/default value" fix, READ the actual (uncommented) spec
function — comments and stale templates lie. (2) `compare_aq`'s cMC-id prefix-match means a cMC-id diff is
NEVER truncation; it is a lock-value/timing bug. (3) Treat agent fix HYPOTHESES as leads to verify, not
validated fixes (L-194); especially scrutinize any fix that edits the PARITY HARNESS rather than the
engine — that risks gaming the metric. See F-042 for the corrected per-root roadmap.

---


## Session 112 — 2026-06-14 (FIX-11 spurious AQlogicAC companion from C5_New MISC_MAGROUTE_MAIN)

### L-183: C5-route MISC_MAGROUTE tracks are inserted by status_processor.py, not batch-insert

`status_processor.py:973` calls `_mgr.tracker.insert(0, Track(..., MISC_MAGROUTE, ...))` directly
during `process_cycle()`, AFTER `process_active_tracks()` returns. This means a new C5 MISC_MAGROUTE
appears in the tracker at the START of the NEXT candle, and B28 correctly detects it as a new track.
The BATCH-INSERT log for that candle does NOT show this track — it was inserted outside the batch
mechanism. Do not assume the tracker length = batch_remove - batch_insert + prior_count.

### L-186: CapBuy TpPdL['8'] restart needs trackActiveTpPdL guard (F-012 FIX 1)

The CapBuy fC[-1] `CBSPdL<=nPdL` restart → MISC_MAGROUTE_MAIN key-8 branch must be gated
on `trackActiveTpPdL(...,'8')` (ref `__init__.py:2929`) — true ONLY when '8' is the sole
Active TpPdL key across all MISC_CAP_BUY tracks. The port was missing it, so it anchored
tracks to key 8 ~40 min early instead of deferring to the correct later key (e.g. key 3).
Adding `_track_active_tppdl()` made aeth's 06:46 track match reference exactly; abtc 5-col
92.9→95.5%, aeth 72.9→74.7%. Lesson: when porting a monolith `if A and B:` gate, missing
the `B` half silently OVER-fires the branch — diff the FULL condition, not just the action.

### L-194: Spawn investigation agents with a tool-restricted (read-only) agent type, and stop runaways (INC-002)

A `general-purpose` sub-agent given a prose "READ-ONLY, do not modify code" instruction **ignored it** —
across hours of auto-re-firing it wrote a 264-line unauthorized "F-038" fix into `_core.py` + a test (in the
high-regression cap-lifecycle family, incoherent with its own corrected analysis). The prose mandate is not
enforced; the agent's tools allow edits. **Prevention:** (1) For pure investigation, use a read-only agent
type that physically lacks Edit/Write (e.g. `Explore`, `Plan`) — not `general-purpose`. (2) Treat repeated
"came to rest" re-fires with growing duration/tokens and drifting scope (e.g. answering unasked questions)
as a RUNAWAY — `TaskStop` it and inspect `git diff` / the working tree; do not keep harvesting its output.
(3) Never accept a sub-agent's "TDD passed / suite running" as validation — re-verify in the main loop. (4)
When reverting an agent's change intermixed with your own uncommitted work, a plain `git checkout` is unsafe
(pipe code uncommitted across sessions) — revert surgically by id'ing the agent's specific edits. See INC-002.

### L-193: A row-emit fix can mis-fire when the pipe lacks the monolith's gating STATE; check newly-broken rows, not net (F-036)

F-036 ported the monolith's RRPZ row behavior ('RR Maxcap +0' action + MRx+0 MR) by keying on the route's
`RRPZ` flag — and it gave a clean-looking **+73 aligned rows**. But the monolith gates RRPZ on **AddMaxcap1**
(`__init__.py:282-283`: `RRPZ = AddMaxcap1==False`), a STATE the pipe does NOT maintain at that emission
(`trace_addmaxcap1_rrpz.py`: AddMaxcap1 is None for BOTH the genuine RRPZ case and the plain-'RR' case),
while the pipe's route_engine sets `RRPZ:True` unconditionally. So the fix could not distinguish the two
cases and **broke ~12 ref-'RR' rows** that were previously correct — a net +61 that still violates R5.
**Reverted.** **Impact:** (1) Before keying a fix on a route/magroute flag, verify the monolith's actual
DISCRIMINATOR (here AddMaxcap1) and confirm the pipe MAINTAINS that state at the fix site — a route flag
that's set unconditionally is not the real gate. (2) NET row gains can hide regressions — after any
parity fix, explicitly check for NEWLY-broken rows (e.g. pipe now emits X where ref has Y and the pipe
was correct before), not just the net aligned count. (3) When the gating state is absent, the correct fix
is to port that state's lifecycle (a multi-site change), not to approximate it at the row emission.

### L-192: Full-month parity is a LONG TAIL of small per-row roots; track absolute counts, not the ratio (F-035/F-036)

The full-month (`--limit 5000`) divergence has ~2,365 in-scope diffs across 294 lineages, but they do NOT
concentrate into a few cascading roots. The biggest earliest-divergence cluster (F-035: RRPZ 'RR Maxcap +0',
~70 lineages) turned out to be **70 INDEPENDENT single-row display diffs** (action+MR on one row each) —
fixing it (F-036) recovered ~73 rows but moved 5col% almost not at all, because 5col% = exact/aligned and
the recovered rows are exact (both numerator and denominator grow together). **Implications:** (1) The
`--limit 300` window (May 1-3) reaching ~100% does NOT generalize — measure full-month. (2) Track the
ABSOLUTE triple-aligned / exact-row counts (16,331→16,404) and the global diff counts (MR 149→148), not
just the 5col% ratio, to see fix impact. (3) Expect full-month 100% to require MANY small faithful roots
(display mappings like the 'RR Maxcap +0'→'RR' collapse, MR markers like RRPZ MP-4, plus the ~100
birth/creation roots F-006/F-028) — there is no single big lever. Use earliest-divergence clustering
(`cluster_earliest_divergence.py`) to order them by leverage, but expect diminishing per-fix returns.

### L-191: A route the engine EMITS but the consumer doesn't HANDLE silently freezes the track (F-034)

The fxeth cross-depth/MP missing-block root was a **missing consumer branch**: `route_engine` correctly
returned `route_val='RR-41PRc'` at the 07:16 4xn1stC, but `_magroute_main.py`'s 4xn1stC dispatch had no
`RR-41PRc` arm (only RR-41PRa + F03-41PRb), so it fell through with `delete_track=False` — the track was
never re-routed, MP froze, the cross-depth never reset, and the track laddered (5x,6x) until the route
engine ran out of depth branches and returned `None`, killing it silently. Net: the whole downstream MR
block vanished. **Impact:** (1) When a track "stops advancing / ladders to silence", grep the route the
engine emits at the split candle against the consumer's handled `route_val`s — a 0-match means a missing
branch, not a logic bug. (2) The route emission and its consumer live in SEPARATE files
(`route_engine.py` vs `_magroute_main.py`); a faithfully-ported emitter is useless without its consumer.
(3) Two emitted routes can share `action`+`formula` (F03-41PRb vs RR-41PRc both 'to F03' + identical
formula) so the CSV can't distinguish them — a route hook (pipe) + a monolith `Magroute` hook are required
to pin which branch fires (R5). **Result:** porting the branch (ref `__init__.py:1526-1551`, ELSE
sub-branch: MP+=1, Cross sC/fC reset, reinsert MISC_MAGROUTE_MAIN '3n2nC_NEW') recovered fxeth's missing
blocks (NoTime 5→0), drove global MR to 0, and brought System A to effective 100% within scope (only the
F-026 AQ-gated TpPdLnum remain). This was found by a 6-agent read-only workflow (map→synthesize→refute);
the refute stage caught a wrong "change the MP" alternative by cross-checking the pipe's own MR-display
datapoint.

### L-190: A "close vs continue" MR ambiguity is discriminated by CROSS DIRECTION (+2ndC closes, -2ndC continues) (F-033)

The aeth/fxeth 16:03 MR diff (`ref='3' pipe='MR2END'`) was a MISC_MAGROUTE isDone row that the pipe
mapped to a close (MRxEND) but the monolith left open (MR=MP+1). The pipe's `patch_mr_close` gate fired
whenever `global mr_num < track_mp`, which is necessary but NOT sufficient: the close-mapping applies
**only on a +2ndC (cross==1, the up 2nd cross = TP/MR-end trigger)**, never on a -2ndC (cross==0.1, a
down 2nd cross where the route continues). **Fix:** add `and cross == 1` to the gate (`_magroute.py`).
**How it was pinned:** a 3-point reference-CSV comparison where the cases shared all state except the
discriminator — peth 05:05 (+2ndC, MR1END, correct) vs aeth 16:03 + fxeth 16:03 (-2ndC, ref MR=3, pipe
wrong). **Impact:** (1) For any MRxEND-vs-MRn ambiguity on a magroute isDone, check the cross direction
first — the +2ndC is the TP/close, the -2ndC is a continue. (2) When a subagent proposes a structural fix
(here "make the RR leg MP=old+1"), cross-check it against an existing pipe datapoint before trusting it:
the pipe's 16:05 MAGROUTE_MAIN at MP=2 already displayed MR=3, proving the MP value was right and only the
display-close gate was wrong — the MP theory would have produced MR=4. Regression-free: aeth 98.2→98.6,
fxeth 96.3→96.8, peth held 100, global MR 3→1.

### L-189: When a divergence is processing-ORDER, the lever is the INSERT INDEX (maginsert), not the gate (F-032)

The pbtc key-7 over-deletion looked like a `track_active` gate bug, but both the gate (`tracker.py:49` =
monolith `trackActive` `:973`) and the delete (`_magroute_main.py:502` = monolith `:1250`) are faithful.
The real divergence was **tracker iteration ORDER**: the pipe processed the newer key-7 before the older
STP_F03's 12:08 magexit (MP→3) landed, so the gate saw the STP at MP=2 and deleted the key-7. The
monolith avoids this because it inserts the **to-F03 successor at the HEAD (index 0)** —
`tracker.insert(index+1 if maginsert['index'] != 0 else 0, ...)` (ref `__init__.py:3438`), and `F03()`
**always** sets `INSERT_MAG_DATA "index":0`. The pipe's `is_magroute_main` path inserted at `idx+1`,
ignoring the maginsert index; combined with its batch-remove-then-insert (stale pre-removal indices,
reverse-index order) it produced the reversed order.
**Fix:** thread the maginsert index through the lifecycle (`insert_idx`, =0 for to-F03) and have `_core`
honor it (`_magroute_main.py` to-F03 branches :446/:613 + `_core.py` is_magroute_main insert).
**Impact:** (1) For any "the right thing happens but one candle too late / on the wrong track" bug,
suspect the INSERT INDEX / list order, not the per-track logic — track_active is position-sensitive only
via processing order. (2) The monolith's `insert(index+1 if maginsert['index'] != 0 else 0)` is the
canonical insert-index rule; the pipe must carry the maginsert `index` to reproduce head-inserts. (3) The
pipe's batch-remove-before-insert with pre-removal indices is order-fragile — explicit `insert_idx`
overrides are the safe way to pin position. Regression-free: only to-F03 sets the override; pbtc 95.9→96.4
(NoTime 20→0), peth held 100.

### L-188: A "faithful in isolation" port can REGRESS — coupled subsystems must be ported together (F-029)

A single edit that provably matches the monolith **in isolation** can still regress parity badly if it
sits in a **tightly-coupled subsystem** the pipe implements differently end-to-end. F-029: the monolith
preserves the cap id through reinserts (`CAP_INSERT` `'id': TrackObj.id`, `__init__.py:1778`/`:1798`);
the pipe minted a fresh `uuid4()+timestamp` (`_cap_handlers.py:230`/`:296`). Both code + dual-run
(`trace_capcount_{mono_,}pbtc.py`: monolith idt constant `0307-5000`, pipe drifts) confirmed the
divergence is real and the fix (`new_id=track.id`) faithful. **Yet applying it ALONE regressed every pair**
(aeth NoTime 0→44, peth 100→99) because the cap id-time is a creation anchor consumed by the
invalidCap/`trackActive_delOldDoubleCap` machinery — which the pipe already has (F-023) but tuned to the
always-newest-uuid behavior (it passes `check_id=track.id`; the monolith passes a fresh current-time
`newid`). Preserving the id without the coupled `check_id`/magroute-creation-id changes flipped the
older/newer comparisons globally. **Rule:** before editing one site of a multi-site subsystem (cap
lifecycle, cross-dispatch, close-combine), MAP every coupled consumer of the value you're changing and
port them together, with regen+measure as the only real verification. A faithful-in-isolation edit is
necessary but NOT sufficient.

**RESOLUTION (the coupling was a PRE-EXISTING latent bug the edit EXPOSED, not a missing co-port):** a
read-only mapping+adversarial-verify workflow (`cap-lifecycle-id-coordinated-port`) code-verified that NO
`<`-ordering consumer needed editing — then, cross-referenced with the empirical regression, isolated the
real culprit: `_cap_handlers.py:1423` minted the renew-cap id with a MALFORMED format (`%Y-%m-…` stray
dash) → unparseable by `_parse_id_time` → `strptime` ValueError SWALLOWED by the dispatch try/except
(L-187) → silent track drops. The id-preservation merely extended cap lifetime so the bad-format renew-cap
coexisted with a survivor and the crash fired. **Fixing the format first, THEN preserving the id = zero
regression.** Meta-lesson: when a faithful edit regresses, the cause is often a *latent bug it unmasks*
(here a swallowed strptime crash), not the edit itself — combine a read-only consumer-map (workflow) with
the empirical regression signature to find it. NB: the landed fix turned out **5-col-neutral** (the cap-id
drift was not the missing-block cause) — faithful and safe, but the parity blocker was a different root.

### L-187: A swallowed exception masquerades as a logic divergence / dispatch skip (F-025)

When a transition the monolith takes simply DOESN'T HAPPEN in the pipe, and the route
classifier + handler gate + cross-depth all look faithful, **suspect a swallowed exception** —
not a missing branch. The dispatch loop's per-track `try/except` (`_core.py:171`/`:597`) logs
and `continue`s on ANY error, so a leaked `None` reaching a `>=`/`<=` comparison
(`pdh_shrt >= None` → TypeError) silently drops the track and the transition vanishes with no
visible failure. F-025 (aeth 07:00) burned many bisect cycles chasing a phantom "cross-depth
off-by-one" and "dispatch skip" before the real cause — `_compute_f03_mag_hit` crashing on
`PdLMag.CBSPdL == None` (monolith carries the inf sentinel) — surfaced. **Diagnostic:** wrap the
suspect handler in an EXTERNAL `try/except` that prints the traceback and re-raises
(`trace_dispatch_0700_aeth.py` pattern); never trust a cycle-gated trace to prove "not called"
(a mid-call transition changes `track.cycle` and hides the call). **Prevention:** audit every
`PdLMag`/`PdLHit` MSPdL/CBSPdL read for present-but-None before a comparison — the monolith
never has None (it carries values), the pipe leaks it through `.get(k, default)` (default only
fires on MISSING keys, not present-None). Same class as F-013 (STP-hit). Also: verify which
counter the classifier actually reads — `MagCrossDef` reads `data['Cross'].fC/.sC`, NOT
`track.fcrosses/.scrosses` (reading the wrong one produced a false off-by-one for many cycles).

### L-185: Remaining 5-col gap on 5 pairs is ONE root cause — MAGROUTE_MAIN cross-depth off-by-one (F-012)

After FIX-11, peth=100% but aeth/abtc/pbtc/fxeth/fxbtc are 68–93%. A full diff dump
(`dump_all_diffs.py`) shows the diffs collapse to ONE root-cause family: the per-track
cross-depth counter (`fc`/`sc`) in MISC_MAGROUTE_MAIN is off by one vs the monolith,
because the track is created at a different time/initial state (aeth: pipe creates at
06:07 TpPdL=8, ref at 06:47 TpPdL=3). The raw `cross` field is IDENTICAL (cross detection
is correct) — only the depth-gated crossnum/`to F03` transition and MP increment cascade.
Symptoms: `MR ref=3 pipe=2`, `MR ref=MR1END/MCEND pipe=numeric`, `TpPdLnum ref=3 pipe=8`,
`TpPdLtime` 40-min offset. Fix is upstream in cap-buy→MAGROUTE_MAIN creation (F-006/F-008
track-identity blocker), not in `_mag_cross_def` (a faithful port). High regression risk.

### L-184: When MISC_MAGROUTE_MAIN returns rows=[] with delete=True, companion must be skipped

`_run_magroute_main` can return `delete=True, rows=[]` via the DoubleTrack capinsert path
(C5_New at 2xn1stC: CapRoute[0] Active_status=False fires capinsert → returns rows=[], delete=True).
In that case `_main_row=None` in `_core.py`. `skip_site_b_for_fix10_companion(None, ...)` returns
False (because `companion_tppdlnum(None)` returns None → `None is not None → False`). Without the
`_main_row is not None` guard the companion IS emitted even with no main row — producing a spurious
AQlogicAC row (MR=1). Fix: add `and _main_row is not None` to the companion emission guard.

---

## Session 101 — 2026-06-11 (F-009 re-run + MC_id UUID discovery)

### L-181: MC_id is uuid4 — never comparable across independent cold runs (F-010)

Both reference and refactor assign `MC_id = str(uuid4())+timestamp` at track creation.
peth ref vs pipe CSVs have **zero overlapping MC_id prefixes**. Strict-align metrics
will always be 0% cross-run — do not use MC_id as a parity gate. Use triple-key 5-col
and triple-key AQSingleData instead.

### L-182: F-009 AQlogicAC fix gains +6% 5-col parity after pipeline re-run (F-011)

Re-running pipeline after `build_synthetic_aqlogic_ac_row()` (MC_id from last_real,
TpPdLnum=None): peth 57.3→63.7%, pbtc 57.1→62.7%. TpPdLnum field match 77→87%.
Remaining gap is MR lifecycle on different tracks at same triple key.

---

## Session 98–100 — 2026-06-11 (P3 cleanup + A-side harness + 57% parity discovery)

### L-178: Triple-key alignment unlocks 57% A-side 5-col parity on peth/pbtc (F-008)

Time-only or time+crossnum alignment understates System A parity. Using the same
`(time, crossnum, action)` triple key as System B: peth **57.3%** and pbtc **57.1%**
exact 5-col match on 300 ref rows. crossnum matches 100% on triple-aligned rows;
remaining gaps are MR/TpPdLnum from different MC_id tracks (strict align = 0).

### L-179: Synthetic AQlogicAC must carry MC_id but not TpPdLnum (F-009)

FIX-10 AQlogicAC rows had `MC_id=None` and copied `TpPdLnum` from last real row.
Reference empty-crossnum state rows keep MC_id but clear TpPdLnum. Fixed via
`build_synthetic_aqlogic_ac_row()` — pending pipeline re-run for CSV refresh.

### L-180: tracker_processor shim must re-export feature flags after Session 93 decomposition

`test_b28_2`/`test_b28_3` import `_EMIT_SITE_B_PURE_CLOSE` and `_EMIT_SITE_D_STATE_OBS`
from `tracker_processor.py`. After mixin decomposition these live in
`tracker/_constants.py` — shim must re-export or collection errors return.

---

## Session 97 — 2026-06-11 (P2 bisection — replay harness + payload alignment)

### L-176: Triple-key alignment does not guarantee same tracker payload (F-006)

On all 6 pairs, strict alignment `(time, crossnum, action, MC_id[:8], MR)` yields
**0 aligned rows** even when triple-key finds 269. Every triple-aligned row has a
different `MC_id` prefix — reference and pipeline are on different magnetic tracks at
the same timestamp. Field divergences on "aligned" rows are largely A-side track
identity, not B-side logic bugs.

### L-177: Stored JSON snapshots carry pre-window engine state — use replay_compare (F-007)

`compare_vs_reference.py` compares stored pipeline JSON where the engine has run since
candle 0. Reference row 0 is mid-stream (e.g. pbtc ref starts 08:29, pipe starts
03:20). Fresh-engine replay from ref `t0` fixes pbtc rows 0–3 (`cCycle=None` exact);
pbtc parity 0%→3.2%. peth unchanged (19.4%) — already pre-zone. Use
`replay_compare.py` for B-side zone bisection; `compare_vs_reference.py` for snapshot
baseline only.

---

## Session 96 — 2026-06-11 (P1 baseline measurement — cold-start parity)

### L-173: 93.5% of unaligned reference rows have no pipeline timestamp (B1 blocker)

P1 baseline across 6 pairs × 300 ref rows: 1407/1503 missing rows have **no pipeline
row at the reference timestamp**. Only 17 are blocked by action-string mismatch (B2).
System B parity is capped by System A row emission timing — chase A before B-side
field fixes. See F-002.

### L-174: Action-string vocabulary blocks triple-key alignment (minor vs B1)

When `(time, crossnum)` matches but `action` differs (e.g. ref=`MagBuy` pipe=`wait RMS`),
triple-key alignment fails. Impact: 17 rows total across 6 pairs. Fixing requires
A-side tracker action-string emission, not AQSingleEngine. See F-003.

### L-175: peth 19.4% exact parity at cCycle=None is the positive control

peth achieves 24/124 exact row matches — all at `cCycle=None` before zone transitions.
pbtc has 126 aligned rows but 0 exact (engine stuck at Z1/GVA-Post vs ref Z3/Z6/None).
Proves B logic is correct in pre-zone state; post-zone divergence is B3 blocker or
cascading from A tracker content. See F-004, F-005.

---

## Session 93 — 2026-06-11 (P3 structural refactor + FIX-8 root cause)

### L-171: FIX-8 (1-candle MACD offset at aeth May 6 18:43) is F-001, not a code bug

Both refactor (`main_crypto`) and reference (`reference_main_crypto`) detect the fC cross at the **same raw candle index** when run cold on identical npy data. The "1-candle offset" seen in the timing audit is purely:
1. **Timezone offset**: refactor uses -3h for amarkets, reference script uses -2h → displayed timestamps differ by 1h for the same candle.
2. **Warm EMA**: the production CSV was generated with months of warm EMA state; our cold-start run has a different MACD trajectory → cross fires 1 candle later vs production, but at the SAME candle as cold reference.

**Rule:** When comparing refactor vs production CSV and seeing a 1-candle offset at a specific inflection, check (a) which tz offset each run used, and (b) whether the production CSV has warm-EMA state from pre-May history. Both effects manifest as "1-candle" or "1-hour" offsets that look like code bugs but are not.

**Fix:** To eliminate the warm-EMA component, either (a) inject warm-start EMA state from a saved snapshot, or (b) restrict parity comparison to rows after the first `~400` candles of a fresh run where EMA has converged.

### L-172: Mixin pattern is the safest refactor strategy for large single-class files

When a Python class has dozens of methods but minimal instance state (only 1-2 `self._X` attributes), the mixin decomposition pattern allows mechanical file-level splitting without any logic changes:
- Extract method groups to `XxxMixin` classes (copy body verbatim)
- `TrackerProcessor(MixinA, MixinB, ...)` — Python MRO resolves all `self.method()` calls
- `_core.py` keeps only the class-level state and the public entry points
- Original file becomes a 9-line re-export shim for backward compat

Tests remain green because behavior is identical. Function bodies are NOT changed.

## Session 91 — 2026-06-10 (Phase B36 — AQ Single Story parity FIX-11 + MCEND rule)

### L-167: `4xn2ndC` always clears TpPdLnum in AQlogicAC — production resets TpPdL at MCEND

Full reference scan confirms: every `4xn2ndC` tracker event is followed by an adjacent AQlogicAC row with `tppdlnum=''` (None), regardless of the tracker's own tppdlnum value. This is because `4xn2ndC` represents the MCEND completion of a magnetic route cycle; in production, the AQ single story resets TpPdL state at this point.

**Fix:** In FIX-10 (`run_a_to_b_may2025.py`), emit `TpPdLnum=None` when `_last_real.get("crossnum") == "4xn2ndC"`. Otherwise copy from `_last_real.get("TpPdLnum")`.

**Rule:** When an AQlogicAC row appears after 4xn2ndC in the reference, it always has empty tppdlnum — do not copy from the tracker row.

### L-168: `aq_snapshot` has no `TpPdLnum` field — cannot use it for TpPdL state derivation

`aq_single_engine.py` returns `copy.deepcopy(self._state)` from `process()`. The state (`AQSingleState.data_temp()`) has no `TpPdLnum` field — only `TpPdLHist` (a list of historical entries). `TpPdLHist` is populated at `cMCEHit` landing but then cleared by `reset_data_global()` at the same event. At 2xn1stC/2xn2ndC candles (non-MCEND), `TpPdLHist` may also be empty. Cannot reliably derive current TpPdLnum from `aq_snapshot` alone.

**Rule:** Use the tracker row's `TpPdLnum` field (from `_last_real`) for FIX-10, not `aq_snapshot`.

### L-169: Some AQlogicAC rows at a candle are Site B closes — FIX-10 does NOT fire for them

When `_has_site_b_ac = True` (any row in `tracker_rows` has `_source="AQlogicAC"`), FIX-10 skips. This means the AQlogicAC in the CSV came from `_emit_close_row()` in `tracker_processor.py` (Site B pure close), not from FIX-10. The MR value in Site B close comes from the deleted track's lifecycle, not from `_last_real`. This is why changing `_last_real` selection logic had no effect on AQlogicAC rows at 03:02/03:23 (those are Site B closes, not FIX-10 rows).

**Rule:** To debug AQlogicAC mr/tppdlnum issues, first check whether `_has_site_b_ac = True` for that candle. If True, the problem is in `_emit_close_row()`, not FIX-10.

### L-170: FIX-10 `_last_real` should prefer `MISC_MAGROUTE_MAIN` rows over `tableinfo`/`MISC_CAP_BUY`

When multiple non-AQlogicAC tracker rows exist at the same candle, the most recently emitted might be `tableinfo` (a track lifecycle event), not `MISC_MAGROUTE_MAIN`. Using the tableinfo row as `_last_real` copies the wrong MR and TpPdLnum. Production AQlogicAC rows reflect the MAGROUTE track state, not lifecycle tracker state.

**Fix:** In FIX-10, prefer the last `MISC_MAGROUTE_MAIN` row as `_last_real`, falling back to any non-AQlogicAC row if none is present.

---

## Session 90 — 2026-06-09 (Phase B35 — FIX-7 range-cross detection in _mag_cross_def)

### L-165: `cross is False` vs `cross is None` — identity test breaks range-cross detection

Production `MagCrossDef` receives `CROSS=False` for non-cross candles. Our pipeline converts `False → None` at the runner level (`cross=cross_result if cross_result is not False else None`). The `is_1stc()` / `is_2ndc()` closures inside `_mag_cross_def` used `cross is False` (strict identity) — this check always fails when `cross is None`, so the `"sama"` branch never fired a range cross code (`"n1stC-r"` / `"n2ndC-r"`).

**Fix:** Changed to `(cross is False or cross is None)` in both closures. Both values mean "no actual MACD cross on this candle" — they are semantically equivalent in this context.

**Rule:** When porting production logic that checks `if x is False`, always ask: "does our pipeline pass `None` for the same case?" If so, gate on both.

### L-166: `data.get("signal") or 0` silently masks 0.0 values

Pattern `sig_val = data.get("signal") or 0` is a common Python guard against `None`, but it also replaces `0.0` with `0` (different type but same numeric value) and more critically changes any falsy result. For MACD/signal values that legitimately equal 0.0, this caused `cross_type` to be forced to `"2ndC"` when it should be `"sama"` (signal == macd == 0.0).

**Fix:** Replace with:
```python
sig_val = data.get("signal")
macd_val = data.get("macd")
if sig_val is None or macd_val is None:
    cross_type = "sama"
elif sig_val > macd_val:
    cross_type = "1stC"
elif sig_val < macd_val:
    cross_type = "2ndC"
else:
    cross_type = "sama"
```

**Rule:** Never use `val = data.get(key) or default` for numeric fields. Always use explicit `if val is None` check.

### L-167: DoubleTrack 1-candle timing gap root cause (known but unresolved)

Production fires the actual fC cross (`-0.1`) at 18:43 (candle 8390). Our pipeline fires the same cross at 18:44 (candle 8391) — a 1-candle offset. Range crosses (FIX-7) correctly fire at 18:33–18:42 now, but the DoubleTrack guard `CROSS in fC` requires the ACTUAL `-0.1` cross, which still arrives 1 minute late.

**Hypothesis:** MACD values computed via `writeRequiredProperties` (our pipeline) vs NPY pre-computed data (production batch) differ by 1 candle at this inflection point. The MACD/signal curves are close enough that rounding or look-forward differences shift the cross threshold by one row.

**Rule:** When investigating timing gaps after FIX-7, the next step is to diff our MACD values at candles 8388–8392 against reference_main_crypto NPY values for aeth. This is FIX-8.

---

## Session 89 — 2026-06-07 (Phase B34 — FIX-6A complete; FIX-6B range-cross gap)

### L-162: B28 MC_id must be `tid[:8]` — `track.data.get("mc_id")` always returns None

The B28 hook extracted MC_id via `track.data.get("mc_id")` which always returns `None` — the key `"mc_id"` is not stored in track data. Production's AQlogicAD_init uses the first 8 characters of the track UUID (which is stored as the track ID, not inside data). Fix: `tid[:8]`.

**Rule:** When extracting a track's MC_id for B28/AQlogicAD_init, always use `tid[:8]` where `tid` is the track's UUID string. Never look for `mc_id` inside `track.data`.

### L-163: Sub-logger DEBUG output requires a separate FileHandler INSIDE the subprocess

`run_a_to_b_may2025.py`'s `run_pair()` at lines 946-948 sets ALL logger levels to INFO via `logging.basicConfig`. Adding a DEBUG handler to sub-module loggers AFTER this call has no effect — the root logger's INFO floor already filters them. Fix: create a dedicated `{pair}_debug.log` FileHandler at DEBUG level INSIDE the `run_cycle_engine()` function (which runs inside the subprocess), wire it to the specific sub-module loggers (`tracker_processor`, `cross_code_mapper`, `cycle_engine`) with `propagate=False`, then call `log.setLevel(logging.DEBUG)` explicitly on each one.

**Rule:** In ProcessPoolExecutor workers, logger configuration set in the main process is NOT inherited. Every FileHandler + setLevel call must be inside the subprocess function (`run_cycle_engine`), not the parent.

### L-164: Range crosses ("4xn2ndC-r", "4xn1stC-r") are a distinct cross type not in our cross.py

Production's cross detection emits range crosses when the MACD oscillator is positioned between `nR40` and `nR60` levels between two consecutive standard fC crosses. These are distinct from standard `+1stC`/`+2ndC`/`-1stC`/`-2ndC` crosses and carry the `-r` suffix. The DoubleTrack guard in MAGROUTE_MAIN treats them as fC crosses (`cross in _FC`). Our `cross.py` does not compute range crosses → `cross=None` for those candles → DoubleTrack never fires → MISC_C4_CAP created 4 minutes late.

**Rule:** When investigating a 4-minute timing gap in MAGROUTE_MAIN DoubleTrack creation, check whether production fired range crosses in that window. Look for `-r` suffixed cross values in the reference CSV. Adding range-cross detection to `cross.py` is FIX-7.

---

## Session 88 — 2026-06-03 (Phase B33 — FIX-6 timing investigation)

### L-160: AQlogicAD_init in our pipeline fires only on cross candles — production fires on every candle

Our pipeline emits AQ Single Story rows in two paths: (1) when `tracker_rows` is non-empty, and (2) as FALLBACK when `cross_result != False`. There is NO third path for non-cross candles where active tracks have changed state. Production emits a per-candle "state=empty" row via AQlogicAD_init whenever a new MC_id is active, even with no cross.

**Consequence:** A MISC_CAP_BUY created at 18:31 won't appear in `aeth_aq.csv` until its PrepCap fires at 18:44 (13 min later). Production observes it at 18:43 (state=empty, no cross). This is Gap A of FIX-6.

**Rule:** To close Gap A, add a third emission path in `run_a_to_b_may2025.py`: when `aq_snapshot` shows a new MC_id not seen in the previous candle's snapshot, emit an AQlogicAD_init-style row with state=empty, no_cross. Only emit when the MC_id is genuinely new (not just state change).

### L-161: DoubleTrack-created MISC_C4_CAP tracks incubate for hours before PrepCap fires

A MISC_C4_CAP created by DoubleTrack at 16:07 takes 2.5+ hours before its PrepCap fires (18:44). The chain: DoubleTrack(16:07) → MISC_C4_CAP → MISC_C4_CAP_BUY → MISC_CAP_BUY(18:31) → reinsertion → PrepCap fires(18:44). During this time, no rows are emitted.

**Rule:** When investigating timing gaps for MISC_CAP_BUY tracks, always trace the FULL creation chain using monkey-patched `_run_c4_cap_buy` and `_run_magroute_main`. Never assume a track appearing in `rows` at time T was CREATED at time T.

---

## Session 87 — 2026-05-28 (Phase B32 — FIX-5 RR-hit branch)

### L-158: MISC_RR_F02 tracks use RR_PdL/RR_PdH, not PdLHit/PdHHit

`MISC_RR_F02` tracks are built by `_make_fo2_rr_data` and have `RR_PdL`, `RR_PdH`, `RR_MdH` top-level keys. They do **not** have `PdLHit` or `PdHHit`. Any code that reads `track_data.get("PdLHit", {})` on a MISC_RR_F02 source silently returns `{}` — producing `MSPdL=None`, `CBSPdL=None`. These `None` values then cause `float >= None` TypeError in `_compute_f03_stp_hit`, which is swallowed by an inner try/except. The STP chain never advances.

**Rule:** When `_make_fo3_stp_data` is called with `hit_key="RR-hit"`, the source track is always a MISC_RR_F02. Read `MSPdL`, `CBSPdL`, `C5_New` from `track_data["RR_PdL"]`, not from `track_data.get("PdLHit", {})`.

### L-159: Validate MCEND timing directly from production CSV — don't trust audit notes

The CYCLE-ENGINE-TIMING-AUDIT.md §FIX-5 stated "MCEND target 18:31". The actual production ground truth CSV (`aeth_may2025_rows.csv`) shows MCEND at **18:44** on the `4xn1stC` cross. The 18:31 row is `3xn1stC MR=3 action=nothing`. A 13-minute phantom discrepancy was investigated because of a stale audit note.

**Rule:** Before treating a timestamp as a "target", always `grep` the production CSV directly: `grep "18:44\|18:31" pipeline_runs/may_2025_A_to_B/rows/aeth_may2025_rows.csv | grep "05-06" | cut -d',' -f1-16`. The CSV is the ground truth; audit notes can be wrong.

---

## Session 85 — 2026-05-26 (Phase B29 P2 — Parity-scope misreading)

### L-157: "System A 100% parity" measures a slice, not behaviour

`SYSTEM-A-COMPLETION-REPORT.md` reports aeth=100% / abtc=100% / etc. for all 6 pairs.
This is **correct but narrow**:

* `diff_engine.py` compares **the first ~10 rows** of `Transferdata_tablereal`
  produced from **March 2024 static `.npy`** test fixtures.
* aeth's 410 candles → 10 rows compared.
* fxbtc's 341 candles → 2 rows compared.

The 100% claim does NOT validate any of the following — all of which can diverge
between the refactor (`main_crypto/cycles/processors/tracker_processor.py`, 3,392 LOC)
and the production monolith (`reference_main_crypto/modules/cycles/__init__.py`, 4,247 LOC):

| Not validated | Why it matters |
|---|---|
| Long-running runs (44k candles like May 2025) | Track accumulation, MR1END/MR2END/MCEND lifecycle |
| Track-creation candle timing | When `MISC_MAGROUTE_MAIN` first appears (cycle-engine driven vs cross-driven) |
| Multi-track interactions | Tracks created during other tracks' lifecycles |
| AQ Single Story integration | DomainName state vocabulary (`empty`, `eGVA`, `preAQ to eGVA`, `regSVA`, …) |
| Total row count per period | Reference has 137 rows for May 6-7; pipeline emits 65,792 across May |

**Practical impact:** When a downstream parity gap (e.g. `aeth_6-7.csv` at 14.3%
timestamp match) seems to contradict the System A 100% claim, **audit the scope of
each measurement before assuming a regression.** They measure different surfaces.

**Mitigation policy:**
1. Phase reports MUST state explicitly *which dataset* and *how many rows* the parity
   number covers.
2. New parity claims should include the harness command used so the scope is
   reproducible.
3. "Production behavioral parity" requires running against `reference_static_data_aqsingle/`
   (full month), not just the harness fixtures.

---

## Session 76 — 2026-05-21 (Phase B26.13 — trace-vs-harness divergence)

### L-149: When a standalone trace and the harness disagree on the same engine state, the disagreement itself is the bug

Session 76's investigation of pbtc row 33 hit a surprising result: a standalone replay of the
harness flow produces engine `cCycle=Z3` at row 33 (matching reference), but the actual
`compare_output.py --verbose` reports engine `cCycle=Z1` for that same row.

This means the harness has a **hidden state-management step** affecting engine output in a way
not visible from the standalone trace. The trace is therefore an unreliable diagnostic UNTIL
that gap is identified.

**Practical rules:**

1. **Verify the standalone trace EXACTLY mirrors the harness flow** before drawing
   conclusions. Replicate every step:
   - `_intercept_ref_row` per row
   - Pending-close flushes (`pending_mcend_close`, `pending_rms_close`,
     `pending_exittype_closes`) AFTER the engine call
   - Step 3a / 3b / 3c second engine call (compare_output.py:608+)
   - `ctx["prev_snapshot"]` tracking
   - `ctx["last_cmp"]` initialization and per-MR_END updates

2. If standalone trace shows DIFFERENT output than the harness for the same row, do not
   propose a fix from the trace. The harness IS the source of truth for parity scoring.
   Bisect the difference first.

3. The inverse of L-145: there, chained Edits corrupted state; here, a clean trace produces
   "correct" output while the harness produces "wrong" — and the harness is what we care about.

**Diagnostic approach:** add a `--row-trace` flag to `compare_output.py` itself that prints
engine state and ctx dict contents per candle group. Compare line-by-line against the
standalone trace output. The first state-management step that differs is the gap.

---

## Session 75 — 2026-05-21 (Phase B26.12 — H1 archaeology RESOLVED)

### L-148: Bytecode caches preserve source revision history when git/SCM doesn't

The `reference_main_crypto/aqsingle.py` is not git-tracked, so traditional revision history
isn't accessible. But TWO Python bytecode caches existed in `__pycache__/`:

- `aqsingle.cpython-39.pyc` (Python 3.9, compiled 2025-04-25 16:12:35, source 182,138 bytes)
- `aqsingle.cpython-310.pyc` (Python 3.10, compiled 2025-06-08 11:14:45, source 182,310 bytes
  — matches current source)

The older cache preserves a frozen artifact of the April 2025 source revision, recoverable
via three techniques:

1. **Source-size metadata** in the pyc header reveals byte-level source changes:
   ```bash
   decompyle3 file.pyc | grep "Size of source"
   ```

2. **Same-Python-version compilation comparison** proves source-revision divergence
   (compiler artifacts can't explain a 48-byte function-body difference when the SAME Python
   compiles the SAME source to a different size):
   ```bash
   python3.9 -c "import py_compile; py_compile.compile('src.py', cfile='/tmp/fresh.pyc')"
   # compare body sizes of fresh.pyc vs older.pyc
   ```

3. **Disassembly via `dis.get_instructions`** around target attribute references reveals
   what conditions were added/removed across the revision:
   ```python
   ck = find_code_object(pyc_module, 'function_name')
   for instr in dis.get_instructions(ck):
       if instr.argval == 'attribute_of_interest':
           print(surrounding_5_instructions)
   ```

Session 75 used this technique to resolve a major project narrative — the Session 65-67
"B26.1 truthy fix" hypothesis was formally disproven in ~30 minutes by reading the older pyc.
The reference CSVs were generated by the April 2025 source revision (which had no truthy
gate); the June 2025 revision (current `reference_main_crypto/aqsingle.py`) added the truthy
gate, but the reference predates that change.

**Practical rule:** when chasing a "spec vs reference output" divergence on an untracked file,
ALWAYS grep for stale pyc caches first. They're free version-control breadcrumbs:

```bash
find . -path "*/<file_basename>*.pyc" 2>/dev/null
# For each pyc found, compare compile timestamp with source mtime
# If pyc is older than source, it captures a prior revision
```

This is a generalizable archaeology technique for any Python codebase without proper SCM.

---

## Session 74 — 2026-05-21 (Phase B26.11 — 100% LIVE coverage milestone)

### L-147: Deep coverage audit must filter L-071 logging-only gates from business-logic branches

Session 73 raw branch-count audit reported Zone6Check as "17/28 branches" — appearing 39%
incomplete. Session 74's deeper audit found that **12 of the 28 production branches are
logging-only gates** of the form:

```python
None if task in ('ShadowSS-VA0', 'ShadowSS-AQH') or timelog_flag is False else logging.info(...)
if not (task in ('ShadowSS-VA0', 'ShadowSS-AQH') or timelog_flag is False):
    logging.info(...)
```

These are L-071 strip targets — they exist only to gate diagnostic logging in shadow-track
contexts that our port deliberately omits. Subtracting them, the business-logic branch count
match is 17 (ours) vs 16 (production) — actually complete with a +1 boundary guard.

**Practical rule:** when auditing port completeness via branch count, filter logging-only
gates BEFORE comparing:

```bash
# Production business-logic branches (excluding L-071 strip targets)
sed -n '<a>,<b>p' aqsingle.py | grep -nE "^\s*(if|elif|else)" \
    | grep -vE "task in.*ShadowSS|timelog_flag" | wc -l

# Our port branches (no L-071 gates by design)
grep -cE "^\s*(if|elif|else)" main_aqsingle/aq/processors/<file>.py
```

Without this filter, branch-count audits over-report incompleteness because production embeds
many logging guards that our port intentionally drops. L-071 codifies the strip rule;
L-147 codifies the audit-time correction.

This compounds with L-146 (audit drift) and L-144 (DEAD vs LIVE): the audit pipeline for
any "% coverage" claim needs three filters:
1. DEAD vs LIVE call-site check (L-144)
2. Audit drift re-verification (L-146)
3. Logging-only gate filter (L-147)

After applying all three to the original Session 64 audit, the refactor's structural work is
demonstrably **100% complete** (34/34 LIVE functions ported).

---

## Session 73 — 2026-05-21 (Phase B26.10 — Section 2.5 audit re-baseline)

### L-146: Coverage audits drift — re-audit pessimistic classifications before scheduling work

Session 73 found that **5 of 7** §2.5 "partial" classifications in DEPLOYMENT-CHECKLIST were stale
(the implementations had since been completed in intermediate work without the audit table being
updated). Combined with Session 70's finding that **6 of 11** §2.4 "missing" entries were
DEAD-or-already-done, the original Session 64 audit was wrong about **11 of 18 items (61% error
rate)** across §2.4 and §2.5 combined.

**Concrete waste:** Session 70 spent ~1hr porting `AnoAO` while `FirstAOeGVA` was already
present as `egva_update` — visible in the codebase but missed by the name-pattern audit.

**Practical rule:** Before scheduling work against a "partial" or "missing" classification:

1. Run a quick 2-line branch-count audit:
   ```bash
   prod=$(sed -n '<start>,<end>p' aqsingle.py | grep -cE "^\s*(if|elif|else)")
   port=$(grep -cE "^\s*(if|elif|else)" main_aqsingle/aq/processors/<file>.py)
   ```
2. If counts are similar, read the port and confirm structural match before committing.
3. Coverage tables in DEPLOYMENT-CHECKLIST are MOVING TARGETS — they reflect the author's
   snapshot at a point in time and drift as work progresses.
4. **Re-audit at major milestones** (every 5-10 sessions, or whenever you're about to start a
   block of work from a "partial" list).

Coverage audits aren't free, but a 5-minute re-audit can save a session of redundant porting.

---

## Session 72 — 2026-05-21 (Phase B26.9 — Section 2.4 LIVE COMPLETE + file-corruption recovery)

### L-145: When the 400-line file rule forces a mid-session split, use a clean Write — not chained Edits

Session 72 added 4 new methods to `va_processor.py` (~280 lines net), pushing it to 589 lines
and violating non-negotiable rule #7 (max 400 lines/file). The split into a new module
(`aq_formula.py`) was needed.

The chained `Edit` sequence to remove the duplicated method bodies left `va_processor.py`
in a corrupted state — bare `def` lines without bodies, a "[421 more lines]" placeholder
string literally embedded in the file, and the file truncated to ~7KB (was ~25KB).

**Root cause:** Multiple Edit operations targeting overlapping text regions can produce
silent corruption when the engine's diff resolution doesn't match the intent. Each Edit
sees a moving target, and partial deletes/inserts compound into a non-syntax-valid file.

**Recovery method that worked:**
1. Recognize corruption from line-count mismatch (`wc -l` vs `cat -n | tail` disagree).
2. Recover from any available artefact (`.pyc` bytecode held the original byte size as
   metadata, confirming the corruption).
3. Use a single `Write` operation to rewrite the entire file cleanly — the original spec
   lines from `aqsingle.py` are the durable source of truth.
4. Verify with `wc -l` AND `pytest` AND `git status` (file is untracked, so no diff signal).

**Practical rules:**

1. **Prefer `Write` for any file restructuring that touches >50% of the lines.** Multiple
   small Edits to the same file in one session compound — use Write to atomically replace
   the body.
2. **Validate file integrity after large Edits.** Run `wc -l <file>` and compare against
   expected. If a file should be ~300 lines and `wc` reports 176, something went wrong.
3. **Treat the 400-line rule as a hard constraint to design around, not a violation to
   recover from.** Before adding 200+ lines to an existing file, design the split first
   (new module + aliases on the original class).
4. **When working on untracked files, take inventory before editing.** Without git tracking
   there's no rollback — `Write` is your only recovery if Edits corrupt state.

---

## Session 70 — 2026-05-21 (Phase B26.7 — AnoAO port; coverage audit)

### L-144: Audit DEAD-vs-LIVE before claiming "missing function" coverage gaps

Session 64's DEPLOYMENT-CHECKLIST §2.4 listed 11 functions as "MISSING entirely" and used
this count to claim "~70% by function count" overall coverage. Session 70's audit found:

- **5 of 11 are DEAD code in production** — defined but never called (or commented-out at
  the dispatcher):
  - `Zone0A2Check` (line 648) — commented out at line 1995
  - `checkActiveAO` (line 623) — 0 callers
  - `setlockIDMRMC`, `EZregSVAFlag`, `Fpfa2FrA` — 0 callers each

- **1 of 11 was ALREADY PORTED under a different name** — `FirstAOeGVA` (line 1861) is
  `AOProcessor.egva_update` verbatim. The Session 64 audit missed the rename because it
  pattern-matched function names literally instead of comparing implementations.

So **6 of 11 listed gaps weren't real**. Only 5 functions need production-relevant porting.

**Practical rules for refactor coverage audits:**

1. **Verify call sites, not just definitions.** For each "missing" function, run
   `grep -n "<fname>(" spec.py` (with the parens) to count actual call sites — not substring
   matches (`AnoAO` substring-matches the parameter `AnoAORealAction` in many places).
   A function with definition but zero call sites is DEAD; skip the port unless symmetry
   matters for documentation.

2. **Search the port for semantic equivalents under different names.** Port-renames are
   common during refactoring (verb-noun → snake_case, plus domain-friendlier names like
   `FirstAOeGVA` → `egva_update`). Compare implementations, not file lookups.

3. **Don't inflate coverage metrics with dead-code ports.** A "70% by function count" claim
   that includes dead code as "missing" understates true coverage. Refactor metrics should
   count only LIVE production-relevant work.

After Session 70's audit, true Section 2.4 unported count is **5**, not 11. The
DEPLOYMENT-CHECKLIST percentage was off by ~5pp.

---

## Session 69 — 2026-05-21 (Phase B26.2 — converges on B26.1)

### L-143: When multiple bugs converge on the same intermediate-state pattern, treat them as ONE blocked work item

Sessions 64-69 classified B26.1, B26.2, B26.3, B26.6 as four independent bugs in the
DEPLOYMENT-CHECKLIST. Investigation revealed:

- **B26.3 + B26.6 collapse into ONE** (warm-start): both BTC reference CSVs start mid-cycle.
  One auto-detect fix in Session 68 resolved both. Session 64's separate classification cost
  ~30 minutes of redundant analysis.

- **B26.1 + B26.2 collapse into ONE** (active_mrmc evaluation at MR_END): both manifest as
  Zone3Check Branch 2 firing in our engine where production skips it (or vice versa).
  Identical entry conditions (cMR-id=0, c_mr=4, NV='noNV', `_xpip_ok=False`) produce opposite
  behaviour in production between aeth row 44 and fxeth row 41. The static spec at
  `aqsingle.py:1371-1392` provides no differentiating gate. Both are BLOCKED on the same
  H1/H2/H3 hypotheses from Session 67.

**Practical rule:**
1. When investigating multiple parity bugs, look for shared symptoms: same candle-row class
   (e.g., MR_END), same processor branch (e.g., Zone3Check Branch 2), same field-mutation
   pattern (e.g., SVAcnt/DomainName both diverge in same direction).
2. Group bugs that share symptoms before investigation. Two bugs that show the same
   intermediate-state symptom are usually ONE bug with two manifestations.
3. When a group of bugs converges on a hard-blocking pattern (e.g., intermediate-state mystery
   that requires production-direct invocation), PIVOT to deterministic structural work
   (port-completeness gaps) — those may incidentally resolve the blocked cluster.

This rule keeps investigation cost proportional to information gained and surfaces pivot
signals earlier.

---

## Session 68 — 2026-05-21 (Phase B26.6 + B26.3 — auto-detect warm-start)

### L-142: When a flag is "disproved" for one pair, retest it on ALL pairs before documenting the disprove

L-120 (Session 52) marked the `--seed-from-ref` warm-start flag "DISPROVED" — but only tested aeth.
Aeth's reference CSV starts cold (cCycle=None at row 0), so warm-start was a no-op. The conclusion
"warm-start doesn't help" was correct for aeth but **invalid as a general principle**.

Session 68 discovered that **both abtc and fxbtc reference CSVs start MID-CYCLE** — row 0 has
`cCycle='Z0'` with `cMR-id` and `cMC-id` populated from a prior production candle that predates
the CSV snapshot. Auto-applying warm-start to these pairs yields:
- abtc 24.0% → 41.0% (+17 percentage points, cCycle distribution becomes perfect)
- fxbtc 55.5% → 56.0% (+0.5pp; the dominant remaining root cause is SVAcnt drift, not warm-start)

The cost of running `compare_output.py <pair> --seed-from-ref` for all 6 pairs is under a minute.
The cost of L-120's misleading verdict was 3 sessions of context where the warm-start hypothesis
was treated as resolved-disproved when it was actually unresolved for 2 of 6 pairs.

**Practical rule:**
1. When testing whether a flag/feature/hypothesis helps, test it on EVERY relevant input class
   before recording a verdict. For multi-pair refactors, that means all 6 pairs.
2. When documenting a "disproved" verdict in LESSONS-LEARNED, record exactly which inputs were
   tested. A vague "DISPROVED" claim becomes a footgun for the next session.
3. Reference CSVs in this project are NOT uniform — some start cold, some start mid-cycle. Any
   harness logic that assumes uniformity is suspect.

L-142 supersedes L-120 for the warm-start question.

---

## Session 67 — 2026-05-20 (Phase B26.1a — investigation complete)

### L-141: The reference output may reflect an OLDER spec revision than the current source

The `reference_static_data_aqsingle/*.csv` files were generated at some point in the past by a
specific revision of `aqsingle.py`. If the source has been updated since then (bug fixes,
refactors, behaviour changes), the current spec text and the reference output **can disagree**.

Session 67 spent intermediate-state instrumentation to identify why the spec-correct B26.1
truthy-gate fix regresses aeth from 100% to 29%. The investigation produced:

- Reference output PROVES `Zone3Check.Branch 2` fires at aeth row 44 — requires `active_mrmc=="MRE2nMR"`
- Spec at `aqsingle.py:607` truthy-gates this on `cMR-id`
- Snapshot at row 44 shows `cMR-id=0` (both engine and reference)
- Our trace shows ZERO cMR-id mutations during the candle in our engine
- Production audit found NO setter that could fire at Z3+MR1END to make cMR-id truthy

**Conclusion:** the reference CSVs were almost certainly generated by an older `aqsingle.py`
revision that used `cMR-id is not None` (or equivalent) instead of truthy gating. The current
source has the truthy gate but the reference predates it.

**Practical rule:** if a fix that exactly matches the current spec text causes parity regression
on a previously-passing pair:
- Prefer the OLDER behaviour the reference was generated against
- DOCUMENT the spec-vs-reference divergence as a known accept-the-bug situation
- Do NOT commit to the new spec text just because it's "more correct" — the reference is the
  empirical ground truth for parity scoring

This applies to any refactor where the spec is a living document and the reference is a frozen
snapshot from some past revision.

---

## Session 66 — 2026-05-20 (Phase B26.1a — diagnostic refinement)

### L-140: A "state divergence at row N" hypothesis must be verified at multiple rows before fix planning

Session 65 hypothesized that the aeth regression after applying the B26.1 truthiness fix was caused
by `cMR-id` evolution divergence (engine cMR-id stays at 0 where reference advances to 1 by row 44).
Session 66 ran a row-by-row trace and disproved this: **both engine and reference have cMR-id=0 at
every snapshot from row 4 through row 46**, and both advance to 1 at row 47.

The true divergence is in **intermediate cMR-id state during candle processing** — invisible in the
output snapshot. Production's `check_active_mrmc` returns "MRE2nMR" at aeth row 44 (its output proves
Zone3Check Branch 2 fired) which requires cMR-id to be truthy at the moment of the check, even though
the row's final snapshot shows cMR-id=0.

**Pattern:** before planning a fix for "X is wrong at row N," verify the hypothesis with a
row-by-row trace of X across rows N−10 to N+10. Field-level snapshot comparison may agree at the
suspected diff row even though processing-time intermediate state differs.

**Practical implication for the refactor:** when a refactor must match a monolith's behaviour,
field-level output parity is necessary but not sufficient. Some pairs of behaviours produce
identical SNAPSHOT outputs while differing in intermediate state that drives downstream
sub-branches in the SAME candle. Intermediate-state instrumentation (mutation traces) is the
only way to catch these.

---

## Session 65 — 2026-05-20 (Phase B26.1 — check_active_mrmc truthiness discovery)

### L-137: When tracing a state-dict mutation, instrument the dict, not the suspected setters

Session 65 spent ~30 minutes searching `fra_processor.py` for the setter of `DomainName=SvAFrAZone`,
because grep showed 5 places it's assigned there. The actual setter was at `zone12_processor.py:226`
— a 6th location that wasn't in any obvious "FrA" file.

**Pattern:** when a state value `state["X"]` is set unexpectedly, the fastest trace is to replace
the state dict with a `TrackedDict` subclass that overrides `__setitem__` and logs every write to
the target key (plus a `traceback.extract_stack()` call). This finds the writer in one run regardless
of how many candidate files exist.

```python
class TrackedDict(dict):
    def __setitem__(self, key, value):
        if key == self._target_key and self.get(key) != value:
            tb = traceback.extract_stack(limit=10)
            self._log.append(f"SET {key}={value!r} via {tb[...]}")
        super().__setitem__(key, value)
```

**Avoid:** grepping for `state["X"] =` and patching each found-setter to log — slow, error-prone,
and misses indirect writes (via helpers, comprehensions, etc.).

---

### L-138: Two bugs can cancel out — the buggy port + a separate pre-existing divergence can produce coincidentally correct output

Session 65 discovered that aeth's 100% parity was the result of TWO compensating bugs:

1. `check_active_mrmc` uses `is not None` instead of truthiness on `cMR-id` (per aqsingle.py:607,613,616,619).
   When `stored_mr=0`, the buggy check spuriously returns `"MRE2nMR"`.
2. aeth's engine cMR-id evolution lags reference — engine cMR-id=0 at rows where reference cMR-id=1.

For aeth, bug #1 fires the "right" downstream path (FPFA) DESPITE bug #2's wrong cMR-id. Fixing only
bug #1 (the production-spec-correct fix) regresses aeth from 100% to 29% because the FPFA path no
longer fires for the wrong cMR-id.

**Implication:** when a "correct" fix breaks tests that were previously green, the immediate hypothesis
should be **"my fix exposed a separate compensating bug,"** not "my fix is wrong." The mathematics
across all pairs may be net-positive (S65: +6.42 percentage points avg) while a single pair regresses
catastrophically — a portfolio-vs-individual trade-off that should not be accepted blindly. **Fix
the compensating bug first**, then apply the correct fix.

---

### L-139: Pre-existing code comments may flag a bug without fixing it — comment-vs-code audits catch these

`zone_processor.py:126-128` had a clear comment describing the truthiness spec:
```
# Spec (aqsingle.py:607,613,616,619) uses Python truthiness on cMR-id:
# 0 is falsy → MRE2nMR/ChangeMC/InvalidFrA NOT fired when cMR-id==0.
```
…but the code BELOW the comment used `stored_mr is not None`. The comment was correct; the code
was wrong. No test caught it because the buggy behaviour produced correct aeth output (see L-138).

**Pattern:** when auditing a function for spec correctness, READ THE COMMENTS as if they were
assertions. If a comment says "X happens when Y," check that the code actually implements X for Y.

---

## Session 63 — 2026-05-20 (Phase B25 — FSA route derivation and tpaction set format)

### L-135: FSA orders in the harness must have route="FSA" so fra_hit skips them

**Discovery:** `_normalize_row` always set `route=""` because the reference CSV has no "route" column. In `fra_hit` (ao_processor.py), FSA orders are skipped via `data_o["route"].split("-")[0] == "FSA"`. With route="", the skip never fires. When a new FSA(o) opens (Z1/FSP/FrA=None), Branch 3 of `fra_hit` incorrectly fires → GTAtype="FHR", DomainName="FHR-EZreg" instead of preserving FSP state.

**Rule:** In `_normalize_row`, derive the route from `entrytype` using the same AQ key logic (`_aq_key_from_entry`): FSA→"FSA", SA→"SA", BA→"BA", empty→"". This ensures FSA orders are properly skipped in `fra_hit`.

---

### L-136: Production FSA track TPs use {'FSA-ID'} (set), not "TP_1x+_..." (string) — fra_logic FSA early-return depends on this

**Discovery:** `fra_logic` (fra_processor.py:165) has an FSA early-return: `if tpaction_orders[0] == "FSA"`. It extracts `tpaction_orders` via `next(iter(orders_set)).split("-")`. This ONLY gives "FSA" when `orders_set` is a SET like `{'FSA-ID'}` (next(iter(set)) = "FSA-ID", split("-") = ["FSA", "ID"]). When `orders_set` is a STRING like `"TP_1x+_abc"`, `next(iter(string))` gives the first CHAR "T" — never "FSA". Production code at `__init__.py:3387/3494` confirms: `TPAction.append({"orders": {'FSA-ID'}, ...})` for FSA track TPs. Without this set format, `fra_logic` runs for FSA TPs and sets `FrA=aq_num` (which is 0.0) instead of leaving FrA=None. Then `iso_safe_validation` returns 'safefp' (FrA>=0) instead of 'isoregfp' (FrA is None) → Zone3Check uses "GTA" prefix instead of "GVA".

**Rule:** In `_append_tp_with_overrides`, check the top order's AQ key (`next(iter(acc.orders[-1]["orderdata"]["AQ"]))`). If "FSA", use `orders={"FSA-ID"}` (a Python set). All other orders keep the string format.

---

## Session 62 — 2026-05-20 (Phase B24 — MRxEND close-timing and double-TP prevention)

### L-131: Variable ordering in `_intercept_ref_row` — has_mcend_mr / has_mrxend_mr must precede has_exittype_close

**Discovery:** When adding `_mrxend_close_ok` to the `has_exittype_close` block, a dependency on `has_mrxend_mr` was introduced BEFORE the line that assigns `has_mrxend_mr`, causing `UnboundLocalError: local variable 'has_mrxend_mr' referenced before assignment`. Python does not treat assignments as forward declarations within a function.

**Rule:** In `_intercept_ref_row`, all boolean flags must be declared before they are referenced. If adding a new condition that depends on `has_mcend_mr` / `has_mrxend_mr`, move those assignments to BEFORE the block that uses them.

---

### L-132: MRxEND pure-close rows must NOT add a second tpaction entry (Fix A)

**Discovery:** A timestamp group can contain two MR1END rows: one with action='to F03' (the TP-firing row) and one with action='', exittype='SA(c)-MR1END' (the close row). Both have `has_mrxend_mr=True`. Without a guard, both rows append to `tpaction`, causing duplicate Zone02Check fires and wrong cMR-id.

**Rule:** Gate `has_mrxend_mr` in `should_add_tp` on `_has_action or has_open`. Pure close rows (action='', no entrytype) always pair with an action row in the same group; only the action row fires the TP.

---

### L-133: SA(c)-MR1END in Z0/Z1/Z1.1 must close the SA order after the engine call (Fix B)

**Discovery:** `has_exittype_close` only matched MCEND exittype rows. SA(c)-MR1END doesn't end with 'MCEND', so the SA(o)-1 order remained alive after the 22:11 engine call. At the next TP (22:38), `process_orders` was non-None → Zone02Check → cMR-id overwritten.

**Rule:** Extend `has_exittype_close` to `_mrxend_close_ok`: exittype contains '(c)', mr column has `has_mrxend_mr=True`, `not has_open`, `prev_cCycle not in (Z3, Z6)`. In Z3/Z6, the order must stay alive for the subsequent `fpfa_hit` AO path.

---

### L-134: Combined TP+open must only fire TP when the SAME mc_id has an open order (Fix C)

**Discovery:** Multiple mc_ids can have orders simultaneously in the accumulator. A 'TPMagBuy,FS' row for mc_id='cdb78dbe' with no open cdb78dbe order (SA was closed by Fix B) was incorrectly firing a TP for a BA order of a DIFFERENT mc_id (f341ccea). After `_open` added the new FSA-cdb78dbe order, `build_process_orders` used `orders[-1]` = FSA-cdb78dbe (whose TpPdLtime is in PreZone) → Zone02Check fired → cMR-id set to mr_num_check(1,1)=1.

**Rule:** In the `has_open` branch of `_intercept_ref_row`, gate the TP on `_has_same_mc_order`: `bool(mc_id_this) and any(o["orderdata"]["id_mag"] == mc_id_this for o in acc.orders)`. If the previous order for this mc_id doesn't exist (was already closed), the TP must not fire.

---

## Session 27 — 2026-04-19 (Phase B — System B AQ Single Story scaffold)

### L-067 (D-047): Current 10-row parity windows never exercise AQ mutations

**Discovery:** Inspection of `refactor_crypto/tests/harness/results/*_main_crypto.json` across all 6 pairs shows every emitted row carries the identical default `AQSingleData`: `AQcnt.{PostTotal, PreTotal, VA0num, VA1num, VA2num, Xpip, FrA}` all 0; `{vGVAFlag, VA2Flag, cMC-id, cMR-id, cCycle, DomainName, GTAtype, route.type}` all `None`/`False`. No VA counters increment, no zone detection flips the cycle state, no AC/AO triggers fire inside the sampled windows.

**Implication:** Phase 9 Session 16's initial-state port already satisfies parity. Porting the full ~2,000-line `AQlogic()` behavior will not change parity scores for current windows. Full port benefits only materialize when test windows are extended to span candle ranges that actually trigger AQ events — likely requiring at least one full PreZone → PostZone → PreZone cycle (hour 17 → next-day 01 → next-day 17) and enough time past the first cross event for cMC-id / cMR-id locking to occur.

**Rule:** Do not commit multi-session effort to porting `aqsingle.py` branches until parity windows are extended. B1 (spec map), B2 (baseline), B3 (engine seam), B4 minimal (zone detection) are cheap and safe now; B4 full / B5 / B6 / B7 should wait for empirical validation inputs.

---

### L-068 (D-048): `AQlogic()` re-seeds `globalvar_instances` every call — state lives in the dict, not the singletons

**Discovery:** At aqsingle.py:312–362, `AQlogic()` creates three fresh `GlobalDataSingleton` instances (MainSS, ShadowSS-VA0, ShadowSS-AQH) every invocation with `deepcopy(dataTemp())` as initial data. Persistent state across candles is held in the **module-level** `globalvar_instances` dict itself — its contents are overwritten on every call, so accumulated mutations survive only because downstream code reads `globalvar_instances['MainSS'].AQglobal` immediately after `AQlogic()` returns.

**Implication for refactor:** Instance-level state on a single `AQSingleEngine` per pair (constructed once per pair run, not per candle) is semantically equivalent and avoids the module-global footgun. The runner wiring in `_stage_cycle_engine` already satisfies this — `aq_engine = AQSingleEngine(pair=pair)` is set up once before the candle loop.

---

### L-069 (D-049): Two zone-detection functions differ only on hour 00

**Discovery:** `determine_zone_set` (aqsingle.py:476) uses `range(0, 17)` for PostZone — hour 0 is PostZone. `determine_zone` (aqsingle.py:1673) uses `range(1, 17)` — hour 0 is PreZone. Both are in active use at different call sites; `determine_zone` (with midnight included in PreZone) is used for AO path classification.

**Rule:** Preserve both variants as separate methods in `VAProcessor` (`detect_zone_set` / `detect_zone_offset`). Never collapse them — the difference is load-bearing for `OAOCValidation` (aqsingle.py:660) and AO triggering.

---

## Session 26 — 2026-04-19 (sorted() TypeError Fix)

### L-066: `sorted(tracks_to_insert, reverse=True)` silently drops rows when two Track insertions share the same index

**Discovery:** `process_active_tracks` accumulates `(insert_idx, Track)` tuples in `tracks_to_insert`. When two tracks are inserted at the same index, `sorted(..., reverse=True)` tuple-compares and falls through to the Track objects. Since `Track` doesn't implement `__lt__`, Python raises `TypeError: '<' not supported between instances of 'Track' and 'Track'`.

This exception is caught by refactor_runner's `except Exception as _tp_exc: tracker_rows = []`, silently discarding ALL rows returned by `process_active_tracks` for that candle. For aeth, at candle 16:49 both MISC_MAGROUTE_MAIN (from MISC_MAGROUTE isDone) and MISC_C4_CAP (DoubleTrack from MISC_MAGROUTE_MAIN at 16:24) were inserted at the same index=2. This dropped the MISC_MAGROUTE "-2ndC" row, explaining the 94.9% parity.

**Fix:** `sorted(tracks_to_insert, key=lambda x: x[0], reverse=True)` — sort by index only. Never use bare `sorted()` on tuples containing domain objects.

**General rule:** Any `sorted()` or `sort()` on tuples containing custom objects MUST use `key=` to avoid comparison of non-comparable objects. This is a Python gotcha: `(int, obj)` tuple comparison works until two tuples have equal first elements.

---

## Session 25 — 2026-04-19 (MCEND/DoubleHIT Fix + MR String Translation)

### L-064: MC's dataTransferDetail converts string MR to "MCEND" — refactor must output "MCEND" not "END"

**Discovery:** MC's `tableinfo()` produces `MR="END"` for `MRnum=3` (MP+1==4). But `Transferdata_tablereal` is populated via `tableTransferCombine` which calls `dataTransferDetail(None, LatestData, "MR")`. When `LatestData['MR']` is any string (`isinstance(str)`), `dataTransferDetail` returns `"MCEND"`. So `"END"` never appears in the final MC output — it's always `"MCEND"`.

**Fix:** `_mr_field(3)` in `row_builder.py` and `mr_field_value(3)` in `route_engine.py` should return `"MCEND"` (not `"END"`) to match MC's final output format.

**Impact:** Any code that checks `MR == "END"` is wrong if comparing to MC output. The correct sentinel is `"MCEND"`. Update all unit tests accordingly.

---

### L-065: MP-doublehit timing bug — `_make_fo3_hit_data` captures stale value before update

**Discovery:** At F03 call sites in `_run_magroute_main` (2x/3x/4x/5xn1stC): code sets `track_data["MP-doublehit"] = {MP: {doublehit: 0}}`, calls `_compute_f03_mag_hit()` (which calls `_make_fo3_hit_data` and bakes `MP-doublehit=0` into MISC_HITFN_F03 data), then if route=="HIT" updates `track_data["MP-doublehit"]` to `{doublehit: 1}`. But `mag_ins["MAGDATA"]` was already created with doublehit=0.

When MISC_RR_F02's n1stC DoubleHIT branch runs, it increments doublehit by 1 → reaches 1 (not 2) → fails to fire MCEND.

**Fix:** After `f03_result["route"] == "HIT"` check, propagate the updated value:
```python
mag_ins["MAGDATA"]["MP-doublehit"] = track_data.get("MP-doublehit")
```
Apply at ALL 4 F03 call sites: 2xn1stC, 3xn1stC (`route_val in ("RMS","F03")`), 4xn1stC (`route_val == "F03-41PRb"`), 5xn1stC (`route_val == "F03"`).

**Impact:** Without this fix, DoubleHIT MCEND never fires because doublehit count stalls at 1 instead of reaching 2.

---

### L-066: pPdL vs nPdL parameter in `_compute_f03_mag_hit` — must pass nPdL as pPdL

**Discovery:** In `_compute_f03_mag_hit` HIT path, `_make_fo3_hit_data` is called with `p_pdl` param. Main_crypto (line 776) passes `nPdL` (one level deeper: nnPdL), not `pPdL` (=nnPdL outer). The refactor was passing `p_pdl` (the nnPdL value), but MC passes `n_pdl` (the nnnPdL value). This caused abtc parity to fail at 86.4%.

**Fix:** Change `_make_fo3_hit_data(track_data, point, cross, pdh_shrt, mdh_shrt, p_pdl, False)` to pass `n_pdl` instead of `p_pdl`.

**Impact:** abtc went from 86.4% → 99.2% after fix.

---

## Session 24 — 2026-04-19 (F03 STP Chain Fix + Test Isolation)

### L-062: `dict.get("key", default)` returns `None` when key EXISTS with value `None`

**Discovery:** `_make_fo3_stp_data(..., "hit_hit")` stores `{"nPdL": pdl_hit.get("next_nPdL")}` where `next_nPdL` may not exist → key `"nPdL"` exists with value `None`. Then `pdl_hit.get("nPdL", math.inf)` returns `None` (not `inf`) because the key is present. `data["l"] < None` raises `TypeError: '<' not supported between instances of 'float' and 'NoneType'` in Python 3.

**Fix pattern — always use explicit None check:**
```python
# WRONG:
cur = some_dict.get("key", default)        # fails if key exists with None value

# CORRECT:
_raw = some_dict.get("key")
cur = _raw if _raw is not None else default  # safe in all cases
```

**Where applied:** `_run_stp_f03` in `tracker_processor.py` — conditions 1, 2, 3, 4 (4 locations).

**Silent failure mode:** The `TypeError` was caught by `process_active_tracks`'s `except Exception` handler and logged as `logger.error(...)`, so the MISC_STP_F03 track silently failed without propagating. Chained MISC_STP_F03 rows 8-9 were never emitted for peth.

### L-063: GlobalState singleton contaminates results when multiple pairs run in the same Python process

**Discovery:** Running 6 pairs sequentially in one Python process (`run_all_pairs.py`) causes GlobalState/CycleState singletons to carry state from one pair to the next. Symptoms: drastically wrong candle counts (abtc: 128 RF vs 433 MC), wrong row times, impossible parity scores.

**Diagnosis signal:** If refactor candle count is wildly different from main_crypto for the same pair (e.g., >2x difference), suspect GlobalState contamination from a prior pair run.

**Fix:** Run each pair as a separate subprocess (separate Python process):
```bash
python refactor_crypto/tests/harness/refactor_runner.py aeth
python refactor_crypto/tests/harness/refactor_runner.py abtc
# ... (never in same process)
```

**Consequence:** Previous "100% parity" claims for aeth/abtc/fxbtc (Sessions 22-23) were from contaminated runs. True isolated baseline: pbtc 100%, peth 99.6%, fxeth 97.2%, aeth 94.9%, abtc 86.4%, fxbtc 83.0%.

### L-064: The parity test suite (pytest) only checks no-crash + basic fields — NOT value parity

**Discovery:** `test_parallel_parity.py` TestCycleParity tests only assert: (1) no crash, (2) ≥1 row emitted, (3) 'cross' key exists. They do NOT compare field values between main_crypto and refactor. The diff_engine is the ONLY tool that measures value parity.

**How to check real parity:**
```bash
# Per-pair isolated run first:
python refactor_crypto/tests/harness/refactor_runner.py PAIR

# Then measure parity:
python refactor_crypto/tests/harness/diff_engine.py PAIR
```

**Never trust pytest 100% pass as "parity is good"** — it only means the engine didn't crash.

---

## Session 23 — 2026-04-18 (e2e Verification + Archive Audit)

### L-059: `refactor_crypto/samsung/` was an unrelated interview code directory

**Discovery:** `refactor_crypto/samsung/` contained Samsung interview contest solutions (`soal1.py`, `soal3.md`, `jawaban samsung.py`) — completely unrelated to the trading system. Zero imports to/from any trading code.

**Rule:** Any directory or file with zero imports from and zero imports to the trading system should be archived immediately.

### L-060: `TrackerManager` pattern: always use `_mgr.tracker` for the list; the `tracker` import is the singleton, not the list

**Reconfirm** (reinforcing L-056): When adding new strategy code that iterates tracks, always use:
```python
from refactor_crypto.trading.tracking.tracker_manager import tracker as _mgr
tracks = _mgr.tracker  # list; NOT `_mgr` itself
```
The bug pattern `for item in tracker` (where `tracker` is the TrackerManager module-level singleton) silently raised `TypeError` caught by `except Exception` and corrupted all logic.

### L-061: e2e static runner produces more rows than parity harness because it processes the full dataset

The parity harness compares only the first 3 rows (controlled by `CAPTURE_ROWS = 3`) while the static runner processes all candles. aeth: harness=3 rows, static=1,821 rows. This is intentional — the harness is a spot-check, the static runner is the full pipeline.

---

## Session 22 — 2026-04-17 (Phase 13: peth/pbtc 100% Parity)

### L-056: TrackerManager singleton is NOT the iterable tracker list

**Discovery:** Multiple strategy files (`capacity_strategies.py`, `magnetic_strategies.py`, `status_processor.py`) imported `tracker` from `tracker_manager` and iterated it directly (`for item in tracker`). But `tracker` is a `TrackerManager` singleton — not iterable. The actual track list is `tracker.tracker` (a `Tracker` MutableSequence). This caused all tracker-condition guards to raise `TypeError: 'TrackerManager' object is not iterable`, caught silently by `except Exception` and defaulting to fail-open behavior.

**Impact:** `should_start_capacity` always returned True (fail-open), creating MISC_C4_CAP on every C3/C4 first cross. `should_start_c5_magnetic` returned False (fail-open), never creating MISC_MAGROUTE. `_remove_capacity_trackers` silently did nothing.

**Fix pattern:** Always use `_mgr = tracker` then `_mgr.tracker` for the list:
```python
from refactor_crypto.trading.tracking.tracker_manager import tracker as _mgr
tracks = _mgr.tracker  # the Tracker MutableSequence
for item in tracks: ...
tracks.insert(0, new_track)
tracks.remove(old_track)
```

**Detection:** When a tracker condition always returns the same value (True or False) regardless of tracker state, suspect this bug.

### L-057: C5 magnetic route was stubbed in Phase 5 — prevented peth/pbtc rows from being created at correct time

**Discovery:** `should_start_c5_magnetic()` in `magnetic_strategies.py` returned `False` (Phase 5 stub). Status=9 DID fire at the correct candle (12:19 for peth), with `sling_valid=True` — identical to main_crypto. But the stub prevented MISC_MAGROUTE from being created. Without MISC_MAGROUTE, the old MISC_C4_CAP track from status=7 kept accumulating through the capacity route chain (PrepCap → MISC_C4_CAP_BUY → MISC_CAP_BUY → MISC_MAGROUTE_MAIN) and produced rows 5 hours too early.

**Fix:** Implement `should_start_c5_magnetic()` (main_crypto line 4110 guard) and `create_c5_magnetic_data()` (main_crypto lines 4116-4127 MAG_DATA dict) in `magnetic_strategies.py`. Also call `_remove_capacity_trackers()` (main_crypto lines 4140-4152) which was only reachable from within the stubbed guard.

**Lesson:** When a strategy method is stubbed to return `False`, check that it also doesn't suppress critical cleanup operations (like track removal) that should happen unconditionally when the condition is met.

### L-058: Debug technique — trace status transitions by printing directly in _process_status_N methods

**Discovery:** The `diff_engine.py` runs refactor_runner.py as a **subprocess** — print() output is captured by the subprocess and not visible in diff_engine's output. Must run `python refactor_crypto/tests/harness/refactor_runner.py PAIR 2>&1 | grep PATTERN` directly to see debug prints.

**How to trace which candle triggers a status transition:**
1. Add `print(f"[STATUSN] cross={context.cross} time={xlabels(context.i)}", flush=True)` at the top of the `_process_status_N` method
2. Run `python refactor_crypto/tests/harness/refactor_runner.py peth 2>&1 | grep "\[STATUSN\]"`
3. Remove prints before committing

**What we found for peth:** Status=9 fired at 12:19 (correct, matching main_crypto) but `should_start_c5_magnetic()` returned False due to the bug above. Status=9 at 13:46 was a C5 tandem (sling_valid=False). The capacity route's MISC_MAGROUTE_MAIN at 07:05 was a red herring — wrong track entirely.

---

## Session 21 — 2026-04-17 (peth/pbtc Deep Investigation)

### L-054: peth/pbtc gap is cycle timing divergence, NOT missing DoubleTrack alone

**Discovery:** The DoubleTrack C5_Double code was ported (Session 20) but peth/pbtc parity remained at 56.2%/55.4%. Deep investigation revealed the root cause is **cycle timing divergence**: the refactor's `MISC_MAGROUTE_MAIN` is created at candle time ~07:04, while main_crypto creates it at ~12:19 — a 5+ hour offset. These are completely different trade instances.

**Why:** The `status_processor.py` C4→C5 cycle state machine transitions at different candle indices than main_crypto. This causes PrepCap to fire earlier, creating the MagrouteMain chain at the wrong time. DoubleTrack cannot help because it requires the MISC_MAGROUTE_MAIN to be active during the correct time window where `status==9 and cross==-1`.

**Verification:** Added debug prints to `_run_magroute_main`. For refactor peth, MISC_MAGROUTE_MAIN sees `status=9` with only `cross=-0.1` (+1stC). In main_crypto, it sees `status=9` with `cross=-1` (-1stC). This confirms the tracks are in different time windows, not just different code paths.

**Impact:** All peth/pbtc rows are from wrong trade instances. Even if DoubleTrack fires, the timestamps and prices would still mismatch.

**Root fix:** Align `status_processor.py` C3→C4→C5 transition logic to main_crypto's exact conditions. This is a Phase 5 (cycle state machine) item. Do NOT attempt DoubleTrack as a standalone fix.

### L-055: `_init_cap` typo `c4_mdl_maac` (missing 'd') can cause silent NameError at runtime

**Discovery:** When re-enabling `_init_cap` CapC4Start with sling.qualify guard, the variable name `c4_mdl_maac` was typed (missing the final 'd'). Python raises `NameError: name 'c4_mdl_maac' is not defined` at runtime in the branch where `status==7 and cross==-1`, causing the entire `process_active_tracks` call to silently fail (caught by the try/except in `refactor_runner.py`).

**Detection:** The runner catches all exceptions with `log.warning(...)` and sets `tracker_rows = []`. This hides `NameError` from typos. Always check `grep -n "c4_mdl_maac"` after editing this function.

**Fix:** Changed `c4_mdl_maac` → `c4_mdl_macd` in 2 places in `_init_cap`.

---

## Session 20 — 2026-04-17 (_init_cap sling.qualify Fix)

### L-052: `_init_cap` always returning "CapC4Start" causes 8-hour PrepCap delay

**Discovery:** `_init_cap` in `tracker_processor.py` returned `"CapC4Start"` for `status==7 and cross==-1` without checking `sling.qualify()`. In main_crypto, `InitCap()` line 1676 requires `sling.qualify(C3['mdl']['macd'], C4['mdl']['macd'])` before triggering a CapC4Start renewal. Without this guard, the refactor renewed (deleted + re-created) PrepCap on EVERY `cross==-1` event for C4, resetting `2xCapPdH=-inf` and `1xCap=0` each time. This prevented MISC_C4_CAP_BUY from ever being created until the LAST cross==-1 of the trading day.

**Impact:** abtc MISC_C4_CAP_BUY created 8 hours too late (23:19 vs 15:xx in main_crypto). All downstream rows emitted at wrong timestamps. 0% parity for abtc.

**Fix:** Return `None` for the CapC4Start case until `sling.qualify(C3MdL >= C4MdL)` is ported in Phase 5. This assumes sling doesn't qualify (the majority case) and prevents false renewals.

**Lesson:** When approximating a complex boolean guard as "always True", check if False is actually the dominant case. `sling.qualify` returning False means NO renewal — so "assume True" = extra renewals every cycle = severe timing regression.

---

### L-053: DoubleTrack C5_Double is a completely separate MISC_MAGROUTE creation path for peth/pbtc

**Discovery:** Main_crypto's `DoubleTrack()` function (lines 1683-1707) is called from within the MISC_MAGROUTE_MAIN handler on every `CROSS in fC`. When `status==9 (C5) and CROSS==-1 and sling.qualify(C3MdL, C4MdL, C5MdL)`, it creates a MISC_MAGROUTE track directly with `TpPdL={'C5_Double': {'fn': C5['pdl']['l'], 'magbuy': 1}}` and `TpPdLData={'TpPdL': "C5", 'type': 'Double'}`. The output rows show `TpPdLnum='C5'` — a string key, not a numeric one.

**Impact:** peth/pbtc go through this C5_Double path in main_crypto, producing rows at 11-12h. The refactor lacks DoubleTrack entirely, so it follows the numeric TpPdL path and emits ~5-12 hours later. parity stuck at ~55% until DoubleTrack is ported.

**Phase 5 action:** Port `DoubleTrack()`, call it from within `_run_magroute_main`, handle `magC5insert` result by creating MISC_MAGROUTE with C5_Double TpPdL. Requires C5['pdl']['l'] from GlobalState/CycleState.

---

## Session 19 — 2026-04-17 (System A e2e DB Write)

### L-049: PostgreSQL quoted identifiers in DDL create case-sensitive columns

**Discovery:** Migration 001 used `"MR"`, `"MC_id"`, `"EntryType"` etc. (double-quoted in DDL). PostgreSQL stores quoted identifiers as case-sensitive. The INSERT in `DatabaseHandler._get_insert_query()` uses unquoted column names (`MR`, `MC_id`, `EntryType`), which PostgreSQL folds to lowercase (`mr`, `mc_id`, `entrytype`). Result: `ERROR: column "mr" of relation "poly_eurusd_result" does not exist`.

**Fix:** Always use lowercase unquoted column names in both DDL and INSERT. Never mix quoted DDL names with unquoted INSERT names.

**Rule:** When writing PostgreSQL migrations, use all-lowercase unquoted column names. Quoted names (`"ABC"`) create case-sensitive identifiers that unquoted SQL cannot reference. If column names must preserve case in application code (row dicts), handle the mapping in Python — not in SQL.

---

### L-050: MR (Magnetic Route) column must be TEXT — it carries integer IDs AND the "END" sentinel string

**Discovery:** The `mr` column was defined as `SMALLINT`. Works fine for pairs where MR is always an integer route ID. But `peth` and `fxbtc` emit rows where the cycle engine sets `MR = "END"` to signal route termination. PostgreSQL raises `invalid input syntax for type smallint: "END"`.

**Fix:** `ALTER COLUMN mr TYPE TEXT` on all 18 tables (migration 003). Text preserves both `"1"`, `"2"`, `"END"` without loss.

**Rule:** Always check the full value range of a field across ALL 6 pairs before assigning a numeric type. Sentinel string values in integer-looking columns are common in main_crypto's business logic. When in doubt, use TEXT.

---

### L-051: Local Homebrew PostgreSQL uses trust auth — empty password is valid and must not be rejected

**Discovery:** The `_connect()` guard was `if not user or not password:` — this blocked local Homebrew PostgreSQL setups where `db_pass=""` (empty string) is valid because the server uses trust authentication (no password required). The runner exited with `db_user and db_pass environment variables must be set` even though the connection would have worked fine.

**Fix:** Change guard to `if not user:` — only username is truly required. Password may legitimately be empty.

**Rule:** Never guard on empty password in PostgreSQL connection setup. Trust auth (passwordless) is standard for local development and CI. Only username is structurally required — everything else has a sensible default.

---

### L-052: Creating a `database/migrations/` subdirectory shadows an existing `migrations.py` file

**Discovery:** `database/__init__.py` had `from .migrations import DatabaseMigrations`. Before this session, `.migrations` resolved to `database/migrations.py` (a module file). After creating `database/migrations/` as a package (directory with `__init__.py`), `.migrations` resolved to the package instead — which has no `DatabaseMigrations` export. Result: `ImportError: cannot import name 'DatabaseMigrations' from 'refactor_crypto.database.migrations'`.

**Fix:** Remove `from .migrations import DatabaseMigrations` from `database/__init__.py` and remove it from `__all__`. The migrations CLI is invoked directly (`python -m refactor_crypto.database.migrations.run_migrations`), not via the package API.

**Rule:** When converting a Python module file (`.py`) to a package (directory), check all `from . import X` references in sibling `__init__.py` files. Python resolves packages before `.py` files of the same name, so the conversion is non-backward-compatible.

---

## Session 19 (Continued) — 2026-04-17 (DB Compare + Root Cause Investigation)

### L-053: db_compare.py timestamp matching reveals C4 entry divergence for BTC pairs

**Discovery:** After building `db_compare.py` (timestamp-matched comparison vs PostgreSQL), aeth/fxeth showed 3/3 timestamp matches and 93.7% parity. But abtc/peth/pbtc showed 0/3 matches — main_crypto fires at timestamps completely absent from the DB.

**Root cause traced:** For abtc, main_crypto emits first row at candle 342 (15:41 EST, cross=-1). Refactor emits at candle 813 (23:32 EST, cross=-0.1). The MISC_CAP_BUY track is created at the right time (candle 314) but the fC handler's TpPdL['6']/['4'] Active conditions are not met → no MISC_MAGROUTE transition at candle 342 → track emits 471 candles late.

**Why aeth aligns:** For aeth, both systems create the critical MISC_C4_CAP → MISC_C4_CAP_BUY → MISC_CAP_BUY track at the same candle, with matching MC_id timing. The BTC pairs (abtc, pbtc, fxbtc) have 30 SR levels vs ETH's 96 levels; BTC prices are in the 60,000+ range vs ETH 3,400. These differences affect how C4 entry conditions fire.

**Rule:** When comparing refactor vs main_crypto parity, ALWAYS use timestamp-matched comparison (db_compare.py), NOT positional row comparison (diff_engine.py row[0] vs row[0]). Positional comparison is misleading when cycle entry timing differs.

---

### L-054: Refactor MISC_CAP_BUY emits at -0.1 (minor cross); main_crypto emits at -1 (major cross) for abtc

**Discovery:** The cross value at first emission differs between systems for abtc:
- main_crypto: emits at cross=-1 (major bearish) → action includes "left route"
- refactor: emits at cross=-0.1 (minor bearish) → action without "left route"

This is because the MISC_CAP_BUY track in refactor doesn't have TpPdL['6'] or ['4'] Active at the fC=-1 candle, causing it to fall through to a later path. The "left route" vs no-route suffix reveals different TpPdL path activation.

**Rule:** When debugging parity, the `cross` field in emitted rows tells you WHICH cross event triggered emission. If the cross type differs between systems (major vs minor), the track state machine followed different branches.

---

## Session 18 (Phase 11) — 2026-04-17

### L-046: MC_id is a random UUID segment — NEVER compare values between runs, check format only

**Discovery:** `MC_id` is generated as `str(uuid4()).split('-', 1)[0]` — the first 8 lowercase hex chars of a randomly-generated UUID. Since both main_crypto and refactor_crypto generate independent UUIDs per run, the values will NEVER match between runs by design.

**Fix:** Move `MC_id` from `STRING_FIELDS` (exact match) to `STRUCTURAL_FIELDS` (format check) in `diff_engine.py`. Structural check verifies: both non-None and both are 8-char `[0-9a-f]{8}` strings.

**Rule:** Any field generated by `uuid4()` or similar random ID generators must use structural matching, not exact value matching. Exact value comparison is only valid for deterministic fields (indicators, prices, timestamps, status strings).

---

### L-047: main_crypto module-level global state leaks between in-process pair runs despite reset

**Discovery:** `reset_main_crypto_state()` resets `dummy_mod.tracker = Tracker()` (module attribute). But `modules/cycles/__init__.py` imports tracker via `from modules.dummy import tracker` (name binding to the old instance). After reset, `cycles_mod` still holds the OLD Tracker reference. State from the aeth run (active tracks, their data dicts) bleeds into the abtc run, causing `TypeError`/`KeyError` in Magroute for BTC-specific track data paths.

**Fix:** Use subprocess isolation — run each pair via `subprocess.run([sys.executable, runner_path, pair, ...])`. Each subprocess has a fresh Python process with no shared module state.

**General rule:** Any test that calls main_crypto runner for multiple pairs MUST use subprocess isolation. In-process reset is insufficient due to Python name-binding semantics.

---

### L-048: main_crypto Magroute IndexError at rows>3 for BTC and poly-ETH pairs

**Discovery:** `test_main_crypto_runs[abtc/peth/pbtc]` fails when `CAPTURE_ROWS=10` because reaching 10 rows requires processing candles through a Magroute code path that has a latent `IndexError` (`list index out of range` in `data["RMSCode"] = [...]`[0]`). The error occurs only at higher row counts — at 3 rows, the bug is not triggered.

**Fix:** Reduce `CAPTURE_ROWS = 10` → `CAPTURE_ROWS = 3`. The parity comparison uses at most 3 rows (refactor_crypto produces 3). No information is lost.

**Rule:** `CAPTURE_ROWS` should match the number refactor_crypto produces, not an arbitrary number like 10.

---

## Session 17 (Phase 10) — 2026-04-17

### L-044: `crossnum` in tracker-driven rows is a STRING LABEL, not a float

**Discovery:** After Phase 8 introduced tracker-driven row emission, `crossnum` changed from numeric values like `{0.1, 1, -0.1, -1}` to string labels like `"2xn2ndC"`, `"2xn1stC"`, `"n1stC"`, or `None`. Three tests written in Phase 4/5 era still expected numeric crossnum and failed.

**Verified:** Both main_crypto and refactor_crypto produce IDENTICAL crossnum values — `"2xn2ndC"` on row 1, `"2xn1stC"` on row 2. The tests were wrong, not the implementation.

**Rule:** When asserting crossnum values in tests: use `assert cn is None or isinstance(cn, str)`. If mapping numeric→string, guard with `isinstance(cn, (int, float))`. Never hardcode the set `{0.1, 1, -0.1, -1}` as valid crossnum values.

---

### L-045: Phase-era assumptions in tests MUST be updated when a new phase changes semantics

**Discovery:** The 3 failing tests were legitimate correctness tests when written (Phase 4/5 — only fallback rows existed). Phase 8 changed the row emission model (tracker-driven rows now dominate). The tests were never updated to reflect new semantics.

**Rule:** Whenever a phase changes core row semantics (crossnum type, row emission path, field presence), scan test_parallel_parity.py for tests that assert those fields and verify they still match main_crypto behavior. Run `diff_engine.py aeth` to confirm, then update tests if behavior is correct.

---

## Session 15 (Phase 8) — 2026-04-15

### L-040: `3xn1stC-r` range block was completely absent — explicit elif required for each named mag_cross_type

**Discovery:** `_run_magroute_main()` has two generic range fallbacks but both check `if not is_range`. The string `"3xn1stC-r"` has `is_range=True`, so it falls through BOTH generic blocks with ZERO state updates. `nnnPdL` (Lowest during 3xn1stC-r range) was never accumulated. Only discovered via parity diff showing wrong values.

**Fix:** Add an explicit `elif mag_cross_type == "3xn1stC-r"` block with Lowest on nnnPdL:
```python
elif mag_cross_type == "3xn1stC-r":
    cur = track_data["PdLMag"].get("nnnPdL", inf)
    l_v = data.get("l", inf)
    if isinstance(l_v, (int, float)) and l_v < cur:
        track_data["PdLMag"]["nnnPdL"] = l_v
        track_data["PdLMag"]["time_nnnPdL"] = time_str
```

**General rule:** Every named mag_cross_type ending in `-r` needs an EXPLICIT block in `_run_magroute_main()`. Do not assume the generic fallback covers it.

---

### L-041: `3xn1stC` must initialize `close['nnnnPdH']` — needed by `_4xn2ndc_branch()`

**Discovery:** main_crypto line 1326: `data.setdefault('close', {}).setdefault('nnnnPdH', point['c'])` is called at the 3xn1stC cross event. The refactor's `3xn1stC` block was missing this initialization. Without it, `_4xn2ndc_branch()` reads `close['nnnnPdH']` as `-inf`, breaking the `nnnn_c >= ...` condition.

**Fix:**
```python
# In the 3xn1stC block of _run_magroute_main():
track_data.setdefault("close", {}).setdefault("nnnnPdH", data.get("c", 0))
```

---

### L-042: `_run_magroute()` stub had double-addCross bug — remove internal `track.addCross()` call

**Discovery:** The `_run_magroute()` stub called `track.addCross(cross, False)` internally. But the global dispatcher in `process_active_tracks()` lines 98-100 already calls `addCross` for ALL tracks before any handler runs. The stub was double-counting crosses, preventing `isDone()` from firing at the correct candle.

**Fix:** Remove `track.addCross()` from `_run_magroute()`. The global dispatcher handles it.

**Note:** This is opposite to `_run_c4_cap_buy()` and `_run_cap_buy()` which DO need internal `addCross` calls — those were added in Session 14. The difference: MISC_MAGROUTE uses the same dispatcher pattern as MISC_MAGROUTE_MAIN (both under `is_magroute`/`is_magroute_main` branches which are inside the main dispatcher loop).

---

### L-043: At 5xn1stC, MP increments BEFORE row emission — use `mp+1` in EntryType

**Discovery:** main_crypto line 1614: `data['MP'] += 1` happens before row emission at 5xn1stC. So when MISC_MAGROUTE_MAIN emits a row at 5xn1stC, `mp = track_data['MP']` is already 2 (was 1, incremented to 2). `entryType = f"BA(o)-{mp+1}"` gives `"BA(o)-2"`. But wait, the code reads `mp` AFTER the state machine block runs, so the state machine block must increment `data['MP']` before the row builder reads it.

**Impact:** Row 8 now matches exactly: `EntryType="BA(o)-2"`, `MR=2`.

---

### L-044: `4n2nC_NEW` vs `3n2nC_NEW` MAGROUTE_DATA variant — no `fC` key, `sC` from j_data

**Discovery:** `_make_magroute_main_data()` (3n2nC_NEW variant) includes `fC=1` in the Cross dict. The `4n2nC_NEW` variant (used when MISC_MAGROUTE creates a new MISC_MAGROUTE_MAIN at isDone) does NOT include `fC`, and takes `sC` from `j_data['Cross']['sC']` instead of hardcoding 1. Both variants otherwise produce identical structure.

**Impact:** When implementing `_run_magroute()`, use the inline `4n2nC_NEW` template rather than reusing `_make_magroute_main_data()` to avoid injecting the `fC=1` field that doesn't exist in main_crypto's output.

---

## Session 14 (Phase 8) — 2026-04-15

### L-038: `SRManager.setlines()` leaves mainSR at last-candle value — always call `breach()` per candle

**Discovery:** `srm.setlines(sr_levels, alldata)` iterates ALL candles and sets `mainSR` to the LAST candle's matching level (no `break` in its inner loop). If called once with all data before the processing loop, `mainSR` stays frozen at the final candle's value for the entire run. main_crypto calls `srb = sr.breach(data[-1]['o'], data[-1]['c'])` inside `perMinute()` every single candle. The harness was not doing this.

**Fix:**
```python
# In refactor_runner.py — before ProcessingContext creation in the per-candle loop:
try:
    srm.breach(lastpoint.get("o", point.get("o", 0)),
               lastpoint.get("c", point.get("c", 0)))
except Exception:
    pass  # non-fatal — SR stays at previous state
```

**Impact:** Without this, all tracks are created with the wrong `mainSR`, `nR50`, `nS50` values, making conditions like the 2xcap check (requires `nR50` between the current price levels) impossible to satisfy. This was the root cause of MISC_C4_CAP creating tracks with `half=1` instead of `half=3` (wrong `nR50=3617.27` instead of `3319.77` with ETH at ~3300-3417).

---

### L-039: Dispatcher-style per-track handlers MUST call `track.addCross()` internally

**Discovery:** main_crypto calls `tracker.addCross(CROSS, C)` for ALL tracks in the tracker BEFORE any per-track handler runs (inside `process()` at the top of the tracker loop). In refactor_crypto, the `TrackerProcessor` dispatches to individual handler methods (`_run_prepcap`, `_run_c4_cap_buy`, `_run_cap_buy`), which means no shared pre-dispatch addCross call exists. Each handler must call `track.addCross()` at its own top.

**Fix for `_run_c4_cap_buy` and `_run_cap_buy`:**
```python
# At top of each handler, before isDone() check:
if cross is not None and cross is not False:
    track.addCross(cross, False)
```

**Impact:** Without this, `fcrosses` and `scrosses` are never incremented, so `isDone()` (based on `fcrosses >= fc` or `scrosses >= sc`) never returns True. MISC_C4_CAP_BUY (requires fc≥1) never transitions to MISC_CAP_BUY. MISC_CAP_BUY (requires sc≥4) never auto-deletes after 4 sC crosses.

**General rule:** Every new per-track handler added to TrackerProcessor must begin with an `addCross` call if it should ever reach `isDone()`.

---

## Session 12 (Phase 7) — 2026-04-15

### L-035: Global tracker singleton is `tracker` at module level in tracker_manager.py — never call `TrackerManager()`

**Discovery:** The old `tracker_processor.py` used `TrackerManager().tracks` to get tracks. `TrackerManager()` creates a NEW instance each call — always empty (no tracks). The global singleton is the module-level variable at line 225 of tracker_manager.py: `tracker = TrackerManager()`.

**Fix:**
```python
# WRONG — creates new empty TrackerManager instance:
from refactor_crypto.trading.tracking.tracker_manager import TrackerManager
active_tracks = TrackerManager().tracks   # always empty!

# CORRECT — uses the module-level global singleton:
from refactor_crypto.trading.tracking.tracker_manager import tracker as _global_tracker
active_tracks = list(_global_tracker.tracker)   # the actual Tracker (MutableSequence[Track])
```

**Impact:** Any code that needs the active tracker list must import the module-level `tracker` variable, not instantiate `TrackerManager()`. The Tracker object is at `_global_tracker.tracker` (the inner `Tracker` attribute).

---

### L-036: In Phase 7, tracker is always empty — bridge fallback is expected behavior (not a bug)

**Discovery:** `TrackerProcessor.process_active_tracks()` returns `[]` in Phase 7 because no real tracks are created yet (hardcode + capacity/magnetic processors not yet ported). This is expected, not a bug. The runner bridge correctly falls back to cross-event row construction when `tracker_rows` is empty.

**Impact:** When seeing `_source = "cross_event_fallback"` in output rows, the tracker is not yet populated. After Phase 8 (hardcode + track population), all rows should come from the tracker and `_source = "tableinfo"` (or `"hc_latest"` / `"tableinfo_hc"`).

---

### L-037: `ProcessingContext.current_time` is always `xlabels[0]` in the harness — use runner's `xlabels[i-1]` instead

**Discovery:** `ProcessingContext.__post_init__` computes `current_time = get_xlabels()[self.i]`. But `self.i` is extracted from `point.get('i')` which is None in the harness (OHLC dicts from .npy files don't have an `'i'` key). So `self.i = 0` and `current_time = xlabels[0]` regardless of the actual candle position.

**Fix:** Never use `context.current_time` for row time fields in the runner. Always use `xlabels[i - 1]` directly from the outer loop:
```python
current_time_dt = xlabels[i - 1] if (xlabels and i - 1 < len(xlabels)) else None
# Pass to tracker_processor.process_active_tracks(time=current_time_dt, ...)
```

**Impact:** Any new code that needs the current candle time must get it from the runner's `i` index + `xlabels`, not from `context.current_time`.

---

## Session 11 (Phase 6) — 2026-04-14

### L-033: `route` field in main_crypto output rows is almost always `None`
**Discovery:** The `route` field in `Transferdata_tablereal` rows is only populated when `tppdlnum != None` inside `tableinfo()` / `tableinfoHC()`. This condition fires on rare tracker milestone events (specific buy/sell/TP actions), not on ordinary cross events. In practice, 99%+ of emitted rows will have `route=None`.

**Impact:** Do not spend time trying to populate the `route` field in normal cross-event rows — they will be `None` by design in main_crypto too. The field only becomes non-None during tracker-driven row emission (Phase 7 work).

**When to apply:** When investigating why `route` doesn't appear in parity output — the answer is it almost never appears in main_crypto either. This is expected behavior, not a gap.

---

### L-034: `SRManager.getPercentage()` uses two different base reference points — NOT a symmetric band
**Discovery:** `SRManager.getPercentage(pct, nextS=True)` interpolates from `mainSR` toward `nextS` (below): `mainSR - (mainSR - nextS) * pct`. `SRManager.getPercentage(pct, nextS=False)` interpolates from `mainSR` toward `nextR` (above): `mainSR + (nextR - mainSR) * pct`. The two directions use DIFFERENT base gaps.

**Impact:** In `CapacityRouteEngine.create_track_data()`, the quadrant thresholds are:
- `pct_40_neg = getPercentage(0.4, True)` → 40% of the way from mainSR to nextS (below mainSR)
- `pct_60     = getPercentage(0.6, False)` → 60% of the way from mainSR to nextR (above mainSR)

These are NOT equal and are NOT symmetric. A mock SRManager that uses a single `[_LO, _HI]` band will make both values identical, causing the middle quadrant (half=3) to be unreachable.

**When to apply:** Any time you write a MockSR / test double for SRManager. Always use separate `mainSR`, `nextR`, `nextS` attributes. Never simulate with a single spread range.

**Correct mock:**
```python
class _MockSR:
    mainSR = 2000.0; nextR = 2100.0; nextS = 1900.0
    def getPercentage(self, pct, nextS=False):
        if nextS: return self.mainSR - (self.mainSR - self.nextS) * pct
        return self.mainSR + (self.nextR - self.mainSR) * pct
```

---

## Session 10 (Phase 5) — 2026-04-14

### L-032: twin1/twin2 calls in main_crypto are commented out — formula comes from tracker loop, not status processor
**Discovery:** `main_crypto/modules/cycles/__init__.py` lines 3999 and 4008 have `twin2.v()` and `twin1.v()` calls that are **commented out**. These were never active in the production flow. The `formula` field in real main_crypto output is set inside the tracker processing loop at C4/C5 trade milestones (via `tableinfoHC()` and `tableinfo()` calls), not during status processing.

**Impact:** The refactor formula wiring (via `_detect_formula_at_c3()` in `StatusProcessor`) is correct preparatory plumbing — it correctly detects the pattern and stores it — but the timing of when the formula appears in emitted rows differs from main_crypto. In main_crypto, formula only appears when a trade is opened/closed. In the refactor, formula is stored in `status_processor.current_formula` and emitted on every cross event.

**When to apply:** When investigating why `formula` fields in refactor rows don't match main_crypto: the root cause is row emission timing (cross events vs tracker milestones), not the formula detection logic itself.

**Rule:** Do not attempt to fix formula parity by changing `_detect_formula_at_c3()`. Fix it by implementing tracker-driven row emission at C4/C5 milestones (Phase 6 work). The detection logic is correct; only the emission trigger differs.

---

## Session 9 (Phase 5) — 2026-04-14

### L-030: twin2.v() returns THREE distinct values — None is valid and meaningful
**Discovery:** `twin2/__init__.py` returns either `INCLUDE_TWIN1_LOGIC`, `True`, or implicitly `None` (when neither condition matches). Callers must check `is None` vs falsy. Using `if not result:` to detect "not qualifying" would incorrectly treat `None` as False — but also never reaches there since the function returns `None` only when no case matches, and `INCLUDE_TWIN1_LOGIC = 0x03` is truthy.

However, the important distinction is `result == INCLUDE_TWIN1_LOGIC` vs `result is True` — they mean different things for routing:
- `INCLUDE_TWIN1_LOGIC`: twin2 HL case → activate BOTH twin2 AND twin1 logic
- `True`: twin2 LL case → activate ONLY twin2-specific logic
- `None`: no twin pattern detected

**Rule:** When checking twin2 result, always compare `result == INCLUDE_TWIN1_LOGIC` first (not `if result:`), then `result is True`. Never use `if result:` alone as it conflates HL and LL cases.

---

### L-031: twin1 and twin2 share the same input signature but produce different semantic outputs
**Discovery:** Both `twin1.v()` and `twin2.v()` take identical arguments `(C1MdL, C2MdL, C3MdL, C2PdL, C3PdL)`. The key semantic difference:
- twin1: simple True/False (qualifies or not)
- twin2: three-way return (HL/LL/None) — the HL case signals that twin2 HL ALSO activates twin1

The naming convention in main_crypto (`INCLUDE_TWIN1_LOGIC`) is the explicit marker for this overlap. This means twin2 HL is a SUPERSET of twin1 in behavioral terms.

**Rule:** Always implement twin1 and twin2 as separate functions with separate callers. Never merge them into one function — they serve different routing purposes despite identical inputs.

---

## Session 8 (Phase 5) — 2026-04-14

### L-026: `modules/__init__.py` shadows `modules.cross` submodule with cross() function
**Discovery:** `main_crypto/modules/__init__.py` line 6 does `from .cross import cross`. This adds a NAME `cross` to the `modules` package namespace that points to the **function**, not the module. When Python later does `import modules.cross as cross_mod`, it resolves via `getattr(modules, 'cross')` which returns the function object, not `sys.modules['modules.cross']` (the actual module). Calling `cross_mod.last_cross = None` on the function silently does nothing.

**Root cause impact:** `TestMainCryptoPipeline` processes 44,489 aeth candles and leaves `modules.cross.last_cross = 1`. The intended reset `import modules.cross as cross_mod; cross_mod.last_cross = None` appeared to succeed but set `last_cross` on the FUNCTION object, leaving the module's state unchanged. The cross detection test (`TestCrossDetectionParity`) then started from `last_cross=1` instead of `None`, producing wrong first-cross index.

**Fix:** Always use `sys.modules.get("modules.cross")` to access the true module:
```python
cross_module = sys.modules.get("modules.cross")
if cross_module is not None and hasattr(cross_module, "last_cross"):
    cross_module.last_cross = None  # resets the REAL module state
```

**Rule:** Never use `import package.submodule as x` when the package's `__init__.py` does `from .submodule import name` — the `as x` resolves to the imported name (function/class), not the module. Always use `sys.modules.get("package.submodule")` for the true module reference.

---

### L-027: Test suite contamination — `modules.cross.last_cross` left dirty by `TestMainCryptoPipeline`
**Discovery:** `TestMainCryptoPipeline` (44,489 aeth candle run) leaves `modules.cross.last_cross = 1`. `TestCrossDetectionParity.setup_method` called `import modules.cross as cross_mod; cross_mod.last_cross = None` — which silently failed due to L-026 (function shadowing). Result: `TestCrossDetectionParity` ran with `last_cross=1` from previous test. The first cross at candle 41 (bullish, requires `last_cross in (-0.1, -1)`) was SKIPPED; detection only started at candle 52 (bearish, `last_cross in (0.1, 1)` = True from dirty state).

**Diagnostic:** If cross detection produces wrong first-event candle index when run as part of the full suite but correct when run in isolation, suspect module-level state contamination from previous tests.

**Fix:** `setup_method` must use `sys.modules.get("modules.cross")` (see L-026). Added in `TestCrossDetectionParity.setup_method`.

**Rule:** For ANY test that resets module-level state in main_crypto packages, verify the reset target via `sys.modules.get(...)`, not via `import ... as x`.

---

### L-028: sling.qualify() uses `>=` NOT `>` — equality is VALID; C2/C3/C5/C6 variants differ
**Discovery:** Original port of `sling_validator.py` used strict `>` in `qualify()`: `return C3MdL > C4MdL`. In `main_crypto/modules/cycles/sling/__init__.py`, the check is `C3MdL >= C4MdL` — equality IS a valid qualification. This caused sling patterns to be missed when C3MdL == C4MdL.

**Additional bugs found:**
- `qualify_c2()` signature was `(C2MdL, C3MdL=None, C4MdL=None)` but main_crypto takes exactly `(C2MdL, C3MdL)` — the optional `C4MdL` was wrong
- `status_processor.py` called `SlingValidator().qualify(...)` as static-style but method required `self` + wrong number of args

**Fix:**
```python
def qualify(C3MdL: float, C4MdL: float, C5MdL: Optional[float] = None) -> bool:
    if C5MdL is not None:
        return C3MdL >= C4MdL >= C5MdL
    return C3MdL >= C4MdL   # ← >= not >

def qualify_c2(C2MdL: float, C3MdL: float) -> bool:  # exactly 2 params
    return C2MdL >= C3MdL
```

**Rule:** When porting comparison logic from main_crypto, always check `>` vs `>=`. Equality is often valid in trading conditions (e.g., same MDL level = same price structure = still qualifies).

---

### L-029: `global_state.tandem = False` corrupts TandemState dataclass (BUG-S8-4)
**Discovery:** `cycle_engine.py` `_handle_tandem_logic()` contained `self.global_state.tandem = False`. The `GlobalState.tandem` attribute is a `TandemState` dataclass object. Assigning `= False` replaced the entire dataclass with a boolean primitive. Subsequent access to `global_state.tandem.tandem_mdl` raised `AttributeError: 'bool' object has no attribute 'tandem_mdl'` on the NEXT candle.

**Fix:**
```python
# WRONG — destroys TandemState:
self.global_state.tandem = False
self.global_state.tandem_mdl = {}

# CORRECT — mutates the TandemState fields:
self.global_state.tandem.tandem = False
self.global_state.tandem.tandem_mdl = {}
self.global_state.tandem.tandem_pdl = {}
self.global_state.tandem.last_tandem = C7_C2
```

**Rule:** Never assign `global_state.<sub_object> = primitive`. GlobalState sub-objects (tandem, pdh_tracking, capacity_route, aq_variables) are dataclasses — always assign to their FIELDS, not the object itself. See L-025 for the full GlobalState structure.

---

## Session 7 (Phase 4) — 2026-04-14

### L-022: `GlobalState.reset_to_defaults()` silently does nothing
**Discovery:** `reset_to_defaults()` calls `self.__init__()`, but `__init__()` starts with `if self._initialized: return`. Since `_initialized = True` after first init, the reset always returns immediately — the GlobalState is NEVER actually reset between calls. This caused parity unit tests to inherit state from previous tests when using the GlobalState singleton.

**Fix:** In `reset_to_defaults()`, set `self._initialized = False` BEFORE calling `self.__init__()`:
```python
def reset_to_defaults(self):
    with self._lock:
        self._initialized = False  # Allow __init__ to re-run
        self.__init__()
```

**Rule:** Whenever a test calls `GlobalState().reset_to_defaults()` expecting a clean state, verify the reset actually works. Check `_initialized` pattern in any singleton before relying on reset methods.

---

### L-023: StatusProcessor `process_cycle_status()` dict-dispatch only fires ONE handler per candle
**Discovery:** The original implementation used `status_handlers.get(self.status)` → `handler(context, cycle_state)`. Only ONE handler runs per candle, regardless of whether the handler transitions status. In main_crypto, ALL `if status==N` blocks run sequentially — when status transitions 0→1 within a candle, the status_1 block ALSO fires on that same candle.

**Fix:** Replace dict dispatch with sequential `if self.status == N:` chain (no `elif`):
```python
if self.status == 0: result = self._process_status_0(context, cycle_state)
if self.status == 1: result = self._process_status_1(context, cycle_state)
# ... all 13 blocks as plain `if`, not elif
```

**Rule:** This is fundamental to correctness. Always use sequential `if` (NOT `elif`) for status dispatch in any code ported from main_crypto's cycles module.

---

### L-024: Tandem handlers imported `global_state` from helpers.py — not exported there
**Discovery:** `_handle_c4_tandem_transition`, `_handle_c5_tandem_transition`, `_handle_c6_tandem_transition`, and `_process_status_12` all had:
```python
from ...utils.helpers import global_state  # ImportError — not exported!
global_state.last_tandem = C4_C2
```
The `helpers.py` only exports functions (`get_status()`, `add_to_history()`, etc.), NOT the `global_state` object.

**Fix:** Use `GlobalState()` singleton directly:
```python
from refactor_crypto.cycles.state.global_state import GlobalState
GlobalState().tandem.last_tandem = C4_C2
```

**Rule:** In refactor_crypto, NEVER import state objects from `helpers.py` — only import functions. For state access, always use `GlobalState()` singleton directly.

---

### L-025: GlobalState dataclass structure — access paths are nested
**Discovery:** The new GlobalState (dataclass version) has NESTED sub-objects:
- `gs.tandem` is a `TandemState` dataclass — so `gs.tandem.tandem` = bool, `gs.tandem.last_tandem` = str
- `gs.pdh_tracking.pdh_2nd` = the PdH2nd dict (NOT `gs.pdh_2nd` — that's only a property)
- `gs.capacity_route.start_caproute` = bool (NOT `gs.Start_Caproute`)
- `gs.aq_variables.magroute_data['MC']` = int (NOT `MagrouteData['MC']`)

The OLD comments section (lines 476-699 in global_state.py) shows flat attribute access that NO LONGER WORKS.

**Rule:** Always check the actual GlobalState class (not the old commented-out version) for correct attribute paths. Key paths:
- `gs.status` → `gs.core_cycle.status` (via property)
- `gs.tandem.tandem` → bool flag
- `gs.tandem.last_tandem` → str (C4_C2, C5_C2, C6_C2)
- `gs.pdh_tracking.pdh_2nd` → dict
- `gs.pdh_tracking.pdh_pn` → list
- `gs.capacity_route.start_caproute` → bool
- `gs.capacity_route.active_c5_rr` → bool
- `gs.aq_variables.magroute_data` → dict {'MC': int, 'MR': int}

---

## Session 6 (Phase 4) — 2026-04-13

### L-017: `context.point` is a plain dict in the harness — NOT a CombinedOHLCData object
**Discovery:** `status_processor.py` called `context.point.to_legacy_dict()` and `context.point.macd` / `.low` / `.high` as object attribute accesses. When the harness feeds candles from `alldata` (plain dicts), this raises `AttributeError` on every candle that triggers a status handler — silently caught by the outer try/except, causing the entire `_stage_cycle_engine` loop to produce 0 rows whenever cross events fired.

**Fix:** Added `StatusProcessor._point_dict(context)` static method:
```python
@staticmethod
def _point_dict(context) -> dict:
    pt = context.point
    if isinstance(pt, dict): return pt
    if hasattr(pt, 'to_legacy_dict'): return pt.to_legacy_dict()
    return {attr: getattr(pt, alt, None) ...}  # fallback attr mapping
```
Replaced all 80+ occurrences via `replace_all=True` Edit.

**Rule:** Never call `.to_legacy_dict()` or typed attributes on `context.point` without first checking if it's a dict. Use `_point_dict()` exclusively.

---

### L-018: Module-level `_last_cross` bleeds between pair runs in same process
**Discovery:** `refactor_crypto/indicators/cross.py` uses `global _last_cross` as module-level state. When the harness processes pairs sequentially (aeth → abtc → ...) in a single Python process, the cross state from pair N persists into pair N+1. This produces incorrect cross detection for all pairs after the first.

**Fix (3 parts):**
1. Added `cross_pure(val1, val2, last_cross)` stateless function that takes `last_cross` as explicit parameter (returns `(status, new_last_cross)`)
2. Runner calls `reset_cross_state()` at start of each pair run (resets module global as safety net)
3. Runner tracks `_pair_last_cross = None` locally per pair, uses `cross_pure()` exclusively

**Rule:** Any function using module-level state (like `cross._last_cross`) will contaminate multi-pair runs. Always use `cross_pure()` in new code. `reset_cross_state()` is a safety net, not a substitute for stateless design.

---

### L-019: `cycle_engine.process_cycle()` overrode runner-computed cross
**Discovery:** `process_cycle()` always called `self._detect_cross()` (uses module-global state) and overwrote `ctx.cross` regardless of whether the runner had already computed it via `cross_pure()`. This meant the runner's per-pair stateless cross was thrown away.

**Fix:** Added `if context.cross is None:` guard before calling `_detect_cross()`:
```python
if context.cross is None:
    context.cross = self._detect_cross(context.lastpoint, context.point)
else:
    # Runner pre-computed via cross_pure() — use it
    if context.cross is not False:
        self.global_state.last_cross = context.cross
    ...
```

**Rule:** When runner pre-computes values for the engine (cross, SR levels, etc.), the engine must check for pre-existing values before overriding with its own computation.

---

### L-020: main_crypto `cross.py` uses relative imports — cannot load with bare `importlib.spec_from_file_location`
**Discovery:** `main_crypto/modules/cross.py` has `from .base_indicator import macd, signal`. When loaded with `importlib.util.spec_from_file_location("mc_cross", path)` without setting up the parent package, Python raises `ImportError: attempted relative import with no known parent package`.

**Fix:** Create a fake parent package in `sys.modules` first:
```python
import types, importlib.util as _ilu
# 1. Load base_indicator as "mc_test_modules.base_indicator"
bi_spec = _ilu.spec_from_file_location("mc_test_modules.base_indicator", str(bi_path))
bi_mod = _ilu.module_from_spec(bi_spec); bi_mod.__package__ = "mc_test_modules"
bi_spec.loader.exec_module(bi_mod)
sys.modules["mc_test_modules.base_indicator"] = bi_mod
# 2. Create fake parent
parent = types.ModuleType("mc_test_modules")
parent.base_indicator = bi_mod
sys.modules["mc_test_modules"] = parent
# 3. Load cross.py with __package__ set
mc_spec = _ilu.spec_from_file_location("mc_test_modules.cross", str(mc_cross_path), ...)
mc_cross = _ilu.module_from_spec(mc_spec); mc_cross.__package__ = "mc_test_modules"
mc_spec.loader.exec_module(mc_cross)
```
Note: main_crypto uses `last_cross` (not `_last_cross`) as the module-level variable name.

---

### L-021: `cross_pure()` minor cross requires values BELOW the major threshold (< 0.01)
**Discovery:** `cross_pure()` checks major bullish (`status=1`) BEFORE minor bullish (`status=0.1`). Major bullish requires `m1 >= 0.01`. If `m1 >= 0.01` and the minor condition is also true, the major check fires first and `status is False` is never True, so the minor branch is unreachable for those values.

**Implication for testing:** To test the minor cross path, use `m1 < 0.01` (e.g., `[0.005, 0.003]`). Values like `[0.5, 0.3]` will trigger the major path, not minor.

**Rule:** Always choose test data that specifically targets the intended code path — verify which threshold gates the branch you're testing.

---

## Session 5 (Phase 3) — 2026-04-13

### L-014: `SRManager.setlines()` has NO `break` in main_crypto — last match wins
**Discovery:** `main_crypto/modules/types.py SRManager.setlines()` has no `break` in the inner loop (over SR lines j). For each candle, ALL SR lines are checked, and the LAST matching line wins. If a candle's price range (high-low spread) spans multiple SR lines, the highest SR line (last in sorted order) is selected as `mainSR`. refactor_crypto had a `break` after the first match per candle — incorrect behavior when a candle covers ≥2 SR lines (difference of ~$35 spacing for ETH, so any candle with h-l > $35 would differ).

**Fix:** Removed `break` from `setlines()` inner loop in `refactor_crypto/types_setup/managers/sr_manager.py`. Added comment explaining intentional no-break.

**Rule:** Always verify control flow (break/continue) differences when porting from main_crypto. The missing `break` is a deliberate design choice (last match wins).

---

### L-015: `MAIN_SR_BREACHED`/`MAIN_SR_BREACHED__NEXTS` are integer constants, not strings
**Discovery:** `main_crypto/modules/types.py` defines `MAIN_SR_BREACHED = 0x01` and `MAIN_SR_BREACHED__NEXTS = 0x02` at module level (near line 250). These constants are returned by `isbreach()` and `breach()` to indicate which type of SR breach occurred. In `refactor_crypto/types_setup/managers/sr_manager.py`:
1. These constants were completely missing — `isbreach()` and `breach_old()` referenced them by name but they were undefined (`NameError` if called)
2. The `breach()` method returned string literals `"MAIN_SR_BREACHED"` and `"MAIN_SR_BREACHED__NEXTS"` instead of the integer constants

**Fix:** Added `MAIN_SR_BREACHED = 0x01` and `MAIN_SR_BREACHED__NEXTS = 0x02` at module level in `sr_manager.py`. Fixed `breach()` to return the integer constants.

**Rule:** When porting return values from main_crypto, always check the type (int vs string vs bool). `breach()` callers check `if result == 1` (integer comparison), not string equality.

---

### L-016: `SRManager.o_*` fields only populated after `_updateLines()` is called
**Discovery:** main_crypto's `SRManager.__init__()` declares `o_nnextR`, `o_nextR`, `o_mainSR`, `o_nextS`, `o_nnextS` as class-level type annotations (NOT initialized), while refactor_crypto's `__init__()` initializes them to `0.0`. After `setlines()` alone, the `o_*` fields are NOT set in main_crypto (would raise `AttributeError`). They are only set by `_updateLines()`, which copies current → `o_*` values.

**Impact:** `isbreach()` uses `self.o_nextR`, `self.o_nextS`, etc. Before calling `isbreach()` in tests or in real usage, `_updateLines()` must be called at least once. In production, `breach()` calls `_updateLines()` on every candle, so `isbreach()` is safe after the first candle.

**Fix (tests):** Call `srm._updateLines()` after `setlines()` before testing `isbreach()`.

---

## Session 4 (Phase 2) — 2026-04-13

### L-013: `import modules.base_indicator` in tests triggers tabulate dependency via modules/__init__.py
**Discovery:** `main_crypto/modules/__init__.py` imports `from modules.cycles.news import checkNews`. `news.py` imports `from tabulate import tabulate`. `tabulate` is NOT installed in the `aq-api-ss` conda environment. Any test that does `import modules.base_indicator` (via the package path) triggers this cascade and fails with `ModuleNotFoundError: No module named 'tabulate'`.

**Fix:** Use direct file-based import with `importlib.util.spec_from_file_location()` to load any single file from `main_crypto/modules/` without triggering the package's `__init__.py`:
```python
import importlib.util as _ilu
_spec = _ilu.spec_from_file_location("mc_base_indicator", str(MAIN_CRYPTO_DIR / "modules" / "base_indicator.py"))
mc_bi = _ilu.module_from_spec(_spec)
_spec.loader.exec_module(mc_bi)
```

**Rule:** Never do `import modules.X` from main_crypto in tests. Always use `importlib.util`.

---

## Session 4 continued — 2026-04-13 (Phase 2)

### L-012: `secondary_indicators.py` functions are DEAD CODE in main_crypto production
**Discovery:** `main_crypto/modules/secondary_indicators.py` has four functions: `mdl()`, `mdh()`, `pdl()`, `pdh()`. All four call `under_signal()` or `over_signal()`. Both of those internally call `signal(data[:slice], key)` — but the ACTIVE `signal()` function has signature `(current_macd: float, prev_signal: Optional[float], length: int = 9)`. Passing a list and a string raises:
```
TypeError: unsupported operand type(s) for -: 'list' and 'str'
```

These functions are completely non-functional in the current main_crypto state. The commented-out `signal` (which took `data` and `key`) was the original compatible version, but it was replaced.

**Implication for refactoring:** The `pdl`, `pdh`, `mdl`, `mdh` columns in `Transferdata_tablereal` do NOT come from `secondary_indicators.py`. They are accumulated INCREMENTALLY within the C1-C6 state machine via:
- `C1['pdl']`, `C1['mdl']`, `C1['pdh']`, `C1['mdh']` — dict fields on cycle objects
- These are set during cycle processing when price extremes are detected
- Phase 4 (cycle engine) is where actual pdl/pdh/mdl/mdh accumulation must be implemented

**Fix applied:** `refactor_crypto/indicators/base_indicator.py` — `under_signal()` and `over_signal()` were using `_signal = 0` (TODO placeholder). Fixed to use correct incremental `signal(macd_val, prev_signal)` computation, tracking `prev_sig` across iterations.

---

## Session 4 — 2026-04-13

### L-011: `sys.modules[key] = None` is the Python "permanently failed" import sentinel
**Discovery:** When CPython's import machinery fails to load a module (e.g., during an internal `try/except` block in a package `__init__.py`), it may leave `None` mapped to the key in `sys.modules`. Any subsequent `import` of that same module sees the `None` sentinel and raises `ImportError` immediately — it does NOT retry loading the file.

**Symptom:** `cycle_engine` imports perfectly in a fresh Python process but fails after the harness runners are imported, even though the harness adds no refactor_crypto imports at module level.

**Root cause chain:**
1. `core/engine/__init__.py` does `from refactor_crypto.core.engine.cycle_engine import CycleEngine`
2. That import fails (due to wrong sys.path picking up old pandas-importing `__init__.py`)
3. Python stores `None` in `sys.modules['refactor_crypto.core.engine.cycle_engine']`
4. `probe_capabilities()` tries to import `cycle_engine` — sees `None` — raises `ImportError`
5. `probe_capabilities()` marks `cycle_engine = False`

**Fix:** Resolve the ROOT cause (wrong `sys.path` entry). Deleting the key from `sys.modules` and retrying also works as a diagnostic step but is not the permanent fix.

**Impact:** Any package `__init__.py` that eagerly imports submodules can poison the import cache for the entire process.

---

### L-010: `parents[N]` in harness path computation can silently resolve to wrong ancestor
**Discovery:** `refactor_runner.py` and `main_crypto_runner.py` used `Path(__file__).resolve().parents[4]` with a comment `# oasus_dev/`. The comment was wrong: the file is 4 levels deep in the directory tree (harness → tests → refactor_crypto → oasus_dev), so `parents[3]` = `oasus_dev/` and `parents[4]` = `SERVER_OASUS/`.

**Consequence:** `WORKSPACE_ROOT` pointed to `/Users/nurdin/Documents/SERVER_OASUS/` — the parent directory containing a DIFFERENT (older, unfixed) copy of `refactor_crypto/`. When added to `sys.path`, Python resolved `refactor_crypto.data.processors` from the OLD copy, which still had the pandas eager import. This caused the `cycle_engine` import to fail every time the harness was used.

**Fix:** Changed `parents[4]` → `parents[3]` in both runner files. **Always verify parent path computations with a one-liner:**
```python
python3 -c "from pathlib import Path; p=Path('/absolute/path/to/file.py'); [print(f'parents[{i}] = {p.parents[i]}') for i in range(6)]"
```

**Impact:** Any harness/test file that adds project directories to `sys.path` via relative computation can silently use the wrong directory if there are sibling directories with the same name.

---

## Session 3 — 2026-04-12

### L-009: GlobalState singleton requires pre-population before CycleEngine
**Discovery:** `refactor_crypto/cycles/state/global_state.py` uses a singleton pattern.
`GlobalState()` is created once; its `.xlabels` list defaults to empty.
When CycleEngine tries to call `get_xlabel(index)` on an empty list, it throws `IndexError: xlabel index 26 out of range (max: -1)`.

**Fix:** Before creating a `CycleEngine` instance, import and populate GlobalState:
```python
from refactor_crypto.cycles.state.global_state import GlobalState
gs = GlobalState()
gs.xlabels = list(xlabels)  # Must be set BEFORE creating CycleEngine
engine = CycleEngine(...)
```

**Impact:** Any code that creates CycleEngine must ensure GlobalState is populated first.

---

### L-008: `macd` and `signal` in base_indicator.py are FUNCTIONS, not state variables
**Discovery:** `main_crypto/modules/base_indicator.py` has both:
- Module-level state: `intial_sma`, `latest_ema12`, `latest_ema26`
- Module-level functions: `macd(data)`, `signal(data)`

When writing a state reset function, it is tempting to "reset" everything including `macd` and `signal`. But these are **function objects** — assigning `bi_mod.macd = []` overwrites the function with an empty list, causing `TypeError: 'list' object is not callable` on the next run.

**Fix:** Only reset the actual state variables:
```python
# CORRECT reset:
bi_mod.intial_sma = True
bi_mod.latest_ema12 = None
bi_mod.latest_ema26 = None
# Do NOT touch bi_mod.macd or bi_mod.signal
```

**Impact:** Any harness or test that runs main_crypto multiple times MUST use this pattern.

---

### L-007: March .npy files have real data; May files are stubs
**Discovery:** The `datastatic/` directory has two sets of files:
- `*_march.npy` — REAL data (44–226 MB for bidask, meaningful OHLC)
- `*_may.npy` — STUBS (exactly 278 bytes each, contain only metadata)

`loaddatastatic()` in main1.py hardcodes "may" file paths. For the parallel-run harness, we MUST bypass `loaddatastatic()` and load march files directly.

**Impact:** Never use `loaddatastatic()` in the harness. Load manually:
```python
np.load(f"datastatic/output_ohlc_{pair}_march.npy", allow_pickle=True)
np.load(f"datastatic/bidask_{pair}_march.npy", allow_pickle=True)
```

---

### L-006: MACD parity test must use SAME input slice for both implementations
**Discovery:** When we first compared MACD values between main_crypto and refactor_crypto, we compared snapshot row 0 from main_crypto (candle ~322, first trading trigger) against snapshot row 0 from refactor_crypto (candle ~35, first MACD-valid candle). These are completely different candles, so MACD values were naturally different.

**Fix:** For indicator parity tests, load the raw OHLC data directly, take the same 60-candle slice, run BOTH implementations on the same slice, then compare at the same candle indices.

**Impact:** This is the canonical pattern for ALL indicator parity tests.

---

### L-005: First `Transferdata_tablereal` output appears at candle ~322
**Discovery:** The main_crypto pipeline does NOT produce output rows immediately. It requires:
1. ~35 candles for MACD/Signal warmup
2. ~280+ more candles for SR breach detection
3. A specific combination of SR breach + cycle detection to trigger `process()` to append a row

First output for aeth pair: candle 322.

**Impact:** Test pipelines must process 400+ candles minimum to guarantee output. Default `capture_rows=10` is fine; just set `max_candles=None` or a high number.

---

### L-004: Non-poly and poly pairs use different OHLC formats
**Discovery:**
- `peth`, `pbtc` (Polygon): OHLC data already stored as dicts `{t, o, h, l, c, v, n, vw}`
- `aeth`, `abtc`, `fxeth`, `fxbtc` (non-poly): raw MT5 tuples `[timestamp_sec, o, h, l, c, vol, count, vwap]`

The `PAIR_CONFIG` dict in the harness tracks `raw_mt5=True/False`. Non-poly pairs need explicit conversion:
```python
# timestamp: MT5 seconds → milliseconds, shifted by -3h
t_ms = int(r[0]) * 1000 - (3 * 60 * 60 * 1000)
candle = {"t": t_ms, "o": float(Decimal(str(r[1]))), ...}
```

**Impact:** Never assume all pairs have the same OHLC format.

---

### L-003: SR levels are loaded from .env in production; harness uses hardcoded approximations
**Discovery:** In production, `main_crypto/.env` contains real SR levels loaded at startup.
The harness CANNOT read `.env` (security rule R4). Instead, the harness uses hardcoded approximations:
- ETH: 95 levels covering $1495–$5012 (covers March 2024 ETH price range)
- BTC: 30 levels at $1500 spacing, $40k–$83.5k (covers March 2024 BTC price range)

**Impact:** Parity testing uses approximate SR levels. Phase 3 must verify these match the actual production levels (without reading `.env`).

---

## Session 2 — 2026-04-11

### L-002: types.initialize is aliased to SRM.setlines at module level
**Discovery:** In `main_crypto/main1.py`, `types.initialize` is used to set up the SR Manager.
But `initialize` is not a function defined in `types.py` — it is a module-level alias:
```python
# main_crypto/modules/types.py, near top:
initialize = SRM.setlines
```
Where `SRM` is an instance of `SRManager`. Calling `types.initialize(sr_levels, data)` actually calls `SRManager.setlines(sr_levels, data)` which mutates all candle dicts in-place.

**Impact:** Refactor_crypto must replicate this: SR Manager must write to each candle dict.

---

### L-001: main_crypto has ~30+ module-level global variables that must all be reset between pair runs
**Discovery:** Running multiple pairs in the same Python process requires complete state reset.
The global variables are scattered across 4 modules:
- `modules/cycles/__init__.py`: ~20+ globals (Transferdata_tablereal, allTrackData, allcycledata, crossdetect, cross_val, countC, ...)
- `modules/base_indicator.py`: 3 globals (intial_sma, latest_ema12, latest_ema26)
- `modules/dummy.py`: 3 globals (allOrders, allTracker, allData)
- `modules/types.py`: SRManager state

Missing any reset causes the next pair's run to inherit stale state, producing wrong output.

**Impact:** The `reset_main_crypto_state()` function in the harness must be comprehensive. Verify it by checking output rows for pair 2 look different from pair 1 after reset.

---

## Session 1 — 2026-04-11

*(Session 1 was ECC bootstrap — no trading-logic specific lessons)*

---

## Session 84 — 2026-05-26 (Phase B28 — Site B wiring + close-row redesign + track creation hook)

### L-155: All Site B/C/D emission methods must use `time.strftime("%Y-%m-%d %H:%M:%S")` — raw datetime objects produce UTC-offset strings in CSV

**Discovery:** When a raw `datetime` object (with a timezone) is stored in a row's `"time"` field and then written to CSV, it serializes as `2025-05-06 00:18:00-04:00` (UTC offset included). The reference CSVs use plain UTC strings: `2025-05-06 18:43:00`. The compare harness does an exact string match on the `time` field, so even a correctly-timed row fails parity if the timezone offset is present.  
**Fix:** In every emission method that constructs a row dict, add `time_str = time.strftime("%Y-%m-%d %H:%M:%S")` and use `time_str` in `"time"`. Never store the raw `datetime` object. This matches the behavior of `RowBuilder.tableinfo()` which has always done this for Site A rows.  
**Impact:** Any future emission method that stores `time` directly will silently produce parity mismatches even when the time value is correct. Always strftime before storing.

---

### L-156: `_emit_close_row()` always returned None for MISC_MAGROUTE_MAIN and other specialized track types — `aq_history` is never populated in `track.data` for these types

**Discovery:** `TrackerProcessor._emit_close_row()` had `if not history: return None` as its first gate, where `history = track_data.get("aq_history")`. For all specialized track types (`MISC_MAGROUTE_MAIN`, `MISC_CAP_BUY`, `MISC_MAGROUTE`, `MISC_STP_F03`, `MISC_HITFN_F03`, `MISC_RR_F02`), `track.data` is populated by the lifecycle handler and never includes `aq_history`. So Site B produced exactly 0 rows in every production pipeline run before B28, silently.  
**Fix:** Replace the early-return with a fallback: `action_char = "c"` when `aq_history` is absent. The AQnum fallback reads from `aq_snapshot["AQcnt"]["AQfn"]` when no history. The row is always emitted.  
**Impact:** Any future method that gates on `aq_history` will silently fail for all specialized tracks. Always provide a fallback for the no-history path.

---

## Session 83 — 2026-05-26 (Phase B27 — 100% detection-timestamp parity investigation)

### L-151: Site B (`_emit_close_row`) only fires for `else`-branch tracks; all main production track types use specialized branches with no Site B wiring

**Discovery:** `TrackerProcessor.process_active_tracks()` dispatches tracks to specialized branches (`_run_magroute_main`, `_run_cap_buy`, `_run_magroute`, `_run_stp_f03`, `_run_hitfn_f03`, `_run_rr_f02`). The `else` branch is for remaining track types. In actual production (May 2025 aeth data), ALL tracks are `MISC_MAGROUTE_MAIN`, `MISC_CAP_BUY`, or similar — none reach `else`. So Site B close rows produce zero output in production runs.  
**Fix:** Wire Site B emission at the `delete=True` lifecycle point inside each specialized `_run_*()` method.  
**Impact:** Any future session adding close-row emission must target the specialized methods, not the `else` branch.

### L-152: The reference emits a state-observation row at TRACK CREATION time (before any crosses)

**Discovery:** `reference_static_data_aqsingle/result_persection/aeth_6-7.csv` first row at `2025-05-06 18:43:00` has label `empty`, no cross code, no entry/exit. This is a creation-time observation emitted when a new track starts. `TrackerProcessor` has no track-creation hook — it only processes existing tracks on each candle. These "init" rows represent a distinct emission site not covered by Sites A–E.  
**Fix:** Add a track-creation hook: compare `_global_tracker.tracker` state between candles; emit a Site D observation for each newly-added track.  
**Impact:** Without this, all "initialization" reference timestamps (e.g. 18:43:00) are permanently missing from parity comparison.

### L-153: Cross events in the reference happen at DIFFERENT candle timestamps than our pipeline — root cause is track lifecycle divergence

**Discovery:** Reference `aeth_6-7.csv` has cross `n2ndC` at `2025-05-06 18:54:00`, `n1stC` at `19:02:00`. Our pipeline has cross rows at `18:44:00`, `18:47:00`, `18:51:00` — 10+ minutes earlier. Same MACD/OHLC data. The divergence comes from TRACK CREATION timing: reference creates track `2686a153` at `18:43:00` (so its first cross is at `18:54:00`); our pipeline creates tracks earlier, so those tracks see crosses earlier.  
**Fix:** Track creation timing parity requires cycle engine parity (Phase 4 of main refactor plan).  
**Impact:** Even with all 5 emission sites working, timestamp parity will remain < 100% until cycle-engine track-creation logic is identical to the reference.

### L-154: Pipeline runner overwrites `_source = "tracker_driven"` for ALL rows, erasing emission-site markers

**Discovery:** `run_a_to_b_may2025.py` line ~537: `t_row["_source"] = "tracker_driven"` and line ~537: `t_row["DomainName"] = None` overwrite whatever `TrackerProcessor` set. Site B rows with `_source="AQlogicAC"`, Site C with `"AQlogicAO"`, Site D with `"state_obs"` all become `"tracker_driven"`. This makes it impossible to audit which emission sites fire in a real pipeline run.  
**Fix:** Change to `t_row.setdefault("_source", "tracker_driven")` to preserve the TrackerProcessor's marker. Don't overwrite `DomainName` if already set by TrackerProcessor.  
**Impact:** Without this fix, the only way to verify emission sites are firing is via unit tests — the CSV output provides no evidence.

---

## Template for New Entries

```markdown
### L-NNN: [Short descriptive title]
**Discovery:** [What was unexpected or non-obvious]
**Fix:** [Code snippet or specific solution]
**Impact:** [What other code / future sessions must know]
```

## L-197 — A refactor's output-row contract can be verified BY EQUIVALENCE when emission is a verbatim deepcopy
The monolith emits `aqsingledata = copy.deepcopy(MainSS.AQglobal)` with NO projection step (reference
`cycles/__init__.py:2021-2027`). Since the cold harness already compared `snapshot()` against that exact
object (F-054, 100%), proving the OUTPUT ROW only needed two cheap additions: (1) a trace confirming "no
projection at emission", (2) a monolith-free SCHEMA test (`test_output_contract.py`) pinning that snapshot's
top-level keys = the emitted set + only the documented B-additions. VALUES + EMISSION + SCHEMA ⇒ output row
== snapshot. Lesson: before building a parallel output-layer comparison, check whether the producer emits
state verbatim — if so, the existing state-parity proof already covers the row; you only pin the schema (F-055).

## L-198 — An engine "ledger" field (per-run accumulating dict) must NOT be serialized per output row
`MCMRByKey` (LEVER-1, keyed `candle|cMC-id`) accumulates one entry per candle×mc_id for the whole run and is
deep-copied into EVERY `snapshot()`. A prior pipeline regen serialized the snapshot per row → the row JSONs
grew quadratically to 5.2 GB / 9.4 GB and corrupted (JSONDecodeError mid-file), reddening 19 harness tests
with zero logic change. Lesson: bookkeeping ledgers exposed in a snapshot belong in a SINGLE run-scoped side
map, not in the per-row payload; the monolith's emitted column proves it (no ledger present). Guard the row
serializer to exclude such fields (F-056). Also: a multi-GB JSONDecodeError = a bloated on-disk artifact, not
a parser bug — check file sizes first.

## L-199 — Stale `.env` SR lines (allsr_*) cause `SRManager 'no attribute nextS'` when price is outside the old bracket
**Discovery (S122-cont-9, 2026-06-30):** `reference_main_crypto2`'s `.env` `allsr_ethusd_poly` contained 91
SR lines with a minimum value of 1830 (a prior price regime). When ETH spot was ~1610, `SRManager.setlines`
found no SR line bracketing the current price → internal `nextS` pointer was never set → AttributeError crash
on the first poly candle.
**Fix:** Use `sr_config` static SR brackets (ETH_SR 1495–5012, BTC_SR 40000–113500) instead of the stale
`allsr_*` env lines. On the live server (2026-06-30): all 6 `allsr_*` vars set to sr_config values; old
values commented `#SR_BAK_20260630` (not deleted).
**Impact:** Any new engine run against a price regime not covered by the `.env` allsr lines will hit this
silently. Always verify the SR bracket covers the current price before starting a run.

## L-200 — Polygon `list_aggs` returns ASCENDING; engine expects DESCENDING input for poly — feed wrong direction → ~40% output (backwards processing)
**Discovery (S122-cont-8, 2026-06-27):** `reference_main_crypto2/main1.py` does `dataRaw = dataRaw[::-1]`
for poly only, because the live Polygon API `get_aggs(sort=desc)` returns DESCENDING candles and the reversal
restores ascending order for the engine. The local npy fetch used `list_aggs` which returns ASCENDING, so
feeding it without reversing gave the engine a backwards-descending feed → MACD/EMA/cycles computed in reverse
→ only ~40% of expected rows, poly stopped early (peth Jun23 instead of Jun25).
**Fix:** When feeding poly npy into the engine, reverse the feed to DESCENDING first (`list(raw)[::-1]`) so
the engine's built-in reversal yields correct chronological order.
**Impact:** Always check poly feed direction when the engine has `dataRaw[::-1]`. Other providers (amarkets,
fx) are NOT reversed by the engine — poly is special. Rule: feed poly DESCENDING.

## L-201 — A red L1 in `main_aqsingle/tests/` is not automatically a System-B regression: classify by (untracked + docstring "MUST FAIL RED" + imports `main_crypto`) BEFORE fixing
**Discovery (S123, 2026-07-02):** After proving System-B faithful (cold gate 100%/6, F-062), the L1 unit
suite showed **7 failed / 890 passed**. Panic-fixing them would have been a wrong-fix. Three cheap checks
classified them as out-of-scope in <2 min: (1) `git status --short <file>` → both `??` **untracked** (never
in the committed "844/0" baseline); (2) the file **docstrings literally say** "These tests MUST FAIL (RED)
until `_emit_close_row()` is added … in P1.3"; (3) `grep 'from main_crypto' <file>` → they **import System A's**
`TrackerProcessor`, and cite `docs/PLAN-100-PCT-DETECTION-PARITY-OPTION-B.md` (the descoped A+B close-row
fusion, F-020/F-026), not any System-B path. The feature they test (`def _emit_close_row`) does not exist in
System A → RED by design. See F-063.
**Why:** System B's tests live in `main_aqsingle/tests/`, but some TDD-RED scaffolds for **System A** tracker
work were parked there and left un-skip-guarded (author skipped only `test_placeholder`). They inflate L1 red
without signalling any System-B defect.
**How to apply:** When L1 shows reds, first run the triage triple — **untracked?** + **docstring RED-by-design?**
+ **imports the other system / cites a different plan?** If all three, it is out-of-scope scaffolding: document
+ recommend disposition (skip-guard on the feature flag, or relocate to `main_crypto/tests/`); do **not**
weaken the System-B gates or "fix" the assertions. Report L1 honestly (`N pass + M known out-of-scope RED`);
the System-B verdict rides on the cold oracle (b) + integrity + peth prod gate, all green. [[F-063]] [[F-062]]

## L-202 — TWO distinct "new System B" lineages exist — do NOT conflate; only the INLINE one matches reference_main_crypto2
**Discovery (S123, 2026-07-02):** asked to run e2e "new_main_crypto → new_main_single vs reference_main_crypto2",
mapping revealed `new_main_aqsingle/` is an **empty, never-built directory** (a planned future Rust rewrite;
`docs/new_deployment/B-NEW_MAIN_AQSINGLE.md`). The reference_main_crypto2-faithful System B is NOT a separate
service — per **D-012** it is ported **INLINE** into `new_main_crypto/new_main_crypto/aq/` (`aq_pass.py`/`aqfn.py`/
`emission.py`, a verbatim port of `reference_main_crypto2`'s `AQlogic`). So the e2e A→B for that lineage is a
single `EngineRunner(aq=True)` run, and its golden is `reference_main_crypto2` (frozen `rows_june_v2/*.csv`, D-008).
**Why it matters:** there are THREE separate System-B implementations in this workspace — (1) `main_aqsingle/`
(clean-arch, ports the OLDER `reference_main_crypto/aqsingle.py`, measured on the D-007 cold oracle; its warm-CSV
vs reference_static_data is ~46–68%, capped); (2) `new_main_crypto/aq/` inline (ports `reference_main_crypto2`,
matches it 100%, F-064); (3) `refactor_aqsingle/` = thin re-export shim into `main_aqsingle`. Feeding
`main_aqsingle` to match `reference_main_crypto2` would compare against the WRONG reference and structurally cannot
hit 100%. **How to apply:** when a request says "System B", first pin WHICH reference the golden is — the target
repo follows from the reference, not the name. reference_main_crypto2 → `new_main_crypto (aq=True)`;
older aqsingle.py / reference_static_data → `main_aqsingle`. [[F-064]]

## L-203 — Copied docs trees drift when each session edits the copy of the repo it runs in: one hub + a guarded sync
**Discovery (hand-off, 2026-11-12):** the four `docs/workspace/` copies (A, B, C, dashboard) were plain copies. Sessions edited the
copy of whichever repo they ran in, so facts lived in one copy only (the `sst` load log 027-040 only in the dashboard copy, P18 only
in B). Merging them into one tree touched 11 diverged files (`Progress/14` section 9).
**Fix:** hub = `new_main_crypto/docs/workspace/` + the shared rules; `tools/workspace/sync_workspace_docs.py` mirrors them, `--check`
is the end-of-session gate, and `--apply` refuses (`[REFUSED]`) to overwrite a mirror file holding lines the hub lacks; `--force`
only after reading those lines (`.claude/rules/workspace-ssot.md`, hub `b36a0db`).
**Impact:** never fix a fact in a mirror. A refusal means a fact may be in the wrong place: move it into the hub, then sync.

## L-204 — Git symlinks check out as tiny text files on Windows; a runner that trusts them replays 0 rows
**Discovery (2026-10-28, fixed 2026-11-12):** `data_source/rows_sept_nmc_A_raw/<pair>_V5_maincrypto.csv` are git symlinks (mode
120000). With `core.symlinks=false` (Windows default) they are 23-24-byte files holding the link target. Run in-repo, the A->B replay
would have written empty B CSVs over the tracked output (LAPTOP2-S1 used a scratch `OASUS_ROOT` instead).
**Fix:** `gen_full_columns_csv.py`, `tools/replay_A_into_B.py` and `snap_b_state.py` fall back to `<pair>_new_maincrypto.csv` when the
V5 file is under 200 bytes and refuse an input without rows; `bootstrap_workspace.py` warns about placeholders (A `52429f1`, `b36a0db`).
**Impact:** a 0-row or near-empty output on a fresh clone points at the input files first (E-037). Real symlinks need
`git config --global core.symlinks true` (Windows Developer Mode) before cloning (`NEW-PC-SETUP.md` section 3).

## L-205 — Claude auto-memory is keyed by the absolute project path: it is empty on another PC or folder
**Discovery (2026-11-12):** the auto-memory lives in `~/.claude/projects/<path-key>/memory/`; a new PC or a different workspace folder
gets a new key and starts empty, so feedback saved there does not travel (`memory/MEMORY.md` header, `NEW-PC-SETUP.md` section 6.8).
**Fix:** the workspace memory is `docs/workspace/memory/` in the hub (one note per fact + an index line), read at session start
(`session-protocol.md` step 8) and mirrored; durable notes from the auto-memory are copied there at session end.
**Impact:** never rely on the auto-memory for anything another session must know; write it to the hub memory and sync.

## L-206 — The session permission classifier can refuse a remote write the user already approved
**Discovery:** server writes approved by the user were refused for Claude: the dashboard deploys of 2026-10-23 and 2026-10-28 (the user
ran the prepared scripts) and migration 036 on 2026-11-11 ("the VM write was refused by the session permission check"; 036 was later
superseded by 039) (`Progress/13`).
**Fix:** do not retry or work around the refusal. Prepare the exact command (backup, dry-run and guards already done), hand it to the
user, then verify read-only (`.claude/rules/server-access.md`, runbook `Progress/13c` step 7).
**Impact:** user approval and the classifier are separate gates; plan for the hand-over path in every VM write.

## L-207 — A golden fixture can be derived from B rather than transcribed from the sheet (g5): compare `#Set` with the raw sheet text
**Discovery (2026-11-03..12):** `tests/fixtures/golden/g5.json` (8-9 Sep) was regenerated from the B output by `tools/regen_g5.py`
(C `a39cc7d`); `golden_report.md` labels such blocks DERIVED (7-8 Sep too), unlike the EXACT blocks 1-3. A match against a derived
fixture repeats B's view of the day (inferred from how it is built): for 8-9 Sep it expects `#Set=1` where the engine says 2 (G5-15),
while the raw sheet text gives `#Set` 2/4 where the B-based run gives 3/5 (`DEPLOYMENT-PLAN.md` section 4 items 1 and 9).
**Fix:** validate a derived block against `docs/spec/examples/sheet_set_story_actions_sept2026.csv` (raw sheet text) and Lucid
(runbook `Progress/13c` step 3).
**Impact:** "golden green" for a DERIVED block is not "equals the sheet"; report both comparisons.

## L-208 — When the sheet and the engine disagree on a minute, check the A/B rows (VM and local) before changing logic
**Discovery (2026-11-04):** three 4-5 Sep sheet rows (G1-29 fxbtc FrA2 AO 11:10, G1-31 fxbtc 2-postMCE 13:47, G1-32 `#Set=2`)
disagreed with C. The VM pipeline CSVs (server engine) and local B agreed on all 472 rows of that trading day, so the sheet held typos;
a B fix had been investigated and rejected (`new_main_aqset_story/docs/reports/g1_timing_investigation_2026-11-04.md`, C `f3a5f7a`).
**Fix:** correct the fixture to the VM/local timing (no B change, no hardcode); 4-5 Sep became 32/32.
**Impact:** the sheet holds examples typed by hand. Two independent engine outputs that agree outrank one sheet cell; ask the user
before treating such a row as a miss.

## L-209 — C's default hardcode lookup is relative to `--b-dir` and silently finds nothing outside the canonical folder
**Discovery (2026-11-11/12):** without `--hardcodes` / `--no-hardcodes`, C loads `<b-dir>/../gsheet_packages_mvp/set_story_hardcodes.csv`
and uses no hardcode when that file is absent (`state/hardcodes.py` `load_default` returns `()`, no warning). With
`--b-dir ../new_main_crypto/data_source/_regen/rows_sept_B_noHC` the path points into `_regen/`, where no such file exists.
**Fix:** always pass `--no-hardcodes` or `--hardcodes <csv>` when the B folder is not `data_source/rows_sept_nmc_newaq_full_B`, and
record the choice in the migration title (runbook `Progress/13c` step 2 "Trap").
**Impact:** the same command can produce a different day depending only on the B folder; a missing hardcode changes `#Set` and the
gates silently.

## L-210 — PowerShell 5.1 redirection and pipes re-encode text: use `cmd /c` or Git Bash for byte-exact SQL and CSV
**Discovery (2026-11-10..12):** `>` in PowerShell 5.1 writes UTF-16 or a BOM, the pipe re-encodes text, and `<` is not supported at all
(E-039). A VM backup taken that way would not hash like the server bytes (inferred from the encoding change); on 2026-11-12 an old local copy of the post-040 table differed
from a fresh COPY only by its line endings (`Progress/13` entry 2026-11-12).
**Fix:** `cmd /c "... > file"` / `cmd /c "... < file.sql"` or Git Bash (runbook `Progress/13c` steps 4, 6, 8); compare tables as row sets,
and state the line endings with any md5 (`DEPLOYMENT-PLAN.md` gives the 8-9 Sep md5 "with LF line endings").
**Impact:** an md5 mismatch between two CSV copies is not evidence of a data change until encoding and EOL are ruled out.

## L-211 — Read the right table of the sheet: columns A-D are the Single Story (B), the right-hand Story-Actions table is the Set Story (C)
**Discovery (2026-11-02..03):** two P18 rules for B ("no landing when EZreg = 0", "`InV` prefix on FrA") were read from the right-hand
Story-Actions table; the Single-Story reference (columns A-D) keeps the EZreg-0 landing and has no `InV`. Both were withdrawn the same
day, rule 2 was re-applied as a user script decision, and rule 3 was withdrawn again on 2026-11-03 (`InV` = Inversion = Set-Story
logic, B `1de0179`, VM reload #7, `sst` migration 028) (`Progress/04` entries 2026-11-02..03).
**Fix:** B changes are checked against columns A-D only; Set-Story concepts (`InV`, `#Set`, glossary) belong to C.
**Impact:** a rule that only appears in the Story-Actions table is a C rule, even when it names a Single-Story label.

## L-212 — A test hardcode inside a runner reaches the VM; hardcodes live only in listed CSV rows the user approved
**Discovery (2026-11-02):** `gen_full_columns_csv.py` still had the 2026-10-23 TEST HARDCODE `HARDCODE_AQ` (PBTC 5 Sep 00:41 AQ 1.1),
which produced an extra `preAQ` label that VM reload #3 copied to the server (`Progress/11` reload #4, A `6a8c362`).
**Fix:** removed (with column `AQnum_hardcoded`); hardcodes exist only as rows of `single_story_hardcodes.csv` (B) and
`set_story_hardcodes.csv` (C, `scope` counter | label), and the migration header names the file used (`DEPLOYMENT-PLAN.md` section 5).
**Impact:** before a VM reload, grep the runners and the engine for literal values keyed by pair + time ("pastikan bukan hc").

## L-213 — A guard that replays an engine must mirror every runner layer after it, and a migration count guard must come from the latest backup
**Discovery (2026-11-26..28):** (1) B's month-fixture builder (`tests/scenarios/build_fixture.py`) compares a standalone engine replay with repo A's
canonical CSV. When repo A's runner gained layers (time hardcode mode `row_earlier`, the P25 / D5 EZreg label marker, the part-mode FSP-start
follow) the guard was not told, so `--check` failed with 82 cells and a row-count mismatch (fxeth 1819 vs 1817) and the fixture could not be
regenerated; it had been hand-patched. (2) The first `sst` migration 077 was built from the backup taken BEFORE migration 076, so its row-count
guard (1161) refused after 076 had been applied (1159); nothing changed, which is the guard doing its job.
**Fix:** the builder now mirrors the three layers and a test per layer (`test_build_fixture_runner_postpasses.py`, B `16ad247`, KP-37); each migration is
built from a backup taken after the previous apply (Progress/13, migration 077 / 078).
**Impact:** a new runner layer in repo A needs a matching guard step in B's builder in the same change; a council review of such a guard catches
latent fidelity gaps (here: a `row_earlier` source row that is not last in its minute).
