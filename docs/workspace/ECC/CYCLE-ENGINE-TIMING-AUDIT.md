# Cycle-Engine Timing Audit — Track Creation Divergence

> **Status:** ACTIVE — FIX-5 DONE, FIX-6A DONE, FIX-7 partial (range-cross detection wired; 1-candle timing gap remains — FIX-8 scope)
> **Drafted:** Session 85 (2026-05-26) | **Updated:** Session 90 (2026-06-09)
> **Author:** Claude Code + nurdinhijra
> **Parent investigation:** Phase B29 (`PHASE-B29-SESSION-85-REPORT.md` §9)
> **Target:** Raise `aeth_6-7.csv` timestamp parity from 4.1% (4/98) toward 100%
> **Estimated effort:** FIX-6 = 1-2 sessions; full 100% is multi-session

---

## 0b. FIX-2b/3/4 RESULTS (Session 86)

**FIX-2b (LANDED):** STP_F03 route-dependent terminal — immortal tracks 23→0,
MCEND 0→43, aeth row count 65,792→5,388 (ref 4,661), concurrency 3-5→1-2 per
candle, System A parity 100%, Layer 1 793. Committed.

**FIX-3 (LANDED, prerequisite):** init C4_CAP `RestartCap: False→True`
(capacity_strategies.py) to match production C4Buy.py:540,559 and arm the
status-handler dedup guard. Parity-correct; necessary but not sufficient for
the twin. Committed. Layer 1 795.

**FIX-4 (OPEN) — residual twin C4_CAP, precise lead:**
aeth May 6 has two C4_CAP created 9 min apart that evolve as IDENTICAL twins:
- `4eb43a2a` @ 09:25:00
- `35b7f9e9` @ 09:34:00
Both survive → twin CAP_BUY at 15:29 → twin MAGROUTE_MAIN → RR_F02 → FS at
17:13 (the user-reported duplicate). Only 2 candles month-wide still show 2
concurrent tracks (17:13, 17:37); everything else is now 1.

Findings:
- Live C4_CAP creation is `status_processor.py:916` (method at line 885), NOT
  the line-1665/1682 method (dead duplicate — status_processor.py contains
  TWO `_handle_capacity_route_start` and capacity_strategies.py contains TWO
  `should_start_capacity`/class defs; only the first-defined class is live).
- Guard `should_start_capacity` (line 896) is checked but passed BOTH times.
- Production RestartCap deactivation (ref __init__.py:1754) is IDENTICAL to
  ours (tracker_processor.py:604-611): `CROSS in fC and RestartCap==True and
  (status==3 or (status==7 and not sling.qualify))`.
- So the divergence is NOT the RestartCap rule itself — it's that our status
  sequence likely re-enters status==5 at 09:34 (creating C4_CAP #2) after the
  09:25 track's RestartCap was already deactivated, where production's flow
  would not. This points to a C1-C6 status-machine timing divergence.

**Blocker:** NO production ground-truth for the 09:25-17:13 window — reference
`aeth_6-7.csv` starts at 18:43. A confident fix needs either (a) production
direct-invocation for this window, or (b) resolving the duplicated-class
ambiguity + a candle-by-candle status trace 09:25→09:34 vs production
__init__.py:3963-3986.

**Recommended next step:** instrument `status_processor.py:916` creation site
(status + cross + existing-C4_CAP RestartCap census per candle) — note the
diagnostic must target the line-885 method, the live one — run aeth narrow
window 09:00-09:40, and compare the status sequence to production.

### FIX-4 RESOLUTION (Session 86, instrumented)

Instrumented the live creation site (status_processor.py:916, method 885 —
confirmed sole live path; the line-1665 method `C4CAP_B` tag NEVER fired, and
capacity_strategies.py's 2nd class is dead). Census on aeth May 6:

```
C4CAP  09:25:00  status=5 (C3 1st cross)  cross=-1  → C4_CAP #1
C4CAP  09:34:00  status=7 (C4 1st cross)  cross=-1  → C4_CAP #2
```

**The twin is dual-stage creation, NOT a re-entry bug.** Production creates
C4_CAP at BOTH the C3 1st-cross (`__init__.py:3981`, status 5) AND the C4
1st-cross (`__init__.py:4046`, status 7). `create_capacity_track_data` →
`new_capC52mag(status, c3, c4, ...)` already picks stage-specific data
(C3.pdl for status 5, C4.pdl for status 7), matching production C4Buy.py:522.
At 09:34 C4 has just started so C4.pdl≈C3.pdl → the two tracks look near-identical.

**Cannot confirm bug vs production-faithful without ground-truth:** reference
`aeth_6-7.csv` starts 18:43, so the 09:25-17:13 window has NO production
output to compare. Production's RestartCap deactivation is identical to ours,
so by 09:34 the 09:25 track's flag is off and production's status-7 guard
ALSO passes → production likely ALSO creates 2 here. Whether they should
coexist to 17:13 or one should die earlier is undeterminable from available data.

**DECISION (SUPERSEDED — see FIX-5 below):** earlier deferred as possibly
production-faithful. User-provided ground-truth overturns this.

### FIX-5 (Sessions 86-87) — C5 cycle STALLS — **COMPLETED**

**CORRECTION to earlier description:** The actual root cause was NOT the missing 6xn2ndC branches. The real root cause was a missing `"RR-hit"` branch in `_make_fo3_stp_data` (tracker_processor.py). The STP_F03 chain created from MISC_RR_F02 read `MSPdL`/`CBSPdL` from the nonexistent `PdLHit` key (MISC_RR_F02 data has `RR_PdL`, not `PdLHit`), producing `MSPdL=None` → `TypeError: float >= None` swallowed silently → STP chain never advanced → MCEND never reached.

**CORRECTION to MCEND target:** Target was stated as 18:31:00. Production ground truth CSV (`aeth_may2025_rows.csv`) confirms MCEND at **18:44:00** (not 18:31). The 18:31 row is `3xn1stC MR=3 action=nothing`. The misidentified target wasted investigation time (L-159 in LESSONS-LEARNED).

**Fix applied (Session 87):** Added dedicated `"RR-hit"` branch in `_make_fo3_stp_data` reading from `RR_PdL`/`RR_PdH` (port of production `FO3_STP_DATA.__init__` lines 622-648). `MCEND` now fires at 18:44:00 for TpPdLtime=09:58, TpPdLnum=C5.

**Parity after FIX-5:**
- March 2024 (diff_engine): **100%** (255/255 fields)
- May 2025 AQ Single Story (aeth 6-7): **4.1%** (4/98 timestamps)

The parity DECREASED from 14.3% to 4.1% because FIX-2b removed immortal STP_F03 tracks that were coincidentally matching production timestamps — those matches were false positives. The remaining 4 matches are true coincidences. The structural gap remains.

**Phase report:** `docs/deployment/phase-reports/PHASE-B32-SESSION-87-REPORT.md`

---

### FIX-6 (Session 88) — AQlogicAD_init "first-observation" gap — **ROOT CAUSE IDENTIFIED**

**Symptom:** Reference `2686a153` appears at 18:43:00 (candle 8390) with state=empty, NO cross. Our equivalent track appears at 18:44:00 (candle 8391) with action="n2ndC :+2ndC & n1stC:". The 1-candle (1-minute) gap.

**Full trace (aeth May 6, 18:30-18:55 window):**

| Candle | Time | Our pipeline | Production reference |
|--------|------|-------------|---------------------|
| 8379 | 18:32 | MISC_MAGROUTE_MAIN f7bbedb3 4xn2ndC "TP2x+,voidF02" (no delete) | (same) |
| 8380-8390 | 18:33-18:43 | Range crosses (4xn2ndC-r, 4xn1stC-r) — NO rows emitted | AQlogicAD_init fires at **8390** and sees MISC_C4_CAP (2686a153) → emits state=empty |
| 8391 | 18:44 | MISC_MAGROUTE_MAIN MCEND + MISC_CAP_BUY 846aed44 first cross | MISC_CAP_BUY 2686a153 BUY_CAPACITY_ROUTE fires |
| 8394 | 18:47 | MISC_MAGROUTE_MAIN 846aed44 2xn2ndC | |
| (later) | 18:54 | | 2686a153 first n2ndC cross |

**Root cause (confirmed):**

Two interacting gaps:

**Gap A — AQlogicAD_init frequency:** Our pipeline only emits AQ rows when `tracker_rows` is non-empty OR a real cross fires (the FALLBACK path). At candle 8390, neither condition holds — the MISC_MAGROUTE_MAIN processes a range cross internally (no rows) and no other cross fires. So our pipeline emits NOTHING at 8390.

Production emits an AQlogicAD_init "first-observation" row at 8390, because production's AQ system fires at specific non-cross candles when a new MC_id is detected. The MISC_C4_CAP was created at some candle between 8379-8390 (via DoubleTrack on a range fC cross) and remains unobserved by AQ until 8390 when AQlogicAD_init first sees it.

Evidence:
```python
# run_a_to_b_may2025.py line 481: aq_engine.process() called at EVERY candle
aq_snapshot = aq_engine.process(...)  # runs at 8390 too

# But output only written when tracker_rows non-empty:
if tracker_rows:                      # line 537 — FALSE at 8390
    rows.append(t_row)
elif cross_result not in (False, None): # line 552 — FALSE at 8390 (no cross)
    ...
# No third path for "new track observed, no cross" → silent skip
```

**Gap B — PrepCap initialization action difference:**
- Ours (18:44): action = `"n2ndC :+2ndC & n1stC: left route"` — PrepCap catches up on accumulated (n2ndC + n1stC) pair.
- Production (18:43 first row, 18:54 first cross): just `state=empty` then `n2ndC` separately. Production doesn't batch the cross pair.

This suggests our PrepCap initialization has different timing logic than production.

**TpPdLnum discrepancy:** Our new cycle has TpPdLnum=1; production reference has TpPdLnum=3. Likely comes from the MISC_C4_CAP being created with a different TpPdL key in production (key "3") vs ours (key "1" = first round).

**FIX-6 implementation plan:**

1. **Add "new-track-observed" emission path** in `run_a_to_b_may2025.py`:
   ```python
   # After the tracker_rows and cross FALLBACK paths:
   elif aq_snapshot is not None and _prev_aq_snapshot is not None:
       # Check if a new MC_id appeared (that wasn't present last candle)
       new_mc_ids = detect_new_mc_ids(aq_snapshot, _prev_aq_snapshot)
       if new_mc_ids:
           emit AQlogicAD_init row with state=empty, no_cross
   ```
   This is a TARGETED fix — only emits when a new MC_id is first seen.

2. **Investigate TpPdLnum=3 vs TpPdLnum=1:** Why does production use key "3" for the new MISC_C4_CAP TpPdL? This is in `_make_double_track_data` or `new_capC52mag`. The numeric key might correspond to the C5 cycle's TpPdL count.

3. **PrepCap initialization timing:** Why does production see n2ndC at 18:54 while ours sees the pair at 18:44? This might be due to the 1-candle observation gap propagating into PrepCap state.

**Estimated complexity:** Medium-high. Gap A fix is clear (code path in pipeline runner). Gap B fix needs deeper investigation of PrepCap accumulator state.

---

### FIX-6A (Session 89) — B28 MC_id extraction — **COMPLETED**

**Root cause:** B28 hook extracted `MC_id` via `track.data.get("mc_id")` → always `None`.
Production B28/AQlogicAD_init uses the first 8 chars of the track UUID.

**Fix (`tracker_processor.py`):** `tid[:8]` — extracts first 8 chars of track ID.

**Evidence from `aeth_debug.log` (378MB, 44,391 candles):**
- B28-EMIT at 17:40:00 for track `4ab89a5b` (MISC_C4_CAP, state=empty, MC_id=`4ab89a5b`) ✓
- B28-EMIT at 18:15:00 for track `2e89e617` (MISC_C4_CAP, state=empty, MC_id=`2e89e617`) ✓
- 1,682 total B28-EMIT events for aeth May 2025 ✓

**Complete track lifecycle verified (`4ab89a5b` → `2e89e617`):**

| Time | Event | Track | Notes |
|------|-------|-------|-------|
| 17:39 | DoubleTrack creates MISC_C4_CAP | `4ab89a5b` | via MAGROUTE_MAIN fC cross |
| 17:40 | B28-EMIT fires | `4ab89a5b` | MC_id now correctly `4ab89a5b` |
| 17:40–18:14 | PrepCap accumulates | `4ab89a5b` | cross=None, fcrosses=0, scrosses=0 |
| 18:14 | PrepCap 1xcap reinsert | `4ab89a5b`→`2e89e617` | cross=1 (sC), scrosses=1, tFinal=True, 1xCap=0, RestartCap=True → delete old, create new with 1xCap=1 |
| 18:15 | B28-EMIT fires | `2e89e617` | MISC_C4_CAP, state=empty, MC_id=`2e89e617` |
| 18:15–18:24 | PrepCap accumulates | `2e89e617` | 2xcap valid at 18:25 |
| 18:25 | PrepCap → MISC_C4_CAP_BUY | `2e89e617` | inserted |
| 18:26–18:30 | C4CapBuy accumulates | `2e89e617` | |
| 18:31 | isDone=True | `2e89e617` | cross=-0.1 (fC), fcrosses=1 → MISC_CAP_BUY |
| 18:32 | CAPBUY-FIRST-SC | `2e89e617` | cross=1 (sC) |
| 18:44 | MISC_CAP_BUY → MAGROUTE_MAIN | `2e89e617` | |

**FIX-6A STATUS: DONE — B28 MC_id fix confirmed working in 378MB debug log.**

---

### FIX-6B (Session 89) — Range cross detection in MAGROUTE_MAIN — **ROOT CAUSE CONFIRMED**

**Symptom:** Production reference `2686a153` first observed at 18:43:00 via AQlogicAD_init state=empty.
Our equivalent MAGROUTE_MAIN track first appears at 18:47:00 via +2ndC cross (4-minute gap).

**Root cause confirmed from `aeth_debug.log`:**

DOUBLETRACK-CHECK log for track `f8c31344` (our MAGROUTE_MAIN in 18:33–18:43 window):
```
[DOUBLETRACK-CHECK][f8c31344] cross=None cross_in_FC=False mp=2 is_double_route=False status=7 insert_track=False → guard_pass=False
```
This repeats for EVERY candle in 18:33–18:43. `cross=None` → `guard_pass=False` → DoubleTrack NEVER fires.

**Production fires "4xn2ndC-r" and "4xn1stC-r" range fC crosses in 18:33–18:43.**
These are RANGE crosses (`-r` suffix) — a cross type our pipeline does not generate.
DoubleTrack guard requires `cross in _FC`; without any fC cross in that window, no DoubleTrack fires → no `2686a153`-equivalent MISC_C4_CAP is created at 18:43.

**Cross events in our pipeline vs production (18:30–18:50 window):**

| Time | Our pipeline | Production |
|------|--------------|------------|
| 18:31 | +1stC (candle 8378) | +1stC |
| 18:32 | +2ndC (candle 8379) | +2ndC |
| 18:33–18:43 | **cross=None (ALL 10 candles)** | **4xn2ndC-r, 4xn1stC-r (range crosses)** |
| 18:44 | +1stC (candle 8391) | +1stC |
| 18:47 | +2ndC (candle 8394) | +2ndC |

**What "range crosses" are:** Production emits intermediate range-tracking crosses between
two consecutive standard fC crosses when price oscillates within the `[nR40, nR60]` band.
These are not computed by our `cross.py`. They trigger the DoubleTrack guard (`cross in _FC`)
in MAGROUTE_MAIN, creating the new MISC_C4_CAP at 18:43 without waiting for the next
"clean" fC cross at 18:44.

**AQ Single Story first-observation policy (confirmed):**
- `2686a153` at 18:43 is NOT when MAGROUTE_MAIN is created.
- It is when AQlogicAD_init (our B28 equivalent in production) first observes the NEW
  MISC_C4_CAP `2686a153` created by DoubleTrack on the 18:43 range cross.
- Production's B28 fires at the AQ engine level per-candle — ours fires only on tracker-row events (FIX-6A resolves ours but the underlying DoubleTrack creation at 18:43 still requires range-cross support).

**FIX-6B scope:** Implement range-cross detection in `cross.py` / `cross_code_mapper.py`.
The range crosses ("4xn2ndC-r", "4xn1stC-r") must be computed from MACD oscillator
position relative to `nR40`/`nR60` levels between standard fC crosses, so that DoubleTrack
in MAGROUTE_MAIN fires at the correct candles.

**This is FIX-7 scope** — requires understanding production's range-cross computation
algorithm (not documented in current audit). Add to `docs/ECC/CYCLE-ENGINE-TIMING-AUDIT.md`
as a new FIX-7 section when implementation begins.

---

### FIX-7 (Session 90) — Range-cross detection in `_mag_cross_def` — **PARTIAL — timing gap persists**

**Scope:** Implement range-cross detection so `_mag_cross_def` returns `"4xn2ndC-r"` / `"4xn1stC-r"` for non-cross candles between consecutive fC crosses, enabling DoubleTrack to fire at 18:43 for MAGROUTE_MAIN.

**Two bugs found and fixed in `tracker_processor.py`:**

#### Bug 1 — `is_1stc()` / `is_2ndc()` treat `cross=None` as truthy (not a non-cross)

Production `MagCrossDef` receives `CROSS=False` for non-cross candles. Our pipeline converts `False → None` at runner level. The closures tested `cross is False` (strict identity) — `None is False` is always `False` → range-cross branches in `"sama"` cross_type case never fire.

**Fix (lines 1941-1945 of `tracker_processor.py`):**
```python
def is_1stc() -> bool:
    # Production passes CROSS=False for non-cross candles; we pass cross=None.
    # Both are "no actual MACD cross" — treat equivalently for range-cross detection.
    return cross_type == "1stC" or (cross_type == "sama" and (cross is False or cross is None))

def is_2ndc() -> bool:
    return cross_type == "2ndC" or (cross_type == "sama" and (cross is False or cross is None))
```

#### Bug 2 — `sig_val = data.get("signal") or 0` masks 0.0 signal/macd values

The `or 0` pattern silently replaces `None` AND `0.0` with `0`. For candles where signal≈macd≈0.0, `cross_type` was forced to `"2ndC"` instead of `"sama"`.

**Fix (lines 2241-2251):**
```python
sig_val  = data.get("signal")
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

**TDD verification:** 7 new tests in `main_crypto/tests/test_fix7_range_cross.py` — all GREEN.
All 247 parity tests (March 2024 baseline) still pass after FIX-7.

#### Remaining gap — 1-candle DoubleTrack timing offset

Range crosses `4xn2ndC-r` / `4xn1stC-r` are now computed correctly. However, the DoubleTrack guard requires `cross in _FC` (actual fC cross, value -0.1 or -1). The ACTUAL fC cross at 18:43 (candle 8390) is detected by our pipeline at 18:44 (candle 8391) — a 1-candle offset.

Range crosses are intermediate state updates to PdLMag/PdHMag/MdHMag — they do NOT trigger DoubleTrack themselves (production confirms: range crosses fire between 18:33-18:42, DoubleTrack fires at 18:43 on the actual -0.1 fC cross).

**Root cause hypothesis:** MACD values computed via `writeRequiredProperties` differ from production's NPY pre-computed batch values by 1 candle at this inflection. At candle 8390, production's MACD computation crosses threshold; ours crosses at 8391.

**FIX-8 scope:** Diff our MACD/signal values at candles 8388-8392 vs reference NPY. Check if `writeRequiredProperties` introduces a 1-row lag or uses different EMA seed values.

**AQ parity after FIX-7:** Still 4.1% (4/98 aeth timestamps). The timing gap is the only blocker for the 18:43 DoubleTrack. FIX-8 is next.

**Phase report:** `docs/deployment/phase-reports/PHASE-B35-SESSION-90-REPORT.md`

---

## 0. FIX-2a FINDING (Session 86) — STP_F03 chain never exits

**Symptom:** aeth May 6-7 has 3 concurrent immortal tracks (23 month-wide,
worst = 3,508 emit rows). They emit only `HITivSTPv`/`HITivSTPiv`/`Nothing`
via tableinfo, stuck at MR=1, never reach MCEND. User invariant "one MC_id
per cycle until MCEND" is violated.

**Root cause:** `TrackerProcessor._run_stp_f03` Condition 4 (the `is_done` /
n1stC terminal branch, tracker_processor.py:3136-3171) **unconditionally
re-chains a MISC_STP_F03 track**, ignoring the F03 route.

Production `F03STPTrack` n1stC terminal (reference __init__.py:660-736) is
**route-dependent**:

| F03 route (`ProcessF03['route']`) | Production action | Our refactor |
|---|---|---|
| `HITivSTPv` / `HITvSTPv` | `data['MP'] += 1` → create **MISC_MAGROUTE_MAIN** (or MISC_MAGROUTE if magroute2 2ndAction==RR), DeleteTrack | ❌ re-chains STP_F03 |
| `HITvSTPiv` | create **MISC_HITFN_F03**, DeleteTrack | ❌ re-chains STP_F03 |
| `HITivSTPiv` + `2ndCPNum==2` | `data['MP'] = 3` → magexit (→ MCEND) | ❌ re-chains STP_F03 |
| `HITivSTPiv` (else) | chained **MISC_STP_F03** | ✅ matches (only this case) |

Because our code always takes the last row, `HITivSTPv` (which production
uses to advance MP and exit to MAGROUTE_MAIN) instead loops the STP chain
forever — MP never advances, MCEND never reached, track never dies.

**Fix (FIX-2b):** rewrite Condition 4 to branch on `f03_result['route']`,
porting the four production outcomes above (MP advancement + MISC_MAGROUTE_MAIN
/ MISC_HITFN_F03 creation + MP=3 terminal). Requires `2ndCPNum` tracking in
track_data and MAGROUTE_DATA/FO3_HIT_DATA construction.

**Risk:** MEDIUM-HIGH — touches the core track lifecycle; must not regress
the 790 Layer-1 tests or System A parity. TDD mandatory.

---

## 1. Problem Statement

The pipeline `main_crypto/cycles/processors/tracker_processor.py` (refactor of
`reference_main_crypto/modules/cycles/__init__.py`) creates `MISC_MAGROUTE_MAIN`
tracks at **different candles** than the production monolith does.

This is the **structural blocker** capping timestamp parity at 14.3% on
`reference_static_data_aqsingle/result_persection/aeth_6-7.csv`.

The 14 timestamp matches we currently have are **coincidental overlaps**, not
a category we can extend.

---

## 2. Evidence — Reference vs Pipeline Track Inventory

### 2.1 Reference tracks (4 unique tracks across May 6-7)

Source: `reference_static_data_aqsingle/result_persection/aeth_6-7.csv`
(137 rows / 98 unique timestamps)

| MC_id | First row | First-row state | First-row cross | First MR | Lifetime span |
|---|---|---|---|---|---|
| `2686a153` | 2025-05-06 18:43:00 | **empty** | **(none)** | 1 | 18:43 → 22:58 (MR1END → MR2END → MCEND) |
| `5cc3eb5b` | 2025-05-07 0:44:00 | eGVA | (none) | 1 | 0:44 → ~5:00 |
| `9e5bb0b8` | 2025-05-07 8:16:00 | eGVA | (none) | 1 | 8:16 → ~12:00 |
| `dd886e6c` | 2025-05-07 15:24:00 | empty | n2ndC | 1 | 15:24 → 18:59 |

**Key observation:** 3 of 4 tracks (75%) are created with **no cross event** —
the trigger is the C3/C4 cycle state machine, not a MACD/Signal cross.
Only `dd886e6c` is created with a cross (`n2ndC`).

### 2.2 Pipeline tracks (11 unique MISC_MAGROUTE_MAIN across May 6-7)

Source: `pipeline_runs/may_2025_A_to_B/rows/aeth_may2025_full.json`

| MC_id | Candle | Time | Cross | MR |
|---|---|---|---|---|
| `4c4bd93c` | 7732 | 2025-05-06 07:45:00 | -1stC | 1 |
| `fa1061d8` | 7941 | 2025-05-06 11:14:00 | -1stC | 1 |
| `d489bd1a` | 8199 | 2025-05-06 15:32:00 | +2ndC | 1 |
| `fb9e2414` | 8199 | 2025-05-06 15:32:00 | +2ndC | 1 |
| `9d612b39` | **8394** | **2025-05-06 18:47:00** | **+2ndC** | 1 |
| `2cad360e` | 8778 | 2025-05-07 01:11:00 | +1stC | 1 |
| `30c19a8a` | 9271 | 2025-05-07 09:24:00 | -1stC | 1 |
| `b6abacfc` | 9462 | 2025-05-07 12:35:00 | -1stC | 1 |
| `ef8df5ab` | 9564 | 2025-05-07 14:17:00 | -1stC | 1 |
| `0b51f120` | 9931 | 2025-05-07 20:24:00 | +2ndC | 1 |
| `dbb51801` | 9932 | 2025-05-07 20:25:00 | +1stC | 1 |

**Key observation:** **100% of pipeline tracks** (11/11) are created on a cross
event. Our refactor does NOT have a "cycle-state-driven" creation path.

### 2.3 Closest alignment attempt (informational)

| Reference track | Closest pipeline track | Δ time | Cross same? |
|---|---|---|---|
| `2686a153` @ 18:43:00 | `9d612b39` @ 18:47:00 | **+4 min** | Ref=(none), Pipe=+2ndC |
| `5cc3eb5b` @ 0:44:00 (May 7) | `2cad360e` @ 1:11:00 | **+27 min** | Ref=(none), Pipe=+1stC |
| `9e5bb0b8` @ 8:16:00 | `30c19a8a` @ 9:24:00 | **+68 min** | Ref=(none), Pipe=-1stC |
| `dd886e6c` @ 15:24:00 | `ef8df5ab` @ 14:17:00 | **-67 min** | Ref=n2ndC, Pipe=-1stC |

No mapping is clean. Even the closest match (`2686a153` ↔ `9d612b39` at 4 min)
disagrees on the creation trigger.

---

## 3. Root Cause Hypothesis

**Production has a creation path our refactor lacks**: the C3/C4 cycle-state
transition can create a `MISC_MAGROUTE_MAIN` track without a concurrent cross
event, driven by accumulated state conditions over multiple candles.

Our refactor only creates tracks when:
1. A cross event fires (`cross in fC ∪ sC`)
2. AND the per-status branch's trigger condition is true at that candle

Production additionally creates tracks via:
3. C3/C4 transition completion (PrepCap chain), which may fire on a NON-cross
   candle when accumulated counters reach a threshold

(Hypothesis to be confirmed in §6 by mapping each production `tracker.append(...)`
call site.)

---

## 4. Production `tracker.append(Track(MISC_MAGROUTE_MAIN, ...))` Call Sites

### 4.1 Surprising finding — every site is cross-gated

After examining all 7 sites in `reference_main_crypto/modules/cycles/__init__.py`:

| Line | Outer guard (compressed) | Cross-gated? |
|---|---|---|
| 2831 | `MISC_CAP_BUY` → `elif CROSS in sC and ...` → `if CROSS == .1` → CBP invalid → bbs==1 → pivot | YES (CROSS=.1 specifically) |
| 2961 | `MISC_CAP_BUY` → `elif CROSS in sC ...` → CBP invalid+bbs==1 → TpPdL[8] active path | YES |
| 2997 | `MISC_CAP_BUY` → same chain as 2961 → TpPdL[7] active path | YES |
| 3110 | `MISC_C4_CAP_BUY` → magroute `2ndAction != "RR"` | YES (within MAG_INSERT branch) |
| 3184 | Same as 3110 — alternate magroute resolution | YES |
| 3256 | Same family — within `tracker.insert(0, ...) ##salahh` block | YES |
| 3587 | `elif j.isDone() and CROSS in sC` (n2ndC after isDone) | YES (CROSS in sC) |

**Conclusion:** Every MAGROUTE_MAIN creation site in production IS cross-gated.

### 4.2 So how does reference create `2686a153` at 18:43:00 with NO cross?

**Revised hypothesis (more accurate):** The reference CSV's MC_id (`2686a153`,
`5cc3eb5b`, `9e5bb0b8`, `dd886e6c`) is **NOT** assigned when MAGROUTE_MAIN is
created. The ID is inherited from a **PRECURSOR** track (MISC_CAP_BUY,
MISC_C4_CAP, etc.) that was created earlier under different conditions.

When MAGROUTE_MAIN is created via `tracker.append(Track(j.id, ...))`, `j.id`
points to the precursor's ID — so the same MC_id label appears in the AQ
Single Story output for both the precursor and its successor MAGROUTE_MAIN
tracks.

The 18:43:00 row is therefore **the candle the PRECURSOR track was first
created** (without a cross — likely by a status-driven path), not the candle
MAGROUTE_MAIN was upgraded.

### 4.3 Pivot of investigation scope

The real audit needs to cover **all tracker.append/insert sites** for these
precursor types:

| Track type | Approximate creation sites | Status-gated likelihood |
|---|---|---|
| `MISC_CAP_BUY` | Multiple (need full grep) | HIGH — status-machine entry |
| `MISC_C4_CAP_BUY` | At least 2 (lines 302, 339, etc.) | HIGH |
| `MISC_C4_CAP` | Several (BUY_CAPACITY_ROUTE assignments) | HIGH |
| `MISC_MAGROUTE` (non-MAIN) | Many | MIXED |
| `MISC_HITFN_F03`, `MISC_STP_F03`, `MISC_RR_F02` | Few | MIXED |

This roughly doubles the audit surface but should expose the status-only
creation path our refactor lacks.

**Next step (Session N+1 continuation):** Map ALL `tracker.append(Track(...))`
and `tracker.insert(... Track(...))` sites for non-MAGROUTE_MAIN cycles,
focusing on MISC_CAP_BUY entry conditions.

---

### 4.4 Initial MISC_C4_CAP creation — the precursor entry point

`reference_main_crypto/__init__.py:3981` (inside `if status == 5 and not timeskip:`,
the C3-state block):

```python
if CROSS == -1:                                            # negative 1stC
    C3['mdh'] = point
    C3['pdh'] = point
    if misc.C3Buy.C3Buy(PdH2nd, ...):
        pass                                                # commented-out C3 BUY path
    if (not tracker or not any(item.cycle == MISC_C4_CAP and
                               item.data['RestartCap'] == True
                               for item in tracker)) \
       and xlabels[i].strftime('%Y-%m-%dT%H:%M:%S') >= "2023-07-02T17:00:00":
        MaxCap_number = 0
        C3CapStart = False if C3CapStart == True else True
        newid = str(uuid4()) + ":" + xlabels[i].strftime('%Y%m-%d%H-%M%S:')
        tracker.append(
            Track(newid, MISC_C4_CAP, BUY_CAPACITY_ROUTE, captrack)
        ) if (captrack := misc.C4Buy.new_capC52mag(
                status, CROSS, C3, C4, sr,
                xlabels[i].strftime('%Y-%m-%d %H:%M:%S'), "init"
              )) is not None else None
    BBB_NNC31ST += 1
    status = 6
```

**Gates:** status==5 (C3 state) AND CROSS==-1 (specifically negative 1stC).
**Additionally:** no existing `MISC_C4_CAP` with `RestartCap == True` in tracker
AND timestamp >= "2023-07-02T17:00:00" (hardcoded date guard).

### 4.5 Verifying against aeth 2025-05-06 18:43:00

Pipeline cross events on May 6 between 18:30-19:00 (per
`pipeline_runs/may_2025_A_to_B/rows/aeth_may2025_full.json`):

```
2025-05-06 18:31:00  cross=+1stC  (candle 8378)
2025-05-06 18:32:00  cross=+2ndC  (candle 8379)
2025-05-06 18:44:00  cross=+1stC  (candle 8391)   ← 12-min gap before this
2025-05-06 18:47:00  cross=+2ndC  (candle 8394)
2025-05-06 18:51:00  cross=+1stC  (candle 8398)
2025-05-06 18:57:00  cross=+2ndC  (candle 8404)
```

**There is NO cross at 18:43:00 in our pipeline.** And we never produced
`-1stC` (CROSS==-1) — only `+1stC` (CROSS==-0.1) and `+2ndC` (CROSS==1).

So reference's track `2686a153` cannot have been created at 18:43:00 by the
line-3981 path with `CROSS == -1`, because no `-1stC` fired then in either
implementation (the last cross was a `+2ndC` 11 minutes earlier at 18:32:00).

### 4.6 New blocker — where does reference's 18:43:00 row actually come from?

Three possibilities:

1. **The `2686a153` ID was created EARLIER** (e.g. at 18:32:00 +2ndC) and
   18:43:00 is the candle the AQ Single Story system *observed* that track —
   not when it was created in the cycle engine.
2. **Production has a different cross-detection threshold or sequence** that
   triggers an additional `-1stC` at 18:43:00 that our cross.py doesn't.
3. **The reference CSV is generated from an OLDER monolith revision** with
   different track-creation logic (similar to the L-148 archaeology finding
   from Session 75 where aqsingle.py was confirmed to have changed between
   April and June 2025 revisions).

The most likely is #1 — `2686a153` was created at 18:32:00 by some precursor
cycle, and AQ Single Story emits the first observable row at 18:43:00 after
some downstream propagation.

**Next investigation step:** trace AQ Single Story's first-observation policy
for new tracks. The 11-minute lag between cycle-engine creation and AQ row
emission must come from a state-machine delay in `main_aqsingle/`, not from
the tracker pipeline.

## 5. Refactor Track-Creation Sites

`main_crypto/cycles/processors/tracker_processor.py` has these creation sites:

| Method | Track type | Trigger |
|---|---|---|
| `_run_*` lifecycle methods | inserted via `lifecycle.get("insert_track")` | Cross event |
| `_double_track` chain | via `tracks_to_insert` | Status-driven (already partial) |
| PrepCap | via `tracks_to_insert` | Status-driven (already partial) |

**Gap to investigate:** Is there a status-driven creation path in production
that we're missing entirely? (Likely yes per §3.)

---

## 6. Investigation Plan (Multi-Session)

### Session N+1 — Map all 7 production sites
- [ ] Read each MISC_MAGROUTE_MAIN site ±50 lines (3,500 LOC review)
- [ ] Document outer guard for each as a decision tree
- [ ] Categorize: cross-gated vs status-gated vs hybrid
- [ ] Confirm hypothesis that ≥1 site is status-only (no CROSS guard)

### Session N+2 — Locate the equivalent in refactor
- [ ] For each status-only production site, find the equivalent in our refactor
- [ ] Identify which `_run_*` method *should* host the status-only creation
- [ ] Or determine if a new code path is needed entirely

### Session N+3 — TDD-driven port
- [ ] Write RED tests asserting track creation on the status-only candle
  (e.g. candle 8390 = 2025-05-06 18:43:00 for aeth)
- [ ] Implement the missing path
- [ ] Verify cascading effect — does aligning the first track align downstream
  rows (18:54, 19:02, 19:05, ...)?

### Session N+4 — Iterate to convergence
- [ ] If first track aligns, repeat for tracks 2-4
- [ ] Watch for regression on other pairs (abtc/peth/pbtc/fxeth/fxbtc)
- [ ] Iterate until parity ≥ 80%

### Session N+5 — Documentation + lessons
- [ ] Phase report covering the multi-session work
- [ ] LESSONS-LEARNED entries on every non-obvious finding
- [ ] Update PROGRESS.md

---

## 7. Risk Register

| ID | Risk | Probability | Impact |
|---|---|---|---|
| R1 | Status-only creation path is intermingled with cross-driven path, hard to extract | HIGH | HIGH |
| R2 | Fixing aeth breaks other pairs | MEDIUM | HIGH |
| R3 | Reference CSV was generated by a different monolith revision than current source | LOW | HIGH (would invalidate effort) |
| R4 | Time-to-first-divergence is so early that fixing one candle cascades to many more | HIGH | MEDIUM |

R3 mitigation: pin reference monolith revision via git archaeology (similar to
L-148 / Session 75 bytecode-cache forensics).

---

## 8. Acceptance Criteria

The audit is COMPLETE when ANY of the following holds:

A. Pipeline timestamp parity vs `aeth_6-7.csv` reaches ≥ 80% (78/98 matches)
B. We have a documented, peer-reviewable explanation of every gap with evidence
C. User decides the remaining gap is acceptable

---

## 9. Open Questions

1. Was `aeth_6-7.csv` generated by the CURRENT `reference_main_crypto` source,
   or an older revision? (Decide via cross-check with bytecode caches if available.)
2. Should the audit also cover the other 5 pairs, or aeth-only initially?
3. Is there an existing `main_crypto/` test fixture from May 2025 that could
   validate the refactor against the same data?

---

## 10. Status Tracker

| Session | Work done | Net parity |
|---|---|---|
| S85 (2026-05-26) | Audit scaffold + reference/pipeline track inventory + hypothesis | 14.3% (no change — investigation only) |
| S86 (2026-05-27) | FIX-2b/3/4 landed; FIX-5 root cause identified; 7-site MAGROUTE_MAIN audit; DoubleTrack MC_id gap | 4.1% (false positives removed — structural gap confirmed) |
| S87 (2026-05-28) | FIX-5 DONE (RR-hit branch); MCEND @ 18:44 confirmed; parity 4.1% (4/98) | 4.1% |
| S88 (2026-06-03) | FIX-6 root cause: Gap A (AQlogicAD_init silent) + Gap B (PrepCap 10-min diff); comprehensive logging added | 4.1% |
| S89 (2026-06-07) | FIX-6A DONE (B28 MC_id `tid[:8]`; 1,682 B28-EMIT verified); FIX-6B root cause confirmed (range crosses `4xn2ndC-r` / `4xn1stC-r` missing → DoubleTrack never fires at 18:43); 378MB aeth_debug.log generated; full track lifecycle `4ab89a5b`→`2e89e617` verified | 4.1% (code fix in place, pipeline re-run needed) |
| _FIX-7_ | _Implement range-cross detection in cross.py; verify DoubleTrack fires at 18:43 for aeth_ | _TBD_ |

---

*Last updated: Session 89 (2026-06-07). FIX-6A complete. FIX-6B root cause confirmed — requires range-cross implementation (FIX-7).*
