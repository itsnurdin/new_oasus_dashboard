# F-049 — Z3/Z1 Xpip/VA1 co-failure ROOT: engine holds stale Xpip on AO candles (monolith nulls it)

**Status:** ✅ root localized (Session 121-cont, §4 read-only). NO code changed (temp harness instrumentation
added → measured → reverted via `git checkout`; gate 14/14 held). **Repo:** main_aqsingle (System B).
Follows F-048 (which flagged the Xpip/VA1 co-failure). Parity model: D-007 cold oracle.

## Single root (VA1 is derived, not independent)
`VA1num = float(Xpip)` (spec `aqsingle.py:1468/:1515`) → **VA1num mirrors Xpip identically**; the Z3/Z1
co-failure (perfect-correlated 196/808 in Z3, 415/500 in Z1) is ONE root: **Xpip**. Not a serialization
issue (B34/F-041 already handles inf→None) — the Xpip **value** diverges.

## Concrete origin (cold oracle, peth, authentic TPAction)
First Xpip divergence = **idx 2920, 2025-05-04 03:20, zone Z0, branch AO, aqnum=0.0, vGVAFlag=True**:

| field | engine (B) | monolith |
|---|---|---|
| **AQcnt.Xpip** | **8.3 (stale)** | **None** |
| vGVAFlag / VA1num / MaxCapAQSingle | True / 0 / 27.8 | True / 0 / 27.8 (all match) |

The 8.3 is a stale carried value; the monolith RESETS Xpip→None on this candle, the engine HOLDS 8.3.
It then persists: at the Z1 entry (03:44, TP, aqnum≈7.29) monolith recomputes `Xpip=round_up_one_decimal(7.29)=7.3`
while the engine still shows **8.3** (+1.0), held constant across the following AO candles. → every
downstream Z1/Z3 candle mismatches on Xpip (and VA1).

## Mechanism (spec)
Monolith `Zone02Check` `aqsingle.py:921`:
`Xpip = AQnum if AQnum > 0 and vGVAFlag is True else None` → with aqnum=0 the `else None` fires → Xpip
nulled **every** such candle. The engine's **AO-branch path** (`AQSingleEngine.process`, `process_orders is
None`, ~lines 196-273, returns early) does not apply this Z0 Xpip=None reset, so a stale Xpip survives. (Z0
still scores 99.5% because most Z0 candles either reset correctly or never carried a stale value; the few
that do poison the subsequent Z1/Z3 stretch — hence Z3 24%, Z1 83%, but Z0/Z1.1 ~100%.)

## NULL-SITE PINNED (S121-cont9): ValidFrAPreCheck PostOA→Xpip=None, via the AO FrA-hit Branch 1
Trajectory trace (peth, idx 2890-2926, all Z0/AO/aqnum=0/cMC=c21d85): **2890-2919 both Xpip=8.3 (match);
at idx 2920 (03:20) monolith nulls 8.3→None, engine holds 8.3** (everything else identical). The monolith
null-site is **`ValidFrAPreCheck` (`aqsingle.py:714-717`):** `elif FrA==None and OA=='PostOA': Xpip=None;
FrA=None; DomainName='Xpip/MCE-SP'` (+ the `InvalidFrA` twin :722-727). It is reached from the **AO path**
`FirstAOFrAHit` Branch 1 (:1893-1896): `if validtime and cCycle=='Z0' and CurrentZone=='PostZone' and
FrA==None and Xpip!=None: ValidFrAPreCheck(dataO,None,FlagND=False)`. `validtime` = order `OpenTime ==
cTmstamp` → fires ONCE, at the candle matching the order's OpenTime (03:20) → persistent null. So my two
earlier hypotheses were WRONG (caught by L-193): Zone02Check :921 is gated on `Xpip==None` (can't null 8.3);
FirstAOFrAHit's own branches don't null Xpip — `ValidFrAPreCheck` does.

## Engine side: the port EXISTS but doesn't fire — 2 remaining candidates
- `fra_processor.valid_fra_pre_check` HAS the branch (lines 94-99: `FrA is None and oa=='PostOA' → Xpip=None`).
- `AOProcessor.fra_hit` Branch 1 (ao_processor.py:273-285) calls it at Z0/PostZone/validtime/FrA=None/Xpip≠None.
- So the port is present but Xpip is never nulled for this MC. Candidates (pre_time guard RULED OUT — the
  cold harness always supplies `time_config`, so `pre_time[0]` is non-None):
  1. **`validtime` (`AOProcessor.match_ao_ts`) computes False** at 2920 where the monolith's is True
     (datetime/tz compare of OpenTime vs cTmstamp).
  2. **`oaoc_validation` returns OA != 'PostOA'** at 2920 → the `elif FrA is None and oa=='PostOA'` branch
     is skipped → Xpip not nulled.

## NEXT — confirm WHICH candidate (final trace), THEN one-line faithful fix (cold-gated)
Final step: a focused engine-side probe at idx 2920 — either (a) an isolated unit test of `fra_hit` with a
synthetic Z0/PostZone state + an order whose `OpenTime == timestamp` and Xpip=8.3, asserting Xpip→None
(this doubles as the TDD RED); or (b) log `validtime`/`oa` inside `fra_hit`/`valid_fra_pre_check` during one
cold run. That pins candidate 1 vs 2 → the fix is in `match_ao_ts` or `oaoc_validation` (make it faithful so
Branch 1's `valid_fra_pre_check` fires). Then re-gate (HARD=100%, no FLOOR drop) + re-run feed_compare_clean
(expect Z3 24%→↑, Z1 83%→↑); watch Z0/Z1.1 (currently ~100%) don't regress.

## ⮕ CONVERGENCE (S121-cont10): the Xpip/VA1 root is DOWNSTREAM of F-043 — NOT an isolated fix
DomainName/FrA trajectory (peth idx 2895-2924, Z0/AO) — the divergence is UPSTREAM and pre-existing:

```
2895-2919:  B.DomainName='SvAFrAZone'  M='FHR'         B.FrA=0.0  M.FrA=None   (Xpip both 8.3)
2920+:      B.DomainName='SvAFrAZone'  M='Xpip/MCE-SP'  B.FrA=0.0  M.FrA=None   B.Xpip=8.3  M=None
```

The engine has **`FrA=0.0` + `DomainName='SvAFrAZone'`** where the monolith has **`FrA=None` +
`DomainName='FHR'`** — diverged BEFORE 2895. Mechanism of the Xpip symptom: with `DomainName=='SvAFrAZone'`
the engine's `AOProcessor.fra_hit` takes the **pre-loop early-return** (`ao_processor.py:250-255`,
`if domain=='SvAFrAZone' and GTAtype!='FrA-Hit': return None`) → never reaches Branch 1 → never calls
`valid_fra_pre_check` → never nulls Xpip. The monolith (DomainName='FHR', not SvAFrAZone) proceeds → Branch 1
→ `ValidFrAPreCheck` → at 2920 (order OpenTime) nulls Xpip.

**So `match_ao_ts`/`oaoc_validation` are NOT the bug (both faithful).** The Xpip/VA1 Z3/Z1 co-failure
(F-048/F-049) is a **downstream symptom of the FrA=0.0-vs-None + DomainName=SvAFrAZone-vs-FHR/FSP wrong-branch
divergence = the F-043 coupled lock-state cluster** (SVAcnt/cMC-id/cMR-id/GTAtype/FrA/DomainName), which prior
sessions ground-truthed as ONE coupled subsystem with **no faithful quick-fix** (porting in isolation
regresses, L-188; FrA=0 is the faithful init per L-196, so this is a wrong-BRANCH issue, not an init fix).

**There is NO isolated one-line Xpip fix.** Forcing `fra_hit` to null Xpip despite `SvAFrAZone` would
metric-game the symptom and likely regress (L-188/L-193). The real root = WHERE the engine enters the
`SvAFrAZone` branch (FrA not reset to None) where the monolith enters the `FHR`/FrA-None branch — the F-043
cluster (Zone02Check/FrAlogic DomainName selection + the lock-state/FrA reset lifecycle). That is the
coordinated multi-site work F-043/F-044 describe; tackle it as the cluster, not via Xpip.

## (superseded) NEXT — confirm bug vs harness AC/AO-model (L-193), THEN fix (cold-gated)
1. **Read the engine AO path** (`process_orders is None`) Xpip handling vs the monolith AO path
   (`aqsingle.py:2055-2079`) + `Zone02Check` (:883-989). Determine: does the monolith genuinely null Xpip
   on this authentic-AO candle (→ real engine bug: the AO path is missing the Zone02Check Xpip=None reset),
   OR is it an artifact of the per-candle AC/AO invocation model (F-043/F-044)? **NOTE:** the cold oracle
   feeds AUTHENTIC AO/TP from the monolith (not warm-CSV reconstruction), so unlike F-044 this is likely a
   genuine engine AO-path gap, not a feed artifact — but VERIFY before editing (L-193; cf. F-036 reverted).
2. If genuine: TDD a Z0/AO aqnum=0 candle asserting `Xpip→None`; apply the faithful reset in the engine AO
   path; re-gate (`test_feed_compare_parity.py` HARD=100%, no FLOOR drop) + re-run `feed_compare_clean.py`
   (expect Z3/Z1 Xpip/VA1 to jump). Watch for regressions to Z0/Z1.1 (where Xpip is currently ~100%).

## Bottom line
The Z3/Z1 Xpip/VA1 co-failure is a **single stale-Xpip root**: the engine's AO-branch path fails to null
Xpip where the monolith's `Zone02Check` (:921 `else None`) does, on Z0 AO/aqnum=0 candles. Concrete repro
candle pinned (idx 2920). Next session: confirm-vs-harness-model then a cold-gated faithful AO-path reset.
