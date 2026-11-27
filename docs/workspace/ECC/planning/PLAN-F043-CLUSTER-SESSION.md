# PLAN — F-043 Coupled Lock-State Cluster (DomainName / FrA / cMR-id / cMC-id / SVAcnt / GTAtype)

> **Goal:** close the System-B cold-oracle FLOOR-field gap (the D-007 (b) gate) by fixing the genuine
> engine lock-state/branch bugs the cluster comprises. **Scope:** main_aqsingle (System B) only. **Status:**
> scoped (S121-cont11). **✅ RESOLVED (F-054, S121-cont21): System B is 100% faithful to the monolith on ALL 6 pairs under flip+authentic-OA. The cluster gap = B26.1 gate drift (F-052); the cMR-id residual + fxeth catch = harness OA-reconstruction artifact (F-053), fixed. NO System B bug. NO warm-CSV chasing.**

---

## 0. THE REFRAME (why this is now tractable — read first)

F-043/F-044 concluded the cluster has "no faithful quick-fix" — but that analysis was largely on the
**WARM-CSV harness** (`compare_output.py`), which reconstructs AC-vs-AO from columns and hits a PROVEN
column-collision ceiling (F-044 §2: 21 signatures are AC on some candles, AO on others — irreproducible).

**The COLD ORACLE (`feed_compare_clean.py`) feeds AUTHENTIC TPAction from the monolith**, so the AC/AO
invocation is CORRECT there. That removes the F-044 confound: any cluster divergence the cold oracle shows
is a **genuine, spec-derivable engine bug** — and F-045 already proved the structural core is ~100% with
authentic TPAction. F-049 found a concrete one: at peth idx ~2895 the engine has `FrA=0.0`+
`DomainName='SvAFrAZone'` where the monolith has `FrA=None`+`DomainName='FHR'`, which cascades to Xpip/VA1
(Z3 24%, Z1 83%). **Attack the cluster THROUGH the cold oracle — that is the achievable "100% System B."**

---

## 1. The coupled subsystem (what moves together — L-188)

`cMR-id` ⇄ `cMC-id` (lock-state) → `checkActiveMRMC` → zone routing → `DomainName`/`FrA` branch →
`GTAtype`, `SVAcnt`, and (downstream) `Xpip`/`VA1num`/`route.type`. Fixing one in isolation regresses;
port the **set AND reset** sites together.

**Self-reinforcing loop (F-049):** `Xpip != None` → Zone02Check `else: FrAlogic` → `DomainName='SvAFrAZone'`
→ `fra_hit` pre-loop early-return (ao_processor.py:250) → Xpip never nulled → stays `!= None` → … The
origin is the FIRST split (in the F-049 window, FrA/DomainName split BEFORE Xpip did — so FrA-reset is the
keystone, not Xpip).

---

## 2. Entry points (spec ↔ engine, exact sites)

| Concern | Monolith spec (READ-ONLY) | Engine port |
|---|---|---|
| AC/AO invocation (authentic in cold oracle) | `aqsingle.py:328` `process_order(...) if tpaction and orders` | cold feed supplies it — DON'T touch |
| Lock set/reset | `SeacrhnlockIdMagCycle:557-574`, `setlockIDMRMC:1841` | `va_processor.lock_ids` |
| Active-MR/MC classify | `checkActiveMRMC:597-621` | `va_processor.check_active_mrmc:117-211` |
| DomainName branch (Z0) | `Zone02Check:910-989` (line 913 `Xpip==None`→FSP main vs 967 `else`→FrAlogic) | `zone12_processor` / `zone_processor` |
| FrA logic + DomainName=SvAFrAZone/FHR | `FrAlogic:767-882`, `fraSetup:756` | `fra_processor.fra_logic:119+` |
| FrA reset → None + Xpip=None | `ValidFrAPreCheck:692-755` (PostOA/InvalidFrA branches) | `fra_processor.valid_fra_pre_check:50-115` |
| AO FrA hit (DomainName=FHR) | `FirstAOFrAHit:1867-1936` | `ao_processor.fra_hit:221+` (pre-loop early-return :250) |
| cMCE reset | `resetDataGlobal:1314` | `zone_processor` / state |
| Fpfa cMC/cMR sets | `FirstAOFpfaHit:1716-1838`, `Zone3Check:1396/1407` | `ao_fpfa_processor`, `zone3_processor` |

---

## 3. Sequence (gated; STOP + revert on any HARD drop / net-faithfulness loss)

**Phase A — Pin the keystone divergence (read-only). ✅ DONE (F-050).** Keystone = peth idx 2531 (Z0/TP):
engine `FrA=0.0`/`SvAFrAZone`/`cMR-id=4` vs monolith `FrA=None`/`FSP`/`cMR-id=0`; inputs cMP=1,lMP=0→cMR=4,
Xpip=8.3 (MATCHES both), vGVA=True. Both reach `Zone02Check :967 else → FrAlogic(cMR=4,…)`; divergence is
the **FrAlogic branch** (or its `activeMRMC` input). Xpip ruled OUT (F-049's Xpip split @2920 is downstream).
NEXT (Phase B step 1): capture `activeMRMC` @2531 both sides → root = `check_active_mrmc` (if differs) or
`fra_logic` branch (if same).
1. Build a reusable cold-oracle field-dump (extend `feed_compare_clean.py` per-zone×per-field — it already
   collects `zone_stats[z]["ft"/"fm"]`; OR a scratch instrumentation reverted after, as in F-049). Capture
   the **EARLIEST candle** where each of `FrA`, `DomainName`, `cMR-id`, `cMC-id` first diverges (peth, then
   extend). Output: the single earliest split + its (authentic) inputs.
2. At that candle, diff engine vs spec for the responsible function (§2). Identify the keystone: most likely
   a **FrA-reset miss** (engine keeps `FrA=0.0` where monolith `ValidFrAPreCheck`/`lock_ids` sets `None`) or
   a **DomainName branch-selection** error. Confirm it is genuine (cold oracle = authentic AC/AO; not F-044).

**Phase B — TDD + faithful coupled fix.**
3. TDD RED: isolated unit test reproducing the keystone (synthetic state + authentic-shaped inputs).
4. Implement the faithful fix — **coupled**: the set site AND its reset site together (L-188). Cite spec lines.
5. Verify the discriminating STATE exists in the port before keying on it (L-193; the F-036 trap).

**Phase C — Gate + iterate.**
6. Re-gate (§4). Re-run `feed_compare_clean.py`; expect a CASCADE: DomainName→FrA→GTAtype→SVAcnt→Xpip→VA1
   improve together. Check NEWLY-broken rows (L-193), all zones, not just net.
7. The cluster may need 2-3 coupled fixes — repeat A→C until HARD=100% holds and FLOOR fields rise.

**Phase D — Decompose the gap (drift vs genuine). ✅ DONE (F-051).** Diagnostic truthiness-flip (System B
gate → June semantics; REVERTED) proved: **Z1/Z1.1/Z3/Z6 cold-oracle gap = 100% B26.1 `checkActiveMRMC`
drift** (all → 100% when matched; the F-048 "genuine" Xpip/VA1 were cascade, they vanished). **Z0 residual =
`cMR-id` ONLY (~892 candles, non-cascading, all other Z0 fields 100%)** — the sole genuine-candidate surface.
System B is faithful to the April golden on the cluster; cold gate GREEN (14/14). Do NOT adopt truthiness (S65).

**Phase E — (narrow, optional) Z0 cMR-id residual + coverage.** Pin earliest Z0 `cMR-id` divergence (gate
matched); diff cMR-id SET sites (Zone02Check :927 / `lock_ids` :557) April-vs-June → drift (leave) or genuine
(TDD + cold-gated fix). Extend cold oracle to a 2nd pair (D-007 coverage). This is the ONLY remaining
non-drift surface; everything else is documented B26.1 drift.

**Phase E PROGRESS (F-051 addendum):** Z0 cMR-id residual characterized — earliest div idx 6737 (cMP=2,lMP=2→cMR=2; mono cMR-id=2 vs engine STALE 5; non-cascading, gate-independent). Classification (drift vs genuine) still OPEN — needs the cMR-id-SET diff at the 6113→6737 origin. Plus 2nd-pair coverage.

**Phase D COVERAGE ✅ DONE (F-052):** cold oracle extended to ALL 6 pairs / 3 platforms (harness parameterized + committed). B26.1 checkActiveMRMC drift is UNIVERSAL (cluster + HARD field SVAcnt; flip-proven on peth/pbtc/fxeth → ~99-100%). Gate's SVAcnt=100% HARD is PETH-SPECIFIC (other 5 pairs Z1 SVAcnt=0% vs June = drift) → multi-pair gate needs flip-correction / per-pair FLOORs. Z0 cMR-id residual = ETH-pair-specific (BTC pairs Z0 99-100%); largest on fxeth. System B faithful to April; cold deficit = June drift.

---

## 4. Gates (HARD — never report success if violated)

- **Cold gate `test_feed_compare_parity.py` = 14/14**; HARD fields (`VA0num/VA2num/SVAcnt/MRFlag.cMR/nMR`)
  stay **100%**; FLOOR fields (`cCycle/DomainName/GTAtype/cMC-id/VA1num/Xpip/cMR-id`) **do not drop below
  floor** (target: rise).
- **L1 unit ≥ 844 pass / 0 fail; L2 integrity 47/47.**
- **L-193 newly-broken check** on `feed_compare_clean.py` per-zone tables (not just overall %).
- **Faithfulness > net** (F-036/F-044 precedent): a net-positive change that models the monolith INCORRECTLY
  on any row is REVERTED. Keep `is not None` (D-007); never adopt June truthiness.
- **Warm-CSV `compare_output.py`** = diagnostic only; expected to lag (F-044 ceiling) — NEVER a gate.

---

## 5. Tools & artifacts
- `tests/harness/feed_compare_clean.py` (THE oracle; per-zone×per-field already built), `test_feed_compare_parity.py` (gate).
- Reusable field-dump pattern (F-049 instrumentation; add → run → `git checkout` to revert).
- Findings: F-043 (cluster), F-044 (AC/AO ceiling — warm only), F-045 (cold faithful proof), F-048 (Xpip/VA1 zone map), F-049 (Xpip→cluster convergence + the FrA/DomainName keystone). Lessons: L-188, L-193, L-196.

## 6. Definition of Done
Cold oracle: DomainName/FrA/cMR-id/cMC-id/GTAtype/SVAcnt at/above floor with HARD=100%, peth Z3 exact-row
materially up from 24% and Z1 from 83% (cascade), generalized to ≥1 more pair; L1/L2 green; ECC updated.
NOTE per D-007: warm-CSV % and live A→B remain separately capped (uuid/warm-EMA; System-A gap) — report the
three numbers, never blend.
