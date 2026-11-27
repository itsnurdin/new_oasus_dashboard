# F-051 — Phase D: the System-B cold-oracle gap, fully decomposed (drift vs genuine)

**Status:** ✅ ground-truthed (S121 Phase D, cold oracle, peth). Diagnostic truthiness-flip RUN then
**REVERTED** (gate keeps `is not None`, 14/14). No production code changed. Capstone of F-048→F-049→F-050.
**Repo:** main_aqsingle (System B). Implements `PLAN-F043-CLUSTER-SESSION.md` Phase D.

## The decisive experiment
Temporarily flipped System B's `check_active_mrmc` gate `stored_mr is not None` → `stored_mr` (truthiness),
i.e. made System B match the **June** monolith's `checkActiveMRMC` (`cMR-id and …`, spec :607/:613). Re-ran
the cold oracle. This ISOLATES the B26.1 gate drift from genuine bugs: what closes = drift; what remains = genuine.

| Zone | baseline (`is not None`, prod) | truthiness-flip (June-matched) | Δ |
|---|---|---|---|
| Overall | 78.8% | **90.9%** | +12.1 |
| Z3 | 24.3% | **100.0%** | +75.7 |
| Z1 | 83.0% | **100.0%** | +17.0 |
| Z1.1 | 92.3% | **100.0%** | +7.7 |
| Z6 | 100% | 100% | — |
| None | 99.5% | 99.5% | — |
| Z0 | 70.2% | **79.6%** | +9.4 (residual) |

## Decomposition (evidence-based)
1. **Z1 / Z1.1 / Z3 / Z6 cold-oracle gap = 100% B26.1 `checkActiveMRMC` drift.** Matching June's truthiness
   takes all four zones to **100%**. So the ONLY difference there is the gate semantics on `cMR-id` falsy
   (0/None). System B's `is not None` is faithful to the **April** golden CSVs (D-007 §3 + the engine's
   Session-75 comment); the cold oracle understates System B because it runs the **drifted June** monolith.
   The earlier "299 genuine Xpip/VA1 + 95 DomainName/GTAtype" (F-048 cMR-id-match classifier) were
   **cascade-downstream of this drift** — they vanished to 100% when the drift root was matched. **No genuine bug.**
2. **Z0 residual = `cMR-id` ONLY.** Under the flip, Z0 is 79.6% and the breakdown shows `cMR-id` 79.6%,
   **every other Z0 field 100%** (cCycle/cMC-id/DomainName/GTAtype/Xpip/VA0/VA1/VA2/SVAcnt/MRFlag). So ~892
   Z0 candles diverge ONLY on `cMR-id`, **non-cascading**, and NOT explained by the `checkActiveMRMC` gate
   (already matched). This is the **sole genuine-candidate surface** — an isolated divergence in the cMR-id
   SET/lock lifecycle (Zone02Check :927 `cMR-id=cMR` / `lock_ids` / `FirstAOFpfaHit`), not the classifier.

## What this means for "100% System B" (per D-007)
- The cluster (Z1/Z1.1/Z3/Z6) is **already faithful to the April canonical spec**; the cold-oracle deficit
  is the documented June drift (FLOOR-encoded). Do NOT "fix" it (S65: truthiness craters golden parity
  100%→29%; D-007 forbids). System B is correct here.
- The genuine remaining work is narrow and isolated: **the Z0 `cMR-id` residual (~892 candles, one field,
  non-cascading).** It is either (i) another April-vs-June facet in the cMR-id LOCK lifecycle (drift, leave),
  or (ii) a genuine isolatable cMR-id lock bug (fixable, cold-gated). Determining which = the next step.

## Next (Phase E — narrow, optional)
Characterize the Z0 cMR-id residual: pin the earliest Z0 candle where `cMR-id` diverges with the gate
matched; diff the cMR-id SET sites (Zone02Check :927, `lock_ids`/SeacrhnlockIdMagCycle :557) April-vs-June.
If genuine + isolatable → TDD + faithful fix + cold-gate (HARD=100%, no FLOOR drop). If drift → document + leave.
Also extend the cold oracle beyond peth (a 2nd pair) to confirm this decomposition generalizes (D-007 coverage).

## PHASE E — the Z0 `cMR-id` residual, characterized (S121-cont15)
Re-ran the cold oracle WITH the truthiness flip (gate-drift neutralized) + instrumentation (both reverted),
capturing the earliest Z0 `cMR-id` divergence:
- **idx 6737 (05-06 18:57, TP): cMP=2, lMP=2 → cMR=2 (`MRNumCheck`); monolith `cMR-id=2` (=current cMR),
  engine `cMR-id=5` (STALE).** Lead-up (Z0, 6107-6113) both matched at `cMR-id=1`.
- So between candles the engine locked a stale `cMR-id=5` while the monolith updated to the current
  `cMR=2`. **Isolated `cMR-id` SET/lock divergence, non-cascading, independent of the `checkActiveMRMC`
  gate** (persists with the gate matched). It lives in the cMR-id SET lifecycle (Zone02Check :927
  `cMR-id=cMR` / `lock_ids` / `FirstAOFpfaHit`), and the true SET-divergence origin is between 6113→6737
  (possibly in a non-Z0 zone — the buffer only keeps Z0 candles).
- **Classification (drift vs genuine): NOT yet proven.** Unlike the cluster (proven drift via the flip),
  this needs a `cMR-id`-SET-logic diff (engine vs spec) at the SET-divergence origin. It is a FLOOR field
  (D-007 floor 82) so drift is plausible, but unconfirmed. **Next narrow step:** trace where `cMR-id` goes
  1→5 (engine) vs 1→2 (monolith) across zones from ~6113; diff the SET sites April-vs-June; then drift
  (leave) or genuine isolatable fix (TDD + cold-gate). This is the ONLY open question in the entire gap.

## PHASE E RESULT — Z0 cMR-id residual = the F-043 coupled cMR-id LOCK lifecycle (do NOT isolate-fix)
Clean full cold run (9964 calls) + cMR-id transition log (under flip; reverted). The SET-divergence is pinned:
```
6100 Z0/AO   both None→1            (match)
6114 Z1/TP   both 1→4   cMP=1,lMP=0 (match; cMR=lMP+4=4)
6116 Z1/AO   both 4→1               (match)
6529 None/TP both 1→None cMP=3,lMP=2 (match)
6724 None/TP B:None→5  M:None→None  cMP=2,lMP=1  ★ engine LOCKS cMR-id=5, monolith stays None
6737 Z0/TP   B:5(stale) M:None→2    cMP=2,lMP=2  (engine carries the stale 5)
```
**Root: at idx 6724 (cCycle=None, TP, cMP=2/lMP=1→cMR=5) the engine locks `cMR-id=5` where the monolith
leaves `None`.** The spec's lock paths are cycle-gated (`AQSingleCycleCheck` → `lock_ids` only when
`cCycle in GTAZone and cc==True`; `Zone02Check` only `cCycle=='Z0'`), so at `cCycle=None` the monolith
doesn't lock. The engine does → a SET-path divergence in the **cMR-id lock lifecycle**.

**This is the F-043 COUPLED subsystem, not an isolated fix.** The engine has **24 `cMR-id` SET sites**
(ao/fra/zone3/zone6/zone12/va/zone processors; spec has ~41), set+reset across the lifecycle. F-043/L-188
established that fixing the lock lifecycle in isolation REGRESSES (proven repeatedly: F-029 cap-id, the
truthiness flip). An isolated cMR-id-at-6724 fix would be the **6th wrong-fix** — NOT attempted.

**Classification (drift vs genuine) — narrowed, honest status:** the residual is a real SET-path divergence
(not the `checkActiveMRMC` gate — it persists under the flip), in a FLOOR field (drift-suspected per D-007),
within the coupled lock lifecycle. The final open detail = whether the engine's `cCycle` also diverged at
6724 (→ cascade/drift) or it's a pure lock-gate bug (→ genuine). Either way the FIX is coupled multi-site
(F-043 scope), not isolated. Given the cluster was PROVEN drift and this is the same lock lifecycle, drift
remains the most likely explanation — but it is the one piece not definitively closed.

## Bottom line
The System-B cold-oracle gap is **~90% B26.1 drift (the whole cluster) + a single isolated Z0 `cMR-id`
residual.** System B is faithful to the April golden spec on the cluster; the cold gate is GREEN (14/14)
and its FLOOR correctly encodes the drift. **5th wrong-fix avoided** (the truthiness flip looked +12% but is
the S65 regression in disguise — diagnostic only, reverted). The investigation chain F-048→F-051 is closed:
the Z3/Z1 "bug" was drift; the only genuine candidate left is the narrow Z0 cMR-id lock residual.
