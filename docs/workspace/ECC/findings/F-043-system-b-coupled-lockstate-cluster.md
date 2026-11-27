# F-043 — System B: SVAcnt / cMC-id / cMR-id / GTAtype are ONE coupled lock-state cluster (not independent quick-fixes)

**Status:** ✅ ground-truthed (Session 121 cont.). Read-only instrumentation; no code changed. Corrects F-042's agent picks.
**Repo:** main_aqsingle (System B) · **Family:** coupled-subsystem (L-188) · lock-state (cMR-id/cMC-id) lifecycle.

## What was ground-truthed (with instrumentation, not agent inference)

The post-B34 top "independent" leverage roots are **NOT independent** — they cascade from the locked
`cMR-id`/`cMC-id` state. Verified by instrumenting `AQSingleEngine.process()` SVAcnt deltas on fxbtc:

The 6 SVAcnt increments (engine reaches 6; reference = 5):
```
08:48 AO(fpfa)  cMCELanding->SvAFpZone   (1)   } first 5 MATCH reference
09:07 AC(Zone3) SvAFpZone               (2)   }
09:54 AC(Zone3) SvAFpZone               (3)   }
10:02 AC(Zone3) SvAFpZone               (4)   }
10:32 AO(fpfa)  SvAFpZone               (5)   }
10:37 AC(Zone3) SvAFpZone->FpfaHR       (6)   ← SPURIOUS (ref stays 5); row = SA(c)-MR1END (MR end)
```

The spurious 6th increment fires in **Zone3Check's `activeMRMC=='MRE2nMR'` + SvAFpZone + noNV else-branch**
(aqsingle.py:1378-1381). `activeMRMC` comes from `checkActiveMRMC` (aqsingle.py:597-621), whose return is
decided by the **locked `cMR-id` vs current `cMR` (MRNumCheck of cMP/lMP) and `cMC-id` vs the order's
`id_mag`**. At the MR1END candle the engine computes `MRE2nMR` (→ increment) where the monolith does not —
because the engine's locked `cMR-id`/`cMC-id` differ from the monolith's at that point.

## Why the agent picks (F-042) were wrong — re-verified

- **SVAcnt "harness Step-3c double-fire" (F-042 #1): WRONG.** The over-count is a SINGLE spurious
  Zone3Check (AC-path) increment at an MR-end, not a harness AO double-fire. The port's `fpfa_hit` already
  has the `check_ots = match_ao_ts(...)` guard (ao_fpfa_processor.py:157). Excluding `cMCELanding` in the
  harness would mask the real lock-state bug.
- **FrA "init 0→None" (F-042 #5): WRONG/unfaithful.** dataTemp FrA=0 is faithful (aqsingle.py:56); the
  FrA=0.0-vs-None + SvAFrAZone-vs-FSP divergence is a Z0 branch-selection issue: Zone02Check's discriminator
  is `Xpip==None` (→ FSP main branch, line 913) vs `Xpip!=None` (→ `else: FrAlogic` → SvAFrAZone, line 967).
  The engine carries live `Xpip!=None` into the candle where the monolith enters with `Xpip==None`. (Note:
  both EMIT Xpip=8.3 — the entry value differs, not the output. There is no per-candle Xpip reset in
  process_data; VA2Validation runs only in Z1/Z1.1, aqsingle.py:1535/1545 — so this too traces to the
  per-order/lock state evolution.)
- **GTAtype "recompute IsoSafe" (F-042 #3): WRONG.** Zone3Check uses the CACHED `fpfa['IsoSafe']`
  (aqsingle.py:1381/1405/1412) — the monolith does NOT recompute it there either. IsoSafe is a function of
  FrA (IsoSafevalidation:1624-1629), and the `GVA`/`GTA` prefix + `MR{n}` are downstream of FrA + cMR-id.
- **cMC-id "inject UUIDs" (F-042 #4): WRONG.** `compare_aq` already prefix-matches cMC-id; the diffs are
  DIFFERENT-prefix = a lock-VALUE mismatch (engine locked a different/wrong id), the SAME lock-state root.

## The actionable conclusion

`SVAcnt`, `cMC-id`, `cMR-id`, `GTAtype` (and the FrA/SvAFrAZone-vs-FSP cluster) are **one coupled
subsystem** rooted in the **lock-state lifecycle** (`cMR-id`/`cMC-id` — set/reset across
`SeacrhnlockIdMagCycle` :557, `lock_ids` port, `FirstAOFpfaHit` cMC/cMR sets :1731-1838,
`Zone3Check` cMR sets :1396/1407, `resetDataGlobal` :1314, `setlockIDMRMC` :1841). Fixing them in
isolation will regress (L-188); they must be ported together.

**Good news — no monolith trace needed:** the A-side inputs (`cMP`, `lMP`, `mc_id`, `MRnum`, `action`,
`route`) ARE in the golden CSV, and the CSV ALSO carries the reference `cMR-id`/`cMC-id`. So the lock-state
divergence is a pure engine-logic bug measurable directly: find the EARLIEST candle where the engine's
emitted `cMR-id`/`cMC-id` diverges from the reference, then diff the engine's lock logic vs spec at that
candle (all inputs available). This is the correct next-session focus — a coupled multi-function port, but
fully spec-derivable.

## Next-session plan (corrected)

1. Pin the earliest `cMC-id` (then `cMR-id`) divergence per pair via `/tmp/field_dump.py <pair> cMC-id`.
2. At that candle, diff `checkActiveMRMC` / `SeacrhnlockIdMagCycle` / `lock_ids` / `FirstAOFpfaHit` cMC-id
   sets engine-vs-spec (inputs from the CSV).
3. Port the lock-state lifecycle faithfully (coupled — do the set AND reset sites together; L-188).
4. Re-measure: expect SVAcnt + GTAtype + cMR-id to cascade-improve once the lock-state is correct.
5. Discipline: check NEWLY-broken rows (L-193); the cluster is coupled so measure all 4 fields together.

---

## ADDENDUM (S121 cont.) — the cluster root is the HARNESS per-row AC/AO invocation model

Traced the earliest cMC-id divergence (aeth, cold-start) end-to-end with instrumentation:

| row | ts | action | harness path | eng cMC | ref cMC |
|---|---|---|---|---|---|
| 220 | 19:00 | `SA(c)-MCEND` | AC | 373e792a | 373e792a (MC ends) |
| 221-226 | 20:19-21:08 | cross/void/FS/RMS | **AO (None)** | 373e792a ✓ | 373e792a ✓ |
| **227** | 21:21 | `HITvSTPiv,TPRMS,toF03Hit` | **AC** (TPRMS kw) | **373e792a→7753cac7** ✗ | **373e792a** |
| 229 | 21:40 | `ResetInvalid,waitRMS,TPFS` / `FSA(c)-1` | AC | 7753cac7 | 7753cac7 (re-lock here) |

At row 227 the only open order is `7753cac7` (the `373e792a` MC ended at row 220). The engine ran
Zone02Check's main branch (`cCycle=Z0 AND Xpip==None`, order TpPdL=19:55=PreZone so NOT the line-910 skip)
→ line 927 `cMC-id = id_mag = 7753cac7` + Invalid-VA0 (`Xpip-VA0SP`). The reference kept `cMC=373e792a` and
`DomainName=None` → **production did NOT run the AC path (Zone02Check) on row 227** (a `HITvSTPiv/toF03Hit`
route+stop event that merely carries a `TPRMS` substring). The harness's `process_orders` construction
(keys on TP keywords incl. `TPRMS`) fires the AC path here; production treated it as AO/non-AQ.

**Therefore the entire cMC-id/cMR-id/SVAcnt/GTAtype/FrA cluster is gated by the harness's per-row
AC-vs-AO invocation model** — *which rows trigger `AQlogic` with `process_orders != None`*. The current
`TPRMS`/TP-keyword heuristic over-fires the AC path on route/hit rows, causing spurious Zone02Check
re-locks (cMC) and Xpip resets, which cascade. The port's zone functions (`detect_zone_offset`/`_set`),
Zone02Check branch logic, and `lock_ids` are all FAITHFUL — the divergence is upstream, in the harness
invocation model.

**Implication for the plan:** the next lever is NOT a processor logic fix; it is **faithfully modeling
production's per-row AQ-invocation rule** in `compare_output.py` (which `action`/`exittype` patterns are a
real AQ-position close → AC path, vs a route/stop/cross event → AO/skip). This is a harness change, so it
must be justified against the golden OUTPUT (reference = ground truth) row-by-row and guarded for
regression (L-193). It is the single highest-leverage remaining item but is careful, coupled work
(the `TPRMS` substring currently conflates `TPRMS` clean closes with `HITvSTPiv,TPRMS,toF03Hit` route hits).

### Production invocation model + the concrete next lever (S121 cont.)

`__init__.py:3851` calls `misc.aqsingle.AQlogic(...)` **once per candle** (not per row); it returns
`(resultAQ, tmpAQTpaction, flgAQSS)`. Emission gating: `AQlogicAC` row iff `flgAQSS` (:3865); `AQlogicAO`
row iff `resultAQ['MainSS']['OA'] is True` (:3874). Inside `process_data` the AC path (zone checks) vs AO
path (first-hits) is chosen by whether `process_orders` carries an active/closing position. The static-CSV
harness REconstructs `process_orders`/`TPAction` from the CSV `action` string (`_intercept_ref_row`,
TP-keyword heuristic). That heuristic cannot distinguish a clean AQ close from a route/stop event that
merely contains a `TP` substring (`HITvSTPiv,TPRMS,toF03Hit`).

**Concrete next lever (testable, regression-guarded):** a genuine AQ-position close carries a non-empty
`exittype` (`SA(c)/BA(c)/FSA(c)/…`). Row 227 (the spurious cMC re-lock) has `exittype=''`. Refine the
harness's AC-path/`tpaction` construction to require a real close signal (non-empty `exittype`, or an
`mr`-column END marker) rather than any `TP*` substring in `action`, and re-measure `compare_output.py all`
row-by-row vs the golden reference (the ground-truth arbiter), checking NEWLY-broken rows (L-193). This is
the single highest-leverage remaining item; it is a harness-model change so it must be justified against
the reference OUTPUT and guarded — the `TPRMS`/`HITvSTPv,TPRMS` cases were deliberately tuned (L-120/L-121/
L-122/B22), so the refinement must net-improve across all 6 pairs, not just aeth row 227.

### Measured experiment (S121 cont.) — route-on-hit AC-suppression: net +2.25 but REVERTED (unfaithful)

Tested the concrete lever: suppress the AC-path `tpaction` when `action` has `HIT` AND a `to F0[23]` route
marker (so `process_orders=None` → AO path), guarding the tuned plain `HITivSTPv,TPRMS` (no route) and
`TPMagBuy,RMS,toFO2` (no HIT) cases.

- **Net parity (all 6 pairs improved):** aeth 68.4→69.1, abtc 53.1→53.9, peth 55.1→**59.6**,
  pbtc 47.8→49.5, fxeth 46.4→**49.8**, fxbtc 54.2→56.6 (avg **+2.25**).
- **BUT L-193 newly-broken check:** peth +234/−36, fxeth +189/−42, **aeth +178/−143**. The aeth breakage
  is cascade-driven (broken rows are mostly `''`/`nothing`/`RMS`/`MagBuy` downstream of suppressed lineages).
- **Faithfulness check (decisive):** of aeth's 79 veto-matched rows, **44 are AC-like (production DID run
  the AC path) and only 35 AO-like** — the `HIT+toF0X` discriminator is *more wrong than right*. The change
  makes the harness model production INCORRECTLY on ~44 rows → "provably wrong vs spec" in the OTHER
  direction → invalid harness change (master-prompt §2.3). **REVERTED** (F-036/R-E discipline: faithfulness
  > net numbers; L-188/L-193).

**Conclusion — a fundamental static-CSV limitation.** Whether a `HIT…TPRMS…toF0X` row is AC or AO in
production depends on the actual TPAction track state (which track's TP fired), which is NOT recoverable
from the CSV `action` string alone (the same string is AC in ~half the cases, AO in the other half). No
non-circular discriminator exists from the input columns; using the reference OUTPUT to decide the
invocation path would be overfitting. **Reaching exactly 100% on these ambiguous route-hit rows is gated by
data the static CSV does not expose** — it would require richer reference data (per-row TPAction state) or
accepting these rows as unrecoverable. The verified clean wins remain B34 (Xpip inf→None, +10.75) and the
precise root map; the AC/AO invocation model is the boundary of what the static-CSV harness can faithfully
reproduce.

### ADDENDUM 2 (S121 cont.) — the Z1.1↔Z3 zone cascade ALSO converges on the AC/AO root (5th angle)

Pursued the one apparently-independent avenue (the Z1.1↔Z3 cСycle cascade, F-042 #6) and it converges on
the SAME root. Earliest genuine Z3 mismatch (peth r684, `compare_output.py peth --trace-first --trace-zone Z3`):
engine cCycle=Z1.1 / eGVA-status=eGVA / **vGVAFlag=None**; ref cCycle=Z3 / eGVA=None / **vGVAFlag=False**
(both DomainName=cMCELanding). Chain:
- `vGVAFlag=None` (engine) vs `False` (ref) → eGVA (Z6→AQH→Z1.1) vs Z3/Fpfa.
- The port's `vgva_flag` (zone_processor:260-271) FAITHFULLY returns `False` for the Z1-blue
  `(PreTotal+AQnum<9.5, AQnum<5.5)` case; it returned `None` only via the line-284 fall-through →
  `route_type` was NEITHER 'blue' nor 'pink' (i.e. **None**) at that candle.
- `route_type=None` because `set_route_type` (engine:386) runs ONLY on an AC-path cycle-change
  (`oa_data != None` + `cc`) — faithful to `AQStartValidation` inside `AQSingleCycleCheck` (gated on
  `OA != None`, aqsingle.py:1994/526). So the engine MISSED an AC-path cycle-change the reference had.

**So the Z1.1↔Z3 cascade is downstream of the same AC/AO invocation model** (here UNDER-firing the AC path,
whereas row 227 OVER-fires it). Five independent fields — cMC-id, SVAcnt, PreTotal, vGVAFlag, route.type —
all trace to whether the per-candle AC path runs, which the static-CSV action-string heuristic cannot
reconstruct precisely (imprecise in BOTH directions; the route-on-hit experiment confirmed ~half-wrong).

**Definitive conclusion:** the entire remaining post-B34 gap is ONE coupled cluster rooted in the harness's
per-candle AC/AO invocation reconstruction. Faithful closure requires data the static CSV does not expose —
a per-candle `process_orders`/`flgAQSS` (AC-ran) flag in the golden reference, or the production TPAction
state. With that, the cluster collapses and ≥95%/100% becomes achievable. Without it, no single
action-string heuristic is net-faithful (proven: any rule is wrong on a substantial fraction of the
ambiguous `HIT…TP…toF0X` / cycle-start rows). Verified faithful gains stand at B34 (+10.75 avg).
